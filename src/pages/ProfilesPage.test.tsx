import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as shareService from '@/services/share.service';
import * as userService from '@/services/user.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { ProfilesPage } from './ProfilesPage';

function renderProfilesPage(customQueryClient?: QueryClient) {
  const queryClient =
    customQueryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <ProfilesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfilesPage 다중 프로필 CRUD', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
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
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-05-15',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 2,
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
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      myRole: 'OWNER',
    });
  });

  it('SELF 프로필에는 삭제 버튼이 표시되지 않고 일반 프로필은 삭제할 수 있다', async () => {
    const deleteSpy = vi.spyOn(profileService, 'deleteProfile').mockResolvedValueOnce(null);

    renderProfilesPage();

    await screen.findByText('어머니');
    expect(screen.getByText('기본 본인(SELF) 프로필은 삭제할 수 없습니다.')).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole('button', { name: '삭제' });
    expect(deleteButtons).toHaveLength(1);

    fireEvent.click(deleteButtons[0]);
    const dialog = screen.getByRole('dialog', { name: '프로필 삭제 확인' });
    expect(dialog).toHaveAttribute('open');

    const confirmDeleteButtons = screen.getAllByRole('button', { name: '삭제' });
    fireEvent.click(confirmDeleteButtons[confirmDeleteButtons.length - 1]);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(12);
    });
  });

  it('생활 시간대 슬롯과 missedThresholdMinutes를 입력해 새 프로필을 생성한다', async () => {
    const createSpy = vi.spyOn(profileService, 'createProfile').mockResolvedValueOnce({
      profileId: 15,
      ownerUserId: 1,
      name: '첫째 아이',
      relationship: 'CHILD',
      birthDate: '2020-04-01',
      age: 6,
      ageGroupWarningTarget: 'CHILD',
      gender: null,
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:30:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '21:00:00',
      missedThresholdMinutes: 60,
      myRole: 'OWNER',
    });

    renderProfilesPage();
    await screen.findByText('홍길동');

    fireEvent.click(screen.getByRole('button', { name: '프로필 추가' }));
    fireEvent.change(screen.getByLabelText('이름 (별칭)'), { target: { value: '첫째 아이' } });
    fireEvent.change(screen.getByLabelText('관계'), { target: { value: 'CHILD' } });
    fireEvent.click(screen.getByLabelText('아침'));
    const morningPanel = screen.getByRole('dialog', { name: '아침 시각 선택' });
    fireEvent.click(within(morningPanel).getByRole('option', { name: '30분' }));
    fireEvent.click(within(morningPanel).getByRole('button', { name: '적용' }));

    fireEvent.click(screen.getByLabelText('취침 전'));
    const bedtimePanel = screen.getByRole('dialog', { name: '취침 전 시각 선택' });
    fireEvent.click(within(bedtimePanel).getByRole('option', { name: '9시' }));
    fireEvent.click(within(bedtimePanel).getByRole('option', { name: '00분' }));
    fireEvent.click(within(bedtimePanel).getByRole('button', { name: '적용' }));
    fireEvent.change(screen.getByLabelText('미복용 판정 유예 시간 (분)'), {
      target: { value: '60' },
    });

    fireEvent.click(screen.getByRole('button', { name: '프로필 생성' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '첫째 아이',
          relationship: 'CHILD',
          morningSlotTime: '08:30',
          bedtimeSlotTime: '21:00',
          missedThresholdMinutes: 60,
        }),
      );
    });
  });

  it('공유 코드 등록 시 만료 오류(SHARE_INVITE_INVALID)를 표시하고 유효 코드 입력 시 공유 프로필을 추가한다', async () => {
    const acceptSpy = vi
      .spyOn(shareService, 'acceptShareInvite')
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: ErrorCode.SHARE_INVITE_INVALID,
          message: '만료됨',
        }),
      )
      .mockResolvedValueOnce({
        shareId: 55,
        profileId: 20,
        profileName: '외할머니',
        ownerName: '김보호',
        shareRole: 'CAREGIVER_EDITOR',
        receiveMissedAlert: true,
        status: 'ACCEPTED',
      });

    renderProfilesPage();
    await screen.findByText('홍길동');

    fireEvent.click(screen.getByRole('button', { name: '공유 코드 등록' }));
    expect(screen.getByRole('dialog', { name: '공유 코드로 프로필 등록' })).toHaveAttribute('open');
    const inviteCodeInput = screen.getByLabelText('전달받은 공유 코드');
    fireEvent.change(inviteCodeInput, {
      target: { value: 'XX-9F8A-2C4B' },
    });
    fireEvent.click(screen.getByRole('button', { name: '프로필 공유받기' }));
    expect(
      await screen.findByText('YI-XXXX-XXXX 형식의 공유 코드를 입력해 주세요.'),
    ).toBeInTheDocument();
    expect(acceptSpy).not.toHaveBeenCalled();

    fireEvent.change(inviteCodeInput, {
      target: { value: 'yi-9f8a-2c4b' },
    });
    fireEvent.click(screen.getByRole('button', { name: '프로필 공유받기' }));

    expect(
      await screen.findByText('유효하지 않거나 만료된 공유 코드입니다.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '프로필 공유받기' }));

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenNthCalledWith(2, { inviteCode: 'YI-9F8A-2C4B' });
    });
    expect(
      await screen.findByText("'외할머니' (김보호님 공유) 프로필을 추가하고 선택했습니다."),
    ).toBeInTheDocument();
  });

  it('myRole에 따라 VIEWER는 상세·공유 현황만, CAREGIVER_EDITOR는 수정·공유 현황을, OWNER는 삭제·공유 관리를 표시한다', async () => {
    vi.spyOn(profileService, 'getProfiles').mockResolvedValueOnce([
      {
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-05-15',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'CAREGIVER_EDITOR',
        isShared: true,
        ownerName: '이보호',
        activeMedicationCount: 2,
      },
      {
        profileId: 13,
        name: '아버지',
        relationship: 'PARENT',
        birthDate: '1950-01-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'VIEWER',
        isShared: true,
        ownerName: '이보호',
        activeMedicationCount: 1,
      },
    ]);

    renderProfilesPage();

    await screen.findByText('아버지');
    expect(screen.getAllByRole('button', { name: '공유 관리' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: '공유 현황' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '수정' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '상세' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });

  it('프로필 수정 시 allergyMemo를 비워 저장하면 빈 문자열("")을 전송해 기존 메모를 초기화한다', async () => {
    const updateSpy = vi.spyOn(profileService, 'updateProfile').mockResolvedValueOnce({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: '',
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      myRole: 'OWNER',
    });

    renderProfilesPage();
    await screen.findByText('어머니');

    const editButtons = screen.getAllByRole('button', { name: '수정' });
    fireEvent.click(editButtons[1]);

    const allergyInput = await screen.findByLabelText('알레르기 · 기저질환 메모');
    await waitFor(() => {
      expect(allergyInput).toHaveValue('페니실린 주의');
    });

    fireEvent.change(allergyInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: '날짜 지우기' }));
    fireEvent.change(screen.getByLabelText('성별'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '수정 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          allergyMemo: '',
          birthDate: undefined,
          gender: undefined,
        }),
      );
    });
    expect(
      await screen.findByText("'어머니' 프로필 정보를 저장했습니다."),
    ).toBeInTheDocument();
  });

  it('임신·수유 중(pregnantOrNursing) 배지 표시, 생성/수정 저장 시 medications·drugs 캐시 무효화 및 VIEWER 읽기 전용을 처리한다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-05-15',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
      {
        profileId: 14,
        name: '배우자',
        relationship: 'SPOUSE',
        birthDate: '1992-07-01',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: true,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 2,
      },
      {
        profileId: 15,
        name: '동생',
        relationship: 'OTHER',
        birthDate: '1995-03-03',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: true,
        myRole: 'VIEWER',
        isShared: true,
        ownerName: '박보호',
        activeMedicationCount: 0,
      },
    ]);

    vi.spyOn(profileService, 'getProfile').mockImplementation(async (id) => ({
      profileId: id,
      ownerUserId: 1,
      name: id === 15 ? '동생' : '배우자',
      relationship: id === 15 ? 'OTHER' : 'SPOUSE',
      birthDate: '1992-07-01',
      age: 34,
      ageGroupWarningTarget: 'ADULT',
      gender: 'FEMALE',
      pregnantOrNursing: true,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: id === 15 ? 'VIEWER' : 'OWNER',
    }));

    const createSpy = vi.spyOn(profileService, 'createProfile').mockResolvedValueOnce({
      profileId: 16,
      ownerUserId: 1,
      name: '예비맘',
      relationship: 'OTHER',
      birthDate: '1994-01-01',
      age: 32,
      ageGroupWarningTarget: 'ADULT',
      gender: 'FEMALE',
      pregnantOrNursing: true,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });

    const updateSpy = vi.spyOn(profileService, 'updateProfile').mockResolvedValueOnce({
      profileId: 14,
      ownerUserId: 1,
      name: '배우자',
      relationship: 'SPOUSE',
      birthDate: '1992-07-01',
      age: 34,
      ageGroupWarningTarget: 'ADULT',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });

    renderProfilesPage(queryClient);

    expect(await screen.findAllByText('임신·수유·임신 계획')).toHaveLength(2);

    // VIEWER 상세 모달에서는 체크박스 비활성화 및 임신 계획 안내 문구 노출
    fireEvent.click(screen.getByRole('button', { name: '상세' }));
    const viewerToggle = await screen.findByLabelText('임신·수유 중 또는 임신 계획 중');
    await waitFor(() => {
      expect(viewerToggle).toBeChecked();
      expect(viewerToggle).toBeDisabled();
    });
    expect(
      screen.getByText(
        '임신·수유 중이거나 임신을 계획(준비) 중인 경우 켜 두세요. 활성화하면 DUR 임부금기 의약품 조회·등록 시 위험 경보를 우선 안내합니다.',
      ),
    ).toBeInTheDocument();
    const closeButtons = screen.getAllByRole('button', { name: '닫기' });
    fireEvent.click(closeButtons[closeButtons.length - 1]);

    // 신규 생성 시 pregnantOrNursing: true 전송
    fireEvent.click(screen.getByRole('button', { name: '프로필 추가' }));
    fireEvent.change(screen.getByLabelText('이름 (별칭)'), { target: { value: '예비맘' } });
    const createToggle = screen.getByLabelText('임신·수유 중 또는 임신 계획 중');
    expect(createToggle).not.toBeDisabled();
    fireEvent.click(createToggle);
    fireEvent.click(screen.getByRole('button', { name: '프로필 생성' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '예비맘',
          pregnantOrNursing: true,
        }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['drugs'] });
    });

    // 수정 시 pregnantOrNursing 해제 후 저장 + 캐시 무효화
    invalidateSpy.mockClear();
    const editButtons = screen.getAllByRole('button', { name: '수정' });
    fireEvent.click(editButtons[1]);
    const editToggle = await screen.findByLabelText('임신·수유 중 또는 임신 계획 중');
    await waitFor(() => {
      expect(editToggle).toBeChecked();
    });
    fireEvent.click(editToggle);
    fireEvent.click(screen.getByRole('button', { name: '수정 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        14,
        expect.objectContaining({
          pregnantOrNursing: false,
        }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['drugs'] });
    });
  });

  it('ProfileFormModal 검증 실패 시 유예 시간·allergyMemo 속성과 첫 오류 포커스·aria-describedby를 제공한다', async () => {
    renderProfilesPage();

    fireEvent.click(await screen.findByRole('button', { name: '프로필 추가' }));

    const nameInput = await screen.findByLabelText('이름 (별칭)');
    const allergyInput = screen.getByLabelText('알레르기 · 기저질환 메모');
    const thresholdInput = screen.getByLabelText('미복용 판정 유예 시간 (분)');

    expect(allergyInput).toHaveAttribute('maxlength', '500');
    expect(thresholdInput).toHaveAttribute('inputmode', 'numeric');

    fireEvent.change(nameInput, { target: { value: '어머니' } });
    fireEvent.change(thresholdInput, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: '프로필 생성' }));

    await waitFor(() => {
      expect(thresholdInput).toHaveAttribute('aria-invalid', 'true');
      expect(thresholdInput).toHaveAttribute('aria-describedby', 'profile-missed-threshold-error');
      expect(document.getElementById('profile-missed-threshold-error')).toHaveTextContent(
        '최소 10분 이상이어야 합니다.',
      );
      expect(document.activeElement).toBe(thresholdInput);
    });
  });

  it('임신·수유 강조 카드에 안전 필수 확인 배지와 활성화 시 DUR 임부금기 우선 안내 문구를 표시한다', async () => {
    renderProfilesPage();

    fireEvent.click(await screen.findByRole('button', { name: '프로필 추가' }));

    expect(await screen.findByText('안전 필수 확인')).toBeInTheDocument();
    expect(screen.queryByText(/임신·수유 안전 보호 활성화됨/)).not.toBeInTheDocument();

    const pregnantCheckbox = screen.getByLabelText('임신·수유 중 또는 임신 계획 중');
    fireEvent.click(pregnantCheckbox);

    expect(
      await screen.findByText(
        /임신·수유 안전 보호 활성화됨: 의약품 검색·등록 및 DUR 사전 점검 시 임부금기·수유 주의 경보를 최우선으로 표시합니다\./,
      ),
    ).toBeInTheDocument();
  });

  it('프로필 아바타 5MB·형식 사전 검사, 오프라인 가드, 업로드·삭제 및 VIEWER 컨트롤 숨김을 처리한다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:avatar-preview');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-05-15',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        profileImageUrl: null,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        profileImageUrl: 'https://media.ttagyulab.com/profiles/12/old.jpg',
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 2,
      },
      {
        profileId: 13,
        name: '아버지',
        relationship: 'PARENT',
        birthDate: '1950-01-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        profileImageUrl: 'https://media.ttagyulab.com/profiles/13/father.jpg',
        myRole: 'VIEWER',
        isShared: true,
        ownerName: '김보호',
        activeMedicationCount: 1,
      },
    ]);

    vi.spyOn(profileService, 'getProfile').mockImplementation(async (id) => ({
      profileId: id,
      ownerUserId: 1,
      name: id === 13 ? '아버지' : '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      profileImageUrl:
        id === 13
          ? 'https://media.ttagyulab.com/profiles/13/father.jpg'
          : 'https://media.ttagyulab.com/profiles/12/old.jpg',
      myRole: id === 13 ? 'VIEWER' : 'OWNER',
    }));

    const uploadSpy = vi.spyOn(profileService, 'uploadProfileImage').mockResolvedValueOnce({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      profileImageUrl: 'https://media.ttagyulab.com/profiles/12/new.webp',
      myRole: 'OWNER',
    });

    const deleteImageSpy = vi.spyOn(profileService, 'deleteProfileImage').mockResolvedValueOnce({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      profileImageUrl: null,
      myRole: 'OWNER',
    });

    renderProfilesPage(queryClient);

    // 카드 목록에서 어머니 프로필 아바타 이미지 렌더링 확인
    const motherCardImg = await screen.findByRole('img', { name: '어머니 프로필 사진' });
    expect(motherCardImg).toHaveAttribute('src', 'https://media.ttagyulab.com/profiles/12/old.jpg');

    // 1. VIEWER 상세 모달에서는 업로드·삭제 컨트롤 숨김 확인
    fireEvent.click(screen.getByRole('button', { name: '상세' }));
    expect(
      await screen.findByText('열람 전용 권한에서는 프로필 사진을 변경할 수 없습니다.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('프로필 이미지 파일 선택')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '이미지 업로드' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '사진 삭제' })).not.toBeInTheDocument();
    const closeBtns = screen.getAllByRole('button', { name: '닫기' });
    fireEvent.click(closeBtns[closeBtns.length - 1]);

    // 2. OWNER 편집 모달 열기 -> 비허용 MIME 및 5MB 초과 사전 차단
    const editButtons = screen.getAllByRole('button', { name: '수정' });
    fireEvent.click(editButtons[1]);

    const fileInput = await screen.findByLabelText('프로필 이미지 파일 선택');
    const invalidGif = new File(['gif-bytes'], 'anim.gif', { type: 'image/gif' });
    fireEvent.change(fileInput, { target: { files: [invalidGif] } });
    expect(
      await screen.findByText('JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다.'),
    ).toBeInTheDocument();

    const oversizedFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });
    expect(
      await screen.findByText('프로필 이미지는 최대 5MB까지 업로드할 수 있습니다.'),
    ).toBeInTheDocument();

    // 3. 유효 이미지 선택 -> 오프라인 가드 차단 -> 온라인 복구 후 업로드 성공
    const validFile = new File(['webp-data'], 'mother.webp', { type: 'image/webp' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    expect(createUrlSpy).toHaveBeenCalledWith(validFile);

    const onLineSpy = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: '이미지 업로드' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /현재 오프라인 상태여서 프로필 이미지 업로드 작업을 진행할 수 없습니다/,
    );
    expect(uploadSpy).not.toHaveBeenCalled();

    onLineSpy.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: '이미지 업로드' }));

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(12, validFile);
    });
    expect(await screen.findByText('프로필 이미지를 저장했습니다.')).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['profiles'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard', 'today'] });

    // 4. 사진 삭제 호출 및 기본 아바타 복원
    fireEvent.click(screen.getByRole('button', { name: '사진 삭제' }));
    await waitFor(() => {
      expect(deleteImageSpy).toHaveBeenCalledWith(12);
    });
    expect(
      await screen.findByText('프로필 이미지를 삭제하고 기본 아바타로 복원했습니다.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '사진 삭제' })).not.toBeInTheDocument();
    expect(revokeUrlSpy).toHaveBeenCalled();
  });
});
