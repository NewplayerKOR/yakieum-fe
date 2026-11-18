import { X } from 'lucide-react';
import type { Ref } from 'react';
import { cn } from '@/lib/utils';

export type Meridiem = 'AM' | 'PM';

export interface ParsedTime12 {
  period: Meridiem;
  hour12: string;
  minute: string;
}

const TIME_24_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const HOURS_12 = Array.from({ length: 12 }, (_, idx) => String(idx + 1));
const MINUTES_60 = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0'));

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

export interface TimePickerProps {
  id?: string;
  ref?: Ref<HTMLSelectElement>;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  allowClear?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  ariaLabel?: string;
  /** 보조 셀렉트(시/분) 접근성 라벨 구분용 접두어 (예: "아침") */
  labelPrefix?: string;
  className?: string;
}

/**
 * `오전/오후` + `시(1~12)` + `분(00~59)` 선택 방식의 시간 피커.
 * 입출력은 백엔드 계약과 동일한 24시간 `"HH:mm"` 문자열을 유지한다.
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
  const period = parsed?.period ?? '';
  const hour12 = parsed?.hour12 ?? '';
  const minute = parsed?.minute ?? '';

  const prefixText = labelPrefix ? `${labelPrefix} ` : '';

  const handlePeriodChange = (nextPeriod: string) => {
    if (!nextPeriod) {
      if (allowClear) {
        onChange('');
      }
      return;
    }
    const safePeriod = nextPeriod as Meridiem;
    const nextHour = hour12 || (safePeriod === 'AM' ? '8' : '1');
    const nextMinute = minute || '00';
    onChange(formatTime24(safePeriod, nextHour, nextMinute));
  };

  const handleHourChange = (nextHour: string) => {
    if (!nextHour) {
      if (allowClear) {
        onChange('');
      }
      return;
    }
    const safePeriod: Meridiem = period === 'PM' ? 'PM' : 'AM';
    const nextMinute = minute || '00';
    onChange(formatTime24(safePeriod, nextHour, nextMinute));
  };

  const handleMinuteChange = (nextMinute: string) => {
    if (!nextMinute) {
      if (allowClear) {
        onChange('');
      }
      return;
    }
    const safePeriod: Meridiem = period === 'PM' ? 'PM' : 'AM';
    const nextHour = hour12 || '8';
    onChange(formatTime24(safePeriod, nextHour, nextMinute));
  };

  const baseSelectClass =
    'min-h-11 cursor-pointer rounded-lg border border-border-subtle bg-subtle/60 px-1.5 py-1.5 text-sm leading-normal font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed sm:px-2';
  const periodSelectClass = cn(baseSelectClass, 'min-w-[4.75rem] flex-[1.2_1_4.75rem]');
  const unitSelectClass = cn(baseSelectClass, 'min-w-[4rem] flex-[1_1_4rem] tabular-nums');

  return (
    <div
      data-value={value}
      className={cn(
        'flex min-h-12 w-full min-w-0 flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface p-1.5 text-foreground sm:flex-nowrap',
        disabled && 'cursor-not-allowed opacity-50',
        ariaInvalid && 'border-missed-border',
        className,
      )}
    >
      <select
        ref={ref}
        id={id}
        value={period}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} 오전/오후` : undefined}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onChange={(event) => handlePeriodChange(event.target.value)}
        onBlur={onBlur}
        className={periodSelectClass}
      >
        {!parsed && <option value="">오전/오후</option>}
        <option value="AM">오전</option>
        <option value="PM">오후</option>
      </select>

      <select
        value={hour12}
        disabled={disabled}
        aria-label={`${prefixText}시`.trim()}
        aria-invalid={ariaInvalid}
        onChange={(event) => handleHourChange(event.target.value)}
        onBlur={onBlur}
        className={unitSelectClass}
      >
        {!parsed && <option value="">--시</option>}
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}시
          </option>
        ))}
      </select>

      <select
        value={minute}
        disabled={disabled}
        aria-label={`${prefixText}분`.trim()}
        aria-invalid={ariaInvalid}
        onChange={(event) => handleMinuteChange(event.target.value)}
        onBlur={onBlur}
        className={unitSelectClass}
      >
        {!parsed && <option value="">--분</option>}
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}분
          </option>
        ))}
      </select>

      {allowClear && !disabled && parsed && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            onBlur?.();
          }}
          aria-label={`${prefixText}시각 지우기`.trim()}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color,transform] hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
