/**
 * 서비스 소개 페이지(LandingPage)의 시각 미디어 단일 매니페스트.
 *
 * 교체 방법 (Drop-in Replacement):
 * - 동일 파일명으로 `public/landing/`의 에셋을 덮어쓰면 코드 수정 없이 즉시 반영된다.
 * - 스크린샷(`.webp`) ↔ 루프 영상(`.webm`/`.mp4` + `poster.webp`) ↔ GIF(`.gif`) 간
 *   포맷을 바꾸려면 아래 해당 항목의 `kind`와 `sources` 경로만 수정하면 `<LandingMedia />`가 자동 처리한다.
 */

export type LandingMediaKind = 'image' | 'video' | 'gif';

export interface LandingMediaSource {
  /** 기본(라이트 테마) 이미지 또는 GIF 경로 */
  src?: string;
  /** 다크 테마 이미지 또는 GIF 경로 (미지정 시 src 사용) */
  darkSrc?: string;
  /** 무음 루프 비디오 WebM 소스 (라이트) */
  webmSrc?: string;
  /** 무음 루프 비디오 WebM 소스 (다크, 미지정 시 webmSrc 사용) */
  darkWebmSrc?: string;
  /** 무음 루프 비디오 MP4(H.264) 소스 (라이트, Safari/iOS 호환) */
  mp4Src?: string;
  /** 무음 루프 비디오 MP4(H.264) 소스 (다크, 미지정 시 mp4Src 사용) */
  darkMp4Src?: string;
  /** 비디오 정적 포스터 또는 GIF 일시정지 프레임 (라이트) */
  posterSrc?: string;
  /** 비디오 정적 포스터 또는 GIF 일시정지 프레임 (다크, 미지정 시 posterSrc 사용) */
  darkPosterSrc?: string;
}

export type LandingMediaId = 'hero' | 'intake' | 'family' | 'dur' | 'calendar';

export interface LandingMediaItem {
  id: LandingMediaId;
  kind: LandingMediaKind;
  width: number;
  height: number;
  /** 브라우저 프레임 상단 주소/화면 라벨 */
  frameLabel: string;
  /** 스크린리더용 대체 텍스트 및 비디오 설명 */
  alt: string;
  /** 무음 데모 영상·이미지 하단/보조 설명 (WCAG 1.2.1 텍스트 대안) */
  caption: string;
  /** 미디어 로드 실패 시 표시할 앱 UI 폴백 배지 */
  fallbackBadge: string;
  /** 미디어 로드 실패 시 표시할 앱 UI 폴백 제목 */
  fallbackTitle: string;
  /** 미디어 로드 실패 시 표시할 앱 UI 폴백 핵심 항목 */
  fallbackHighlights: readonly string[];
  sources: LandingMediaSource;
}

export const LANDING_MEDIA: Record<LandingMediaId, LandingMediaItem> = {
  hero: {
    id: 'hero',
    kind: 'image',
    width: 1080,
    height: 720,
    frameLabel: '약이음 · 오늘의 복약 홈',
    alt: '약이음 홈 화면에서 가족별 오늘 복약 달성 현황과 예정 복약 체크리스트를 한눈에 확인하는 실제 앱 화면',
    caption: '가족별 오늘 복약 진행률과 예정 복약 일정을 한 화면에서 확인합니다.',
    fallbackBadge: '오늘의 복약 홈',
    fallbackTitle: '어머니님, 오늘도 건강한 하루 보내세요',
    fallbackHighlights: [
      '전체 프로필 오늘 복약 대시보드 (어머니 · 나 · 아이)',
      '생활 시간대별 체크리스트 및 원터치 먹었어요 버튼',
      '오프라인 임시 저장 · 앱 아이콘 배지 자동 동기화',
    ],
    sources: {
      src: '/landing/hero-dashboard-light.webp',
      darkSrc: '/landing/hero-dashboard-dark.webp',
    },
  },
  intake: {
    id: 'intake',
    kind: 'video',
    width: 1080,
    height: 720,
    frameLabel: '원터치 복약 체크 · 실시간 반영',
    alt: '오늘의 복약 체크리스트에서 먹었어요 버튼을 연속으로 탭해 0ms 즉시 복용 완료로 반영되는 시연 영상',
    caption:
      '비타민D와 오메가3 카드의 먹었어요 버튼을 연속 클릭하면 대기 없이 즉시 복용 완료 배지와 달성 건수가 갱신됩니다.',
    fallbackBadge: '01 · 원터치 복약 · 정시 알림',
    fallbackTitle: '탭 한 번으로 끝나는 오늘의 복약',
    fallbackHighlights: [
      '버튼 잠김 없이 여러 약물을 연속 원터치 기록',
      '시간대별 N건 모두 먹었어요 일괄 체크',
      '오프라인 상태에서도 임시 저장 후 자동 동기화',
    ],
    sources: {
      webmSrc: '/landing/chapter-intake-light.webm',
      darkWebmSrc: '/landing/chapter-intake-dark.webm',
      mp4Src: '/landing/chapter-intake-light.mp4',
      darkMp4Src: '/landing/chapter-intake-dark.mp4',
      posterSrc: '/landing/chapter-intake-light-poster.webp',
      darkPosterSrc: '/landing/chapter-intake-dark-poster.webp',
    },
  },
  family: {
    id: 'family',
    kind: 'image',
    width: 1080,
    height: 720,
    frameLabel: '가족 프로필 · 보호자 공유 관리',
    alt: '본인, 부모님, 자녀 프로필을 한 계정에서 전환하고 공동 관리·열람 전용 보호자 권한을 관리하는 화면',
    caption: '가족 구성원별 생활 시간대와 보호자 공동 관리 권한을 한곳에서 관리합니다.',
    fallbackBadge: '02 · 가족 · 보호자 공동 케어',
    fallbackTitle: '부모님과 아이의 복약도 함께 챙겨요',
    fallbackHighlights: [
      '본인 · 부모님 · 자녀 다중 프로필 즉시 전환',
      '초대 코드로 공동 관리 · 열람 전용 보호자 연결',
      '대리 복약 완료 알림 및 미복용 케어 알림 연동',
    ],
    sources: {
      src: '/landing/chapter-family-light.webp',
      darkSrc: '/landing/chapter-family-dark.webp',
    },
  },
  dur: {
    id: 'dur',
    kind: 'image',
    width: 1080,
    height: 720,
    frameLabel: '처방전 등록 · 식약처 DUR 안전 점검',
    alt: '복용 중인 약물 목록에서 식약처 DUR 고령자 주의, 병용금기, 중복 성분 경고 배지와 잔여 수량을 확인하는 화면',
    caption: '처방전 사진 등록과 식약처 DUR 점검으로 위험·주의 성분을 미리 알립니다.',
    fallbackBadge: '03 · 처방전 등록 · 식약처 DUR',
    fallbackTitle: '처방전 사진 한 장과 식약처 DUR 점검',
    fallbackHighlights: [
      '처방전·약봉투 분석 후 이미지는 서버에서 즉시 폐기',
      '병용금기 · 임부금기 · 고령자 주의 · 중복 성분 표시',
      '잔여 수량 소진 D-Day 및 리필 이력 관리',
    ],
    sources: {
      src: '/landing/chapter-dur-light.webp',
      darkSrc: '/landing/chapter-dur-dark.webp',
    },
  },
  calendar: {
    id: 'calendar',
    kind: 'image',
    width: 1080,
    height: 720,
    frameLabel: '월간 캘린더 · 복약 리포트',
    alt: '월간 복약 캘린더에서 날짜별 완료·일부·미복용 배지와 선택 날짜의 복약 상세 내역을 확인하는 화면',
    caption: '일자별 복약 기록을 추적하고 병원·약국 진료용 복약 리포트로 인쇄합니다.',
    fallbackBadge: '04 · 월간 캘린더 · 복약 리포트',
    fallbackTitle: '꾸준한 복약 습관부터 진료 리포트까지',
    fallbackHighlights: [
      '일자별 전체 완료 · 일부 · 미복용 상태 달력 배지',
      '연속 달성 스트릭 및 시간대별 취약 패턴 분석',
      '병원·약국 제시용 인쇄·PDF 복약 리포트 출력',
    ],
    sources: {
      src: '/landing/chapter-calendar-light.webp',
      darkSrc: '/landing/chapter-calendar-dark.webp',
    },
  },
};
