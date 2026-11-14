import { Users } from 'lucide-react';
import { Link } from 'react-router';
import { useProfileContext } from '@/lib/profile';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';

/** 상단 헤더에서 복약 대상 프로필을 전환하는 스위처 */
export function ProfileSwitcher() {
  const { profiles, selectedProfileId, selectProfile } = useProfileContext();

  if (profiles.length === 0) {
    return (
      <Link
        to="/profiles"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 text-sm font-semibold text-foreground hover:bg-surface"
      >
        <Users className="h-4 w-4 text-primary" aria-hidden="true" />
        <span>프로필 관리</span>
      </Link>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-border bg-subtle px-2 py-1 sm:px-2.5">
        <Users className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <select
          aria-label="복약 대상 프로필 선택"
          value={selectedProfileId ?? ''}
          onChange={(e) => {
            const nextId = Number(e.target.value);
            if (!Number.isNaN(nextId) && nextId > 0) {
              void selectProfile(nextId);
            }
          }}
          className="min-h-9 min-w-0 max-w-[116px] cursor-pointer truncate bg-transparent pr-1 text-sm font-semibold text-foreground focus-visible:outline-none sm:max-w-[200px]"
        >
          {profiles.map((profile) => (
            <option key={profile.profileId} value={profile.profileId}>
              {profile.name} ({RELATIONSHIP_LABELS[profile.relationship]})
            </option>
          ))}
        </select>
      </div>

      <Link
        to="/profiles"
        className="hidden min-h-10 items-center rounded-xl border border-border-subtle bg-surface px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground sm:inline-flex"
      >
        관리
      </Link>
    </div>
  );
}
