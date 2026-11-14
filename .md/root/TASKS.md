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

(현재 진행 중인 작업 없음)

---

## 2. Backlog (대기 중인 작업)

### [PM]

(대기 중인 작업 없음)

### [DEV]

#### [ ] `TASK-P06-DEV-01` [P1] 모바일 가독성·한국어 어절 줄바꿈 및 Flex 세로 깨짐 전수 수정
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: 없음 (Phase 05 완료 및 `.md/docs` v1.2.0 현행화 기반)
- **목표**: 모바일(`375px`) 환경에서 글씨가 세로 한 글자씩 쪼개져 출력되는 현상과 한국어 어절 중간 줄바꿈 문제를 근본적으로 해결한다.
- **완료 기준 (DoD)**:
  - `src/index.css`의 `body` 전역 `overflow-wrap: anywhere`를 제거하고 `word-break: keep-all; overflow-wrap: break-word;`로 교정해 Flex 자식이 `1ch` 폭으로 축소되는 원인 제거 및 어절 단위 줄바꿈 확보.
  - 모바일(`375px`) 기준으로 `TodayIntakeSection.tsx`, `SelectedDateLogsCard.tsx`, `MedicationsPage.tsx`, `ScheduleSection.tsx`, `ProfilesPage.tsx`, `DrugSearchPanel.tsx`, `PrescriptionDurCheckModal.tsx`, `WarningBadges.tsx`, `AdherenceStatsSection.tsx`의 Flex/Grid 행 전수 점검(텍스트 컨테이너 `min-w-0 flex-1`, 좁은 화면 `flex-col sm:flex-row`, 버튼·배지 `flex-wrap` 적용).
  - 데스크톱(`1280px+`) 및 모바일(`375px`) 실브라우저 렌더링에서 세로 글씨 출력 0건 확인, `npm run lint`, `npm test`, `npm run build` 통과.

#### [ ] `TASK-P06-DEV-02` [P1] `react-day-picker` 기반 `DatePicker`·`TimePicker` 도입 및 전역 14개 입력 교체
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-01`
- **목표**: 클릭만으로 즉시 열리고 연도(`1900`~`2100`) 범위가 제한된 `DatePicker`(`react-day-picker@^10.0.2` + `date-fns@^4.4.0`)와 직관적인 `TimePicker`를 구축해 앱 전역 네이티브 `type="date"`/`type="time"` 입력 14곳을 전수 교체한다.
- **완료 기준 (DoD)**:
  - `package.json`에 `react-day-picker@^10.0.2`, `date-fns@^4.4.0` 설치 및 `AGENTS.md` 라이브러리 목록 현행화(또는 완료 기록 명시).
  - `src/components/ui/date-picker.tsx` 구현:
    - `DayPicker`(`ko` 로케일, `captionLayout="dropdown"`, `1900`~`2100` 연도 범위, 생년월일용 `maxDate` 지원) 적용 및 트리거 클릭 시 즉시 달력 팝오버 오픈, 키보드 5자리(`10000`+) 연도 입력 원천 차단.
    - `Dialog`(`<dialog showModal()>` Top-Layer) 내부에서도 팝오버가 모달 뒤로 가려지지 않도록 Top-Layer 호환 렌더링 적용.
    - 용도별 빠른 프리셋(`오늘`, `+1주`, `+2주`, `+1개월`, `종료일 없음` 등) 지원.
  - `src/components/ui/time-picker.tsx` 구현: `오전/오후` + `시` + `분` 직관적 선택 UI 및 `"HH:mm"` 포맷 유지.
  - 날짜 7곳(`ScheduleFormModal` 2, `ProfilesPage` 1, `SignupPage` 1, `TodayIntakeSection` 1, `AdherenceStatsSection` 2) 및 시간 7곳(`ScheduleFormModal` 3, `ProfilesPage` 4) 전수 교체 완료(코드 내 네이티브 `type="date"`/`type="time"` 잔존 0건).
  - 피커 경계값·모달 내 오픈·선택 동작 `Vitest` 단위 테스트 작성 및 `lint`/`test`/`build` 통과.

#### [ ] `TASK-P06-DEV-03` [P1] 다중 시간대 스케줄 원자적 일괄 등록(`POST .../schedules/batch`) UI/UX 구현
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-02`
- **목표**: 1개 약물에 대해 아침·점심·저녁 등 여러 복용 시간대를 한 번의 폼 작성으로 설정하고, 백엔드 v1.2.0 원자적 일괄 등록 API(`POST /api/v1/profiles/{profileId}/schedules/batch`)로 한 번에 저장한다.
- **완료 기준 (DoD)**:
  - `src/services/schedule.service.ts`에 `IntakeSchedule.medicationGroupName: string | null` 필드, `BatchCreateSchedulesRequest` / `BatchCreateSchedulesResponse` 타입 및 `createSchedulesBatch(profileId, payload)` (`POST /api/v1/profiles/{profileId}/schedules/batch`, 1~30건 제한 검증) 추가.
  - `ScheduleFormModal.tsx` 신규 등록 모드(`!editingSchedule`)에서 `TIME_SLOT` 복수 슬롯 선택(`아침`/`점심`/`저녁`/`취침 전` 다중 체크 + 식전/식후 오프셋 및 선택적 슬롯별 시각 지정)과 `EXACT_TIME` 복수 시각 추가 UI(최대 30건 상한 안내) 구현, 약물 선택 라벨에 `[groupName]` 함께 표기.
  - 저장 시 1건은 `POST /api/v1/profiles/{profileId}/schedules`, 2~30건 다중 시간대는 `POST /api/v1/profiles/{profileId}/schedules/batch`를 호출해 단일 `@Transactional` 원자적 일괄 등록(1건이라도 검증 실패 시 전체 롤백되므로 오류 원인 안내) 및 `schedules`·`intake-logs` 캐시 일괄 무효화 처리.
  - 수정 모드(`editingSchedule != null`)는 기존 단건 `PATCH` 수정 흐름 정상 유지, `ScheduleSection.tsx`는 단건·다건 등록 피드백(`N건 일괄 등록 완료`) 및 스케줄 카드 내 `medicationGroupName` 배지 표시 지원.
  - `MedicationFormModal.tsx` / `MedicationsPage.tsx`에서 약물 등록 직후 "이 약물 스케줄 바로 등록" 연결 동선 제공(`defaultMedicationId` 자동 선택).
  - 단건·`batch` 일괄 등록·전체 롤백 오류 처리 `Vitest` 테스트 보강 및 `lint`/`test`/`build` 통과.

#### [ ] `TASK-P06-DEV-04` [P1] 약물 그룹화(`groupName`) CRUD·필터·처방전 일괄·순응도 연동 구현
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-01`
- **목표**: 백엔드 v1.2.0 약물 그룹 API(`groupName`, `GET .../medications/groups`)를 연동해 복용 목적/처방별 약물 묶음을 서버에 영속화하고, 다중 기기·보호자 간 동기화·목록 필터링·순응도 그룹 표시를 제공한다.
- **완료 기준 (DoD)**:
  - `src/services/medication.service.ts`: `Medication.groupName: string | null`, `CreateMedicationRequest.groupName?: string | null`, `UpdateMedicationRequest.groupName?: string | null` 확장, `getMedications(profileId, activeOnly = true, groupName?: string)`에 `?groupName=` 쿼리 파라미터(`undefined` 전체 / 그룹명 필터 / `""` 미분류 필터) 연동, `getMedicationGroups(profileId, activeOnly = true): Promise<string[]>` (`GET /api/v1/profiles/{profileId}/medications/groups`) 신규 구현.
  - `src/services/statistics.service.ts`: `MedicationAdherenceItem.groupName: string | null` 확장.
  - `MedicationFormModal.tsx`: `groupName` 입력 필드(최대 `50`자 제한, 예: `"비염약"`, `"고혈압약"`)와 `GET .../medications/groups` 기반 기존 그룹 자동완성·빠른 선택 칩 및 추천 예시 칩 구현. 수정(`PATCH`) 시 그룹 입력을 비워 해제할 때는 [API_SPEC.md](../docs/API_SPEC.md) 7.2절 계약에 따라 **`null`이나 생략이 아닌 빈 문자열 `""`**을 전송해 서버에서 그룹이 초기화되도록 처리.
  - `MedicationsPage.tsx`: 고유 `groupName` 필터 칩(`전체` / 그룹명 칩 / `미분류`)과 각 약물 카드의 `groupName` 배지 렌더링(`VIEWER` 열람·필터 가능, 필터 적용 상태에서도 전체 활성 약물 기준 교차 `warnings` 및 `ConsultationNoticeBanner` 정확히 유지).
  - `PrescriptionDurCheckModal.tsx`: 처방전 일괄 등록 영역에 선택적 "처방 그룹명(`groupName`, 최대 50자)" 입력을 추가해 일괄 등록 약물에 동일 그룹명 지정 가능하도록 개선.
  - `AdherenceStatsSection.tsx`: 약물별 순응도 테이블(`byMedication`)에 `groupName` 배지 표시(데스크톱·모바일 카드 레이아웃 모두 유지).
  - 캐시 무효화: 그룹 목록 캐시를 `'medications'` 하위 키(예: `['medications', profileId, 'groups']`)로 두거나 `src/lib/profile.ts`의 `PROFILE_DEPENDENT_QUERY_KEYS`에 등록해 프로필 전환 시 초기화하고, 약물 생성/수정/비활성화/처방전 일괄 등록 성공 시 `medications`·`schedules`·`intake-logs`·`statistics`·`profiles` 캐시를 함께 무효화해 `medicationGroupName`/`groupName` 동기화.
  - `medication.service.test.ts`, `MedicationsPage.test.tsx`, `CalendarPage.test.tsx` 등 단위 테스트(`""` 그룹 해제·`?groupName=` 필터 포함) 보강 및 `lint`/`test`/`build` 통과.

#### [ ] `TASK-P06-DEV-05` [P1] 복약 체크리스트(`medicationGroupName`)·약물 맥락 표시 및 묶음 Web Push 연동
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-01`, `TASK-P06-DEV-04`
- **목표**: 복약 체크 화면에서 각 약물의 그룹명과 복용 목적·낱알 이미지를 즉시 인지할 수 있게 개선하고, `sw.js`와 딥링크 라우팅을 백엔드 v1.2.0 그룹/동시간대 묶음 Web Push 페이로드 규격에 맞춰 확장한다.
- **완료 기준 (DoD)**:
  - `src/services/intake.service.ts`: `IntakeLogItem.medicationGroupName: string | null` 필드 확장.
  - `TodayIntakeSection.tsx` 및 `SelectedDateLogsCard.tsx`: 서버 응답의 `log.medicationGroupName` 배지를 카드 상단에 표시하고, 프로필 `medications` 쿼리를 `medicationId`로 매핑해 복용 목적 메모(`instructionsMemo`), 품목구분(`etcOtcName`), 낱알 이미지를 함께 렌더링.
  - `TodayIntakeSection.tsx`의 오늘의 복약 체크리스트를 생활 슬롯·예정 시각 기준 섹션(`아침`, `점심`, `저녁`, `취침 전` / `직접 설정 시각`)으로 시각적 그룹화(개별 카드 원터치 체크·Snooze·롤백 동작 및 `VIEWER` 제어 유지).
  - `public/sw.js` v1.2.0 `WebPushPayload` 규격 반영([API_SPEC.md](../docs/API_SPEC.md) 10.3절 / [FRONTEND_HANDOFF.md](../docs/FRONTEND_HANDOFF.md) 5.2절):
    - `parseWebPushPayload`에서 `data.intakeLogIds`, `data.count`, `data.groupName` 파싱 보존.
    - `resolveNotificationTargetUrl`에서 기존 단건 하위 호환(`?intakeLogId=...&notificationType=...`)을 유지하면서 다건 묶음 알림(`intakeLogIds` 2건 이상 또는 `count >= 2`) 수신 시 `intakeLogIds`(콤마 구분) 및 `groupName` 쿼리 파라미터를 안전하게 전달.
  - `src/App.tsx` 및 `TodayIntakeSection.tsx`: `intakeLogId` 단건 강조에 더해 `intakeLogIds`·`groupName` 딥링크 쿼리를 파싱해 묶음 알림 대상 복약 카드 전체(`data-highlighted="true"`) 강조 표시 및 묶음 진입 안내 배너 제공.
  - `src/lib/sw.test.ts`(기존 단건 호환 + 다건 묶음 `WebPushPayload` 테스트), `src/App.test.tsx`, `src/components/intake/TodayIntakeSection.test.tsx` 보강 및 `lint`/`test`/`build` 통과.

### [QA / DevOps]

#### [ ] `TASK-P06-QA-01` [P1] Phase 06 v1.2.0 실연동 E2E·피커·그룹/배치/푸시·모바일(`375px`) 가독성 종합 QA
- **Phase**: 06
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P06-DEV-01`, `TASK-P06-DEV-02`, `TASK-P06-DEV-03`, `TASK-P06-DEV-04`, `TASK-P06-DEV-05`
- **목표**: Phase 06 UX 개선 사항과 백엔드 v1.2.0 신규 계약(약물 그룹화, 스케줄 배치 등록, 그룹/묶음 Web Push)의 실연동 동작 및 모바일/데스크톱 가독성을 종합 검증한다.
- **완료 기준 (DoD)**:
  - `DatePicker` 연도 제한(`1900`~`2100`, 5자리 `10000`+ 입력 불가), 모달(`<dialog>`) Top-Layer 내부 캘린더·`TimePicker` 오픈/선택/프리셋 동작 확인.
  - 실백엔드 v1.2.0 연동 검증: `groupName` 등록·수정·공백(`""`) 해제·`?groupName=` 필터(`미분류` 포함)·`GET .../medications/groups` 자동완성, 다중 시간대 `POST .../schedules/batch` 일괄 등록 및 검증 오류 시 원자적 전체 롤백, 체크리스트 `medicationGroupName`·메모 표시, `sw.js` 단건/동시간대 묶음 푸시 파싱 및 다중 카드 하이라이트, 순응도 통계 `groupName` 표시 확인.
  - 모바일(`375x812`) 및 데스크톱(`1280x900`) 라이트·다크 모드에서 세로 글씨 깨짐 및 한국어 어절 중간 줄바꿈 0건 확인.
  - `npm run lint`, `npm test`, `npm run build`, `npm run qa:live` 실행 통과 및 검증 결과 기록 완료.

---

## 3. Recent Completions (최근 완료 요약)

- **`TASK-P05-QA-01`** | Phase 05 다중 식약처 API·DUR 안전 경보·사전 체크 실연동 E2E 및 UI QA | 완료일: 2026-11-14 | `pregnantOrNursing` 토글·임부금기, `etcOtc`/`includeCanceled` 검색, 3단계 경고 배지(`DANGER`/`WARNING`/`INFO`), `dur-check` 교차 충돌·`VIEWER` 허용·유효성 차단, 라이트/다크·모바일(`375x812`)·데스크톱(`1280x900`) UI 전수 통과 | 검증: `lint`(0w/0e), `test`(23 files, 63 passed), `build`, `qa:live`(17/17), Chromium 데스크톱·모바일 검증 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-qa-01-p1-phase-05-다중-식약처-apidur-안전-경보사전-체크-실연동-e2e-및-ui-qa)
- **`TASK-P05-DEV-04`** | 다건 처방전 DUR 일괄 사전 체크(`dur-check`) 모달 및 등록 연동 구현 | 완료일: 2026-11-14 | 최대 20건 후보 탐색·기존 약물 대조 옵션·교차 충돌 카드·상담 배너·`VIEWER` 읽기전용 및 `EDITOR` 단건/일괄 등록(`hasDangerWarning` 재확인) 구현 | 검증: `lint`(0w/0e), `test`(23 files, 63 passed), `build`, `qa:live`(14/14), Chromium 데스크톱·모바일 검증 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-04-p1-다건-처방전-dur-일괄-사전-체크dur-check-모달-및-등록-연동-플로우-구현)
- **`TASK-P05-DEV-03`** | DUR·맞춤형 3단계 경고 배지(`DANGER`/`WARNING`/`INFO`) 및 교차 충돌 UI 구현 | 완료일: 2026-11-14 | WCAG 시맨틱 토큰(`--severity-danger/warning/info-*`), `Badge` 3종, 8종 DUR 경고/출처/`conflictingItemName` 상세 카드 및 `ConsultationNoticeBanner` 구현 | 검증: `lint`, `test`(20 files, 55 passed), `build`, 라이트/다크 라이브 UI 확인 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-03-p1-dur맞춤형-3단계-경고-배지dangerwarninginfo-및-교차-충돌상담-안내-ui-구현)
- **`TASK-P05-DEV-02`** | 전문·일반의약품 통합 검색 필터(`etcOtc`/`includeCanceled`) 및 DUR 요약 상세 고도화 | 완료일: 2026-11-14 | `DrugSearchPanel`·`DrugDetailContent` 공용화, `ALL`/`ETC`/`OTC`·취소품목·페이지네이션, `PERMIT_INFO` nullable 처리 및 `durSummary`·`pnDocText`·`consultationNotice` 렌더링 | 검증: `lint`, `test`(21 files, 58 passed), `build`, 실백엔드·Chromium 확인 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-02-p1-전문일반의약품-통합-검색-필터etcotcincludecanceled페이지네이션-및-dur-요약-상세-고도화)
- **`TASK-P05-DEV-01`** | Phase 05 도메인 Enum·타입 확장 및 `Profile.pregnantOrNursing` 토글 연동 | 완료일: 2026-11-14 | `DrugDataSource`·`DrugClassificationFilter`·`WarningSeverity`·`WarningSource`·`DrugWarningType` 추가 및 `ProfileFormModal`/`ProfilesPage` 임신·수유 토글·배지·캐시 무효화 연동 | 검증: `lint`, `test`(19 files, 53 passed), `build`, 실백엔드·Chromium 확인 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-01-p1-phase-05-도메인-enum타입-확장-및-프로필-임신수유-토글pregnantornursing-연동)

---

## 4. Phase Archives (Phase별 보관 목록)

- [Phase 01 완료 보관 기록](archive/TASKS_PHASE_01.md)
- [Phase 02 완료 보관 기록](archive/TASKS_PHASE_02.md)
- [Phase 03 완료 보관 기록](archive/TASKS_PHASE_03.md)
- [Phase 04 완료 보관 기록](archive/TASKS_PHASE_04.md)
- [Phase 05 완료 보관 기록](archive/TASKS_PHASE_05.md)
