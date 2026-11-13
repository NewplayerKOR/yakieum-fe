# Phase 04 완료 작업 보관 기록

> 보관 대상: `phil-log-front` Phase 04 DEV · QA · DevOps 작업 완료 항목
> 기준 문서: [`TASKS.md`](../TASKS.md) · [`AGENTS.md`](../AGENTS.md)

---

### [DEV]

#### [x] `TASK-P04-DEV-01` [P1] 인증 만료(`notifyAuthExpired`) 시 React Query 캐시 미초기화로 인한 타 계정 프로필 참조 결함 수정
- **Phase**: 04
- **담당**: DEV
- **선행 조건**: `TASK-P04-QA-01`
- **완료일**: 2026-11-13
- **커밋 리비전**: `40790dd`
- **목표**: 토큰 갱신 실패로 세션이 만료된 뒤 동일 브라우저 탭에서 다른 계정으로 로그인할 때 이전 계정의 프로필 캐시(`['profiles']`)가 남아 403 요청이 발생하는 문제를 해결한다.
- **완료 기준 (DoD)**:
  - 세션 만료(`clearSession`/`onAuthExpired`) 또는 계정 전환 시 React Query 캐시 초기화(`queryClient.clear()`) 또는 사용자별 쿼리 키 분리가 적용됨.
  - 계정 A 만료 후 동일 탭에서 계정 B 로그인 시 403 없이 계정 B 프로필이 선택됨을 단위/통합 테스트로 검증.
- **구현 내용 및 판단 근거**:
  - [`src/lib/auth.tsx`](../../../src/lib/auth.tsx): `QueryClientContext`를 옵셔널하게 구독해 `<QueryClientProvider>` 없이 `<AuthProvider>`만 마운트하는 단위 테스트(`ProtectedRoute.test.tsx`, `LoginPage.test.tsx`, `SignupPage.test.tsx`)와의 호환성을 유지했다. `clearSession` 실행 직후 React 상태 커밋 전에 동기 `queryClient.clear()`를 호출하면 마운트된 `useQuery` 옵저버가 `enabled: false` 반영 전 불필요한 재요청을 일으키는 문제를 방지하기 위해, `useEffect`에서 `userId` 전환을 감지해 로그아웃·만료(`userId === null`) 시 `queryClient.clear()`, 직접 계정 전환 시 이전 사용자 캐시를 제거하도록 구현했다. `bootstrapSession` 실패 시에도 `clearSession()`으로 잔존 `activeProfileId`·캐시를 정리한다.
  - [`src/lib/profile.ts`](../../../src/lib/profile.ts): `profilesQuery` 키를 `['profiles', userId]`, `profileDetailQuery` 키를 `['profile', userId, selectedProfileId]`로 분리하고 `enabled: isAuthenticated && userId !== null` 조건을 부여했다.
- **검증 및 증거**:
  - [`src/lib/auth.test.tsx`](../../../src/lib/auth.test.tsx): 계정 A(`userId: 1`, `profileId: 10`) 상태에서 `notifyAuthExpired()` 호출 시 추가 `getProfiles` 재요청 없이 캐시가 비워지고, 동일 탭에서 계정 B(`userId: 2`, `defaultProfileId: 20`) 로그인 시 이전 프로필(`10`)을 재조회하지 않음을 검증.
  - 정적·테스트·빌드(`f7cc879` 기준 최종 확인 포함): `npm run lint` (0w/0e), `npm test -- --run` (19 files, 52 tests passed), `npm run build` 통과.
- **미실행 및 제한 사항**: 없음 (실백엔드 API E2E `npm run qa:live` 14/14 통과 포함).

#### [x] `TASK-P04-DEV-02` [P2] 스케줄 폼(`ScheduleFormModal`) UTC 날짜 기본값 및 `INTERVAL_HOURS` 숨김 `mealTiming` 전송 결함 수정
- **Phase**: 04
- **담당**: DEV
- **선행 조건**: `TASK-P04-QA-01`
- **완료일**: 2026-11-13
- **커밋 리비전**: `d6a583c`
- **목표**: 스케줄 생성 모달의 시작일 기본값을 로컬(KST) 날짜 기준으로 맞추고, `INTERVAL_HOURS` 유형 저장 시 화면에 숨겨진 `mealTiming` 기본값이 전송·표시되지 않도록 수정한다.
- **완료 기준 (DoD)**:
  - `getTodayDateString()`이 로컬 날짜 헬퍼(`getLocalDateString`)를 사용하도록 통일됨.
  - `INTERVAL_HOURS` 제출 시 `mealTiming`을 `ANYTIME` 또는 미전송(백엔드 스펙 확인)으로 처리해 `"식후 (+30분)"` 등 불일치 라벨이 노출되지 않음을 테스트로 검증.
- **구현 내용 및 판단 근거**:
  - 실백엔드(`http://localhost:8080`) 프로브 결과 `POST` 시 `mealTiming: null`과 `'ANYTIME'` 모두 백엔드에서 `"ANYTIME"`으로 저장되나, `TIME_SLOT`(`AFTER_MEAL`) -> `INTERVAL_HOURS` `PATCH` 전환 시 `mealTiming: null`은 기존 `'AFTER_MEAL'`을 덮어쓰지 못하고 `'ANYTIME'` 전송 시에만 정상 갱신됨을 확인했다. 이에 따라 `ScheduleFormModal` 제출 페이로드에서 `INTERVAL_HOURS`는 `MealTiming.ANYTIME`을 일관 전송하도록 결정했다.
  - [`src/components/schedules/ScheduleFormModal.tsx`](../../../src/components/schedules/ScheduleFormModal.tsx): UTC `toISOString().slice(0, 10)` 헬퍼를 제거하고 `@/services/intake.service`의 `getLocalDateString()`으로 대체했다.
  - [`src/components/schedules/ScheduleSection.tsx`](../../../src/components/schedules/ScheduleSection.tsx): `scheduleType !== ScheduleType.INTERVAL_HOURS`일 때만 `MEAL_TIMING_LABELS[schedule.mealTiming]`을 렌더링해 간격 스케줄에 `"식후 (+30분)"` / `"식사 무관"` 문구가 표시되지 않도록 수정했다.
- **검증 및 증거**:
  - [`src/components/schedules/ScheduleFormModal.test.tsx`](../../../src/components/schedules/ScheduleFormModal.test.tsx): `00:30` 로컬 날짜 기준(`2026-11-13`) `startDate` 기본값, `INTERVAL_HOURS` 생성·수정(`TIME_SLOT -> INTERVAL_HOURS`) 시 `mealTiming: 'ANYTIME'` 전송 및 `ScheduleSection` 라벨 미노출 검증.
  - 실백엔드+Chromium 검증(`http://localhost:5173`): `/medications`에서 `'비타민C'` `시간 간격`(`09:00`, `8`시간) 등록 후 시작일 `2026-11-13` 기본값 및 카드 내 `'8시간 간격'` 표시(식후/식사 무관 미노출) 확인.
  - 정적·테스트·빌드: `npm run lint` (0w/0e), `npm test -- --run` (19 files, 52 tests passed), `npm run build` 통과.

#### [x] `TASK-P04-DEV-03` [P2] 프로필 수정 모달(`ProfileFormModal`) 선택 필드(`allergyMemo` 등) 빈 값 초기화 불가 결함 수정
- **Phase**: 04
- **담당**: DEV
- **선행 조건**: `TASK-P04-QA-01`
- **완료일**: 2026-11-13
- **커밋 리비전**: `983b44b`
- **목표**: 프로필 수정 모달에서 이미 저장된 알레르기/기저질환 메모(`allergyMemo`) 등 선택 입력란을 비워 저장할 때 기존 값이 정상적으로 삭제되도록 수정한다.
- **완료 기준 (DoD)**:
  - 수정 모드에서 사용자가 비운 `allergyMemo`(필요 시 `birthDate`·`gender` 포함 백엔드 허용 스펙 확인)가 기존 값을 정상 초기화하도록 수정되고 테스트로 검증.
- **구현 내용 및 판단 근거**:
  - 실백엔드(`PATCH /api/v1/profiles/{id}`) 프로브 결과 `allergyMemo: ""`는 `200 OK`로 빈 문자열 초기화가 가능하나, `birthDate: ""`는 `null`로 역직렬화되어 기존 값을 유지하고 `gender: ""`는 Enum 역직렬화 실패(`400 COMMON_INVALID_INPUT`)를 반환함을 확인했다.
  - [`src/pages/ProfilesPage.tsx`](../../../src/pages/ProfilesPage.tsx): 수정 모드(`editingDetail`)에서 `allergyMemo`만 trimmed 문자열(`""` 포함)을 전송해 기존 메모를 초기화하고, `birthDate`·`gender`는 미입력 시 `undefined`로 생략해 `400` 오류를 방지했다.
- **검증 및 증거**:
  - [`src/pages/ProfilesPage.test.tsx`](../../../src/pages/ProfilesPage.test.tsx): `allergyMemo` 공백 초기화 저장 시 `allergyMemo: ""`, `birthDate: undefined`, `gender: undefined` 전송 검증.
  - 실백엔드+Chromium 검증(`http://localhost:5173`): `/profiles`에서 `SELF` 프로필에 `'페니실린'` 저장 -> 수정 모달을 열어 빈 값으로 저장 -> 재오픈 시 `''` 유지 확인.
  - 정적·테스트·빌드: `npm run lint` (0w/0e), `npm test -- --run` (19 files, 52 tests passed), `npm run build` 통과.

#### [x] `TASK-P04-DEV-04` [P2] 다크 모드 `--border-subtle` 경계선 색상 충돌 수정
- **Phase**: 04
- **담당**: DEV
- **선행 조건**: `TASK-P04-QA-02`
- **완료일**: 2026-11-13
- **커밋 리비전**: `13325cc`
- **목표**: 다크 모드에서 `--bg-surface`와 `--border-subtle` 토큰이 동일 색상(`#1e293b`, 대비 `1.00:1`)으로 수렴해 카드 내부 구분선과 캘린더 `NONE` 셀 경계선이 사라지는 결함을 수정한다.
- **완료 기준 (DoD)**:
  - 다크 모드 `--border-subtle` 색상을 `--bg-surface`(`#1e293b`)와 시각적으로 구분되도록 조정.
  - 다크 모드에서 캘린더 `NONE` 셀·순응도 통계 행·헤더/하단 네비게이션 경계선 가시성 확인 및 `npm run lint`, `npm test`, `npm run build` 통과.
- **구현 내용 및 판단 근거**:
  - [`src/index.css`](../../../src/index.css): 다크 모드 경계선 2단계 계층을 유지하기 위해 `--border-subtle`을 `light-dark(#e2e8f0, #334155)`(표면 `#1e293b` 대비 `1.41:1`, 캔버스 `#0f172a` 대비 `1.72:1`, 미묘 배경 `#273549` 대비 `1.20:1`)로, `--border-default`를 `light-dark(#cbd5e1, #475569)`(`--status-skipped-border`와 일치, 표면 대비 `1.93:1`)로 조정했다.
- **검증 및 증거**:
  - [`src/lib/theme.test.tsx`](../../../src/lib/theme.test.tsx): `--border-subtle`·`--border-default` 다크 토큰이 `--bg-surface`·`--bg-subtle`과 서로 다른 색상임을 검증하는 회귀 테스트 추가.
  - 실브라우저(`1280x900` 데스크톱, `375x812` 모바일) 다크 테마 `/calendar` 검증 및 스크린샷 확인: 헤더 하단, 캘린더 `NONE` 셀 버튼, `@container` 모바일 `.responsive-adherence-table tbody tr` 카드 경계선이 `#1e293b` 표면 위에서 선명하게 구분됨.
  - 정적·테스트·빌드: `npm run lint` (0w/0e), `npm test -- --run` (19 files, 52 tests passed), `npm run build` 통과.

#### [x] `TASK-P04-DEV-05` [P2] 프로덕션 홈(`/`) Phase 01 개발용 스캐폴딩 카드 제거
- **Phase**: 04
- **담당**: DEV
- **선행 조건**: `TASK-P04-QA-02`
- **완료일**: 2026-11-13
- **커밋 리비전**: `f7cc879`
- **목표**: 프로덕션 `/` (`HomePage`)에 잔존한 Phase 01 개발용 연결 상태 카드와 디자인 시스템 프리뷰(더미 버튼/확인 모달)를 제거한다.
- **완료 기준 (DoD)**:
  - 프로덕션 `/` 화면에서 Phase 01 스캐폴딩 카드 2종 및 더미 모달 제거(관련 테스트 포함).
  - `npm run lint`, `npm test`, `npm run build` 통과 및 홈 UI 정상 렌더링 확인.
- **구현 내용 및 판단 근거**:
  - [`src/App.tsx`](../../../src/App.tsx): `HomePage`에서 `/api/health` 조회(`fetchHealth`, `useQuery`)와 `백엔드 연결 상태 (/api/health)`, `디자인 시스템 프리뷰`, 더미 `복약 완료 확인` `<Dialog>` 및 미사용 UI·아이콘 import를 제거하고, 오늘의 복약 체크리스트(`TodayIntakeSection`)와 생활 시간대 슬롯 요약 카드만 남겼다.
- **검증 및 증거**:
  - [`src/App.test.tsx`](../../../src/App.test.tsx): 홈(`/`) 렌더링 시 오늘의 복약 체크리스트·생활 시간대 슬롯 요약 표시와 스캐폴딩 카드·더미 버튼 미노출 검증.
  - 실브라우저 검증(`http://localhost:5173/`): 스캐폴딩 카드/모달 미노출 및 모바일(`375x812`) 문서 높이 `2831px -> 1223px` 단축 확인.
  - 최종 통합 검증(`f7cc879`): `npm run lint` (75 files, 0 warnings, 0 errors), `npm test -- --run` (19 files, 52 tests passed), `npm run build` 통과, `npm run qa:live` (14 passed, 0 failed).

---

### [QA / DevOps]

#### [x] `TASK-P04-QA-01` [P1] 백엔드 실연동 E2E 시나리오 및 권한·토큰·에러 엣지케이스 검증
- **Phase**: 04
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P03-DEV-01`, `TASK-P03-DEV-02`, `TASK-P03-DEV-03`
- **완료일**: 2026-11-13
- **검증 대상 리비전**: `b81b628` (프론트엔드 작업 브랜치, 추가 QA 스크립트 `scripts/qa-live-e2e.mjs` · `package.json` `"qa:live"` 포함)
- **연동 환경**: Vite dev 서버(`http://localhost:5173`, `/api` 프록시) ↔ 로컬 백엔드(`http://localhost:8080`, `GET /api/health` -> `200`, `status: "UP"`, `service: "phill-log-back"`)
- **목표**: 로컬 백엔드(`http://localhost:8080`) 연동 상태에서 인증·프로필·약물·스케줄·복약체크·공유·통계 전체 시나리오와 예외 처리를 검증한다.
- **완료 요약**:
  - 재현 가능한 실백엔드 E2E API 검증 스크립트(`scripts/qa-live-e2e.mjs`, `npm run qa:live`)를 구축하고 프록시 경유 14개 핵심 시나리오 전체 통과(`14 passed, 0 failed`)를 확인했다.
  - Chromium 실브라우저 E2E(1차 전체 플로우 및 2차 보완 점검)를 통해 UI 렌더링, 라우트 보호, 새로고침 후 Refresh 쿠키 세션 복구, 약물·스케줄·복약 체크·다시 알림·캘린더·통계·공유(`OWNER`/`CAREGIVER_EDITOR`/`VIEWER`)·설정·딥링크 하이라이트 동작을 확인했다.
  - 발견 결함 3건(`P1` 1건, `P2` 2건)을 재현 절차·기대/실제 결과·관련 코드 위치와 함께 [`TASKS.md`](../TASKS.md) `### [DEV]` 백로그(`TASK-P04-DEV-01`, `TASK-P04-DEV-02`, `TASK-P04-DEV-03`)에 등록했다.
- **검증 상세 결과**:
  1. **실백엔드 API E2E 스크립트 (`npm run qa:live` / `scripts/qa-live-e2e.mjs`, `2026-11-13T18:52:49+09:00` 실행)**: `14 passed, 0 failed (total 14)`
     - `01` 프록시 경유 헬스체크(`GET /api/health` -> `200`, `UP` / `phill-log-back`)
     - `02` 회원가입 + 기본 `SELF` 프로필 생성 + `HttpOnly` Refresh 쿠키 발급(`201`)
     - `03` 중복 이메일 회원가입 차단(`409 USER_EMAIL_DUPLICATED`)
     - `04` 비밀번호 오류 로그인 차단(`401 AUTH_INVALID_CREDENTIALS`)
     - `05` `AccessToken` 만료(`401 AUTH_UNAUTHORIZED`) -> `POST /api/v1/auth/refresh` 쿠키 재발급(`200`) -> 원 요청 재시도(`200`)
     - `06` 회전 완료된 이전 Refresh 쿠키 재사용 차단(`401 AUTH_REFRESH_TOKEN_EXPIRED`)
     - `07` 내 정보 수정(`200`) 및 기본 `SELF` 프로필 삭제 차단(`400 PROFILE_SELF_DELETE_FORBIDDEN`)
     - `08` 고령자(`SENIOR`) 프로필·e약은요 검색(`타이레놀`, 5건)·맞춤 주의 배지(2건)·약물 등록(`201`)
     - `09` 하이브리드 스케줄 생성(`TIME_SLOT` `08:30:00`, `EXACT_TIME` `23:50:00`) 및 `SCHEDULE_INVALID_CONFIG` 차단(`400`)
     - `10` `TAKEN` 복약 체크(잔여 수량 `4 -> 3`, `lowStockWarning: true`), `TAKEN` 상태 Snooze 차단(`400 INTAKE_INVALID_STATUS_TRANSITION`), `PENDING` 롤백 복원(잔여 수량 `3 -> 4`, `lowStockWarning: false`)
     - `11` 다시 알림(Snooze) 1~3회 성공(`snoozeCount: 1 -> 2 -> 3`) 및 4회째 차단(`400 INTAKE_SNOOZE_LIMIT_EXCEEDED`)
     - `12` 취소/미존재 초대 코드 차단(`400 SHARE_INVITE_INVALID`) 및 소유자 중복 수락 차단(`409 SHARE_ALREADY_MEMBER`)
     - `13` `CAREGIVER_EDITOR` 공동 체크(`checkedByUserName: "QA공동관리자"`)·`OWNER` 전용 초대 발급 차단(`403 PROFILE_OWNER_ONLY`) 및 `VIEWER` 쓰기 4종(복약 체크·Snooze·약물 등록·프로필 수정) 차단(`403 PROFILE_ACCESS_DENIED`)
     - `14` 캘린더(`dailyBadge: "PARTIAL"`, `adherenceRate: 50`)·순응도 통계(`adherenceRate: 50`)·Web Push 구독 등록(`201`)/해제(`200`) 및 로그아웃(`200`) 후 Refresh 차단(`401 AUTH_REFRESH_TOKEN_EXPIRED`)
  2. **추가 API 엣지케이스 점검**:
     - `타이레놀` 검색 7건, 1글자 검색 차단(`400 COMMON_INVALID_INPUT`), 미존재 약물 상세 조회(`404 DRUG_NOT_FOUND`), `CHILD`/`SENIOR` `AGE_CAUTION` 및 키워드 기반 `ALLERGY_CONTRAINDICATION`, `INTERVAL_HOURS` 생성 및 `TIME_SLOT` -> `EXACT_TIME` `PATCH` 전환, `VIEWER` 본인 `receiveMissedAlert` 토글(`200`) 및 공유 나가기 후 재조회 차단(`403`), 미인증 요청(`401 AUTH_UNAUTHORIZED`), 무효 OAuth2 코드 교환 차단(`400 AUTH_OAUTH2_EXCHANGE_FAILED`) 확인.
  3. **Chromium 실브라우저 UI E2E**:
     - **1차 전체 시나리오**: 비로그인 `/medications` -> `/login` 리다이렉트, 회원가입 Zod 검증, 소유자 가입 및 `UP (phill-log-back)` 확인, 새로고침 시 `POST /api/v1/auth/refresh`(`200`) 세션 복구, `SELF` 프로필 삭제 제한, `어머니`(`고령자(만 65세 이상)`) 프로필 생성 및 `missedThresholdMinutes` 수정, `타이레놀` 검색·알레르기/연령 주의 배지·`잔여 수량 부족` 경고·`PENDING` 롤백(`복용 대기 상태로 되돌렸습니다. (잔여 수량: 4)`), 수기 약물(`비타민D`) 등록, `EXACT_TIME` 빈 시간 검증 오류 및 `23:50` 생성, `Snooze` `1/3 -> 2/3 -> 3/3` 버튼 비활성화 및 `"다시 알림 3회 한도에 도달했습니다."` 확인(경과 시각 항목의 백엔드 `MISSED` 자동 전이 후 클릭 시 `"현재 복약 상태에서는 해당 동작을 수행할 수 없습니다."` 노출), 캘린더·순응도 통계·잘못된 날짜 범위 검증, 공유 초대 발급/취소·`SHARE_INVITE_INVALID`·`SHARE_ALREADY_MEMBER`, 로그아웃·오류 로그인·중복 회원가입, `VIEWER`의 `/`, `/medications`, `/calendar`, `/profiles` 쓰기 제한 UI 확인.
     - **2차 보완 점검**: `/settings` Web Push 상태(`미지원 환경`, `Web Push 공개 키(VITE_VAPID_PUBLIC_KEY)가 설정되지 않아 구독을 시작할 수 없습니다.`) 및 이름 변경(`초기이름` -> `변경이름`) 후 새로고침 영속화 확인, 딥링크 `/profiles/20/intake-logs?intakeLogId=12` 진입 시 대상 프로필 선택·`data-highlighted="true"` 및 에메랄드 강조 스타일 적용 확인, `CAREGIVER_EDITOR`(`공동관리자홍`) 초대 수락(`PL-V6A8-D6M7`) 후 `/` 복약 체크(`체크: 공동관리자홍 (18:58)`)·`/medications` 편집 버튼 노출·`/profiles` `공유 현황` 모달(`공유 나가기`, `미복용 케어 알림 수신`, 초대 발급 폼 숨김) 확인.
  4. **정적 검사 · 단위 테스트 · 프로덕션 빌드 (`2026-11-13T18:52:49+09:00` 재실행)**:
     - `npm run lint` (`oxlint .`): 0 warnings, 0 errors (74 files)
     - `npm test` (`vitest run`): 18 test files passed, 47 tests passed (0 failed, 0 skipped; API 모킹 기반 단위/컴포넌트 테스트)
     - `npm run build` (`tsc --noEmit && vite build`): 성공 (`2412 modules transformed`, `dist/assets/index-2mNDTcdT.js` 663.30 kB, `dist/assets/index-BvcBf7NN.css` 31.14 kB)
- **등록된 후속 결함 작업**:
  - [`TASK-P04-DEV-01`](../TASKS.md#2-backlog-대기-중인-작업) [P1]: `notifyAuthExpired` 세션 종료 시 React Query 캐시 미초기화로 인한 계정 전환 시 이전 프로필 참조 위험 (`src/lib/auth.tsx`, `src/lib/profile.ts`)
  - [`TASK-P04-DEV-02`](../TASKS.md#2-backlog-대기-중인-작업) [P2]: 스케줄 폼 UTC 기준 `startDate` 기본값(00:00~08:59 KST 하루 오차) 및 `INTERVAL_HOURS` 저장 시 숨겨진 `mealTiming` 기본값(`AFTER_MEAL`) 전송 오류 (`src/components/schedules/ScheduleFormModal.tsx`, `src/components/schedules/ScheduleSection.tsx`)
  - [`TASK-P04-DEV-03`](../TASKS.md#2-backlog-대기-중인-작업) [P2]: 프로필 수정 폼에서 `allergyMemo` 등 선택 입력란을 비워 저장 시 `undefined` 전송으로 기존 저장값이 삭제되지 않는 문제 (`src/pages/ProfilesPage.tsx`)
- **미실행 사항 및 환경 제한**:
  - `.env` / `.env.local` 미설정으로 실제 OAuth2 공급자(카카오·구글) 로그인 왕복 플로우(외부 인증 페이지 이동 및 실 인가 코드 교환)는 미실행(`AUTH_OAUTH2_EXCHANGE_FAILED` API 예외만 검증).
  - `VITE_VAPID_PUBLIC_KEY` 실 키페어 및 푸시 서버 키 미설정으로 실제 브라우저 `PushSubscription` 생성 및 백그라운드 Web Push 수신(`sw.js` `push`/`notificationclick` 실디바이스 수신)은 미실행(`POST`/`DELETE /api/v1/notifications/subscriptions` API 연동 및 미설정 UI 분기만 검증; `sw.js` 단위 테스트는 Vitest 통과).
  - 브라우저 샌드박스 제약으로 브라우저 DOM 내 런타임 토큰 변조 401 모의는 제외하고, 프록시 실연동 스크립트(`qa-live-e2e.mjs` 05번)와 Vitest `src/lib/api-client.test.ts`로 만료 토큰 자동 재발급·재시도 동작을 검증함.

#### [x] `TASK-P04-QA-02` [P2] 반응형·테마(라이트/다크)·접근성 및 프로덕션 빌드 최종 점검
- **Phase**: 04
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P04-QA-01`
- **완료일**: 2026-11-13
- **검증 대상 리비전**: `b81b628` (QA 문서 갱신 작업 트리 기준)
- **목표**: 모바일(`375px`)·데스크톱(`1280px+`) 뷰포트 반응형, 라이트/다크 테마 전환 시 명도 대비·가독성, 접근성 및 프로덕션 빌드(`npm run build`)·프리뷰 PWA 서빙을 최종 점검한다.
- **검증 환경**:
  - 실백엔드(`http://localhost:8080/api/health` -> `200 OK`, `UP`, `phill-log-back`) + Vite 개발 서버(`http://localhost:5173`) + Vite 프리뷰 서버(`npm run preview -- --port 4173 --strictPort`, `http://localhost:4173`)
  - UI 검증용 시드 계정 `qa-ui-1794564278354@example.com` (`seniorProfileId: 33`, `어머니` 프로필/`고령자 주의`·`알레르기 주의`·`INTERVAL_HOURS`·약물 3종, 복약 로그 4건 `TAKEN`/`SNOOZED`/`SKIPPED`/`PENDING`)
- **검증 내역 및 결과**:
  1. **데스크톱(`1280x900`, `http://localhost:5173`) 반응형 및 테마 전환**:
     - 인증 후 5개 주요 라우트(`/`, `/medications`, `/calendar`, `/profiles`, `/settings`) 모두 가로 오버플로 `0px`(컨텐츠 폭 `1129px`~`1144px` `<= 1280px`), 데스크톱 상단 네비게이션 표시 및 모바일 하단 네비게이션 숨김 확인.
     - `/calendar` 데스크톱 테이블 `theadVisible: true`, `progressbarValue: "25"`, `rowCount: 3` 확인.
     - `ThemeToggle` 조작 시 `<meta name="color-scheme">` 값이 `light dark` -> `dark`로 전환되어 새로고침 후 유지되며 `light` -> `dark` 재전환 정상 동작.
  2. **모바일(`375x812`, `http://localhost:5173`) 반응형 및 다크 모드 UI**:
     - 비인증 `/login`(폭 `375px`, 입력창/버튼 높이 `48~50px`), `/signup`(폭 `360px`, 입력창/버튼 높이 `48px`) 가로 넘침 없음.
     - 상단 헤더 요소(`<= 375px`) 간 겹침 없음(`overlaps: false` — 로고 `x:16 w:24 h:44`, `<select>` `x:89.22 w:97.78 h:36`, `ThemeToggle` `x:206 w:138 h:50`).
     - 인증 후 5개 주요 라우트 가로 오버플로 `0px`(폭 `360~375px`), 데스크톱 네비게이션 숨김 및 하단 고정 네비게이션(`y:745 h:67`, 링크 높이 `52px`) 표시; `/medications`(`659`), `/calendar`(`677.69`), `/profiles`(`570`), `/settings`(`679`) 최하단 요소 모두 `y:745` 하단바에 가리지 않음.
     - `/calendar` 7열 그리드(`group w:286`, `day1 w:35.70`, `day7 x:287.28 w:35.72`) 정상 정렬 및 `AdherenceStatsSection` `@container (width < 540px)`로 `thead` 숨김(`adherenceTheadVis: false`)과 카드형 행 전환 확인.
     - `/medications` `의약품 검색 등록` `<dialog>`(`x:16 y:129 w:328 h:554`) 뷰포트 내 정상 배치, `'타이레놀'` 검색 결과 MFDS 이미지 3건(`64x48`, `alt` 포함) 표시 및 `Escape` 키 닫힘(`isDialogStillOpen: false`) 확인.
  3. **시맨틱 토큰·명도 대비·접근성 정적 점검**:
     - 비테스트 소스 `src/` 54개 파일 기준 하드코딩 Tailwind 색상 클래스(`bg-white`, `bg-slate-*`, `text-emerald-*`, `dark:` 등) `0`건, `<div/span onClick>` `0`건 확인.
     - 터치 타겟 클래스 점검: `ProfileSwitcher` `<select>` `min-h-9`(`36px`), `Button size="sm"`·`ThemeToggle` `min-h-10`, 기본 `Button`·모바일 하단 네비게이션 링크 `min-h-12`(`52px`), `MonthlyCalendarCard` 내 `h-6 w-6` `<span>`은 `min-h-14` `<button>` 내부 비대화형 요소임.
     - WCAG 2.1 명도 대비 계산 결과 라이트(`4.52:1`~`17.85:1`), 다크(`4.84:1`~`17.06:1`), 알파 블렌딩 `MonthlyCalendarCard` 날짜 셀(`6.38:1`~`10.61:1`) 및 5종 상태 배지 모두 `>= 4.5:1` 충족.
  4. **프로덕션 빌드·정적 점검·프리뷰 PWA 서빙**:
     - `npm run lint` (`oxlint .`): 74 files, 0 warnings, 0 errors.
     - `npm test` (`vitest run`): 18 test files passed, 47 tests passed.
     - `npm run build` (`tsc --noEmit && vite build`): 종료 코드 `0`, 2412 modules transformed, `dist/index.html`(`1.01 kB`), `dist/assets/index-CEGXpQZt.css`(`31.21 kB`), `dist/assets/index-D41DpjEy.js`(`663.30 kB`, Vite 500 kB 초과 청크 경고), `dist/manifest.webmanifest`, `dist/sw.js`, `dist/icons/*` 출력 확인.
     - `http://localhost:4173`(`vite preview`)에서 콘솔/페이지 에러 `0`건, `/api/health` 프록시 `200 OK` (`UP`, `phill-log-back`), `/manifest.webmanifest` `200 OK`(`name: "필로그 (phill-log) - 복약 알림 및 체크"`, `theme_color: "#0f766e"`, `background_color: "#faf9f6"`, `display: "standalone"`, `start_url: "/"`), 아이콘 4종 `200 OK`, `/sw.js` `200 OK`(`text/javascript`, `4324` bytes), `<head>` 메타 태그 존재 확인.
- **발견 결함 (후속 `[DEV]` 태스크로 등록)**:
  - `TASK-P04-DEV-04` [P2]: 다크 모드에서 `src/index.css`(16, 24행) `--bg-surface`(`#1e293b`)와 `--border-subtle`(`#1e293b`) 색상 충돌(`1.00:1`)로 `.responsive-adherence-table tbody tr`(185, 188행), `MonthlyCalendarCard.tsx`(83행 `NONE` 셀), `AppShell.tsx`(21, 67행) 경계선이 소실됨(모바일·데스크톱 다크 스크린샷으로 확인).
  - `TASK-P04-DEV-05` [P2]: `src/App.tsx`(124~200행) `HomePage`에 Phase 01 개발용 스캐폴딩 카드(`백엔드 연결 상태 (/api/health)`, `디자인 시스템 프리뷰` 및 더미 버튼/확인 모달)가 프로덕션 `/`에 잔존해 모바일 `/` 높이가 `2831px`까지 신장됨.
- **미실행 및 예외 사항**:
  - 브라우저 자동화에서 `navigator.serviceWorker.getRegistrations()` 런타임 활성 등록 조회와 실 PWA 설치 배너(`beforeinstallprompt`) 트리거는 미실행(`/sw.js`·`manifest.webmanifest` HTTP `200` 서빙, `<link rel="manifest">`, `src/main.tsx` `registerServiceWorker()`, Vitest `src/lib/sw.test.ts`로 대체 검증).
  - 실 스크린리더 음성 출력 점검 및 `axe-core` 자동 접근성 감사는 미설치·미실행(시맨틱 마크업·ARIA 속성·`<dialog>` `Escape` 닫힘·터치 타겟 실측·WCAG 대비 계산으로 검증).
