import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { apiClient, apiGet } from './api-client';
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  setOnAuthExpired,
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
  });

  afterEach(() => {
    apiClient.defaults.adapter = defaultAdapter;
    clearAccessToken();
    setOnAuthExpired(null);
    vi.restoreAllMocks();
  });

  it('withCredentials가 기본 활성화되고 메모리 accessToken을 Authorization 헤더에 주입한다', async () => {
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
});
