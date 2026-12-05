import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { AdherenceStatsSection } from '@/components/calendar/AdherenceStatsSection';
import { IntakeExportModal } from '@/components/calendar/IntakeExportModal';
import { MonthlyCalendarCard } from '@/components/calendar/MonthlyCalendarCard';
import { SelectedDateLogsCard } from '@/components/calendar/SelectedDateLogsCard';
import { SymptomLogSection } from '@/components/symptoms/SymptomLogSection';
import { Button, buttonVariants } from '@/components/ui/button';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { useOptionalAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import { keepSameProfilePreviousData } from '@/lib/optimistic-cache';
import { useProfileContext } from '@/lib/profile';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';
import * as statisticsService from '@/services/statistics.service';
import {
  formatDateKey,
  shiftYearMonth,
  type MonthlyCalendarResponse,
} from '@/services/statistics.service';
import { getErrorMessage } from '@/types/error-codes';

export function CalendarPage() {
  const userId = useOptionalAuth()?.user?.userId ?? null;
  const { selectedProfile, selectedProfileId } = useProfileContext();
  const initialAnchor = statisticsService.getLocalCalendarAnchor();

  const [viewPeriod, setViewPeriod] = useState({
    year: initialAnchor.year,
    month: initialAnchor.month,
  });
  const [selectedDate, setSelectedDate] = useState(initialAnchor.todayKey);
  const [exportOpen, setExportOpen] = useState(false);

  const canEdit = selectedProfile ? selectedProfile.myRole !== 'VIEWER' : false;

  const calendarQuery = useQuery({
    queryKey: ['statistics', selectedProfileId, 'calendar', viewPeriod.year, viewPeriod.month],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: {
          userId,
          profileId: selectedProfileId,
          resource: 'calendar',
          variant: `${viewPeriod.year}-${viewPeriod.month}`,
        },
        fetcher: () =>
          statisticsService.getMonthlyCalendar(
            selectedProfileId!,
            viewPeriod.year,
            viewPeriod.month,
          ),
      }),
    enabled: selectedProfileId !== null,
    placeholderData: keepSameProfilePreviousData<MonthlyCalendarResponse>(selectedProfileId),
  });

  const handleShiftMonth = (delta: number) => {
    const next = shiftYearMonth(viewPeriod.year, viewPeriod.month, delta);
    setViewPeriod(next);
    if (next.year === initialAnchor.year && next.month === initialAnchor.month) {
      setSelectedDate(initialAnchor.todayKey);
    } else {
      setSelectedDate(formatDateKey(next.year, next.month, 1));
    }
  };

  const handleJumpToday = () => {
    const latestAnchor = statisticsService.getLocalCalendarAnchor();
    setViewPeriod({ year: latestAnchor.year, month: latestAnchor.month });
    setSelectedDate(latestAnchor.todayKey);
  };

  return (
    <div className="space-y-6 lg:space-y-8">
      <section className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <h1
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-foreground focus:outline-none sm:text-3xl lg:text-[2rem]"
          >
            월간 복약 캘린더 · 통계
          </h1>
          <p className="text-base text-muted-foreground lg:text-[1.0625rem]">
            {selectedProfile
              ? `${selectedProfile.name} (${RELATIONSHIP_LABELS[selectedProfile.relationship]})님의 일별 복약 달성 현황과 기간별 순응도`
              : '일자별 복약 달성 현황과 기간별·약물별 복약 순응도를 확인합니다.'}
          </p>
        </div>

        {selectedProfileId !== null && (
          <div className="flex flex-wrap gap-2">
            <Link to="/report" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <FileText className="h-4 w-4 text-icon-brand" aria-hidden="true" />
              복약 리포트
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setExportOpen(true)}
            >
              <Download className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
              복약 이력 백업
            </Button>
          </div>
        )}
      </section>

      {selectedProfile?.myRole === 'VIEWER' && (
        <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
          현재 프로필은 열람 전용(VIEWER) 권한입니다. 캘린더와 순응도 리포트 조회만 가능합니다.
        </div>
      )}

      {selectedProfileId === null ? (
        <CardListSkeleton label="프로필 정보를 불러오는 중입니다..." count={2} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 @[58rem]/main:grid-cols-12 @[58rem]/main:items-start @[58rem]/main:gap-8">
            <div className="workspace-column @[58rem]/main:col-span-7">
              <MonthlyCalendarCard
                year={viewPeriod.year}
                month={viewPeriod.month}
                todayKey={initialAnchor.todayKey}
                selectedDate={selectedDate}
                days={calendarQuery.data?.days ?? []}
                isLoading={calendarQuery.isLoading}
                isError={calendarQuery.isError}
                errorMessage={
                  calendarQuery.isError
                    ? getErrorMessage(calendarQuery.error, '월간 복약 캘린더를 불러오지 못했습니다.')
                    : undefined
                }
                onPrevMonth={() => handleShiftMonth(-1)}
                onNextMonth={() => handleShiftMonth(1)}
                onJumpToday={handleJumpToday}
                onSelectDate={setSelectedDate}
              />
            </div>

            <div className="workspace-column @[58rem]/main:sticky @[58rem]/main:top-24 @[58rem]/main:col-span-5">
              <SelectedDateLogsCard
                profileId={selectedProfileId}
                selectedDate={selectedDate}
                canEdit={canEdit}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 @[58rem]/main:grid-cols-12 @[58rem]/main:items-start @[58rem]/main:gap-8">
            <div className="workspace-column @[58rem]/main:col-span-7">
              <AdherenceStatsSection
                profileId={selectedProfileId}
                calendarYear={viewPeriod.year}
                calendarMonth={viewPeriod.month}
                todayKey={initialAnchor.todayKey}
              />
            </div>

            <div className="workspace-column @[58rem]/main:col-span-5">
              <SymptomLogSection profileId={selectedProfileId} canEdit={canEdit} />
            </div>
          </div>

          <IntakeExportModal
            open={exportOpen}
            onOpenChange={setExportOpen}
            profileId={selectedProfileId}
            todayKey={initialAnchor.todayKey}
          />
        </>
      )}
    </div>
  );
}
