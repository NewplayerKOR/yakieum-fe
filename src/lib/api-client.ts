import axios, {
  AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { ApiErrorResponse, ApiResponse } from '@/types/api';
import { ApiError, ErrorCode } from '@/types/error-codes';
import {
  clearAccessToken,
  getAccessToken,
  notifyAuthExpired,
  setAccessToken,
} from './auth-token';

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
];

function shouldSkipRefresh(url?: string): boolean {
  if (!url) {
    return false;
  }
  return SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiErrorResponse>;
    const status = axiosError.response?.status ?? 0;
    const payload = axiosError.response?.data;

    if (payload && typeof payload.code === 'string') {
      return new ApiError({
        status,
        code: payload.code,
        message: payload.message || axiosError.message,
        errors: payload.errors,
      });
    }

    return new ApiError({
      status,
      code: ErrorCode.COMMON_INTERNAL_ERROR,
      message: axiosError.message || '네트워크 오류가 발생했습니다.',
    });
  }

  return new ApiError({
    status: 0,
    code: ErrorCode.COMMON_INTERNAL_ERROR,
    message: error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.',
  });
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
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
        clearAccessToken();
        notifyAuthExpired();
        return Promise.reject(toApiError(refreshError));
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
