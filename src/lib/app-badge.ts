interface BadgingNavigator {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
}

function getBadgingNavigator(): BadgingNavigator | null {
  if (typeof navigator === 'undefined') {
    return null;
  }
  return navigator as unknown as BadgingNavigator;
}

/** 현재 브라우저·PWA 런타임이 W3C Badging API를 지원하는지 확인한다 */
export function isAppBadgeSupported(): boolean {
  const nav = getBadgingNavigator();
  return Boolean(
    nav && typeof nav.setAppBadge === 'function' && typeof nav.clearAppBadge === 'function',
  );
}

/**
 * 미읽음 알림 건수를 앱 아이콘 배지에 동기화한다.
 * 1 이상이면 정수 개수를 표시하고, 0 이하이면 배지를 초기화한다.
 */
export async function syncAppBadge(unreadCount: number): Promise<boolean> {
  const nav = getBadgingNavigator();
  if (!nav || typeof nav.setAppBadge !== 'function' || typeof nav.clearAppBadge !== 'function') {
    return false;
  }

  try {
    const normalized = Number.isFinite(unreadCount) ? Math.floor(unreadCount) : 0;
    if (normalized > 0) {
      await nav.setAppBadge(normalized);
    } else {
      await nav.clearAppBadge();
    }
    return true;
  } catch {
    return false;
  }
}

/** 앱 아이콘 배지를 안전하게 초기화한다 */
export async function clearAppBadge(): Promise<boolean> {
  const nav = getBadgingNavigator();
  if (!nav || typeof nav.clearAppBadge !== 'function') {
    return false;
  }

  try {
    await nav.clearAppBadge();
    return true;
  } catch {
    return false;
  }
}
