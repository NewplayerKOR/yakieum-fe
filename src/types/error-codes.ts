import type { FieldError } from './api';

/** 백엔드 표준 에러 코드 카탈로그 (39종) */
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
  USER_PASSWORD_MISMATCH: 'USER_PASSWORD_MISMATCH',
  USER_PASSWORD_CHANGE_NOT_ALLOWED: 'USER_PASSWORD_CHANGE_NOT_ALLOWED',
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
  NOTIFICATION_NOT_FOUND: 'NOTIFICATION_NOT_FOUND',
  MEDICATION_NOT_PRN: 'MEDICATION_NOT_PRN',
  PRN_SAFETY_GUARD_TRIGGERED: 'PRN_SAFETY_GUARD_TRIGGERED',
  PRN_INTAKE_LOG_NOT_FOUND: 'PRN_INTAKE_LOG_NOT_FOUND',
  SYMPTOM_LOG_NOT_FOUND: 'SYMPTOM_LOG_NOT_FOUND',
  AUTH_PASSWORD_RESET_TOKEN_INVALID: 'AUTH_PASSWORD_RESET_TOKEN_INVALID',
  OCR_INVALID_IMAGE: 'OCR_INVALID_IMAGE',
  OCR_EXTERNAL_API_ERROR: 'OCR_EXTERNAL_API_ERROR',
  PROFILE_IMAGE_INVALID: 'PROFILE_IMAGE_INVALID',
  STORAGE_UPLOAD_FAILED: 'STORAGE_UPLOAD_FAILED',
  AUTH_EMAIL_VERIFICATION_INVALID: 'AUTH_EMAIL_VERIFICATION_INVALID',
  AUTH_EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED: 'AUTH_EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED',
  AUTH_EMAIL_VERIFICATION_COOLDOWN: 'AUTH_EMAIL_VERIFICATION_COOLDOWN',
  AUTH_EMAIL_SEND_FAILED: 'AUTH_EMAIL_SEND_FAILED',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** 보안 필터 계층 Rate Limiting 응답 코드 (HTTP 429) */
export const RATE_LIMIT_ERROR_CODE = 'COMMON_TOO_MANY_REQUESTS' as const;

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
  USER_PASSWORD_MISMATCH: '현재 비밀번호가 일치하지 않습니다.',
  USER_PASSWORD_CHANGE_NOT_ALLOWED: '소셜 로그인 계정은 비밀번호를 변경할 수 없습니다.',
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
  NOTIFICATION_NOT_FOUND: '알림 이력을 찾을 수 없습니다.',
  MEDICATION_NOT_PRN: '필요시 복용(PRN) 약물이 아닙니다.',
  PRN_SAFETY_GUARD_TRIGGERED: '최소 복용 간격 또는 1일 최대 복용 횟수를 초과했습니다.',
  PRN_INTAKE_LOG_NOT_FOUND: '필요시 복용 기록을 찾을 수 없습니다.',
  SYMPTOM_LOG_NOT_FOUND: '증상·이상반응 기록을 찾을 수 없습니다.',
  AUTH_PASSWORD_RESET_TOKEN_INVALID: '비밀번호 재설정 링크가 유효하지 않거나 만료되었습니다.',
  OCR_INVALID_IMAGE: '지원하지 않는 이미지 형식이거나 파일 크기가 10MB를 초과했습니다.',
  OCR_EXTERNAL_API_ERROR: '처방전 분석 서버 연동에 실패했습니다. 잠시 후 다시 시도해 주세요.',
  PROFILE_IMAGE_INVALID: '지원하지 않는 프로필 이미지 형식이거나 파일 크기가 5MB를 초과했습니다.',
  STORAGE_UPLOAD_FAILED: '프로필 이미지 저장소 연동에 실패했습니다. 잠시 후 다시 시도해 주세요.',
  AUTH_EMAIL_VERIFICATION_INVALID:
    '이메일 인증코드 또는 인증 토큰이 유효하지 않거나 만료되었습니다.',
  AUTH_EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED:
    '이메일 인증코드 입력 허용 횟수(5회)를 초과했습니다. 인증코드를 다시 요청해 주세요.',
  AUTH_EMAIL_VERIFICATION_COOLDOWN:
    '인증코드 재발송 대기 시간 중이거나 일일 발송 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.',
  AUTH_EMAIL_SEND_FAILED: '인증 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.',
};

/** 클라이언트 측 오프라인·타임아웃·게이트웨이 일시 장애 코드 */
export const TransientErrorCode = {
  NETWORK_OFFLINE: 'NETWORK_OFFLINE',
  NETWORK_TIMEOUT: 'NETWORK_TIMEOUT',
  NETWORK_ERROR: 'NETWORK_ERROR',
  HTTP_502: 'HTTP_502',
  HTTP_503: 'HTTP_503',
  HTTP_504: 'HTTP_504',
} as const;

export const TRANSIENT_ERROR_MESSAGES = {
  OFFLINE: '인터넷 연결이 끊어져 있습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
  TIMEOUT: '요청 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.',
  NETWORK_ERROR: '서버에 연결할 수 없습니다. 네트워크 상태나 서버 점검 여부를 확인한 뒤 다시 시도해 주세요.',
  HTTP_502: '서버 게이트웨이 연결이 원활하지 않습니다(502). 잠시 후 다시 시도해 주세요.',
  HTTP_503: '서버가 일시 점검 중이거나 재시작하고 있습니다(503). 잠시 후 다시 시도해 주세요.',
  HTTP_504: '서버 응답 대기 시간이 초과되었습니다(504). 잠시 후 다시 시도해 주세요.',
} as const;

/** API 요청 실패 시 정규화된 도메인 에러 객체 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: FieldError[];
  readonly networkCode?: string;
  readonly retryAfterSeconds?: number | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    errors?: FieldError[];
    networkCode?: string;
    retryAfterSeconds?: number | null;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.errors = params.errors;
    this.networkCode = params.networkCode;
    this.retryAfterSeconds = params.retryAfterSeconds ?? null;
  }
}

export function isErrorCode(code: string): code is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code);
}

function resolveTransientMessage(params: {
  status: number;
  code?: string;
  networkCode?: string;
}): string | null {
  const { status, code, networkCode } = params;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (
    code === TransientErrorCode.NETWORK_TIMEOUT ||
    networkCode === 'ECONNABORTED' ||
    networkCode === 'ETIMEDOUT'
  ) {
    return TRANSIENT_ERROR_MESSAGES.TIMEOUT;
  }

  if (
    code === TransientErrorCode.NETWORK_OFFLINE ||
    (isOffline && (status === 0 || networkCode === 'ERR_NETWORK'))
  ) {
    return TRANSIENT_ERROR_MESSAGES.OFFLINE;
  }

  if (status === 502 || code === TransientErrorCode.HTTP_502) {
    return TRANSIENT_ERROR_MESSAGES.HTTP_502;
  }

  if (status === 503 || code === TransientErrorCode.HTTP_503) {
    return TRANSIENT_ERROR_MESSAGES.HTTP_503;
  }

  if (status === 504 || code === TransientErrorCode.HTTP_504) {
    return TRANSIENT_ERROR_MESSAGES.HTTP_504;
  }

  if (
    code === TransientErrorCode.NETWORK_ERROR ||
    status === 0 ||
    networkCode === 'ERR_NETWORK'
  ) {
    return TRANSIENT_ERROR_MESSAGES.NETWORK_ERROR;
  }

  return null;
}

/** 에러 객체에서 사용자에게 보여줄 친화 메시지 추출 */
export function getErrorMessage(
  error: unknown,
  fallback = '요청을 처리하는 중 오류가 발생했습니다.',
): string {
  if (error instanceof ApiError) {
    // 429 AUTH_EMAIL_VERIFICATION_COOLDOWN, 502 AUTH_EMAIL_SEND_FAILED·STORAGE_UPLOAD_FAILED 등
    // 백엔드 명시적 도메인 에러 코드를 일반 429·일시 장애 문구보다 우선 표시한다
    if (error.code !== ErrorCode.COMMON_INTERNAL_ERROR && isErrorCode(error.code)) {
      return ERROR_MESSAGES[error.code];
    }

    if (error.status === 429 || error.code === RATE_LIMIT_ERROR_CODE) {
      if (
        typeof error.retryAfterSeconds === 'number' &&
        Number.isFinite(error.retryAfterSeconds) &&
        error.retryAfterSeconds > 0
      ) {
        return `요청이 너무 많습니다. ${Math.ceil(error.retryAfterSeconds)}초 후 다시 시도해 주세요.`;
      }
      return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    }

    const transientMessage = resolveTransientMessage({
      status: error.status,
      code: error.code,
      networkCode: error.networkCode,
    });
    if (transientMessage) {
      return transientMessage;
    }

    if (isErrorCode(error.code)) {
      return ERROR_MESSAGES[error.code];
    }

    return error.message || fallback;
  }

  if (typeof error === 'object' && error !== null && 'isAxiosError' in error) {
    const axiosLike = error as {
      code?: string;
      message?: string;
      response?: { status?: number };
    };
    const transientMessage = resolveTransientMessage({
      status: axiosLike.response?.status ?? 0,
      networkCode: axiosLike.code,
    });
    if (transientMessage) {
      return transientMessage;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
