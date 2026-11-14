# 필로그 (phill-log) 백엔드 개선 권장 사항 (Backend Recommendations)

- **작성일**: 2026-11-14 (사전 계약: 2026-11-14 / 구현·QA 완료: 2026-11-14)
- **상태**: **완료 (Resolved — Phase 06 백엔드 구현 및 E2E QA 검증 완료)** — 백엔드 `TASK-P06-DEV-01`~`DEV-03` 구현 및 `TASK-P06-QA-01` E2E 회귀·PostgreSQL 무손실 마이그레이션 검증(`44개 테스트 클래스 / 200개 케이스 통과`)이 완료되어 아래 3개 권장 사항이 모두 [API_SPEC.md](API_SPEC.md) v1.2.0 기준으로 서버에 반영되었다 (`TASK-P06-PM-02` 최종 검수 완료).
  - 1절 반영: `Medication.groupName`(`VARCHAR(50)`, `""` 해제, `?groupName=` 필터), `GET .../medications/groups`, 스케줄(`medicationGroupName`)·체크리스트(`medicationGroupName`)·통계(`groupName`) 전파
  - 2절 반영: 정시·Snooze·보호자 미복용 3종 Web Push `"[그룹명 · 약품명]"` 및 동시간대 프로필+그룹 묶음(`"[그룹명 · 대표약품명 외 N건]"`, `sw.js` 호환 `intakeLogId` 유지 + `intakeLogIds`/`count`/`groupName`)
  - 3절 반영: `POST /api/v1/profiles/{profileId}/schedules/batch` (1~30건 단일 `@Transactional` 일괄 등록 및 당일 `IntakeLog` 보정)
- **참조 문서**: [API_SPEC.md](API_SPEC.md) | [FRONTEND_HANDOFF.md](FRONTEND_HANDOFF.md)

---

## 1. [백엔드 권장 · 핵심] 약물 그룹/복용 목적 모델링 (`groupName` / `MedicationGroup`)

### 배경 및 문제
- 사용자가 여러 질환의 약을 함께 복용할 때(예: 비염약 `a, b, c` / 고혈압약 `d, e, f`), 품목명만으로는 각 약물의 복용 목적이나 처방 묶음을 한눈에 구분하기 어렵다.
- 프론트엔드 `localStorage`에만 임시 그룹을 저장하면 **다른 기기**나 **공유 보호자(`CAREGIVER_EDITOR`, `VIEWER`)** 화면에 그룹 정보가 동기화되지 않는다.

### 백엔드 권장 방향
1. **엔티티·API 스키마 확장**:
   - `Medication` 생성(`POST .../medications`), 수정(`PATCH .../{medicationId}`), 조회(`GET .../medications`) 및 `IntakeLogItem` 응답에 `groupName`(예: `"비염약"`, `"고혈압약"`, 최대 50자, optional) 또는 별도 `MedicationGroup` 식별자(`groupId`, `groupName`) 추가.
   - `Statistics` (`byMedication` 등)에도 `groupName`을 포함하면 그룹별 복약 순응도 집계 확장 가능.
2. **프론트엔드 선행 대응 (Phase 06)**:
   - 백엔드 반영 전까지 로컬 임시 그룹은 두지 않고, 복약 체크리스트 카드에서 `medications` 캐시를 매핑해 `instructionsMemo`·품목구분·이미지를 함께 노출하고, 등록 폼에 목적+별칭 입력 가이드(`"비염약 · 코싹정"`)를 제공한다.

---

## 2. [백엔드 권장 · 핵심] Web Push 알림 문구 내 목적/그룹명 반영 및 동시간대 묶음 알림

### 배경 및 문제
- 복약 알림 수신 시 사용자가 알림 배너만 보고도 `"비염약(또는 무슨 목적의 약) 복용 시간입니다"`를 즉시 인지해야 한다.
- [FRONTEND_HANDOFF.md](FRONTEND_HANDOFF.md) 5.2절 규격상 Web Push의 `title`과 `body`는 **백엔드 스케줄러가 생성해 푸시 서버로 발송**하며, 프론트엔드 `public/sw.js`는 수신한 문자열을 그대로 표시한다.

### 백엔드 권장 방향
1. **알림 문구 맥락 강화 (`WebPushPayload`)**:
   - `Medication.groupName`(또는 `instructionsMemo` 요약)이 있는 경우 푸시 본문에 포함:
     - 예: `"어머니님의 [비염약 · 코싹정] 복용 시간입니다."`
2. **동시간대 다건 약물 그룹 묶음 알림 (선택)**:
   - 동일 프로필·동일 예정 시각에 여러 약물(`a, b, c`) 알림이 겹칠 때 개별 푸시 3건 대신 `"어머니님의 아침 복약 [비염약 외 2건] 복용 시간입니다."` 형태로 묶음 발송 옵션 지원.

---

## 3. [백엔드 권장 · 선택] 복수 시간대 스케줄 일괄 등록 API (`POST /api/v1/profiles/{profileId}/schedules/batch`)

### 배경 및 문제
- 1일 2~3회(예: 아침·저녁 식후 30분) 복용하는 약물은 도메인 모델상 시간대별 개별 `IntakeSchedule`로 관리된다.
- 프론트엔드 Phase 06(`TASK-P06-DEV-03`)에서는 단일 폼에서 여러 슬롯/시각을 선택해 기존 `POST .../schedules`를 다중 호출하는 방식으로 사용자 반복 입력을 해소한다.

### 백엔드 권장 방향
- 추후 **트랜잭션 원자성(일괄 성공 또는 전체 롤백)** 및 네트워크 요청 1회 축소가 필요할 경우, 배열 요청을 받는 `POST /api/v1/profiles/{profileId}/schedules/batch` 엔드포인트 추가를 권장한다.
