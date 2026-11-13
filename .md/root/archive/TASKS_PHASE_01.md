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

---

## [x] `TASK-P01-DEV-03` [P1] 공통 API 클라이언트·인증 토큰 관리·도메인 타입 정의
- **Phase**: 01
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P01-DEV-01`
- **목표**: [API_SPEC.md](file:///C:/dev/work/phil-log/front/.md/docs/API_SPEC.md)와 [FRONTEND_HANDOFF.md](file:///C:/dev/work/phil-log/front/.md/docs/FRONTEND_HANDOFF.md) 규격에 맞춘 공통 API 클라이언트, 토큰 자동 재발급, Enum/에러 코드 타입을 구현한다.
- **완료 기준 (DoD)**:
  - `ApiResponse<T>` / `PageResponse<T>` 언래핑 및 `withCredentials: true` 기본 적용.
  - `accessToken` 메모리 보관 + `401 AUTH_UNAUTHORIZED` 발생 시 `POST /api/v1/auth/refresh` 단일 큐잉 재발급 및 원래 요청 재시도(`AUTH_REFRESH_TOKEN_EXPIRED` 시 로그인 화면 이동) 구현.
  - 11개 필수 Enum(`AuthProvider`, `RelationshipType`, `ShareRole`, `IntakeStatus` 등) 및 23개 표준 `ErrorCode` 사용자 친화 메시지 매핑 완료.
  - 토큰 재발급 큐잉·에러 매핑에 대한 `Vitest` 단위 테스트 작성 및 통과.
- **진행 결과 및 주요 구현**:
  - `src/types/enums.ts`: 11개 필수 도메인 Enum 및 `ProfileRole` 정의
  - `src/types/api.ts`: `ApiResponse<T>`, `PageResponse<T>`, `FieldError`, `ApiErrorResponse` 타입 정의
  - `src/types/error-codes.ts`: 23개 표준 `ErrorCode`, `ERROR_MESSAGES`, `ApiError`, `getErrorMessage` 구현
  - `src/lib/auth-token.ts`, `src/lib/api-client.ts`: 메모리 `accessToken` 관리, `withCredentials: true`, 단일 큐잉 `POST /api/v1/auth/refresh` 재발급 및 재시도 인터셉터, `unwrapResponse` / `apiGet` / `apiPost` / `apiPatch` / `apiDelete` 구현
  - `src/App.tsx`: `/api/health` 호출을 `apiGet`으로 전환
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 24 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run`): 5 test files, 10 tests passed (0 failed, 0 skipped; `api-client.test.ts` 3건, `error-codes.test.ts` 3건 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2278 modules, 타입 검사 및 번들 생성 성공 (202ms)
- **미실행 사항 및 제한**:
  - 실제 백엔드 `401` → `refresh` E2E 검증은 `TASK-P01-DEV-04` 및 `TASK-P04-QA-01`에서 수행 예정

---

## [x] `TASK-P01-DEV-01` [P1] 프로젝트 초기화 및 로컬 Proxy·테스트 환경 구축
- **Phase**: 01
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: 없음
- **목표**: 확정된 버전(`React ^19.3.1`, `Vite ^8.3.8`, `TypeScript ^7.0.2`, `Tailwind CSS ^4.3.5`, `oxlint ^1.93.0`, `Vitest ^5.1.0`)으로 프론트엔드 프로젝트 골격을 생성하고 백엔드(`/api` → `http://localhost:8080`) 연동 기반을 마련한다.
- **완료 기준 (DoD)**:
  - `package.json`에 핵심·보조 스택(`React Router ^8.5.1`, `TanStack Query ^5.107.1`, `Axios`, `React Hook Form`, `Zod`) 및 `oxlint`, `Vitest` 설정 완료.
  - `vite.config.ts`에 `/api` → `http://localhost:8080` Proxy 설정 및 `.env.example`(OAuth2 Client ID, VAPID Public Key 등 플레이스홀더, 실제 비밀값 제외) 작성.
  - `npm run dev`, `npm run lint`, `npm test`, `npm run build` 정상 동작 확인 및 헬스체크(`GET /api/health`) 연결 확인.
- **진행 및 검증 결과**:
  - `npm run lint`, `npm test`, `npm run build` 통과 (구현 시점)
  - 2026-11-13 17:27 백엔드 가동 후 재검증:
    - `GET http://localhost:8080/api/health` → `200 OK` (`{"code":"SUCCESS","data":{"status":"UP","service":"phill-log-back"},"message":"OK","success":true}`)
    - Vite Proxy `GET http://localhost:5173/api/health` → `200 OK` (`{"code":"SUCCESS","data":{"status":"UP","service":"phill-log-back"},"message":"OK","success":true}`)

---

## [x] `TASK-P01-DEV-04` [P1] 인증(이메일·OAuth2) 및 내 정보·전체 알림 설정 화면 구현
- **Phase**: 01
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P01-DEV-02`, `TASK-P01-DEV-03`
- **목표**: 이메일 회원가입/로그인, 카카오·구글 OAuth2 콜백, 로그아웃, 보호 라우트 및 내 정보·전체 알림 설정 기능을 구현한다.
- **완료 기준 (DoD)**:
  - `POST /api/v1/auth/signup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/oauth2/{provider}`, `POST /api/v1/auth/logout` 연동 및 `defaultProfileId` 초기 활성화 처리.
  - `GET / PATCH /api/v1/users/me` 연동(이름, `pushEnabled`, `timezone` 수정).
  - 비인증 사용자 보호 라우트 리다이렉트 및 폼 유효성 검증(`React Hook Form` + `Zod`) 완료.
- **진행 결과 및 주요 구현**:
  - `src/services/auth.service.ts`, `src/services/user.service.ts`: 인증(회원가입/로그인/OAuth2/재발급/로그아웃) 및 내 정보(`GET/PATCH /api/v1/users/me`) API 연동 서비스 구현
  - `src/lib/auth.tsx`: `AuthProvider` 및 `useAuth` 구현 (`HttpOnly` 쿠키 기반 초기 세션 복원, `defaultProfileId` 활성화 및 `localStorage` 동기화, 토큰 만료 자동 로그아웃)
  - `src/components/auth/ProtectedRoute.tsx`: `ProtectedRoute` / `GuestRoute` 구현
  - `src/pages/auth/LoginPage.tsx`, `SignupPage.tsx`, `OAuthCallbackPage.tsx`: `React Hook Form` + `Zod` 유효성 검증, `autocomplete`·비밀번호 표시 토글·카카오/구글 OAuth2 콜백 처리 구현
  - `src/pages/SettingsPage.tsx`: 이름·`pushEnabled`·`timezone` 수정, 테마 설정, 로그아웃 UI 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 36 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run`): 9 test files, 19 tests passed (0 failed, 0 skipped; `ProtectedRoute.test.tsx`, `LoginPage.test.tsx`, `SignupPage.test.tsx`, `SettingsPage.test.tsx`, `App.test.tsx` 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2385 modules, 타입 검사 및 번들 생성 성공 (233ms)
- **미실행 사항 및 제한**:
  - 실제 카카오/구글 OAuth2 외부 인가 서버 왕복 E2E 테스트는 실제 Client ID 설정 후 `TASK-P04-QA-01`에서 점검 예정
