import { useState } from 'react';
import { Pill } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MedicationImageProps {
  src?: string | null;
  alt: string;
  className: string;
  fallbackClassName?: string;
  iconClassName?: string;
  /** 이미지가 없거나 로드 실패 시 대체 아이콘을 숨길지 여부 */
  hideFallbackWhenMissing?: boolean;
}

/**
 * 의약품 썸네일 이미지.
 * 지연 로딩과 비동기 디코딩을 적용하고, URL 부재·로드 실패 시 알약 아이콘 대체 UI를 렌더링한다.
 */
export function MedicationImage({
  src,
  alt,
  className,
  fallbackClassName = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sage text-icon-on-sage',
  iconClassName = 'h-5 w-5',
  hideFallbackWhenMissing = false,
}: MedicationImageProps) {
  const normalizedSrc = src?.trim() ?? '';
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!normalizedSrc || failedSrc === normalizedSrc) {
    if (hideFallbackWhenMissing) {
      return null;
    }

    return (
      <div className={cn(fallbackClassName)}>
        <Pill className={iconClassName} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(normalizedSrc)}
      className={className}
    />
  );
}
