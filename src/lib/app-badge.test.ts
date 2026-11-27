import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAppBadge, isAppBadgeSupported, syncAppBadge } from './app-badge';

const originalSetAppBadge = (navigator as Navigator & { setAppBadge?: unknown }).setAppBadge;
const originalClearAppBadge = (navigator as Navigator & { clearAppBadge?: unknown }).clearAppBadge;

function setNavigatorBadging(
  setAppBadge?: (contents?: number) => Promise<void>,
  clearAppBadgeFn?: () => Promise<void>,
) {
  Object.defineProperty(navigator, 'setAppBadge', {
    configurable: true,
    value: setAppBadge,
  });
  Object.defineProperty(navigator, 'clearAppBadge', {
    configurable: true,
    value: clearAppBadgeFn,
  });
}

describe('W3C Badging API 공용 유틸리티 (app-badge)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'setAppBadge', {
      configurable: true,
      value: originalSetAppBadge,
    });
    Object.defineProperty(navigator, 'clearAppBadge', {
      configurable: true,
      value: originalClearAppBadge,
    });
  });

  it('Badging API 지원 여부를 판별하고 미지원 환경에서는 예외 없이 false를 반환한다', async () => {
    setNavigatorBadging(undefined, undefined);

    expect(isAppBadgeSupported()).toBe(false);
    expect(await syncAppBadge(3)).toBe(false);
    expect(await clearAppBadge()).toBe(false);
  });

  it('unreadCount가 1 이상이면 정수 개수로 setAppBadge를 호출하고 0 이하·비정상 값이면 clearAppBadge를 호출한다', async () => {
    const setMock = vi.fn().mockResolvedValue(undefined);
    const clearMock = vi.fn().mockResolvedValue(undefined);
    setNavigatorBadging(setMock, clearMock);

    expect(isAppBadgeSupported()).toBe(true);

    expect(await syncAppBadge(4)).toBe(true);
    expect(setMock).toHaveBeenLastCalledWith(4);

    expect(await syncAppBadge(2.9)).toBe(true);
    expect(setMock).toHaveBeenLastCalledWith(2);

    expect(await syncAppBadge(0)).toBe(true);
    expect(clearMock).toHaveBeenCalledTimes(1);

    expect(await syncAppBadge(-3)).toBe(true);
    expect(clearMock).toHaveBeenCalledTimes(2);

    expect(await syncAppBadge(Number.NaN)).toBe(true);
    expect(clearMock).toHaveBeenCalledTimes(3);

    expect(await clearAppBadge()).toBe(true);
    expect(clearMock).toHaveBeenCalledTimes(4);
  });

  it('setAppBadge 또는 clearAppBadge가 거부(reject)되어도 예외를 삼키고 false를 반환한다', async () => {
    const setMock = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    const clearMock = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    setNavigatorBadging(setMock, clearMock);

    expect(await syncAppBadge(1)).toBe(false);
    expect(await syncAppBadge(0)).toBe(false);
    expect(await clearAppBadge()).toBe(false);
  });
});
