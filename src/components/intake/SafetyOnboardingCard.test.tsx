import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafetyOnboardingCard } from '@/components/intake/SafetyOnboardingCard';
import {
  isSafetyOnboardingCompleted,
  markSafetyOnboardingPending,
} from '@/lib/safety-onboarding';
import * as profileService from '@/services/profile.service';
import type { ProfileDetail } from '@/services/profile.service';
import { RelationshipType } from '@/types/enums';

function createSelfProfile(overrides: Partial<ProfileDetail> = {}): ProfileDetail {
  return {
    profileId: 101,
    ownerUserId: 7,
    name: '김필로',
    relationship: RelationshipType.SELF,
    birthDate: '1994-05-12',
    age: 32,
    gender: 'FEMALE',
    ageGroupWarningTarget: 'ADULT',
    pregnantOrNursing: false,
    allergyMemo: null,
    morningSlotTime: '08:00:00',
    lunchSlotTime: '12:30:00',
    dinnerSlotTime: '18:30:00',
    bedtimeSlotTime: '22:30:00',
    missedThresholdMinutes: 120,
    myRole: 'OWNER',
    ...overrides,
  };
}

function renderCard(profile: ProfileDetail, userId = 7) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SafetyOnboardingCard profile={profile} userId={userId} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('SafetyOnboardingCard', () => {
  it('신규 가입 pending 플래그가 없으면 카드를 노출하지 않는다', () => {
    renderCard(createSelfProfile());
    expect(screen.queryByText('맞춤 의약품 안전 경보 설정')).not.toBeInTheDocument();
  });

  it('임신·수유 여부와 알레르기 메모를 PATCH로 저장하고 프로필별 완료 플래그를 기록해 재노출을 방지한다', async () => {
    const profile = createSelfProfile({ profileId: 101 });
    markSafetyOnboardingPending(101, 7);

    const updateSpy = vi.spyOn(profileService, 'updateProfile').mockResolvedValueOnce({
      ...profile,
      pregnantOrNursing: true,
      allergyMemo: '페니실린 알레르기',
    });

    const { unmount } = renderCard(profile, 7);

    expect(screen.getByText('맞춤 의약품 안전 경보 설정')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('임신·수유 중 또는 임신 계획 중'));
    fireEvent.change(screen.getByLabelText('알레르기 · 기저질환 메모 (선택)'), {
      target: { value: '페니실린 알레르기' },
    });
    fireEvent.click(screen.getByRole('button', { name: '안전 설정 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(101, {
        pregnantOrNursing: true,
        allergyMemo: '페니실린 알레르기',
      });
    });

    await waitFor(() => {
      expect(screen.queryByText('맞춤 의약품 안전 경보 설정')).not.toBeInTheDocument();
    });
    expect(isSafetyOnboardingCompleted(101)).toBe(true);

    unmount();
    renderCard(profile, 7);
    expect(screen.queryByText('맞춤 의약품 안전 경보 설정')).not.toBeInTheDocument();
  });

  it('[해당 없음 · 닫기] 클릭 시 API 호출 없이 완료 플래그를 기록하고 재노출을 방지한다', () => {
    const profile = createSelfProfile({ profileId: 102 });
    markSafetyOnboardingPending(102, 7);
    const updateSpy = vi.spyOn(profileService, 'updateProfile');

    const { unmount } = renderCard(profile, 7);

    expect(screen.getByText('맞춤 의약품 안전 경보 설정')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '해당 없음 · 닫기' }));

    expect(updateSpy).not.toHaveBeenCalled();
    expect(screen.queryByText('맞춤 의약품 안전 경보 설정')).not.toBeInTheDocument();
    expect(isSafetyOnboardingCompleted(102)).toBe(true);

    unmount();
    renderCard(profile, 7);
    expect(screen.queryByText('맞춤 의약품 안전 경보 설정')).not.toBeInTheDocument();
  });
});
