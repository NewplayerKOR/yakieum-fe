import { Users } from 'lucide-react';
import { Link } from 'react-router';
import { ProfileAvatar } from '@/components/ui/profile-avatar';
import { useProfileContext } from '@/lib/profile';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';

/** 상단 헤더에서 복약 대상 프로필을 전환하는 스위처 */
export function ProfileSwitcher() {
  const { profiles, selectedProfile, selectedProfileId, selectProfile } = useProfileContext();

  if (profiles.length === 0) {
    return (
      <Link
        to="/profiles"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 text-sm font-semibold text-foreground transition-[background-color,transform] hover:bg-surface active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Users className="h-4 w-4 text-icon-brand" aria-hidden="true" />
        <span>프로필 관리</span>
      </Link>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-initial">
      <div className="flex min-h-11 min-w-0 max-w-[196px] flex-1 items-center gap-1.5 rounded-xl border border-border bg-subtle px-1.5 sm:max-w-none sm:flex-initial sm:px-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
        {selectedProfile ? (
          <ProfileAvatar
            name={selectedProfile.name}
            imageUrl={selectedProfile.profileImageUrl}
            size="xs"
            decorative
          />
        ) : (
          <Users className="h-4 w-4 shrink-0 text-icon-brand" aria-hidden="true" />
        )}
        <select
          aria-label="복약 대상 프로필 선택"
          value={selectedProfileId ?? ''}
          onChange={(e) => {
            const nextId = Number(e.target.value);
            if (!Number.isNaN(nextId) && nextId > 0) {
              void selectProfile(nextId);
            }
          }}
          className="min-h-11 w-full min-w-0 max-w-[168px] cursor-pointer truncate bg-transparent pr-5 text-sm font-semibold text-foreground focus-visible:outline-none sm:w-auto sm:max-w-[168px] xl:max-w-[200px]"
        >
          {profiles.map((profile) => (
            <option
              key={profile.profileId}
              value={profile.profileId}
              className="bg-surface text-foreground"
            >
              {profile.name} ({RELATIONSHIP_LABELS[profile.relationship]})
            </option>
          ))}
        </select>
      </div>

      <Link
        to="/profiles"
        className="hidden min-h-11 min-w-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-border-subtle bg-surface px-2.5 text-xs font-semibold text-muted-foreground transition-[color,background-color,transform] hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:inline-flex xl:px-3"
      >
        관리
      </Link>
    </div>
  );
}
