import { apiGet } from '@/lib/api-client';
import { getLocalDateString } from '@/services/intake.service';
import type { DailyCalendarBadge, TimeSlot } from '@/types/enums';

export interface CalendarDaySummary {
  date: string;
  totalCount: number;
  takenCount: number;
  missedCount: number;
  skippedCount: number;
  adherenceRate: number;
  dailyBadge: DailyCalendarBadge;
}

export interface MonthlyCalendarResponse {
  profileId: number;
  year: number;
  month: number;
  days: CalendarDaySummary[];
}

export interface MedicationAdherenceItem {
  medicationId: number;
  displayName: string;
  groupName: string | null;
  totalCount: number;
  takenCount: number;
  missedCount: number;
  adherenceRate: number;
}

export interface AdherenceStatisticsResponse {
  profileId: number;
  startDate: string;
  endDate: string;
  overallAdherenceRate: number;
  totalScheduledCount: number;
  takenCount: number;
  missedCount: number;
  skippedCount: number;
  byMedication: MedicationAdherenceItem[];
}

export const DAILY_BADGE_META: Record<
  DailyCalendarBadge,
  {
    label: string;
    shortLabel: string;
    symbol: string;
    dotClass: string;
    surfaceClass: string;
    badgeVariant: 'taken' | 'pending' | 'missed' | 'skipped';
  }
> = {
  ALL_TAKEN: {
    label: '전체 완료',
    shortLabel: '완료',
    symbol: '✓',
    dotClass: 'bg-taken-fg',
    surfaceClass: 'border-taken-border bg-taken-bg/60 text-taken-fg',
    badgeVariant: 'taken',
  },
  PARTIAL: {
    label: '일부 복용/예정',
    shortLabel: '일부',
    symbol: '•',
    dotClass: 'bg-pending-fg',
    surfaceClass: 'border-pending-border bg-pending-bg/60 text-pending-fg',
    badgeVariant: 'pending',
  },
  HAS_MISSED: {
    label: '미복용 있음',
    shortLabel: '미복용',
    symbol: '!',
    dotClass: 'bg-missed-fg',
    surfaceClass: 'border-missed-border bg-missed-bg/70 text-missed-fg',
    badgeVariant: 'missed',
  },
  NONE: {
    label: '예정 없음',
    shortLabel: '없음',
    symbol: '–',
    dotClass: 'bg-border',
    surfaceClass: 'border-border-subtle bg-surface text-muted-foreground',
    badgeVariant: 'skipped',
  },
};

export function formatDateKey(year: number, month: number, day: number): string {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
}

/** 현재 로컬 달력 기준 연·월·오늘 날짜 문자열(YYYY-MM-DD) 반환 */
export function getLocalCalendarAnchor(now: Date = new Date()): {
  year: number;
  month: number;
  todayKey: string;
} {
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    todayKey: getLocalDateString(now),
  };
}

/** Date.UTC 기반 순수 월 일수 계산 (로컬 타임존 시프트 방지) */
export function getMonthDaysCount(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Date.UTC 기반 해당 월 1일의 요일 인덱스 반환 (0: 일요일 ~ 6: 토요일) */
export function getMonthFirstWeekday(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}

export function shiftYearMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const shifted = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
  };
}

export function getMonthDateRange(year: number, month: number): {
  startDate: string;
  endDate: string;
} {
  const daysCount = getMonthDaysCount(year, month);
  return {
    startDate: formatDateKey(year, month, 1),
    endDate: formatDateKey(year, month, daysCount),
  };
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return dateKey;
  }
  const shifted = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatDateKey(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

export function formatKoreanDateLabel(dateKey: string): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return dateKey;
  }
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const weekday = weekdays[new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay()];
  return `${parsed.year}년 ${parsed.month}월 ${parsed.day}일 (${weekday})`;
}

export function getMonthlyCalendar(
  profileId: number,
  year: number,
  month: number,
): Promise<MonthlyCalendarResponse> {
  return apiGet<MonthlyCalendarResponse>(`/v1/profiles/${profileId}/intake-logs/calendar`, {
    params: { year, month },
  });
}

export function getAdherenceStatistics(
  profileId: number,
  startDate: string,
  endDate: string,
): Promise<AdherenceStatisticsResponse> {
  return apiGet<AdherenceStatisticsResponse>(`/v1/profiles/${profileId}/statistics/adherence`, {
    params: { startDate, endDate },
  });
}

export interface TimeSlotInsight {
  timeSlot: TimeSlot;
  totalCount: number;
  takenCount: number;
  missedCount: number;
  skippedCount: number;
  adherenceRate: number;
  missRate: number;
}

export interface AdherenceInsightsResponse {
  profileId: number;
  startDate: string;
  endDate: string;
  currentStreakDays: number;
  longestStreakDays: number;
  weakestTimeSlot: TimeSlot | null;
  byTimeSlot: TimeSlotInsight[];
}

export function getAdherenceInsights(
  profileId: number,
  startDate?: string,
  endDate?: string,
): Promise<AdherenceInsightsResponse> {
  return apiGet<AdherenceInsightsResponse>(`/v1/profiles/${profileId}/statistics/insights`, {
    params: {
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    },
  });
}
