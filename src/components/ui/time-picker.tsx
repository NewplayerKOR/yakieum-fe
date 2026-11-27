import { Check, Clock, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { Button } from '@/components/ui/button';
import { markFloatingPopoverDismissedInPointerGesture } from '@/lib/top-layer';
import { cn } from '@/lib/utils';

export type Meridiem = 'AM' | 'PM';

export interface ParsedTime12 {
  period: Meridiem;
  hour12: string;
  minute: string;
}

const TIME_24_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const HOURS_12 = Array.from({ length: 12 }, (_, idx) => String(idx + 1));
const MINUTES_STEP_5 = Array.from({ length: 12 }, (_, idx) => String(idx * 5).padStart(2, '0'));
const MINUTES_STEP_1 = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0'));

export const QUICK_TIME_PRESETS = [
  { label: '08:00', value: '08:00', spoken: '오전 8시' },
  { label: '12:30', value: '12:30', spoken: '오후 12시 30분' },
  { label: '18:30', value: '18:30', spoken: '오후 6시 30분' },
  { label: '22:00', value: '22:00', spoken: '오후 10시' },
] as const;

const SUPPORTS_POPOVER =
  typeof HTMLElement !== 'undefined' &&
  Object.hasOwn(HTMLElement.prototype, 'popover') &&
  'showPopover' in HTMLElement.prototype;

const MOBILE_SHEET_BREAKPOINT_PX = 640;

/** 24시간 `"HH:mm"` 문자열을 12시간제 `{ period, hour12, minute }`로 분해한다. */
export function parseTime24(value: string): ParsedTime12 | null {
  const match = TIME_24_PATTERN.exec(value.trim());
  if (!match) {
    return null;
  }

  const hour24 = Number(match[1]);
  const minute = match[2];
  const period: Meridiem = hour24 >= 12 ? 'PM' : 'AM';
  const hour12Num = hour24 % 12 === 0 ? 12 : hour24 % 12;

  return {
    period,
    hour12: String(hour12Num),
    minute,
  };
}

/** 12시간제 `{ period, hour12, minute }`를 24시간 `"HH:mm"` 문자열로 조합한다. */
export function formatTime24(period: Meridiem, hour12: string, minute: string): string {
  const h = Number(hour12);
  if (!Number.isInteger(h) || h < 1 || h > 12) {
    return '';
  }

  let hour24: number;
  if (period === 'AM') {
    hour24 = h === 12 ? 0 : h;
  } else {
    hour24 = h === 12 ? 12 : h + 12;
  }

  const safeMinute = String(Number(minute)).padStart(2, '0');
  return `${String(hour24).padStart(2, '0')}:${safeMinute}`;
}

/** 24시간 `"HH:mm"` 문자열을 사용자 표시용 `"오전 08:30"` 형태로 포맷한다. */
export function formatTimeDisplay12(value: string): string {
  const parsed = parseTime24(value);
  if (!parsed) {
    return '';
  }
  const periodText = parsed.period === 'AM' ? '오전' : '오후';
  const paddedHour = parsed.hour12.padStart(2, '0');
  return `${periodText} ${paddedHour}:${parsed.minute}`;
}

function formatDraftDisplay(draft: ParsedTime12): string {
  const periodText = draft.period === 'AM' ? '오전' : '오후';
  return `${periodText} ${draft.hour12.padStart(2, '0')}:${draft.minute.padStart(2, '0')}`;
}

interface WheelOption {
  value: string;
  label: string;
}

interface TimeWheelColumnProps {
  label: string;
  options: readonly WheelOption[];
  selectedValue: string;
  onSelect: (value: string) => void;
  open: boolean;
}

/**
 * CSS `scroll-snap-type: y mandatory` + `scrollsnapchange`(`IntersectionObserver` 폴백) +
 * 클릭·키보드 화살표 동시 선택을 지원하는 단일 스크롤 스냅 휠 컬럼.
 */
function TimeWheelColumn({
  label,
  options,
  selectedValue,
  onSelect,
  open,
}: TimeWheelColumnProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const suppressSyncUntilRef = useRef(0);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const scrollOptionToCenter = useCallback((targetValue: string, behavior: ScrollBehavior) => {
    const listEl = listRef.current;
    if (!listEl) {
      return;
    }
    const targetBtn = listEl.querySelector<HTMLButtonElement>(
      `[data-wheel-value="${targetValue}"]`,
    );
    if (!targetBtn) {
      return;
    }
    const targetTop =
      targetBtn.offsetTop - Math.max(0, (listEl.clientHeight - targetBtn.clientHeight) / 2);
    suppressSyncUntilRef.current = Date.now() + 200;
    if (typeof listEl.scrollTo === 'function') {
      listEl.scrollTo({ top: Math.max(0, targetTop), behavior });
    } else {
      listEl.scrollTop = Math.max(0, targetTop);
    }
  }, []);

  // 패널 오픈 또는 분 단위 목록 전환 시 현재 선택 값을 중앙으로 정렬
  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    scrollOptionToCenter(selectedValue, 'instant' as ScrollBehavior);
  }, [open, options.length, scrollOptionToCenter, selectedValue]);

  // `scrollsnapchange` 우선 구독 + 미지원 브라우저(Firefox/Safari) IntersectionObserver 폴백
  useEffect(() => {
    if (!open) {
      return;
    }
    const listEl = listRef.current;
    if (!listEl) {
      return;
    }

    const supportsScrollSnapChange =
      typeof HTMLElement !== 'undefined' && 'onscrollsnapchange' in HTMLElement.prototype;

    if (supportsScrollSnapChange) {
      const handleSnapChange = (event: Event) => {
        if (Date.now() < suppressSyncUntilRef.current) {
          return;
        }
        const snapEvent = event as Event & { snapTargetBlock?: Element | null };
        const nextVal = snapEvent.snapTargetBlock?.getAttribute('data-wheel-value');
        if (nextVal) {
          onSelectRef.current(nextVal);
        }
      };
      listEl.addEventListener('scrollsnapchange', handleSnapChange);
      return () => {
        listEl.removeEventListener('scrollsnapchange', handleSnapChange);
      };
    }

    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const items = Array.from(listEl.querySelectorAll<HTMLButtonElement>('[data-wheel-value]'));
    if (items.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < suppressSyncUntilRef.current) {
          return;
        }
        const intersecting = entries.filter((entry) => entry.isIntersecting);
        if (intersecting.length === 0) {
          return;
        }
        const listRect = listEl.getBoundingClientRect();
        const centerY = listRect.top + listRect.height / 2;
        let closest: Element | null = null;
        let minDistance = Number.POSITIVE_INFINITY;
        for (const entry of intersecting) {
          const rect = entry.boundingClientRect;
          const dist = Math.abs(rect.top + rect.height / 2 - centerY);
          if (dist < minDistance) {
            minDistance = dist;
            closest = entry.target;
          }
        }
        const nextVal = closest?.getAttribute('data-wheel-value');
        if (nextVal) {
          onSelectRef.current(nextVal);
        }
      },
      {
        root: listEl,
        rootMargin: '-38% 0px -38% 0px',
        threshold: [0.5, 0.9],
      },
    );

    for (const item of items) {
      observer.observe(item);
    }

    return () => {
      observer.disconnect();
    };
  }, [open, options.length]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = options.findIndex((opt) => opt.value === selectedValue);
    let nextIndex = currentIndex >= 0 ? currentIndex : 0;

    if (event.key === 'ArrowDown') {
      nextIndex = Math.min(options.length - 1, nextIndex + 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = Math.max(0, nextIndex - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = options.length - 1;
    } else if (event.key === 'PageDown') {
      nextIndex = Math.min(options.length - 1, nextIndex + 3);
    } else if (event.key === 'PageUp') {
      nextIndex = Math.max(0, nextIndex - 3);
    } else {
      return;
    }

    event.preventDefault();
    const target = options[nextIndex];
    if (target) {
      onSelect(target.value);
      scrollOptionToCenter(target.value, 'smooth');
    }
  };

  return (
    <div className="min-w-0 space-y-1">
      <p className="text-center text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="time-wheel-frame relative rounded-xl border border-border-subtle bg-subtle/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 top-1/2 h-11 -translate-y-1/2 rounded-lg border border-primary/40 bg-sage/55"
        />
        <div
          ref={listRef}
          role="listbox"
          aria-label={label}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          className="time-wheel-column relative h-44 overflow-y-auto overscroll-contain px-1 py-[66px] focus:outline-none"
        >
          {options.map((opt) => {
            const isSelected = opt.value === selectedValue;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                data-wheel-value={opt.value}
                onClick={() => {
                  onSelect(opt.value);
                  scrollOptionToCenter(opt.value, 'smooth');
                }}
                className={cn(
                  'time-wheel-item flex h-11 w-full cursor-pointer items-center justify-center rounded-lg text-base tabular-nums transition-colors',
                  isSelected
                    ? 'font-bold text-primary'
                    : 'font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface TimePickerProps {
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  allowClear?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  ariaLabel?: string;
  /** 접근성 라벨 구분용 접두어 (예: "아침", "복용") */
  labelPrefix?: string;
  className?: string;
}

/**
 * 모바일 친화 단일 Top-Layer 통합 시간 피커.
 * 단일 트리거 탭으로 빠른 시각 1-Tap 칩 + `[오전 | 오후]` + `시`/`분` 스크롤 스냅 휠을 한 번에 열어
 * `[적용]` 1회로 24시간 `"HH:mm"` 문자열을 확정한다.
 */
export function TimePicker({
  id,
  ref,
  value,
  onChange,
  onBlur,
  disabled = false,
  allowClear = false,
  ariaInvalid,
  ariaDescribedBy,
  ariaLabel,
  labelPrefix,
  className,
}: TimePickerProps) {
  const parsed = parseTime24(value);
  const displayValue = formatTimeDisplay12(value);
  const prefixText = labelPrefix ? `${labelPrefix} ` : '';

  const [open, setOpen] = useState(false);
  const [isInlineFallback, setIsInlineFallback] = useState(false);
  const [isMobileSheet, setIsMobileSheet] = useState(false);
  const [minuteStep, setMinuteStep] = useState<5 | 1>(5);
  const [draft, setDraft] = useState<ParsedTime12>({
    period: 'AM',
    hour12: '8',
    minute: '00',
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closingFromTriggerRef = useRef(false);
  const pendingBlurRef = useRef(false);
  const popoverId = useId();

  const setTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      triggerRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const hourOptions = useMemo<WheelOption[]>(
    () => HOURS_12.map((h) => ({ value: h, label: `${h}시` })),
    [],
  );

  const minuteOptions = useMemo<WheelOption[]>(
    () =>
      (minuteStep === 5 ? MINUTES_STEP_5 : MINUTES_STEP_1).map((m) => ({
        value: m,
        label: `${m}분`,
      })),
    [minuteStep],
  );

  const notifyBlurOnce = useCallback(() => {
    if (!pendingBlurRef.current) {
      return;
    }
    pendingBlurRef.current = false;
    onBlur?.();
  }, [onBlur]);

  const closePopover = useCallback(
    (restoreFocus = false) => {
      const popoverEl = popoverRef.current;
      if (popoverEl && typeof popoverEl.hidePopover === 'function') {
        try {
          if (popoverEl.matches(':popover-open')) {
            popoverEl.hidePopover();
          }
        } catch {
          // jsdom 등 미지원 환경 폴백
        }
      }
      closingFromTriggerRef.current = false;
      setOpen(false);
      notifyBlurOnce();
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    },
    [notifyBlurOnce],
  );

  const applyPopoverGeometry = useCallback(() => {
    const triggerEl = triggerRef.current;
    const popoverEl = popoverRef.current;
    if (!triggerEl || !popoverEl || isInlineFallback) {
      return;
    }

    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768;
    const narrowViewport = viewportW < MOBILE_SHEET_BREAKPOINT_PX;

    if (narrowViewport) {
      popoverEl.dataset.mobileSheet = 'true';
      popoverEl.dataset.placement = 'bottom';
      popoverEl.style.top = 'auto';
      popoverEl.style.left = '8px';
      popoverEl.style.right = '8px';
      popoverEl.style.bottom = 'max(8px, env(safe-area-inset-bottom, 0px))';
      return;
    }

    delete popoverEl.dataset.mobileSheet;
    const rect = triggerEl.getBoundingClientRect();
    const margin = 8;
    const estimatedWidth = Math.min(340, Math.max(300, viewportW - margin * 2));
    const estimatedHeight = 390;

    const popoverRect = popoverEl.getBoundingClientRect();
    const popoverWidth =
      popoverRect.width > 0 ? popoverRect.width : estimatedWidth;
    const popoverHeight =
      popoverRect.height > 0 ? popoverRect.height : estimatedHeight;

    let left = rect.left;
    if (left + popoverWidth > viewportW - margin) {
      left = Math.max(margin, viewportW - popoverWidth - margin);
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    let top = rect.bottom + 6;
    let nextPlacement: 'bottom' | 'top' = 'bottom';

    if (spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - Math.min(popoverHeight, spaceAbove) - 6);
      nextPlacement = 'top';
    } else if (top + popoverHeight > viewportH - margin) {
      top = Math.max(margin, viewportH - popoverHeight - margin);
    }

    popoverEl.dataset.placement = nextPlacement;
    popoverEl.style.top = `${top}px`;
    popoverEl.style.left = `${left}px`;
    popoverEl.style.right = 'auto';
    popoverEl.style.bottom = 'auto';
  }, [isInlineFallback]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    const popoverEl = popoverRef.current;
    if (popoverEl && typeof popoverEl.showPopover === 'function') {
      try {
        if (!popoverEl.matches(':popover-open')) {
          popoverEl.showPopover();
        }
      } catch {
        // jsdom 또는 Top-Layer 미지원 환경에서는 fixed/inline 폴백 사용
      }
    }

    applyPopoverGeometry();
  }, [open, applyPopoverGeometry]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleWindowReposition = () => {
      const narrow =
        typeof window !== 'undefined' && window.innerWidth < MOBILE_SHEET_BREAKPOINT_PX;
      setIsMobileSheet(narrow);
      applyPopoverGeometry();
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      markFloatingPopoverDismissedInPointerGesture();
      closePopover(false);
    };

    const handleKeyDown = (event: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closePopover(true);
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && popoverRef.current) {
      resizeObserver = new ResizeObserver(() => {
        applyPopoverGeometry();
      });
      resizeObserver.observe(popoverRef.current);
    }

    window.addEventListener('resize', handleWindowReposition);
    window.addEventListener('scroll', handleWindowReposition, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleWindowReposition);
      window.removeEventListener('scroll', handleWindowReposition, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, applyPopoverGeometry, closePopover]);

  const handleToggleTrigger = () => {
    if (disabled) {
      return;
    }
    if (closingFromTriggerRef.current) {
      closingFromTriggerRef.current = false;
      return;
    }
    if (open) {
      closePopover(false);
      return;
    }

    const initialDraft: ParsedTime12 = parsed ?? {
      period: 'AM',
      hour12: '8',
      minute: '00',
    };
    const initialMinuteNum = Number(initialDraft.minute);
    const needsOneMinuteStep = Number.isInteger(initialMinuteNum) && initialMinuteNum % 5 !== 0;
    const narrowViewport =
      typeof window !== 'undefined' && window.innerWidth < MOBILE_SHEET_BREAKPOINT_PX;

    pendingBlurRef.current = true;
    setDraft(initialDraft);
    setMinuteStep(needsOneMinuteStep ? 1 : 5);
    setIsMobileSheet(narrowViewport);
    setIsInlineFallback(!SUPPORTS_POPOVER && Boolean(containerRef.current?.closest('dialog')));
    setOpen(true);
  };

  const handleSelectQuickPreset = (presetValue: string) => {
    onChange(presetValue);
    closePopover(true);
  };

  const handleSwitchMinuteStep = (nextStep: 5 | 1) => {
    setMinuteStep(nextStep);
    if (nextStep === 5) {
      setDraft((prev) => {
        const m = Number(prev.minute);
        const rounded = Math.min(55, Math.round(m / 5) * 5);
        return {
          ...prev,
          minute: String(rounded).padStart(2, '0'),
        };
      });
    }
  };

  const handleApply = () => {
    const nextValue = formatTime24(draft.period, draft.hour12, draft.minute);
    if (nextValue) {
      onChange(nextValue);
    }
    closePopover(true);
  };

  const dialogLabel = ariaLabel
    ? `${ariaLabel} 선택`
    : prefixText
      ? `${prefixText}시각 선택`
      : '시각 선택';

  return (
    <div className="w-full min-w-0">
      <div
        ref={containerRef}
        data-value={value}
        className={cn(
          'relative flex min-h-12 w-full min-w-0 items-center rounded-xl border border-border bg-surface transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary',
          ariaInvalid && 'border-missed-border',
          disabled && 'cursor-not-allowed opacity-50',
          className,
        )}
      >
        <button
          ref={setTriggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
          data-value={value}
          onPointerDown={() => {
            if (open) {
              closingFromTriggerRef.current = true;
              if (typeof window !== 'undefined') {
                const clearClosingFlag = () => {
                  window.setTimeout(() => {
                    closingFromTriggerRef.current = false;
                  }, 0);
                };
                window.addEventListener('pointerup', clearClosingFlag, {
                  once: true,
                  capture: true,
                });
                window.addEventListener('pointercancel', clearClosingFlag, {
                  once: true,
                  capture: true,
                });
              }
            }
          }}
          onClick={handleToggleTrigger}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-base font-medium text-foreground focus-visible:outline-none disabled:cursor-not-allowed"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-icon-brand" aria-hidden="true" />
            <span className={cn('min-w-0 truncate tabular-nums', !displayValue && 'text-caption')}>
              {displayValue || '시각 선택'}
            </span>
          </span>
        </button>

        {allowClear && !disabled && parsed && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              onBlur?.();
            }}
            aria-label={`${prefixText}시각 지우기`.trim()}
            className="mr-0.5 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-icon-muted transition-[color,background-color,transform] hover:bg-subtle hover:text-icon active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div
          ref={popoverRef}
          id={popoverId}
          {...(SUPPORTS_POPOVER ? { popover: 'auto' as const } : {})}
          data-floating-popover="true"
          data-timepicker-popover="true"
          data-open={open ? 'true' : 'false'}
          data-placement="bottom"
          data-mobile-sheet={isMobileSheet ? 'true' : undefined}
          data-inline-fallback={isInlineFallback ? 'true' : undefined}
          role="dialog"
          aria-label={dialogLabel}
          onToggle={(event) => {
            const toggleEvent = event as unknown as { newState?: string };
            if (toggleEvent.newState === 'closed') {
              closingFromTriggerRef.current = false;
              setOpen(false);
              notifyBlurOnce();
            }
          }}
          className={cn(
            'm-0 overflow-y-auto rounded-2xl border border-border bg-surface p-3.5 text-foreground',
            isInlineFallback
              ? 'mt-2 w-full shadow-md'
              : isMobileSheet
                ? 'fixed z-50 max-h-[calc(100dvh-16px)] w-[calc(100vw-16px)] max-w-md mx-auto shadow-2xl'
                : 'fixed z-50 max-h-[calc(100dvh-16px)] w-[min(340px,calc(100vw-16px))] shadow-xl',
          )}
        >
          <div className="space-y-3">
            {/* 상단 현재 조합 시각 프리뷰 + 5분/1분 단위 전환 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">선택 시각</p>
                <p
                  data-testid="timepicker-draft-preview"
                  className="text-lg font-bold tabular-nums text-foreground"
                >
                  {formatDraftDisplay(draft)}
                </p>
              </div>
              <div
                role="group"
                aria-label="분 선택 단위"
                className="inline-flex rounded-xl border border-border-subtle bg-subtle p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={minuteStep === 5}
                  onClick={() => handleSwitchMinuteStep(5)}
                  className={cn(
                    'min-h-10 cursor-pointer rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    minuteStep === 5
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  5분 단위
                </button>
                <button
                  type="button"
                  aria-pressed={minuteStep === 1}
                  onClick={() => handleSwitchMinuteStep(1)}
                  className={cn(
                    'min-h-10 cursor-pointer rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    minuteStep === 1
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  1분 단위
                </button>
              </div>
            </div>

            {/* 상단 빠른 시각 1-Tap 칩 */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">빠른 시각 선택</p>
              <div
                role="group"
                aria-label="빠른 시각 선택"
                className="grid grid-cols-4 gap-1.5"
              >
                {QUICK_TIME_PRESETS.map((preset) => {
                  const isActive = preset.value === value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      aria-label={`빠른 시각 ${preset.label} (${preset.spoken})`}
                      onClick={() => handleSelectQuickPreset(preset.value)}
                      className={cn(
                        'min-h-11 cursor-pointer rounded-xl border px-1.5 py-1.5 text-sm font-semibold tabular-nums transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                        isActive
                          ? 'border-primary bg-sage text-sage-foreground'
                          : 'border-border bg-subtle text-foreground hover:bg-surface',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3열 동시 선택 영역: [오전 | 오후] 세그먼트 토글 + 시(1~12) 휠 + 분 휠 */}
            <div className="grid grid-cols-[5.25rem_1fr_1fr] items-start gap-2">
              <div className="min-w-0 space-y-1">
                <p className="text-center text-xs font-semibold text-muted-foreground">구분</p>
                <div
                  role="group"
                  aria-label="오전/오후 선택"
                  className="flex h-44 flex-col justify-center gap-2 rounded-xl border border-border-subtle bg-subtle/50 p-1.5"
                >
                  {(
                    [
                      { value: 'AM', label: '오전' },
                      { value: 'PM', label: '오후' },
                    ] as const
                  ).map((item) => {
                    const selected = draft.period === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDraft((prev) => ({ ...prev, period: item.value }))}
                        className={cn(
                          'min-h-12 w-full cursor-pointer rounded-xl border text-base font-bold transition-[color,background-color,border-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                          selected
                            ? 'border-primary bg-sage text-sage-foreground'
                            : 'border-transparent bg-surface/80 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <TimeWheelColumn
                label="시 선택"
                options={hourOptions}
                selectedValue={draft.hour12}
                onSelect={(nextHour) => setDraft((prev) => ({ ...prev, hour12: nextHour }))}
                open={open}
              />

              <TimeWheelColumn
                label="분 선택"
                options={minuteOptions}
                selectedValue={draft.minute}
                onSelect={(nextMinute) => setDraft((prev) => ({ ...prev, minute: nextMinute }))}
                open={open}
              />
            </div>

            {/* 하단 취소 / 적용 버튼 */}
            <div className="flex items-center justify-end gap-2 border-t border-border-subtle pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => closePopover(true)}
                className="min-h-11 flex-1 sm:flex-initial"
              >
                취소
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleApply}
                className="min-h-11 flex-1 sm:flex-initial sm:min-w-24"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                적용
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
