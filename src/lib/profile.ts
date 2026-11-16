import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { useAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import * as profileService from '@/services/profile.service';

export const PROFILE_DEPENDENT_QUERY_KEYS = [
  'profile',
  'medications',
  'drugs',
  'schedules',
  'intake-logs',
  'statistics',
  'shares',
] as const;

/**
 * 접근 가능한 프로필 목록과 현재 선택된 활성 프로필을 동기화하는 훅.
 * 프로필 전환 시 하위 프로필 의존 쿼리 캐시를 일관되게 무효화한다.
 */
export function useProfileContext() {
  const { user, isAuthenticated, activeProfileId, setActiveProfileId } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.userId ?? null;

  const profilesQuery = useQuery({
    queryKey: ['profiles', userId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, resource: 'profiles' },
        fetcher: profileService.getProfiles,
      }),
    enabled: isAuthenticated && userId !== null,
  });

  const profiles = useMemo(() => profilesQuery.data ?? [], [profilesQuery.data]);

  const resolvedProfile = useMemo(() => {
    if (profiles.length === 0) {
      return null;
    }
    const matched = profiles.find((p) => p.profileId === activeProfileId);
    if (matched) {
      return matched;
    }
    return profiles.find((p) => p.relationship === 'SELF') ?? profiles[0];
  }, [profiles, activeProfileId]);

  useEffect(() => {
    if (resolvedProfile && resolvedProfile.profileId !== activeProfileId) {
      setActiveProfileId(resolvedProfile.profileId);
    }
  }, [resolvedProfile, activeProfileId, setActiveProfileId]);

  const invalidateProfileDependents = useCallback(async () => {
    await Promise.all(
      PROFILE_DEPENDENT_QUERY_KEYS.map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  }, [queryClient]);

  const selectProfile = useCallback(
    async (nextProfileId: number) => {
      if (nextProfileId === activeProfileId) {
        return;
      }
      setActiveProfileId(nextProfileId);
      await invalidateProfileDependents();
    },
    [activeProfileId, invalidateProfileDependents, setActiveProfileId],
  );

  const selectedProfileId = resolvedProfile?.profileId ?? activeProfileId;

  const profileDetailQuery = useQuery({
    queryKey: ['profile', userId, selectedProfileId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId: selectedProfileId, resource: 'profile-detail' },
        fetcher: () => profileService.getProfile(selectedProfileId!),
      }),
    enabled: isAuthenticated && userId !== null && selectedProfileId !== null,
  });

  return {
    profiles,
    profilesQuery,
    selectedProfile: resolvedProfile,
    selectedProfileId,
    profileDetail: profileDetailQuery.data ?? null,
    profileDetailQuery,
    selectProfile,
    invalidateProfileDependents,
  };
}
