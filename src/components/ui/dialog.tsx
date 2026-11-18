import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { shouldIgnoreDialogBackdropDismiss } from '@/components/ui/date-picker';
import { cn } from '@/lib/utils';

let cachedSupportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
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

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

function closeImmediate(dialog: HTMLDialogElement) {
  dialog.removeAttribute('data-closing');
  if (typeof dialog.close === 'function') {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
}

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
  hideCloseButton?: boolean;
}

/**
 * 네이티브 <dialog> 기반 모달 다이얼로그.
 * showModal()로 top-layer·포커스 격리·Esc 닫기를 브라우저 기본 기능으로 처리한다.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  dismissible = true,
  hideCloseButton = false,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const pressedOutsideRef = useRef(false);
  const closeEpochRef = useRef(0);

  const closeWithTransition = useCallback((dialog: HTMLDialogElement) => {
    if (!dialog.open) {
      dialog.removeAttribute('data-closing');
      return;
    }

    if (supportsTopLayerExit() || typeof dialog.getAnimations !== 'function') {
      closeImmediate(dialog);
      return;
    }

    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length === 0) {
      closeImmediate(dialog);
      return;
    }

    const epoch = ++closeEpochRef.current;
    void Promise.race([
      Promise.allSettled(animations.map((animation) => animation.finished)),
      new Promise<void>((resolve) => window.setTimeout(resolve, 400)),
    ]).then(() => {
      if (closeEpochRef.current !== epoch || !dialog.hasAttribute('data-closing')) {
        return;
      }
      closeImmediate(dialog);
    });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      closeEpochRef.current += 1;
      dialog.removeAttribute('data-closing');

      // 모달 전환 시 퇴장 애니메이션 중인 이전 다이얼로그를 먼저 닫아 트리거 포커스 복귀 후 새 모달이 열리도록 보장
      if (typeof document !== 'undefined') {
        for (const closingDialog of document.querySelectorAll<HTMLDialogElement>(
          'dialog[open][data-closing]',
        )) {
          if (closingDialog !== dialog) {
            closeImmediate(closingDialog);
          }
        }
      }

      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }

      // 기본 닫기 버튼이 첫 포커스를 가로채지 않도록 지정된 우선 포커스 대상이 있으면 이동
      const preferredFocus = dialog.querySelector<HTMLElement>(
        '[data-autofocus="true"]:not([disabled]), [autofocus]:not([disabled])',
      );
      if (preferredFocus && document.activeElement !== preferredFocus) {
        preferredFocus.focus();
      }
    } else if (dialog.open) {
      closeWithTransition(dialog);
    }
  }, [open, closeWithTransition]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      onOpenChange(false);
    };

    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onOpenChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleCancel = (event: Event) => {
      if (!dismissible) {
        event.preventDefault();
        return;
      }
      if (!supportsTopLayerExit() && typeof dialog.getAnimations === 'function') {
        event.preventDefault();
        closeWithTransition(dialog);
      }
    };

    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, [dismissible, closeWithTransition]);

  // 배경 클릭 닫기는 열린 DatePicker 팝오버가 있을 때 팝오버만 먼저 닫히도록 직접 제어한다.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const isOutside = (event: PointerEvent) => {
      if ((event.target as Element | null)?.closest?.('[data-datepicker-popover]')) {
        return false;
      }
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!dismissible || shouldIgnoreDialogBackdropDismiss()) {
        pressedOutsideRef.current = false;
        return;
      }
      pressedOutsideRef.current = isOutside(event);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (
        dismissible &&
        pressedOutsideRef.current &&
        !shouldIgnoreDialogBackdropDismiss() &&
        isOutside(event)
      ) {
        closeWithTransition(dialog);
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dismissible, closeWithTransition]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      {...({ closedby: dismissible ? 'closerequest' : 'none' } as Record<string, string>)}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-border-subtle bg-surface p-4 text-foreground shadow-lg sm:p-6',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id={titleId} className="text-xl font-bold text-foreground">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {!hideCloseButton && dismissible && (
          <button
            type="button"
            onClick={() => closeWithTransition(dialogRef.current!)}
            aria-label="닫기"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-[color,background-color,transform] hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-5">{children}</div>
    </dialog>
  );
}
