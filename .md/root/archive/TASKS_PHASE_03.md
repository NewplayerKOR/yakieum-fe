# Phase 03 Completed Tasks Archive

## [x] `TASK-P03-DEV-01` [P1] 보호자 공유(초대 코드) 및 역할 기반(`myRole`) UI 제어 구현
- **Phase**: 03
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P02-DEV-04`
- **목표**: `PL-XXXX-XXXX` 초대 코드 발급·수락, 공유 보호자 목록·권한·미복용 알림 수신 설정 관리 및 역할별 UI 버튼 제어를 구현한다.
- **완료 기준 (DoD)**:
  - `POST .../shares/invite`, `POST /api/v1/profiles/shares/accept`, `GET/PATCH/DELETE .../shares` 연동.
  - `myRole`(`OWNER`, `CAREGIVER_EDITOR`, `VIEWER`)에 따라 수정·체크·삭제·공유 관리 버튼을 정확히 숨기거나 비활성화해 `VIEWER` 오조작 방지.
- **진행 결과 및 주요 구현**:
  - `src/services/share.service.ts`: 초대 발급·수락, 공유 목록 정규화(`normalizeProfileShareItem`), 권한/알림 수정, 권한 회수/공유 나가기 API 및 역할·상태 한글 매핑 구현
  - `src/components/ui/CopyButton.tsx`: 클립보드 복사(`navigator.clipboard.writeText` + `execCommand` 폴백) 및 버튼 외부 `role="status"` 라이브 안내 컴포넌트 구현
  - `src/components/shares/ShareAcceptModal.tsx`, `src/components/shares/ProfileShareModal.tsx`: `PL-XXXX-XXXX` 초대 코드 수락 모달과 `OWNER` 초대 발급·역할/알림 수정·회수 및 공유자 본인 알림 수신 토글(`shareRole` 미전송)·공유 나가기 모달 구현
  - `src/pages/ProfilesPage.tsx`, `src/pages/MedicationsPage.tsx`: 초대 코드 수락/공유 관리 진입 연동, 한글 권한 라벨 표시, `MedicationsPage` `selectedProfile` 미로딩 시 `canEdit` 방어 및 `VIEWER` 읽기 전용 안내 배너 추가
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 61 files, 0 warnings, 0 errors 통과
  - `npm test -- --run` (`vitest run`): 15 test files, 36 tests passed (0 failed, 0 skipped; `ProfileShareModal.test.tsx`, `ProfilesPage.test.tsx`, `MedicationsPage.test.tsx` 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2404 modules, 타입 검사 및 번들 생성 성공 (242ms)
- **미실행 사항 및 제한**:
  - 실제 백엔드 연동(`GET .../shares` 실제 DTO 및 `SHARE_INVITE_INVALID`/`SHARE_ALREADY_MEMBER`) E2E 검증은 `TASK-P04-QA-01`에서 수행 예정

---

## [x] `TASK-P03-DEV-02` [P1] 월간 복약 캘린더 및 순응도 통계 리포트 구현
- **Phase**: 03
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P02-DEV-04`
- **목표**: 월간 복약 캘린더 일자별 달성 배지와 기간별·약물별 복약 순응도(%) 통계 화면을 구현한다.
- **완료 기준 (DoD)**:
  - `GET .../intake-logs/calendar`의 `ALL_TAKEN`, `PARTIAL`, `HAS_MISSED`, `NONE` 배지 렌더링 및 날짜 선택 시 해당 일자 복약 내역 조회 연동.
  - `GET .../statistics/adherence` 기반 전체 및 약물별 순응도(`adherenceRate`) 시각화 구현.
- **진행 결과 및 주요 구현**:
  - `src/services/statistics.service.ts`: 월간 달력 달성 배지(`GET .../intake-logs/calendar`), 기간별 순응도 리포트(`GET .../statistics/adherence`) API 및 타임존 시프트 방지용 `YYYY-MM-DD` 순수 날짜 유틸리티 구현
  - `src/components/calendar/MonthlyCalendarCard.tsx`: 7열 월간 캘린더 그리드, 4종 `dailyBadge` 색상+기호 이중 인디케이터, 이전/다음 달·오늘 이동 및 날짜 선택 구현
  - `src/components/calendar/SelectedDateLogsCard.tsx`: 선택한 날짜의 `intake-logs` 조회 및 편집 권한자(`OWNER`/`CAREGIVER_EDITOR`) 상태 변경 연동(`statistics`·`intake-logs` 캐시 동기화)
  - `src/components/calendar/AdherenceStatsSection.tsx`, `src/index.css`: 선택 월/최근 7일/30일/커스텀 기간 필터, 전체 순응도 `progressbar` 요약 및 `@container` 반응형 약물별 순응도 테이블 구현
  - `src/pages/CalendarPage.tsx`, `src/App.tsx`: `/calendar` 플레이스홀더를 실제 캘린더·통계 화면으로 교체
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 67 files, 0 warnings, 0 errors 통과
  - `npm test -- --run` (`vitest run`): 16 test files, 38 tests passed (0 failed, 0 skipped; `CalendarPage.test.tsx` 2건 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2409 modules, 타입 검사 및 번들 생성 성공 (238ms)
- **미실행 사항 및 제한**:
  - 실제 백엔드 월간 캘린더·순응도 통계 집계 E2E 확인은 `TASK-P04-QA-01`에서 수행 예정

---

## [x] `TASK-P03-DEV-03` [P1] PWA Manifest·Service Worker(`sw.js`) Web Push 구독 구현
- **Phase**: 03
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P01-DEV-04`, `TASK-P02-DEV-04`
- **목표**: PWA 설치 가능 구성과 `sw.js` 기반 `WebPushPayload` 수신·알림 클릭 라우팅 및 구독 등록/해제를 구현한다.
- **완료 기준 (DoD)**:
  - PWA `manifest.webmanifest` 및 아이콘 구성, `sw.js` 내 `push`·`notificationclick` 핸들러 구현(`INTAKE_REMINDER`, `INTAKE_SNOOZE_REMINDER`, `CAREGIVER_MISSED_ALERT` 별 `url` 이동).
  - `POST /api/v1/notifications/subscriptions`, `DELETE /api/v1/notifications/subscriptions` 연동 및 브라우저 권한 거부/미지원 환경 안내 UI 처리.
- **진행 결과 및 주요 구현**:
  - `public/manifest.webmanifest`, `public/icons/*`, `index.html`: 한국어 앱 메타데이터, `display: "standalone"`, `start_url: "/"`, `192x192`·`512x512`·`maskable`·`svg` 아이콘 및 HTML `manifest`/`theme-color`/`apple-touch-icon` 연동
  - `public/sw.js`: `install`(`skipWaiting`), `activate`(`clients.claim`), `push`(`WebPushPayload` JSON/텍스트 파싱 및 `showNotification`), `notificationclick`(`payload.url` 동일 출처 정규화 후 열린 창 `focus`+`navigate` 또는 `clients.openWindow` 이동) 구현
  - `src/services/notification.service.ts`, `src/lib/push-notifications.ts`, `src/lib/pwa.ts`: `POST`/`DELETE /api/v1/notifications/subscriptions`(`DELETE` body 전송) 연동, VAPID Base64URL 디코딩, `PushManager` 구독·해제·권한/미지원/VAPID 상태 진단 및 `beforeinstallprompt`/`navigator.install()` 기반 조건부 PWA 설치 훅 구현
  - `src/main.tsx`, `src/lib/auth.tsx`, `src/App.tsx`, `src/components/intake/TodayIntakeSection.tsx`, `src/pages/SettingsPage.tsx`: SW 자동 등록, 로그아웃/알림 비활성화(`pushEnabled: false`) 시 기기 구독 자동 해제 동기화, `/profiles/:profileId/intake-logs` 딥링크·`?intakeLogId=` 홈 복약 카드 포커스/하이라이트 및 설정 화면 기기 Push/PWA 설치 UI 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 73 files, 0 warnings, 0 errors 통과
  - `npm test -- --run` (`vitest run`): 18 test files, 47 tests passed (0 failed, 0 skipped; `sw.test.ts`, `push-notifications.test.ts`, `SettingsPage.test.tsx`, `App.test.tsx` 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2412 modules, 타입 검사 및 번들 생성 성공 (249ms)
- **미실행 사항 및 제한**:
  - 실제 브라우저 Push 서비스 및 백엔드 VAPID 키 기반 종단간 푸시 수신 E2E 검증은 `TASK-P04-QA-01`에서 수행 예정

