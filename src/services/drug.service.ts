import { apiGet } from '@/lib/api-client';
import type { PageResponse } from '@/types/api';
import {
  DrugClassificationFilter,
  DrugDataSource,
  type DrugWarningType,
  type WarningSeverity,
  type WarningSource,
} from '@/types/enums';

export interface DrugWarning {
  type: DrugWarningType | string;
  severity: WarningSeverity;
  source: WarningSource;
  target: string;
  message: string;
  conflictingMedicationId?: number | null;
  conflictingItemSeq?: string | null;
  conflictingItemName?: string | null;
}

export interface DrugDurSummary {
  hasAgeTaboo: boolean;
  hasElderlyCaution: boolean;
  hasPregnancyTaboo: boolean;
  hasDosageCaution: boolean;
  hasDurationCaution: boolean;
  hasSplitCaution: boolean;
  efficacyGroupName?: string | null;
  elderlyCautionContent?: string | null;
  pregnancyTabooContent?: string | null;
}

export interface DrugSearchItem {
  drugCacheId: number | null;
  itemSeq: string;
  itemName: string;
  entpName: string | null;
  etcOtcName: string | null;
  mainIngredient: string | null;
  chart: string | null;
  efcyQesitm: string | null;
  itemImageUrl: string | null;
  dataSource: DrugDataSource;
}

export interface DrugDetail {
  drugCacheId: number | null;
  itemSeq: string;
  itemName: string;
  entpName: string | null;
  etcOtcName: string | null;
  mainIngredient: string | null;
  chart: string | null;
  cancelName: string | null;
  dataSource: DrugDataSource;
  efcyQesitm: string | null;
  useMethodQesitm: string | null;
  atpnWarnQesitm: string | null;
  atpnQesitm: string | null;
  intrcQesitm: string | null;
  seQesitm: string | null;
  depositMethodQesitm: string | null;
  pnDocText: string | null;
  itemImageUrl: string | null;
  durSummary: DrugDurSummary | null;
  consultationNotice: string | null;
  warnings: DrugWarning[];
  lastSyncedAt: string | null;
}

export interface SearchDrugsOptions {
  etcOtc?: DrugClassificationFilter;
  includeCanceled?: boolean;
}

export const DRUG_DATA_SOURCE_LABELS: Record<DrugDataSource, string> = {
  [DrugDataSource.EASY_DRUG]: 'e약은요',
  [DrugDataSource.PERMIT_INFO]: '허가정보',
  [DrugDataSource.HYBRID]: '허가+e약은요',
};

export const DRUG_CLASSIFICATION_FILTER_LABELS: Record<DrugClassificationFilter, string> = {
  [DrugClassificationFilter.ALL]: '전체',
  [DrugClassificationFilter.ETC]: '전문의약품',
  [DrugClassificationFilter.OTC]: '일반의약품',
};

export function searchDrugs(
  keyword: string,
  page = 0,
  size = 10,
  options?: SearchDrugsOptions,
): Promise<PageResponse<DrugSearchItem>> {
  return apiGet<PageResponse<DrugSearchItem>>('/v1/drugs/search', {
    params: {
      keyword,
      page,
      size,
      etcOtc: options?.etcOtc ?? DrugClassificationFilter.ALL,
      includeCanceled: options?.includeCanceled ?? false,
    },
  });
}

export function getDrugDetail(itemSeq: string, profileId?: number | null): Promise<DrugDetail> {
  return apiGet<DrugDetail>(`/v1/drugs/${itemSeq}`, {
    params: profileId ? { profileId } : undefined,
  });
}
