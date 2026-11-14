# Phase 06 완료 작업 보관 기록

> 보관 대상: `phil-log-front` Phase 06 DEV 완료 항목
> 기준 문서: [`TASKS.md`](../TASKS.md) · [`AGENTS.md`](../AGENTS.md)

---

### [DEV]

#### [x] `TASK-P06-DEV-01` [P1] 모바일 가독성·한국어 어절 줄바꿈 및 Flex 세로 깨짐 전수 수정
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: 없음 (Phase 05 완료 및 `.md/docs` v1.2.0 현행화 기반)
- **완료일**: 2026-11-14
- **커밋 리비전**: `b8f7988`
- **목표**: 모바일(`375px`) 환경에서 글씨가 세로 한 글자씩 쪼개져 출력되는 현상과 한국어 어절 중간 줄바꿈 문제를 근본적으로 해결한다.
- **완료 기준 (DoD)**:
  - `src/index.css`의 `body` 전역 `overflow-wrap: anywhere`를 제거하고 `word-break: keep-all; overflow-wrap: break-word;`로 교정해 Flex 자식이 `1ch` 폭으로 축소되는 원인 제거 및 어절 단위 줄바꿈 확보.
  - 모바일(`375px`) 기준으로 `TodayIntakeSection.tsx`, `SelectedDateLogsCard.tsx`, `MedicationsPage.tsx`, `ScheduleSection.tsx`, `ProfilesPage.tsx`, `DrugSearchPanel.tsx`, `PrescriptionDurCheckModal.tsx`, `WarningBadges.tsx`, `AdherenceStatsSection.tsx`의 Flex/Grid 행 전수 점검(텍스트 컨테이너 `min-w-0 flex-1`, 좁은 화면 `flex-col sm:flex-row`, 버튼·배지 `flex-wrap` 적용).
  - 데스크톱(`1280px+`) 및 모바일(`375px`) 실브라우저 렌더링에서 세로 글씨 출력 0건 확인, `npm run lint`, `npm test`, `npm run build` 통과.
- **구현 내용 및 판단 근거**:
  - [`src/index.css`](../../../src/index.css): `body` 규칙의 전역 `overflow-wrap: anywhere`가 Flex 항목 최소 폭(`min-width: auto`)을 `1ch`로 축소시켜 한국어가 한 글자씩 세로로 꺾이는 근본 원인을 제거하고 `word-break: keep-all; overflow-wrap: break-word;`를 적용했다.
  - [`src/components/ui/badge.tsx`](../../../src/components/ui/badge.tsx), [`src/components/ui/dialog.tsx`](../../../src/components/ui/dialog.tsx), [`src/components/layout/AppShell.tsx`](../../../src/components/layout/AppShell.tsx), [`src/components/layout/ProfileSwitcher.tsx`](../../../src/components/layout/ProfileSwitcher.tsx): 배지는 긴 경고·DUR 문구의 가로 넘침과 `1ch` 축소를 방지하면서 줄바꿈을 보존하도록 `max-w-full flex-wrap text-left leading-snug break-words`를 적용(`whitespace-nowrap` 미사용)했고, 모달(`p-4 sm:p-6`, 제목 영역 `min-w-0 flex-1`, 닫기 버튼 `shrink-0`)과 네비게이션 헤더(`AppShell` 브랜드·아이콘 `shrink-0`, 우측 컨테이너 `min-w-0`, `ProfileSwitcher` 모바일 셀렉트 `max-w-[116px]`)의 모바일 줄바꿈·오버플로를 정리했다.
  - [`src/components/intake/TodayIntakeSection.tsx`](../../../src/components/intake/TodayIntakeSection.tsx), [`src/components/calendar/SelectedDateLogsCard.tsx`](../../../src/components/calendar/SelectedDateLogsCard.tsx), [`src/components/calendar/AdherenceStatsSection.tsx`](../../../src/components/calendar/AdherenceStatsSection.tsx), [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx), [`src/components/schedules/ScheduleSection.tsx`](../../../src/components/schedules/ScheduleSection.tsx), [`src/pages/ProfilesPage.tsx`](../../../src/pages/ProfilesPage.tsx), [`src/pages/SettingsPage.tsx`](../../../src/pages/SettingsPage.tsx), [`src/components/medications/DrugSearchPanel.tsx`](../../../src/components/medications/DrugSearchPanel.tsx), [`src/components/medications/DrugDetailContent.tsx`](../../../src/components/medications/DrugDetailContent.tsx), [`src/components/medications/MedicationFormModal.tsx`](../../../src/components/medications/MedicationFormModal.tsx), [`src/components/medications/PrescriptionDurCheckModal.tsx`](../../../src/components/medications/PrescriptionDurCheckModal.tsx), [`src/components/medications/WarningBadges.tsx`](../../../src/components/medications/WarningBadges.tsx), [`src/components/shares/ProfileShareModal.tsx`](../../../src/components/shares/ProfileShareModal.tsx), [`src/App.tsx`](../../../src/App.tsx): Flex 행에 `min-w-0 flex-1`, 좁은 화면 `flex-col sm:flex-row`, 버튼·배지 `flex-wrap`·`shrink-0`·`break-words`를 일관되게 적용했다.
- **검증 및 증거**:
  - 정적·테스트·빌드(`b8f7988`): `npm run lint` (0w/0e, 83 files), `npm test` (23 files, 63 passed), `npm run build` 통과.
  - Chromium 실브라우저(`1280x900` 데스크톱·`375x812` 모바일, 라이트/다크 전 화면) 레이아웃 자동 점검에서 가로 넘침(`scrollWidth > clientWidth`) 0건, 세로 1글자 꺾임 0건 확인.
  - 기록 정정 및 최종 통합 검증(2026-11-14, 리뷰 반영 `12ba4bd` 이후): `badge.tsx` 실제 클래스(`max-w-full flex-wrap ... break-words`)에 맞게 문구 정정 및 최종 통합 브랜치 기준 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 89 passed), `npm run build` (`dist/assets/index-cE9MECO7.js` 803.34 kB) 통과 확인.
- **미실행 및 제한 사항**: 독립 QA(`TASK-P06-QA-01`) 확인 대기.

#### [x] `TASK-P06-DEV-02` [P1] `react-day-picker` 기반 `DatePicker`·`TimePicker` 도입 및 전역 14개 입력 교체
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-01`
- **완료일**: 2026-11-14
- **커밋 리비전**: `d3537ea` (리뷰 결함 보완: `12ba4bd`)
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
- **구현 내용 및 판단 근거**:
  - [`package.json`](../../../package.json), [`package-lock.json`](../../../package-lock.json), [`.md/root/AGENTS.md`](../AGENTS.md): `react-day-picker@^10.0.2`, `date-fns@^4.4.0` 설치 및 문서 기술 스택 목록을 갱신했다.
  - [`src/components/ui/date-picker.tsx`](../../../src/components/ui/date-picker.tsx), [`src/index.css`](../../../src/index.css), [`src/components/ui/dialog.tsx`](../../../src/components/ui/dialog.tsx): Popover API(`popover="auto"`, `showPopover()`/`hidePopover()`)로 `<dialog showModal()>` Top-Layer 안에서도 모달 위에 겹쳐 렌더링되며(미지원 환경 fallback 병행), `DayPicker`(`ko`, `1900`~`2100` 드롭다운, `maxDate` 상한, `parseDateKey`/`formatDateKey` 로컬 기준 날짜 변환)와 빠른 프리셋을 구현했다. 다크/라이트 테마 대응 `--rdp-*` 스타일도 `src/index.css`에 정의했다.
  - `12ba4bd` 리뷰 결함 보완([`src/components/ui/date-picker.tsx`](../../../src/components/ui/date-picker.tsx), [`src/components/ui/dialog.tsx`](../../../src/components/ui/dialog.tsx)):
    - 열린 트리거에서 `pointerDown` 후 바깥에서 `pointerUp`/`pointercancel`로 드래그 취소 시 `closingFromTriggerRef`가 남아 다음 클릭이 막히던 문제를 window 캡처 리스너와 닫힘 정리로 해결했다.
    - `closePopover`와 `onToggle(closed)` 간 `onBlur` 중복 호출을 `pendingBlurRef`·`notifyBlurOnce()`로 차단했다.
    - `updateFloatingPosition`에서 `popoverRef.current.getBoundingClientRect()` 실측 크기를 반영하고 `displayMonth` 전환 시 `useLayoutEffect` 재측정 및 `ResizeObserver`를 연결해 5주/6주 달력 높이 차이로 인한 위쪽 배치 공백·잘림을 방지했다.
    - `Dialog`의 `closedby="closerequest"` 전환과 `shouldIgnoreDialogBackdropDismiss()`·`data-open`을 `pointerdown`/`pointerup`에 일관 적용해, `DatePicker` 팝오버가 열린 상태에서 모달 배경을 클릭하면 팝오버만 먼저 닫히고 부모 모달은 닫히지 않도록 보호했다.
  - [`src/components/ui/time-picker.tsx`](../../../src/components/ui/time-picker.tsx): `오전/오후` + `1~12시` + `00~59분` `<select>` 조합으로 `"HH:mm"` 24시간 계약을 유지하면서 직접 타자 없이 직관적으로 시각을 선택할 수 있게 했다.
  - 전역 14개 입력 교체: 날짜 7곳([`src/components/schedules/ScheduleFormModal.tsx`](../../../src/components/schedules/ScheduleFormModal.tsx) 시작일·종료일, [`src/pages/ProfilesPage.tsx`](../../../src/pages/ProfilesPage.tsx) 생년월일, [`src/pages/auth/SignupPage.tsx`](../../../src/pages/auth/SignupPage.tsx) 생년월일, [`src/components/intake/TodayIntakeSection.tsx`](../../../src/components/intake/TodayIntakeSection.tsx) 기준일, [`src/components/calendar/AdherenceStatsSection.tsx`](../../../src/components/calendar/AdherenceStatsSection.tsx) 시작일·종료일) 및 시간 7곳(`ScheduleFormModal` 3곳, `ProfilesPage` 생활 슬롯 4곳)을 전수 교체했다.
- **검증 및 증거**:
  - [`src/components/ui/date-picker.test.tsx`](../../../src/components/ui/date-picker.test.tsx) (6 tests — `12ba4bd`에서 포인터 취소 재오픈·`Dialog` 배경 클릭 보호 회귀 테스트 2건 추가), [`src/components/ui/time-picker.test.tsx`](../../../src/components/ui/time-picker.test.tsx), [`src/components/schedules/ScheduleFormModal.test.tsx`](../../../src/components/schedules/ScheduleFormModal.test.tsx), [`src/pages/ProfilesPage.test.tsx`](../../../src/pages/ProfilesPage.test.tsx) 테스트 작성/갱신.
  - 정적·테스트·빌드: `d3537ea` 시점 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 70 passed), `npm run build` 통과; 최종 리뷰 반영(`12ba4bd`) 이후 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 89 passed), `npm run build` (`dist/assets/index-cE9MECO7.js` 803.34 kB) 통과.
  - Chromium 실브라우저(`d3537ea` 구현 직후): `/signup` 생년월일(1900~현재연도 제한)·`/medications` `<dialog open>` 내부 Top-Layer `DatePicker`(1900~2100, 다크/라이트 표면·텍스트 대비 확인)·`/profiles` `TimePicker` 동작 확인. (`12ba4bd` 결함 보완분은 Vitest 회귀 테스트로 검증했으며 실브라우저 통합 확인은 `TASK-P06-QA-01`에서 수행 예정)
- **미실행 및 제한 사항**: 독립 QA(`TASK-P06-QA-01`) 확인 대기.

#### [x] `TASK-P06-DEV-03` [P1] 다중 시간대 스케줄 원자적 일괄 등록(`POST .../schedules/batch`) UI/UX 구현
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-02`
- **완료일**: 2026-11-14
- **커밋 리비전**: `32d75e2` (리뷰 결함 보완: `12ba4bd`)
- **목표**: 1개 약물에 대해 아침·점심·저녁 등 여러 복용 시간대를 한 번의 폼 작성으로 설정하고, 백엔드 v1.2.0 원자적 일괄 등록 API(`POST /api/v1/profiles/{profileId}/schedules/batch`)로 한 번에 저장한다.
- **완료 기준 (DoD)**:
  - `src/services/schedule.service.ts`에 `IntakeSchedule.medicationGroupName: string | null` 필드, `BatchCreateSchedulesRequest` / `BatchCreateSchedulesResponse` 타입 및 `createSchedulesBatch(profileId, payload)` (`POST /api/v1/profiles/{profileId}/schedules/batch`, 1~30건 제한 검증) 추가.
  - `ScheduleFormModal.tsx` 신규 등록 모드(`!editingSchedule`)에서 `TIME_SLOT` 복수 슬롯 선택(`아침`/`점심`/`저녁`/`취침 전` 다중 체크 + 식전/식후 오프셋 및 선택적 슬롯별 시각 지정)과 `EXACT_TIME` 복수 시각 추가 UI(최대 30건 상한 안내) 구현, 약물 선택 라벨에 `[groupName]` 함께 표기.
  - 저장 시 1건은 `POST /api/v1/profiles/{profileId}/schedules`, 2~30건 다중 시간대는 `POST /api/v1/profiles/{profileId}/schedules/batch`를 호출해 단일 `@Transactional` 원자적 일괄 등록(1건이라도 검증 실패 시 전체 롤백되므로 오류 원인 안내) 및 `schedules`·`intake-logs` 캐시 일괄 무효화 처리.
  - 수정 모드(`editingSchedule != null`)는 기존 단건 `PATCH` 수정 흐름 정상 유지, `ScheduleSection.tsx`는 단건·다건 등록 피드백(`N건 일괄 등록 완료`) 및 스케줄 카드 내 `medicationGroupName` 배지 표시 지원.
  - `MedicationFormModal.tsx` / `MedicationsPage.tsx`에서 약물 등록 직후 "이 약물 스케줄 바로 등록" 연결 동선 제공(`defaultMedicationId` 자동 선택).
  - 단건·`batch` 일괄 등록·전체 롤백 오류 처리 `Vitest` 테스트 보강 및 `lint`/`test`/`build` 통과.
- **구현 내용 및 판단 근거**:
  - [`src/services/schedule.service.ts`](../../../src/services/schedule.service.ts): `IntakeSchedule.medicationGroupName: string | null`, `MAX_BATCH_SCHEDULES = 30`, `BatchCreateSchedulesRequest`/`BatchCreateSchedulesResponse`, 클라이언트 측 건수 검증(`1~30건`)이 포함된 `createSchedulesBatch(profileId, payload)`를 추가했다.
  - [`src/components/schedules/ScheduleFormModal.tsx`](../../../src/components/schedules/ScheduleFormModal.tsx): 신규 등록 모드에서 `TIME_SLOT` 복수 슬롯 체크 + 슬롯별 선택적 `TimePicker`, `EXACT_TIME` 동적 시각 목록(추가/삭제·중복 검증·최대 30건 제한)을 구현하고, 약물 셀렉트에 `[groupName] displayName` 표기를 적용했다. 제출 건수가 1건이면 단건 API, 2~30건이면 `batch` API를 호출하며 실패 시 전체 롤백 안내와 함께 에러 메시지를 노출하고, 수정 모드는 기존 단건 `PATCH`를 유지한다.
  - `12ba4bd` 리뷰 결함 보완([`src/components/schedules/ScheduleFormModal.tsx`](../../../src/components/schedules/ScheduleFormModal.tsx)): `prevOpenRef`·`prevEditingScheduleIdRef`를 추가해 모달이 이미 열린 상태에서 `medications` 목록이 백그라운드 재조회되더라도 작성 중인 스케줄 유형·시각·요일 입력값을 초기화하지 않도록 보호했다(`medicationId === 0`인 경우만 폴백 선택).
  - [`src/components/schedules/ScheduleSection.tsx`](../../../src/components/schedules/ScheduleSection.tsx) & [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx): 신규 약물 등록 성공 배너에 `이 약물 스케줄 바로 등록` CTA를 배치해 `defaultMedicationId` 자동 선택으로 모달을 바로 열 수 있게 하고(이펙트 내 `setState` 없이 파생/콜백으로 상태 연동), 스케줄 카드에 `medicationGroupName` 배지 및 `N건 일괄 등록 완료` 피드백을 제공한다.
- **검증 및 증거**:
  - [`src/components/schedules/ScheduleFormModal.test.tsx`](../../../src/components/schedules/ScheduleFormModal.test.tsx) (10 tests — `12ba4bd`에서 백그라운드 `medications` 재조회 시 폼 상태 유지 회귀 테스트 1건 추가) 및 [`src/pages/MedicationsPage.test.tsx`](../../../src/pages/MedicationsPage.test.tsx) (`32d75e2` 시점 8 tests, 현재 9 tests)에서 단건 등록, 다중 슬롯 `batch` 등록, `batch` 실패 롤백 오류 표출, 수정 모드 유지, 등록 직후 스케줄 연결 CTA 검증.
  - 정적·테스트·빌드: `32d75e2` 시점 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 79 passed), `npm run build` 통과; 최종 리뷰 반영(`12ba4bd`) 이후 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 89 passed), `npm run build` 통과.
  - Chromium 실백엔드 연동(`32d75e2` 시점): `코싹정-QA` 등록 -> `이 약물 스케줄 바로 등록` -> `[비염약] 코싹정-QA` 자동 선택 -> 아침+저녁 2건 일괄 등록(`POST .../schedules/batch`) 및 `'코싹정-QA' 복약 스케줄 2건 일괄 등록 완료.` 확인.
- **미실행 및 제한 사항**: 실브라우저 UI에서 `EXACT_TIME` 다건 입력·`batch` 400 전체 롤백 UI 및 `12ba4bd` 결함 보완분은 Vitest 모킹/회귀 테스트로 검증했으며 실백엔드 E2E(`TASK-P06-QA-01`) 확인이 남아 있음.

#### [x] `TASK-P06-DEV-04` [P1] 약물 그룹화(`groupName`) CRUD·필터·처방전 일괄·순응도 연동 구현
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-01`
- **완료일**: 2026-11-14
- **커밋 리비전**: `2f868c2` (리뷰 결함 보완: `12ba4bd`)
- **목표**: 백엔드 v1.2.0 약물 그룹 API(`groupName`, `GET .../medications/groups`)를 연동해 복용 목적/처방별 약물 묶음을 서버에 영속화하고, 다중 기기·보호자 간 동기화·목록 필터링·순응도 그룹 표시를 제공한다.
- **완료 기준 (DoD)**:
  - `src/services/medication.service.ts`: `Medication.groupName: string | null`, `CreateMedicationRequest.groupName?: string | null`, `UpdateMedicationRequest.groupName?: string | null` 확장, `getMedications(profileId, activeOnly = true, groupName?: string)`에 `?groupName=` 쿼리 파라미터(`undefined` 전체 / 그룹명 필터 / `""` 미분류 필터) 연동, `getMedicationGroups(profileId, activeOnly = true): Promise<string[]>` (`GET /api/v1/profiles/{profileId}/medications/groups`) 신규 구현.
  - `src/services/statistics.service.ts`: `MedicationAdherenceItem.groupName: string | null` 확장.
  - `MedicationFormModal.tsx`: `groupName` 입력 필드(최대 `50`자 제한, 예: `"비염약"`, `"고혈압약"`)와 `GET .../medications/groups` 기반 기존 그룹 자동완성·빠른 선택 칩 및 추천 예시 칩 구현. 수정(`PATCH`) 시 그룹 입력을 비워 해제할 때는 [API_SPEC.md](../../docs/API_SPEC.md) 7.2절 계약에 따라 **`null`이나 생략이 아닌 빈 문자열 `""`**을 전송해 서버에서 그룹이 초기화되도록 처리.
  - `MedicationsPage.tsx`: 고유 `groupName` 필터 칩(`전체` / 그룹명 칩 / `미분류`)과 각 약물 카드의 `groupName` 배지 렌더링(`VIEWER` 열람·필터 가능, 필터 적용 상태에서도 전체 활성 약물 기준 교차 `warnings` 및 `ConsultationNoticeBanner` 정확히 유지).
  - `PrescriptionDurCheckModal.tsx`: 처방전 일괄 등록 영역에 선택적 "처방 그룹명(`groupName`, 최대 50자)" 입력을 추가해 일괄 등록 약물에 동일 그룹명 지정 가능하도록 개선.
  - `AdherenceStatsSection.tsx`: 약물별 순응도 테이블(`byMedication`)에 `groupName` 배지 표시(데스크톱·모바일 카드 레이아웃 모두 유지).
  - 캐시 무효화: 그룹 목록 캐시를 `'medications'` 하위 키(예: `['medications', profileId, 'groups']`)로 두거나 `src/lib/profile.ts`의 `PROFILE_DEPENDENT_QUERY_KEYS`에 등록해 프로필 전환 시 초기화하고, 약물 생성/수정/비활성화/처방전 일괄 등록 성공 시 `medications`·`schedules`·`intake-logs`·`statistics`·`profiles` 캐시를 함께 무효화해 `medicationGroupName`/`groupName` 동기화.
  - `medication.service.test.ts`, `MedicationsPage.test.tsx`, `CalendarPage.test.tsx` 등 단위 테스트(`""` 그룹 해제·`?groupName=` 필터 포함) 보강 및 `lint`/`test`/`build` 통과.
- **구현 내용 및 판단 근거**:
  - [`src/services/medication.service.ts`](../../../src/services/medication.service.ts), [`src/services/statistics.service.ts`](../../../src/services/statistics.service.ts): `groupName` 타입 확장, `getMedications`의 `groupName` 쿼리 직렬화(`undefined` 생략 / `""` 미분류 전송 / 값 필터링), `getMedicationGroups` 구현, `MedicationAdherenceItem.groupName` 확장을 반영했다.
  - [`src/components/medications/MedicationFormModal.tsx`](../../../src/components/medications/MedicationFormModal.tsx): 최대 50자 그룹 입력, 기존 그룹 `<datalist>`·빠른 선택 칩·추천 예시 칩과 `그룹명 비우기` 버튼(`aria-label="그룹명 비우기"`)을 추가했다. 수정(`PATCH`) 시 그룹명이 비어 있으면 계약대로 `""`를 전송해 서버에서 초기화되도록 했다.
  - [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx): 전체 활성 약물 쿼리(교차 DUR 배너·그룹 목록 산출)와 `?groupName=` 필터 쿼리를 분리해 필터가 걸려 있어도 상단 `ConsultationNoticeBanner`가 정확히 유지되도록 설계했고, `medications`·`schedules`·`intake-logs`·`statistics`·`profiles` 5개 키를 함께 무효화했다.
  - [`src/components/medications/PrescriptionDurCheckModal.tsx`](../../../src/components/medications/PrescriptionDurCheckModal.tsx) & [`src/components/calendar/AdherenceStatsSection.tsx`](../../../src/components/calendar/AdherenceStatsSection.tsx): 처방전 일괄 등록 `groupName` 입력 지원과 순응도 약물 행/모바일 카드 내 `groupName` 배지 렌더링을 반영했다.
  - `12ba4bd` 리뷰 결함 보완([`src/components/medications/PrescriptionDurCheckModal.tsx`](../../../src/components/medications/PrescriptionDurCheckModal.tsx), [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx)):
    - `PrescriptionDurCheckModal`의 단건 등록 이동 및 일괄 등록 완료 닫힘 경로를 `handleClose(false)`로 일원화해 모달 재오픈 시 이전 `batchGroupName`·오류 상태가 남아 있지 않도록 수정했다.
    - `MedicationsPage`에서 `allMedicationsQuery.isError` 또는 그룹 필터 적용 시 `filteredMedicationsQuery.isError`가 발생했을 때 빈 목록 문구가 잘못 노출되지 않도록 `role="alert"` 오류 안내와 `다시 시도`(`refetch()`) 버튼을 추가했다.
- **검증 및 증거**:
  - [`src/services/medication.service.test.ts`](../../../src/services/medication.service.test.ts), [`src/components/medications/PrescriptionDurCheckModal.test.tsx`](../../../src/components/medications/PrescriptionDurCheckModal.test.tsx) (5 tests — `12ba4bd`에서 재오픈 시 `batchGroupName` 초기화 회귀 테스트 추가), [`src/pages/MedicationsPage.test.tsx`](../../../src/pages/MedicationsPage.test.tsx) (9 tests — `12ba4bd`에서 전체/그룹 조회 실패 오류·재시도 테스트 추가), [`src/pages/CalendarPage.test.tsx`](../../../src/pages/CalendarPage.test.tsx) 보강·통과.
  - 정적·테스트·빌드: `2f868c2` 시점 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 74 passed), `npm run build` 통과; 최종 리뷰 반영(`12ba4bd`) 이후 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 89 passed), `npm run build` 통과.
  - Chromium 실백엔드 연동(`2f868c2` 시점): 그룹 약물(`비염약`) 생성, 그룹 추가 후 `그룹명 비우기`로 `PATCH ""` 초기화, `전체 (2)`/`비염약`/`미분류` 필터 전환, `/calendar` 순응도 리포트 내 `비염약` 배지 표출 확인.
- **미실행 및 제한 사항**: 처방전 DUR 일괄 등록(`PrescriptionDurCheckModal`)을 통한 그룹명 일괄 지정 실백엔드 UI 시나리오 및 `12ba4bd` 결함 보완분은 Vitest로 검증했으며 E2E(`TASK-P06-QA-01`) 확인이 남아 있음.

#### [x] `TASK-P06-DEV-05` [P1] 복약 체크리스트(`medicationGroupName`)·약물 맥락 표시 및 묶음 Web Push 연동
- **Phase**: 06
- **담당**: DEV
- **선행 조건**: `TASK-P06-DEV-01`, `TASK-P06-DEV-04`
- **완료일**: 2026-11-14
- **커밋 리비전**: `03d4a34` (리뷰 결함 보완: `12ba4bd`)
- **목표**: 복약 체크 화면에서 각 약물의 그룹명과 복용 목적·낱알 이미지를 즉시 인지할 수 있게 개선하고, `sw.js`와 딥링크 라우팅을 백엔드 v1.2.0 그룹/동시간대 묶음 Web Push 페이로드 규격에 맞춰 확장한다.
- **완료 기준 (DoD)**:
  - `src/services/intake.service.ts`: `IntakeLogItem.medicationGroupName: string | null` 필드 확장.
  - `TodayIntakeSection.tsx` 및 `SelectedDateLogsCard.tsx`: 서버 응답의 `log.medicationGroupName` 배지를 카드 상단에 표시하고, 프로필 `medications` 쿼리를 `medicationId`로 매핑해 복용 목적 메모(`instructionsMemo`), 품목구분(`etcOtcName`), 낱알 이미지를 함께 렌더링.
  - `TodayIntakeSection.tsx`의 오늘의 복약 체크리스트를 생활 슬롯·예정 시각 기준 섹션(`아침`, `점심`, `저녁`, `취침 전` / `직접 설정 시각`)으로 시각적 그룹화(개별 카드 원터치 체크·Snooze·롤백 동작 및 `VIEWER` 제어 유지).
  - `public/sw.js` v1.2.0 `WebPushPayload` 규격 반영([API_SPEC.md](../../docs/API_SPEC.md) 10.3절 / [FRONTEND_HANDOFF.md](../../docs/FRONTEND_HANDOFF.md) 5.2절):
    - `parseWebPushPayload`에서 `data.intakeLogIds`, `data.count`, `data.groupName` 파싱 보존.
    - `resolveNotificationTargetUrl`에서 기존 단건 하위 호환(`?intakeLogId=...&notificationType=...`)을 유지하면서 다건 묶음 알림(`intakeLogIds` 2건 이상 또는 `count >= 2`) 수신 시 `intakeLogIds`(콤마 구분) 및 `groupName` 쿼리 파라미터를 안전하게 전달.
  - `src/App.tsx` 및 `TodayIntakeSection.tsx`: `intakeLogId` 단건 강조에 더해 `intakeLogIds`·`groupName` 딥링크 쿼리를 파싱해 묶음 알림 대상 복약 카드 전체(`data-highlighted="true"`) 강조 표시 및 묶음 진입 안내 배너 제공.
  - `src/lib/sw.test.ts`(기존 단건 호환 + 다건 묶음 `WebPushPayload` 테스트), `src/App.test.tsx`, `src/components/intake/TodayIntakeSection.test.tsx` 보강 및 `lint`/`test`/`build` 통과.
- **구현 내용 및 판단 근거**:
  - [`src/services/intake.service.ts`](../../../src/services/intake.service.ts): `IntakeLogItem.medicationGroupName: string | null` 필드를 추가했다.
  - [`public/sw.js`](../../../public/sw.js): v1.2.0 `WebPushPayload`의 `intakeLogIds`(숫자 배열/CSV 정규화), `count`, `groupName`을 파싱·보존하도록 확장했고, 단건 알림(`?intakeLogId=...&notificationType=...`) 하위 호환을 유지하면서 묶음 알림(2건 이상 또는 `count >= 2`)일 때 `/profiles/{profileId}/intake-logs?intakeLogIds=...&notificationType=...&groupName=...` URL을 생성한다.
  - [`src/App.tsx`](../../../src/App.tsx): `HomePage` 및 `ProfileIntakeRoutePage`에서 `intakeLogIds` CSV와 `groupName` 쿼리를 안전하게 파싱해 `TodayIntakeSection`에 `highlightLogIds`와 `highlightGroupName`을 전달한다.
  - `12ba4bd` 리뷰 결함 보완([`src/App.tsx`](../../../src/App.tsx)): `ProfileIntakeRoutePage`에 `syncedRouteProfileIdRef`·`hasMatchedRouteProfileRef`·`isRouteProfileActive` 가드를 도입해, 푸시 딥링크(`/profiles/:profileId/intake-logs`) 진입 후 헤더 `ProfileSwitcher`로 다른 프로필을 선택했을 때 라우트 `useEffect`가 원래 프로필로 되돌리지 않고 `/`로 전환(`replace: true`)하며 기존 딥링크 하이라이트·배너가 새 프로필에 누출되지 않도록 수정했다.
  - [`src/components/intake/TodayIntakeSection.tsx`](../../../src/components/intake/TodayIntakeSection.tsx) & [`src/components/calendar/SelectedDateLogsCard.tsx`](../../../src/components/calendar/SelectedDateLogsCard.tsx): `['medications', profileId]` 캐시를 조회해 `medicationId`별 복용 목적 메모(`복용 목적: ...`), 품목 구분(`etcOtcName`), 낱알 이미지(이미지 없을 경우 `<Pill>` 아이콘 폴백)와 상단 `medicationGroupName` 배지를 렌더링한다. `TodayIntakeSection`은 생활 슬롯별 `role="region"`(`aria-labelledby`, 카드 약물명 `<h3>` 헤딩 구조 보존)으로 시각 섹션을 나누고, 묶음 딥링크 진입 시 `aria-label="묶음 복약 알림 안내"` 배너와 `data-highlighted="true"` 다중 강조를 렌더링한다.
- **검증 및 증거**:
  - [`src/lib/sw.test.ts`](../../../src/lib/sw.test.ts) (3 tests), [`src/App.test.tsx`](../../../src/App.test.tsx) (5 tests — `12ba4bd`에서 딥링크 진입 후 `ProfileSwitcher` 프로필 전환 회귀 테스트 추가), [`src/components/intake/TodayIntakeSection.test.tsx`](../../../src/components/intake/TodayIntakeSection.test.tsx) (4 tests), [`src/pages/CalendarPage.test.tsx`](../../../src/pages/CalendarPage.test.tsx) (3 tests) 보강·통과.
  - 정적·테스트·빌드: `03d4a34` 시점 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 83 passed), `npm run build` 통과; 최종 리뷰 반영(`12ba4bd`) 이후 `npm run lint` (0w/0e, 87 files), `npm test` (25 files, 89 passed), `npm run build` (`dist/assets/index-cE9MECO7.js` 803.34 kB) 통과.
  - Chromium 실백엔드 연동(`03d4a34` 시점): `/`에서 `아침`/`저녁` 섹션 분리·`비염약` 배지·`복용 목적: 코막힘 증상 완화용`·원터치 `먹었어요` 동작 확인, `/profiles/{id}/intake-logs?intakeLogIds=...&groupName=비염약` 딥링크 진입 시 묶음 알림 배너 및 2개 카드 `data-highlighted="true"` 강조, `/calendar` 상세 카드 `비염약`·`복용 목적` 표출 확인.
- **미실행 및 제한 사항**:
  - 실제 브라우저 푸시 서비스 워커 수신 이벤트(`push`/`notificationclick` end-to-end)는 VAPID 키·Push 서버 실발송 환경 부재로 `sw.test.ts` 단위 테스트 및 딥링크 URL 직접 내비게이션으로 검증함.
  - `12ba4bd` 리뷰 결함 보완분(`ProfileIntakeRoutePage` 딥링크 프로필 전환 가드)은 Vitest 회귀 테스트(`src/App.test.tsx`)로 검증했으며, 최종 통합 실브라우저 QA(`TASK-P06-QA-01`) 확인 대기.
  - 기존 Dev StrictMode 환경에서 연속 다중 하드 리로드(`page.goto`) 시 `AuthProvider` 이중 마운트가 refresh token rotation과 경합해 로그아웃되는 기존 동작이 관찰되었으며, Phase 06 작업 범위를 유지하기 위해 본 브랜치에서는 수정하지 않음(`TASK-P06-QA-01` 또는 별도 인증 이슈로 관리 권장).
