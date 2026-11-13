/** 공통 성공 API 응답 래퍼 */
export interface ApiResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: T;
  timestamp: string;
}

/** 페이지네이션 응답 래퍼 */
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
}

/** 필드 유효성 검증 오류 항목 */
export interface FieldError {
  field: string;
  value: string;
  reason: string;
}

/** 공통 실패 API 응답 래퍼 */
export interface ApiErrorResponse {
  success: false;
  code: string;
  message: string;
  errors?: FieldError[];
  timestamp?: string;
}
