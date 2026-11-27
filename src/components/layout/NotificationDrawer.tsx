import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Bell, CheckCheck, ExternalLink, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NotificationListSkeleton } from '@/components/ui/skeleton';
import { syncAppBadge } from '@/lib/app-badge';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { applyOptimisticNotificationList } from '@/lib/optimistic-cache';
import { closeDialogImmediate, supportsTopLayerExit } from '@/lib/top-layer';
import type { FamilyTodayDashboardResponse } from '@/services/dashboard.service';
import * as notificationService from '@/services/notification.service';
import {
  NOTIFICATION_TYPE_LABELS,
  buildNotificationTargetPath,
  type InAppNotificationItem,
  type InAppNotificationListResponse,
} from '@/services/notification.service';
import { getErrorMessage } from '@/types/error-codes';

export const NOTIFICATION_DRAWER_ID = 'notification-drawer';
const PAGE_SIZE = 20;

interface NotificationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatNotificationTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

function resolveTypeBadgeVariant(
  notificationType: string,
): 'default' | 'taken' | 'pending' | 'snoozed' | 'missed' | 'warning' {
  switch (notificationType) {
    case 'CAREGIVER_TAKEN_ALERT':
      return 'taken';
    case 'CAREGIVER_MISSED_ALERT':
      return 'missed';
    case 'LOW_STOCK_ALERT':
      return 'warning';
    case 'INTAKE_SNOOZE_REMINDER':
      return 'snoozed';
    default:
      return 'default';
  }
}

/**
 * 네이티브 <dialog> + showModal() 기반 인앱 알림 이력함 슬라이드 드로어.
 * 수동 role="dialog", aria-modal, 포커스 트랩 및 Esc keydown 리스너를 두지 않고
 * 브라우저 네이티브 모달 다이얼로그 동작에 위임한다.
 */
export function NotificationDrawer({ open, onOpenChange }: NotificationDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [extraItems, setExtraItems] = useState<InAppNotificationItem[]>([]);
  const [loadedPage, setLoadedPage] = useState(0);
  const [hasMorePages, setHasMorePages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const pressedOutsideRef = useRef(false);
  const closeEpochRef = useRef(0);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list', { unreadOnly, page: 0 }],
    queryFn: () =>
      notificationService.getNotifications({
        unreadOnly,
        page: 0,
        size: PAGE_SIZE,
      }),
    enabled: open,
    placeholderData: (previousData) => previousData,
  });

  const firstPageItems = notificationsQuery.data?.notifications.content ?? [];
  const items =
    loadedPage === 0
      ? firstPageItems
      : [
          ...firstPageItems,
          ...extraItems.filter(
            (extra) => !firstPageItems.some((first) => first.notificationId === extra.notificationId),
          ),
        ];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const canLoadMore =
    loadedPage === 0 ? Boolean(notificationsQuery.data?.notifications.hasNext) : hasMorePages;

  const finishClose = useCallback(
    (dialog: HTMLDialogElement) => {
      const hasNativeClose = typeof dialog.close === 'function';
      closeDialogImmediate(dialog);
      if (!hasNativeClose) {
        onOpenChange(false);
      }
    },
    [onOpenChange],
  );

  const closeWithTransition = useCallback(
    (dialog: HTMLDialogElement) => {
      if (!dialog.open) {
        dialog.removeAttribute('data-closing');
        return;
      }

      if (supportsTopLayerExit() || typeof dialog.getAnimations !== 'function') {
        finishClose(dialog);
        return;
      }

      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length === 0) {
        finishClose(dialog);
        return;
      }

      const epoch = ++closeEpochRef.current;
      void Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise<void>((resolve) => window.setTimeout(resolve, 400)),
      ]).then(() => {
        if (closeEpochRef.current !== epoch || !dialog.hasAttribute('data-closing')) {
          return;
        }
        finishClose(dialog);
      });
    },
    [finishClose],
  );

  const closeDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      closeWithTransition(dialog);
      return;
    }
    onOpenChange(false);
  }, [closeWithTransition, onOpenChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      closeEpochRef.current += 1;
      dialog.removeAttribute('data-closing');

      if (typeof document !== 'undefined') {
        for (const closingDialog of document.querySelectorAll<HTMLDialogElement>(
          'dialog[open][data-closing]',
        )) {
          if (closingDialog !== dialog) {
            closeDialogImmediate(closingDialog);
          }
        }
      }

      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      const preferredFocus = dialog.querySelector<HTMLElement>(
        '[data-autofocus="true"]:not([disabled]), [autofocus]:not([disabled])',
      );
      if (preferredFocus && document.activeElement !== preferredFocus) {
        preferredFocus.focus();
      }
    } else if (dialog.open) {
      closeWithTransition(dialog);
    }
  }, [open, closeWithTransition]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      onOpenChange(false);
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onOpenChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const handleCancel = (event: Event) => {
      if (
        !supportsTopLayerExit() &&
        typeof dialog.getAnimations === 'function' &&
        event.cancelable
      ) {
        event.preventDefault();
        closeWithTransition(dialog);
      }
    };
    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, [closeWithTransition]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    // `closedby="any"` 네이티브 지원 브라우저(Chrome 134+, Firefox 141+)는 기본 라이트 디스미스·cancel 경로를 사용한다.
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }
    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutsideRef.current = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(event)) {
        closeWithTransition(dialog);
      }
      pressedOutsideRef.current = false;
    };
    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [closeWithTransition]);

  const invalidateNotificationQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
    ]);
  }, [queryClient]);

  const readSingleMutation = useMutation({
    mutationFn: (notificationId: number) =>
      notificationService.markNotificationAsRead(notificationId),
    onMutate: async (notificationId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['notifications'] }),
        queryClient.cancelQueries({ queryKey: ['dashboard', 'today'] }),
      ]);

      const previousNotificationQueries =
        queryClient.getQueriesData<InAppNotificationListResponse>({
          queryKey: ['notifications'],
        });
      const previousDashboard = queryClient.getQueryData<FamilyTodayDashboardResponse>([
        'dashboard',
        'today',
      ]);
      const previousExtraItems = extraItems;

      const summaryData = queryClient.getQueryData<InAppNotificationListResponse>([
        'notifications',
        'unread-summary',
      ]);
      const previousUnreadCount = summaryData?.unreadCount ?? unreadCount;
      const nowIso = new Date().toISOString();

      for (const [key, data] of previousNotificationQueries) {
        if (!data) {
          continue;
        }
        const keyMeta = key[2] as { unreadOnly?: boolean } | undefined;
        const nextData = applyOptimisticNotificationList(data, notificationId, {
          unreadOnly: Boolean(keyMeta?.unreadOnly),
          nowIso,
        });
        queryClient.setQueryData(key, nextData);
      }

      setExtraItems((prev) =>
        prev.map((item) =>
          item.notificationId === notificationId ? { ...item, read: true, readAt: nowIso } : item,
        ),
      );

      const nextUnreadCount = Math.max(0, previousUnreadCount - 1);
      if (previousDashboard) {
        queryClient.setQueryData<FamilyTodayDashboardResponse>(['dashboard', 'today'], {
          ...previousDashboard,
          unreadNotificationCount: Math.max(0, previousDashboard.unreadNotificationCount - 1),
        });
      }
      void syncAppBadge(nextUnreadCount);

      return {
        previousNotificationQueries,
        previousDashboard,
        previousExtraItems,
        previousUnreadCount,
      };
    },
    onError: (error, _notificationId, context) => {
      if (context) {
        for (const [key, data] of context.previousNotificationQueries) {
          queryClient.setQueryData(key, data);
        }
        if (context.previousDashboard !== undefined) {
          queryClient.setQueryData(['dashboard', 'today'], context.previousDashboard);
        }
        setExtraItems(context.previousExtraItems);
        void syncAppBadge(context.previousUnreadCount);
      }
      setActionError(getErrorMessage(error, '알림 읽음 처리에 실패했습니다.'));
    },
    onSettled: async () => {
      await invalidateNotificationQueries();
    },
  });

  const readAllMutation = useMutation({
    mutationFn: async () => {
      const offlineMessage = assertOnlineForUnsupportedAction('알림 모두 읽음 처리');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return notificationService.markAllNotificationsAsRead();
    },
    onMutate: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['notifications'] }),
        queryClient.cancelQueries({ queryKey: ['dashboard', 'today'] }),
      ]);

      const previousNotificationQueries =
        queryClient.getQueriesData<InAppNotificationListResponse>({
          queryKey: ['notifications'],
        });
      const previousDashboard = queryClient.getQueryData<FamilyTodayDashboardResponse>([
        'dashboard',
        'today',
      ]);
      const previousExtraItems = extraItems;
      const summaryData = queryClient.getQueryData<InAppNotificationListResponse>([
        'notifications',
        'unread-summary',
      ]);
      const previousUnreadCount = summaryData?.unreadCount ?? unreadCount;
      const nowIso = new Date().toISOString();

      for (const [key, data] of previousNotificationQueries) {
        if (!data) {
          continue;
        }
        const nextData = applyOptimisticNotificationList(data, 'ALL', {
          unreadOnly: false,
          nowIso,
        });
        queryClient.setQueryData(key, nextData);
      }

      setExtraItems((prev) =>
        prev.map((item) => (item.read ? item : { ...item, read: true, readAt: nowIso })),
      );
      if (previousDashboard) {
        queryClient.setQueryData<FamilyTodayDashboardResponse>(['dashboard', 'today'], {
          ...previousDashboard,
          unreadNotificationCount: 0,
        });
      }
      void syncAppBadge(0);

      return {
        previousNotificationQueries,
        previousDashboard,
        previousExtraItems,
        previousUnreadCount,
      };
    },
    onSuccess: () => {
      setActionError(null);
      setExtraItems([]);
      setLoadedPage(0);
    },
    onError: (error, _variables, context) => {
      if (context) {
        for (const [key, data] of context.previousNotificationQueries) {
          queryClient.setQueryData(key, data);
        }
        if (context.previousDashboard !== undefined) {
          queryClient.setQueryData(['dashboard', 'today'], context.previousDashboard);
        }
        setExtraItems(context.previousExtraItems);
        void syncAppBadge(context.previousUnreadCount);
      }
      setActionError(
        getOfflineWriteErrorMessage(
          error,
          '알림 모두 읽음 처리',
          '알림을 모두 읽음 처리하지 못했습니다.',
        ),
      );
    },
    onSettled: async () => {
      await invalidateNotificationQueries();
    },
  });

  const handleFilterChange = (nextUnreadOnly: boolean) => {
    setActionError(null);
    setUnreadOnly(nextUnreadOnly);
    setExtraItems([]);
    setLoadedPage(0);
    setHasMorePages(false);
  };

  const handleLoadMore = async () => {
    if (loadingMore || !canLoadMore) {
      return;
    }
    setActionError(null);
    setLoadingMore(true);
    try {
      const nextPage = loadedPage + 1;
      const result = await notificationService.getNotifications({
        unreadOnly,
        page: nextPage,
        size: PAGE_SIZE,
      });
      setExtraItems((prev) => [...prev, ...result.notifications.content]);
      setLoadedPage(nextPage);
      setHasMorePages(result.notifications.hasNext);
    } catch (error) {
      setActionError(getErrorMessage(error, '이전 알림을 더 불러오지 못했습니다.'));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSelectItem = async (item: InAppNotificationItem) => {
    setActionError(null);
    if (!item.read) {
      try {
        await readSingleMutation.mutateAsync(item.notificationId);
      } catch (error) {
        setActionError(getErrorMessage(error, '알림 읽음 처리에 실패했습니다.'));
      }
    }
    const targetPath = buildNotificationTargetPath(item);
    closeDialog();
    void navigate(targetPath);
  };

  return (
    <dialog
      id={NOTIFICATION_DRAWER_ID}
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="notification-drawer-dialog shadow-2xl"
    >
      <div className="flex h-[100svh] flex-col bg-surface text-foreground">
        <header
          className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 pb-3.5 sm:px-5"
          style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top, 0px))' }}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Bell className="h-5 w-5 shrink-0 text-icon-brand" aria-hidden="true" />
            <h2 id={titleId} className="min-w-0 break-words text-lg font-bold text-foreground">
              알림 이력함
            </h2>
            {unreadCount > 0 && (
              <Badge variant="default" className="shrink-0 px-2 py-0.5 text-xs">
                미읽음 {unreadCount > 99 ? '99+' : unreadCount}
              </Badge>
            )}
          </div>
          <button
            type="button"
            autoFocus
            data-autofocus="true"
            onClick={closeDialog}
            aria-label="알림 이력함 닫기"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-subtle/60 px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-1.5" role="group" aria-label="알림 목록 필터">
            <Button
              type="button"
              size="sm"
              variant={!unreadOnly ? 'default' : 'outline'}
              aria-pressed={!unreadOnly}
              onClick={() => handleFilterChange(false)}
            >
              전체
            </Button>
            <Button
              type="button"
              size="sm"
              variant={unreadOnly ? 'default' : 'outline'}
              aria-pressed={unreadOnly}
              onClick={() => handleFilterChange(true)}
            >
              미읽음
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={unreadCount === 0 || readAllMutation.isPending}
            aria-busy={readAllMutation.isPending}
            onClick={() => readAllMutation.mutate()}
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            {readAllMutation.isPending ? '처리 중...' : '모두 읽음'}
          </Button>
        </div>

        <div
          data-testid="notification-drawer-scroll-body"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 sm:px-5"
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {actionError && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-3.5 py-2.5 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{actionError}</span>
            </div>
          )}

          {notificationsQuery.isLoading ? (
            <NotificationListSkeleton label="알림 이력을 불러오는 중입니다..." />
          ) : notificationsQuery.isError ? (
            <div className="space-y-3 py-6 text-center">
              <p role="alert" className="text-sm font-medium text-missed-fg">
                {getErrorMessage(notificationsQuery.error, '알림 이력을 불러오지 못했습니다.')}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void notificationsQuery.refetch()}
              >
                다시 시도
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-foreground">
                {unreadOnly ? '읽지 않은 알림이 없습니다.' : '최근 30일 이내 알림 이력이 없습니다.'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                복약 알림, 보호자 케어 알림, 소진 임박 알림이 여기에 기록됩니다.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li key={item.notificationId}>
                  <button
                    type="button"
                    onClick={() => void handleSelectItem(item)}
                    className={
                      item.read
                        ? 'w-full cursor-pointer rounded-xl border border-border-subtle bg-surface p-3.5 text-left transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                        : 'w-full cursor-pointer rounded-xl border border-primary/40 bg-sage/35 p-3.5 text-left transition-colors hover:bg-sage/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {!item.read && (
                          <span
                            className="inline-block h-2 w-2 shrink-0 rounded-full bg-primary"
                            aria-hidden="true"
                          />
                        )}
                        <Badge
                          variant={resolveTypeBadgeVariant(item.notificationType)}
                          className="px-2 py-0.5 text-xs"
                        >
                          {NOTIFICATION_TYPE_LABELS[item.notificationType] ?? item.notificationType}
                        </Badge>
                        {!item.read && <span className="sr-only">미읽음</span>}
                      </div>
                      <span className="text-xs tabular-nums text-caption">
                        {formatNotificationTime(item.createdAt)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-bold text-foreground break-words">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground break-words">
                      {item.body}
                    </p>
                    <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                      관련 화면으로 이동
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {canLoadMore && (
            <div className="mt-4 flex justify-center pb-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMore}
                aria-busy={loadingMore}
                onClick={() => void handleLoadMore()}
              >
                {loadingMore ? '불러오는 중...' : '더보기'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
