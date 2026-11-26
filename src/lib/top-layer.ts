let cachedSupportsDisplayTransition: boolean | undefined;

/**
 * 브라우저가 `transition-behavior: allow-discrete`로 `display` 전환을 실제로 수행하는지 프로브한다.
 * Firefox 129+는 `CSS.supports('transition-behavior', 'allow-discrete')`가 true여도
 * `display` 전환을 수행하지 않으므로 임시 요소의 computed display를 직접 확인한다.
 */
export function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) {
    return cachedSupportsDisplayTransition;
  }
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !document.body ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete')
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

/** Top-Layer 요소(`<dialog>`, `[popover]`)의 순수 CSS 퇴장 전환(`overlay` + discrete `display`) 지원 여부 */
export function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

/** `<dialog>`의 `data-closing` 속성을 정리하고 즉시 닫는다 */
export function closeDialogImmediate(dialog: HTMLDialogElement): void {
  dialog.removeAttribute('data-closing');
  if (typeof dialog.close === 'function') {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
}

/** 테스트 간 기능 감지 캐시 초기화용 헬퍼 */
export function resetTopLayerFeatureCacheForTest(): void {
  cachedSupportsDisplayTransition = undefined;
}
