# Phase 02 Completed Tasks Archive

## [x] `TASK-P02-DEV-01` [P1] 다중 프로필 관리 및 상단 프로필 스위처 구현
- **Phase**: 02
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P01-DEV-04`
- **목표**: 본인(`SELF`)·부모님·자녀 등 다중 프로필 생성/조회/수정/삭제와 앱 전반에서 복약 대상을 전환하는 프로필 스위처를 구현한다.
- **완료 기준 (DoD)**:
  - `POST/GET/PATCH/DELETE /api/v1/profiles` 및 상세 조회 연동(`SELF` 프로필 삭제 불가 처리 포함).
  - 생활 시간대 슬롯(`morningSlotTime`, `lunchSlotTime`, `dinnerSlotTime`, `bedtimeSlotTime`) 및 `missedThresholdMinutes` 설정 UI 구현.
  - 상단 프로필 스위처 전환 시 현재 선택 프로필 상태와 하위 쿼리 캐시(`TanStack Query`)가 일관되게 동기화됨.
- **진행 결과 및 주요 구현**:
  - `src/services/profile.service.ts`: 다중 프로필 목록/상세/생성/수정/삭제 API 및 시간 포맷 정규화 유틸 구현
  - `src/lib/profile.ts`: `useProfileContext` 훅으로 `activeProfileId` 보정 및 프로필 전환 시 하위 프로필 의존 쿼리(`profile`, `medications`, `schedules`, `intake-logs`, `statistics`, `shares`) 일괄 무효화
  - `src/components/layout/ProfileSwitcher.tsx`, `src/components/layout/AppShell.tsx`: 상단 헤더 프로필 스위처 통합
  - `src/pages/ProfilesPage.tsx`: 프로필 목록, 생성/수정 모달(생활 시간대 슬롯 + `missedThresholdMinutes`), `VIEWER` 읽기 전용 제어, `SELF` 프로필 삭제 방지 및 삭제 확인 모달 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 42 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run`): 11 test files, 22 tests passed (0 failed, 0 skipped; `ProfileSwitcher.test.tsx`, `ProfilesPage.test.tsx` 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2389 modules, 타입 검사 및 번들 생성 성공 (228ms)
- **미실행 사항 및 제한**:
  - 실제 백엔드 다중 프로필 생성/전환 E2E 검증은 `TASK-P04-QA-01`에서 수행 예정

---

## [x] `TASK-P02-DEV-02` [P1] 의약품 검색(e약은요)·수기 등록·맞춤형 주의 배지 UI 구현
- **Phase**: 02
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P02-DEV-01`
- **목표**: 식약처 e약은요 의약품 검색, 수기 약물/영양제 등록·수정·비활성화, 연령·알레르기 기반 주의 배지(`warnings`) 및 잔여 수량 부족 경고(`lowStockWarning`)를 구현한다.
- **완료 기준 (DoD)**:
  - `GET /api/v1/drugs/search`, `GET /api/v1/drugs/{itemSeq}?profileId=...` 연동 및 낱알 이미지·효능·용법·주의사항·상호작용 상세 뷰 구현.
  - `POST/GET/PATCH/DELETE /api/v1/profiles/{profileId}/medications` 연동(`itemSeq` 없는 수기 등록 지원).
  - 프로필 맞춤형 `warnings`(소아/고령/알레르기) 상단 강조 배지 및 `lowStockWarning` 경고 표시 구현.
- **진행 결과 및 주요 구현**:
  - `src/services/drug.service.ts`, `src/services/medication.service.ts`: e약은요 검색/상세(`profileId` 포함) 및 프로필별 복용 약물 CRUD(Soft Delete 포함) 서비스 구현
  - `src/components/medications/WarningBadges.tsx`: 맞춤형 `warnings`(소아/고령/알레르기) 및 `lowStockWarning`(3회분 이하) 경고 배지 컴포넌트 구현
  - `src/components/medications/DrugSearchModal.tsx`, `MedicationFormModal.tsx`: 의약품 검색·상세 확인(낱알 이미지, 효능/용법/경고/주의사항/상호작용/부작용/보관법) 및 검색 연동/수기 약물 등록·수정 모달 구현
  - `src/pages/MedicationsPage.tsx`, `src/App.tsx`: 약물 목록, 검색/수기 등록, 수정, 비활성화 및 `VIEWER` 권한 버튼 제어 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 49 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run`): 12 test files, 25 tests passed (0 failed, 0 skipped; `MedicationsPage.test.tsx` 3건 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2395 modules, 타입 검사 및 번들 생성 성공 (232ms)
- **미실행 사항 및 제한**:
  - 실제 식약처 OpenAPI 연동 및 E2E 확인은 `TASK-P04-QA-01`에서 수행 예정


---

## [x] `TASK-P02-DEV-03` [P1] 하이브리드 복약 스케줄 관리 구현
- **Phase**: 02
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P02-DEV-02`
- **목표**: `TIME_SLOT`(생활 슬롯 + 식전/식후 오프셋), `EXACT_TIME`(절대 시각), `INTERVAL_HOURS`(시간 간격) 3가지 복약 스케줄 등록·조회·수정·삭제를 구현한다.
- **완료 기준 (DoD)**:
  - `POST/GET/PATCH/DELETE /api/v1/profiles/{profileId}/schedules` 연동.
  - 스케줄 유형별 조건부 입력 폼 및 `SCHEDULE_INVALID_CONFIG` 검증 방어 구현.
  - 스케줄 변경 후 당일 복약 체크리스트(`intake-logs`) 캐시 무효화 및 즉시 갱신 확인.
- **진행 결과 및 주요 구현**:
  - `src/services/schedule.service.ts`: 하이브리드 스케줄 목록/등록/수정/삭제(비활성화) API 클라이언트 및 요일/유형/슬롯/식전후 라벨 정의
  - `src/components/schedules/ScheduleFormModal.tsx`: `React Hook Form` + `Zod(superRefine)` 기반 유형별 조건부 입력 폼 및 `SCHEDULE_INVALID_CONFIG` 사전 방어 검증, 저장 시 `['schedules', profileId]` 및 `['intake-logs', profileId]` 캐시 동시 무효화 구현
  - `src/components/schedules/ScheduleSection.tsx`, `src/pages/MedicationsPage.tsx`: 복용 약물 화면 내 스케줄 목록/추가/수정/비활성화 섹션 통합, `VIEWER` 읽기 전용 제어 및 삭제 시 `intake-logs` 캐시 무효화 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 53 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run`): 13 test files, 28 tests passed (0 failed, 0 skipped; `ScheduleFormModal.test.tsx` 3건 및 `MedicationsPage.test.tsx` 3건 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2398 modules, 타입 검사 및 번들 생성 성공 (234ms)
- **미실행 사항 및 제한**:
  - 실제 백엔드 스케줄 기반 당일 `intake-logs` 생성 및 알림 푸시 연동 E2E 검증은 `TASK-P02-DEV-04` 및 `TASK-P04-QA-01`에서 수행 예정


---

## [x] `TASK-P02-DEV-04` [P1] 오늘의 복약 대시보드·원터치 체크·다시 알림(Snooze) 구현
- **Phase**: 02
- **담당**: DEV
- **완료일**: 2026-11-13
- **선행 조건**: `TASK-P02-DEV-03`
- **목표**: 홈 화면에서 오늘의 복약 카드를 시간순으로 확인하고 원터치 복약 체크(`TAKEN`/`SKIPPED`/`PENDING` 롤백) 및 다시 알림(`SNOOZED`)을 처리한다.
- **완료 기준 (DoD)**:
  - `GET /api/v1/profiles/{profileId}/intake-logs`, `PATCH .../status`, `POST .../snooze` 연동.
  - '한 카드 한 행동' 원칙에 따라 `[먹었어요]` 주 버튼(48px+)과 `[나중에(10분/30분)]`, `[건너뛰기]` 보조 액션을 명확히 구분하고, `snoozeCount >= 3` 제한 및 `PENDING` 롤백(잔여 수량 복원 반영) 지원.
  - `checkedByUserName` 표시로 공동 간병 시 누가 복약 체크했는지 확인 가능.
- **진행 결과 및 주요 구현**:
  - `src/services/intake.service.ts`: 일자별 복약 체크리스트 조회, 복약 상태 변경(`TAKEN`/`SKIPPED`/`PENDING`), 다시 알림(`10분`/`30분`) API 클라이언트 및 날짜·시각 포맷 유틸 구현
  - `src/components/intake/TodayIntakeSection.tsx`, `src/App.tsx`: 홈 화면 오늘의 복약 요약/체크리스트 통합, 시간순 정렬 카드, 48px+ `[먹었어요]` 주 버튼 및 `[10분 후]`/`[30분 후]`/`[건너뛰기]`/`[복용 취소]` 보조 액션, `snoozeCount >= 3` 한도 제어, `checkedByUserName` 공동 간병 체크 표시 및 상태 변경 시 `intake-logs`·`medications`·`statistics` 캐시 무효화 구현
- **검증 명령 및 결과**:
  - `npm run lint` (`oxlint .`): 56 files, 0 warnings, 0 errors 통과
  - `npm test` (`vitest run --run`): 14 test files, 31 tests passed (0 failed, 0 skipped; `TodayIntakeSection.test.tsx` 3건 및 `App.test.tsx` 2건 포함)
  - `npm run build` (`tsc --noEmit && vite build`): 2400 modules, 타입 검사 및 번들 생성 성공 (224ms)
- **미실행 사항 및 제한**:
  - 실제 백엔드 On-Demand `IntakeLog` 보정 및 다중 기기 공동 간병 E2E 검증은 `TASK-P04-QA-01`에서 수행 예정