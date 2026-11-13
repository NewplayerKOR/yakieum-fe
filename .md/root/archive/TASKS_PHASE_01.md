# Phase 01 Completed Tasks Archive

## [x] `TASK-P01-DEV-02` [P1] 탈(脫) AI 디자인 시스템·라이트/다크 테마·공통 레이아웃 구축
- **Phase**: 01
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P01-DEV-01`
- **목표**: 보라색 계열·촘촘한 UI를 배제한 딥 틸/세이지 그린 기반 라이트·다크 테마 토큰과 `shadcn/ui`(`shadcn ^4.23.0`) 공통 컴포넌트 및 반응형 앱 셸을 구축한다.
- **완료 기준 (DoD)**:
  - 라이트(웜 오프화이트 `#FAF9F6`/`#F8FAFC` + 딥 틸 `#0F766E`) 및 다크(딥 슬레이트 `#0F172A` + 소프트 틸 `#2DD4BF`) CSS 변수 토큰과 테마 전환 토글(시스템/라이트/다크, `localStorage` 영속화) 구현.
  - 상태 색상(`TAKEN`, `PENDING`/`SNOOZED`, `MISSED`/경고, `SKIPPED`) 및 넉넉한 터치 타겟(주요 버튼 48px+, 본문 15~16px) 공통 스타일 정의.
  - 모바일 하단 내비게이션 / 데스크톱 집중형 레이아웃(`max-w-4xl` 내외) 공통 셸 및 `shadcn/ui` 기본 컴포넌트(Button, Card, Dialog, Input, Badge 등) 세팅 완료.
- **진행 결과 및 주요 구현**:
  - `index.html`: `<meta name="color-scheme" content="light dark">`, `viewport-fit=cover`, FOUC 방지 인라인 스크립트 적용
  - `src/index.css`: `:root` `color-scheme` 및 `light-dark()` 기반 시맨틱 토큰(Deep Teal / Sage Green, Warm Off-White / Deep Slate), 복약 상태 토큰 5종, 본문 16px·`text-wrap: balance`/`pretty`, `dialog:modal`/`dialog::backdrop` `overscroll-behavior: contain` 적용
  - `src/lib/theme.tsx`, `src/components/ThemeToggle.tsx`: 3상태(`system`/`light`/`dark`) 테마 컨텍스트, `localStorage` 영속화, `storage` 이벤트 탭 동기화 구현
  - `src/components/ui/`: `Button`(48px+ 터치 타겟), `Card`, `Badge`(상태 5종 variant), `Input`, `Label`, `Dialog`(네이티브 `<dialog>` `showModal()` + `closedby="any"` Safari 폴백) 구현
  - `src/components/layout/AppShell.tsx`, `src/App.tsx`: 데스크톱 `max-w-4xl` 상단 내비게이션 및 모바일 하단 고정 탭 바(`safe-area-inset-bottom` 반영) 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 17 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run`): 3 test files (`src/components/ui/dialog.test.tsx`, `src/lib/theme.test.tsx`, `src/App.test.tsx`), 4 tests passed (0 failed, 0 skipped)
  - `npm run build` (`tsc --noEmit && vite build`): 2275 modules, 타입 검사 및 번들 생성 성공 (218ms)
- **미실행 사항 및 제한**:
  - 실제 브라우저 뷰포트(375px / 1280px+) 시각 검수는 `TASK-P04-QA-02`에서 최종 점검 예정
