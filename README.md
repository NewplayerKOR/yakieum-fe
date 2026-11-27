# 약이음 프론트엔드 (yakieum-front)

약 복용 일정 관리, 복약 여부 기록, 다중 프로필 및 보호자 공유 기능을 제공하는 웹 클라이언트(PWA) 저장소입니다.

- **서비스 링크**: https://yakieum.ttagyulab.com

## 프로젝트 소개 및 취지

매일 복용해야 하는 약이 여러 가지이거나 부모님·아이 등 가족의 복약을 함께 챙겨야 하는 경우, 복용 여부를 헷갈리거나 놓치는 일이 자주 발생합니다. 약이음은 정해진 시간에 알림을 받고 간단하게 복약 여부를 기록하며, 필요한 경우 보호자와 복약 현황을 공유할 수 있도록 만든 복약 관리 서비스입니다.

이 저장소는 사용자가 브라우저와 모바일 홈 화면 앱(PWA)에서 사용하는 프론트엔드 애플리케이션을 담당하며, 별도로 구성된 백엔드 서버(`yakieum-back`)와 REST API(`/api`)로 통신합니다.

## 주요 기능

- **인증 및 계정 관리**: 이메일 회원가입(6자리 이메일 인증코드 확인 포함), 카카오·구글 소셜 로그인, 비밀번호 재설정, 회원탈퇴
- **다중 프로필 및 보호자 공유**: 본인·가족·피보호자 프로필 생성 및 전환, 프로필 사진 등록, 공유 코드를 이용한 보호자 초대 및 권한(`소유자` · `공동 관리` · `열람 전용`) 관리
- **의약품 검색 및 주의 정보 확인**: 식약처 의약품 통합 검색·낱알 식별 검색, 처방전 사진 기반 약물 초안 등록, 프로필 조건과 복용 중인 약물을 기준으로 한 DUR 주의 정보 표시
- **복약 스케줄 및 일일 체크**: 생활 시간대·지정 시각·시간 간격 스케줄 등록, 오늘 복약 단건·일괄 체크, 필요시 복용(PRN) 기록, 다시 알림(Snooze), 오프라인 임시 저장 및 연결 복구 시 자동 동기화
- **캘린더·통계·복약 리포트**: 월간 복약 달성 달력, 기간별 순응도 통계 및 이상반응 메모, CSV/JSON 복약 이력 내보내기, 병원·약국 제시용 인쇄 복약 리포트
- **알림 및 PWA 지원**: Web Push 알림 구독·테스트 발송·기기 알림창 점검, 인앱 알림 이력함, 라이트·다크 테마 전환, Service Worker 기반 앱 셸 캐싱 및 새 버전 감지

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
├── public/                 # PWA manifest, Service Worker(sw.js), 아이콘 및 정적 에셋
├── scripts/                # 백엔드 연동 E2E 점검 스크립트 (qa-live-e2e.mjs)
└── src/
    ├── assets/             # 브랜드 아이콘 등 정적 자산
    ├── components/         # 도메인별 UI 컴포넌트 및 공용 UI(ui/)
    ├── data/               # 소개 페이지 미디어 매니페스트 등 정적 데이터
    ├── lib/                # API 클라이언트, 인증, 테마, 오프라인 큐, PWA 유틸리티
    ├── pages/              # 라우트별 페이지 컴포넌트
    ├── services/           # 백엔드 REST API 호출 모듈
    ├── test/               # 테스트 공통 설정
    └── types/              # 공통 타입, Enum, 표준 ErrorCode 정의
```
