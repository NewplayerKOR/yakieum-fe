let cachedSupportsDisplayTransition: boolean | undefined;
let floatingPopoverDismissedInPointerGesture = false;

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

/**
 * DatePicker·TimePicker 등 중첩 플로팅 팝오버가 외부 클릭으로 닫히는 단일 포인터 제스처 동안
 * 부모 `<dialog showModal()>`의 배경 클릭 닫힘을 차단한다.
 */
export function markFloatingPopoverDismissedInPointerGesture(): void {
  floatingPopoverDismissedInPointerGesture = true;
  if (typeof window === 'undefined') {
    return;
  }
  const resetFlag = () => {
    window.setTimeout(() => {
      floatingPopoverDismissedInPointerGesture = false;
    }, 0);
  };
  window.addEventListener('pointerup', resetFlag, { once: true, capture: true });
  window.addEventListener('pointercancel', resetFlag, { once: true, capture: true });
}

/**
 * Dialog 외부 클릭 핸들러가 열린 플로팅 팝오버(DatePicker·TimePicker)를 닫는 단일 포인터 제스처까지
 * 부모 모달 닫힘으로 이어지지 않도록 현재 제스처·열림 상태를 판별한다.
 */
export function shouldIgnoreDialogBackdropDismiss(): boolean {
  if (floatingPopoverDismissedInPointerGesture) {
    return true;
  }
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    if (
      document.querySelector(
        '[data-floating-popover]:popover-open, [data-datepicker-popover]:popover-open, [data-timepicker-popover]:popover-open',
      )
    ) {
      return true;
    }
  } catch {
    // `:popover-open` 미지원 환경(jsdom 등)에서는 data-open 속성으로 폴백
  }
  return Boolean(
    document.querySelector(
      '[data-floating-popover][data-open="true"], [data-datepicker-popover][data-open="true"], [data-timepicker-popover][data-open="true"]',
    ),
  );
}

/** 테스트 간 기능 감지 및 제스처 가드 캐시 초기화용 헬퍼 */
export function resetTopLayerFeatureCacheForTest(): void {
  cachedSupportsDisplayTransition = undefined;
  floatingPopoverDismissedInPointerGesture = false;
}
