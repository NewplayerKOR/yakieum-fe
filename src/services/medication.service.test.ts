import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/lib/api-client';
import {
  MAX_DUR_CHECK_ITEMS,
  checkMedicationsDur,
  createMedication,
  createPrescriptionOcrDraft,
  getMedicationGroups,
  getMedications,
  normalizeDurCheckItemSeqs,
} from './medication.service';

describe('medication.service checkMedicationsDur', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('itemSeqs의 공백과 중복을 제거해 dur-check API를 15초 타임아웃으로 호출한다', async () => {
    const postSpy = vi.spyOn(apiClient, 'apiPost').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 2,
      activeMedicationCount: 1,
      hasDangerWarning: false,
      hasWarning: false,
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      conflicts: [],
      items: [],
    });

    await checkMedicationsDur(12, {
      itemSeqs: [' 200001234 ', '202106092', '200001234', '   '],
      includeActiveMedications: false,
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/v1/profiles/12/medications/dur-check',
      {
        itemSeqs: ['200001234', '202106092'],
        includeActiveMedications: false,
      },
      { timeout: 15000 },
    );
  });

  it('createMedication 호출 시 다건·외부 연동 지연을 고려해 15초 타임아웃을 적용한다', async () => {
    const postSpy = vi.spyOn(apiClient, 'apiPost').mockResolvedValueOnce({
      medicationId: 101,
      profileId: 12,
      drugInfo: null,
      displayName: '타이레놀',
      groupName: null,
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 10,
      remainingQuantity: 10,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    await createMedication(12, {
      displayName: '타이레놀',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/v1/profiles/12/medications',
      {
        displayName: '타이레놀',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
      },
      { timeout: 15000 },
    );
  });

  it('유효한 itemSeq가 없거나 중복 제거 후 20건을 초과하면 오류를 던진다', () => {
    expect(() => normalizeDurCheckItemSeqs(['', '   '])).toThrow(/1개 이상/);

    const twentyOneUnique = Array.from({ length: MAX_DUR_CHECK_ITEMS + 1 }, (_, i) => `SEQ-${i + 1}`);
    expect(() => normalizeDurCheckItemSeqs(twentyOneUnique)).toThrow(/최대 20개/);

    const twentyWithDup = [
      ...Array.from({ length: MAX_DUR_CHECK_ITEMS }, (_, i) => `SEQ-${i + 1}`),
      'SEQ-1',
    ];
    expect(normalizeDurCheckItemSeqs(twentyWithDup)).toHaveLength(20);
  });

  it('getMedications가 ?groupName= 전체·특정 그룹·미분류("") 쿼리 파라미터와 getMedicationGroups를 올바르게 호출한다', async () => {
    const getSpy = vi.spyOn(apiClient, 'apiGet').mockResolvedValue([]);

    await getMedications(12, true);
    expect(getSpy).toHaveBeenCalledWith('/v1/profiles/12/medications', {
      params: { activeOnly: true },
    });

    await getMedications(12, true, '비염약');
    expect(getSpy).toHaveBeenCalledWith('/v1/profiles/12/medications', {
      params: { activeOnly: true, groupName: '비염약' },
    });

    await getMedications(12, true, '');
    expect(getSpy).toHaveBeenCalledWith('/v1/profiles/12/medications', {
      params: { activeOnly: true, groupName: '' },
    });

    getSpy.mockResolvedValueOnce(['비염약', '혈압약']);
    const groups = await getMedicationGroups(12, true);
    expect(getSpy).toHaveBeenCalledWith('/v1/profiles/12/medications/groups', {
      params: { activeOnly: true },
    });
    expect(groups).toEqual(['비염약', '혈압약']);
  });

  it('createPrescriptionOcrDraft 호출 시 OCR 전용 타임아웃(OCR_API_TIMEOUT_MS = 60000ms)과 multipart 헤더를 적용한다', async () => {
    expect(apiClient.OCR_API_TIMEOUT_MS).toBe(60000);

    const postSpy = vi.spyOn(apiClient, 'apiPost').mockResolvedValueOnce({
      provider: 'MOCK',
      items: [],
      durCheck: null,
    });

    const file = new File(['image-bytes'], 'prescription.png', { type: 'image/png' });
    await createPrescriptionOcrDraft(12, file);

    expect(postSpy).toHaveBeenCalledWith(
      '/v1/profiles/12/medications/ocr-draft',
      expect.any(FormData),
      {
        timeout: 60000,
        headers: {
          'Content-Type': undefined,
        },
      },
    );
  });
});
