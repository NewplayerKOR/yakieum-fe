import fs from 'node:fs';
import path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as reportService from '@/services/report.service';
import * as userService from '@/services/user.service';
import { MedicalReportPage } from './MedicalReportPage';

function renderReportPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/report']}>
          <MedicalReportPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('MedicalReportPage 병원·약국 진료 요약 리포트 및 인쇄 스타일', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '12');

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1955-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValue({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1955-03-10',
      age: 71,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: '페니실린 알레르기',
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
  });

  it('전 섹션을 렌더링하고 기간 변경(90일) 재조회 및 window.print() 인쇄 호출을 처리한다', async () => {
    const reportSpy = vi
      .spyOn(reportService, 'getMedicalSummaryReport')
      .mockImplementation(async (_profileId, days = 30) => ({
        generatedAt: '2026-11-19T20:00:00+09:00',
        periodStartDate: '2026-10-21',
        periodEndDate: '2026-11-19',
        days,
        patientInfo: {
          profileId: 12,
          name: '어머니',
          relationship: 'PARENT',
          birthDate: '1955-03-10',
          age: 71,
          gender: 'FEMALE',
          pregnantOrNursing: false,
          allergyMemo: '페니실린 알레르기',
        },
        activeMedications: [
          {
            medicationId: 201,
            displayName: '혈압약',
            groupName: '고혈압',
            mainIngredient: '암로디핀베실산염',
            dosageAmount: 1,
            dosageUnit: 'TABLET',
            prn: false,
            remainingQuantity: 20,
            daysRemaining: 20,
            scheduleSummaries: ['아침 식후 30분 (08:30)'],
            warnings: [],
          },
        ],
        durWarnings: [
          {
            severity: 'WARNING',
            warningType: 'ELDERLY_CAUTION',
            message: '고령자 주의 성분입니다.',
            relatedMedicationNames: ['혈압약'],
          },
        ],
        consultationNotice: '담당 의사 또는 약사에게 본 요약 정보를 제시하세요.',
        adherenceSummary: {
          totalCount: 60,
          takenCount: 54,
          missedCount: 4,
          skippedCount: 2,
          adherenceRate: 90.0,
        },
        recentPrnSummary: {
          totalPrnCount: 3,
          byMedication: [
            {
              medicationId: 205,
              displayName: '타이레놀정 500mg',
              doseCount: 3,
              safetyOverrideCount: 1,
              lastTakenAt: '2026-11-18T14:20:00+09:00',
            },
          ],
        },
        recentSymptoms: [
          {
            symptomLogId: 5001,
            occurredAt: '2026-11-19T09:15:00+09:00',
            severity: 'MILD',
            symptoms: ['속쓰림'],
            medicationName: '혈압약',
            memo: '식전 복용 후 약한 속쓰림',
          },
        ],
      }));

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    renderReportPage();

    expect(await screen.findByText('약이음 복약 요약 리포트')).toBeInTheDocument();
    expect(screen.getByText(/페니실린 알레르기/)).toBeInTheDocument();
    expect(screen.getByText(/고령자 주의 성분입니다\./)).toBeInTheDocument();
    expect(screen.getByText(/암로디핀베실산염/)).toBeInTheDocument();
    expect(screen.getByText('90.0%')).toBeInTheDocument();
    expect(screen.getByText('타이레놀정 500mg')).toBeInTheDocument();
    expect(screen.getByText('식전 복용 후 약한 속쓰림')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '최근 90일' }));
    await waitFor(() => {
      expect(reportSpy).toHaveBeenCalledWith(12, 90);
    });
    expect(await screen.findByText(/\(90일\)/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '인쇄 / PDF 저장' }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('src/index.css의 @media print 규칙에 라이트 강제(color-scheme: light, #ffffff, #111827)가 정의되어 있다', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('@media print');
    expect(css).toContain('color-scheme: light !important');
    expect(css).toContain('background-color: #ffffff !important');
    expect(css).toContain('color: #111827 !important');
  });
});
