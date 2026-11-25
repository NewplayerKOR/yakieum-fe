/**
 * 리브랜딩(phill-log -> yakieum)에 따른 브라우저 localStorage 키 상수 및 1회 자동 마이그레이션 유틸리티.
 * 구 브랜드 키 상수는 본 모듈 한 곳에서만 관리한다.
 */

export const LEGACY_STORAGE_KEYS = {
  THEME: 'phill-log-theme',
  ACTIVE_PROFILE_ID: 'phill-log-active-profile-id',
  LAST_USER: 'phill-log-last-user',
  OFFLINE_INTAKE_QUEUE: 'phill-log-offline-intake-queue',
} as const;

export const LEGACY_STORAGE_PREFIXES = {
  SNAPSHOT: 'phill-log-snapshot:v1:',
  SAFETY_ONBOARDING_DONE: 'phill-log-safety-onboarding-done:',
  SAFETY_ONBOARDING_PENDING_PROFILE: 'phill-log-safety-onboarding-pending-profile:',
  SAFETY_ONBOARDING_PENDING_USER: 'phill-log-safety-onboarding-pending-user:',
} as const;

export const STORAGE_KEYS = {
  THEME: 'yakieum-theme',
  ACTIVE_PROFILE_ID: 'yakieum-active-profile-id',
  LAST_USER: 'yakieum-last-user',
  OFFLINE_INTAKE_QUEUE: 'yakieum-offline-intake-queue',
} as const;

export const STORAGE_PREFIXES = {
  SNAPSHOT: 'yakieum-snapshot:v1:',
  SAFETY_ONBOARDING_DONE: 'yakieum-safety-onboarding-done:',
  SAFETY_ONBOARDING_PENDING_PROFILE: 'yakieum-safety-onboarding-pending-profile:',
  SAFETY_ONBOARDING_PENDING_USER: 'yakieum-safety-onboarding-pending-user:',
} as const;

/**
 * 단일 구(phill-log) localStorage 키를 신규(yakieum) 키로 안전하게 1회 이관하고 구 키를 정리한다.
 * - 신규 키가 이미 존재하면 덮어쓰지 않고 구 키만 제거한다.
 * - 저장소 쓰기(QuotaExceededError 등) 실패 시 데이터 유실을 막기 위해 구 키를 보존한다.
 */
export function migrateLegacyStorageKey(legacyKey: string, nextKey: string): boolean {
  if (typeof localStorage === 'undefined' || legacyKey === nextKey) {
    return false;
  }

  try {
    const legacyValue = localStorage.getItem(legacyKey);
    if (legacyValue === null) {
      return false;
    }

    const existingNextValue = localStorage.getItem(nextKey);
    if (existingNextValue === null) {
      localStorage.setItem(nextKey, legacyValue);
    }

    localStorage.removeItem(legacyKey);
    return true;
  } catch {
    // 저장소 접근 제한 또는 용량 초과 시 구 키를 보존하고 예외를 전파하지 않음
    return false;
  }
}

/**
 * 접두사 기반 구(phill-log) localStorage 키 전체를 신규(yakieum) 접두사로 이관한다.
 * 순회 중 인덱스 변동을 피하기 위해 대상 키 목록을 먼저 수집한 뒤 이관한다.
 */
export function migrateLegacyStoragePrefix(legacyPrefix: string, nextPrefix: string): number {
  if (typeof localStorage === 'undefined' || legacyPrefix === nextPrefix) {
    return 0;
  }

  try {
    const matchedLegacyKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(legacyPrefix)) {
        matchedLegacyKeys.push(key);
      }
    }

    let migratedCount = 0;
    for (const legacyKey of matchedLegacyKeys) {
      const nextKey = `${nextPrefix}${legacyKey.slice(legacyPrefix.length)}`;
      if (migrateLegacyStorageKey(legacyKey, nextKey)) {
        migratedCount += 1;
      }
    }
    return migratedCount;
  } catch {
    return 0;
  }
}

/** 잔존 구(phill-log) localStorage 키를 안전하게 제거한다 */
export function removeLegacyStorageKey(legacyKey: string): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.removeItem(legacyKey);
  } catch {
    // 저장소 접근 제한 환경 무시
  }
}

/**
 * 앱 기동 시 구(phill-log) localStorage 키 전체를 약이음(yakieum) 키로 1회 자동 이관한다.
 * 용량 한계 시 핵심 사용자 상태(테마·인증·오프라인 큐·온보딩)가 먼저 보존되도록 스냅샷 캐시보다 우선 이관한다.
 */
export function migrateLegacyStorage(): void {
  // 1. 핵심 단일 키 우선 이관
  migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.THEME, STORAGE_KEYS.THEME);
  migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.ACTIVE_PROFILE_ID, STORAGE_KEYS.ACTIVE_PROFILE_ID);
  migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.LAST_USER, STORAGE_KEYS.LAST_USER);
  migrateLegacyStorageKey(
    LEGACY_STORAGE_KEYS.OFFLINE_INTAKE_QUEUE,
    STORAGE_KEYS.OFFLINE_INTAKE_QUEUE,
  );

  // 2. 안전 온보딩 접두사 키 이관
  migrateLegacyStoragePrefix(
    LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE,
    STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE,
  );
  migrateLegacyStoragePrefix(
    LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE,
    STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE,
  );
  migrateLegacyStoragePrefix(
    LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER,
    STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER,
  );

  // 3. 읽기 전용 오프라인 스냅샷 캐시 이관 (상대적으로 용량이 크므로 마지막 실행)
  migrateLegacyStoragePrefix(LEGACY_STORAGE_PREFIXES.SNAPSHOT, STORAGE_PREFIXES.SNAPSHOT);
}
