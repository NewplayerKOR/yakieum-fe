# Phase 05 완료 작업 보관 기록

> 보관 대상: `phil-log-front` Phase 05 DEV 완료 항목
> 기준 문서: [`TASKS.md`](../TASKS.md) · [`AGENTS.md`](../AGENTS.md)

---

### [DEV]

#### [x] `TASK-P05-DEV-01` [P1] Phase 05 도메인 Enum·타입 확장 및 프로필 임신·수유 토글(`pregnantOrNursing`) 연동
- **Phase**: 05
- **담당**: DEV
- **선행 조건**: 없음
- **완료일**: 2026-11-14
- **커밋 리비전**: `444a2f6`
- **목표**: Phase 05 백엔드 계약(`DrugDataSource`, `DrugClassificationFilter`, `WarningSeverity`, `WarningSource`, `DrugWarningType`)과 `Profile.pregnantOrNursing` 필드를 프론트엔드 타입·서비스·프로필 관리 UI 및 쿼리 무효화 규칙에 반영한다.
- **완료 기준 (DoD)**:
  - `src/types/enums.ts`에 신규 도메인 타입 5종이 추가됨.
  - `ProfileSummary` · `ProfileDetail` · `CreateProfileRequest` · `UpdateProfileRequest`에 `pregnantOrNursing`이 반영됨.
  - `ProfileFormModal`에서 `임신 또는 수유 중` 토글 생성·수정(`VIEWER`는 읽기 전용)과 프로필 카드 내 `임신·수유 중` 상태 배지 표시가 동작함.
  - 프로필 수정·전환 시 `['medications']` 및 `['drugs']` 캐시 무효화가 연동됨.
- **구현 내용 및 판단 근거**:
  - [`src/types/enums.ts`](../../../src/types/enums.ts): `DrugDataSource`, `DrugClassificationFilter`, `WarningSeverity`, `WarningSource`, `DrugWarningType` 타입 상수 및 유니온 타입을 정의했다.
  - [`src/services/profile.service.ts`](../../../src/services/profile.service.ts): `ProfileSummary`·`ProfileDetail`에 `pregnantOrNursing: boolean`, 생성/수정 요청 타입에 `pregnantOrNursing?: boolean`을 반영했다.
  - [`src/lib/profile.ts`](../../../src/lib/profile.ts): `PROFILE_DEPENDENT_QUERY_KEYS`에 `'drugs'`를 추가해 프로필 전환 시 의약품·DUR 캐시가 즉시 재조회되도록 했다.
  - [`src/pages/ProfilesPage.tsx`](../../../src/pages/ProfilesPage.tsx): `ProfileFormModal`에 `id="profile-pregnant-or-nursing"` 체크박스(`disabled={readOnly}`, `aria-describedby` 연결)를 추가하고, 프로필 카드에 `임신·수유 중` 배지를 렌더링하며 저장 시 `['medications']`·`['drugs']` 쿼리를 무효화했다.
- **검증 및 증거**:
  - [`src/pages/ProfilesPage.test.tsx`](../../../src/pages/ProfilesPage.test.tsx) 신규 테스트 및 기존 프로필 픽스처 일괄 업데이트(`src/lib/auth.test.tsx`, `src/pages/CalendarPage.test.tsx`, `src/pages/MedicationsPage.test.tsx`, `src/components/layout/ProfileSwitcher.test.tsx`, `src/App.test.tsx`, `src/components/shares/ProfileShareModal.test.tsx`).
  - 정적·테스트·빌드: `npm run lint` (0w/0e on 75 files), `npm test` (19 files, 53 passed), `npm run build` 통과.
  - 실백엔드 API 스모크(`POST /api/v1/profiles`) 및 Chromium 라이브 UI(`/profiles`) 검증 완료.
- **미실행 및 제한 사항**: 없음.

#### [x] `TASK-P05-DEV-02` [P1] 전문·일반의약품 통합 검색 필터(`etcOtc`/`includeCanceled`)·페이지네이션 및 DUR 요약 상세 고도화
- **Phase**: 05
- **담당**: DEV
- **선행 조건**: `TASK-P05-DEV-01`, `TASK-P05-DEV-03`
- **완료일**: 2026-11-14
- **커밋 리비전**: `cd4a123`
- **목표**: 의약품 통합 검색 API의 `etcOtc` 구분 필터, `includeCanceled` 토글, 페이지네이션 및 `PERMIT_INFO`/`HYBRID` nullable 필드를 반영하고, 의약품 상세 모달에서 `durSummary`·`consultationNotice`·주의사항(`pnDocText`)을 안전하게 렌더링한다.
- **완료 기준 (DoD)**:
  - `drug.service.ts`에 `DrugDurSummary`, `SearchDrugsOptions`, `DRUG_DATA_SOURCE_LABELS`, `DRUG_CLASSIFICATION_FILTER_LABELS` 및 nullable `DrugSearchItem` / 확장 `DrugDetail` 스펙이 반영됨.
  - `DrugSearchPanel`에서 검색어, `ALL`/`ETC`/`OTC` 라디오 필터, `취소·취하 품목 포함` 체크박스, `총 N건 · p / totalPages` 및 `이전`/`다음` 페이지네이션이 동작함.
  - `DrugDetailContent`가 `DrugSearchModal`과 `MedicationsPage` `[약품 정보]` 상세 모달에서 공용으로 동작하며, `durSummary`, `consultationNotice`, `pnDocText` 및 nullable 필드를 안전하게 표시함.
- **구현 내용 및 판단 근거**:
  - [`src/services/drug.service.ts`](../../../src/services/drug.service.ts): 백엔드 `@JsonInclude(NON_NULL)` 계약에 맞춰 `DrugDurSummary` 선택 필드(`efficacyGroupName`, `elderlyCautionContent`, `pregnancyTabooContent`), `DrugSearchItem`의 `drugCacheId: number | null`·`chart: string | null`·`etcOtcName`·`mainIngredient`·`dataSource`, `DrugDetail`의 `cancelName`·`pnDocText`·`durSummary`·`consultationNotice` 및 `searchDrugs(keyword, page, size, options)`를 구현했다.
  - [`src/components/medications/DrugDetailContent.tsx`](../../../src/components/medications/DrugDetailContent.tsx): `etcOtcName`, `dataSource`, `cancelName`, `mainIngredient`, `chart`, `WarningBadges`, `ConsultationNoticeBanner`, `DrugDurSummarySection`(연령·임부·노인·분할·용량·투여기간 주의 요약) 및 `pnDocText` 포함 상세 섹션을 공용 컴포넌트로 분리해 중복을 제거했다.
  - [`src/components/medications/DrugSearchPanel.tsx`](../../../src/components/medications/DrugSearchPanel.tsx) & [`src/components/medications/DrugSearchModal.tsx`](../../../src/components/medications/DrugSearchModal.tsx) & [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx): jsdom 비표준 태그 경고를 피하고 동일한 랜드마크 접근성을 유지하기 위해 `<div role="search" aria-label="의약품 통합 검색">`를 사용했고, `<fieldset>` 기반 분류 라디오 필·페이지네이션·`[약품 정보]` 상세 모달을 연동했다.
- **검증 및 증거**:
  - [`src/components/medications/DrugSearchModal.test.tsx`](../../../src/components/medications/DrugSearchModal.test.tsx) (2 tests) 및 [`src/pages/MedicationsPage.test.tsx`](../../../src/pages/MedicationsPage.test.tsx) (`[약품 정보]` 상세 조회 테스트) 검증.
  - 정적·테스트·빌드: `npm run lint` (0w/0e on 80 files), `npm test` (21 files, 58 passed), `npm run build` 통과.
  - 실백엔드 API(`GET /api/v1/drugs/search?etcOtc=OTC&includeCanceled=false`) 및 Chromium 라이브 UI(`/medications` `타이레놀`·`리피토` 검색·상세 확인) 검증 완료.
- **미실행 및 제한 사항**: 없음.

#### [x] `TASK-P05-DEV-03` [P1] DUR·맞춤형 3단계 경고 배지(`DANGER`/`WARNING`/`INFO`) 및 교차 충돌·상담 안내 UI 구현
- **Phase**: 05
- **담당**: DEV
- **선행 조건**: `TASK-P05-DEV-01`
- **완료일**: 2026-11-14
- **커밋 리비전**: `9cec2af`
- **목표**: 식약처 DUR(`CONCURRENT_TABOO`, `THERAPEUTIC_DUPLICATION`, `AGE_TABOO`, `SPLIT_CAUTION`, `DOSAGE_CAUTION`, `DURATION_CAUTION` 등)과 개인화·텍스트 경고를 `DANGER`/`WARNING`/`INFO` 3단계 심각도 배지, 출처(`DUR`/`LABEL_TEXT`/`PROFILE_MEMO`), 교차 충돌 약물 표시 및 상담 안내 배너로 시각화한다.
- **완료 기준 (DoD)**:
  - 라이트·다크 테마에서 WCAG 대비 기준을 충족하는 `--severity-danger-*`, `--severity-warning-*`, `--severity-info-*` 시맨틱 토큰과 `Badge` `danger`/`warning`/`info` 변형이 구현됨.
  - `WarningBadges`가 8종 경고 유형, 심각도 정렬(`DANGER -> WARNING -> INFO`), 출처 라벨, 충돌 약물 정보를 아이콘·텍스트로 구분해 렌더링함.
  - `ConsultationNoticeBanner`가 복용약 등록 모달, 복용 약물 카드, 의약품 상세 모달에서 일관된 의료 상담 안내를 제공함.
- **구현 내용 및 판단 근거**:
  - [`src/index.css`](../../../src/index.css) & [`src/components/ui/badge.tsx`](../../../src/components/ui/badge.tsx): 라이트/다크 모드 각각 `--severity-danger-*`, `--severity-warning-*`, `--severity-info-*` 토큰(텍스트 대비 6.88:1–11.56:1, 테두리 대비 3.56:1–6.46:1)과 `@theme inline` 매핑(`--color-danger-*`, `--color-warning-*`, `--color-info-*`) 및 `Badge` 변형 3종을 추가했다. (`ProfilesPage`의 `임신·수유 중` 배지도 `variant="info"`로 통일)
  - [`src/components/medications/ConsultationNoticeBanner.tsx`](../../../src/components/medications/ConsultationNoticeBanner.tsx): `DEFAULT_CONSULTATION_NOTICE`, `WARNING_CONSULTATION_NOTICE`, `ConsultationNoticeBanner`를 분리해 경고 유무·서버 응답 문구에 따라 톤과 내용을 일관되게 표출했다.
  - [`src/components/medications/WarningBadges.tsx`](../../../src/components/medications/WarningBadges.tsx): `WARNING_TYPE_LABELS`(8종), `WARNING_SOURCE_LABELS`(`DUR`, `LABEL_TEXT`, `PROFILE_MEMO`), `resolveWarningSeverity`, `sortWarningsBySeverity` 및 `conflictingItemName`/`conflictingMedicationId` 상세 카드 렌더링을 구현했다.
  - [`src/services/medication.service.ts`](../../../src/services/medication.service.ts), [`src/components/medications/MedicationFormModal.tsx`](../../../src/components/medications/MedicationFormModal.tsx), [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx): `MedicationDrugSummary.etcOtcName: string | null`을 반영하고 확장 경고 UI·상담 안내 배너를 통합했다.
- **검증 및 증거**:
  - [`src/components/medications/WarningBadges.test.tsx`](../../../src/components/medications/WarningBadges.test.tsx) (2 tests), [`src/lib/theme.test.tsx`](../../../src/lib/theme.test.tsx), [`src/components/schedules/ScheduleFormModal.test.tsx`](../../../src/components/schedules/ScheduleFormModal.test.tsx) 검증.
  - 정적·테스트·빌드: `npm run lint` (0w/0e on 77 files), `npm test` (20 files, 55 passed), `npm run build` 통과.
  - Chromium 라이브 UI에서 라이트·다크 테마 배지/배너 대비 및 가독성 확인 완료.
- **미실행 및 제한 사항**: 없음.

#### [x] `TASK-P05-DEV-04` [P1] 다건 처방전 DUR 일괄 사전 체크(`dur-check`) 모달 및 등록 연동 플로우 구현
- **Phase**: 05
- **담당**: DEV
- **선행 조건**: `TASK-P05-DEV-01`, `TASK-P05-DEV-02`, `TASK-P05-DEV-03`
- **완료일**: 2026-11-14
- **커밋 리비전**: `98da780`
- **목표**: 여러 약물을 최대 20건까지 조합해 기존 활성 복용 약물 및 후보 약물 간 DUR 교차 충돌·개별 주의사항을 사전 점검하고, `EDITOR` 권한 사용자는 점검 결과에서 개별 상세 등록 또는 전체 일괄 등록까지 이어갈 수 있게 한다.
- **완료 기준 (DoD)**:
  - `medication.service.ts`에 `MAX_DUR_CHECK_ITEMS = 20`, `normalizeDurCheckItemSeqs`, `checkMedicationsDur` 및 DUR 요청/응답 타입이 구현됨.
  - `PrescriptionDurCheckModal`이 통합 검색(`DrugSearchPanel`)으로 최대 20건 중복 없는 후보 추가, `includeActiveMedications` 토글, 상단 `ConsultationNoticeBanner`, 중복 제거된 교차 충돌 요약(기존 복용 약물 vs 동시 점검 약물 구분), 후보 이미지가 매핑된 품목별 경고 목록을 제공함.
  - `VIEWER`는 `처방전 DUR 사전 점검` 버튼을 열어 조회 전용 결과를 확인할 수 있고 등록 버튼은 노출되지 않으며, `EDITOR`는 단건 상세 등록 및 일괄 등록(`hasDangerWarning` 시 확인 경고 포함)을 수행할 수 있음.
- **구현 내용 및 판단 근거**:
  - [`src/services/medication.service.ts`](../../../src/services/medication.service.ts): `DurCheckRequest`, `DurConflictItem`, `DurCheckDrugItem`, `DurCheckResponse`, `normalizeDurCheckItemSeqs`(trim·중복 제거·빈 값 제외·최대 20건 검증) 및 `POST /v1/profiles/{profileId}/medications/dur-check` 호출 함수를 구현했다.
  - [`src/components/medications/PrescriptionDurCheckModal.tsx`](../../../src/components/medications/PrescriptionDurCheckModal.tsx): `<Dialog>` 내부 `{open && ...}` 조건부 렌더링을 `DrugSearchModal`과 함께 적용해 닫힌 모달이 `DrugSearchPanel` 폼 요소·버튼을 DOM에 중복 노출하지 않도록 정리했다. 후보 추가 시 `itemImage`를 보존해 DUR 결과 `warnings` 품목 카드에 매핑하며, 교차 충돌 카드에 대상(`기존 복용 약물과 충돌` vs `동시 점검 약물 간 충돌`)을 명확히 구분했다.
  - [`src/pages/MedicationsPage.tsx`](../../../src/pages/MedicationsPage.tsx): `VIEWER` 포함 전체 프로필 멤버가 `처방전 DUR 사전 점검` 버튼에 접근하도록 배치하고 `VIEWER` 안내 문구를 정비했으며, 점검 모달에서의 일괄/상세 등록과 `MedicationsPage` 등록 플로우를 연결했다.
- **검증 및 증거**:
  - [`src/services/medication.service.test.ts`](../../../src/services/medication.service.test.ts) (2 tests), [`src/components/medications/PrescriptionDurCheckModal.test.tsx`](../../../src/components/medications/PrescriptionDurCheckModal.test.tsx) (3 tests), [`src/pages/MedicationsPage.test.tsx`](../../../src/pages/MedicationsPage.test.tsx) 검증.
  - 정적·테스트·빌드: `npm run lint` (0w/0e on 83 files), `npm test` (23 files, 63 passed), `npm run build` 통과(`dist/assets/index-BHHquMrG.js` 687.47 kB).
  - 실백엔드 API 스모크(`POST /api/v1/profiles/{id}/medications/dur-check`) 및 `npm run qa:live` (14/14 통과), Chromium 데스크톱(1280×800)·모바일(375×812) 라이트/다크 라이브 검증(콘솔/페이지/5xx 에러 0건) 완료.
- **미실행 및 제한 사항**: `TASK-P05-QA-01`(Phase 05 통합 테스트/QA 검증)은 QA 담당 미착수 상태로 남아 있음. 모바일 375px 폭 모달의 후보 검색 리스트 카드 내 배지 밀집 영역은 기능 차단 없는 시각 참고 사항으로 추후 다듬기 가능.

---

### [QA / DevOps]

#### [x] `TASK-P05-QA-01` [P1] Phase 05 다중 식약처 API·DUR 안전 경보·사전 체크 실연동 E2E 및 UI QA
- **Phase**: 05
- **담당**: QA / DevOps
- **선행 조건**: `TASK-P05-DEV-01`, `TASK-P05-DEV-02`, `TASK-P05-DEV-03`, `TASK-P05-DEV-04`
- **완료일**: 2026-11-14
- **커밋 리비전**: `4b9668e` (QA 스크립트 [`scripts/qa-live-e2e.mjs`](../../../scripts/qa-live-e2e.mjs) 확장 포함)
- **목표**: 로컬 백엔드(`http://localhost:8080`) 연동 상태에서 Phase 05 신규 기능과 기존 핵심 플로우 회귀, 라이트/다크 테마·반응형 UI를 종합 검증한다.
- **완료 기준 (DoD)**:
  - `scripts/qa-live-e2e.mjs` 확장 또는 브라우저/실연동 시나리오로 `pregnantOrNursing` 토글 및 임부금기 경보, `etcOtc`(`ALL`/`ETC`/`OTC`)·`includeCanceled` 검색, `durSummary`/`warnings` 3단계 배지, `POST .../medications/dur-check`(교차 충돌·`VIEWER` 허용·유효성 에러) 검증 완료.
  - 라이트·다크 모드에서 `DANGER`/`WARNING`/`INFO` 배지 가독성 및 모바일(375px)·데스크톱(1280px+) 레이아웃 깨짐 없음 확인.
  - `npm run lint`, `npm test`, `npm run build` 및 실연동 QA 결과 기록 완료.
- **실행 범위 및 결과**:
  - **실백엔드 API E2E (`npm run qa:live` — [`scripts/qa-live-e2e.mjs`](../../../scripts/qa-live-e2e.mjs))**: 17개 시나리오 **17/17 PASS** (0 failed).
    - 기존 01~13 + 17 회귀(헬스체크, 회원가입/쿠키, 중복/오류 차단, 401→Refresh 회전→재시도, 고령자 프로필·스케줄·복약 체크·Snooze 3회/4회 차단, `CAREGIVER_EDITOR`/`VIEWER` 권한, 캘린더·통계·Push 구독·로그아웃 차단) 전수 통과.
    - `14.` `pregnantOrNursing` 생성(`false`)·수정(`true`) 토글 및 `197700120`(부루펜정200mg) `PREGNANCY_CONTRAINDICATION:DANGER:DUR` + `DOSAGE_LIMIT:INFO:DUR`, `199001012`(보령아스트릭스캡슐100mg) `SPLIT_CAUTION:WARNING:DUR` 3단계 심각도 검증 통과.
    - `15.` `etcOtc`(`ALL`/`ETC`/`OTC`)·`includeCanceled` 통합 검색 및 `durSummary`(`hasPregnancyTaboo`/`hasElderlyCaution`)·`consultationNotice` 상세 검증 통과.
    - `16.` `POST .../medications/dur-check` 동시 점검 효능군 중복(`EFFICACY_DUPLICATION`, `200410090`+`200210097`, `existingMedication: false`), 기존 활성 약물 교차 충돌(`existingMedication: true`), `VIEWER` 호출(`200 OK`), 0건/21건 초과(`400 COMMON_INVALID_INPUT`) 검증 통과.
  - **실브라우저(Chromium) 라이트/다크·반응형·역할 UI QA**: `http://localhost:5173` 실연동 환경에서 데스크톱(`1280x900`) 및 모바일(`375x812`) 전 항목 **PASS** (콘솔 에러·미처리 예외·5xx 응답 각 0건).
    - `OWNER`: `/profiles` `임신·수유 중` 토글 및 배지 즉시 반영 확인, `/medications` 통합 검색(`OTC`·`취소·취하 품목 포함`), `DANGER`/`WARNING`/`INFO` 배지·`ConsultationNoticeBanner` 라이트/다크 가독성 확인, `PrescriptionDurCheckModal`에서 `리피토정10밀리그램`·`크레스토정10밀리그램` `EFFICACY_DUPLICATION` 교차 충돌 카드 확인.
    - `VIEWER`: `/medications`에서 등록 버튼 미노출·안내 배너 확인, `처방전 DUR 사전 점검` 버튼 활성화 및 `dur-check` 실행 후 결과(교차 충돌·품목 경고) 조회 전용 렌더링(`전체 일괄 등록`/`상세 등록` 버튼 0개) 확인.
    - 반응형(`375x812` 라이트/다크): `/`, `/medications`, `/profiles`, `/calendar`, `/settings`, `DrugSearchModal`, `PrescriptionDurCheckModal` 가로 넘침 없음(`scrollWidth <= innerWidth`).
- **미실행 및 제한 사항**:
  - `TASK-P04-QA-01`/`02`에서 이미 명시한 비가용 외부 연동(실 OAuth2 소셜 로그인 왕복, 실 `VITE_VAPID_PUBLIC_KEY` Push 수신, `axe-core` 자동 스캔)은 본 Phase 05 회귀 범위에서 제외.
  - 발견된 신규 기능·UI 결함 없음 (`[DEV]` 백로그 추가 등록 불필요).
