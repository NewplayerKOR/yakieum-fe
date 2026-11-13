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

#### [ ] `TASK-P05-QA-01` [P1] Phase 05 다중 식약처 API·DUR 안전 경보·사전 체크 실연동 E2E 및 UI QA
- **Phase**: 05
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P05-DEV-01`, `TASK-P05-DEV-02`, `TASK-P05-DEV-03`, `TASK-P05-DEV-04`
- **목표**: 로컬 백엔드(`http://localhost:8080`) 연동 상태에서 Phase 05 신규 기능과 기존 핵심 플로우 회귀, 라이트/다크 테마·반응형 UI를 종합 검증한다.
- **완료 기준 (DoD)**:
  - `scripts/qa-live-e2e.mjs` 확장 또는 브라우저/실연동 시나리오로 `pregnantOrNursing` 토글 및 임부금기 경보, `etcOtc`(`ALL`/`ETC`/`OTC`)·`includeCanceled` 검색, `durSummary`/`warnings` 3단계 배지, `POST .../medications/dur-check`(교차 충돌·`VIEWER` 허용·유효성 에러) 검증 완료.
  - 라이트·다크 모드에서 `DANGER`/`WARNING`/`INFO` 배지 가독성 및 모바일(375px)·데스크톱(1280px+) 레이아웃 깨짐 없음 확인.
  - `npm run lint`, `npm test`, `npm run build` 및 실연동 QA 결과 기록 완료.

---

## 3. Recent Completions (최근 완료 요약)

- **`TASK-P05-DEV-04`** | 다건 처방전 DUR 일괄 사전 체크(`dur-check`) 모달 및 등록 연동 구현 | 완료일: 2026-11-14 | 최대 20건 후보 탐색·기존 약물 대조 옵션·교차 충돌 카드·상담 배너·`VIEWER` 읽기전용 및 `EDITOR` 단건/일괄 등록(`hasDangerWarning` 재확인) 구현 | 검증: `lint`(0w/0e), `test`(23 files, 63 passed), `build`, `qa:live`(14/14), Chromium 데스크톱·모바일 검증 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-04-p1-다건-처방전-dur-일괄-사전-체크dur-check-모달-및-등록-연동-플로우-구현)
- **`TASK-P05-DEV-03`** | DUR·맞춤형 3단계 경고 배지(`DANGER`/`WARNING`/`INFO`) 및 교차 충돌 UI 구현 | 완료일: 2026-11-14 | WCAG 시맨틱 토큰(`--severity-danger/warning/info-*`), `Badge` 3종, 8종 DUR 경고/출처/`conflictingItemName` 상세 카드 및 `ConsultationNoticeBanner` 구현 | 검증: `lint`, `test`(20 files, 55 passed), `build`, 라이트/다크 라이브 UI 확인 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-03-p1-dur맞춤형-3단계-경고-배지dangerwarninginfo-및-교차-충돌상담-안내-ui-구현)
- **`TASK-P05-DEV-02`** | 전문·일반의약품 통합 검색 필터(`etcOtc`/`includeCanceled`) 및 DUR 요약 상세 고도화 | 완료일: 2026-11-14 | `DrugSearchPanel`·`DrugDetailContent` 공용화, `ALL`/`ETC`/`OTC`·취소품목·페이지네이션, `PERMIT_INFO` nullable 처리 및 `durSummary`·`pnDocText`·`consultationNotice` 렌더링 | 검증: `lint`, `test`(21 files, 58 passed), `build`, 실백엔드·Chromium 확인 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-02-p1-전문일반의약품-통합-검색-필터etcotcincludecanceled페이지네이션-및-dur-요약-상세-고도화)
- **`TASK-P05-DEV-01`** | Phase 05 도메인 Enum·타입 확장 및 `Profile.pregnantOrNursing` 토글 연동 | 완료일: 2026-11-14 | `DrugDataSource`·`DrugClassificationFilter`·`WarningSeverity`·`WarningSource`·`DrugWarningType` 추가 및 `ProfileFormModal`/`ProfilesPage` 임신·수유 토글·배지·캐시 무효화 연동 | 검증: `lint`, `test`(19 files, 53 passed), `build`, 실백엔드·Chromium 확인 | [원문](archive/TASKS_PHASE_05.md#x-task-p05-dev-01-p1-phase-05-도메인-enum타입-확장-및-프로필-임신수유-토글pregnantornursing-연동)
- **`TASK-P04-DEV-05`** | 프로덕션 홈(`/`) Phase 01 개발용 스캐폴딩 카드 제거 | 완료일: 2026-11-13 | `HomePage`의 `/api/health` 카드·디자인 시스템 프리뷰·더미 모달 제거(`375px` 모바일 `/` 높이 `2831px -> 1223px`) | 검증: `lint`, `test`(19 files, 52 tests), `build`, `qa:live`(14/14), 실브라우저 UI 확인 | [원문](archive/TASKS_PHASE_04.md#x-task-p04-dev-05-p2-프로덕션-홈-phase-01-개발용-스캐폴딩-카드-제거)

---

## 4. Phase Archives (Phase별 보관 목록)

- [Phase 01 완료 보관 기록](archive/TASKS_PHASE_01.md)
- [Phase 02 완료 보관 기록](archive/TASKS_PHASE_02.md)
- [Phase 03 완료 보관 기록](archive/TASKS_PHASE_03.md)
- [Phase 04 완료 보관 기록](archive/TASKS_PHASE_04.md)
- [Phase 05 완료 보관 기록](archive/TASKS_PHASE_05.md)
