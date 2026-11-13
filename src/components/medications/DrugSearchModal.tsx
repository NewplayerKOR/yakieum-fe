import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Pill, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { WarningBadges } from '@/components/medications/WarningBadges';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import * as drugService from '@/services/drug.service';
import type { DrugDetail, DrugSearchItem } from '@/services/drug.service';
import { getErrorMessage } from '@/types/error-codes';

interface DrugSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number | null;
  onSelectDrug: (drug: DrugDetail) => void;
}

const DETAIL_SECTIONS: Array<{ key: keyof DrugDetail; label: string }> = [
  { key: 'efcyQesitm', label: '효능·효과' },
  { key: 'useMethodQesitm', label: '용법·용량' },
  { key: 'atpnWarnQesitm', label: '경고' },
  { key: 'atpnQesitm', label: '주의사항' },
  { key: 'intrcQesitm', label: '상호작용' },
  { key: 'seQesitm', label: '부작용' },
  { key: 'depositMethodQesitm', label: '보관법' },
];

export function DrugSearchModal({
  open,
  onOpenChange,
  profileId,
  onSelectDrug,
}: DrugSearchModalProps) {
  const [keywordInput, setKeywordInput] = useState('');
  const [submittedKeyword, setSubmittedKeyword] = useState('');
  const [selectedItemSeq, setSelectedItemSeq] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const searchQuery = useQuery({
    queryKey: ['drugs', 'search', submittedKeyword],
    queryFn: () => drugService.searchDrugs(submittedKeyword, 0, 10),
    enabled: open && submittedKeyword.length >= 2,
  });

  const detailQuery = useQuery({
    queryKey: ['drugs', 'detail', selectedItemSeq, profileId],
    queryFn: () => drugService.getDrugDetail(selectedItemSeq!, profileId),
    enabled: open && selectedItemSeq !== null,
  });

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = keywordInput.trim();
    if (trimmed.length < 2) {
      setValidationError('검색어는 2자 이상 입력해 주세요.');
      return;
    }
    setValidationError(null);
    setSelectedItemSeq(null);
    setSubmittedKeyword(trimmed);
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setValidationError(null);
      setSelectedItemSeq(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="의약품 검색 (식약처 e약은요)"
      description="약품명을 검색하고 선택한 프로필에 맞는 주의사항을 확인하세요."
      className="max-w-2xl"
    >
      <div className="space-y-4">
        <form onSubmit={handleSearch} className="flex gap-2">
          <Input
            aria-label="의약품 검색어"
            placeholder="약품명 2자 이상 입력 (예: 타이레놀)"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
          />
          <Button type="submit" className="shrink-0">
            <Search className="h-4 w-4" aria-hidden="true" />
            검색
          </Button>
        </form>

        {validationError && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-missed-fg">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </p>
        )}

        {searchQuery.isError && (
          <div
            role="alert"
            className="rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            {getErrorMessage(searchQuery.error, '의약품 검색에 실패했습니다.')}
          </div>
        )}

        {detailQuery.data ? (
          <div className="space-y-4 rounded-xl border border-border-subtle bg-subtle p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {detailQuery.data.itemImageUrl ? (
                  <img
                    src={detailQuery.data.itemImageUrl}
                    alt={detailQuery.data.itemName}
                    className="h-16 w-24 rounded-lg border border-border-subtle bg-surface object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface text-primary">
                    <Pill className="h-6 w-6" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {detailQuery.data.itemName}
                  </h3>
                  {detailQuery.data.entpName && (
                    <p className="text-xs text-muted-foreground">{detailQuery.data.entpName}</p>
                  )}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelectedItemSeq(null)}>
                목록으로
              </Button>
            </div>

            <WarningBadges warnings={detailQuery.data.warnings} showDetails />

            <dl className="max-h-64 space-y-2.5 overflow-y-auto pr-1 text-sm">
              {DETAIL_SECTIONS.map(({ key, label }) => {
                const value = detailQuery.data?.[key];
                if (!value || typeof value !== 'string') {
                  return null;
                }
                return (
                  <div key={key} className="rounded-lg bg-surface p-3">
                    <dt className="font-semibold text-foreground">{label}</dt>
                    <dd className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                      {value}
                    </dd>
                  </div>
                );
              })}
            </dl>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                onClick={() => {
                  onSelectDrug(detailQuery.data!);
                  handleClose(false);
                }}
              >
                이 약물로 등록하기
              </Button>
            </div>
          </div>
        ) : detailQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">의약품 상세 정보를 불러오는 중...</p>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {searchQuery.isLoading && (
              <p className="text-sm text-muted-foreground">의약품을 검색하는 중...</p>
            )}
            {searchQuery.data && searchQuery.data.content.length === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">
                검색 결과가 없습니다. 수기 등록을 이용해 주세요.
              </p>
            )}
            {searchQuery.data?.content.map((item: DrugSearchItem) => (
              <button
                key={item.itemSeq}
                type="button"
                onClick={() => setSelectedItemSeq(item.itemSeq)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors hover:bg-subtle"
              >
                {item.itemImageUrl ? (
                  <img
                    src={item.itemImageUrl}
                    alt={item.itemName}
                    className="h-12 w-16 shrink-0 rounded-lg border border-border-subtle object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-sage text-primary">
                    <Pill className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{item.itemName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.entpName ?? '제조사 정보 없음'}
                    {item.efcyQesitm ? ` · ${item.efcyQesitm}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
