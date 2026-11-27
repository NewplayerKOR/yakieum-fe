import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Bell, KeyRound, ShieldCheck, UserMinus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { CopyButton } from '@/components/ui/CopyButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { useProfileContext } from '@/lib/profile';
import type { ProfileSummary } from '@/services/profile.service';
import * as shareService from '@/services/share.service';
import {
  SHARE_ROLE_LABELS,
  SHARE_STATUS_LABELS,
  type ProfileShareItem,
  type ShareInviteResponse,
  type UpdateProfileShareRequest,
} from '@/services/share.service';
import { RelationshipType, ShareRole, ShareStatus } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const inviteSchema = z.object({
  shareRole: z.enum([ShareRole.CAREGIVER_EDITOR, ShareRole.VIEWER]),
  receiveMissedAlert: z.boolean(),
  validHours: z.coerce
    .number()
    .int('정수로 입력해 주세요.')
    .min(1, '최소 1시간 이상이어야 합니다.')
    .max(168, '최대 168시간(7일)까지 설정할 수 있습니다.'),
});

type InviteFormInput = z.input<typeof inviteSchema>;
type InviteFormValues = z.output<typeof inviteSchema>;

interface ProfileShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: ProfileSummary | null;
  onFeedback?: (feedback: { type: 'success' | 'error'; text: string }) => void;
}

function formatExpiration(isoString: string | null): string {
  if (!isoString) {
    return '';
  }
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

export function ProfileShareModal({
  open,
  onOpenChange,
  profile,
  onFeedback,
}: ProfileShareModalProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { profiles, selectedProfileId, selectProfile, invalidateProfileDependents } =
    useProfileContext();

  const [issuedInvite, setIssuedInvite] = useState<ShareInviteResponse | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const profileId = profile?.profileId ?? null;
  const isOwner = profile?.myRole === 'OWNER';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormInput, unknown, InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    mode: 'onTouched',
    defaultValues: {
      shareRole: ShareRole.CAREGIVER_EDITOR,
      receiveMissedAlert: true,
      validHours: 24,
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        shareRole: ShareRole.CAREGIVER_EDITOR,
        receiveMissedAlert: true,
        validHours: 24,
      });
    }
  }, [open, profileId, reset]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setIssuedInvite(null);
      setModalError(null);
    }
    onOpenChange(nextOpen);
  };

  const sharesQuery = useQuery({
    queryKey: ['shares', profileId],
    queryFn: () => shareService.getProfileShares(profileId!),
    enabled: open && profileId !== null,
  });

  const updateShareMutation = useMutation({
    mutationFn: async ({
      shareId,
      payload,
    }: {
      shareId: number;
      payload: UpdateProfileShareRequest;
    }) => {
      const offlineMessage = assertOnlineForUnsupportedAction('공유 설정 변경');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return shareService.updateProfileShare(profileId!, shareId, payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['shares', profileId] });
      setModalError(null);
    },
    onError: (error) => {
      setModalError(
        getOfflineWriteErrorMessage(
          error,
          '공유 설정 변경',
          '공유 설정을 수정하지 못했습니다.',
        ),
      );
    },
  });

  const deleteShareMutation = useMutation({
    mutationFn: async ({ shareId }: { shareId: number; isLeaving: boolean }) => {
      const offlineMessage = assertOnlineForUnsupportedAction('공유 해제');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return shareService.deleteProfileShare(profileId!, shareId);
    },
    onSuccess: async (_data, variables) => {
      if (variables.isLeaving) {
        const remaining = profiles.filter((item) => item.profileId !== profileId);
        await queryClient.invalidateQueries({ queryKey: ['profiles'] });
        if (selectedProfileId === profileId && remaining.length > 0) {
          const fallback =
            remaining.find((item) => item.relationship === RelationshipType.SELF) ?? remaining[0];
          await selectProfile(fallback.profileId);
        } else {
          await invalidateProfileDependents();
        }
        onFeedback?.({
          type: 'success',
          text: `'${profile?.name ?? '공유'}' 프로필 공유에서 나갔습니다.`,
        });
        handleDialogOpenChange(false);
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ['shares', profileId] });
      setModalError(null);
    },
    onError: (error) => {
      setModalError(
        getOfflineWriteErrorMessage(error, '공유 해제', '공유 해제에 실패했습니다.'),
      );
    },
  });

  const onCreateInvite = async (values: InviteFormValues) => {
    if (!profileId || !isOwner) {
      return;
    }
    setModalError(null);
    const offlineMessage = assertOnlineForUnsupportedAction('공유 코드 발급');
    if (offlineMessage) {
      setModalError(offlineMessage);
      return;
    }
    try {
      const created = await shareService.createShareInvite(profileId, {
        shareRole: values.shareRole,
        receiveMissedAlert: values.receiveMissedAlert,
        validHours: values.validHours,
      });
      setIssuedInvite(created);
      await queryClient.invalidateQueries({ queryKey: ['shares', profileId] });
    } catch (error) {
      setModalError(
        getOfflineWriteErrorMessage(error, '공유 코드 발급', '공유 코드를 발급하지 못했습니다.'),
      );
    }
  };

  const isMyShareRow = (item: ProfileShareItem): boolean => {
    if (!user) {
      return false;
    }
    if (item.sharedUserId !== null && item.sharedUserId === user.userId) {
      return true;
    }
    return Boolean(item.sharedUserEmail && item.sharedUserEmail === user.email);
  };

  const shares = sharesQuery.data ?? [];
  const isBusy = updateShareMutation.isPending || deleteShareMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title={profile ? `${profile.name} 프로필 공유 관리` : '프로필 공유 관리'}
      description={
        isOwner
          ? '공유 코드를 발급하고 이 프로필을 함께 보는 보호자(공유 대상자)의 권한과 미복용 알림 수신 여부를 관리합니다.'
          : '공유 중인 보호자 현황과 본인의 미복용 케어 알림 설정을 확인합니다.'
      }
      className="max-w-2xl"
    >
      <div className="space-y-5">
        <OfflineNotice actionLabel="공유 코드 발급 및 공유 설정 변경" />
        {modalError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{modalError}</span>
          </div>
        )}

        {isOwner && (
          <section className="space-y-4 rounded-xl border border-border-subtle bg-subtle p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="text-base font-bold text-foreground">프로필 공유 코드 발급</h3>
            </div>

            <form onSubmit={handleSubmit(onCreateInvite)} noValidate className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="invite-share-role">부여할 권한</Label>
                  <select
                    id="invite-share-role"
                    autoFocus={isOwner}
                    data-autofocus={isOwner ? 'true' : undefined}
                    className="flex min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                    {...register('shareRole')}
                  >
                    <option value={ShareRole.CAREGIVER_EDITOR}>
                      공동 관리자 (복약 체크·약물/스케줄 편집)
                    </option>
                    <option value={ShareRole.VIEWER}>열람 전용 (조회 및 미복용 알림 수신)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="invite-valid-hours">초대 코드 입력 가능 시간 (시간)</Label>
                  <Input
                    id="invite-valid-hours"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={168}
                    aria-invalid={Boolean(errors.validHours)}
                    aria-describedby={
                      errors.validHours
                        ? 'invite-valid-hours-help invite-valid-hours-error'
                        : 'invite-valid-hours-help'
                    }
                    {...register('validHours')}
                  />
                  <p id="invite-valid-hours-help" className="text-xs text-muted-foreground break-words">
                    상대방이 이 시간 안에 코드를 입력해야 연결됩니다. 한 번 연결된 공유는 직접 해제하기 전까지 계속 유지됩니다.
                  </p>
                  {errors.validHours && (
                    <p
                      id="invite-valid-hours-error"
                      className="text-xs font-medium text-missed-fg"
                    >
                      {errors.validHours.message}
                    </p>
                  )}
                </div>
              </div>

              <label
                htmlFor="invite-receive-missed"
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5"
              >
                <span className="text-sm font-medium text-foreground">
                  공유 대상자 미복용 케어 알림 기본 수신
                </span>
                <input
                  id="invite-receive-missed"
                  type="checkbox"
                  className="h-5 w-5 shrink-0 cursor-pointer"
                  {...register('receiveMissedAlert')}
                />
              </label>

              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? '발급 중...' : '공유 코드 발급'}
              </Button>
            </form>

            {issuedInvite && (
              <div className="space-y-2 rounded-xl border border-sage-border bg-sage px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-sage-foreground">
                      새로 발급된 공유 코드 ({SHARE_ROLE_LABELS[issuedInvite.shareRole]})
                    </span>
                    <span className="font-mono text-lg font-bold tracking-wide text-foreground">
                      {issuedInvite.inviteCode}
                    </span>
                  </div>
                  <CopyButton text={issuedInvite.inviteCode} label="코드 복사" copiedLabel="복사됨" />
                </div>
                <p className="text-xs text-muted-foreground">
                  코드 입력 마감 시각: {formatExpiration(issuedInvite.inviteExpiresAt)} · 한 번 연결된 공유는 직접 해제하기 전까지 계속 유지됩니다.
                </p>
              </div>
            )}
          </section>
        )}

        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-base font-bold text-foreground">공유 대상자 및 대기 중인 코드</h3>
          </div>

          {sharesQuery.isLoading ? (
            <CardListSkeleton label="공유 목록을 불러오는 중..." count={2} compact />
          ) : sharesQuery.isError ? (
            <p role="alert" className="text-sm font-medium text-missed-fg">
              {getErrorMessage(sharesQuery.error, '공유 목록을 불러오지 못했습니다.')}
            </p>
          ) : shares.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-5 text-center text-sm text-muted-foreground">
              아직 공유 대상자나 등록 대기 중인 코드가 없습니다.
            </div>
          ) : (
            <ul className="space-y-3">
              {shares.map((item) => {
                const mine = isMyShareRow(item);
                const canToggleAlert = isOwner || (mine && item.status === ShareStatus.ACCEPTED);
                const canRemove = isOwner || (mine && item.status === ShareStatus.ACCEPTED);

                return (
                  <li
                    key={item.shareId}
                    className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 break-words text-sm font-bold text-foreground">
                            {item.status === ShareStatus.PENDING
                              ? '공유 등록 대기'
                              : (item.sharedUserName ?? '공유 보호자')}
                          </span>
                          {mine && <Badge variant="taken">내 공유</Badge>}
                          <Badge
                            variant={item.status === ShareStatus.ACCEPTED ? 'default' : 'pending'}
                          >
                            {SHARE_STATUS_LABELS[item.status]}
                          </Badge>
                          <Badge variant="outline">{SHARE_ROLE_LABELS[item.shareRole]}</Badge>
                        </div>

                        {item.sharedUserEmail && (
                          <p className="text-xs text-muted-foreground break-all">
                            {item.sharedUserEmail}
                          </p>
                        )}

                        {item.status === ShareStatus.PENDING && item.inviteCode && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <code className="rounded-lg bg-subtle px-2.5 py-1 font-mono text-xs font-semibold text-foreground">
                              {item.inviteCode}
                            </code>
                            <CopyButton text={item.inviteCode} label="복사" copiedLabel="복사됨" />
                            {item.inviteExpiresAt && (
                              <span className="text-xs text-caption">
                                만료: {formatExpiration(item.inviteExpiresAt)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {canRemove && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            deleteShareMutation.mutate({
                              shareId: item.shareId,
                              isLeaving: !isOwner && mine,
                            })
                          }
                        >
                          <UserMinus className="h-4 w-4" aria-hidden="true" />
                          {isOwner
                            ? item.status === ShareStatus.PENDING
                              ? '발급 취소'
                              : '권한 회수'
                            : '공유 나가기'}
                        </Button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3">
                      {isOwner && (
                        <div className="flex items-center gap-2">
                          <Label htmlFor={`share-role-${item.shareId}`} className="text-xs">
                            권한 변경
                          </Label>
                          <select
                            id={`share-role-${item.shareId}`}
                            aria-label={`${item.sharedUserName ?? `공유 #${item.shareId}`} 권한 변경`}
                            value={item.shareRole}
                            disabled={isBusy}
                            onChange={(event) => {
                              const nextRole = event.target.value as ShareRole;
                              updateShareMutation.mutate({
                                shareId: item.shareId,
                                payload: {
                                  shareRole: nextRole,
                                  receiveMissedAlert: item.receiveMissedAlert,
                                },
                              });
                            }}
                            className="min-h-11 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <option value={ShareRole.CAREGIVER_EDITOR}>공동 관리자</option>
                            <option value={ShareRole.VIEWER}>열람 전용</option>
                          </select>
                        </div>
                      )}

                      {canToggleAlert ? (
                        <label
                          htmlFor={`share-alert-${item.shareId}`}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-subtle px-3 py-1.5 text-xs font-medium text-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
                        >
                          <Bell className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>미복용 케어 알림 수신</span>
                          <input
                            id={`share-alert-${item.shareId}`}
                            type="checkbox"
                            checked={item.receiveMissedAlert}
                            disabled={isBusy}
                            onChange={(event) => {
                              const nextAlert = event.target.checked;
                              const payload: UpdateProfileShareRequest = isOwner
                                ? { shareRole: item.shareRole, receiveMissedAlert: nextAlert }
                                : { receiveMissedAlert: nextAlert };
                              updateShareMutation.mutate({
                                shareId: item.shareId,
                                payload,
                              });
                            }}
                            className="h-4 w-4 cursor-pointer"
                          />
                        </label>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          미복용 알림: {item.receiveMissedAlert ? '수신 ON' : '수신 OFF'}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            autoFocus={!isOwner}
            data-autofocus={!isOwner ? 'true' : undefined}
            onClick={() => handleDialogOpenChange(false)}
          >
            닫기
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
