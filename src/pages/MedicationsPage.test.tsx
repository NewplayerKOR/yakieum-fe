import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as drugService from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';
import * as profileService from '@/services/profile.service';
import * as scheduleService from '@/services/schedule.service';
import * as userService from '@/services/user.service';
import { MedicationsPage } from './MedicationsPage';

function renderMedicationsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <MedicationsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('MedicationsPage 의약품 검색·수기 등록·주의 배지', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    localStorage.setItem('phill-log-active-profile-id', '12');

    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      });
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      });
    }

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@phillog.com',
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
        birthDate: '1952-03-10',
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
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: '페니실린 주의',
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
    vi.spyOn(scheduleService, 'getSchedules').mockResolvedValue([]);
  });

  it('맞춤형 warnings 배지와 lowStockWarning 경고를 렌더링한다', async () => {
    vi.spyOn(medicationService, 'getMedications').mockResolvedValueOnce([
      {
        medicationId: 201,
        profileId: 12,
        drugInfo: {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          itemImageUrl: null,
        },
        displayName: '해열진통제 (타이레놀 500mg)',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 30,
        remainingQuantity: 2,
        lowStockWarning: true,
        instructionsMemo: '열이 날 때 식후 복용',
        active: true,
        warnings: [
          {
            type: 'AGE_CAUTION',
            severity: 'WARNING',
            source: 'DUR',
            target: 'SENIOR',
            message: '고령자(만 65세 이상) 복용 시 주의사항이 포함된 의약품입니다.',
            conflictingMedicationId: null,
            conflictingItemSeq: null,
            conflictingItemName: null,
          },
        ],
      },
    ]);

    renderMedicationsPage();

    await screen.findByRole('heading', { name: '해열진통제 (타이레놀 500mg)' });
    expect(screen.getAllByText('일반의약품').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('고령자 주의')).toBeInTheDocument();
    expect(
      screen.getByText('고령자(만 65세 이상) 복용 시 주의사항이 포함된 의약품입니다.'),
    ).toBeInTheDocument();
    expect(screen.getByText('잔여 수량 부족 (3회분 이하)')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/담당 의사 또는 약사와 상담/);
  });

  it('약품 정보 버튼을 누르면 상세 모달에 durSummary·pnDocText·consultationNotice가 표시된다', async () => {
    vi.spyOn(medicationService, 'getMedications').mockResolvedValueOnce([
      {
        medicationId: 201,
        profileId: 12,
        drugInfo: {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          itemImageUrl: null,
        },
        displayName: '해열진통제 (타이레놀 500mg)',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 30,
        remainingQuantity: 20,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
    ]);
    vi.spyOn(drugService, 'getDrugDetail').mockResolvedValueOnce({
      drugCacheId: 101,
      itemSeq: '202106092',
      itemName: '타이레놀정500밀리그람',
      entpName: '(주)한국얀센',
      etcOtcName: '일반의약품',
      mainIngredient: '아세트아미노펜',
      chart: '흰색의 장방형 정제',
      cancelName: '정상',
      dataSource: 'HYBRID',
      efcyQesitm: '해열 및 진통',
      useMethodQesitm: '1회 1정',
      atpnWarnQesitm: null,
      atpnQesitm: null,
      intrcQesitm: null,
      seQesitm: null,
      depositMethodQesitm: '실온 보관',
      pnDocText: '음주 후 복용을 피하세요.',
      itemImageUrl: null,
      durSummary: {
        hasAgeTaboo: false,
        hasElderlyCaution: false,
        hasPregnancyTaboo: false,
        hasDosageCaution: true,
        hasDurationCaution: false,
        hasSplitCaution: false,
        efficacyGroupName: '해열진통소염제',
      },
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      warnings: [],
      lastSyncedAt: '2026-11-13T09:00:00+09:00',
    });

    renderMedicationsPage();

    fireEvent.click(await screen.findByRole('button', { name: '약품 정보' }));

    expect(await screen.findByText('식약처 DUR 안전 요약')).toBeInTheDocument();
    expect(screen.getByText('효능군: 해열진통소염제')).toBeInTheDocument();
    expect(screen.getByText('용량주의')).toBeInTheDocument();
    expect(screen.getByText('음주 후 복용을 피하세요.')).toBeInTheDocument();
    expect(screen.getByText('본 의약품 및 DUR 안전 정보는 참고용입니다.')).toBeInTheDocument();
  });

  it('e약은요 검색 및 상세 조회 후 복용 약물로 등록한다', async () => {
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);
    const searchSpy = vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          entpName: '(주)한국얀센',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: '흰색 정제',
          efcyQesitm: '해열 및 진통',
          itemImageUrl: null,
          dataSource: 'HYBRID',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    const detailSpy = vi.spyOn(drugService, 'getDrugDetail').mockResolvedValueOnce({
      drugCacheId: 101,
      itemSeq: '202106092',
      itemName: '타이레놀정500밀리그람',
      entpName: '(주)한국얀센',
      etcOtcName: '일반의약품',
      mainIngredient: '아세트아미노펜',
      chart: '흰색 정제',
      cancelName: '정상',
      dataSource: 'HYBRID',
      efcyQesitm: '해열 및 진통',
      useMethodQesitm: '1회 1~2정',
      atpnWarnQesitm: null,
      atpnQesitm: '고령자 주의',
      intrcQesitm: null,
      seQesitm: null,
      depositMethodQesitm: '실온 보관',
      pnDocText: '복약 안내문 테스트 내용',
      itemImageUrl: null,
      durSummary: null,
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      warnings: [
        {
          type: 'AGE_CAUTION',
          severity: 'WARNING',
          source: 'DUR',
          target: 'SENIOR',
          message: '고령자 주의',
          conflictingMedicationId: null,
          conflictingItemSeq: null,
          conflictingItemName: null,
        },
      ],
      lastSyncedAt: '2026-11-13T09:00:00+09:00',
    });
    const createSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValueOnce({
      medicationId: 202,
      profileId: 12,
      drugInfo: {
        drugCacheId: 101,
        itemSeq: '202106092',
        itemName: '타이레놀정500밀리그람',
        etcOtcName: '일반의약품',
        itemImageUrl: null,
      },
      displayName: '타이레놀정500밀리그람',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: null,
      remainingQuantity: null,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    renderMedicationsPage();

    fireEvent.click(await screen.findByRole('button', { name: '의약품 검색 등록' }));
    fireEvent.change(screen.getByLabelText('의약품 검색어'), {
      target: { value: '타이레놀' },
    });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith('타이레놀', 0, 10, {
        etcOtc: 'ALL',
        includeCanceled: false,
      });
    });

    fireEvent.click(await screen.findByText('타이레놀정500밀리그람'));

    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith('202106092', 12);
    });

    expect(await screen.findByText('복약 안내문 테스트 내용')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '이 약물로 등록하기' }));
    expect(await screen.findAllByText('일반의약품')).not.toHaveLength(0);
    expect(screen.getByText('본 의약품 및 DUR 안전 정보는 참고용입니다.')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '약물 등록' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          itemSeq: '202106092',
          displayName: '타이레놀정500밀리그람',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
        }),
      );
    });
  });

  it('itemSeq 없이 수기 약물을 등록한다', async () => {
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);
    const createSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValueOnce({
      medicationId: 205,
      profileId: 12,
      drugInfo: null,
      displayName: '종합비타민',
      dosageAmount: 1,
      dosageUnit: 'CAPSULE',
      totalQuantity: 60,
      remainingQuantity: 60,
      lowStockWarning: false,
      instructionsMemo: '아침 식후',
      active: true,
      warnings: [],
    });

    renderMedicationsPage();

    fireEvent.click(await screen.findByRole('button', { name: '직접(수기) 등록' }));
    fireEvent.change(screen.getByLabelText('약물 표시명'), {
      target: { value: '종합비타민' },
    });
    fireEvent.change(screen.getByLabelText('복용 단위'), {
      target: { value: 'CAPSULE' },
    });
    fireEvent.click(screen.getByRole('button', { name: '약물 등록' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          itemSeq: null,
          displayName: '종합비타민',
          dosageUnit: 'CAPSULE',
        }),
      );
    });
  });

  it('VIEWER 권한 프로필에서는 약물·스케줄 등록 및 수정/삭제 버튼이 숨겨지고 읽기 전용 안내가 표시된다', async () => {
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'VIEWER',
        isShared: true,
        ownerName: '홍길동',
        activeMedicationCount: 1,
      },
    ]);
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([
      {
        medicationId: 201,
        profileId: 12,
        drugInfo: null,
        displayName: '혈압약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 30,
        remainingQuantity: 15,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
    ]);

    renderMedicationsPage();

    await screen.findByRole('heading', { name: '혈압약' });
    expect(
      await screen.findByText(/현재 프로필은 열람 전용\(VIEWER\) 권한입니다\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '처방전 DUR 사전 점검' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '의약품 검색 등록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '직접(수기) 등록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '비활성화' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '스케줄 추가' })).not.toBeInTheDocument();
  });
});
