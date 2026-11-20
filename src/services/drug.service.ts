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

export const PILL_SHAPE_PRESETS = [
  '원형',
  '타원형',
  '장방형',
  '반원형',
  '삼각형',
  '사각형',
  '마름모형',
  '오각형',
  '육각형',
  '팔각형',
  '기타',
] as const;

export const PILL_COLOR_PRESETS = [
  '하양',
  '노랑',
  '주황',
  '분홍',
  '빨강',
  '갈색',
  '연두',
  '초록',
  '청록',
  '파랑',
  '남색',
  '자주',
  '보라',
  '회색',
  '검정',
  '투명',
] as const;

export interface PillIdentifyParams {
  shape?: string;
  color?: string;
  printFront?: string;
  printBack?: string;
  page?: number;
  size?: number;
}

export interface PillIdentifyItem {
  itemSeq: string;
  itemName: string;
  entpName: string | null;
  drugShape: string | null;
  colorClass1: string | null;
  colorClass2: string | null;
  printFront: string | null;
  printBack: string | null;
  chart: string | null;
  className: string | null;
  itemImageUrl: string | null;
}

export function identifyPills(
  params: PillIdentifyParams,
): Promise<PageResponse<PillIdentifyItem>> {
  const shape = params.shape?.trim() || undefined;
  const color = params.color?.trim() || undefined;
  const printFront = params.printFront?.trim() || undefined;
  const printBack = params.printBack?.trim() || undefined;

  if (!shape && !color && !printFront && !printBack) {
    return Promise.reject(
      new Error('모양, 색상, 앞면 각인, 뒷면 각인 중 최소 1개 이상 입력해 주세요.'),
    );
  }

  return apiGet<PageResponse<PillIdentifyItem>>('/v1/drugs/identify', {
    params: {
      ...(shape ? { shape } : {}),
      ...(color ? { color } : {}),
      ...(printFront ? { printFront } : {}),
      ...(printBack ? { printBack } : {}),
      page: params.page ?? 0,
      size: params.size ?? 20,
    },
  });
}
