import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import * as authService from '@/services/auth.service';
import * as intakeService from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';
import App from './App';

function renderApp(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <App />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('App 라우팅 및 홈 대시보드', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);
  });

  it('인증된 사용자가 홈 접근 시 선택 프로필 기준 헤딩과 생활 시간대 요약을 표시하고 소개 페이지는 노출하지 않는다', async () => {
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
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
        activeMedicationCount: 0,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValueOnce({
      profileId: 10,
      ownerUserId: 1,
      name: '홍길동',
      relationship: 'SELF',
      birthDate: '1990-05-15',
      age: 36,
      ageGroupWarningTarget: 'ADULT',
      gender: 'MALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValueOnce({
      profileId: 10,
      profileName: '홍길동',
      date: '2026-11-13',
      summary: {
        totalCount: 0,
        takenCount: 0,
        pendingCount: 0,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [],
    });

    renderApp(['/']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: '홍길동 (본인) 프로필의 복약 현황' }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: /약과 사람을 잇는 안전한 복약 관리/ })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: '주 메뉴' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: '모바일 하단 메뉴' })).toBeInTheDocument();
    expect(await screen.findByLabelText('복약 대상 프로필 선택')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '오늘의 복약 체크리스트' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '생활 시간대 요약' })).toBeInTheDocument();

    expect(screen.queryByText('백엔드 연결 상태 (/api/health)')).not.toBeInTheDocument();
    expect(screen.queryByText('디자인 시스템 프리뷰')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '먹었어요 (확인 모달)' })).not.toBeInTheDocument();
  });

  it('비인증 사용자가 루트(/) 접근 시 서비스 소개 페이지(LandingPage)와 [로그인]·[회원가입] 버튼을 표시한다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(new Error('No session'));

    renderApp(['/']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /약과 사람을 잇는 안전한 복약 관리/ }),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link', { name: '로그인' }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole('link', { name: '회원가입' }).length).toBeGreaterThanOrEqual(2);
  });

  it('비인증 사용자가 보호 경로 딥링크(/medications) 접근 시 로그인 화면으로 리다이렉트된다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(new Error('No session'));

    renderApp(['/medications']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '약이음 로그인' })).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: '서비스 소개 보기' })).toHaveAttribute('href', '/');
  });

  it('푸시 알림 딥링크(/profiles/12/intake-logs?intakeLogId=1001) 접근 시 해당 프로필로 전환하고 복약 카드를 강조한다', async () => {
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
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
        activeMedicationCount: 0,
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
        ownerName: '김보호',
        activeMedicationCount: 1,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValue({
      profileId: 12,
      ownerUserId: 2,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'CAREGIVER_EDITOR',
    });
    const intakeSpy = vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-13',
      summary: {
        totalCount: 1,
        takenCount: 0,
        pendingCount: 1,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 1001,
          scheduleId: 301,
          medicationId: 201,
          medicationDisplayName: '타이레놀 500mg',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-13T08:30:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });

    renderApp(['/profiles/12/intake-logs?intakeLogId=1001']);

    await waitFor(() => {
      expect(intakeSpy).toHaveBeenCalledWith(12, expect.any(String));
    });
    const cardTitle = await screen.findByRole('heading', { name: '타이레놀 500mg' });
    expect(cardTitle.closest('[data-highlighted="true"]')).not.toBeNull();
  });

  it('묶음 푸시 딥링크(?intakeLogIds=1001,1002&groupName=비염약) 접근 시 해당 복약 카드 전체를 강조하고 묶음 안내 배너를 표시한다', async () => {
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValueOnce([
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 3,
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
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-14',
      summary: {
        totalCount: 3,
        takenCount: 0,
        pendingCount: 3,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 1001,
          scheduleId: 301,
          medicationId: 201,
          medicationDisplayName: '코싹정',
          medicationGroupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-14T08:30:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
        {
          logId: 1002,
          scheduleId: 302,
          medicationId: 202,
          medicationDisplayName: '지르텍',
          medicationGroupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-14T08:30:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
        {
          logId: 1003,
          scheduleId: 303,
          medicationId: 203,
          medicationDisplayName: '종합비타민',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'LUNCH',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-14T13:00:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });

    renderApp(['/profiles/12/intake-logs?intakeLogId=1001&intakeLogIds=1001,1002&groupName=%EB%B9%84%EC%97%BC%EC%95%BD']);

    const firstCard = await screen.findByRole('heading', { name: '코싹정' });
    const secondCard = screen.getByRole('heading', { name: '지르텍' });
    const thirdCard = screen.getByRole('heading', { name: '종합비타민' });

    expect(firstCard.closest('[data-highlighted="true"]')).not.toBeNull();
    expect(secondCard.closest('[data-highlighted="true"]')).not.toBeNull();
    expect(thirdCard.closest('[data-highlighted="true"]')).toBeNull();

    const banner = screen.getByRole('region', { name: '묶음 복약 알림 안내' });
    expect(banner).toHaveTextContent("'비염약' 그룹 · 2건");
  });

  it('푸시 딥링크(/profiles/12/intake-logs) 진입 후 헤더 프로필 스위처로 다른 프로필을 선택하면 되돌아가지 않고 전환된다', async () => {
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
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
        activeMedicationCount: 0,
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
        activeMedicationCount: 1,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockImplementation(async (profileId) => ({
      profileId,
      ownerUserId: 1,
      name: profileId === 10 ? '홍길동' : '어머니',
      relationship: profileId === 10 ? 'SELF' : 'PARENT',
      birthDate: profileId === 10 ? '1990-05-15' : '1952-03-10',
      age: profileId === 10 ? 36 : 74,
      ageGroupWarningTarget: profileId === 10 ? 'ADULT' : 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    }));
    vi.spyOn(intakeService, 'getIntakeLogs').mockImplementation(async (profileId) => ({
      profileId,
      profileName: profileId === 10 ? '홍길동' : '어머니',
      date: '2026-11-14',
      summary: {
        totalCount: 1,
        takenCount: 0,
        pendingCount: 1,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: profileId === 10 ? 2001 : 1001,
          scheduleId: 301,
          medicationId: 201,
          medicationDisplayName: profileId === 10 ? '본인 비타민' : '어머니 비염약',
          medicationGroupName: profileId === 10 ? null : '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-14T08:30:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    }));

    renderApp(['/profiles/12/intake-logs?intakeLogIds=1001,1002&groupName=%EB%B9%84%EC%97%BC%EC%95%BD']);

    expect(await screen.findByRole('heading', { name: '어머니 비염약' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '묶음 복약 알림 안내' })).toBeInTheDocument();

    const switcher = screen.getByLabelText('복약 대상 프로필 선택') as HTMLSelectElement;
    expect(switcher.value).toBe('12');

    fireEvent.change(switcher, { target: { value: '10' } });

    expect(await screen.findByRole('heading', { name: '본인 비타민' })).toBeInTheDocument();
    expect(switcher.value).toBe('10');
    expect(screen.queryByRole('region', { name: '묶음 복약 알림 안내' })).not.toBeInTheDocument();

    const profileLinks = screen.getAllByRole('link', { name: '프로필 관리' });
    expect(profileLinks.length).toBeGreaterThanOrEqual(1);
    for (const profileLink of profileLinks) {
      expect(profileLink.querySelector('button')).toBeNull();
    }
  });

  it('OAuth 콜백 실패 시 main 랜드마크·h1 제목과 중첩 버튼 없는 로그인 링크를 렌더링한다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(new Error('No session'));

    renderApp(['/auth/callback/unknown']);

    expect(await screen.findByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '소셜 로그인 처리' })).toBeInTheDocument();
    const backLink = screen.getByRole('link', { name: '로그인 화면으로 돌아가기' });
    expect(backLink).toHaveAttribute('href', '/login');
    expect(backLink.querySelector('button')).toBeNull();
  });

  it('CAREGIVER_TAKEN_ALERT 딥링크 접근 시 프로필 자동 전환·대리 복약 완료 배너 및 대상 카드 강조를 표시한다', async () => {
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '김소유',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValueOnce([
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
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-19',
      summary: {
        totalCount: 2,
        takenCount: 2,
        pendingCount: 0,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 4001,
          scheduleId: 301,
          medicationId: 201,
          medicationDisplayName: '코싹정',
          medicationGroupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-19T08:30:00+09:00',
          status: 'TAKEN',
          actualTakenAt: '2026-11-19T08:35:00+09:00',
          checkedByUserName: '홍길동',
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
        {
          logId: 4002,
          scheduleId: 302,
          medicationId: 202,
          medicationDisplayName: '지르텍',
          medicationGroupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-19T08:30:00+09:00',
          status: 'TAKEN',
          actualTakenAt: '2026-11-19T08:35:00+09:00',
          checkedByUserName: '홍길동',
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });

    renderApp([
      '/profiles/12/intake-logs?intakeLogId=4001&intakeLogIds=4001,4002&groupName=%EB%B9%84%EC%97%BC%EC%95%BD&notificationType=CAREGIVER_TAKEN_ALERT&checkedByUserName=%ED%99%8D%EA%B8%B8%EB%8F%99',
    ]);

    const firstCard = await screen.findByRole('heading', { name: '코싹정' });
    const secondCard = screen.getByRole('heading', { name: '지르텍' });
    expect(firstCard.closest('[data-highlighted="true"]')).not.toBeNull();
    expect(secondCard.closest('[data-highlighted="true"]')).not.toBeNull();

    const caregiverBanner = screen.getByRole('region', { name: '대리 복약 완료 알림 안내' });
    expect(caregiverBanner).toHaveTextContent(
      "홍길동님이 '비염약' 그룹 2건의 복약 완료를 기록했습니다.",
    );
    expect(screen.queryByRole('region', { name: '묶음 복약 알림 안내' })).not.toBeInTheDocument();
  });

  it('미매칭 경로 접근 시 비인증 사용자는 소개 페이지(/)로, 인증 사용자는 홈 대시보드로 폴백 리다이렉트된다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(new Error('No session'));

    const { unmount } = renderApp(['/unknown/non-existent-route']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /약과 사람을 잇는 안전한 복약 관리/ }),
      ).toBeInTheDocument();
    });
    unmount();

    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-25T00:00:00+09:00',
    });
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
        activeMedicationCount: 0,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValueOnce({
      profileId: 10,
      ownerUserId: 1,
      name: '홍길동',
      relationship: 'SELF',
      birthDate: '1990-05-15',
      age: 36,
      ageGroupWarningTarget: 'ADULT',
      gender: 'MALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValueOnce({
      profileId: 10,
      profileName: '홍길동',
      date: '2026-11-25',
      summary: {
        totalCount: 0,
        takenCount: 0,
        pendingCount: 0,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [],
    });

    renderApp(['/unknown/non-existent-route']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: '홍길동 (본인) 프로필의 복약 현황' }),
      ).toBeInTheDocument();
    });
  });

  it('공개 약관(/terms) 및 개인정보처리방침(/privacy) 경로는 비인증 상태에서도 바로 열람할 수 있다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('No session'));

    const { unmount } = renderApp(['/terms']);
    expect(
      await screen.findByRole('heading', { level: 1, name: '약이음 서비스 이용약관' }),
    ).toBeInTheDocument();
    unmount();

    renderApp(['/privacy']);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '개인정보 수집 및 이용 동의 (개인정보처리방침)',
      }),
    ).toBeInTheDocument();
  });
});
