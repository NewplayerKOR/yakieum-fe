# 필로그 (phill-log) 프론트엔드 연동 및 기능 가이드 (Frontend Handoff)

- **문서 버전**: v1.0.0
- **작성일**: 2026-11-13
- **API 계약 명세**: [API_SPEC.md](API_SPEC.md)
- **대상 클라이언트**: PWA 기반 반응형 웹 (데스크톱/모바일 Web Push 지원)

---

## 1. 프로젝트 개요 및 핵심 페르소나

**필로그(phill-log)**는 복약 여부를 혼동하기 쉬운 현대인, 만성질환자, 영유아 부모 및 고령자 간병인을 위한 **복용 알림, 원터치 복약 체크, 다중 프로필 관리 및 의약품 정보 서비스**다.

### 주요 타깃 사용자 (Personas)
1. **만성질환자 및 일반 복용자**: 규칙적인 복용이 필요하나 복약 여부를 헷갈려 중복 복용 또는 누락을 겪는 사용자.
2. **영유아 부모**: 아이의 감기·처방약을 시간대별로 복용시키고, 부부 등 보호자가 실시간으로 복약 완료 여부를 공동 확인하려는 사용자.
3. **고령자 간병인 및 자녀**: 스마트폰 조작이 익숙하지 않은 부모님의 복약 여부를 원격으로 관리하고, 미복용 시 케어 알림을 받고자 하는 보호자.

---

## 2. 백엔드 제공 핵심 기능 및 UX 플로우

백엔드(`phill-log-back`)는 Phase 01~04 MVP 전체 기능과 통합 테스트 검증을 완료한 상태다. 프론트엔드 화면 설계 시 아래 도메인 플로우를 기준으로 API를 연동한다.

### 2.1 온보딩 및 인증 (`Auth` / `User`)
- **기본 본인 프로필 자동 생성**: 이메일 회원가입(`POST /api/v1/auth/signup`) 또는 최초 소셜 로그인(`POST /api/v1/auth/oauth2/{provider}`) 성공 시, 별도 프로필 생성 API를 호출하지 않아도 기본 본인(`relationship = SELF`) 프로필이 자동 생성되어 `defaultProfileId`로 반환된다.
- **내 정보 및 전체 알림 설정**: `GET / PATCH /api/v1/users/me`로 이름, 전체 Web Push 수신 여부(`pushEnabled`), 타임존(`timezone`)을 관리한다.

### 2.2 다중 프로필 및 보호자 공동 관리 (`Profile` / `ProfileShare`)
- **계정 없는 피보호자 등록**: 영유아나 고령 어르신은 별도 회원가입 없이 `POST /api/v1/profiles`로 프로필을 생성해 관리한다.
- **생활 시간대 슬롯 및 미복용 기준 설정**: 프로필별로 `morningSlotTime`(기본 `08:00`), `lunchSlotTime`(`12:30`), `dinnerSlotTime`(`18:30`), `bedtimeSlotTime`(`22:30`)과 미복용 판정 유예 시간 `missedThresholdMinutes`(기본 `120`분)를 설정한다.
- **초대 코드 공유 및 역할 기반 UI 제어**:
  - 소유자(`OWNER`)가 `POST /api/v1/profiles/{profileId}/shares/invite`로 초대 코드(`PL-XXXX-XXXX` 형식)를 발급하면, 다른 보호자가 `POST /api/v1/profiles/shares/accept`로 수락한다.
  - 목록/상세 조회 시 내려오는 `myRole` 값에 따라 프론트엔드 UI 버튼을 제어한다:
    - `OWNER`: 모든 조회·수정·삭제·공유 관리 가능 (단, 기본 `SELF` 프로필은 삭제 불가)
    - `CAREGIVER_EDITOR`: 조회, 복약 체크, 약물/스케줄 등록·수정·삭제 가능 (프로필 삭제 및 공유 관리 불가)
    - `VIEWER`: 조회 및 미복용 알림 수신만 가능 (쓰기 API 호출 시 `403 PROFILE_ACCESS_DENIED` 반환 → 수정/체크 버튼 비활성화 권장)

### 2.3 의약품 검색 및 맞춤형 주의 배지 (`Drug` / `Medication`)
- **식약처 e약은요 온디맨드 검색**: `GET /api/v1/drugs/search?keyword=...` 호출 시 백엔드가 로컬 캐시(`DrugCache`) 또는 식약처 OpenAPI를 통해 효능, 용법, 경고, 주의사항, 상호작용, 부작용, 보관법, 낱알 이미지를 제공한다.
- **수기 약물/영양제 등록 지원**: `POST /api/v1/profiles/{profileId}/medications` 요청 시 공공데이터 `itemSeq` 없이 `displayName`, `dosageAmount`, `dosageUnit`만으로도 등록 가능하다.
- **프로필 맞춤형 주의 배지(`warnings`)**: 의약품 상세 조회(`GET /api/v1/drugs/{itemSeq}?profileId=...`) 및 복용 약물 조회 응답에는 프로필의 생년월일(만 12세 미만 `CHILD`, 만 65세 이상 `SENIOR`)과 `allergyMemo` 키워드를 대조한 `warnings` 배열이 포함되므로 UI 상단에 경고 배지로 강조 표시한다.
- **잔여 수량 부족 경고(`lowStockWarning`)**: `remainingQuantity <= dosageAmount * 3` (잔여 3회분 이하)일 때 `lowStockWarning: true`가 반환된다.

### 2.4 하이브리드 복약 스케줄링 (`IntakeSchedule`)
- **3가지 스케줄 유형 지원**:
  1. `TIME_SLOT`: `timeSlot`(`MORNING` | `LUNCH` | `DINNER` | `BEDTIME`) + `mealTiming`(`BEFORE_MEAL` -30분, `AFTER_MEAL` +30분, `WITH_MEAL`/`EMPTY_STOMACH`/`ANYTIME` 0분) 조합으로 `plannedTime` 자동 산출 (`customPlannedTime` 전달 시 사용자 시각 우선).
  2. `EXACT_TIME`: `customPlannedTime`(`HH:mm`)을 그대로 사용.
  3. `INTERVAL_HOURS`: 초회 시각(`customPlannedTime`)과 간격(`intervalHours`) 지정.
- **당일 로그 즉시 동기화**: 스케줄 등록·수정·비활성화 시 당일 유효 스케줄에 대한 `IntakeLog`가 백엔드에서 자동 보정·갱신·정리된다.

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
  "body": "어머니님의 [해열진통제 (타이레놀 500mg)] 복용 시간입니다.",
  "url": "/profiles/12/intake-logs",
  "tag": "intake-reminder-1001",
  "data": {
    "type": "INTAKE_REMINDER",
    "profileId": 12,
    "intakeLogId": 1001
  }
}
```

#### 알림 타입별 `data.type` 상세
| `data.type` | 설명 | `data` 추가 필드 | 권장 클릭 이동 경로 (`url`) |
|---|---|---|---|
| `INTAKE_REMINDER` | 정시 복약 알림 | `profileId`, `intakeLogId` | `/profiles/{profileId}/intake-logs` |
| `INTAKE_SNOOZE_REMINDER` | 다시 알림(Snooze) 도래 | `profileId`, `intakeLogId`, `snoozeCount` | `/profiles/{profileId}/intake-logs` |
| `CAREGIVER_MISSED_ALERT` | 피보호자 미복용 보호자 케어 알림 | `profileId`, `intakeLogId` | `/profiles/{profileId}/intake-logs` |

---

## 6. 로컬 백엔드 연동 및 개발 환경 안내

- **백엔드 기본 URL**: `http://localhost:8080`
- **헬스체크 확인**: `GET http://localhost:8080/api/health` (`200 OK`, `{"status": "UP", "service": "phill-log-back"}`)
- **로컬 개발 서버 Proxy 설정 권장 (중요)**:
  - 현재 백엔드 `SecurityConfig`에는 별도 CORS 허용 설정이 등록되어 있지 않으며, `refresh_token` 쿠키(`SameSite=Lax`)가 정상 동작하려면 프론트엔드와 백엔드가 **동일 오리진(Same-Origin)**처럼 통신하는 것이 가장 안정적이다.
  - 따라서 프론트엔드 개발 서버(Vite / Next.js 등)에서 `/api` 경로를 `http://localhost:8080`으로 Proxy 설정하여 호출하는 방식을 권장한다.
