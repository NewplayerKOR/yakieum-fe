import type { FieldError } from './api';

/** 백엔드 표준 에러 코드 카탈로그 (23종) */
export const ErrorCode = {
  COMMON_INVALID_INPUT: 'COMMON_INVALID_INPUT',
  COMMON_METHOD_NOT_ALLOWED: 'COMMON_METHOD_NOT_ALLOWED',
  COMMON_INTERNAL_ERROR: 'COMMON_INTERNAL_ERROR',
  AUTH_UNAUTHORIZED: 'AUTH_UNAUTHORIZED',
  AUTH_INVALID_CREDENTIALS: 'AUTH_INVALID_CREDENTIALS',
  AUTH_REFRESH_TOKEN_EXPIRED: 'AUTH_REFRESH_TOKEN_EXPIRED',
  AUTH_OAUTH2_EXCHANGE_FAILED: 'AUTH_OAUTH2_EXCHANGE_FAILED',
  USER_EMAIL_DUPLICATED: 'USER_EMAIL_DUPLICATED',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  PROFILE_NOT_FOUND: 'PROFILE_NOT_FOUND',
  PROFILE_ACCESS_DENIED: 'PROFILE_ACCESS_DENIED',
  PROFILE_OWNER_ONLY: 'PROFILE_OWNER_ONLY',
  PROFILE_SELF_DELETE_FORBIDDEN: 'PROFILE_SELF_DELETE_FORBIDDEN',
  SHARE_INVITE_INVALID: 'SHARE_INVITE_INVALID',
  SHARE_ALREADY_MEMBER: 'SHARE_ALREADY_MEMBER',
  DRUG_NOT_FOUND: 'DRUG_NOT_FOUND',
  DRUG_EXTERNAL_API_ERROR: 'DRUG_EXTERNAL_API_ERROR',
  MEDICATION_NOT_FOUND: 'MEDICATION_NOT_FOUND',
  SCHEDULE_NOT_FOUND: 'SCHEDULE_NOT_FOUND',
  SCHEDULE_INVALID_CONFIG: 'SCHEDULE_INVALID_CONFIG',
  INTAKE_LOG_NOT_FOUND: 'INTAKE_LOG_NOT_FOUND',
  INTAKE_SNOOZE_LIMIT_EXCEEDED: 'INTAKE_SNOOZE_LIMIT_EXCEEDED',
  INTAKE_INVALID_STATUS_TRANSITION: 'INTAKE_INVALID_STATUS_TRANSITION',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** 표준 에러 코드별 사용자 친화 메시지 */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  COMMON_INVALID_INPUT: '입력한 값을 다시 확인해 주세요.',
  COMMON_METHOD_NOT_ALLOWED: '지원하지 않는 요청 방식입니다.',
  COMMON_INTERNAL_ERROR: '일시적인 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
  AUTH_UNAUTHORIZED: '로그인이 필요하거나 인증이 만료되었습니다.',
  AUTH_INVALID_CREDENTIALS: '이메일 또는 비밀번호가 올바르지 않습니다.',
  AUTH_REFRESH_TOKEN_EXPIRED: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
  AUTH_OAUTH2_EXCHANGE_FAILED: '소셜 로그인 처리 중 문제가 발생했습니다. 다시 시도해 주세요.',
  USER_EMAIL_DUPLICATED: '이미 가입된 이메일 주소입니다.',
  USER_NOT_FOUND: '회원 정보를 찾을 수 없습니다.',
  PROFILE_NOT_FOUND: '프로필 정보를 찾을 수 없습니다.',
  PROFILE_ACCESS_DENIED: '이 프로필에 대한 수정 또는 접근 권한이 없습니다.',
  PROFILE_OWNER_ONLY: '프로필 소유자만 수행할 수 있는 작업입니다.',
  PROFILE_SELF_DELETE_FORBIDDEN: '기본 본인 프로필은 삭제할 수 없습니다.',
  SHARE_INVITE_INVALID: '유효하지 않거나 만료된 공유 코드입니다.',
  SHARE_ALREADY_MEMBER: '이미 해당 프로필을 공유받고 있거나 소유자입니다.',
  DRUG_NOT_FOUND: '의약품 정보를 찾을 수 없습니다.',
  DRUG_EXTERNAL_API_ERROR: '의약품 공공데이터 조회에 실패했습니다. 잠시 후 다시 시도해 주세요.',
  MEDICATION_NOT_FOUND: '등록된 복용 약물을 찾을 수 없습니다.',
  SCHEDULE_NOT_FOUND: '복약 스케줄을 찾을 수 없습니다.',
  SCHEDULE_INVALID_CONFIG: '선택한 스케줄 유형에 맞는 시간 설정을 입력해 주세요.',
  INTAKE_LOG_NOT_FOUND: '복약 기록을 찾을 수 없습니다.',
  INTAKE_SNOOZE_LIMIT_EXCEEDED: '다시 알림은 최대 3회까지만 설정할 수 있습니다.',
  INTAKE_INVALID_STATUS_TRANSITION: '현재 복약 상태에서는 해당 동작을 수행할 수 없습니다.',
};

/** API 요청 실패 시 정규화된 도메인 에러 객체 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: FieldError[];

  constructor(params: {
    status: number;
    code: string;
    message: string;
    errors?: FieldError[];
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.errors = params.errors;
  }
}

export function isErrorCode(code: string): code is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code);
}

/** 에러 객체에서 사용자에게 보여줄 친화 메시지 추출 */
export function getErrorMessage(
  error: unknown,
  fallback = '요청을 처리하는 중 오류가 발생했습니다.',
): string {
  if (error instanceof ApiError) {
    if (isErrorCode(error.code)) {
      return ERROR_MESSAGES[error.code];
    }
    return error.message || fallback;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
