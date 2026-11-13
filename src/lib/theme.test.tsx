import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ThemeProvider } from './theme';

describe('ThemeProvider 및 ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '<meta name="color-scheme" content="light dark" />';
  });

  it('초기 상태는 system이며 라이트/다크 전환 시 localStorage와 meta 태그가 동기화된다', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const meta = document.querySelector('meta[name="color-scheme"]');
    expect(meta).toHaveAttribute('content', 'light dark');

    fireEvent.click(screen.getByRole('button', { name: '다크 테마' }));
    expect(localStorage.getItem('phill-log-theme')).toBe('dark');
    expect(meta).toHaveAttribute('content', 'dark');

    fireEvent.click(screen.getByRole('button', { name: '라이트 테마' }));
    expect(localStorage.getItem('phill-log-theme')).toBe('light');
    expect(meta).toHaveAttribute('content', 'light');

    fireEvent.click(screen.getByRole('button', { name: /시스템 설정 따름/ }));
    expect(localStorage.getItem('phill-log-theme')).toBeNull();
    expect(meta).toHaveAttribute('content', 'light dark');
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
});
