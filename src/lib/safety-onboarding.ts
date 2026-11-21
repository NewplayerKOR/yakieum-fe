const SAFETY_ONBOARDING_DONE_PREFIX = 'phill-log-safety-onboarding-done:';
const SAFETY_ONBOARDING_PENDING_PROFILE_PREFIX = 'phill-log-safety-onboarding-pending-profile:';
const SAFETY_ONBOARDING_PENDING_USER_PREFIX = 'phill-log-safety-onboarding-pending-user:';

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장소 접근 제한 환경 무시
  }
}

function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 저장소 접근 제한 환경 무시
  }
}

export function getSafetyOnboardingDoneKey(profileId: number): string {
  return `${SAFETY_ONBOARDING_DONE_PREFIX}${profileId}`;
}

/** 신규 회원가입·최초 소셜 로그인 직후 1회성 안전 온보딩 카드 노출을 예약한다 */
export function markSafetyOnboardingPending(
  profileId?: number | null,
  userId?: number | null,
): void {
  if (typeof profileId === 'number' && Number.isInteger(profileId) && profileId > 0) {
    safeSetItem(`${SAFETY_ONBOARDING_PENDING_PROFILE_PREFIX}${profileId}`, '1');
  }
  if (typeof userId === 'number' && Number.isInteger(userId) && userId > 0) {
    safeSetItem(`${SAFETY_ONBOARDING_PENDING_USER_PREFIX}${userId}`, '1');
  }
}

/** 해당 프로필의 안전 온보딩이 이미 완료(저장 또는 닫기)되었는지 확인한다 */
export function isSafetyOnboardingCompleted(profileId: number): boolean {
  return safeGetItem(getSafetyOnboardingDoneKey(profileId)) === '1';
}

/** 홈 진입 시 1회성 안전 온보딩 카드를 표시해야 하는지 판별한다 */
export function shouldShowSafetyOnboarding(profileId: number, userId?: number | null): boolean {
  if (!Number.isInteger(profileId) || profileId <= 0) {
    return false;
  }
  if (isSafetyOnboardingCompleted(profileId)) {
    return false;
  }
  if (safeGetItem(`${SAFETY_ONBOARDING_PENDING_PROFILE_PREFIX}${profileId}`) === '1') {
    return true;
  }
  if (
    typeof userId === 'number' &&
    Number.isInteger(userId) &&
    userId > 0 &&
    safeGetItem(`${SAFETY_ONBOARDING_PENDING_USER_PREFIX}${userId}`) === '1'
  ) {
    return true;
  }
  return false;
}

/** 안전 온보딩 완료(저장 또는 닫기)를 프로필별로 기록하고 pending 플래그를 정리한다 */
export function markSafetyOnboardingCompleted(
  profileId: number,
  userId?: number | null,
): void {
  safeSetItem(getSafetyOnboardingDoneKey(profileId), '1');
  safeRemoveItem(`${SAFETY_ONBOARDING_PENDING_PROFILE_PREFIX}${profileId}`);
  if (typeof userId === 'number' && Number.isInteger(userId) && userId > 0) {
    safeRemoveItem(`${SAFETY_ONBOARDING_PENDING_USER_PREFIX}${userId}`);
  }
}
