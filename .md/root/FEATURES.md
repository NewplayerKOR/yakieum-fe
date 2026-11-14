# FEATURES.md - Feature Registry & Release Notes

[기록 기준]

- 기록 대상: 사용자 또는 클라이언트 관점에서 실제로 구현 및 검증이 완료된 기능을 기록한다. 예정 기능과 미완료 요구사항은 TASKS.md에서 관리한다.
- 현재 명세 유지: 기존 기능을 변경하면 기능 카탈로그의 동작·API 계약·제약·관련 파일을 최신 상태로 갱신한다. 같은 기능의 옛 설명을 계속 덧붙이지 않는다.
- 버그 수정 반영: 버그 수정이라도 사용자 동작·응답·예외 처리 등 공개 계약이 바뀌면 기존 기능 명세와 필요한 변경 요약을 갱신한다. 사용자 동작이나 계약에 영향이 없는 내부 변경은 작업 기록으로 관리한다.
- 제외 대상: 단순 리팩토링·패키지 설치·내부 구현 변경을 별도 사용자 기능으로 등록하지 않는다. 작업 원문·실패 이력·상세 검증 근거는 TASKS.md의 활성 작업 또는 Phase별 완료 보관 기록에 남긴다.
- 검증 범위: 기록한 검증 범위를 넘어 완료를 주장하지 않는다. 개발 자체 검증·독립 QA·배포/운영 여부는 필요한 경우 관련 완료 기록으로 연결해 구분한다.
- 변경 이력: 사용자에게 의미 있는 변경을 짧게 기록한다. 실제로 정한 버전이나 변경 날짜를 사용하고, 작업마다 임의의 릴리스 버전을 만들지 않는다.

---

## 1. Feature Catalog (기능 카탈로그)

| 도메인 / 분류 | 기능명 | 설명 | 엔드포인트 / 컴포넌트 | 주요 파일 | 상태 |
| --- | --- | --- | --- | --- | --- |
| **디자인/테마** | 라이트·다크 테마, 반응형 앱 셸 및 모바일 타이포그래피 | 시스템/라이트/다크 3상태 테마 전환(`localStorage` 영속화, FOUC 방지), 다크 모드 경계선 토큰(`--border-subtle`, `--border-default`), 3단계 심각도 시맨틱 토큰(`--severity-danger/warning/info-*`), `word-break: keep-all; overflow-wrap: break-word;`·`min-w-0` 모바일 가독성 규격 및 데스크톱 `max-w-4xl` / 모바일 하단 내비게이션 셸 | `ThemeProvider`, `ThemeToggle`, `AppShell`, `ui/*` | `src/lib/theme.tsx`, `src/components/layout/AppShell.tsx`, `src/components/ui/badge.tsx`, `src/index.css` | 개발 자체 검증 완료 |
| **공용 입력 (Date/TimePicker)** | Top-Layer `DatePicker` 및 `TimePicker` | `react-day-picker`(`ko`·`1900~2100` 연도 드롭다운·`maxDate` 제한·프리셋) + Popover API(`popover="auto"`)로 `<dialog showModal()>` 내부에서도 가림 없이 즉시 열리는 날짜 피커 및 `오전/오후+시+분` 시간 피커(전역 14개 입력 적용) | `DatePicker`, `TimePicker`, `Dialog` | `src/components/ui/date-picker.tsx`, `src/components/ui/time-picker.tsx`, `src/components/ui/dialog.tsx`, `src/index.css` | 개발 자체 검증 완료 |
| **인증 (Auth)** | 이메일 회원가입·로그인·OAuth2·로그아웃 | 이메일 가입/로그인, 카카오·구글 OAuth2 인가 코드 콜백, `defaultProfileId` 자동 활성화, 비인증 보호 라우트 리다이렉트, `401` 단일 큐잉 토큰 재발급 및 세션 만료·계정 전환 시 React Query 캐시 초기화 | `POST /api/v1/auth/signup`, `login`, `oauth2/{provider}`, `refresh`, `logout` | `src/lib/auth.tsx`, `src/services/auth.service.ts`, `src/pages/auth/*`, `src/components/auth/ProtectedRoute.tsx` | 개발 자체 검증 완료 |
| **계정/설정 (User)** | 내 정보 및 전체 알림 설정 | 내 계정 정보 조회 및 이름·`pushEnabled`·`timezone` 수정, 로그아웃 | `GET / PATCH /api/v1/users/me` | `src/services/user.service.ts`, `src/pages/SettingsPage.tsx` | 개발 자체 검증 완료 |
| **프로필 (Profile)** | 다중 프로필 관리 및 상단 스위처 | 본인·부모·자녀 프로필 CRUD(수정 시 `allergyMemo` 빈 값 초기화·`pregnantOrNursing` 임신·수유 토글/배지 포함), `DatePicker`/`TimePicker` 기반 생년월일·생활 시간대 슬롯·유예시간 설정, `SELF` 삭제 방지 및 사용자 ID별 프로필 쿼리 분리·스위처 전환 시 캐시 동기화(`medications`·`drugs` 포함) | `POST/GET/PATCH/DELETE /api/v1/profiles`, `ProfileSwitcher` | `src/services/profile.service.ts`, `src/lib/profile.ts`, `src/components/layout/ProfileSwitcher.tsx`, `src/pages/ProfilesPage.tsx` | 개발 자체 검증 완료 |
| **의약품/약물 (Drug/Medication)** | 식약처 통합 검색·DUR 사전 체크·그룹화(`groupName`) | 허가정보+e약은요 통합 검색(`etcOtc`·`includeCanceled`·페이지네이션), 의약품 상세(`durSummary`·`pnDocText`·`consultationNotice`), `groupName`(50자·`GET .../groups` 자동완성·`""` 그룹 해제·`?groupName=` 미분류 포함 필터링) 관리, DUR 8종·3단계(`DANGER`/`WARNING`/`INFO`) 경고·교차 충돌 시각화, 최대 20건 처방전 DUR 일괄 사전 체크 및 그룹 일괄 지정 모달(`VIEWER` 조회 / `EDITOR` 단건·일괄 등록) | `GET /api/v1/drugs/search`, `drugs/{itemSeq}`, `profiles/{profileId}/medications`, `.../medications/groups`, `POST .../medications/dur-check` | `src/services/drug.service.ts`, `src/services/medication.service.ts`, `src/components/medications/*`, `src/pages/MedicationsPage.tsx` | 개발 자체 검증 완료 |
| **복약 스케줄 (Schedule)** | 하이브리드 단건·원자적 다중 일괄 스케줄 관리 | 생활 슬롯(복수 슬롯+슬롯별 선택 시각+식전/식후 오프셋), 절대 시각(복수 시각 추가/삭제), 시간 간격(1~24시간, `mealTiming: ANYTIME` 정규화) 조건부 단건/원자적 일괄 등록(1건 단건 / 2~30건 `batch` `@Transactional` 분기·롤백 안내)·수정·비활성화, 약물 등록 직후 스케줄 바로 등록 CTA, `medicationGroupName` 배지 표시 및 당일 체크리스트 캐시 무효화 | `POST/GET/PATCH/DELETE .../schedules`, `POST .../schedules/batch` | `src/services/schedule.service.ts`, `src/components/schedules/*`, `src/pages/MedicationsPage.tsx` | 개발 자체 검증 완료 |
| **오늘의 복약 (IntakeLog)** | 오늘의 복약 대시보드·맥락 카드·원터치 체크 | 프로덕션 홈(`/`) 생활 슬롯별 섹션(`아침`/`점심`/`저녁`/`취침 전`/`직접 설정 시각`) 체크리스트, `medicationGroupName` 배지·복용 목적(`instructionsMemo`)·품목구분·낱알 이미지 맥락 표시, 묶음 푸시 딥링크 다중 강조(`data-highlighted="true"`) 및 안내 배너, 원터치 `[먹었어요]`/`[건너뛰기]`/`[복용 취소]` 롤백(잔여 수량 차감·복원 반영), 10/30분 다시 알림(최대 3회) 및 `checkedByUserName` 공동 간병 표시 | `GET /api/v1/profiles/{profileId}/intake-logs`, `PATCH .../status`, `POST .../snooze` | `src/services/intake.service.ts`, `src/components/intake/TodayIntakeSection.tsx`, `src/App.tsx` | 개발 자체 검증 완료 |
| **보호자 공유 (ProfileShare)** | 초대 코드 발급·수락 및 역할 기반 UI 제어 | `PL-XXXX-XXXX` 초대 코드 발급·복사·수락, 공유 보호자 목록·권한(`CAREGIVER_EDITOR`/`VIEWER`)·미복용 알림 수신 수정, 권한 회수/공유 나가기 및 `myRole` 읽기 전용 제어 | `POST .../shares/invite`, `POST .../shares/accept`, `GET/PATCH/DELETE .../shares` | `src/services/share.service.ts`, `src/components/shares/*`, `src/pages/ProfilesPage.tsx`, `src/pages/MedicationsPage.tsx` | 개발 자체 검증 완료 |
| **캘린더·통계 (Calendar/Statistics)** | 월간 복약 캘린더 및 순응도 통계 리포트 | 일자별 `ALL_TAKEN`·`PARTIAL`·`HAS_MISSED`·`NONE` 배지 달력, 날짜 선택 일일 복약 내역 조회·체크(`medicationGroupName`·복용 목적·낱알 이미지 표시) 및 기간별·약물별(`byMedication.groupName` 배지 포함) 순응도(%) 리포트 시각화 | `GET .../intake-logs/calendar`, `GET .../statistics/adherence` | `src/services/statistics.service.ts`, `src/components/calendar/*`, `src/pages/CalendarPage.tsx`, `src/App.tsx` | 개발 자체 검증 완료 |
| **PWA · Web Push (Notifications)** | PWA 설치·오프라인 셸 및 Web Push 단건/묶음 알림 라우팅 | `manifest.webmanifest`·`sw.js` 기반 v1.2.0 단건(`intakeLogId`) 및 그룹/동시간대 묶음(`intakeLogIds`·`count`·`groupName`) `WebPushPayload` 파싱·딥링크 라우팅(`/profiles/:profileId/intake-logs`), 기기 Push 구독 등록/해제(권한 거부·미지원 안내, 로그아웃/OFF 자동 해제), `beforeinstallprompt` 기반 조건부 설치 UI | `POST /api/v1/notifications/subscriptions`, `DELETE /api/v1/notifications/subscriptions` | `public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`, `index.html`, `src/services/notification.service.ts`, `src/lib/push-notifications.ts`, `src/lib/pwa.ts`, `src/lib/auth.tsx`, `src/pages/SettingsPage.tsx`, `src/App.tsx` | 개발 자체 검증 완료 |

---

## 2. Changelog (변경 이력)

### 2026-11-14 (Phase 06)
- `TASK-P06-DEV-01`~`05`: 모바일(`375px`) 어절 단위 줄바꿈(`word-break: keep-all`)·Flex `1ch` 세로 깨짐 전수 교정(`DEV-01`), `<dialog>` Top-Layer 호환 `DatePicker`(1900~2100)·`TimePicker` 도입 및 앱 전역 날짜 7곳·시간 7곳 전수 교체(`DEV-02`), `TIME_SLOT` 복수 슬롯/`EXACT_TIME` 복수 시각 `POST .../schedules/batch`(최대 30건 원자적 등록) 및 약물 등록 직후 스케줄 연결 동선 구현(`DEV-03`), `groupName` CRUD·`GET .../medications/groups`·`PATCH ""` 해제·`?groupName=` 필터·처방전 일괄 그룹·순응도 `groupName` 배지 및 5키 캐시 동기화 구현(`DEV-04`), 체크리스트 슬롯별 섹션·`medicationGroupName`/복용 목적/낱알 이미지 맥락 표시 및 `sw.js` v1.2.0 묶음 Web Push 딥링크 다중 강조 연동(`DEV-05`) 완료

### 2026-11-14 (Phase 05)
- `TASK-P05-DEV-01`~`04`: `DrugDataSource`·`DrugClassificationFilter`·`WarningSeverity`·`WarningSource`·`DrugWarningType` 확장 및 `Profile.pregnantOrNursing` 임신·수유 토글/배지 추가, 의약품 통합 검색 `etcOtc`·`includeCanceled` 필터·페이지네이션 및 `durSummary`·`consultationNotice`·`pnDocText` 상세 UI 구현, 3단계 경고 배지(`DANGER`/`WARNING`/`INFO`)·출처·교차 충돌 시각화·WCAG 시맨틱 컬러 토큰 정의, 최대 20건 처방전 DUR 일괄 사전 점검 모달(`PrescriptionDurCheckModal`) 및 단건·일괄 등록 연동 완료

### 2026-11-13 (Phase 04)

- 실백엔드·UI QA(`TASK-P04-QA-01`, `TASK-P04-QA-02`)에서 발견된 5건 결함 수정 완료: 세션 만료/계정 전환 시 캐시 초기화 및 사용자별 프로필 쿼리 분리(`TASK-P04-DEV-01`), 스케줄 로컬 시작일·`INTERVAL_HOURS` `mealTiming` 정규화(`TASK-P04-DEV-02`), 프로필 `allergyMemo` 빈 값 초기화(`TASK-P04-DEV-03`), 다크 모드 `--border-subtle`/`--border-default` 대비 보강(`TASK-P04-DEV-04`), 프로덕션 홈(`/`) Phase 01 스캐폴딩 제거(`TASK-P04-DEV-05`)

### 2026-11-13 (Phase 03)

- PWA Manifest·Service Worker(`sw.js`) Web Push 수신/클릭 라우팅 및 기기 구독 등록·해제·조건부 설치 UI 구현 (`TASK-P03-DEV-03`)
- 월간 복약 캘린더(`ALL_TAKEN`/`PARTIAL`/`HAS_MISSED`/`NONE`), 날짜별 복약 내역 및 기간별·약물별 순응도 통계 리포트 구현 (`TASK-P03-DEV-02`)
- 보호자 초대 코드(`PL-XXXX-XXXX`) 발급·수락·복사, 공유 목록 권한/알림 수정·회수·나가기 및 `myRole` UI 제어 강화 (`TASK-P03-DEV-01`)

### 2026-11-13 (Phase 02)

- 다중 프로필 CRUD, 생활 시간대 슬롯·미복용 기준 설정 및 상단 프로필 스위처 구현 (`TASK-P02-DEV-01`)
- 식약처 e약은요 검색·상세, 수기 약물 등록/수정/비활성화 및 맞춤형 주의 배지(`warnings`)·잔여 수량 부족 경고(`lowStockWarning`) 구현 (`TASK-P02-DEV-02`)
- 하이브리드 복약 스케줄(TIME_SLOT/EXACT_TIME/INTERVAL_HOURS) 등록·수정·비활성화 및 변경 시 `intake-logs` 캐시 무효화 구현 (`TASK-P02-DEV-03`)
- 홈 화면 오늘의 복약 대시보드, 원터치 복약 체크·롤백, 다시 알림(Snooze 3회 제한) 및 공동 간병 체크자 표시 구현 (`TASK-P02-DEV-04`)

### 2026-11-13 (Phase 01)

- 딥 틸/세이지 그린 기반 라이트·다크 테마 시스템 및 반응형 공통 레이아웃 셸 구축 (`TASK-P01-DEV-02`)
- 공통 API 클라이언트(`withCredentials`, 단일 큐잉 토큰 재발급) 및 11개 Enum·23개 표준 에러 코드 매핑 구현 (`TASK-P01-DEV-03`)
- 이메일/OAuth2 인증, 보호 라우트, `defaultProfileId` 초기화 및 내 정보·알림 설정 화면 구현 (`TASK-P01-DEV-04`)
