import { afterEach, describe, expect, it, vi } from 'vitest';
import { runViewTransition } from './view-transitions';

describe('runViewTransition SPA 뷰 전환 유틸리티', () => {
  const originalStartViewTransition = (
    document as unknown as { startViewTransition?: unknown }
  ).startViewTransition;
  const originalMatchMedia = window.matchMedia;
  const originalRaf = window.requestAnimationFrame;

  afterEach(() => {
    document.body.innerHTML = '';
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: originalStartViewTransition,
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    window.requestAnimationFrame = originalRaf;
    vi.restoreAllMocks();
  });

  it('startViewTransition 지원 및 no-preference 환경에서 전환 래핑 후 지정 헤딩으로 포커스를 이동한다', async () => {
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    };
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => ({ matches: false })),
    });

    const heading = document.createElement('h1');
    heading.id = 'target-heading';
    heading.textContent = '새 화면';
    document.body.appendChild(heading);

    const startSpy = vi.fn((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startSpy,
    });

    const updateDom = vi.fn();
    await runViewTransition(updateDom, { focusSelector: '#target-heading' });

    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(updateDom).toHaveBeenCalledTimes(1);
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toBe(heading);
  });

  it('startViewTransition 미지원 환경에서는 즉시 DOM을 갱신하고 포커스를 라우팅한다', async () => {
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    };
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const heading = document.createElement('h1');
    heading.id = 'fallback-heading';
    document.body.appendChild(heading);

    const updateDom = vi.fn();
    await runViewTransition(updateDom, { focusElement: heading });

    expect(updateDom).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(heading);
  });

  it('prefers-reduced-motion: reduce 환경에서는 startViewTransition을 호출하지 않고 즉시 갱신한다', async () => {
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    };
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({ matches: query.includes('reduce') })),
    });

    const startSpy = vi.fn();
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startSpy,
    });

    const updateDom = vi.fn();
    await runViewTransition(updateDom);

    expect(startSpy).not.toHaveBeenCalled();
    expect(updateDom).toHaveBeenCalledTimes(1);
  });
});
