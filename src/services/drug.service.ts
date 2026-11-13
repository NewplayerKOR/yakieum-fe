import { apiGet } from '@/lib/api-client';
import type { PageResponse } from '@/types/api';
import type { DrugWarningType, WarningSeverity, WarningSource } from '@/types/enums';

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

export interface DrugSearchItem {
  drugCacheId: number;
  itemSeq: string;
  itemName: string;
  entpName: string | null;
  efcyQesitm: string | null;
  itemImageUrl: string | null;
}

export interface DrugDetail {
  drugCacheId: number | null;
  itemSeq: string;
  itemName: string;
  entpName: string | null;
  etcOtcName?: string | null;
  efcyQesitm: string | null;
  useMethodQesitm: string | null;
  atpnWarnQesitm: string | null;
  atpnQesitm: string | null;
  intrcQesitm: string | null;
  seQesitm: string | null;
  depositMethodQesitm: string | null;
  itemImageUrl: string | null;
  consultationNotice?: string | null;
  warnings: DrugWarning[];
  lastSyncedAt: string | null;
}

export function searchDrugs(
  keyword: string,
  page = 0,
  size = 10,
): Promise<PageResponse<DrugSearchItem>> {
  return apiGet<PageResponse<DrugSearchItem>>('/v1/drugs/search', {
    params: { keyword, page, size },
  });
}

export function getDrugDetail(itemSeq: string, profileId?: number | null): Promise<DrugDetail> {
  return apiGet<DrugDetail>(`/v1/drugs/${itemSeq}`, {
    params: profileId ? { profileId } : undefined,
  });
}
