import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getSafetyOnboardingDoneKey,
  isSafetyOnboardingCompleted,
  markSafetyOnboardingCompleted,
  shouldShowSafetyOnboarding,
} from '@/lib/safety-onboarding';
import {
  LEGACY_STORAGE_KEYS,
  LEGACY_STORAGE_PREFIXES,
  STORAGE_KEYS,
  STORAGE_PREFIXES,
  migrateLegacyStorage,
  migrateLegacyStorageKey,
} from '@/lib/storage-migration';

describe('storage-migration (phill-log -> yakieum 1회 자동 마이그레이션)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('migrateLegacyStorage 호출 시 구 phill-log-* 단일·접두사 키를 모두 yakieum-*로 1회 이관하고 구 키를 정리한다', () => {
    localStorage.setItem(LEGACY_STORAGE_KEYS.THEME, 'dark');
    localStorage.setItem(LEGACY_STORAGE_KEYS.ACTIVE_PROFILE_ID, '12');
    localStorage.setItem(
      LEGACY_STORAGE_KEYS.LAST_USER,
      JSON.stringify({ userId: 1, email: 'user@yakieum.com', name: '홍길동' }),
    );
    localStorage.setItem(
      LEGACY_STORAGE_KEYS.OFFLINE_INTAKE_QUEUE,
      JSON.stringify([{ userId: 1, profileId: 12, logId: 501, status: 'TAKEN' }]),
    );
    localStorage.setItem(
      `${LEGACY_STORAGE_PREFIXES.SNAPSHOT}u:1:profiles`,
      JSON.stringify({ savedAt: '2026-11-25T00:00:00.000Z', data: [{ profileId: 12 }] }),
    );
    localStorage.setItem(
      `${LEGACY_STORAGE_PREFIXES.SNAPSHOT}u:1:p:12:medications`,
      JSON.stringify({ savedAt: '2026-11-25T00:00:00.000Z', data: [] }),
    );
    localStorage.setItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE}12`, '1');
    localStorage.setItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE}15`, '1');
    localStorage.setItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER}7`, '1');
    localStorage.setItem('unrelated-app-key', 'keep-me');

    migrateLegacyStorage();

    expect(localStorage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID)).toBe('12');
    expect(localStorage.getItem(STORAGE_KEYS.LAST_USER)).toContain('홍길동');
    expect(localStorage.getItem(STORAGE_KEYS.OFFLINE_INTAKE_QUEUE)).toContain('501');
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SNAPSHOT}u:1:profiles`)).toContain(
      '"profileId":12',
    );
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SNAPSHOT}u:1:p:12:medications`)).toContain(
      '"data":[]',
    );
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE}12`)).toBe('1');
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE}15`)).toBe(
      '1',
    );
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER}7`)).toBe('1');
    expect(localStorage.getItem('unrelated-app-key')).toBe('keep-me');

    // 모든 구 phill-log-* 키가 정리되었는지 검증
    expect(Object.keys(localStorage).some((key) => key.startsWith('phill-log-'))).toBe(false);

    // 2회 호출해도 기존 yakieum-* 값을 유지하며 멱등하게 동작한다
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    migrateLegacyStorage();
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
  });

  it('신규 yakieum-* 키가 이미 존재하면 값을 덮어쓰지 않고 구 phill-log-* 키만 제거한다', () => {
    localStorage.setItem(STORAGE_KEYS.THEME, 'light');
    localStorage.setItem(LEGACY_STORAGE_KEYS.THEME, 'dark');
    localStorage.setItem(`${STORAGE_PREFIXES.SNAPSHOT}u:1:profiles`, '{"savedAt":"new","data":[]}');
    localStorage.setItem(
      `${LEGACY_STORAGE_PREFIXES.SNAPSHOT}u:1:profiles`,
      '{"savedAt":"old","data":[1]}',
    );

    migrateLegacyStorage();

    expect(localStorage.getItem(STORAGE_KEYS.THEME)).toBe('light');
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.THEME)).toBeNull();
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SNAPSHOT}u:1:profiles`)).toBe(
      '{"savedAt":"new","data":[]}',
    );
    expect(localStorage.getItem(`${LEGACY_STORAGE_PREFIXES.SNAPSHOT}u:1:profiles`)).toBeNull();
  });

  it('localStorage 쓰기 실패(QuotaExceededError 등) 시 데이터 유실을 막기 위해 구 키를 삭제하지 않는다', () => {
    localStorage.setItem(LEGACY_STORAGE_KEYS.THEME, 'dark');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const migrated = migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.THEME, STORAGE_KEYS.THEME);

    expect(migrated).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.THEME)).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.THEME)).toBe('dark');
  });

  it('safety-onboarding 모듈은 구 phill-log-safety-onboarding-* 키를 자동 이관하고 완료 처리 시 구 키까지 정리한다', () => {
    localStorage.setItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE}31`, '1');
    localStorage.setItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER}9`, '1');

    expect(shouldShowSafetyOnboarding(31, 9)).toBe(true);
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE}31`)).toBe(
      '1',
    );
    expect(
      localStorage.getItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE}31`),
    ).toBeNull();

    markSafetyOnboardingCompleted(31, 9);

    expect(getSafetyOnboardingDoneKey(31)).toBe('yakieum-safety-onboarding-done:31');
    expect(isSafetyOnboardingCompleted(31)).toBe(true);
    expect(shouldShowSafetyOnboarding(31, 9)).toBe(false);
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_PROFILE}31`)).toBeNull();
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER}9`)).toBeNull();
    expect(
      localStorage.getItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_PENDING_USER}9`),
    ).toBeNull();

    // 구 완료 플래그도 자동 이관되어 재노출되지 않는다
    localStorage.setItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE}44`, '1');
    expect(isSafetyOnboardingCompleted(44)).toBe(true);
    expect(localStorage.getItem(`${STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE}44`)).toBe('1');
    expect(localStorage.getItem(`${LEGACY_STORAGE_PREFIXES.SAFETY_ONBOARDING_DONE}44`)).toBeNull();
  });
});
