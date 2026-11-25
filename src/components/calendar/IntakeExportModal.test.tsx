import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdherenceStatsSection } from '@/components/calendar/AdherenceStatsSection';
import { apiClient } from '@/lib/api-client';
import * as intakeService from '@/services/intake.service';
import {
  parseContentDispositionFilename,
  validateExportDateRange,
} from '@/services/intake.service';
import * as statisticsService from '@/services/statistics.service';
import { IntakeExportModal } from './IntakeExportModal';

describe('IntakeExportModal 백업 내보내기 및 AdherenceStatsSection 인사이트', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
  });

  it('validateExportDateRange가 366일 초과를 차단하고 parseContentDispositionFilename이 파일명을 추출한다', () => {
    expect(validateExportDateRange('2025-11-19', '2026-11-19')).toBeNull();
    expect(validateExportDateRange('2025-11-18', '2026-11-19')).toContain('366일');
    expect(validateExportDateRange('2026-11-20', '2026-11-19')).toContain('이후');

    expect(
      parseContentDispositionFilename(
        'attachment; filename="yakieum-intake-12-2026-10-21_2026-11-19.csv"',
        'fallback.csv',
      ),
    ).toBe('yakieum-intake-12-2026-10-21_2026-11-19.csv');
    expect(
      parseContentDispositionFilename(
        "attachment; filename*=UTF-8''yakieum-2026.json",
        'fallback.json',
      ),
    ).toBe('yakieum-2026.json');
  });

  it('exportIntakeLogs는 Content-Disposition 헤더가 없을 때 yakieum-intake-* 형식의 fallback 파일명을 사용한다', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: new Blob(['type,date\n'], { type: 'text/csv; charset=UTF-8' }),
      headers: {},
    });

    const exported = await intakeService.exportIntakeLogs(12, {
      startDate: '2026-10-21',
      endDate: '2026-11-19',
      format: 'csv',
    });

    expect(exported.filename).toBe('yakieum-intake-12-2026-10-21_2026-11-19.csv');
  });

  it('CSV/JSON 백업 다운로드를 실행하고 Blob URL 생성 및 해제를 수행한다', async () => {
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const exportSpy = vi.spyOn(intakeService, 'exportIntakeLogs').mockResolvedValue({
      blob: new Blob(['\uFEFFtype,date\nREGULAR,2026-11-19'], { type: 'text/csv; charset=UTF-8' }),
      filename: 'yakieum-intake-12-2026-10-21_2026-11-19.csv',
      contentType: 'text/csv; charset=UTF-8',
    });

    render(
      <IntakeExportModal open onOpenChange={vi.fn()} profileId={12} todayKey="2026-11-19" />,
    );

    fireEvent.click(screen.getByLabelText('JSON (원본 구조 데이터)'));
    fireEvent.click(screen.getByRole('button', { name: '백업 다운로드' }));

    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          startDate: '2026-10-21',
          endDate: '2026-11-19',
          format: 'json',
          includePrn: true,
          bom: true,
        }),
      );
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-url');
      expect(screen.getByRole('status')).toHaveTextContent('다운로드를 시작했습니다.');
    });
  });

  it('AdherenceStatsSection이 스트릭(현재/최장), 시간대별 달성률·미복용률, 취약 시간대 팁을 표시한다', async () => {
    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 86.5,
      totalScheduledCount: 60,
      takenCount: 52,
      missedCount: 6,
      skippedCount: 2,
      byMedication: [],
    });

    vi.spyOn(statisticsService, 'getAdherenceInsights').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currentStreakDays: 5,
      longestStreakDays: 12,
      weakestTimeSlot: 'DINNER',
      byTimeSlot: [
        {
          timeSlot: 'MORNING',
          totalCount: 30,
          takenCount: 29,
          missedCount: 1,
          skippedCount: 0,
          adherenceRate: 96.7,
          missRate: 3.3,
        },
        {
          timeSlot: 'DINNER',
          totalCount: 30,
          takenCount: 21,
          missedCount: 7,
          skippedCount: 2,
          adherenceRate: 70.0,
          missRate: 23.3,
        },
      ],
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <AdherenceStatsSection
          profileId={12}
          calendarYear={2026}
          calendarMonth={11}
          todayKey="2026-11-19"
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('5일')).toBeInTheDocument();
    expect(screen.getByText('12일')).toBeInTheDocument();
    expect(screen.getByText(/취약 시간대: 저녁/)).toBeInTheDocument();
    expect(screen.getByText(/미복용률 23.3%/)).toBeInTheDocument();
  });
});
