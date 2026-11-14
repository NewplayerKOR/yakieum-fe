# 필로그 (phill-log) 프론트엔드 연동 및 기능 가이드 (Frontend Handoff)

- **문서 버전**: v1.2.0 (Phase 06 약물 그룹화 · 그룹/묶음 Web Push · 일괄 스케줄 등록 포함)
- **작성일**: 2026-11-14
- **API 계약 명세**: [API_SPEC.md](API_SPEC.md)
- **대상 클라이언트**: PWA 기반 반응형 웹 (데스크톱/모바일 Web Push 지원)

> **[구현 상태 안내]**: Phase 01~06 전체 **39개 백엔드 API**(`Medication.groupName` 등록/수정/필터/전파, `GET .../medications/groups`, `POST .../schedules/batch`, 3종 Web Push 그룹/묶음 발송 및 Phase 05 다중 식약처 API · DUR 통합 검색/상세 · `dur-check` 포함)는 백엔드 구현(`TASK-P06-DEV-01`~`DEV-03`) 및 E2E QA 회귀 검증(`TASK-P06-QA-01`, 전체 44개 클래스 / 200개 테스트 통과 및 PostgreSQL 무손실 마이그레이션 확인)이 완료되어 서버에 반영된 상태다.

---

## 1. 프로젝트 개요 및 핵심 페르소나

**필로그(phill-log)**는 복약 여부를 혼동하기 쉬운 현대인, 만성질환자, 영유아 부모 및 고령자 간병인을 위한 **복용 알림, 원터치 복약 체크, 다중 프로필 관리 및 의약품 정보 서비스**다.

### 주요 타깃 사용자 (Personas)
1. **만성질환자 및 일반 복용자**: 규칙적인 복용이 필요하나 복약 여부를 헷갈려 중복 복용 또는 누락을 겪는 사용자.
2. **영유아 부모**: 아이의 감기·처방약을 시간대별로 복용시키고, 부부 등 보호자가 실시간으로 복약 완료 여부를 공동 확인하려는 사용자.
3. **고령자 간병인 및 자녀**: 스마트폰 조작이 익숙하지 않은 부모님의 복약 여부를 원격으로 관리하고, 미복용 시 케어 알림을 받고자 하는 보호자.

---

## 2. 백엔드 제공 핵심 기능 및 UX 플로우

백엔드(`phill-log-back`)는 Phase 01~06 전체 기능(총 39개 REST API)과 통합 E2E 회귀 검증을 완료한 상태다. 프론트엔드 화면 설계 시 아래 도메인 플로우를 기준으로 API를 연동한다.

### 2.1 온보딩 및 인증 (`Auth` / `User`)
- **기본 본인 프로필 자동 생성**: 이메일 회원가입(`POST /api/v1/auth/signup`) 또는 최초 소셜 로그인(`POST /api/v1/auth/oauth2/{provider}`) 성공 시, 별도 프로필 생성 API를 호출하지 않아도 기본 본인(`relationship = SELF`) 프로필이 자동 생성되어 `defaultProfileId`로 반환된다.
- **내 정보 및 전체 알림 설정**: `GET / PATCH /api/v1/users/me`로 이름, 전체 Web Push 수신 여부(`pushEnabled`), 타임존(`timezone`)을 관리한다.

### 2.2 다중 프로필 및 보호자 공동 관리 (`Profile` / `ProfileShare`)
- **계정 없는 피보호자 등록**: 영유아나 고령 어르신은 별도 회원가입 없이 `POST /api/v1/profiles`로 프로필을 생성해 관리한다.
- **생활 시간대 슬롯 및 미복용 기준 설정**: 프로필별로 `morningSlotTime`(기본 `08:00`), `lunchSlotTime`(`12:30`), `dinnerSlotTime`(`18:30`), `bedtimeSlotTime`(`22:30`)과 미복용 판정 유예 시간 `missedThresholdMinutes`(기본 `120`분)를 설정한다.
- **임신·수유 여부 토글 (`pregnantOrNursing`, Phase 05 신규)**: 프로필 등록/수정 시 `pregnantOrNursing`(`boolean`, 기본 `false`)을 선택 입력받아, 해당 프로필에서 DUR 임부금기 의약품 조회·등록 시 `DANGER` 금기 경보를 정밀 표시한다.
- **초대 코드 공유 및 역할 기반 UI 제어**:
  - 소유자(`OWNER`)가 `POST /api/v1/profiles/{profileId}/shares/invite`로 초대 코드(`PL-XXXX-XXXX` 형식)를 발급하면, 다른 보호자가 `POST /api/v1/profiles/shares/accept`로 수락한다.
  - 목록/상세 조회 시 내려오는 `myRole` 값에 따라 프론트엔드 UI 버튼을 제어한다:
    - `OWNER`: 모든 조회·수정·삭제·공유 관리 가능 (단, 기본 `SELF` 프로필은 삭제 불가)
    - `CAREGIVER_EDITOR`: 조회, 복약 체크, 약물/스케줄 등록·수정·삭제 가능 (프로필 삭제 및 공유 관리 불가)
    - `VIEWER`: 조회, 다건 DUR 사전 점검 및 미복용 알림 수신만 가능 (쓰기 API 호출 시 `403 PROFILE_ACCESS_DENIED` 반환 → 수정/체크 버튼 비활성화 권장)

### 2.3 의약품 검색, 맞춤형 DUR 안전 경보 및 사전 체크 (`Drug` / `Medication`)
- **전문의약품·일반의약품 통합 검색 (`GET /api/v1/drugs/search`)**:
  - 식약처 **의약품 제품 허가정보(`DrugPrdtPrmsnInfoService08`)**와 **`e약은요`**를 결합해 **병원 처방 전문의약품(Rx)과 일반의약품(OTC) 전체**를 검색(`etcOtc`: `ALL`/`ETC`/`OTC` 필터, `includeCanceled` 지원, Redis 6시간 캐시)하고 효능·용법·성상(`chart`)·주성분(`mainIngredient`)·낱알 이미지를 제공한다.
  - 아직 로컬 DB에 상세 동기화되지 않은 허가목록 신규 검색 항목은 `drugCacheId: null`, `chart: null`, `dataSource: "PERMIT_INFO"`로 반환될 수 있으므로 프론트엔드 검색 아이템 타입에서 `drugCacheId`와 `chart`는 `null` 허용으로 처리한다.
- **수기 약물/영양제 등록 지원**: `POST /api/v1/profiles/{profileId}/medications` 요청 시 공공데이터 `itemSeq` 없이 `displayName`, `dosageAmount`, `dosageUnit`만으로도 등록 가능하다.
- **약물 그룹화 및 다중 기기 동기화 (`groupName`, Phase 06 신규)**:
  - 등록/수정 시 `groupName`(최대 50자, optional; 예: `"비염약"`, `"고혈압약"`)을 지정할 수 있으며, `PATCH .../medications/{medicationId}`에서 빈 문자열(`""`) 또는 공백을 보내면 그룹이 `null`로 해제된다(`null`/생략 시 기존 값 유지).
  - `GET .../medications?groupName=...` 필터 조회(빈 문자열 `""` 또는 공백 전달 시 미분류 약물 필터; 필터 적용 시에도 `warnings` 교차 검증은 프로필 전체 활성 약물 기준 유지)와 `GET .../medications/groups?activeOnly=...` (고유 그룹명 목록 자동완성/필터 칩용)가 제공되며, 스케줄(`medicationGroupName`)·일간 체크리스트(`medicationGroupName`)·순응도 통계(`groupName`) 응답에도 함께 전파된다.
- **프로필 맞춤형 안전·DUR 주의 배지(`warnings`) & `durSummary`**:
  - 의약품 상세 조회(`GET /api/v1/drugs/{itemSeq}?profileId=...`) 및 복용 약물 등록/목록/상세/수정 응답의 `warnings`는 프로필의 생년월일(`CHILD` / `SENIOR`), `pregnantOrNursing`, `allergyMemo`뿐 아니라 DUR 8종(특정연령대금기, 노인주의, 임부금기, 서방정분할주의, 용량/기간주의)과 **현재 프로필의 활성 약물과의 병용금기(`CONCOMITANT_CONTRAINDICATION`)·효능군중복(`EFFICACY_DUPLICATION`)**까지 포함한다.
  - `durSummary`는 DUR 정보가 없을 때 `null`이며, 객체 내부 문자열 필드(`efficacyGroupName`, `elderlyCautionContent`, `pregnancyTabooContent`)도 `@JsonInclude(NON_NULL)` 적용으로 키 자체가 생략될 수 있으므로 optional로 다룬다.
  - `severity`(`DANGER` 빨간색 / `WARNING` 주황색 / `INFO` 파란색)에 맞춰 UI 상단에 경고 배지를 강조 표시하며, **모든 경고 문구 및 `consultationNotice`에 포함된 담당 의사·약사 상담 권고 안내**를 사용자에게 반드시 노출한다.
- **다건 처방전 일괄 사전 체크 (`POST /api/v1/profiles/{profileId}/medications/dur-check`, Phase 05 신규)**:
  - 처방전 약물을 여러 개 한꺼번에 등록하기 직전 `itemSeqs`(최대 20건, 중복 자동 제거) 배열을 전송해 **신규 약물 간 충돌 + 기존 복용 약물과의 충돌**을 미리 점검한다.
  - 상단 안내 배너는 `consultationNotice`(경고 감지 여부에 따라 서버가 2종 문구 자동 분기 반환)를 그대로 노출하고, 교차 충돌 요약 카드는 중복 제거된 `conflicts` 배열(`existingMedication` 구분)로, 약품별 상세 배지는 `items[i].warnings`로 분리 렌더링한다(`hasDangerWarning == true` 시 확인 모달 권장; `items[i]`에는 `drugCacheId`·`itemImageUrl`이 없으므로 이미지가 필요하면 검색/상세 상태와 매핑).
- **잔여 수량 부족 경고(`lowStockWarning`)**: `remainingQuantity <= dosageAmount * 3` (잔여 3회분 이하)일 때 `lowStockWarning: true`가 반환된다.

### 2.4 하이브리드 복약 스케줄링 (`IntakeSchedule`)
- **3가지 스케줄 유형 지원**:
  1. `TIME_SLOT`: `timeSlot`(`MORNING` | `LUNCH` | `DINNER` | `BEDTIME`) + `mealTiming`(`BEFORE_MEAL` -30분, `AFTER_MEAL` +30분, `WITH_MEAL`/`EMPTY_STOMACH`/`ANYTIME` 0분) 조합으로 `plannedTime` 자동 산출 (`customPlannedTime` 전달 시 사용자 시각 우선).
  2. `EXACT_TIME`: `customPlannedTime`(`HH:mm`)을 그대로 사용.
  3. `INTERVAL_HOURS`: 초회 시각(`customPlannedTime`)과 간격(`intervalHours`) 지정.
- **당일 로그 즉시 동기화**: 스케줄 등록·수정·비활성화 시 당일 유효 스케줄에 대한 `IntakeLog`가 백엔드에서 자동 보정·갱신·정리된다.
- **복수 시간대·다건 일괄 등록 (`POST /api/v1/profiles/{profileId}/schedules/batch`, Phase 06 신규)**:
  - `schedules` 배열(`1`~`30`건)을 단일 `@Transactional`로 원자적 일괄 등록(1건이라도 오류 시 전체 롤백, 전체 성공 시 당일 `IntakeLog` 일괄 보정)한다. 기존 `POST .../schedules` 단건 계약도 그대로 유지된다.

### 2.5 일일 복약 체크, 다시 알림(Snooze) 및 통계 (`IntakeLog` / `Statistics`)
- **원터치 3단계 상태 전이 (`PATCH /api/v1/profiles/{profileId}/intake-logs/{logId}/status`)**:
  - `TAKEN`: 복용 완료 처리 및 `Medication.remainingQuantity` 자동 차감.
  - `SKIPPED`: 의도적 건너뜀.
  - `PENDING`: 실수로 체크한 `TAKEN` 취소(롤백) 시 사용하며, 차감되었던 잔여 수량이 자동 복원된다.
- **다시 알림(Snooze) (`POST .../snooze`)**: `10`분 또는 `30`분 후 재알림 설정 (최대 `3`회 제한, 초과 시 `400 INTAKE_SNOOZE_LIMIT_EXCEEDED`).
- **미복용(`MISSED`) 자동 판정 및 보호자 알림**: 예정 시각으로부터 `missedThresholdMinutes`가 경과할 때까지 `PENDING` 또는 `SNOOZED` 상태면 백엔드 스케줄러가 `MISSED`로 전환하고, `receiveMissedAlert = true`인 공유 보호자에게 Web Push 케어 알림을 발송한다.
- **월간 캘린더 & 순응도 통계**: `GET .../intake-logs/calendar`의 `dailyBadge`(`ALL_TAKEN`, `PARTIAL`, `HAS_MISSED`, `NONE`)로 달력 마커를 렌더링하고, `GET .../statistics/adherence`로 전체 및 약물별 순응도(`adherenceRate`)를 시각화한다.

---

## 3. 프론트엔드 필수 Enum 및 상태 값 레퍼런스

| 구분 | Enum 이름 | 허용 값 (Exact String) |
|---|---|---|
| **인증 제공자** | `AuthProvider` | `LOCAL`, `KAKAO`, `GOOGLE` |
| **프로필 관계** | `RelationshipType` | `SELF`, `PARENT`, `CHILD`, `SPOUSE`, `PATIENT`, `OTHER` |
| **성별** | `Gender` | `MALE`, `FEMALE`, `OTHER` |
| **공유 권한** | `ShareRole` | `CAREGIVER_EDITOR`, `VIEWER` |
| **공유 상태** | `ShareStatus` | `PENDING`, `ACCEPTED`, `REVOKED` |
| **복용 단위** | `DosageUnit` | `TABLET`, `CAPSULE`, `PACKET`, `ML`, `DROP`, `PUFF`, `PATCH`, `OTHER` |
| **스케줄 유형** | `ScheduleType` | `TIME_SLOT`, `EXACT_TIME`, `INTERVAL_HOURS` |
| **생활 슬롯** | `TimeSlot` | `MORNING`, `LUNCH`, `DINNER`, `BEDTIME` |
| **식전/식후** | `MealTiming` | `BEFORE_MEAL`, `AFTER_MEAL`, `WITH_MEAL`, `EMPTY_STOMACH`, `ANYTIME` |
| **복약 상태** | `IntakeStatus` | `PENDING`, `SNOOZED`, `TAKEN`, `SKIPPED`, `MISSED` |
| **달력 배지** | `DailyCalendarBadge` | `ALL_TAKEN`, `PARTIAL`, `HAS_MISSED`, `NONE` |
| **약물 출처** | `DrugDataSource` | `EASY_DRUG`, `PERMIT_INFO`, `HYBRID` |
| **약물 구분 필터** | `DrugClassificationFilter` | `ALL`, `ETC`, `OTC` |
| **경고 심각도** | `WarningSeverity` | `DANGER`, `WARNING`, `INFO` |
| **경고 출처** | `WarningSource` | `DUR`, `LABEL_TEXT`, `PROFILE_MEMO` |
| **경고 유형** | `DrugWarningType` | `AGE_CAUTION`, `ALLERGY_CONTRAINDICATION`, `PREGNANCY_CONTRAINDICATION`, `CONCOMITANT_CONTRAINDICATION`, `EFFICACY_DUPLICATION`, `SPLIT_CAUTION`, `DOSAGE_LIMIT`, `DURATION_LIMIT` |

---

## 4. 인증·토큰·OAuth2 연동 가이드

### 4.1 Access Token & Refresh Token(HttpOnly 쿠키) 처리
- **Access Token**: 로그인/회원가입/재발급 응답 JSON의 `data.accessToken`을 프론트엔드 메모리(또는 상태 저장소)에 보관하고, 모든 인증 API 요청 시 `Authorization: Bearer <accessToken>` 헤더에 실어 보낸다.
- **Refresh Token 쿠키**: 백엔드(`RefreshTokenCookieProvider`)는 `refresh_token`을 **`HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth`** 쿠키로 발급한다.
  - 따라서 로그인, 회원가입, OAuth2 로그인, 토큰 재발급(`/api/v1/auth/refresh`), 로그아웃(`/api/v1/auth/logout`) 요청 시 HTTP 클라이언트에 반드시 **`credentials: 'include'`** (Axios의 경우 **`withCredentials: true`**)를 설정해야 브라우저가 쿠키를 저장·전송한다.
- **토큰 만료 자동 재발급 패턴**:
  1. 일반 API 호출 시 `401` (`code: "AUTH_UNAUTHORIZED"`) 응답 수신.
  2. `POST /api/v1/auth/refresh` (`withCredentials: true`) 호출 → 새 `accessToken` 획득 및 기존 실패 요청 재시도.
  3. 재발급마저 `401` (`AUTH_REFRESH_TOKEN_EXPIRED`)로 실패하면 로그인 페이지로 이동.

### 4.2 카카오/구글 OAuth2 소셜 로그인 흐름
1. 프론트엔드가 카카오/구글 OAuth2 인증 URL로 리다이렉트하여 인가 코드(`code`)를 수신한다.
2. 콜백 페이지에서 백엔드 `POST /api/v1/auth/oauth2/{provider}` (`kakao` 또는 `google`)로 `{ "authorizationCode": "...", "redirectUri": "..." }`를 전송한다 (`withCredentials: true` 필수).
3. 백엔드가 자체 JWT(`accessToken` 바디 + `refresh_token` 쿠키)와 `isNewUser`, `defaultProfileId`를 반환한다.

---

## 5. PWA Web Push 및 Service Worker 페이로드 규격

### 5.1 구독 등록 및 해제
- 브라우저 `PushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`로 획득한 구독 객체(`endpoint`, `keys.p256dh`, `keys.auth`)를 로그인 상태에서 `POST /api/v1/notifications/subscriptions`로 전송한다.
- 로그아웃 또는 알림 OFF 시 `DELETE /api/v1/notifications/subscriptions`를 호출해 구독을 비활성화한다.

### 5.2 백엔드 발송 Push Payload 구조 (`WebPushPayload`)
백엔드는 `push` 이벤트로 아래 JSON 문자열을 전송한다. Service Worker(`sw.js`)의 `push` 및 `notificationclick` 핸들러에서 이 구조를 파싱해 사용한다.

```json
{
  "title": "복약 시간 알림",
  "body": "어머니님의 [비염약 · 코싹정 외 2건] 복용 시간입니다.",
  "url": "/profiles/12/intake-logs",
  "tag": "intake-reminder-group-1001",
  "data": {
    "type": "INTAKE_REMINDER",
    "profileId": 12,
    "intakeLogId": 1001,
    "intakeLogIds": [1001, 1002, 1003],
    "count": 3,
    "groupName": "비염약"
  }
}
```
- **(Phase 06 반영 완료)**:
  - `groupName`이 지정된 약물은 `INTAKE_REMINDER`, `INTAKE_SNOOZE_REMINDER`, `CAREGIVER_MISSED_ALERT` 3종 모두 `"[그룹명 · 약품명]"`(단건) 또는 동시간대(Snooze는 동일 배치 내 프로필+그룹 단위) 다건 묶음(`"[그룹명 · 대표약품명 외 N건]"`) 문구로 발송된다(`groupName` 미지정 약물은 기존과 동일하게 개별 단건 `"[약품명]"` 포맷으로 발송, `instructionsMemo` 미포함).
  - 묶음·단건 모두 기존 `sw.js`가 참조하는 대표 `data.intakeLogId`가 항상 유지되므로 기존 Service Worker 코드 변경 없이 하위 호환되며, 프론트엔드 확장 활용을 위해 `intakeLogIds`, `count`, `groupName`(미지정 시 `null`) 필드가 함께 전달된다.

#### 알림 타입별 `data.type` 상세
| `data.type` | 설명 | `data` 기본/확장 필드 | 권장 클릭 이동 경로 (`url`) |
|---|---|---|---|
| `INTAKE_REMINDER` | 정시 복약 알림 | `profileId`, `intakeLogId`, `intakeLogIds`, `count`, `groupName` | `/profiles/{profileId}/intake-logs` |
| `INTAKE_SNOOZE_REMINDER` | 다시 알림(Snooze) 도래 | `profileId`, `intakeLogId`, `intakeLogIds`, `count`, `groupName`, `snoozeCount` | `/profiles/{profileId}/intake-logs` |
| `CAREGIVER_MISSED_ALERT` | 피보호자 미복용 보호자 케어 알림 | `profileId`, `intakeLogId`, `intakeLogIds`, `count`, `groupName` | `/profiles/{profileId}/intake-logs` |

---

## 6. 로컬 백엔드 연동 및 개발 환경 안내

- **백엔드 기본 URL**: `http://localhost:8080`
- **헬스체크 확인**: `GET http://localhost:8080/api/health` (`200 OK`, `{"status": "UP", "service": "phill-log-back"}`)
- **로컬 개발 서버 Proxy 설정 권장 (중요)**:
  - 현재 백엔드 `SecurityConfig`에는 별도 CORS 허용 설정이 등록되어 있지 않으며, `refresh_token` 쿠키(`SameSite=Lax`)가 정상 동작하려면 프론트엔드와 백엔드가 **동일 오리진(Same-Origin)**처럼 통신하는 것이 가장 안정적이다.
  - 따라서 프론트엔드 개발 서버(Vite / Next.js 등)에서 `/api` 경로를 `http://localhost:8080`으로 Proxy 설정하여 호출하는 방식을 권장한다.
