import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { MedicationImage } from '@/components/medications/MedicationImage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as drugService from '@/services/drug.service';
import {
  PILL_COLOR_PRESETS,
  PILL_SHAPE_PRESETS,
  type PillIdentifyItem,
} from '@/services/drug.service';

interface PillIdentifyPanelProps {
  active: boolean;
  onSelectItem: (item: PillIdentifyItem) => void;
  onSearchResultsChange?: () => void;
}

interface SubmittedIdentifyQuery {
  shape: string;
  color: string;
  printFront: string;
  printBack: string;
}

/**
 * 식약처 낱알 식별 검색(모양·색상·앞/뒷면 각인) 패널.
 * 최소 1개 조건 검증 후 결과를 조회하고 클릭 시 기존 의약품 상세·DUR 조회로 연결한다.
 */
export function PillIdentifyPanel({
  active,
  onSelectItem,
  onSearchResultsChange,
}: PillIdentifyPanelProps) {
  const shapeInputId = useId();
  const colorInputId = useId();
  const printFrontId = useId();
  const printBackId = useId();
  const printFrontRef = useRef<HTMLInputElement>(null);

  const [shape, setShape] = useState('');
  const [color, setColor] = useState('');
  const [printFront, setPrintFront] = useState('');
  const [printBack, setPrintBack] = useState('');
  const [page, setPage] = useState(0);
  const [submitted, setSubmitted] = useState<SubmittedIdentifyQuery | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const identifyQuery = useQuery({
    queryKey: ['drugs', 'identify', submitted, page],
    queryFn: () =>
      drugService.identifyPills({
        shape: submitted!.shape || undefined,
        color: submitted!.color || undefined,
        printFront: submitted!.printFront || undefined,
        printBack: submitted!.printBack || undefined,
        page,
        size: 10,
      }),
    enabled: active && submitted !== null,
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedShape = shape.trim();
    const trimmedColor = color.trim();
    const trimmedFront = printFront.trim();
    const trimmedBack = printBack.trim();

    if (!trimmedShape && !trimmedColor && !trimmedFront && !trimmedBack) {
      setValidationError('모양, 색상, 앞면 각인, 뒷면 각인 중 최소 1개 이상 입력해 주세요.');
      printFrontRef.current?.focus();
      return;
    }

    const offlineMessage = assertOnlineForUnsupportedAction('낱알 식별 검색');
    if (offlineMessage) {
      setValidationError(offlineMessage);
      return;
    }

    setValidationError(null);
    setPage(0);
    setSubmitted({
      shape: trimmedShape,
      color: trimmedColor,
      printFront: trimmedFront,
      printBack: trimmedBack,
    });
    onSearchResultsChange?.();
  };

  const handleReset = () => {
    setShape('');
    setColor('');
    setPrintFront('');
    setPrintBack('');
    setValidationError(null);
    setSubmitted(null);
    setPage(0);
  };

  const results = identifyQuery.data?.content ?? [];

  return (
    <div className="space-y-4">
      <OfflineNotice actionLabel="낱알 식별 검색" />

      <search aria-label="알약 모양·색상·각인 낱알 식별 검색">
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor={shapeInputId}>모양 선택 (선택)</Label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="알약 모양 프리셋">
              {PILL_SHAPE_PRESETS.map((preset) => {
                const selected = shape === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setValidationError(null);
                      setShape((prev) => (prev === preset ? '' : preset));
                    }}
                    className={
                      selected
                        ? 'touch-target-expand min-h-9 cursor-pointer rounded-full border border-primary bg-sage px-3 py-1 text-xs font-semibold text-sage-foreground focus-visible:outline-2 focus-visible:outline-primary'
                        : 'touch-target-expand min-h-9 cursor-pointer rounded-full border border-border bg-subtle px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary'
                    }
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input id={shapeInputId} type="hidden" value={shape} readOnly />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={colorInputId}>색상 선택 (선택)</Label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="알약 색상 프리셋">
              {PILL_COLOR_PRESETS.map((preset) => {
                const selected = color === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setValidationError(null);
                      setColor((prev) => (prev === preset ? '' : preset));
                    }}
                    className={
                      selected
                        ? 'touch-target-expand min-h-9 cursor-pointer rounded-full border border-primary bg-sage px-3 py-1 text-xs font-semibold text-sage-foreground focus-visible:outline-2 focus-visible:outline-primary'
                        : 'touch-target-expand min-h-9 cursor-pointer rounded-full border border-border bg-subtle px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary'
                    }
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input id={colorInputId} type="hidden" value={color} readOnly />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={printFrontId}>앞면 각인 문자 (선택)</Label>
              <Input
                ref={printFrontRef}
                id={printFrontId}
                type="search"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="예: TYLENOL, TY"
                value={printFront}
                onChange={(event) => {
                  setValidationError(null);
                  setPrintFront(event.target.value);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={printBackId}>뒷면 각인 문자 (선택)</Label>
              <Input
                id={printBackId}
                type="search"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="예: 500"
                value={printBack}
                onChange={(event) => {
                  setValidationError(null);
                  setPrintBack(event.target.value);
                }}
              />
            </div>
          </div>

          {validationError && (
            <p
              role="alert"
              className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleReset}>
              조건 초기화
            </Button>
            <Button type="submit" size="sm">
              <Search className="h-4 w-4" aria-hidden="true" />
              낱알 식별 검색
            </Button>
          </div>
        </form>
      </search>

      {identifyQuery.isLoading ? (
        <CardListSkeleton label="알약 외형 정보를 조회하는 중입니다..." count={3} compact />
      ) : identifyQuery.isError ? (
        <div className="space-y-2.5">
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {getOfflineWriteErrorMessage(
                identifyQuery.error,
                '낱알 식별 검색',
                '낱알 식별 검색에 실패했습니다.',
              )}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void identifyQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            다시 시도
          </Button>
        </div>
      ) : submitted && results.length === 0 ? (
        <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-6 text-center text-sm text-muted-foreground">
          입력한 조건과 일치하는 낱알 의약품을 찾지 못했습니다. 조건을 줄여서 다시 검색해 보세요.
        </p>
      ) : results.length > 0 ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            총 {identifyQuery.data?.totalElements ?? results.length}건 · 항목을 선택하면 상세 정보와
            DUR 안전 점검을 확인하고 바로 등록할 수 있습니다.
          </p>

          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {results.map((item) => (
              <li key={item.itemSeq} className="lazy-list-item">
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors hover:border-primary/40 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <MedicationImage
                    src={item.itemImageUrl}
                    alt={item.itemName}
                    className="h-12 w-16 shrink-0 rounded-lg border border-border-subtle object-cover"
                    fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-sage text-icon-on-sage"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold text-foreground break-words">{item.itemName}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.entpName ?? '제조사 정보 없음'}
                      {item.className ? ` · ${item.className}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {item.drugShape && (
                        <Badge variant="outline" className="px-2 py-0.5 text-xs">
                          모양: {item.drugShape}
                        </Badge>
                      )}
                      {(item.colorClass1 || item.colorClass2) && (
                        <Badge variant="outline" className="px-2 py-0.5 text-xs">
                          색상: {[item.colorClass1, item.colorClass2].filter(Boolean).join('/')}
                        </Badge>
                      )}
                      {(item.printFront || item.printBack) && (
                        <Badge variant="default" className="px-2 py-0.5 text-xs">
                          각인: {[item.printFront, item.printBack].filter(Boolean).join(' / ')}
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {identifyQuery.data && identifyQuery.data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((prev) => Math.max(0, prev - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                이전
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {page + 1} / {identifyQuery.data.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!identifyQuery.data.hasNext}
                onClick={() => setPage((prev) => prev + 1)}
              >
                다음
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
