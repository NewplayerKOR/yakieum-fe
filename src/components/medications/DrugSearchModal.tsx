import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { DrugDetailContent } from '@/components/medications/DrugDetailContent';
import { DrugSearchPanel } from '@/components/medications/DrugSearchPanel';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { getOfflineWriteErrorMessage } from '@/lib/offline-write-guard';
import * as drugService from '@/services/drug.service';
import type { DrugDetail } from '@/services/drug.service';

interface DrugSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number | null;
  onSelectDrug: (drug: DrugDetail) => void;
}

export function DrugSearchModal({
  open,
  onOpenChange,
  profileId,
  onSelectDrug,
}: DrugSearchModalProps) {
  const [selectedItemSeq, setSelectedItemSeq] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['drugs', 'detail', selectedItemSeq, profileId],
    queryFn: () => drugService.getDrugDetail(selectedItemSeq!, profileId),
    enabled: open && selectedItemSeq !== null,
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedItemSeq(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="의약품 통합 검색 (허가정보 · e약은요)"
      description="전문의약품(Rx)·일반의약품(OTC)을 검색하고 프로필 맞춤 DUR·주의사항을 확인하세요."
      className="max-w-2xl"
    >
      {open &&
        (selectedItemSeq !== null ? (
          detailQuery.isLoading ? (
            <div className="space-y-3">
              <OfflineNotice actionLabel="의약품 상세 및 DUR 조회" />
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={() => setSelectedItemSeq(null)}>
                  목록으로
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">의약품 상세 및 DUR 정보를 불러오는 중...</p>
            </div>
          ) : detailQuery.isError ? (
            <div className="space-y-3">
              <OfflineNotice actionLabel="의약품 상세 및 DUR 조회" />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={detailQuery.isFetching}
                  onClick={() => void detailQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  다시 시도
                </Button>
                <Button variant="outline" size="sm" onClick={() => setSelectedItemSeq(null)}>
                  목록으로
                </Button>
              </div>
              <div
                role="alert"
                className="rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                {getOfflineWriteErrorMessage(
                  detailQuery.error,
                  '의약품 상세 조회',
                  '의약품 상세 정보를 불러오지 못했습니다.',
                )}
              </div>
            </div>
          ) : detailQuery.data ? (
            <div className="space-y-4 rounded-xl border border-border-subtle bg-subtle p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {detailQuery.isFetching ? (
                  <span className="text-xs font-medium text-muted-foreground" role="status">
                    최신 의약품 및 DUR 정보를 확인하는 중...
                  </span>
                ) : (
                  <span />
                )}
                <Button variant="outline" size="sm" onClick={() => setSelectedItemSeq(null)}>
                  목록으로
                </Button>
              </div>

              <DrugDetailContent detail={detailQuery.data} />

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  onClick={() => {
                    const selected = detailQuery.data!;
                    handleClose(false);
                    onSelectDrug(selected);
                  }}
                >
                  이 약물로 등록하기
                </Button>
              </div>
            </div>
          ) : null
        ) : (
          <DrugSearchPanel
            active={open}
            onSelectItem={(item) => setSelectedItemSeq(item.itemSeq)}
            onSearchResultsChange={() => setSelectedItemSeq(null)}
          />
        ))}
    </Dialog>
  );
}
