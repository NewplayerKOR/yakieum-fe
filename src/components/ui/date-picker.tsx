import { addDays, addMonths, format } from 'date-fns';
import { Calendar, X } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { DayPicker, type Matcher } from 'react-day-picker';
import { ko } from 'react-day-picker/locale';
import 'react-day-picker/style.css';
import { cn } from '@/lib/utils';

export const MIN_DATE_KEY = '1900-01-01';
export const MAX_DATE_KEY = '2100-12-31';

export interface DatePickerPreset {
  label: string;
  /** `"YYYY-MM-DD"` 날짜 또는 `""`(비우기) */
  value: string;
}

export interface DatePickerProps {
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  minDate?: string;
  maxDate?: string;
  presets?: DatePickerPreset[];
  ariaLabel?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  className?: string;
}

const SUPPORTS_POPOVER =
  typeof HTMLElement !== 'undefined' &&
  Object.hasOwn(HTMLElement.prototype, 'popover') &&
  'showPopover' in HTMLElement.prototype;

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

let dismissedByOutsidePointer = false;

function markDatePickerDismissedInPointerGesture() {
  dismissedByOutsidePointer = true;
  if (typeof window === 'undefined') {
    return;
  }
  const resetFlag = () => {
    window.setTimeout(() => {
      dismissedByOutsidePointer = false;
    }, 0);
  };
  window.addEventListener('pointerup', resetFlag, { once: true, capture: true });
  window.addEventListener('pointercancel', resetFlag, { once: true, capture: true });
}

/**
 * Dialog 외부 클릭 핸들러가 열린 DatePicker 팝오버를 닫는 단일 포인터 제스처까지
 * 부모 모달 닫힘으로 이어지지 않도록 현재 제스처 상태를 판별한다.
 */
export function shouldIgnoreDialogBackdropDismiss(): boolean {
  if (dismissedByOutsidePointer) {
    return true;
  }
  if (typeof document === 'undefined') {
    return false;
  }
  return Boolean(
    document.querySelector(
      '[data-datepicker-popover]:popover-open, [data-datepicker-popover][data-open="true"]',
    ),
  );
}

/**
 * `"YYYY-MM-DD"` 문자열을 UTC 자정 오차 없는 로컬 Date 객체로 파싱한다.
 * 4자리 연도(`1900`~`2100`) 범위와 달력 유효성을 함께 검증한다.
 */
export function parseDateKey(
  value: string,
  minYear = 1900,
  maxYear = 2100,
): Date | undefined {
  const match = DATE_KEY_PATTERN.exec(value.trim());
  if (!match) {
    return undefined;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < minYear || year > maxYear || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }

  const localDate = new Date(year, month - 1, day);
  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day
  ) {
    return undefined;
  }

  return localDate;
}

/** 로컬 Date 객체를 `"YYYY-MM-DD"` 문자열로 포맷한다. */
export function formatDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** 기준 `"YYYY-MM-DD"`에서 지정 일수만큼 이동한 `"YYYY-MM-DD"`를 반환한다. */
export function addDaysToDateKey(baseDateKey: string, days: number): string {
  const parsed = parseDateKey(baseDateKey) ?? new Date();
  return formatDateKey(addDays(parsed, days));
}

/** 기준 `"YYYY-MM-DD"`에서 지정 개월 수만큼 이동한 `"YYYY-MM-DD"`를 반환한다. */
export function addMonthsToDateKey(baseDateKey: string, months: number): string {
  const parsed = parseDateKey(baseDateKey) ?? new Date();
  return formatDateKey(addMonths(parsed, months));
}

function clampDate(date: Date, min: Date, max: Date): Date {
  if (date.getTime() < min.getTime()) {
    return min;
  }
  if (date.getTime() > max.getTime()) {
    return max;
  }
  return date;
}

/**
 * `react-day-picker` v10 기반 날짜 선택 컴포넌트.
 * - 연도 `1900`~`2100` 범위 및 `maxDate` 상한을 드롭다운으로 제한해 5자리 연도 입력을 원천 차단한다.
 * - HTML Popover API(`popover="auto"`)로 `<dialog showModal()>` Top-Layer 내부에서도 가려지지 않는다.
 */
export function DatePicker({
  id,
  ref,
  value,
  onChange,
  onBlur,
  placeholder = '날짜 선택',
  disabled = false,
  allowClear = false,
  minDate,
  maxDate,
  presets,
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid,
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [isInlineFallback, setIsInlineFallback] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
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
  const popoverRef = useRef<HTMLDivElement>(null);
  const closingFromTriggerRef = useRef(false);
  const pendingBlurRef = useRef(false);
  const popoverId = useId();

  const bounds = useMemo(() => {
    const absMin = new Date(1900, 0, 1);
    const absMax = new Date(2100, 11, 31);
    const parsedMin = minDate ? parseDateKey(minDate) : undefined;
    const parsedMax = maxDate ? parseDateKey(maxDate) : undefined;

    const effectiveMin =
      parsedMin && parsedMin.getTime() > absMin.getTime() ? parsedMin : absMin;
    const effectiveMax =
      parsedMax && parsedMax.getTime() < absMax.getTime() ? parsedMax : absMax;

    return {
      min: effectiveMin,
      max: effectiveMax.getTime() >= effectiveMin.getTime() ? effectiveMax : effectiveMin,
    };
  }, [minDate, maxDate]);

  const selectedDate = useMemo(() => {
    const parsed = parseDateKey(value, bounds.min.getFullYear(), bounds.max.getFullYear());
    if (!parsed) {
      return undefined;
    }
    if (parsed.getTime() < bounds.min.getTime() || parsed.getTime() > bounds.max.getTime()) {
      return undefined;
    }
    return parsed;
  }, [value, bounds]);

  const [displayMonth, setDisplayMonth] = useState<Date>(() =>
    clampDate(selectedDate ?? new Date(), bounds.min, bounds.max),
  );

  const disabledMatchers = useMemo<Matcher[]>(() => {
    const matchers: Matcher[] = [{ before: bounds.min }, { after: bounds.max }];
    return matchers;
  }, [bounds]);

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

  const updateFloatingPosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) {
      return;
    }

    const rect = triggerEl.getBoundingClientRect();
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768;
    const margin = 8;
    const estimatedWidth = Math.min(340, Math.max(280, viewportW - margin * 2));
    const estimatedHeight = presets && presets.length > 0 ? 410 : 350;

    // showPopover() 이후 실제 렌더링된 팝오버 크기를 측정해 위쪽 배치 시 공백이 생기지 않게 한다.
    const popoverRect = popoverRef.current?.getBoundingClientRect();
    const popoverWidth =
      popoverRect && popoverRect.width > 0 ? popoverRect.width : estimatedWidth;
    const popoverHeight =
      popoverRect && popoverRect.height > 0 ? popoverRect.height : estimatedHeight;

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
    if (spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - Math.min(popoverHeight, spaceAbove) - 6);
    }
    if (top + popoverHeight > viewportH - margin && spaceBelow >= spaceAbove) {
      top = Math.max(margin, viewportH - popoverHeight - margin);
    }

    setPosition({ top, left });
  }, [presets]);

  // 팝오버 오픈 시 Top-Layer 승격 후 실제 크기를 측정해 위치 보정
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
        // jsdom 또는 Top-Layer 미지원 환경에서는 fixed 레이아웃 폴백 사용
      }
    }

    updateFloatingPosition();
  }, [open, displayMonth, updateFloatingPosition]);

  // 스크롤/리사이즈/크기 변동 시 위치 보정 및 Esc/외부 클릭 닫기
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleWindowReposition = () => {
      updateFloatingPosition();
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      markDatePickerDismissedInPointerGesture();
      closePopover(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closePopover(true);
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && popoverRef.current) {
      resizeObserver = new ResizeObserver(() => {
        updateFloatingPosition();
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
  }, [open, updateFloatingPosition, closePopover]);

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
    pendingBlurRef.current = true;
    setIsInlineFallback(!SUPPORTS_POPOVER && Boolean(containerRef.current?.closest('dialog')));
    setDisplayMonth(clampDate(selectedDate ?? new Date(), bounds.min, bounds.max));
    setOpen(true);
  };

  const handleSelectDate = (date: Date | undefined) => {
    if (!date) {
      return;
    }
    const nextValue = formatDateKey(date);
    onChange(nextValue);
    closePopover(true);
  };

  const handleSelectPreset = (presetValue: string) => {
    onChange(presetValue);
    closePopover(true);
  };

  return (
    <div className="w-full min-w-0">
      <div
        ref={containerRef}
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
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-base text-foreground focus-visible:outline-none disabled:cursor-not-allowed"
        >
          <span className={cn('min-w-0 truncate tabular-nums', !value && 'text-caption')}>
            {value || placeholder}
          </span>
          <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>

        {allowClear && !disabled && value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              onBlur?.();
            }}
            aria-label="날짜 지우기"
            className="mr-0.5 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
          data-datepicker-popover="true"
          data-open={open ? 'true' : 'false'}
          data-inline-fallback={isInlineFallback ? 'true' : undefined}
          role="dialog"
          aria-label={ariaLabel ? `${ariaLabel} 달력` : '날짜 선택 달력'}
          onToggle={(event) => {
            const toggleEvent = event as unknown as { newState?: string };
            if (toggleEvent.newState === 'closed') {
              closingFromTriggerRef.current = false;
              setOpen(false);
              notifyBlurOnce();
            }
          }}
          style={
            isInlineFallback
              ? undefined
              : {
                  top: `${position.top}px`,
                  left: `${position.left}px`,
                  right: 'auto',
                  bottom: 'auto',
                }
          }
          className={cn(
            'phillog-day-picker m-0 overflow-y-auto rounded-2xl border border-border bg-surface p-3 text-foreground',
            isInlineFallback
              ? 'mt-2 w-full shadow-md'
              : 'fixed z-50 max-h-[calc(100dvh-16px)] max-w-[calc(100vw-16px)] shadow-xl',
          )}
        >
          {presets && presets.length > 0 && (
            <div
              className="mb-2.5 flex flex-wrap gap-2 border-b border-border-subtle pb-2.5"
              role="group"
              aria-label="빠른 날짜 선택"
            >
              {presets.map((preset) => {
                const presetDate = preset.value ? parseDateKey(preset.value) : undefined;
                const isOutOfBounds = Boolean(
                  presetDate &&
                  (presetDate.getTime() < bounds.min.getTime() ||
                    presetDate.getTime() > bounds.max.getTime()),
                );
                const isActive = preset.value === value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isOutOfBounds}
                    onClick={() => handleSelectPreset(preset.value)}
                    className={cn(
                      'touch-target-expand min-h-10 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 [@media(pointer:coarse)]:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40',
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
          )}

          <DayPicker
            mode="single"
            locale={ko}
            captionLayout="dropdown"
            startMonth={bounds.min}
            endMonth={bounds.max}
            month={displayMonth}
            onMonthChange={setDisplayMonth}
            selected={selectedDate}
            onSelect={handleSelectDate}
            disabled={disabledMatchers}
          />
        </div>
      )}
    </div>
  );
}
