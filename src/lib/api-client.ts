import axios, {
  AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { ApiErrorResponse, ApiResponse } from '@/types/api';
import {
  ApiError,
  ErrorCode,
  RATE_LIMIT_ERROR_CODE,
  TransientErrorCode,
} from '@/types/error-codes';
import {
  clearAccessToken,
  getAccessToken,
  notifyAuthExpired,
  notifyAuthRefreshTransientFailure,
  setAccessToken,
} from './auth-token';

export const DEFAULT_API_TIMEOUT_MS = 8000;
export const EXTENDED_API_TIMEOUT_MS = 15000;
export const OCR_API_TIMEOUT_MS = 60000;

const TRANSIENT_HTTP_STATUSES = new Set([0, 502, 503, 504]);
const TRANSIENT_NETWORK_CODES = new Set<string>([
  'ECONNABORTED',
  'ERR_NETWORK',
  'ETIMEDOUT',
  TransientErrorCode.NETWORK_OFFLINE,
  TransientErrorCode.NETWORK_TIMEOUT,
  TransientErrorCode.NETWORK_ERROR,
  TransientErrorCode.HTTP_502,
  TransientErrorCode.HTTP_503,
  TransientErrorCode.HTTP_504,
]);

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface RefreshTokenData {
  accessToken: string;
  accessTokenExpiresIn: number;
}

const SKIP_REFRESH_PATHS = [
  '/v1/auth/refresh',
  '/v1/auth/login',
  '/v1/auth/signup',
  '/v1/auth/oauth2/',
  '/v1/auth/password-reset/',
];

/** HTTP Retry-After 헤더(정수 초 또는 HTTP-date)를 양의 초 단위로 파싱한다 */
export function parseRetryAfterSeconds(rawHeader: unknown, nowMs = Date.now()): number | null {
  if (typeof rawHeader === 'number') {
    return Number.isFinite(rawHeader) && rawHeader > 0 ? Math.ceil(rawHeader) : null;
  }
  if (typeof rawHeader !== 'string') {
    return null;
  }
  const trimmed = rawHeader.trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const parsedSeconds = Number.parseInt(trimmed, 10);
    return parsedSeconds > 0 ? parsedSeconds : null;
  }
  const parsedDateMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedDateMs)) {
    const diffSeconds = Math.ceil((parsedDateMs - nowMs) / 1000);
    return diffSeconds > 0 ? diffSeconds : null;
  }
  return null;
}

function readHeaderValue(headers: unknown, name: string): unknown {
  if (!headers || typeof headers !== 'object') {
    return undefined;
  }
  if ('get' in headers && typeof (headers as { get?: unknown }).get === 'function') {
    const getter = (headers as { get: (key: string) => unknown }).get;
    const found = getter.call(headers, name);
    if (found !== undefined && found !== null) {
      return found;
    }
  }
  const record = headers as Record<string, unknown>;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

function shouldSkipRefresh(url?: string): boolean {
  if (!url) {
    return false;
  }
  return SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

/** 명시적인 인증 만료·거부 응답(HTTP 401/403) 여부를 판별한다 */
export function isExplicitAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  if (error instanceof ApiError) {
    return error.status === 401 || error.status === 403;
  }
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    return status === 401 || status === 403;
  }
  if ('status' in error && typeof error.status === 'number') {
    return error.status === 401 || error.status === 403;
  }
  return false;
}

/** 오프라인·타임아웃·게이트웨이 일시 장애(status 0, ECONNABORTED, ERR_NETWORK, 502/503/504) 판별 */
export function isTransientNetworkOrServerError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return false;
    }
    if (TRANSIENT_HTTP_STATUSES.has(error.status)) {
      return true;
    }
    if (TRANSIENT_NETWORK_CODES.has(error.code)) {
      return true;
    }
    if (error.networkCode && TRANSIENT_NETWORK_CODES.has(error.networkCode)) {
      return true;
    }
    return false;
  }

  if (axios.isAxiosError(error)) {
    if (error.code === 'ERR_CANCELED') {
      return false;
    }
    const status = error.response?.status;
    if (status === 401 || status === 403) {
      return false;
    }
    if (status !== undefined && TRANSIENT_HTTP_STATUSES.has(status)) {
      return true;
    }
    if (error.code && TRANSIENT_NETWORK_CODES.has(error.code)) {
      return true;
    }
    if (!error.response) {
      return true;
    }
    return false;
  }

  const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined;
  if (status === 401 || status === 403) {
    return false;
  }
  if (status !== undefined && TRANSIENT_HTTP_STATUSES.has(status)) {
    return true;
  }

  const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
  if (code && TRANSIENT_NETWORK_CODES.has(code)) {
    return true;
  }

  const networkCode =
    'networkCode' in error && typeof error.networkCode === 'string' ? error.networkCode : undefined;
  if (networkCode && TRANSIENT_NETWORK_CODES.has(networkCode)) {
    return true;
  }

  if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    return true;
  }

  return false;
}

function resolveTransientCode(axiosError: AxiosError<ApiErrorResponse>, status: number): string | null {
  if (
    axiosError.code === 'ECONNABORTED' ||
    axiosError.code === 'ETIMEDOUT' ||
    /timeout/i.test(axiosError.message)
  ) {
    return TransientErrorCode.NETWORK_TIMEOUT;
  }
  if (status === 502) {
    return TransientErrorCode.HTTP_502;
  }
  if (status === 503) {
    return TransientErrorCode.HTTP_503;
  }
  if (status === 504) {
    return TransientErrorCode.HTTP_504;
  }
  if (status === 0 || axiosError.code === 'ERR_NETWORK' || !axiosError.response) {
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return isOffline ? TransientErrorCode.NETWORK_OFFLINE : TransientErrorCode.NETWORK_ERROR;
  }
  return null;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiErrorResponse>;
    const status = axiosError.response?.status ?? 0;
    const payload = axiosError.response?.data;
    const retryAfterSeconds = parseRetryAfterSeconds(
      readHeaderValue(axiosError.response?.headers, 'retry-after'),
    );

    if (payload && typeof payload.code === 'string') {
      return new ApiError({
        status,
        code: payload.code,
        message: payload.message || axiosError.message,
        errors: payload.errors,
        networkCode: axiosError.code,
        retryAfterSeconds,
      });
    }

    if (status === 429) {
      return new ApiError({
        status,
        code: RATE_LIMIT_ERROR_CODE,
        message: axiosError.message || '요청이 너무 많습니다.',
        networkCode: axiosError.code,
        retryAfterSeconds,
      });
    }

    const transientCode = resolveTransientCode(axiosError, status);
    return new ApiError({
      status,
      code: transientCode ?? ErrorCode.COMMON_INTERNAL_ERROR,
      message: axiosError.message || '네트워크 오류가 발생했습니다.',
      networkCode: axiosError.code,
      retryAfterSeconds,
    });
  }

  return new ApiError({
    status: 0,
    code: ErrorCode.COMMON_INTERNAL_ERROR,
    message: error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.',
  });
}

/** VITE_API_BASE_URL 환경 변수의 앞뒤 공백과 끝 슬래시를 정규화한다 */
export function normalizeApiBaseUrl(rawBaseUrl: string | undefined): string {
  const normalized = (rawBaseUrl ?? '').trim().replace(/\/+$/, '');
  return normalized || '/api';
}

export const apiClient = axios.create({
  baseURL: normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  withCredentials: true,
  timeout: DEFAULT_API_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise: Promise<string> | null = null;

async function requestTokenRefresh(): Promise<string> {
  const response = await apiClient.post<ApiResponse<RefreshTokenData>>('/v1/auth/refresh');
  const nextToken = response.data.data.accessToken;
  setAccessToken(nextToken);
  return nextToken;
}

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const errorCode = error.response?.data?.code;

    const isUnauthorized =
      status === 401 &&
      (!errorCode || errorCode === ErrorCode.AUTH_UNAUTHORIZED);

    if (
      originalRequest &&
      isUnauthorized &&
      !originalRequest._retry &&
      !shouldSkipRefresh(originalRequest.url)
    ) {
      originalRequest._retry = true;

      try {
        // 동시 다발 401 요청을 단일 재발급 호출로 큐잉
        if (!refreshPromise) {
          refreshPromise = requestTokenRefresh().finally(() => {
            refreshPromise = null;
          });
        }

        const nextToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        const normalizedRefreshError = toApiError(refreshError);
        // 명시적 401/403 인증 실패일 때만 세션을 파기하고 일시 장애 시에는 세션을 보존한다
        if (isExplicitAuthError(normalizedRefreshError)) {
          clearAccessToken();
          notifyAuthExpired();
        } else if (isTransientNetworkOrServerError(normalizedRefreshError)) {
          notifyAuthRefreshTransientFailure();
        }
        return Promise.reject(normalizedRefreshError);
      }
    }

    return Promise.reject(toApiError(error));
  },
);

/** ApiResponse<T>에서 data 필드를 언래핑 */
export function unwrapResponse<T>(response: ApiResponse<T>): T {
  return response.data;
}

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await apiClient.get<ApiResponse<T>>(url, config);
  return unwrapResponse(data);
}

export async function apiPost<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const { data } = await apiClient.post<ApiResponse<T>>(url, body, config);
  return unwrapResponse(data);
}

export async function apiPatch<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const { data } = await apiClient.patch<ApiResponse<T>>(url, body, config);
  return unwrapResponse(data);
}

export async function apiDelete<T = null>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await apiClient.delete<ApiResponse<T>>(url, config);
  return unwrapResponse(data);
}
