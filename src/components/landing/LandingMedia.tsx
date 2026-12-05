import { CheckCircle2, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LandingMediaItem } from '@/data/landing-media';
import { useOptionalTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

export interface LandingMediaProps {
  item: LandingMediaItem;
  /** Hero LCP 후보 미디어(`hero`)는 `fetchpriority="high"` + eager, 하단(`below-fold`)은 `loading="lazy"` */
  priority?: 'hero' | 'below-fold';
  /** 스크롤 스토리텔링 스테이지에서 비활성 패널일 때 영상 자동 재생 일시 정지 */
  isActive?: boolean;
  className?: string;
}

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function supportsNativeLazyMedia(): boolean {
  return (
    typeof HTMLMediaElement !== 'undefined' &&
    Object.hasOwn(HTMLMediaElement.prototype, 'loading')
  );
}

/**
 * 서비스 소개 페이지 공용 미디어 렌더러.
 * - 이미지(`.webp`/`.png`), 무음 루프 영상(`.webm`/`.mp4` + `poster`), GIF(`.gif`)를 단일 인터페이스로 호환한다.
 * - Hero LCP: `fetchpriority="high"`(미lazy) + 명시적 `width`/`height`로 CLS 0을 보장한다.
 * - Below-fold `<video>`: `loading="lazy"` + `Object.hasOwn(HTMLMediaElement.prototype, 'loading')`
 *   미지원 브라우저용 `IntersectionObserver` 폴백을 제공한다.
 * - WCAG 2.2.2 일시정지/재생 토글(라벨 전환형, `aria-pressed` 미사용)과 `prefers-reduced-motion: reduce`
 *   자동 재생 중단을 준수한다.
 * - 에셋 누락·로드 실패 시 정돈된 앱 UI 폴백 카드로 안전하게 대체한다.
 */
export function LandingMedia({
  item,
  priority = 'below-fold',
  isActive = true,
  className,
}: LandingMediaProps) {
  const themeCtx = useOptionalTheme();
  const resolvedTheme = themeCtx?.resolvedTheme ?? 'light';
  const isHero = priority === 'hero';
  const isVideo = item.kind === 'video';
  const isGif = item.kind === 'gif';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(
    getInitialReducedMotion,
  );
  const [userPaused, setUserPaused] = useState<boolean>(getInitialReducedMotion);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [videoPosterFallbackKey, setVideoPosterFallbackKey] = useState<string | null>(null);

  const nativeLazySupported = supportsNativeLazyMedia();
  const [isVideoActivated, setIsVideoActivated] = useState<boolean>(
    () => !isVideo || isHero || nativeLazySupported || typeof IntersectionObserver === 'undefined',
  );

  // prefers-reduced-motion 실시간 변경 감지 (비활성 전환 시 자동 재생 즉시 중단)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
      if (event.matches) {
        setUserPaused(true);
        const video = videoRef.current;
        if (video) {
          video.removeAttribute('autoplay');
          video.pause();
        }
      }
    };
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  // HTMLMediaElement.prototype.loading 미지원 브라우저용 IntersectionObserver 폴백
  useEffect(() => {
    if (!isVideo || isHero || isVideoActivated) {
      return;
    }
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVideoActivated(true);
            observer.unobserve(entry.target);
            break;
          }
        }
      },
      { rootMargin: '200px 0px' },
    );

    observer.observe(video);
    return () => observer.disconnect();
  }, [isVideo, isHero, isVideoActivated]);

  const activeSrc =
    resolvedTheme === 'dark'
      ? (item.sources.darkSrc ?? item.sources.src)
      : (item.sources.src ?? item.sources.darkSrc);
  const activeWebmSrc =
    resolvedTheme === 'dark'
      ? (item.sources.darkWebmSrc ?? item.sources.webmSrc)
      : (item.sources.webmSrc ?? item.sources.darkWebmSrc);
  const activeMp4Src =
    resolvedTheme === 'dark'
      ? (item.sources.darkMp4Src ?? item.sources.mp4Src)
      : (item.sources.mp4Src ?? item.sources.darkMp4Src);
  const activePosterSrc =
    resolvedTheme === 'dark'
      ? (item.sources.darkPosterSrc ?? item.sources.posterSrc)
      : (item.sources.posterSrc ?? item.sources.darkPosterSrc);

  const mediaKey = `${item.id}:${item.kind}:${resolvedTheme}`;
  const isVideoFailedToPoster = videoPosterFallbackKey === mediaKey;
  const hasHardError = failedKey === mediaKey;

  const isPaused = userPaused || !isActive;

  // 비디오 활성화 및 테마/활성 상태 변화에 따른 재생 동기화
  useEffect(() => {
    if (!isVideo || isVideoFailedToPoster || hasHardError) {
      return;
    }
    const video = videoRef.current;
    if (!video || !isVideoActivated) {
      return;
    }
    if (isPaused) {
      video.pause();
      return;
    }
    if (!prefersReducedMotion) {
      Promise.resolve(video.play()).catch(() => {
        // 브라우저 자동 재생 정책 차단 시 포스터·수동 재생 버튼 유지
      });
    }
  }, [
    isVideo,
    isVideoActivated,
    isPaused,
    prefersReducedMotion,
    isVideoFailedToPoster,
    hasHardError,
    activeWebmSrc,
    activeMp4Src,
  ]);

  // 다크/라이트 테마 전환 또는 lazy 활성화 시 <source> 변경 반영
  useEffect(() => {
    if (!isVideo || !isVideoActivated || isVideoFailedToPoster || hasHardError) {
      return;
    }
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (typeof video.load === 'function') {
      video.load();
    }
    if (!isPaused && !prefersReducedMotion) {
      Promise.resolve(video.play()).catch(() => {
        // 자동 재생 제한 환경 무시
      });
    }
  }, [
    isVideo,
    isVideoActivated,
    activeWebmSrc,
    activeMp4Src,
    isVideoFailedToPoster,
    hasHardError,
    isPaused,
    prefersReducedMotion,
  ]);

  const handleTogglePlayback = () => {
    if (isVideo) {
      const video = videoRef.current;
      if (userPaused) {
        setUserPaused(false);
        if (video) {
          Promise.resolve(video.play()).catch(() => {
            // 재생 실패 시 상태 유지
          });
        }
      } else {
        setUserPaused(true);
        video?.pause();
      }
      return;
    }
    if (isGif) {
      setUserPaused((prev) => !prev);
    }
  };

  const renderFallbackCard = () => (
    <div
      data-landing-media-fallback="true"
      style={{ aspectRatio: `${item.width} / ${item.height}` }}
      className="flex w-full flex-col justify-between bg-subtle p-5 sm:p-7"
    >
      <div className="space-y-3">
        <span className="inline-flex items-center rounded-full border border-sage-border bg-sage px-3 py-1 text-xs font-semibold text-sage-foreground">
          {item.fallbackBadge}
        </span>
        <p className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
          {item.fallbackTitle}
        </p>
      </div>
      <ul className="space-y-2 border-t border-border-subtle pt-4 text-sm font-medium text-foreground">
        {item.fallbackHighlights.map((line) => (
          <li key={line} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-icon-brand" aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  const showGifPoster = isGif && userPaused && Boolean(activePosterSrc);
  const resolvedImageSrc = isVideo
    ? activePosterSrc
    : showGifPoster
      ? activePosterSrc
      : activeSrc;

  const shouldRenderVideo =
    isVideo && !isVideoFailedToPoster && !hasHardError && Boolean(activeWebmSrc || activeMp4Src);
  const shouldRenderImage = !shouldRenderVideo && !hasHardError && Boolean(resolvedImageSrc);

  // React 19 표준 fetchPriority prop + HTMLMediaElement.loading 확장 속성 적용
  const imagePriorityProps = isHero
    ? { fetchPriority: 'high' as const }
    : { loading: 'lazy' as const };
  const videoLazyProps = !isHero ? ({ loading: 'lazy' } as Record<string, string>) : {};

  return (
    <figure
      className={cn(
        'overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-md',
        className,
      )}
    >
      {/* 앱 디바이스 브라우저 크롬 헤더 */}
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-subtle/90 px-3.5 py-2.5 lg:px-4 lg:py-3">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
        </div>
        <span className="min-w-0 truncate text-xs font-semibold text-muted-foreground lg:text-sm">
          {item.frameLabel}
        </span>
        <span className="w-9 shrink-0" aria-hidden="true" />
      </div>

      {/* 실제 앱 미디어 뷰포트 */}
      <div className="relative bg-canvas">
        {shouldRenderVideo ? (
          <>
            <video
              ref={videoRef}
              width={item.width}
              height={item.height}
              aria-label={item.alt}
              autoPlay={!prefersReducedMotion && !userPaused}
              muted
              loop
              playsInline
              preload={isVideoActivated ? 'metadata' : 'none'}
              poster={isVideoActivated ? activePosterSrc : undefined}
              data-poster={!isVideoActivated ? activePosterSrc : undefined}
              data-preload={!isVideoActivated ? 'metadata' : undefined}
              onError={() => {
                if (activePosterSrc) {
                  setVideoPosterFallbackKey(mediaKey);
                } else {
                  setFailedKey(mediaKey);
                }
              }}
              className="block h-auto w-full object-cover"
              {...videoLazyProps}
            >
              {activeWebmSrc && (
                <source
                  src={isVideoActivated ? activeWebmSrc : undefined}
                  data-src={!isVideoActivated ? activeWebmSrc : undefined}
                  type="video/webm"
                />
              )}
              {activeMp4Src && (
                <source
                  src={isVideoActivated ? activeMp4Src : undefined}
                  data-src={!isVideoActivated ? activeMp4Src : undefined}
                  type="video/mp4"
                />
              )}
            </video>

            {/* WCAG 2.2.2 자동 재생 일시정지/재생 토글 (라벨 전환형 → aria-pressed 미사용) */}
            <button
              type="button"
              onClick={handleTogglePlayback}
              className="absolute right-3 bottom-3 z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm backdrop-blur-xs transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {userPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-icon-brand" aria-hidden="true" />
                  <span>영상 재생</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-icon-brand" aria-hidden="true" />
                  <span>영상 일시정지</span>
                </>
              )}
            </button>
          </>
        ) : shouldRenderImage ? (
          <>
            <img
              src={resolvedImageSrc}
              alt={item.alt}
              width={item.width}
              height={item.height}
              decoding="async"
              onError={() => setFailedKey(mediaKey)}
              className="block h-auto w-full object-cover"
              {...imagePriorityProps}
            />
            {isGif && activePosterSrc && (
              <button
                type="button"
                onClick={handleTogglePlayback}
                className="absolute right-3 bottom-3 z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm backdrop-blur-xs transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {userPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-icon-brand" aria-hidden="true" />
                    <span>애니메이션 재생</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-icon-brand" aria-hidden="true" />
                    <span>애니메이션 일시정지</span>
                  </>
                )}
              </button>
            )}
          </>
        ) : (
          renderFallbackCard()
        )}
      </div>

      <figcaption className="sr-only">{item.caption}</figcaption>
    </figure>
  );
}
