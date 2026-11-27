import { useState } from 'react';
import { cn } from '@/lib/utils';

export type ProfileAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface ProfileAvatarProps {
  name: string;
  imageUrl?: string | null;
  size?: ProfileAvatarSize;
  className?: string;
  /** 인접한 텍스트 라벨과 함께 노출될 때 중복 스크린리더 낭독을 피하려면 true로 지정 */
  decorative?: boolean;
}

const SIZE_STYLES: Record<ProfileAvatarSize, { container: string; pixels: number }> = {
  xs: { container: 'h-8 w-8 text-xs', pixels: 32 },
  sm: { container: 'h-9 w-9 text-sm', pixels: 36 },
  md: { container: 'h-12 w-12 text-base', pixels: 48 },
  lg: { container: 'h-14 w-14 text-lg', pixels: 56 },
  xl: { container: 'h-18 w-18 text-xl', pixels: 72 },
  '2xl': { container: 'h-24 w-24 text-2xl', pixels: 96 },
};

function getInitialCharacter(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return '?';
  }
  const firstChar = Array.from(trimmed)[0];
  return firstChar ? firstChar.toUpperCase() : '?';
}

/**
 * 공용 원형 프로필 아바타.
 * profileImageUrl 존재 시 lazy-loading 이미지를 렌더링하고, 미등록·로드 오류 시 딥 틸·세이지 그린 이니셜로 폴백한다.
 */
export function ProfileAvatar({
  name,
  imageUrl,
  size = 'md',
  className,
  decorative = false,
}: ProfileAvatarProps) {
  const normalizedUrl = imageUrl?.trim() ?? '';
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const { container, pixels } = SIZE_STYLES[size];
  const initial = getInitialCharacter(name);
  const label = name.trim() ? `${name.trim()} 프로필 사진` : '프로필 사진';

  if (normalizedUrl && failedUrl !== normalizedUrl) {
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-sage-border bg-sage',
          container,
          className,
        )}
      >
        <img
          src={normalizedUrl}
          alt={decorative ? '' : label}
          width={pixels}
          height={pixels}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(normalizedUrl)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : `${name.trim() || '프로필'} 기본 아바타`}
      aria-hidden={decorative ? 'true' : undefined}
      data-testid="profile-avatar-fallback"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-sage-border bg-sage font-bold text-primary select-none',
        container,
        className,
      )}
    >
      {initial}
    </span>
  );
}
