import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ErrorCode, RATE_LIMIT_ERROR_CODE, TransientErrorCode } from '@/types/error-codes';
import {
  DEFAULT_API_TIMEOUT_MS,
  apiClient,
  apiGet,
  apiPost,
  isExplicitAuthError,
  isTransientNetworkOrServerError,
  normalizeApiBaseUrl,
  parseRetryAfterSeconds,
} from './api-client';
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  setOnAuthExpired,
  setOnAuthRefreshTransientFailure,
} from './auth-token';

function createAxiosError(
  config: InternalAxiosRequestConfig,
  status: number,
  code: string,
  message = 'error',
): AxiosError {
  return new AxiosError(
    message,
    String(status),
    config,
    {},
    {
      status,
      statusText: 'Error',
      headers: new AxiosHeaders(),
      config,
      data: {
        success: false,
        code,
        message,
      },
    },
  );
}

describe('apiClient 공통 클라이언트 및 토큰 재발급', () => {
  const defaultAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    clearAccessToken();
    setOnAuthExpired(null);
    setOnAuthRefreshTransientFailure(null);
  });

  afterEach(() => {
    apiClient.defaults.adapter = defaultAdapter;
    clearAccessToken();
    setOnAuthExpired(null);
    setOnAuthRefreshTransientFailure(null);
    vi.restoreAllMocks();
  });

  it('기본 timeout(8000ms)과 withCredentials가 설정되고 메모리 accessToken을 Authorization 헤더에 주입한다', async () => {
    expect(apiClient.defaults.timeout).toBe(DEFAULT_API_TIMEOUT_MS);
    expect(DEFAULT_API_TIMEOUT_MS).toBe(8000);

    setAccessToken('initial-token');
    let capturedAuth: unknown;
    let capturedWithCredentials: boolean | undefined;

    apiClient.defaults.adapter = async (config) => {
      capturedAuth = config.headers.Authorization;
      capturedWithCredentials = config.withCredentials;
      return {
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
        data: {
          success: true,
          code: 'SUCCESS',
          message: 'OK',
          data: { ok: true },
          timestamp: '2026-11-13T17:30:00+09:00',
        },
      };
    };

    const result = await apiGet<{ ok: boolean }>('/v1/profiles');

    expect(result).toEqual({ ok: true });
    expect(capturedWithCredentials).toBe(true);
    expect(capturedAuth).toBe('Bearer initial-token');
  });

  it('동시 다발 401 AUTH_UNAUTHORIZED 발생 시 refresh를 1회만 호출하고 대기 요청을 모두 재시도한다', async () => {
    setAccessToken('expired-token');
    let refreshCalls = 0;

    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('/v1/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return {
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
          data: {
            success: true,
            code: 'SUCCESS',
            message: 'OK',
            data: { accessToken: 'fresh-token', accessTokenExpiresIn: 3600 },
            timestamp: '2026-11-13T17:30:00+09:00',
          },
        };
      }

      if (config.headers.Authorization === 'Bearer expired-token') {
        throw createAxiosError(config, 401, ErrorCode.AUTH_UNAUTHORIZED);
      }

      return {
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
        data: {
          success: true,
          code: 'SUCCESS',
          message: 'OK',
          data: { url: config.url, token: config.headers.Authorization },
          timestamp: '2026-11-13T17:30:00+09:00',
        },
      };
    };

    const [res1, res2] = await Promise.all([
      apiGet<{ url: string; token: string }>('/v1/users/me'),
      apiGet<{ url: string; token: string }>('/v1/profiles'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBe('fresh-token');
    expect(res1.token).toBe('Bearer fresh-token');
    expect(res2.token).toBe('Bearer fresh-token');
  });

  it('refresh 실패(AUTH_REFRESH_TOKEN_EXPIRED) 시 토큰을 초기화하고 만료 콜백을 호출한다', async () => {
    setAccessToken('expired-token');
    const onAuthExpired = vi.fn();
    setOnAuthExpired(onAuthExpired);

    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('/v1/auth/refresh')) {
        throw createAxiosError(
          config,
          401,
          ErrorCode.AUTH_REFRESH_TOKEN_EXPIRED,
          '리프레시 토큰 만료',
        );
      }
      throw createAxiosError(config, 401, ErrorCode.AUTH_UNAUTHORIZED);
    };

    await expect(apiGet('/v1/users/me')).rejects.toBeInstanceOf(ApiError);
    expect(getAccessToken()).toBeNull();
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });

  it('refresh 응답이 명시적 403 거부인 경우에도 토큰을 초기화하고 만료 콜백을 호출한다', async () => {
    setAccessToken('expired-token');
    const onAuthExpired = vi.fn();
    setOnAuthExpired(onAuthExpired);

    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('/v1/auth/refresh')) {
        throw createAxiosError(config, 403, ErrorCode.AUTH_UNAUTHORIZED, '접근 거부');
      }
      throw createAxiosError(config, 401, ErrorCode.AUTH_UNAUTHORIZED);
    };

    await expect(apiGet('/v1/users/me')).rejects.toBeInstanceOf(ApiError);
    expect(getAccessToken()).toBeNull();
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });

  it('refresh 실패가 503·타임아웃(ECONNABORTED)·오프라인(ERR_NETWORK) 일시 장애이면 세션을 파기하지 않는다', async () => {
    const scenarios = [
      {
        name: '503 Service Unavailable',
        buildError: (config: InternalAxiosRequestConfig) =>
          createAxiosError(config, 503, ErrorCode.COMMON_INTERNAL_ERROR, 'Service Unavailable'),
        expectedCode: ErrorCode.COMMON_INTERNAL_ERROR,
      },
      {
        name: 'ECONNABORTED Timeout',
        buildError: (config: InternalAxiosRequestConfig) =>
          new AxiosError('timeout of 8000ms exceeded', 'ECONNABORTED', config),
        expectedCode: TransientErrorCode.NETWORK_TIMEOUT,
      },
      {
        name: 'ERR_NETWORK Offline',
        buildError: (config: InternalAxiosRequestConfig) =>
          new AxiosError('Network Error', 'ERR_NETWORK', config),
        expectedCode: TransientErrorCode.NETWORK_ERROR,
      },
    ];

    for (const scenario of scenarios) {
      setAccessToken('preserved-token');
      const onAuthExpired = vi.fn();
      const onRefreshTransient = vi.fn();
      setOnAuthExpired(onAuthExpired);
      setOnAuthRefreshTransientFailure(onRefreshTransient);

      apiClient.defaults.adapter = async (config) => {
        if (config.url?.includes('/v1/auth/refresh')) {
          throw scenario.buildError(config);
        }
        throw createAxiosError(config, 401, ErrorCode.AUTH_UNAUTHORIZED);
      };

      const rejected = await apiGet('/v1/users/me').catch((err) => err);
      expect(rejected, scenario.name).toBeInstanceOf(ApiError);
      expect((rejected as ApiError).code, scenario.name).toBe(scenario.expectedCode);
      expect(getAccessToken(), scenario.name).toBe('preserved-token');
      expect(onAuthExpired, scenario.name).not.toHaveBeenCalled();
      expect(onRefreshTransient, scenario.name).toHaveBeenCalledTimes(1);
    }
  });

  it('isTransientNetworkOrServerError와 isExplicitAuthError가 장애 유형과 인증 오류를 정확히 판별한다', () => {
    expect(
      isTransientNetworkOrServerError(
        new ApiError({ status: 0, code: TransientErrorCode.NETWORK_ERROR, message: 'Network Error' }),
      ),
    ).toBe(true);
    expect(
      isTransientNetworkOrServerError(
        new ApiError({
          status: 500,
          code: ErrorCode.COMMON_INTERNAL_ERROR,
          message: 'timeout',
          networkCode: 'ECONNABORTED',
        }),
      ),
    ).toBe(true);
    expect(
      isTransientNetworkOrServerError(new AxiosError('Network Error', 'ERR_NETWORK')),
    ).toBe(true);
    expect(
      isTransientNetworkOrServerError(
        new ApiError({ status: 502, code: TransientErrorCode.HTTP_502, message: 'Bad Gateway' }),
      ),
    ).toBe(true);
    expect(
      isTransientNetworkOrServerError(
        new ApiError({ status: 503, code: TransientErrorCode.HTTP_503, message: 'Unavailable' }),
      ),
    ).toBe(true);
    expect(
      isTransientNetworkOrServerError(
        new ApiError({ status: 504, code: TransientErrorCode.HTTP_504, message: 'Gateway Timeout' }),
      ),
    ).toBe(true);

    expect(isTransientNetworkOrServerError(new AxiosError('canceled', 'ERR_CANCELED'))).toBe(false);
    expect(
      isTransientNetworkOrServerError(
        new ApiError({ status: 401, code: ErrorCode.AUTH_UNAUTHORIZED, message: '401' }),
      ),
    ).toBe(false);
    expect(
      isTransientNetworkOrServerError(
        new ApiError({ status: 403, code: ErrorCode.PROFILE_ACCESS_DENIED, message: '403' }),
      ),
    ).toBe(false);
    expect(isTransientNetworkOrServerError(new Error('No session'))).toBe(false);

    expect(
      isExplicitAuthError(
        new ApiError({ status: 401, code: ErrorCode.AUTH_REFRESH_TOKEN_EXPIRED, message: '401' }),
      ),
    ).toBe(true);
    expect(
      isExplicitAuthError(
        new ApiError({ status: 403, code: ErrorCode.AUTH_UNAUTHORIZED, message: '403' }),
      ),
    ).toBe(true);
    expect(
      isExplicitAuthError(
        new ApiError({ status: 503, code: TransientErrorCode.HTTP_503, message: '503' }),
      ),
    ).toBe(false);
  });

  it('429 COMMON_TOO_MANY_REQUESTS 응답의 Retry-After 헤더(초·HTTP-date)를 파싱하고 password-reset 경로는 refresh를 건너뛴다', async () => {
    expect(parseRetryAfterSeconds('60')).toBe(60);
    expect(parseRetryAfterSeconds('Wed, 19 Nov 2026 12:01:00 GMT', Date.parse('Wed, 19 Nov 2026 12:00:30 GMT'))).toBe(30);
    expect(parseRetryAfterSeconds('invalid')).toBeNull();

    let refreshCalled = false;
    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes('/v1/auth/refresh')) {
        refreshCalled = true;
      }
      if (config.url?.includes('/v1/auth/password-reset/confirm')) {
        throw createAxiosError(config, 401, ErrorCode.AUTH_UNAUTHORIZED, 'unauthorized');
      }
      const headers = new AxiosHeaders({ 'Retry-After': '42' });
      throw new AxiosError(
        'Too Many Requests',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers,
          config,
          data: {
            success: false,
            code: RATE_LIMIT_ERROR_CODE,
            message: '요청 한도 초과',
          },
        },
      );
    };

    const rateErr = await apiGet('/v1/drugs/search').catch((err) => err);
    expect(rateErr).toBeInstanceOf(ApiError);
    expect((rateErr as ApiError).status).toBe(429);
    expect((rateErr as ApiError).code).toBe(RATE_LIMIT_ERROR_CODE);
    expect((rateErr as ApiError).retryAfterSeconds).toBe(42);

    await expect(
      apiPost('/v1/auth/password-reset/confirm', { token: 't', newPassword: 'Password123!' }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(refreshCalled).toBe(false);
  });

  it('normalizeApiBaseUrl이 앞뒤 공백·끝 슬래시·빈 값을 정규화해 이중 슬래시 요청을 차단한다', () => {
    expect(normalizeApiBaseUrl(undefined)).toBe('/api');
    expect(normalizeApiBaseUrl('')).toBe('/api');
    expect(normalizeApiBaseUrl('   ')).toBe('/api');
    expect(normalizeApiBaseUrl('/')).toBe('/api');
    expect(normalizeApiBaseUrl('///')).toBe('/api');
    expect(normalizeApiBaseUrl(' /api/ ')).toBe('/api');
    expect(normalizeApiBaseUrl('https://phill-log-api.ttagyulab.com/api')).toBe(
      'https://phill-log-api.ttagyulab.com/api',
    );
    expect(normalizeApiBaseUrl('  https://phill-log-api.ttagyulab.com/api///  ')).toBe(
      'https://phill-log-api.ttagyulab.com/api',
    );
  });
});
