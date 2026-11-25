import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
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
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '12');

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
    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValue([]);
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
        groupName: null,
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
        groupName: null,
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
      groupName: null,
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
      groupName: null,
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
        groupName: '만성질환',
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
    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValue(['만성질환']);

    renderMedicationsPage();

    await screen.findByRole('heading', { name: '혈압약' });
    expect(
      await screen.findByText(/현재 프로필은 열람 전용\(VIEWER\) 권한입니다\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '처방전 DUR 사전 점검' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '만성질환' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: '의약품 검색 등록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '직접(수기) 등록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '비활성화' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '스케줄 추가' })).not.toBeInTheDocument();
  });

  it('약물 그룹명 등록·수정 시 그룹 비우면 "" 전송으로 초기화하고 관련 캐시를 무효화한다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValue(['기존감기약']);
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([
      {
        medicationId: 210,
        profileId: 12,
        drugInfo: null,
        displayName: '코감기약',
        groupName: '비염약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 20,
        remainingQuantity: 15,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
    ]);

    const createSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValueOnce({
      medicationId: 211,
      profileId: 12,
      drugInfo: null,
      displayName: '새약',
      groupName: '기존감기약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: null,
      remainingQuantity: null,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    const updateSpy = vi.spyOn(medicationService, 'updateMedication').mockResolvedValueOnce({
      medicationId: 210,
      profileId: 12,
      drugInfo: null,
      displayName: '코감기약',
      groupName: null,
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 20,
      remainingQuantity: 15,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter>
            <MedicationsPage />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await screen.findByRole('heading', { name: '코감기약' });

    // 1) 신규 등록 시 기존 그룹 빠른 선택 칩 활용
    fireEvent.click(await screen.findByRole('button', { name: '직접(수기) 등록' }));
    fireEvent.change(screen.getByLabelText('약물 표시명'), { target: { value: '새약' } });
    const groupSelectBar = await screen.findByRole('group', { name: '복용 그룹 빠른 선택' });
    fireEvent.click(within(groupSelectBar).getByRole('button', { name: '기존감기약' }));
    fireEvent.click(screen.getByRole('button', { name: '약물 등록' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          displayName: '새약',
          groupName: '기존감기약',
        }),
      );
    });

    // 2) 수정 시 그룹 입력을 비워 해제하면 null/생략이 아닌 "" 전송
    invalidateSpy.mockClear();
    fireEvent.click(await screen.findByRole('button', { name: '수정' }));
    const groupInput = await screen.findByLabelText('복용 그룹명 (선택)');
    expect(groupInput).toHaveValue('비염약');
    fireEvent.click(screen.getByRole('button', { name: '그룹명 비우기' }));
    expect(groupInput).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: '수정 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        12,
        210,
        expect.objectContaining({
          groupName: '',
        }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['schedules', 12] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['statistics', 12] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['profiles'] });
    });
  });

  it('그룹 필터(전체/그룹명/미분류 "") 선택 시 ?groupName= 쿼리로 필터링하면서도 전체 warnings 배너를 유지한다', async () => {
    const rhinitisMed: medicationService.Medication = {
      medicationId: 221,
      profileId: 12,
      drugInfo: null,
      displayName: '지르텍',
      groupName: '비염약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 10,
      remainingQuantity: 10,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    };
    const ungroupedDangerMed: medicationService.Medication = {
      medicationId: 222,
      profileId: 12,
      drugInfo: null,
      displayName: '고혈압정',
      groupName: null,
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 30,
      remainingQuantity: 20,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [
        {
          type: 'AGE_TABOO',
          severity: 'DANGER',
          source: 'DUR',
          target: 'SENIOR',
          message: '연령금기 경고 예시',
          conflictingMedicationId: null,
          conflictingItemSeq: null,
          conflictingItemName: null,
        },
      ],
    };

    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValue(['비염약']);
    const getMedsSpy = vi
      .spyOn(medicationService, 'getMedications')
      .mockImplementation(async (_profileId, _activeOnly, groupName) => {
        if (groupName === '비염약') {
          return [rhinitisMed];
        }
        if (groupName === '') {
          return [ungroupedDangerMed];
        }
        return [rhinitisMed, ungroupedDangerMed];
      });

    renderMedicationsPage();

    await screen.findByRole('heading', { name: '지르텍' });
    expect(screen.getByRole('heading', { name: '고혈압정' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '비염약' }));
    await waitFor(() => {
      expect(getMedsSpy).toHaveBeenCalledWith(12, true, '비염약');
    });
    expect(await screen.findByRole('heading', { name: '지르텍' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '고혈압정' })).not.toBeInTheDocument();
    // 전체 활성 약물 기준 DANGER 상담 배너는 필터 상태에서도 유지되어야 한다
    expect(screen.getByRole('status')).toHaveTextContent(/담당 의사 또는 약사와 상담/);

    fireEvent.click(screen.getByRole('button', { name: '미분류' }));
    await waitFor(() => {
      expect(getMedsSpy).toHaveBeenCalledWith(12, true, '');
    });
    expect(await screen.findByRole('heading', { name: '고혈압정' })).toBeInTheDocument();
  });

  it('약물 등록 직후 "이 약물 스케줄 바로 등록"을 누르면 해당 약물이 자동 선택되고 다건 일괄 등록 피드백을 표시한다', async () => {
    const existingMed: medicationService.Medication = {
      medicationId: 201,
      profileId: 12,
      drugInfo: null,
      displayName: '기존 혈압약',
      groupName: '고혈압약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 30,
      remainingQuantity: 20,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    };
    const newlyCreatedMed: medicationService.Medication = {
      medicationId: 299,
      profileId: 12,
      drugInfo: null,
      displayName: '신규 비염약',
      groupName: '비염약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 14,
      remainingQuantity: 14,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    };

    let currentMeds = [existingMed];
    vi.spyOn(medicationService, 'getMedications').mockImplementation(async () => currentMeds);
    vi.spyOn(medicationService, 'createMedication').mockImplementationOnce(async () => {
      currentMeds = [existingMed, newlyCreatedMed];
      return newlyCreatedMed;
    });
    const batchSpy = vi.spyOn(scheduleService, 'createSchedulesBatch').mockResolvedValueOnce({
      createdCount: 2,
      schedules: [
        {
          scheduleId: 401,
          profileId: 12,
          medicationId: 299,
          medicationDisplayName: '신규 비염약',
          medicationGroupName: '비염약',
          scheduleType: 'TIME_SLOT',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          plannedTime: '08:30:00',
          intervalHours: null,
          daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          startDate: '2026-11-14',
          endDate: null,
          alarmEnabled: true,
          active: true,
        },
        {
          scheduleId: 402,
          profileId: 12,
          medicationId: 299,
          medicationDisplayName: '신규 비염약',
          medicationGroupName: '비염약',
          scheduleType: 'TIME_SLOT',
          timeSlot: 'DINNER',
          mealTiming: 'AFTER_MEAL',
          plannedTime: '19:00:00',
          intervalHours: null,
          daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          startDate: '2026-11-14',
          endDate: null,
          alarmEnabled: true,
          active: true,
        },
      ],
    });

    renderMedicationsPage();

    fireEvent.click(await screen.findByRole('button', { name: '직접(수기) 등록' }));
    fireEvent.change(screen.getByLabelText('약물 표시명'), {
      target: { value: '신규 비염약' },
    });
    fireEvent.change(screen.getByLabelText('복용 그룹명 (선택)'), {
      target: { value: '비염약' },
    });
    fireEvent.click(screen.getByRole('button', { name: '약물 등록' }));

    const quickScheduleBtn = await screen.findByRole('button', {
      name: '이 약물 스케줄 바로 등록',
    });
    fireEvent.click(quickScheduleBtn);

    const medSelect = (await screen.findByLabelText('복용 약물')) as HTMLSelectElement;
    expect(medSelect.value).toBe('299');
    expect(screen.getByRole('option', { name: '[비염약] 신규 비염약' })).toBeInTheDocument();

    const slotGroup = screen.getByLabelText('생활 슬롯');
    fireEvent.click(within(slotGroup).getByLabelText('저녁'));
    fireEvent.click(screen.getByRole('button', { name: '스케줄 2건 일괄 등록' }));

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          schedules: expect.arrayContaining([
            expect.objectContaining({ medicationId: 299, timeSlot: 'MORNING' }),
            expect.objectContaining({ medicationId: 299, timeSlot: 'DINNER' }),
          ]),
        }),
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      /'신규 비염약' 복약 스케줄 2건 일괄 등록 완료\./,
    );
  });

  it('그룹 필터 조회 또는 전체 약물 조회 실패 시 빈 상태 대신 오류 안내와 재시도 버튼을 표시한다', async () => {
    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValueOnce(['비염약']);
    const getMedSpy = vi
      .spyOn(medicationService, 'getMedications')
      .mockResolvedValueOnce([
        {
          medicationId: 201,
          profileId: 12,
          drugInfo: null,
          displayName: '코싹정',
          groupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          totalQuantity: 30,
          remainingQuantity: 20,
          lowStockWarning: false,
          instructionsMemo: null,
          active: true,
          warnings: [],
        },
      ])
      .mockRejectedValueOnce(new Error('그룹 약물 조회 실패'));

    renderMedicationsPage();

    expect(await screen.findByText('코싹정')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '비염약' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('그룹 약물 조회 실패');
    expect(screen.queryByText("'비염약' 그룹에 등록된 약물이 없습니다")).not.toBeInTheDocument();

    getMedSpy.mockResolvedValueOnce([
      {
        medicationId: 201,
        profileId: 12,
        drugInfo: null,
        displayName: '코싹정',
        groupName: '비염약',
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
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(await screen.findByText('코싹정')).toBeInTheDocument();
  });

  it('MedicationFormModal 수량·메모 검증 오류 시 aria-invalid·aria-describedby·inputMode·포커스 이동을 적용한다', async () => {
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);
    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValue([]);

    renderMedicationsPage();

    fireEvent.click(await screen.findByRole('button', { name: '직접(수기) 등록' }));

    const nameInput = await screen.findByLabelText('약물 표시명');
    const dosageInput = screen.getByLabelText('1회 복용량');
    const totalQtyInput = screen.getByLabelText('총 처방/보유 수량 (선택)');
    const remainingQtyInput = screen.getByLabelText('현재 잔여 수량 (선택)');
    const memoInput = screen.getByLabelText('복용 메모 (선택)');

    expect(dosageInput).toHaveAttribute('inputmode', 'decimal');
    expect(totalQtyInput).toHaveAttribute('inputmode', 'decimal');
    expect(remainingQtyInput).toHaveAttribute('inputmode', 'decimal');
    expect(memoInput).toHaveAttribute('maxlength', '500');

    fireEvent.change(nameInput, { target: { value: '해열제' } });
    fireEvent.change(totalQtyInput, { target: { value: '-5' } });
    fireEvent.change(remainingQtyInput, { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: '약물 등록' }));

    await waitFor(() => {
      expect(totalQtyInput).toHaveAttribute('aria-invalid', 'true');
      expect(totalQtyInput).toHaveAttribute('aria-describedby', 'med-total-qty-error');
      expect(document.getElementById('med-total-qty-error')).toHaveTextContent(
        '0 이상이어야 합니다.',
      );
      expect(remainingQtyInput).toHaveAttribute('aria-invalid', 'true');
      expect(remainingQtyInput).toHaveAttribute('aria-describedby', 'med-remaining-qty-error');
      expect(document.activeElement).toBe(totalQtyInput);
    });
  });

  it('MedicationsPage에서 처방전 DUR 점검 모달을 열면 현재 등록된 복용 약물이 전달되어 즉시 단독 DUR 점검을 실행할 수 있다', async () => {
    vi.spyOn(medicationService, 'getMedicationGroups').mockResolvedValueOnce([]);
    vi.spyOn(medicationService, 'getMedications').mockResolvedValueOnce([
      {
        medicationId: 301,
        profileId: 12,
        drugInfo: {
          drugCacheId: 10,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          itemImageUrl: null,
        },
        displayName: '타이레놀정',
        groupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 10,
        remainingQuantity: 10,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
    ]);
    const durSpy = vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 1,
      hasDangerWarning: false,
      hasWarning: false,
      consultationNotice: '감지된 경고가 없습니다.',
      conflicts: [],
      items: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    renderMedicationsPage();

    expect(await screen.findByRole('heading', { name: '타이레놀정' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '처방전 DUR 사전 점검' }));

    const activeCheckBtn = await screen.findByRole('button', {
      name: '현재 복용 중인 약물끼리 DUR 점검 (1건)',
    });
    fireEvent.click(activeCheckBtn);

    await waitFor(() => {
      expect(durSpy).toHaveBeenCalledWith(12, {
        itemSeqs: ['202106092'],
        includeActiveMedications: true,
      });
    });

    expect(
      await screen.findByText('현재 복용 중인 약물 1건의 DUR 안전 점검 결과입니다'),
    ).toBeInTheDocument();
  });
});
