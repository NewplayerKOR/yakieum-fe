import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MedicationImage } from '@/components/medications/MedicationImage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as drugService from '@/services/drug.service';
import {
  DRUG_CLASSIFICATION_FILTER_LABELS,
  DRUG_DATA_SOURCE_LABELS,
  type DrugSearchItem,
} from '@/services/drug.service';
import { DrugClassificationFilter } from '@/types/enums';

interface DrugSearchPanelProps {
  active: boolean;
  onSelectItem?: (item: DrugSearchItem) => void;
  renderItemAction?: (item: DrugSearchItem) => ReactNode;
  onSearchResultsChange?: () => void;
  listMaxHeightClass?: string;
}

const CLASSIFICATION_FILTERS: DrugClassificationFilter[] = [
  DrugClassificationFilter.ALL,
  DrugClassificationFilter.ETC,
  DrugClassificationFilter.OTC,
];

/**
 * 식약처 제품 허가정보 + e약은요 통합 의약품 검색 패널.
 * 전문/일반(etcOtc) 필터, 취소/취하 품목 포함 토글, 페이지네이션 및 nullable 필드 안전 렌더링을 제공한다.
 */
export function DrugSearchPanel({
  active,
  onSelectItem,
  renderItemAction,
  onSearchResultsChange,
  listMaxHeightClass = 'max-h-72',
}: DrugSearchPanelProps) {
  const radioGroupName = useId();
  const includeCanceledId = useId();
  const validationErrorId = useId();
  const keywordInputRef = useRef<HTMLInputElement>(null);

  const [keywordInput, setKeywordInput] = useState('');
  const [submittedKeyword, setSubmittedKeyword] = useState('');
  const [etcOtc, setEtcOtc] = useState<DrugClassificationFilter>(DrugClassificationFilter.ALL);
  const [includeCanceled, setIncludeCanceled] = useState(false);
  const [page, setPage] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  const searchQuery = useQuery({
    queryKey: ['drugs', 'search', submittedKeyword, etcOtc, includeCanceled, page],
    queryFn: () =>
      drugService.searchDrugs(submittedKeyword, page, 10, {
        etcOtc,
        includeCanceled,
      }),
    enabled: active && submittedKeyword.length >= 2,
  });

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = keywordInput.trim();
    if (trimmed.length < 2) {
      setValidationError('검색어는 2자 이상 입력해 주세요.');
      keywordInputRef.current?.focus();
      return;
    }
    const offlineMessage = assertOnlineForUnsupportedAction('의약품 검색');
    if (offlineMessage) {
      setValidationError(offlineMessage);
      keywordInputRef.current?.focus();
      return;
    }
    setValidationError(null);
    setPage(0);
    setSubmittedKeyword(trimmed);
    onSearchResultsChange?.();
  };

  const handleFilterChange = (nextFilter: DrugClassificationFilter) => {
    setEtcOtc(nextFilter);
    setPage(0);
    onSearchResultsChange?.();
  };

  const handleIncludeCanceledChange = (checked: boolean) => {
    setIncludeCanceled(checked);
    setPage(0);
    onSearchResultsChange?.();
  };

  const renderItemBody = (item: DrugSearchItem) => {
    const trimmedImageUrl = item.itemImageUrl?.trim() || null;
    const trimmedEtcOtcName = item.etcOtcName?.trim() || null;
    const trimmedEntpName = item.entpName?.trim() || null;
    const trimmedIngredient = item.mainIngredient?.trim() || null;
    const trimmedChart = item.chart?.trim() || null;
    const trimmedEfcy = item.efcyQesitm?.trim() || null;

    return (
      <>
        <MedicationImage
          src={trimmedImageUrl}
          alt={item.itemName}
          className="h-12 w-16 shrink-0 rounded-lg border border-border-subtle object-cover"
          fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-sage text-icon-on-sage"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="min-w-0 break-words font-semibold text-foreground sm:truncate">
              {item.itemName}
            </p>
            {trimmedEtcOtcName && <Badge variant="outline">{trimmedEtcOtcName}</Badge>}
            <Badge variant="default">
              {DRUG_DATA_SOURCE_LABELS[item.dataSource] ?? item.dataSource}
            </Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {trimmedEntpName ?? '제조사 정보 없음'}
            {trimmedIngredient ? ` · 주성분: ${trimmedIngredient}` : ''}
          </p>
          {trimmedChart && (
            <p className="truncate text-xs text-muted-foreground">성상: {trimmedChart}</p>
          )}
          <p className="truncate text-xs text-muted-foreground">
            {trimmedEfcy ?? '상세 조회 시 효능·용법 및 DUR 정보를 불러옵니다.'}
          </p>
        </div>
      </>
    );
  };

  return (
    <div className="space-y-3">
      <OfflineNotice actionLabel="의약품 온라인 검색" />

      <search aria-label="의약품 통합 검색">
        <form onSubmit={handleSearch} noValidate className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              ref={keywordInputRef}
              type="search"
              enterKeyHint="search"
              aria-label="의약품 검색어"
              autoFocus={active}
              data-autofocus={active ? 'true' : undefined}
              placeholder="약품명 2자 이상 입력 (예: 타이레놀, 리피토)"
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? validationErrorId : undefined}
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
            />
            <Button type="submit" className="shrink-0">
              <Search className="h-4 w-4" aria-hidden="true" />
              검색
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-subtle px-3 py-2.5">
            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="sr-only">의약품 구분 필터</legend>
              {CLASSIFICATION_FILTERS.map((filterValue) => {
                const optionId = `${radioGroupName}-${filterValue}`;
                const checked = etcOtc === filterValue;
                return (
                  <label
                    key={filterValue}
                    htmlFor={optionId}
                    className={
                      checked
                        ? 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-primary bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary'
                        : 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-foreground transition-[color,background-color,transform] hover:bg-canvas active:scale-[0.98] motion-reduce:active:scale-100 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary'
                    }
                  >
                    <input
                      id={optionId}
                      type="radio"
                      name={radioGroupName}
                      value={filterValue}
                      checked={checked}
                      onChange={() => handleFilterChange(filterValue)}
                      className="sr-only"
                    />
                    <span>{DRUG_CLASSIFICATION_FILTER_LABELS[filterValue]}</span>
                  </label>
                );
              })}
            </fieldset>

            <label
              htmlFor={includeCanceledId}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-foreground"
            >
              <input
                id={includeCanceledId}
                type="checkbox"
                checked={includeCanceled}
                onChange={(e) => handleIncludeCanceledChange(e.target.checked)}
                className="h-4 w-4 shrink-0 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              <span>취소·취하 품목 포함</span>
            </label>
          </div>
        </form>
      </search>

      {validationError && (
        <p
          id={validationErrorId}
          role="alert"
          className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </p>
      )}

      {searchQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
        >
          <span className="min-w-0 flex-1 break-words">
            {getOfflineWriteErrorMessage(
              searchQuery.error,
              '의약품 검색',
              '의약품 검색에 실패했습니다.',
            )}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={searchQuery.isFetching}
            onClick={() => void searchQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5 text-icon-muted" aria-hidden="true" />
            다시 시도
          </Button>
        </div>
      )}

      {searchQuery.isFetching && !searchQuery.isLoading && (
        <p className="text-xs font-medium text-muted-foreground" role="status">
          최신 검색 결과를 확인하는 중...
        </p>
      )}

      <div className={`${listMaxHeightClass} space-y-2 overflow-y-auto`}>
        {searchQuery.isLoading && (
          <CardListSkeleton label="의약품을 검색하는 중..." count={3} compact />
        )}
        {searchQuery.data && searchQuery.data.content.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            검색 결과가 없습니다. 검색어나 필터를 변경하거나 수기 등록을 이용해 주세요.
          </p>
        )}
        {searchQuery.data?.content.map((item) =>
          onSelectItem ? (
            <button
              key={item.itemSeq}
              type="button"
              onClick={() => onSelectItem(item)}
              className="lazy-list-item flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors hover:bg-subtle"
            >
              {renderItemBody(item)}
            </button>
          ) : (
            <div
              key={item.itemSeq}
              className="lazy-list-item flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">{renderItemBody(item)}</div>
              {renderItemAction && (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {renderItemAction(item)}
                </div>
              )}
            </div>
          ),
        )}
      </div>

      {searchQuery.data && searchQuery.data.totalElements > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2 text-xs text-muted-foreground">
          <span>
            검색 결과 총 {searchQuery.data.totalElements}건 · {searchQuery.data.page + 1} /{' '}
            {Math.max(searchQuery.data.totalPages, 1)} 페이지
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={searchQuery.data.page <= 0 || searchQuery.isFetching}
              onClick={() => setPage((prev) => Math.max(0, prev - 1))}
            >
              <ChevronLeft className="h-4 w-4 text-icon-muted" aria-hidden="true" />
              이전
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!searchQuery.data.hasNext || searchQuery.isFetching}
              onClick={() => setPage((prev) => prev + 1)}
            >
              다음
              <ChevronRight className="h-4 w-4 text-icon-muted" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
