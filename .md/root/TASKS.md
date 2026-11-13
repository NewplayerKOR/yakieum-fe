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

(대기 중인 작업 없음)

---

## 3. Recent Completions (최근 완료 요약)

- **`TASK-P04-DEV-05`** | 프로덕션 홈(`/`) Phase 01 개발용 스캐폴딩 카드 제거 | 완료일: 2026-11-13 | `HomePage`의 `/api/health` 카드·디자인 시스템 프리뷰·더미 모달 제거(`375px` 모바일 `/` 높이 `2831px -> 1223px`) | 검증: `lint`, `test`(19 files, 52 tests), `build`, `qa:live`(14/14), 실브라우저 UI 확인 | [원문](archive/TASKS_PHASE_04.md#x-task-p04-dev-05-p2-프로덕션-홈-phase-01-개발용-스캐폴딩-카드-제거)
- **`TASK-P04-DEV-04`** | 다크 모드 `--border-subtle` 경계선 색상 충돌 수정 | 완료일: 2026-11-13 | 다크 `--border-subtle`을 `#334155`, `--border-default`를 `#475569`로 보강해 표면(`#1e293b`) 대비 캘린더 `NONE` 셀·모바일 순응도 행·헤더/네비 경계선 가시성 확보 | 검증: `lint`, `test`(19 files, 52 tests), `build`, 다크 모드 데스크톱·모바일 브라우저 확인 | [원문](archive/TASKS_PHASE_04.md#x-task-p04-dev-04-p2-다크-모드---border-subtle-경계선-색상-충돌-수정)
- **`TASK-P04-DEV-03`** | 프로필 수정 모달 `allergyMemo` 빈 값 초기화 불가 결함 수정 | 완료일: 2026-11-13 | 수정 모드에서 `allergyMemo` 빈 값 시 `""` 전송으로 기존 메모 초기화(실백엔드 `PATCH` 허용 범위 따라 `birthDate`·`gender`는 빈 값 생략) | 검증: `lint`, `test`(19 files, 52 tests), `build`, 실백엔드·브라우저 수정/재조회 확인 | [원문](archive/TASKS_PHASE_04.md#x-task-p04-dev-03-p2-프로필-수정-모달profileformmodal-선택-필드allergymemo-등-빈-값-초기화-불가-결함-수정)
- **`TASK-P04-DEV-02`** | 스케줄 폼 UTC 날짜 기본값 및 `INTERVAL_HOURS` `mealTiming` 결함 수정 | 완료일: 2026-11-13 | 시작일 기본값을 `getLocalDateString()`으로 통일하고 `INTERVAL_HOURS` 저장 시 `mealTiming: 'ANYTIME'` 정규화 및 카드 내 식사 타이밍 라벨 미노출 | 검증: `lint`, `test`(19 files, 52 tests), `build`, 실백엔드·브라우저 확인 | [원문](archive/TASKS_PHASE_04.md#x-task-p04-dev-02-p2-스케줄-폼scheduleformmodal-utc-날짜-기본값-및-interval_hours-숨김-mealtiming-전송-결함-수정)
- **`TASK-P04-DEV-01`** | 인증 만료(`notifyAuthExpired`) 시 React Query 캐시 미초기화 결함 수정 | 완료일: 2026-11-13 | `userId` 전환 기반 캐시 초기화(`userId === null` 시 `queryClient.clear()`)와 사용자 ID별 `['profiles', userId]`·`['profile', userId, selectedProfileId]` 키 분리 | 검증: `lint`, `test`(19 files, 52 tests), `build`, `qa:live`(14/14) | [원문](archive/TASKS_PHASE_04.md#x-task-p04-dev-01-p1-인증-만료notifyauthexpired-시-react-query-캐시-미초기화로-인한-타-계정-프로필-참조-결함-수정)

---

## 4. Phase Archives (Phase별 보관 목록)

- [Phase 01 완료 보관 기록](archive/TASKS_PHASE_01.md)
- [Phase 02 완료 보관 기록](archive/TASKS_PHASE_02.md)
- [Phase 03 완료 보관 기록](archive/TASKS_PHASE_03.md)
- [Phase 04 완료 보관 기록](archive/TASKS_PHASE_04.md)
