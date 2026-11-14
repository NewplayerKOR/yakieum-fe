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

(대기 중인 작업 없음)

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

- **`TASK-P06-DEV-05`** | 복약 체크리스트(`medicationGroupName`)·약물 맥락 표시 및 묶음 Web Push 연동 | 완료일: 2026-11-14 (`12ba4bd` 보완 반영) | `IntakeLogItem.medicationGroupName`·슬롯별 섹션 분리·약물 목적/품목/낱알 이미지 맥락 표시, `sw.js` v1.2.0 묶음 푸시(`intakeLogIds`·`count`·`groupName`) 파싱·다중 카드 하이라이트·배너 및 딥링크 프로필 전환 시 홈 리다이렉트·하이라이트 누출 방지(`12ba4bd`) 구현 | 검증: `03d4a34` 기준 83 passed · 실백엔드/Chromium(1280×900/375×812 라이트·다크) 확인, 최종(`12ba4bd`): `lint`(0w/0e, 87 files), `test`(25 files, 89 passed), `build` | [원문](archive/TASKS_PHASE_06.md#x-task-p06-dev-05-p1-복약-체크리스트medicationgroupname약물-맥락-표시-및-묶음-web-push-연동)
- **`TASK-P06-DEV-03`** | 다중 시간대 스케줄 원자적 일괄 등록(`POST .../schedules/batch`) UI/UX 구현 | 완료일: 2026-11-14 (`12ba4bd` 보완 반영) | `createSchedulesBatch`(최대 30건), `TIME_SLOT` 복수 슬롯·`EXACT_TIME` 복수 시각 UI, 단건/다건 API 자동 분기·전체 롤백 안내, 약물 등록 직후 스케줄 연결 CTA 및 열림 상태 백그라운드 약물 재조회 시 폼 초기화 방지(`12ba4bd`) 구현 | 검증: `32d75e2` 기준 79 passed · 실백엔드/Chromium 확인, 최종(`12ba4bd`): `lint`(0w/0e, 87 files), `test`(25 files, 89 passed), `build` | [원문](archive/TASKS_PHASE_06.md#x-task-p06-dev-03-p1-다중-시간대-스케줄-원자적-일괄-등록post-schedulesbatch-uiux-구현)
- **`TASK-P06-DEV-04`** | 약물 그룹화(`groupName`) CRUD·필터·처방전 일괄·순응도 연동 구현 | 완료일: 2026-11-14 (`12ba4bd` 보완 반영) | `groupName`·`?groupName=`(`미분류` `""` 포함)·`GET .../groups` 자동완성, 수정 해제 `""` 전송, 그룹 필터 칩·조회 오류 재시도 UI(`12ba4bd`), 처방전 DUR 일괄 그룹 입력 및 닫힘 상태 초기화 일원화(`12ba4bd`), 순응도 `byMedication.groupName` 및 5키 캐시 동기화 구현 | 검증: `2f868c2` 기준 74 passed · 실백엔드/Chromium 확인, 최종(`12ba4bd`): `lint`(0w/0e, 87 files), `test`(25 files, 89 passed), `build` | [원문](archive/TASKS_PHASE_06.md#x-task-p06-dev-04-p1-약물-그룹화groupname-crud필터처방전-일괄순응도-연동-구현)
- **`TASK-P06-DEV-02`** | `react-day-picker` 기반 `DatePicker`·`TimePicker` 도입 및 전역 14개 입력 교체 | 완료일: 2026-11-14 (`12ba4bd` 보완 반영) | `<dialog>` Top-Layer 호환 `DatePicker`(1900~2100·`maxDate`·프리셋·포인터 취소/중복 `onBlur` 방지·실측 `ResizeObserver` 위치 보정·모달 배경 클릭 보호 `12ba4bd`) 및 `오전/오후+시+분` `TimePicker` 구축 후 앱 전역 날짜 7곳·시간 7곳 전수 교체 | 검증: `d3537ea` 기준 70 passed · Chromium 데스크톱·모바일 확인, 최종(`12ba4bd`): `lint`(0w/0e, 87 files), `test`(25 files, 89 passed), `build` | [원문](archive/TASKS_PHASE_06.md#x-task-p06-dev-02-p1-react-day-picker-기반-datepickertimepicker-도입-및-전역-14개-입력-교체)
- **`TASK-P06-DEV-01`** | 모바일 가독성·한국어 어절 줄바꿈 및 Flex 세로 깨짐 전수 수정 | 완료일: 2026-11-14 | `body` `overflow-wrap: anywhere` -> `word-break: keep-all; overflow-wrap: break-word;` 교정, `Badge` 긴 문구 줄바꿈(`max-w-full flex-wrap break-words`) 및 주요 화면 Flex/Grid `min-w-0 flex-1`·`flex-col sm:flex-row`·`flex-wrap` 전수 정비 | 검증: `b8f7988` 기준 `lint`(0w/0e, 83 files)·`test`(23 files, 63 passed)·`build`·Chromium(375×812) 확인, 최종 통합(`12ba4bd`): `lint`(0w/0e, 87 files), `test`(25 files, 89 passed), `build` | [원문](archive/TASKS_PHASE_06.md#x-task-p06-dev-01-p1-모바일-가독성한국어-어절-줄바꿈-및-flex-세로-깨짐-전수-수정)

---

## 4. Phase Archives (Phase별 보관 목록)

- [Phase 01 완료 보관 기록](archive/TASKS_PHASE_01.md)
- [Phase 02 완료 보관 기록](archive/TASKS_PHASE_02.md)
- [Phase 03 완료 보관 기록](archive/TASKS_PHASE_03.md)
- [Phase 04 완료 보관 기록](archive/TASKS_PHASE_04.md)
- [Phase 05 완료 보관 기록](archive/TASKS_PHASE_05.md)
- [Phase 06 완료 보관 기록](archive/TASKS_PHASE_06.md)
