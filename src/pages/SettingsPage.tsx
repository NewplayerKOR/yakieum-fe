import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  LogOut,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { useAuth } from '@/lib/auth';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as pushNotifications from '@/lib/push-notifications';
import { usePwaInstall } from '@/lib/pwa';
import * as userService from '@/services/user.service';

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Seoul', label: '한국 표준시 (Asia/Seoul)' },
  { value: 'Asia/Tokyo', label: '일본 표준시 (Asia/Tokyo)' },
  { value: 'America/New_York', label: '미국 동부 (America/New_York)' },
  { value: 'Europe/London', label: '영국 (Europe/London)' },
  { value: 'UTC', label: '협정 세계시 (UTC)' },
];

const settingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, '이름을 입력해 주세요.')
    .max(100, '이름은 100자 이하로 입력해 주세요.'),
  pushEnabled: z.boolean(),
  timezone: z.string().min(1, '시간대를 선택해 주세요.'),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

export function SettingsPage() {
  const { logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pwaInstall = usePwaInstall();

  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pushEnv, setPushEnv] = useState(() => pushNotifications.getPushEnvironmentStatus());
  const [hasDevicePush, setHasDevicePush] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function checkSubscription() {
      const sub = await pushNotifications.getActivePushSubscription();
      if (!cancelled) {
        setHasDevicePush(Boolean(sub));
        setPushEnv(pushNotifications.getPushEnvironmentStatus());
      }
    }
    void checkSubscription();
    return () => {
      cancelled = true;
    };
  }, []);

  const { data: me, isLoading } = useQuery({
    queryKey: ['users', 'me'],
    queryFn: userService.getMyInfo,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
    },
  });

  useEffect(() => {
    if (me) {
      reset({
        name: me.name,
        pushEnabled: me.pushEnabled,
        timezone: me.timezone,
      });
    }
  }, [me, reset]);

  const updateMutation = useMutation({
    mutationFn: async (payload: SettingsFormValues) => {
      const offlineMessage = assertOnlineForUnsupportedAction('내 정보 및 알림 설정 저장');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return userService.updateMyInfo(payload);
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(['users', 'me'], updated);
      await refreshUser();
      reset({
        name: updated.name,
        pushEnabled: updated.pushEnabled,
        timezone: updated.timezone,
      });
      if (!updated.pushEnabled) {
        const deactivated = await pushNotifications.unsubscribeWebPush().catch(() => false);
        if (deactivated) {
          setHasDevicePush(false);
          setPushMessage({
            type: 'success',
            text: '전체 알림 비활성화에 따라 이 기기의 알림 받기도 해제했습니다.',
          });
        }
      }
      setStatusMessage({ type: 'success', text: '내 정보 및 알림 설정이 저장되었습니다.' });
    },
    onError: (error) => {
      setStatusMessage({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '내 정보 및 알림 설정 저장',
          '설정을 저장하지 못했습니다.',
        ),
      });
    },
  });

  const onSubmit = async (values: SettingsFormValues) => {
    setStatusMessage(null);
    await updateMutation.mutateAsync(values).catch(() => {});
  };

  const handleSubscribePush = async () => {
    setPushMessage(null);
    const offlineMessage = assertOnlineForUnsupportedAction('기기 알림 받기 설정');
    if (offlineMessage) {
      setPushMessage({ type: 'error', text: offlineMessage });
      return;
    }
    setPushBusy(true);
    try {
      await pushNotifications.subscribeWebPush();
      setHasDevicePush(true);
      setPushEnv(pushNotifications.getPushEnvironmentStatus());
      setPushMessage({
        type: 'success',
        text: '이 기기에서 복약 알림 및 보호자 케어 알림 받기를 활성화했습니다.',
      });
    } catch (error) {
      setPushEnv(pushNotifications.getPushEnvironmentStatus());
      setPushMessage({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '기기 알림 받기 설정',
          '이 기기의 알림 설정에 실패했습니다.',
        ),
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleUnsubscribePush = async () => {
    setPushMessage(null);
    const offlineMessage = assertOnlineForUnsupportedAction('기기 알림 받기 해제');
    if (offlineMessage) {
      setPushMessage({ type: 'error', text: offlineMessage });
      return;
    }
    setPushBusy(true);
    try {
      await pushNotifications.unsubscribeWebPush();
      setHasDevicePush(false);
      setPushMessage({
        type: 'success',
        text: '이 기기의 알림 받기를 해제했습니다.',
      });
    } catch (error) {
      setPushMessage({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '기기 알림 받기 해제',
          '기기 알림 해제에 실패했습니다.',
        ),
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleLogout = async () => {
    if (logoutBusy) {
      return;
    }
    setLogoutBusy(true);
    try {
      await logout();
      queryClient.clear();
      navigate('/login', { replace: true });
    } finally {
      setLogoutBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">설정</h1>
        <p className="text-sm text-muted-foreground">
          내 계정 정보, 전체 알림 수신 여부 및 화면 테마를 관리합니다.
        </p>
      </section>

      <OfflineNotice actionLabel="내 정보 및 기기 알림 설정 저장" />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <CardTitle>내 정보 및 전체 알림 설정</CardTitle>
              <CardDescription>복약 알림 수신과 기준 시간대를 설정합니다.</CardDescription>
            </div>
            {me && <Badge variant="outline">{me.authProvider}</Badge>}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">계정 정보를 불러오는 중...</p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              {statusMessage && (
                <div
                  role={statusMessage.type === 'error' ? 'alert' : 'status'}
                  className={
                    statusMessage.type === 'success'
                      ? 'flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                      : 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                  }
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{statusMessage.text}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="settings-email">이메일</Label>
                <Input
                  id="settings-email"
                  type="email"
                  value={me?.email ?? ''}
                  disabled
                  readOnly
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-name">이름</Label>
                <Input
                  id="settings-name"
                  type="text"
                  autoComplete="name"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'settings-name-error' : undefined}
                  {...register('name')}
                />
                {errors.name && (
                  <p
                    id="settings-name-error"
                    className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errors.name.message}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-timezone">시간대 (Timezone)</Label>
                <select
                  id="settings-timezone"
                  className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  {...register('timezone')}
                >
                  {TIMEZONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <label
                htmlFor="settings-push-enabled"
                className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle bg-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-sm font-semibold text-foreground">
                    전체 복약·케어 알림 수신
                  </span>
                  <span className="block text-xs text-muted-foreground break-words">
                    정시 복약 알림 및 보호자 케어 알림을 받습니다.
                  </span>
                </div>
                <input
                  id="settings-push-enabled"
                  type="checkbox"
                  className="h-5 w-5 shrink-0 cursor-pointer"
                  {...register('pushEnabled')}
                />
              </label>

              <Button type="submit" disabled={isSubmitting || !isDirty}>
                {isSubmitting ? '저장 중...' : '변경사항 저장'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <CardTitle>이 기기에서 알림 받기</CardTitle>
              <CardDescription className="break-words">
                브라우저를 닫아도 정시 복약 알림, 다시 알림, 보호자 케어 알림을 받을 수 있습니다.
              </CardDescription>
            </div>
            <Badge
              variant={
                !pushEnv.supported
                  ? 'skipped'
                  : pushEnv.permission === 'denied'
                    ? 'missed'
                    : hasDevicePush
                      ? 'taken'
                      : 'pending'
              }
            >
              {!pushEnv.supported
                ? '미지원 환경'
                : pushEnv.permission === 'denied'
                  ? '권한 차단됨'
                  : hasDevicePush
                    ? '알림 켜짐'
                    : '알림 꺼짐'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {pushMessage && (
            <div
              role={pushMessage.type === 'error' ? 'alert' : 'status'}
              className={
                pushMessage.type === 'error'
                  ? 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                  : 'flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
              }
            >
              {pushMessage.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{pushMessage.text}</span>
            </div>
          )}

          {!pushEnv.supported ? (
            <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
              {pushEnv.message}
            </p>
          ) : pushEnv.permission === 'denied' ? (
            <div
              role="alert"
              className="rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm text-missed-fg"
            >
              브라우저 알림 권한이 차단되어 있습니다. 주소창 왼쪽 사이트 설정에서 알림 권한을
              &lsquo;허용&rsquo;으로 변경한 뒤 새로고침해 주세요.
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {!hasDevicePush ? (
                <Button
                  type="button"
                  disabled={pushBusy || me?.pushEnabled === false}
                  aria-busy={pushBusy}
                  onClick={() => void handleSubscribePush()}
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {pushBusy ? '설정 중...' : '이 기기 알림 켜기'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pushBusy}
                  aria-busy={pushBusy}
                  onClick={() => void handleUnsubscribePush()}
                >
                  <BellOff className="h-4 w-4" aria-hidden="true" />
                  {pushBusy ? '해제 중...' : '이 기기 알림 끄기'}
                </Button>
              )}
              {me?.pushEnabled === false && !hasDevicePush && (
                <span className="text-xs text-muted-foreground">
                  상단 &lsquo;전체 복약·케어 알림 수신&rsquo;을 켜면 이 기기에서 알림을 켤 수 있습니다.
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {(pwaInstall.canInstall || pwaInstall.statusMessage) && (
        <Card>
          <CardHeader>
            <CardTitle>앱 설치 (PWA)</CardTitle>
            <CardDescription>
              홈 화면이나 바탕화면에 필로그 앱을 설치해 독립 창으로 빠르게 실행합니다.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pwaInstall.canInstall && (
              <Button
                type="button"
                variant="secondary"
                aria-disabled={pwaInstall.isInstalling}
                aria-busy={pwaInstall.isInstalling}
                onClick={() => {
                  if (!pwaInstall.isInstalling) {
                    void pwaInstall.triggerInstall();
                  }
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {pwaInstall.isInstalling ? '설치 진행 중...' : '필로그 앱 설치'}
              </Button>
            )}
            {pwaInstall.statusMessage && (
              <p role="status" className="text-sm font-medium text-muted-foreground">
                {pwaInstall.statusMessage}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>복용 대상 프로필</CardTitle>
          <CardDescription>가족·어르신 프로필 추가 및 생활 시간대 슬롯을 관리합니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/profiles" className={buttonVariants({ variant: 'outline' })}>
            <Users className="h-4 w-4" aria-hidden="true" />
            프로필 관리 화면 열기
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>화면 테마 설정</CardTitle>
          <CardDescription>라이트, 다크 또는 기기 시스템 설정을 선택합니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>계정 관리</CardTitle>
          <CardDescription>현재 기기에서 안전하게 로그아웃합니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="destructive"
            disabled={logoutBusy}
            aria-busy={logoutBusy}
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {logoutBusy ? '로그아웃 중...' : '로그아웃'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
