import { describe, expect, it } from 'vitest';
import { ApiError, ERROR_MESSAGES, ErrorCode, getErrorMessage } from './error-codes';

describe('표준 ErrorCode 및 에러 메시지 매핑', () => {
  it('23개 표준 ErrorCode 모두 비어 있지 않은 사용자 친화 메시지를 가진다', () => {
    const codes = Object.values(ErrorCode);
    expect(codes).toHaveLength(23);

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

    const shareErr = new ApiError({
      status: 400,
      code: ErrorCode.SHARE_INVITE_INVALID,
      message: 'expired',
    });
    expect(getErrorMessage(shareErr)).toBe('유효하지 않거나 만료된 공유 코드입니다.');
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
