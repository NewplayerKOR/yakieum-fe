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
});
