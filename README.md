# 약이음 프론트엔드 (yakieum-front)

약 복용 일정 관리, 복약 여부 기록, 다중 프로필 및 보호자 공유 기능을 제공하는 PWA 기반 웹 클라이언트 저장소입니다.

- **서비스 링크**: https://yakieum.ttagyulab.com

## 프로젝트 소개

매일 복용해야 하는 약이 여러 가지이거나 부모님·자녀 등 가족의 복약을 대신 챙겨야 하는 경우, 복용 여부를 헷갈리거나 일정을 놓치는 일이 자주 발생합니다. 약이음은 정해진 시간에 알림을 받고 복약 여부를 기록하며, 필요할 때 보호자와 복약 현황을 공유할 수 있도록 만든 복약 관리 서비스입니다.

이 저장소는 브라우저와 모바일 홈 화면 앱(PWA)에서 동작하는 프론트엔드 클라이언트를 담당합니다. 별도로 구성된 백엔드 서버(`yakieum-back`)와 REST API(`/api`)로 통신하며, 화면에 표시되는 의약품 정보와 DUR 주의 안내는 의사·약사의 진단이나 처방을 대신하지 않는 참고 정보입니다.

## 화면 구성

### 데스크톱

좌측 고정 사이드바와 다단 워크스페이스로 전체 프로필 현황, 약물·스케줄, 월간 캘린더를 한 화면에서 확인합니다.

**홈 — 전체 프로필 현황 및 오늘의 복약 체크리스트**

![홈 대시보드: 전체 프로필 오늘 복약 현황 및 복약 체크리스트](./docs/images/home-desktop.png)

**복용 약물 — 식약처 의약품 정보, DUR 주의 표시 및 복약 스케줄**

![복용 약물 및 스케줄: DUR 주의 배지, 잔여 수량 D-Day, 약물별 스케줄](./docs/images/medications-desktop.png)

**월간 캘린더 — 일자별 복약 달성 현황 및 선택 날짜 복약 내역**

![월간 캘린더: 일자별 복약 현황과 선택 날짜 복약 상세 내역](./docs/images/calendar-desktop.png)

### 모바일 (라이트 · 다크 테마)

모바일 화면에서는 상단 프로필 전환 헤더와 하단 4탭 내비게이션, 1열 카드 구조로 전환되며 라이트·다크 테마를 지원합니다.

<table>
  <tr>
    <td align="center">
      <img src="./docs/images/home-mobile.png" alt="모바일 라이트 테마 홈 화면: 프로필 현황 및 하단 탭" width="300" /><br />
      <sub>모바일 라이트 — 전체 프로필 현황</sub>
    </td>
    <td align="center">
      <img src="./docs/images/home-mobile-dark.png" alt="모바일 다크 테마 홈 화면: 오늘의 복약 체크리스트" width="300" /><br />
      <sub>모바일 다크 — 오늘의 복약 체크리스트</sub>
    </td>
  </tr>
</table>

## 주요 기능

- **인증·계정·약관**: 이메일 회원가입(6자리 이메일 인증코드 확인·비밀번호 확인·필수 약관 동의), 카카오·구글 OAuth2 로그인, 비밀번호 재설정, 회원탈퇴, 공개 약관 페이지(`/terms`, `/privacy`)
- **다중 프로필 및 보호자 공유**: 본인·가족·피보호자 프로필 생성 및 전환, 프로필 사진 등록, 초대 코드(`YI-XXXX-XXXX`)를 이용한 보호자 공유 및 권한(`소유자` · `공동 관리` · `열람 전용`) 제어
- **의약품 검색 및 주의 정보 확인**: 식약처 의약품 통합 검색·낱알 식별 검색, 처방전 이미지 기반 약물 초안 등록(OCR), 프로필 조건(연령·임신/수유·알레르기 메모)과 복용 중인 약물 기준 DUR 주의 정보 표시
- **복약 스케줄 및 일일 체크**: 생활 시간대·지정 시각·시간 간격 스케줄 등록, 오늘 복약 단건·일괄 체크, 필요시 복용(PRN) 기록, 다시 알림(Snooze), 오프라인 임시 저장 및 연결 복구 시 자동 동기화
- **캘린더·통계·복약 리포트**: 월간 복약 달성 달력, 기간별·약물별 순응도 통계 및 이상반응 메모, CSV/JSON 복약 이력 내보내기, 병원·약국 제시용 인쇄 복약 리포트(`/report`)
- **알림·PWA·반응형 UI**: Web Push 알림 구독·테스트 발송·기기 알림창 점검, 인앱 알림 이력함, 데스크톱(좌측 사이드바·다단 레이아웃) 및 모바일(하단 탭·1열 스택) 반응형 분리, 라이트·다크 테마 전환, Service Worker 기반 앱 셸 캐싱 및 새 버전 감지

## 프론트엔드 구현 구조

- **인증 세션 및 장애 복구**: `Access Token`은 메모리에 보관하고 `HttpOnly` `Refresh Token` 쿠키로 만료 시 단일 큐잉 재발급을 수행합니다. 네트워크 단절이나 서버 5xx 일시 장애 시에는 마지막 조회 스냅샷을 유지해 세션이 바로 끊기지 않도록 처리합니다.
- **낙관적 업데이트 및 오프라인 큐**: TanStack Query 캐시를 바탕으로 복약 체크·알림 읽음 등을 화면에 먼저 반영하며, 동시 복약 체크 중 일부 요청이 실패하면 실패한 항목(`logId`)만 개별 복원합니다. 오프라인 상태에서 체크한 기록은 `localStorage` 큐에 병합 저장한 뒤 온라인 복구 시 재전송합니다.
- **반응형·접근성 및 네이티브 입력**: 데스크톱·모바일 셸 분리와 CSS `@container` 쿼리를 사용해 200% 텍스트 확대 시에도 가로 넘침 없이 1단으로 재배치됩니다. 날짜·시간 피커와 알림 이력함은 네이티브 `<dialog>`·Popover API를 기반으로 구현했으며 `prefers-reduced-motion` 설정을 따릅니다.
- **PWA 캐싱 및 업데이트**: `public/sw.js`가 앱 셸 자산 캐싱, Web Push 수신 시 열린 창 브로드캐스트, Badging API 배지 동기화를 처리하며 `/version.json`으로 배포 버전을 확인해 새 버전 안내 배너를 표시합니다.

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| Core | React 19, TypeScript 7, Vite 8 |
| Styling / UI | Tailwind CSS 4, shadcn/ui, lucide-react, react-day-picker |
| State / Routing / Form | TanStack Query 5, Axios, React Router 8, React Hook Form, Zod |
| PWA / Browser API | Service Worker (`public/sw.js`), Web Push, Badging API |
| Test / Lint | Vitest 5, Testing Library, oxlint |
| Deploy | Vercel (`vercel.json`) |

## 디렉터리 구조

```text
.
├── docs/
│   └── images/             # README 화면 캡처 이미지
├── public/                 # PWA manifest, Service Worker(sw.js), 아이콘 및 랜딩 미디어 에셋
├── scripts/                # 백엔드 연동 E2E 점검 스크립트 (qa-live-e2e.mjs)
└── src/
    ├── assets/             # 브랜드 아이콘 등 정적 자산
    ├── components/         # 도메인별 UI 컴포넌트 및 공용 UI(ui/)
    ├── data/               # 소개 페이지 미디어 매니페스트 및 약관 정본 데이터
    ├── lib/                # API 클라이언트, 인증, 테마, 낙관적 캐시, 오프라인 큐, PWA 유틸리티
    ├── pages/              # 라우트별 페이지 컴포넌트
    ├── services/           # 백엔드 REST API 호출 모듈
    ├── test/               # 테스트 공통 설정
    └── types/              # 공통 타입, Enum, 표준 ErrorCode 정의
```
