import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { DrugDetailContent } from '@/components/medications/DrugDetailContent';
import { DrugSearchPanel } from '@/components/medications/DrugSearchPanel';
import { PillIdentifyPanel } from '@/components/medications/PillIdentifyPanel';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { getOfflineWriteErrorMessage } from '@/lib/offline-write-guard';
import * as drugService from '@/services/drug.service';
import type { DrugDetail } from '@/services/drug.service';

interface DrugSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number | null;
  onSelectDrug: (drug: DrugDetail) => void;
}

type SearchTabKey = 'name' | 'identify';

export function DrugSearchModal({
  open,
  onOpenChange,
  profileId,
  onSelectDrug,
}: DrugSearchModalProps) {
  const nameTabId = useId();
  const identifyTabId = useId();
  const nameTabRef = useRef<HTMLButtonElement>(null);
  const identifyTabRef = useRef<HTMLButtonElement>(null);

  const [activeTab, setActiveTab] = useState<SearchTabKey>('name');
  const [selectedItemSeq, setSelectedItemSeq] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['drugs', 'detail', selectedItemSeq, profileId],
    queryFn: () => drugService.getDrugDetail(selectedItemSeq!, profileId),
    enabled: open && selectedItemSeq !== null,
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedItemSeq(null);
      setActiveTab('name');
    }
    onOpenChange(nextOpen);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const nextTab: SearchTabKey = activeTab === 'name' ? 'identify' : 'name';
      setActiveTab(nextTab);
      if (nextTab === 'name') {
        nameTabRef.current?.focus();
      } else {
        identifyTabRef.current?.focus();
      }
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="의약품 통합 검색"
      description="약 이름 또는 알약의 모양·색상·각인으로 검색하고 프로필 맞춤 DUR·주의사항을 확인하세요."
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
              <CardListSkeleton label="의약품 상세 및 DUR 정보를 불러오는 중..." count={2} compact />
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
                  약물 등록
                </Button>
              </div>
            </div>
          ) : null
        ) : (
          <div className="space-y-4">
            <div
              role="tablist"
              aria-label="의약품 검색 방식"
              className="flex border-b border-border-subtle"
            >
              <button
                ref={nameTabRef}
                id={nameTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === 'name'}
                tabIndex={activeTab === 'name' ? 0 : -1}
                onClick={() => setActiveTab('name')}
                onKeyDown={handleTabKeyDown}
                className="pill-search-tab min-h-11 flex-1 cursor-pointer px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground aria-selected:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                약 이름으로 검색
              </button>
              <button
                ref={identifyTabRef}
                id={identifyTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === 'identify'}
                tabIndex={activeTab === 'identify' ? 0 : -1}
                onClick={() => setActiveTab('identify')}
                onKeyDown={handleTabKeyDown}
                className="pill-search-tab min-h-11 flex-1 cursor-pointer px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground aria-selected:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                모양·색상·각인으로 찾기
              </button>
            </div>

            <div role="tabpanel" aria-labelledby={nameTabId} hidden={activeTab !== 'name'}>
              <DrugSearchPanel
                active={open && activeTab === 'name'}
                onSelectItem={(item) => setSelectedItemSeq(item.itemSeq)}
                onSearchResultsChange={() => setSelectedItemSeq(null)}
              />
            </div>

            <div role="tabpanel" aria-labelledby={identifyTabId} hidden={activeTab !== 'identify'}>
              <PillIdentifyPanel
                active={open && activeTab === 'identify'}
                onSelectItem={(item) => setSelectedItemSeq(item.itemSeq)}
                onSearchResultsChange={() => setSelectedItemSeq(null)}
              />
            </div>
          </div>
        ))}
    </Dialog>
  );
}
