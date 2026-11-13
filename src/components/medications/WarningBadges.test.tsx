import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ConsultationNoticeBanner,
  DEFAULT_CONSULTATION_NOTICE,
  WARNING_CONSULTATION_NOTICE,
} from '@/components/medications/ConsultationNoticeBanner';
import { WarningBadges } from '@/components/medications/WarningBadges';
import type { DrugWarning } from '@/services/drug.service';

describe('WarningBadges DUR·맞춤형 3단계 경고 배지', () => {
  it('DANGER/WARNING/INFO 3단계 심각도 순으로 정렬해 배지·출처·교차 충돌 약품 정보를 렌더링한다', () => {
    const warnings: DrugWarning[] = [
      {
        type: 'DOSAGE_LIMIT',
        severity: 'INFO',
        source: 'DUR',
        target: 'DAILY_MAX',
        message: '1일 최대 용량 주의 안내입니다. 복용 전 의사 또는 약사와 상담하세요.',
        conflictingMedicationId: null,
        conflictingItemSeq: null,
        conflictingItemName: null,
      },
      {
        type: 'EFFICACY_DUPLICATION',
        severity: 'WARNING',
        source: 'DUR',
        target: '202100001',
        message: '해열진통제 효능군이 중복됩니다.',
        conflictingMedicationId: 301,
        conflictingItemSeq: '202100001',
        conflictingItemName: '아세트아미노펜정',
      },
      {
        type: 'CONCOMITANT_CONTRAINDICATION',
        severity: 'DANGER',
        source: 'DUR',
        target: '201900123',
        message: '현재 복용 중인 약물과 병용금기입니다. 반드시 의사 또는 약사와 상담하세요.',
        conflictingMedicationId: 205,
        conflictingItemSeq: '201900123',
        conflictingItemName: '스포라녹스캡슐',
      },
      {
        type: 'PREGNANCY_CONTRAINDICATION',
        severity: 'DANGER',
        source: 'DUR',
        target: 'PREGNANCY',
        message: '임부금기 의약품입니다.',
        conflictingMedicationId: null,
        conflictingItemSeq: null,
        conflictingItemName: null,
      },
      {
        type: 'SPLIT_CAUTION',
        severity: 'WARNING',
        source: 'LABEL_TEXT',
        target: 'EXTENDED_RELEASE',
        message: '서방정이므로 분할하거나 씹어 복용하지 마세요.',
        conflictingMedicationId: null,
        conflictingItemSeq: null,
        conflictingItemName: null,
      },
      {
        type: 'DURATION_LIMIT',
        severity: 'INFO',
        source: 'DUR',
        target: 'MAX_DAYS',
        message: '최대 투여 기간 참고 안내입니다.',
        conflictingMedicationId: null,
        conflictingItemSeq: null,
        conflictingItemName: null,
      },
      {
        type: 'ALLERGY_CONTRAINDICATION',
        severity: 'WARNING',
        source: 'PROFILE_MEMO',
        target: 'ALLERGY',
        message: '프로필 알레르기 메모와 성분명이 일치합니다.',
        conflictingMedicationId: null,
        conflictingItemSeq: null,
        conflictingItemName: null,
      },
      {
        type: 'AGE_CAUTION',
        severity: 'DANGER',
        source: 'DUR',
        target: 'CHILD',
        message: '소아 금기 연령대 의약품입니다.',
        conflictingMedicationId: null,
        conflictingItemSeq: null,
        conflictingItemName: null,
      },
    ];

    render(<WarningBadges warnings={warnings} lowStockWarning showDetails />);

    expect(screen.getByText('병용금기')).toBeInTheDocument();
    expect(screen.getByText('임부금기')).toBeInTheDocument();
    expect(screen.getByText('특정연령대 금기')).toBeInTheDocument();
    expect(screen.getByText('효능군 중복')).toBeInTheDocument();
    expect(screen.getByText('서방정 분할 주의')).toBeInTheDocument();
    expect(screen.getByText('알레르기 주의')).toBeInTheDocument();
    expect(screen.getByText('용량 주의')).toBeInTheDocument();
    expect(screen.getByText('투여기간 주의')).toBeInTheDocument();
    expect(screen.getByText('잔여 수량 부족 (3회분 이하)')).toBeInTheDocument();

    expect(screen.getAllByText('식약처 DUR')).toHaveLength(6);
    expect(screen.getByText('허가 주의사항')).toBeInTheDocument();
    expect(screen.getByText('프로필 알레르기 메모')).toBeInTheDocument();
    expect(screen.getByText('충돌 약품: 스포라녹스캡슐 (기존 복용 약물)')).toBeInTheDocument();
    expect(screen.getByText('충돌 약품: 아세트아미노펜정 (기존 복용 약물)')).toBeInTheDocument();

    // DANGER 항목이 WARNING/INFO 항목보다 목록 상단에 우선 정렬되어야 한다
    const listItems = screen.getAllByRole('listitem');
    expect(listItems[0]).toHaveTextContent('[금기]');
    expect(listItems[listItems.length - 1]).toHaveTextContent('[참고]');
  });

  it('ConsultationNoticeBanner가 심각도별 안내 문구를 status 역할로 노출한다', () => {
    const { rerender } = render(
      <ConsultationNoticeBanner notice={WARNING_CONSULTATION_NOTICE} hasDangerWarning hasWarning />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(WARNING_CONSULTATION_NOTICE);

    rerender(<ConsultationNoticeBanner notice={DEFAULT_CONSULTATION_NOTICE} />);
    expect(screen.getByRole('status')).toHaveTextContent(DEFAULT_CONSULTATION_NOTICE);
  });
});
