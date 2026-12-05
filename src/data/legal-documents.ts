export type LegalDocumentId = 'terms' | 'privacy' | 'healthData';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export interface LegalDocument {
  id: LegalDocumentId;
  title: string;
  shortLabel: string;
  required: boolean;
  version: string;
  effectiveDate: string;
  summary: string;
  sections: readonly LegalSection[];
}

export const LEGAL_EFFECTIVE_DATE = '2026-12-04';
export const LEGAL_OPERATOR_NAME = '약이음 (ttagyulab)';
export const LEGAL_CONTACT_EMAIL = 'support@yakieum.com';

export const LEGAL_DOCUMENTS: Record<LegalDocumentId, LegalDocument> = {
  terms: {
    id: 'terms',
    title: '약이음 서비스 이용약관',
    shortLabel: '서비스 이용약관 동의',
    required: true,
    version: 'v1.0',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    summary:
      '약이음 복약 알림, 원터치 복약 기록, 가족 프로필 공동 관리 및 의약품 정보 제공 서비스의 이용 조건과 의료 면책 사항을 안내합니다.',
    sections: [
      {
        id: 'terms-purpose',
        heading: '제1조 (목적)',
        paragraphs: [
          `본 약관은 ${LEGAL_OPERATOR_NAME}(이하 "운영자")가 제공하는 복약 관리 웹·PWA 서비스 "약이음(yakieum)"(이하 "서비스")의 이용과 관련하여 운영자와 이용자 간의 권리, 의무 및 책임 사항을 규정함을 목적으로 합니다.`,
        ],
      },
      {
        id: 'terms-services',
        heading: '제2조 (제공하는 서비스)',
        paragraphs: [
          '운영자는 이용자에게 다음과 같은 복약 관리 보조 기능을 제공합니다.',
        ],
        bullets: [
          '생활 시간대(아침·점심·저녁·취침 전), 절대 시각, 시간 간격 기반 복약 스케줄 등록 및 Web Push 복약 알림',
          '원터치 복약 체크(복용 완료·건너뜀·다시 알림), 필요시 복용(PRN) 기록 및 오프라인 임시 저장·자동 동기화',
          '본인·부모·자녀 등 다중 프로필 관리 및 초대 코드 기반 보호자 공동 관리(CAREGIVER_EDITOR)·열람 전용(VIEWER) 공유',
          '식품의약품안전처 공공데이터 기반 의약품 통합 검색, 낱알 식별 검색, 처방전·약봉투 OCR 초안 분석 및 DUR 안전 참고 안내',
          '월간 복약 캘린더, 순응도·스트릭 통계, 복약 이상반응 메모, CSV/JSON 백업 및 병원·약국 제시용 복약 요약 리포트 출력',
        ],
      },
      {
        id: 'terms-medical-disclaimer',
        heading: '제3조 (의료 행위 비대체 및 면책 고지)',
        paragraphs: [
          '약이음에서 제공하는 의약품 정보, 식약처 DUR 주의·금기 배지, 처방전 OCR 추출 결과, 복약 요약 리포트 및 알림 기능은 이용자의 안전한 복약 관리를 돕기 위한 참고용 보조 도구입니다.',
          '본 서비스의 어떠한 정보도 의사·약사의 전문적인 의학적 진단, 처방, 복약 지도 또는 치료를 대체하지 않습니다. 약물의 복용 시작·중단·용량 변경 및 부작용 대응은 반드시 담당 의사 또는 약사와 상담한 뒤 결정해야 합니다.',
          '처방전·약봉투 OCR 인식 결과에는 오인식이 포함될 수 있으므로, 이용자는 약물명·복용량·스케줄을 직접 확인하고 수정한 뒤 저장해야 합니다.',
        ],
      },
      {
        id: 'terms-account',
        heading: '제4조 (회원가입, 계정 보안 및 보호자 공유 책임)',
        paragraphs: [
          '이용자는 이메일 인증 또는 연동된 소셜 로그인(카카오·Google)을 통해 회원으로 가입할 수 있으며, 정확한 정보를 입력하고 계정 접근 수단을 안전하게 관리할 책임이 있습니다.',
          '프로필 소유자(OWNER)는 보호자 공유 초대 코드를 신뢰할 수 있는 가족·간병인에게만 전달해야 하며, 언제든지 공유 권한을 변경하거나 회수할 수 있습니다.',
          '공유받은 프로필의 복약 기록과 건강 정보를 본래의 돌봄 목적 외로 무단 유출하거나 악용해서는 안 됩니다.',
        ],
      },
      {
        id: 'terms-notifications',
        heading: '제5조 (알림 수신 및 서비스 중단)',
        paragraphs: [
          'Web Push 복약 알림은 이용자의 기기 OS 설정, 브라우저 절전 정책, 네트워크 상태 및 방해 금지 시간에 따라 지연되거나 수신되지 않을 수 있습니다. 중요한 필수 투약은 보조 수단을 함께 활용하시기 바랍니다.',
          '운영자는 시스템 점검, 외부 공공데이터 API 또는 클라우드 인프라 장애 등 불가피한 사유가 있는 경우 서비스 제공을 일시 중단할 수 있으며, 가능한 경우 사전 또는 사후에 안내합니다.',
        ],
      },
      {
        id: 'terms-withdrawal',
        heading: '제6조 (회원탈퇴 및 약관 개정)',
        paragraphs: [
          '이용자는 서비스 내 [설정 → 보안 · 계정 관리] 메뉴에서 언제든지 회원탈퇴를 요청할 수 있으며, 탈퇴 시 계정 및 연동된 복약 데이터는 관련 법령상 보존 의무가 없는 한 지체 없이 파기됩니다.',
          '운영자가 본 약관을 개정하는 경우 시행일 및 개정 사유를 서비스 내 공지 또는 안내 화면을 통해 고지합니다.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    title: '개인정보 수집 및 이용 동의 (개인정보처리방침)',
    shortLabel: '개인정보 수집 및 이용 동의',
    required: true,
    version: 'v1.0',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    summary:
      '회원가입과 복약 알림 서비스 제공을 위해 수집하는 개인정보 항목, 이용 목적, 보유·파기 원칙 및 외부 처리위탁 현황을 안내합니다.',
    sections: [
      {
        id: 'privacy-items',
        heading: '1. 수집하는 개인정보 항목 및 수집 방법',
        paragraphs: [
          `${LEGAL_OPERATOR_NAME}는 서비스 제공에 필요한 최소한의 개인정보만 수집합니다.`,
        ],
        bullets: [
          '회원가입 필수 항목: 이메일 주소, 비밀번호(단방향 암호화 저장, 소셜 가입 시 미수집), 이름',
          '선택 입력 항목: 생년월일, 성별, 프로필 사진, 생활 시간대(아침·점심·저녁·취침 전), 기준 시간대(Timezone)',
          '서비스 이용 중 생성 항목: Web Push 구독 엔드포인트 및 암호화 키(기기 알림 활성화 시), 접속·인증 보안 로그, 보호자 공유 초대 및 권한 정보',
        ],
      },
      {
        id: 'privacy-purpose',
        heading: '2. 개인정보의 수집 및 이용 목적',
        paragraphs: ['수집한 개인정보는 다음의 목적에 한해 이용합니다.'],
        bullets: [
          '회원 식별, 이메일 6자리 인증코드(OTP) 확인, 비밀번호 재설정 및 부정 이용 방지',
          '본인 및 가족 프로필 관리, 보호자 공동 관리 권한 제어',
          '정시 복약 알림, 미복용 보호자 케어 알림, 약물 잔여 부족 알림 등 Web Push 발송',
          '서비스 장애 대응, 보안 유지 및 이용자 문의 응대',
        ],
      },
      {
        id: 'privacy-retention',
        heading: '3. 보유 및 이용 기간과 파기 절차',
        paragraphs: [
          '이용자의 개인정보는 회원탈퇴 시 또는 수집·이용 목적 달성 시 지체 없이 복구 불가능한 방식으로 완전 파기(Hard Delete)합니다.',
          '프로필 사진은 이용자가 삭제하거나 프로필·계정을 탈퇴할 때 클라우드 스토리지에서 연쇄 삭제됩니다.',
          '처방전·약봉투 OCR 분석을 위해 업로드한 이미지는 텍스트 추출 직후 서버 메모리에서 즉시 폐기하며 영구 저장하지 않습니다.',
        ],
      },
      {
        id: 'privacy-consignment',
        heading: '4. 개인정보 처리위탁 및 외부 연동 현황',
        paragraphs: [
          '원활한 서비스 제공을 위해 아래와 같이 인프라 및 외부 서비스를 연동하며, 관련 법령에 따라 안전하게 관리합니다.',
        ],
        bullets: [
          '웹 클라이언트 호스팅: Vercel Inc.',
          '백엔드 API·데이터베이스·인증 메일 발송: 클라우드 서버 및 SMTP 메일 전송 인프라',
          '프로필 아바타 이미지 저장: Cloudflare R2 (이미지 등록 시에만 전송)',
          '소셜 로그인 연동: 카카오(Kakao), Google (이용자가 간편로그인 선택 시에만 연동)',
        ],
      },
      {
        id: 'privacy-rights',
        heading: '5. 이용자의 권리, 동의 거부권 및 문의처',
        paragraphs: [
          '이용자는 언제든지 서비스 내 설정 및 프로필 메뉴에서 자신의 개인정보를 열람·수정하거나 회원탈퇴를 통해 삭제를 요청할 수 있습니다.',
          '필수 개인정보 수집·이용에 대한 동의를 거부할 권리가 있으나, 동의하지 않을 경우 회원가입 및 복약 관리 서비스 이용이 제한됩니다.',
          `개인정보 보호 관련 문의: ${LEGAL_CONTACT_EMAIL}`,
        ],
      },
    ],
  },
  healthData: {
    id: 'healthData',
    title: '민감정보(건강·복약 정보) 수집 및 이용 동의',
    shortLabel: '건강·복약 민감정보 수집 및 이용 동의',
    required: true,
    version: 'v1.0',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    summary:
      '개인정보 보호법 제23조에 따라 복용 약물, 복약 이력, 임신·수유 여부, 알레르기 및 이상반응 메모 등 건강 관련 민감정보의 처리 기준을 안내합니다.',
    sections: [
      {
        id: 'health-items',
        heading: '1. 수집하는 민감정보 항목',
        paragraphs: [
          '약이음의 핵심 기능인 맞춤형 복약 관리와 식약처 DUR 안전 점검을 위해 이용자가 직접 등록하는 아래 건강 관련 정보를 처리합니다.',
        ],
        bullets: [
          '프로필 안전 정보: 임신·수유 여부, 알레르기·기저질환 메모, 연령대 안전 경고 분류(생년월일 기반)',
          '복용 약물 및 스케줄 정보: 약물명, 식약처 품목기준코드(itemSeq), 복용량·투여 경로, 잔여 수량, 복약 시간표, 처방전 OCR 추출 약물 목록',
          '복약 및 증상 기록: 일자별 복용 완료·미복용·건너뜀·필요시 복용(PRN) 이력, 복약 이상반응·증상 메모 및 심각도',
        ],
      },
      {
        id: 'health-purpose',
        heading: '2. 민감정보의 이용 목적',
        paragraphs: ['수집된 민감정보는 오직 아래 복약 안전·관리 목적에만 사용하며, 광고나 제3자 마케팅에 활용하지 않습니다.'],
        bullets: [
          '정시 복약 체크리스트 생성, 복약 알림 발송 및 잔여 수량 소진 예측',
          '식약처 DUR 기준 병용금기·임부금기·연령금기·효능군 중복 및 알레르기 주의 배지 표시',
          '이용자가 명시적으로 초대한 보호자(공동 관리·열람 전용)와의 복약 현황 공유',
          '월간 순응도 통계 분석, CSV/JSON 본인 백업 및 병원·약국 제시용 복약 요약 리포트 출력',
        ],
      },
      {
        id: 'health-retention',
        heading: '3. 보유 기간 및 동의 거부 권리',
        paragraphs: [
          '건강·복약 민감정보는 이용자가 해당 기록·프로필을 삭제하거나 회원탈퇴를 완료할 때까지 보유하며, 삭제·탈퇴 시 지체 없이 파기합니다.',
          '이용자는 민감정보 수집·이용에 대한 동의를 거부할 수 있습니다. 다만 약이음은 복약 기록과 의약품 안전 점검을 본질로 하는 서비스이므로, 동의 거부 시 회원가입 및 서비스 이용이 제한됩니다.',
        ],
      },
    ],
  },
};

export const SIGNUP_LEGAL_DOCUMENT_ORDER: readonly LegalDocumentId[] = [
  'terms',
  'privacy',
  'healthData',
];
