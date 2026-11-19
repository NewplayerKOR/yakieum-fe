import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  ERROR_MESSAGES,
  ErrorCode,
  TRANSIENT_ERROR_MESSAGES,
  TransientErrorCode,
  getErrorMessage,
} from './error-codes';

describe('표준 ErrorCode 및 에러 메시지 매핑', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('25개 표준 ErrorCode 모두 비어 있지 않은 사용자 친화 메시지를 가진다', () => {
    const codes = Object.values(ErrorCode);
    expect(codes).toHaveLength(25);

    for (const code of codes) {
      expect(ERROR_MESSAGES[code]).toBeTruthy();
      expect(typeof ERROR_MESSAGES[code]).toBe('string');
    }
  });

  it('ApiError의 code에 매핑된 사용자 친화 메시지를 우선 반환한다', () => {
    const err = new ApiError({
      status: 400,
      code: ErrorCode.INTAKE_SNOOZE_LIMIT_EXCEEDED,
      message: 'raw server message',
    });

    expect(getErrorMessage(err)).toBe('다시 알림은 최대 3회까지만 설정할 수 있습니다.');

    const mismatchErr = new ApiError({
      status: 400,
      code: ErrorCode.USER_PASSWORD_MISMATCH,
      message: 'raw mismatch',
    });
    expect(getErrorMessage(mismatchErr)).toBe('현재 비밀번호가 일치하지 않습니다.');

    const socialPwErr = new ApiError({
      status: 400,
      code: ErrorCode.USER_PASSWORD_CHANGE_NOT_ALLOWED,
      message: 'raw social',
    });
    expect(getErrorMessage(socialPwErr)).toBe('소셜 로그인 계정은 비밀번호를 변경할 수 없습니다.');

    const shareErr = new ApiError({
      status: 400,
      code: ErrorCode.SHARE_INVITE_INVALID,
      message: 'expired',
    });
    expect(getErrorMessage(shareErr)).toBe('유효하지 않거나 만료된 공유 코드입니다.');

    const mfdsErr = new ApiError({
      status: 502,
      code: ErrorCode.DRUG_EXTERNAL_API_ERROR,
      message: 'mfds timeout',
    });
    expect(getErrorMessage(mfdsErr)).toBe(ERROR_MESSAGES.DRUG_EXTERNAL_API_ERROR);
  });

  it('오프라인·타임아웃·502/503/504 일시 장애에 대해 상황별 사용자 친화 메시지를 반환한다', () => {
    const onLineSpy = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    expect(
      getErrorMessage(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_OFFLINE,
          message: 'Network Error',
          networkCode: 'ERR_NETWORK',
        }),
      ),
    ).toBe(TRANSIENT_ERROR_MESSAGES.OFFLINE);

    onLineSpy.mockReturnValue(true);
    expect(
      getErrorMessage(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_TIMEOUT,
          message: 'timeout of 8000ms exceeded',
          networkCode: 'ECONNABORTED',
        }),
      ),
    ).toBe(TRANSIENT_ERROR_MESSAGES.TIMEOUT);

    expect(
      getErrorMessage(
        new ApiError({
          status: 502,
          code: TransientErrorCode.HTTP_502,
          message: 'Bad Gateway',
        }),
      ),
    ).toBe(TRANSIENT_ERROR_MESSAGES.HTTP_502);

    expect(
      getErrorMessage(
        new ApiError({
          status: 503,
          code: ErrorCode.COMMON_INTERNAL_ERROR,
          message: 'Service Unavailable',
        }),
      ),
    ).toBe(TRANSIENT_ERROR_MESSAGES.HTTP_503);

    expect(
      getErrorMessage(
        new ApiError({
          status: 504,
          code: TransientErrorCode.HTTP_504,
          message: 'Gateway Timeout',
        }),
      ),
    ).toBe(TRANSIENT_ERROR_MESSAGES.HTTP_504);

    expect(
      getErrorMessage(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_ERROR,
          message: 'Network Error',
          networkCode: 'ERR_NETWORK',
        }),
      ),
    ).toBe(TRANSIENT_ERROR_MESSAGES.NETWORK_ERROR);
  });

  it('매핑되지 않은 에러 코드는 서버 메시지 또는 기본 메시지를 반환한다', () => {
    const unknownApiErr = new ApiError({
      status: 500,
      code: 'UNKNOWN_CUSTOM_CODE',
      message: '커스텀 오류 메시지',
    });

    expect(getErrorMessage(unknownApiErr)).toBe('커스텀 오류 메시지');
    expect(getErrorMessage(new Error('일반 오류'))).toBe('일반 오류');
    expect(getErrorMessage(null, '기본 안내')).toBe('기본 안내');
  });
});
