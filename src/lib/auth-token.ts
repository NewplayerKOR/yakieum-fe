let accessToken: string | null = null;
let onAuthExpiredHandler: (() => void) | null = null;
let onAuthRefreshTransientHandler: (() => void) | null = null;

/** 메모리 내 Access Token 조회 */
export function getAccessToken(): string | null {
  return accessToken;
}

/** 메모리 내 Access Token 저장 */
export function setAccessToken(token: string): void {
  accessToken = token;
}

/** 메모리 내 Access Token 제거 */
export function clearAccessToken(): void {
  accessToken = null;
}

/** 토큰 재발급 실패 시 실행할 콜백(예: 로그인 페이지 이동) 등록 */
export function setOnAuthExpired(handler: (() => void) | null): void {
  onAuthExpiredHandler = handler;
}

/** 등록된 인증 만료 콜백 실행 */
export function notifyAuthExpired(): void {
  onAuthExpiredHandler?.();
}

/** 토큰 재발급 일시 장애 시 복구 대기를 알릴 콜백 등록 */
export function setOnAuthRefreshTransientFailure(handler: (() => void) | null): void {
  onAuthRefreshTransientHandler = handler;
}

/** 등록된 토큰 재발급 일시 장애 콜백 실행 */
export function notifyAuthRefreshTransientFailure(): void {
  onAuthRefreshTransientHandler?.();
}
