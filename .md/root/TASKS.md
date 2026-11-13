# TASKS.md - Single Source of Tasks

[작성 및 수정 규칙]

- 상태 표기: [ ] 대기 | [-] 진행 중 | [x] 완료 | [!] 블로커/이슈. 상태 변경과 블로커 판단은 AGENTS.md의 공통 기준을 따른다.
- 우선순위: P0 (긴급) > P1 (중요) > P2 (개선/선택). 결함의 영향과 긴급도는 AGENTS.md의 분류 기준으로 판단한다.
- 업무 식별: 작업마다 프로젝트 내 고유 작업 ID·Phase·담당·목표·완료 기준(DoD)을 명시한다. 첫 Phase는 01이며 이후 증가시키고, 작업 ID는 보관 후에도 재사용하지 않는다.
- 검증 및 완료: AGENTS.md의 작업 유형별 검증 기준을 적용하고, DoD·실제 결과·검증 범위·증거·미실행 사항을 확인한 뒤 [x]로 변경한다. 다른 역할의 미완료 작업을 임의로 완료 처리하지 않는다.
- 활성 작업 단일화: 진행·대기·보류 업무는 본 파일에서만 관리한다. 완료 원문 보관과 정정 절차는 AGENTS.md의 작업 라이프사이클을 따른다.
- 최근 완료 요약: 완료 작성자가 원문 보관과 링크 확인을 마친 뒤 요약으로 전환한다. 작업 ID·제목·완료일·핵심 결과·검증 범위·원문 링크를 완료 시각 내림차순으로 최대 5개 유지한다. 초과 요약을 제거해도 보관 원문은 유지한다.
- 보관 위치: 본 파일과 같은 디렉터리의 archive/TASKS_PHASE_01.md 등 해당 Phase 파일에 원문을 보관하고 아래 Phase별 보관 목록에 연결한다. 실제 완료 작업이 없으면 빈 보관 파일이나 링크를 미리 만들지 않는다.
- 문서 구분: FEATURES.md에는 구현·검증된 사용자 기능의 현재 명세를 반영하고, 작업 원문과 상세 이력은 Phase별 보관 파일에 유지한다.

---

## 1. Active Tasks (진행 중인 작업)

#### [!] `TASK-P01-DEV-01` [P1] 프로젝트 초기화 및 로컬 Proxy·테스트 환경 구축
- **Phase**: 01
- **담당**: DEV
- **선행 조건**: 없음
- **목표**: 확정된 버전(`React ^19.3.1`, `Vite ^8.3.8`, `TypeScript ^7.0.2`, `Tailwind CSS ^4.3.5`, `oxlint ^1.93.0`, `Vitest ^5.1.0`)으로 프론트엔드 프로젝트 골격을 생성하고 백엔드(`/api` → `http://localhost:8080`) 연동 기반을 마련한다.
- **완료 기준 (DoD)**:
  - `package.json`에 핵심·보조 스택(`React Router ^8.5.1`, `TanStack Query ^5.107.1`, `Axios`, `React Hook Form`, `Zod`) 및 `oxlint`, `Vitest` 설정 완료.
  - `vite.config.ts`에 `/api` → `http://localhost:8080` Proxy 설정 및 `.env.example`(OAuth2 Client ID, VAPID Public Key 등 플레이스홀더, 실제 비밀값 제외) 작성.
  - `npm run dev`, `npm run lint`, `npm test`, `npm run build` 정상 동작 확인 및 헬스체크(`GET /api/health`) 연결 확인.
- **진행 및 검증 기록 (2026-11-13)**:
  - 구현 완료: [package.json](file:///C:/dev/work/phil-log/front/package.json), [vite.config.ts](file:///C:/dev/work/phil-log/front/vite.config.ts), [tsconfig.json](file:///C:/dev/work/phil-log/front/tsconfig.json), [.oxlintrc.json](file:///C:/dev/work/phil-log/front/.oxlintrc.json), [.env.example](file:///C:/dev/work/phil-log/front/.env.example), [.gitignore](file:///C:/dev/work/phil-log/front/.gitignore), [index.html](file:///C:/dev/work/phil-log/front/index.html), [src/App.tsx](file:///C:/dev/work/phil-log/front/src/App.tsx), [src/App.test.tsx](file:///C:/dev/work/phil-log/front/src/App.test.tsx)
  - 검증 통과: `npm run lint` (0 errors, 0 warnings), `npm test` (1 file, 2 tests passed), `npm run build` (`tsc --noEmit && vite build` 성공), `npm run dev` (`http://localhost:5173/` HTTP 200 및 `/api/health` 프록시 전달 확인)
- **블로커 사유**:
  - 원인: `http://localhost:8080` 포트가 현재 환경에서 리스닝 중이지 않아(`netstat -ano | findstr :8080` 결과 없음, Vite 프록시 `ECONNREFUSED` → 502) 라이브 헬스체크(`GET /api/health`) 연결 확인 불가
  - 다음 담당: 사용자 / 백엔드 실행 환경 확인
  - 해제 조건: `http://localhost:8080/api/health` 정상 응답(`200 OK`) 확인 후 재검증 및 `[x]` 완료 처리

---

## 2. Backlog (대기 중인 작업)

### [PM]

(대기 중인 작업 없음)

### [DEV]

#### [ ] `TASK-P01-DEV-02` [P1] 탈(脫) AI 디자인 시스템·라이트/다크 테마·공통 레이아웃 구축
- **Phase**: 01
- **담당**: DEV
- **선행 조건**: `TASK-P01-DEV-01`
- **목표**: 보라색 계열·촘촘한 UI를 배제한 딥 틸/세이지 그린 기반 라이트·다크 테마 토큰과 `shadcn/ui`(`shadcn ^4.23.0`) 공통 컴포넌트 및 반응형 앱 셸을 구축한다.
- **완료 기준 (DoD)**:
  - 라이트(웜 오프화이트 `#FAF9F6`/`#F8FAFC` + 딥 틸 `#0F766E`) 및 다크(딥 슬레이트 `#0F172A` + 소프트 틸 `#2DD4BF`) CSS 변수 토큰과 테마 전환 토글(시스템/라이트/다크, `localStorage` 영속화) 구현.
  - 상태 색상(`TAKEN`, `PENDING`/`SNOOZED`, `MISSED`/경고, `SKIPPED`) 및 넉넉한 터치 타겟(주요 버튼 48px+, 본문 15~16px) 공통 스타일 정의.
  - 모바일 하단 내비게이션 / 데스크톱 집중형 레이아웃(`max-w-4xl` 내외) 공통 셸 및 `shadcn/ui` 기본 컴포넌트(Button, Card, Dialog, Input, Badge 등) 세팅 완료.

#### [ ] `TASK-P01-DEV-03` [P1] 공통 API 클라이언트·인증 토큰 관리·도메인 타입 정의
- **Phase**: 01
- **담당**: DEV
- **선행 조건**: `TASK-P01-DEV-01`
- **목표**: [API_SPEC.md](file:///C:/dev/work/phil-log/front/.md/docs/API_SPEC.md)와 [FRONTEND_HANDOFF.md](file:///C:/dev/work/phil-log/front/.md/docs/FRONTEND_HANDOFF.md) 규격에 맞춘 공통 API 클라이언트, 토큰 자동 재발급, Enum/에러 코드 타입을 구현한다.
- **완료 기준 (DoD)**:
  - `ApiResponse<T>` / `PageResponse<T>` 언래핑 및 `withCredentials: true` 기본 적용.
  - `accessToken` 메모리 보관 + `401 AUTH_UNAUTHORIZED` 발생 시 `POST /api/v1/auth/refresh` 단일 큐잉 재발급 및 원래 요청 재시도(`AUTH_REFRESH_TOKEN_EXPIRED` 시 로그인 화면 이동) 구현.
  - 11개 필수 Enum(`AuthProvider`, `RelationshipType`, `ShareRole`, `IntakeStatus` 등) 및 23개 표준 `ErrorCode` 사용자 친화 메시지 매핑 완료.
  - 토큰 재발급 큐잉·에러 매핑에 대한 `Vitest` 단위 테스트 작성 및 통과.

#### [ ] `TASK-P01-DEV-04` [P1] 인증(이메일·OAuth2) 및 내 정보·전체 알림 설정 화면 구현
- **Phase**: 01
- **담당**: DEV
- **선행 조건**: `TASK-P01-DEV-02`, `TASK-P01-DEV-03`
- **목표**: 이메일 회원가입/로그인, 카카오·구글 OAuth2 콜백, 로그아웃, 보호 라우트 및 내 정보·전체 알림 설정 기능을 구현한다.
- **완료 기준 (DoD)**:
  - `POST /api/v1/auth/signup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/oauth2/{provider}`, `POST /api/v1/auth/logout` 연동 및 `defaultProfileId` 초기 활성화 처리.
  - `GET / PATCH /api/v1/users/me` 연동(이름, `pushEnabled`, `timezone` 수정).
  - 비인증 사용자 보호 라우트 리다이렉트 및 폼 유효성 검증(`React Hook Form` + `Zod`) 완료.

#### [ ] `TASK-P02-DEV-01` [P1] 다중 프로필 관리 및 상단 프로필 스위처 구현
- **Phase**: 02
- **담당**: DEV
- **선행 조건**: `TASK-P01-DEV-04`
- **목표**: 본인(`SELF`)·부모님·자녀 등 다중 프로필 생성/조회/수정/삭제와 앱 전반에서 복약 대상을 전환하는 프로필 스위처를 구현한다.
- **완료 기준 (DoD)**:
  - `POST/GET/PATCH/DELETE /api/v1/profiles` 및 상세 조회 연동(`SELF` 프로필 삭제 불가 처리 포함).
  - 생활 시간대 슬롯(`morningSlotTime`, `lunchSlotTime`, `dinnerSlotTime`, `bedtimeSlotTime`) 및 `missedThresholdMinutes` 설정 UI 구현.
  - 상단 프로필 스위처 전환 시 현재 선택 프로필 상태와 하위 쿼리 캐시(`TanStack Query`)가 일관되게 동기화됨.

#### [ ] `TASK-P02-DEV-02` [P1] 의약품 검색(e약은요)·수기 등록·맞춤형 주의 배지 UI 구현
- **Phase**: 02
- **담당**: DEV
- **선행 조건**: `TASK-P02-DEV-01`
- **목표**: 식약처 e약은요 의약품 검색, 수기 약물/영양제 등록·수정·비활성화, 연령·알레르기 기반 주의 배지(`warnings`) 및 잔여 수량 부족 경고(`lowStockWarning`)를 구현한다.
- **완료 기준 (DoD)**:
  - `GET /api/v1/drugs/search`, `GET /api/v1/drugs/{itemSeq}?profileId=...` 연동 및 낱알 이미지·효능·용법·주의사항·상호작용 상세 뷰 구현.
  - `POST/GET/PATCH/DELETE /api/v1/profiles/{profileId}/medications` 연동(`itemSeq` 없는 수기 등록 지원).
  - 프로필 맞춤형 `warnings`(소아/고령/알레르기) 상단 강조 배지 및 `lowStockWarning` 경고 표시 구현.

#### [ ] `TASK-P02-DEV-03` [P1] 하이브리드 복약 스케줄 관리 구현
- **Phase**: 02
- **담당**: DEV
- **선행 조건**: `TASK-P02-DEV-02`
- **목표**: `TIME_SLOT`(생활 슬롯 + 식전/식후 오프셋), `EXACT_TIME`(절대 시각), `INTERVAL_HOURS`(시간 간격) 3가지 복약 스케줄 등록·조회·수정·삭제를 구현한다.
- **완료 기준 (DoD)**:
  - `POST/GET/PATCH/DELETE /api/v1/profiles/{profileId}/schedules` 연동.
  - 스케줄 유형별 조건부 입력 폼 및 `SCHEDULE_INVALID_CONFIG` 검증 방어 구현.
  - 스케줄 변경 후 당일 복약 체크리스트(`intake-logs`) 캐시 무효화 및 즉시 갱신 확인.

#### [ ] `TASK-P02-DEV-04` [P1] 오늘의 복약 대시보드·원터치 체크·다시 알림(Snooze) 구현
- **Phase**: 02
- **담당**: DEV
- **선행 조건**: `TASK-P02-DEV-03`
- **목표**: 홈 화면에서 오늘의 복약 카드를 시간순으로 확인하고 원터치 복약 체크(`TAKEN`/`SKIPPED`/`PENDING` 롤백) 및 다시 알림(`SNOOZED`)을 처리한다.
- **완료 기준 (DoD)**:
  - `GET /api/v1/profiles/{profileId}/intake-logs`, `PATCH .../status`, `POST .../snooze` 연동.
  - '한 카드 한 행동' 원칙에 따라 `[먹었어요]` 주 버튼(48px+)과 `[나중에(10분/30분)]`, `[건너뛰기]` 보조 액션을 명확히 구분하고, `snoozeCount >= 3` 제한 및 `PENDING` 롤백(잔여 수량 복원 반영) 지원.
  - `checkedByUserName` 표시로 공동 간병 시 누가 복약 체크했는지 확인 가능.

#### [ ] `TASK-P03-DEV-01` [P1] 보호자 공유(초대 코드) 및 역할 기반(`myRole`) UI 제어 구현
- **Phase**: 03
- **담당**: DEV
- **선행 조건**: `TASK-P02-DEV-04`
- **목표**: `PL-XXXX-XXXX` 초대 코드 발급·수락, 공유 보호자 목록·권한·미복용 알림 수신 설정 관리 및 역할별 UI 버튼 제어를 구현한다.
- **완료 기준 (DoD)**:
  - `POST .../shares/invite`, `POST /api/v1/profiles/shares/accept`, `GET/PATCH/DELETE .../shares` 연동.
  - `myRole`(`OWNER`, `CAREGIVER_EDITOR`, `VIEWER`)에 따라 수정·체크·삭제·공유 관리 버튼을 정확히 숨기거나 비활성화해 `VIEWER` 오조작 방지.

#### [ ] `TASK-P03-DEV-02` [P1] 월간 복약 캘린더 및 순응도 통계 리포트 구현
- **Phase**: 03
- **담당**: DEV
- **선행 조건**: `TASK-P02-DEV-04`
- **목표**: 월간 복약 캘린더 일자별 달성 배지와 기간별·약물별 복약 순응도(%) 통계 화면을 구현한다.
- **완료 기준 (DoD)**:
  - `GET .../intake-logs/calendar`의 `ALL_TAKEN`, `PARTIAL`, `HAS_MISSED`, `NONE` 배지 렌더링 및 날짜 선택 시 해당 일자 복약 내역 조회 연동.
  - `GET .../statistics/adherence` 기반 전체 및 약물별 순응도(`adherenceRate`) 시각화 구현.

#### [ ] `TASK-P03-DEV-03` [P1] PWA Manifest·Service Worker(`sw.js`) Web Push 구독 구현
- **Phase**: 03
- **담당**: DEV
- **선행 조건**: `TASK-P01-DEV-04`, `TASK-P02-DEV-04`
- **목표**: PWA 설치 가능 구성과 `sw.js` 기반 `WebPushPayload` 수신·알림 클릭 라우팅 및 구독 등록/해제를 구현한다.
- **완료 기준 (DoD)**:
  - PWA `manifest.webmanifest` 및 아이콘 구성, `sw.js` 내 `push`·`notificationclick` 핸들러 구현(`INTAKE_REMINDER`, `INTAKE_SNOOZE_REMINDER`, `CAREGIVER_MISSED_ALERT` 별 `url` 이동).
  - `POST /api/v1/notifications/subscriptions`, `DELETE /api/v1/notifications/subscriptions` 연동 및 브라우저 권한 거부/미지원 환경 안내 UI 처리.

### [QA / DevOps]

#### [ ] `TASK-P04-QA-01` [P1] 백엔드 실연동 E2E 시나리오 및 권한·토큰·에러 엣지케이스 검증
- **Phase**: 04
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P03-DEV-01`, `TASK-P03-DEV-02`, `TASK-P03-DEV-03`
- **목표**: 로컬 백엔드(`http://localhost:8080`) 연동 상태에서 인증·프로필·약물·스케줄·복약체크·공유·통계 전체 시나리오와 예외 처리를 검증한다.
- **완료 기준 (DoD)**:
  - `AccessToken` 만료 후 자동 재발급, `VIEWER` 권한 접근 제한, `Snooze` 3회 초과, 초대 코드 만료(`SHARE_INVITE_INVALID`) 등 주요 에러 시나리오 검증 결과 기록.
  - 발견 결함은 우선순위 분류 후 후속 작업으로 등록 또는 수정 재검증 완료.

#### [ ] `TASK-P04-QA-02` [P2] 반응형·테마(라이트/다크)·접근성 및 프로덕션 빌드 최종 점검
- **Phase**: 04
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P04-QA-01`
- **목표**: 모바일/데스크톱 뷰포트, 라이트/다크 테마 전환 시 명도 대비·가독성, 프로덕션 빌드(`npm run build`) 및 PWA 동작을 최종 점검한다.
- **완료 기준 (DoD)**:
  - 모바일(375px) 및 데스크톱(1280px+) 레이아웃 깨짐 없음, 라이트/다크 모드 전환 시 텍스트·상태 배지 가독성 확인.
  - `npm run lint`, `npm test`, `npm run build` 전체 통과 및 검증 리포트 보관 완료.

---

## 3. Recent Completions (최근 완료 요약)

(완료된 작업 없음)

---

## 4. Phase Archives (Phase별 보관 목록)

(보관된 Phase 기록 없음. 완료 원문을 보관한 뒤 해당 파일의 링크를 추가한다.)
