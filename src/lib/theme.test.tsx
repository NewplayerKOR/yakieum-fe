import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LEGACY_STORAGE_KEYS } from './storage-migration';
import { THEME_STORAGE_KEY, ThemeProvider } from './theme';

describe('ThemeProvider 및 ThemeToggle', () => {
  let originalMatchMedia: PropertyDescriptor | undefined;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.removeProperty('color-scheme');
    originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    document.head.innerHTML =
      '<meta name="color-scheme" content="light dark" /><meta name="theme-color" content="#faf9f6" />';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.removeProperty('color-scheme');
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', originalMatchMedia);
    } else {
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('초기 상태는 system이며 라이트/다크 전환 시 localStorage, meta(only light), data-theme, 인라인 colorScheme이 동기화된다', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const meta = document.querySelector('meta[name="color-scheme"]');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    expect(meta).toHaveAttribute('content', 'light dark');
    expect(themeColorMeta).toHaveAttribute('content', '#faf9f6');
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(document.documentElement.style.colorScheme).toBe('');

    expect(THEME_STORAGE_KEY).toBe('yakieum-theme');

    fireEvent.click(screen.getByRole('button', { name: '다크 테마' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(meta).toHaveAttribute('content', 'dark');
    expect(themeColorMeta).toHaveAttribute('content', '#121314');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: '라이트 테마' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(meta).toHaveAttribute('content', 'only light');
    expect(themeColorMeta).toHaveAttribute('content', '#faf9f6');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(document.documentElement.style.colorScheme).toMatch(/^(only light|light only)$/);

    fireEvent.click(screen.getByRole('button', { name: /시스템 설정 따름/ }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(meta).toHaveAttribute('content', 'light dark');
    expect(themeColorMeta).toHaveAttribute('content', '#faf9f6');
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(document.documentElement.style.colorScheme).toBe('');
  });

  it('구 phill-log-theme 키가 존재하면 yakieum-theme로 1회 이관하고 구 키를 제거한다', () => {
    localStorage.setItem(LEGACY_STORAGE_KEYS.THEME, 'dark');

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.THEME)).toBeNull();
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#121314',
    );
  });

  it('index.html 메타데이터와 FOUC 방지 스크립트가 yakieum-theme 우선 및 phill-log-theme 폴백을 지원한다', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('<title>약이음 (yakieum)</title>');
    expect(html).toContain(
      'content="약과 사람을 잇는 복약 알림, 원터치 복약 체크 및 다중 프로필 관리 서비스"',
    );

    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    expect(scriptMatch).not.toBeNull();
    const inlineScript = scriptMatch![1];

    // 1. 구 phill-log-theme만 있을 때 FOUC 방지 폴백 동작
    localStorage.clear();
    localStorage.setItem(LEGACY_STORAGE_KEYS.THEME, 'dark');
    document.head.innerHTML =
      '<meta name="color-scheme" content="light dark" /><meta name="theme-color" content="#faf9f6" />';
    vm.runInNewContext(inlineScript, { localStorage, document, window });
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#121314',
    );

    // 2. yakieum-theme와 phill-log-theme가 함께 있으면 yakieum-theme(only light)가 우선한다
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    document.head.innerHTML =
      '<meta name="color-scheme" content="light dark" /><meta name="theme-color" content="#faf9f6" />';
    vm.runInNewContext(inlineScript, { localStorage, document, window });
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute(
      'content',
      'only light',
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(document.documentElement.style.colorScheme).toMatch(/^(only light|light only)$/);
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#faf9f6',
    );

    // 3. 저장값이 없으면 system(light dark)로 복귀하고 data-theme와 인라인 color-scheme을 정리한다
    localStorage.clear();
    document.head.innerHTML =
      '<meta name="color-scheme" content="only light" /><meta name="theme-color" content="#faf9f6" />';
    vm.runInNewContext(inlineScript, { localStorage, document, window });
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute(
      'content',
      'light dark',
    );
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(document.documentElement.style.colorScheme).toBe('');
  });

  it('모바일 2-state 컴팩트 토글은 현재 렌더링 테마의 반대로 전환하고 OS 테마와 일치하면 저장값을 제거한다', () => {
    let matchesDark = true;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        get matches() {
          return query === '(prefers-color-scheme: dark)' ? matchesDark : false;
        },
        media: query,
        onchange: null,
        addEventListener: (_event: string, cb: (event: MediaQueryListEvent) => void) =>
          listeners.add(cb),
        removeEventListener: (_event: string, cb: (event: MediaQueryListEvent) => void) =>
          listeners.delete(cb),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    render(
      <ThemeProvider>
        <ThemeToggle mode="two-state" />
      </ThemeProvider>,
    );

    // OS 다크 + system 상태 → 버튼은 라이트 테마로 전환을 안내
    const toLightBtn = screen.getByRole('button', { name: '라이트 테마로 전환' });
    expect(toLightBtn).not.toHaveAttribute('aria-pressed');
    fireEvent.click(toLightBtn);

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute(
      'content',
      'only light',
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(document.documentElement.style.colorScheme).toMatch(/^(only light|light only)$/);

    // OS가 라이트로 바뀌어도 저장된 'light' 고정값은 소급 삭제하지 않는다
    act(() => {
      matchesDark = false;
      const event = { matches: false } as MediaQueryListEvent;
      listeners.forEach((cb) => cb(event));
    });
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    // 라이트 상태에서 토글 → 목표(dark)가 현재 OS(light)와 다르므로 'dark' 저장
    fireEvent.click(screen.getByRole('button', { name: '다크 테마로 전환' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    // 다크 상태에서 다시 토글 → 목표(light)가 현재 OS(light)와 일치하므로 저장값 제거(system 복귀)
    fireEvent.click(screen.getByRole('button', { name: '라이트 테마로 전환' }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute(
      'content',
      'light dark',
    );
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(document.documentElement.style.colorScheme).toBe('');
  });

  it('system 모드에서 OS 다크 모드 변경 시 theme-color와 data-theme가 즉시 반영된다', () => {
    let matchesDark = false;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        get matches() {
          return query === '(prefers-color-scheme: dark)' ? matchesDark : false;
        },
        media: query,
        onchange: null,
        addEventListener: (_event: string, cb: (event: MediaQueryListEvent) => void) =>
          listeners.add(cb),
        removeEventListener: (_event: string, cb: (event: MediaQueryListEvent) => void) =>
          listeners.delete(cb),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    expect(themeColorMeta).toHaveAttribute('content', '#faf9f6');

    act(() => {
      matchesDark = true;
      const event = { matches: true } as MediaQueryListEvent;
      listeners.forEach((cb) => cb(event));
    });

    expect(themeColorMeta).toHaveAttribute('content', '#121314');
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute(
      'content',
      'light dark',
    );

    act(() => {
      matchesDark = false;
      const event = { matches: false } as MediaQueryListEvent;
      listeners.forEach((cb) => cb(event));
    });

    expect(themeColorMeta).toHaveAttribute('content', '#faf9f6');
  });

  it('다크 모드 --border-subtle 토큰은 --bg-surface 및 --bg-subtle과 구분되는 색상을 유지한다', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    const extractDarkColor = (token: string) => {
      const match = css.match(new RegExp(`${token}:\\s*light-dark\\([^,]+,\\s*([^)]+)\\)`));
      return match?.[1]?.trim().toLowerCase() ?? null;
    };

    const bgSurfaceDark = extractDarkColor('--bg-surface');
    const bgSubtleDark = extractDarkColor('--bg-subtle');
    const borderSubtleDark = extractDarkColor('--border-subtle');
    const borderDefaultDark = extractDarkColor('--border-default');

    expect(borderSubtleDark).not.toBeNull();
    expect(borderSubtleDark).not.toBe(bgSurfaceDark);
    expect(borderSubtleDark).not.toBe(bgSubtleDark);
    expect(borderDefaultDark).not.toBe(bgSurfaceDark);
    expect(borderDefaultDark).not.toBe(borderSubtleDark);

    for (const prefix of ['--severity-danger', '--severity-warning', '--severity-info']) {
      expect(extractDarkColor(`${prefix}-bg`)).not.toBeNull();
      expect(extractDarkColor(`${prefix}-fg`)).not.toBeNull();
      expect(extractDarkColor(`${prefix}-border`)).not.toBeNull();
      expect(extractDarkColor(`${prefix}-fg`)).not.toBe(extractDarkColor(`${prefix}-bg`));
      expect(extractDarkColor(`${prefix}-border`)).not.toBe(bgSurfaceDark);
    }
  });

  it('index.css의 모든 var(--token) 참조가 정의되어 있고 adherence-progress 등급 색상이 3:1 이상 대비를 충족한다', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

    const definedTokens = new Set<string>();
    for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
      definedTokens.add(match[1]);
    }

    const undefinedRefs: string[] = [];
    for (const match of css.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
      if (!definedTokens.has(match[1])) {
        undefinedRefs.push(match[1]);
      }
    }
    expect(undefinedRefs).toEqual([]);

    const parseLightDark = (token: string) => {
      const match = css.match(new RegExp(`${token}:\\s*light-dark\\(([^,]+),\\s*([^)]+)\\)`));
      expect(match, `${token} light-dark() 정의 필요`).not.toBeNull();
      return { light: match![1].trim(), dark: match![2].trim() };
    };

    const relativeLuminance = (hex: string) => {
      const clean = hex.replace('#', '');
      const channels = [0, 2, 4].map((offset) => {
        const c = parseInt(clean.slice(offset, offset + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };

    const contrastRatio = (hexA: string, hexB: string) => {
      const lumA = relativeLuminance(hexA);
      const lumB = relativeLuminance(hexB);
      const lighter = Math.max(lumA, lumB);
      const darker = Math.min(lumA, lumB);
      return (lighter + 0.05) / (darker + 0.05);
    };

    const surface = parseLightDark('--bg-surface');
    const subtle = parseLightDark('--bg-subtle');
    const canvas = parseLightDark('--bg-canvas');
    const sageBg = parseLightDark('--brand-sage-bg');

    expect(canvas.dark.toLowerCase()).toBe('#121314');
    expect(surface.dark.toLowerCase()).toBe('#1a1b1e');
    expect(subtle.dark.toLowerCase()).toBe('#242629');
    expect(sageBg.dark.toLowerCase()).toBe('#1b2a27');

    for (const textToken of ['--text-primary', '--text-secondary', '--text-muted']) {
      const text = parseLightDark(textToken);
      expect(contrastRatio(text.light, surface.light)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(text.light, subtle.light)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(text.dark, surface.dark)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(text.dark, subtle.dark)).toBeGreaterThanOrEqual(4.5);
    }

    for (const iconToken of ['--icon-default', '--icon-muted', '--icon-brand']) {
      const icon = parseLightDark(iconToken);
      expect(contrastRatio(icon.light, surface.light)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(icon.light, subtle.light)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(icon.dark, surface.dark)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(icon.dark, subtle.dark)).toBeGreaterThanOrEqual(3);
    }

    const iconOnSage = parseLightDark('--icon-on-sage');
    expect(contrastRatio(iconOnSage.light, sageBg.light)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(iconOnSage.dark, sageBg.dark)).toBeGreaterThanOrEqual(3);

    for (const fillToken of ['--status-taken-fg', '--status-pending-fg', '--status-missed-fg']) {
      const fill = parseLightDark(fillToken);
      expect(contrastRatio(fill.light, surface.light)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(fill.light, subtle.light)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(fill.dark, surface.dark)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(fill.dark, subtle.dark)).toBeGreaterThanOrEqual(3);
    }

    expect(css).toContain(
      'scrollbar-color: light-dark(#94a3b8, #52525b) light-dark(#f1f5f9, #1a1b1e);',
    );
    expect(css).toContain('rgb(9 10 12 / 0.6)');
    expect(css).toContain('color-scheme: only light;');
    expect(css).toContain('&[data-theme="light"]');
    expect(css).toContain('&[data-theme="dark"]');
    expect(css).toContain('meta[name="color-scheme"][content="only light"]');
    expect(css).toContain('scroll-padding-top: calc(5rem + env(safe-area-inset-top, 0px));');
    expect(css).toContain('scroll-padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px));');
    expect(css).toContain('@media (width >= 64rem)');
    expect(css).toContain('scroll-padding-bottom: calc(2rem + env(safe-area-inset-bottom, 0px));');
    expect(css).toContain('@media (width >= 80rem)');
    expect(css).toContain('container-type: inline-size;');
  });
});
