import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  LEGACY_STORAGE_KEYS,
  STORAGE_KEYS,
  migrateLegacyStorageKey,
  removeLegacyStorageKey,
} from '@/lib/storage-migration';

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = STORAGE_KEYS.THEME;

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemePreference {
  try {
    migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.THEME, THEME_STORAGE_KEY);
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
  } catch {
    // 저장소 접근 제한 환경에서는 시스템 기본값 사용
  }
  return 'system';
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const THEME_META_COLORS: Record<'light' | 'dark', string> = {
  light: '#faf9f6',
  dark: '#121314',
};

function syncColorSchemeMeta(theme: ThemePreference, resolvedTheme: 'light' | 'dark') {
  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  const content = theme === 'system' ? 'light dark' : theme;
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute('content', content);
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', THEME_META_COLORS[resolvedTheme]);
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);

  const setTheme = useCallback(
    (next: ThemePreference) => {
      const nextResolved = next === 'system' ? systemTheme : next;
      setThemeState(next);
      syncColorSchemeMeta(next, nextResolved);
      try {
        if (next === 'system') {
          localStorage.removeItem(THEME_STORAGE_KEY);
        } else {
          localStorage.setItem(THEME_STORAGE_KEY, next);
        }
        removeLegacyStorageKey(LEGACY_STORAGE_KEYS.THEME);
      } catch {
        // 저장소 쓰기 실패 시에도 현재 세션 테마는 유지
      }
    },
    [systemTheme],
  );

  const resolvedTheme = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    syncColorSchemeMeta(theme, resolvedTheme);
  }, [theme, resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) {
        return;
      }
      const next =
        event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system';
      const nextResolved = next === 'system' ? getSystemTheme() : next;
      setThemeState(next);
      syncColorSchemeMeta(next, nextResolved);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

/** 현재 테마 상태 및 전환 함수 조회 */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme은 ThemeProvider 내부에서 사용해야 합니다.');
  }
  return ctx;
}
