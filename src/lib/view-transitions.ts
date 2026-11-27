import { flushSync } from 'react-dom';

export interface RunViewTransitionOptions {
  /** 전환 완료 후 접근성 포커스를 이동할 요소 선택자 (예: `'#main-content h1, #main-content'`) */
  focusSelector?: string;
  /** 전환 완료 후 직접 포커스를 이동할 대상 요소 */
  focusElement?: HTMLElement | null;
}

interface DocumentWithViewTransition {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => {
    finished?: Promise<unknown>;
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function routeFocusAfterTransition(options?: RunViewTransitionOptions): void {
  if (typeof document === 'undefined' || !options) {
    return;
  }

  const applyFocus = () => {
    const target =
      options.focusElement ??
      (options.focusSelector ? document.querySelector<HTMLElement>(options.focusSelector) : null);
    if (!target) {
      return;
    }
    if (!target.hasAttribute('tabindex') && target.tabIndex < 0) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => applyFocus());
  } else {
    queueMicrotask(applyFocus);
  }
}

/**
 * `document.startViewTransition` 기반 SPA 뷰 전환 유틸리티.
 * - API 미지원 브라우저 또는 `prefers-reduced-motion: reduce` 환경에서는 즉시 DOM을 갱신한다.
 * - 전환 직후 지정된 주요 헤딩·패널로 포커스를 라우팅해 키보드·스크린리더 컨텍스트를 유지한다.
 */
export async function runViewTransition(
  updateDom: () => void | Promise<void>,
  options?: RunViewTransitionOptions,
): Promise<void> {
  if (typeof document === 'undefined') {
    await updateDom();
    return;
  }

  const doc = document as unknown as DocumentWithViewTransition;
  if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
    await updateDom();
    routeFocusAfterTransition(options);
    return;
  }

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        void updateDom();
      });
    });

    if (transition?.finished && typeof transition.finished.finally === 'function') {
      await transition.finished
        .catch(() => undefined)
        .finally(() => {
          routeFocusAfterTransition(options);
        });
    } else {
      routeFocusAfterTransition(options);
    }
  } catch {
    await updateDom();
    routeFocusAfterTransition(options);
  }
}
