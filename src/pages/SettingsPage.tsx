import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Monitor,
  RefreshCw,
  Send,
  Shield,
  Smartphone,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationPreferencesCard } from '@/components/settings/NotificationPreferencesCard';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { SettingsFormSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as pushNotifications from '@/lib/push-notifications';
import type {
  PushDiagnosticsSnapshot,
  PushPlatformHint,
} from '@/lib/push-notifications';
import * as pwa from '@/lib/pwa';
import { runViewTransition } from '@/lib/view-transitions';
import * as notificationService from '@/services/notification.service';
import type { NotificationTestResponse } from '@/services/notification.service';
import * as userService from '@/services/user.service';
import { ApiError } from '@/types/error-codes';

export type SettingsCategoryKey = 'account' | 'notifications' | 'display' | 'security';

const SETTINGS_CATEGORIES: readonly {
  key: SettingsCategoryKey;
  title: string;
  summary: string;
  Icon: LucideIcon;
}[] = [
  {
    key: 'account',
    title: '계정 · 프로필',
    summary: '내 기본 정보·시간대 및 가족 프로필',
    Icon: Users,
  },
  {
    key: 'notifications',
    title: '알림 · 방해 금지',
    summary: '기기 푸시·세부 알림·방해 금지',
    Icon: Bell,
  },
  {
    key: 'display',
    title: '화면 · 앱 환경',
    summary: '라이트·다크 테마 및 앱 설치',
    Icon: Monitor,
  },
  {
    key: 'security',
    title: '보안 · 계정 관리',
    summary: '비밀번호 변경·로그아웃·회원탈퇴',
    Icon: Shield,
  },
];

function parseSettingsCategory(raw: string | null): SettingsCategoryKey {
  if (raw === 'notifications' || raw === 'display' || raw === 'security') {
    return raw;
  }
  return 'account';
}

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

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, '현재 비밀번호를 입력해 주세요.'),
    newPassword: z
      .string()
      .min(8, '새 비밀번호는 8자 이상 입력해 주세요.')
      .max(100, '새 비밀번호는 100자 이하로 입력해 주세요.')
      .refine((value) => !/\s/.test(value), '새 비밀번호에는 공백을 포함할 수 없습니다.'),
    confirmPassword: z.string().min(1, '새 비밀번호 확인을 입력해 주세요.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: '새 비밀번호와 일치하지 않습니다.',
  });

type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

interface DeleteAccountFormValues {
  currentPassword: string;
  agreed: boolean;
}

const PUSH_PLATFORM_LABELS: Record<PushPlatformHint, string> = {
  'android-samsung': 'Android · 삼성 인터넷',
  'android-chrome': 'Android · Chrome',
  'ios-safari': 'iOS Safari',
  desktop: 'PC 브라우저',
};

function formatPermissionBadgeLabel(permission: NotificationPermission | 'unsupported'): string {
  if (permission === 'granted') {
    return '권한: 허용';
  }
  if (permission === 'denied') {
    return '권한: 차단됨';
  }
  if (permission === 'default') {
    return '권한: 미요청';
  }
  return '권한: 미지원';
}

function formatTestNotificationFeedback(result: NotificationTestResponse): {
  type: 'success' | 'warning' | 'error';
  text: string;
} {
  if (!result.vapidEnabled) {
    return {
      type: 'error',
      text: '서버의 Web Push(VAPID) 설정이 비활성화되어 테스트 알림을 발송할 수 없습니다.',
    };
  }
  if (!result.pushEnabled) {
    return {
      type: 'warning',
      text: '전체 복약·케어 알림 수신이 꺼져 있어 테스트 알림을 보내지 않았습니다. 상단 전체 알림 설정을 켠 뒤 다시 시도해 주세요.',
    };
  }
  if (result.activeSubscriptionCount === 0 && result.goneCount === 0) {
    return {
      type: 'warning',
      text: '서버에 등록된 활성 기기 구독이 없습니다. 이 기기 알림을 껐다가 다시 켜 주세요.',
    };
  }
  if (result.sentCount > 0) {
    const details: string[] = [`활성 기기 ${result.sentCount}대로 테스트 알림을 발송했습니다.`];
    if (result.quietHoursActive) {
      details.push('방해 금지 시간대이지만 테스트 알림은 즉시 전송됩니다.');
    }
    if (result.goneCount > 0) {
      details.push(`만료된 구독 ${result.goneCount}건은 자동 정리되었습니다.`);
    }
    if (result.failedCount > 0) {
      details.push(`일부 기기 발송 실패(${result.failedCount}건)가 있습니다.`);
    }
    return {
      type: 'success',
      text: details.join(' '),
    };
  }
  if (result.goneCount > 0) {
    return {
      type: 'error',
      text: `만료된 기기 구독 ${result.goneCount}건이 감지되어 비활성화되었습니다. '이 기기 알림 끄기' 후 다시 켜서 재연결해 주세요.`,
    };
  }
  return {
    type: 'error',
    text: `테스트 알림 발송에 실패했습니다(실패 ${result.failedCount}건). 잠시 후 다시 시도하거나 기기 알림을 다시 설정해 주세요.`,
  };
}

export function SettingsPage() {
  const { logout, clearSession, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const pwaInstall = pwa.usePwaInstall();
  const pwaUpdate = pwa.usePwaUpdate();
  const [updateCheckFeedback, setUpdateCheckFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const activeCategory = parseSettingsCategory(searchParams.get('tab'));

  const handleSelectCategory = (nextKey: SettingsCategoryKey) => {
    if (nextKey === activeCategory) {
      return;
    }
    void runViewTransition(
      () => {
        setSearchParams({ tab: nextKey }, { replace: true });
      },
      { focusSelector: `[role="tabpanel"][aria-labelledby="settings-tab-${nextKey}"] h2` },
    );
  };

  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [pushEnv, setPushEnv] = useState(() => pushNotifications.getPushEnvironmentStatus());
  const [pushDiagnostics, setPushDiagnostics] = useState<PushDiagnosticsSnapshot | null>(null);
  const [hasDevicePush, setHasDevicePush] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [localOsTestBusy, setLocalOsTestBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [testPushFeedback, setTestPushFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [localOsTestFeedback, setLocalOsTestFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [guideOpenOverride, setGuideOpenOverride] = useState<{
    android?: boolean;
    ios?: boolean;
  }>({});

  useEffect(() => {
    let cancelled = false;
    async function checkSubscription() {
      const [sub, diagnostics] = await Promise.all([
        pushNotifications.getActivePushSubscription(),
        pushNotifications.getPushDiagnostics(),
      ]);
      if (!cancelled) {
        setHasDevicePush(Boolean(sub));
        setPushEnv(pushNotifications.getPushEnvironmentStatus());
        setPushDiagnostics(diagnostics);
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
    setTestPushFeedback(null);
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
      setPushDiagnostics(await pushNotifications.getPushDiagnostics());
      setPushMessage({
        type: 'success',
        text: '이 기기에서 복약 알림 및 보호자 케어 알림 받기를 활성화했습니다.',
      });
    } catch (error) {
      setPushEnv(pushNotifications.getPushEnvironmentStatus());
      setPushDiagnostics(await pushNotifications.getPushDiagnostics());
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
    setTestPushFeedback(null);
    const offlineMessage = assertOnlineForUnsupportedAction('기기 알림 받기 해제');
    if (offlineMessage) {
      setPushMessage({ type: 'error', text: offlineMessage });
      return;
    }
    setPushBusy(true);
    try {
      await pushNotifications.unsubscribeWebPush();
      setHasDevicePush(false);
      setPushDiagnostics(await pushNotifications.getPushDiagnostics());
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

  const handleSendTestPush = async () => {
    setTestPushFeedback(null);
    const offlineMessage = assertOnlineForUnsupportedAction('테스트 알림 발송');
    if (offlineMessage) {
      setTestPushFeedback({ type: 'error', text: offlineMessage });
      return;
    }
    setTestPushBusy(true);
    try {
      const result = await notificationService.sendTestNotification();
      setTestPushFeedback(formatTestNotificationFeedback(result));
    } catch (error) {
      const baseText = getOfflineWriteErrorMessage(
        error,
        '테스트 알림 발송',
        '테스트 알림을 발송하지 못했습니다.',
      );
      const isRateLimited = error instanceof ApiError && error.status === 429;
      setTestPushFeedback({
        type: 'error',
        text: isRateLimited
          ? `${baseText} (테스트 알림은 분당 최대 5회까지 발송할 수 있습니다.)`
          : baseText,
      });
    } finally {
      setTestPushBusy(false);
    }
  };

  const handleLocalOsNotificationTest = async () => {
    setLocalOsTestFeedback(null);
    setLocalOsTestBusy(true);
    try {
      const result = await pushNotifications.sendLocalOsNotificationTest();
      setLocalOsTestFeedback({
        type: result.ok ? 'success' : 'error',
        text: result.message,
      });
      setPushEnv(pushNotifications.getPushEnvironmentStatus());
      setPushDiagnostics(await pushNotifications.getPushDiagnostics());
    } finally {
      setLocalOsTestBusy(false);
    }
  };

  const canRunLocalOsTest =
    (pushEnv.supported || pushEnv.issue === 'missing-vapid-key') &&
    pushEnv.permission !== 'denied';
  const isAndroidPlatform =
    pushDiagnostics?.platformHint === 'android-samsung' ||
    pushDiagnostics?.platformHint === 'android-chrome';
  const isIosPlatform = pushDiagnostics?.platformHint === 'ios-safari';
  const androidGuideOpen = guideOpenOverride.android ?? isAndroidPlatform;
  const iosGuideOpen = guideOpenOverride.ios ?? isIosPlatform;

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onTouched',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const {
    register: registerDelete,
    handleSubmit: handleDeleteSubmit,
    reset: resetDeleteForm,
    setError: setDeleteFieldError,
    formState: { errors: deleteErrors },
  } = useForm<DeleteAccountFormValues>({
    mode: 'onTouched',
    defaultValues: {
      currentPassword: '',
      agreed: false,
    },
  });

  const isLocalAccount = me?.authProvider === 'LOCAL';

  const changePasswordMutation = useMutation({
    mutationFn: async (values: ChangePasswordFormValues) => {
      const offlineMessage = assertOnlineForUnsupportedAction('비밀번호 변경');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return userService.changeMyPassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
    },
    onSuccess: () => {
      resetPasswordForm();
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setPasswordMessage({
        type: 'success',
        text: '비밀번호가 변경되었습니다. 보안을 위해 다른 기기의 로그인 세션은 해제되었습니다.',
      });
    },
    onError: (error) => {
      setPasswordMessage({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '비밀번호 변경',
          '비밀번호를 변경하지 못했습니다.',
        ),
      });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (values: DeleteAccountFormValues) => {
      const offlineMessage = assertOnlineForUnsupportedAction('회원탈퇴');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      await pushNotifications.unsubscribeWebPush().catch(() => false);
      const payload = isLocalAccount ? { currentPassword: values.currentPassword } : {};
      return userService.deleteMyAccount(payload);
    },
    onSuccess: () => {
      setDeleteDialogOpen(false);
      clearSession();
      queryClient.clear();
      navigate('/login', { replace: true });
    },
    onError: (error) => {
      setDeleteError(
        getOfflineWriteErrorMessage(error, '회원탈퇴', '회원탈퇴를 처리하지 못했습니다.'),
      );
    },
  });

  const onChangePasswordSubmit = async (values: ChangePasswordFormValues) => {
    setPasswordMessage(null);
    await changePasswordMutation.mutateAsync(values).catch(() => {});
  };

  const handleDeleteDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && deleteAccountMutation.isPending) {
      return;
    }
    setDeleteDialogOpen(nextOpen);
    if (!nextOpen) {
      setDeleteError(null);
      setShowDeletePassword(false);
      resetDeleteForm();
    }
  };

  const onDeleteAccountSubmit = async (values: DeleteAccountFormValues) => {
    setDeleteError(null);
    if (isLocalAccount && !values.currentPassword) {
      setDeleteFieldError('currentPassword', {
        type: 'required',
        message: '현재 비밀번호를 입력해 주세요.',
      });
      return;
    }
    if (!isLocalAccount && !values.agreed) {
      setDeleteFieldError('agreed', {
        type: 'required',
        message: '탈퇴 안내 사항을 확인하고 동의해 주세요.',
      });
      return;
    }
    await deleteAccountMutation.mutateAsync(values).catch(() => {});
  };

  const handleCheckAppUpdate = async () => {
    setUpdateCheckFeedback(null);
    const result = await pwaUpdate.checkNow();
    if (result.status === 'update-available') {
      setUpdateCheckFeedback({
        type: 'info',
        text: '새 버전의 약이음이 준비되었습니다. 아래 [지금 업데이트] 버튼을 눌러 최신 버전을 적용해 주세요.',
      });
      return;
    }
    if (result.status === 'up-to-date') {
      setUpdateCheckFeedback({
        type: 'success',
        text: '현재 최신 버전의 약이음을 사용 중입니다.',
      });
      return;
    }
    if (result.status === 'offline') {
      setUpdateCheckFeedback({
        type: 'error',
        text: '현재 오프라인 상태여서 최신 버전을 확인할 수 없습니다. 인터넷 연결 후 다시 시도해 주세요.',
      });
      return;
    }
    setUpdateCheckFeedback({
      type: 'error',
      text: '최신 버전 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    });
  };

  const handleClearCacheAndReload = async () => {
    setUpdateCheckFeedback(null);
    const offlineMessage = assertOnlineForUnsupportedAction('앱 캐시 새로고침');
    if (offlineMessage) {
      setUpdateCheckFeedback({ type: 'error', text: offlineMessage });
      return;
    }
    await pwa.applyAppUpdate({ clearCaches: true });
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
    <div className="space-y-6 lg:space-y-8">
      <section className="space-y-1">
        <h1
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-foreground focus:outline-none sm:text-3xl lg:text-[2rem]"
        >
          설정
        </h1>
        <p className="text-base text-muted-foreground lg:text-[1.0625rem]">
          카테고리를 선택해 계정·알림·화면 테마·보안 설정을 관리합니다.
        </p>
      </section>

      <OfflineNotice actionLabel="내 정보 및 기기 알림 설정 저장" />

      <div className="grid grid-cols-1 gap-6 @[54rem]/main:grid-cols-[260px_minmax(0,1fr)] @[54rem]/main:items-start @[54rem]/main:gap-8 @[70rem]/main:grid-cols-[280px_minmax(0,1fr)]">
        <div
          role="tablist"
          aria-label="설정 카테고리"
          className="grid grid-cols-2 gap-2 border-b border-border-subtle pb-2 md:grid-cols-4 md:pb-1 @[54rem]/main:sticky @[54rem]/main:top-24 @[54rem]/main:flex @[54rem]/main:flex-col @[54rem]/main:gap-1.5 @[54rem]/main:rounded-2xl @[54rem]/main:border @[54rem]/main:border-border-subtle @[54rem]/main:bg-surface @[54rem]/main:p-2.5 @[54rem]/main:shadow-xs"
        >
          {SETTINGS_CATEGORIES.map(({ key, title, summary, Icon }) => {
            const isSelected = activeCategory === key;
            return (
              <button
                key={key}
                id={`settings-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectCategory(key)}
                className={
                  isSelected
                    ? 'settings-category-tab flex min-h-14 min-w-0 cursor-pointer items-start gap-2 rounded-xl bg-sage/45 px-3 py-2.5 text-left text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:gap-2.5 sm:px-3.5 md:rounded-t-xl md:rounded-b-none lg:rounded-xl lg:px-4 lg:py-3'
                    : 'settings-category-tab flex min-h-14 min-w-0 cursor-pointer items-start gap-2 rounded-xl px-3 py-2.5 text-left text-muted-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:gap-2.5 sm:px-3.5 md:rounded-t-xl md:rounded-b-none lg:rounded-xl lg:px-4 lg:py-3'
                }
              >
                <Icon
                  className={
                    isSelected
                      ? 'mt-0.5 h-4 w-4 shrink-0 text-icon-brand lg:h-5 lg:w-5'
                      : 'mt-0.5 h-4 w-4 shrink-0 text-icon-muted lg:h-5 lg:w-5'
                  }
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-foreground lg:text-base">
                    {title}
                  </span>
                  <span className="block text-xs text-caption break-words lg:text-sm">
                    {summary}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="min-w-0">

      {activeCategory === 'account' && (
        <div
          role="tabpanel"
          aria-labelledby="settings-tab-account"
          className="space-y-6"
        >
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <CardTitle id="settings-profile-heading">내 계정 기본 정보</CardTitle>
                  <CardDescription>이름, 이메일, 가입 방식 및 기준 시간대를 관리합니다.</CardDescription>
                </div>
                {me && <Badge variant="outline">{me.authProvider}</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {isLoading ? (
                <SettingsFormSkeleton label="계정 정보를 불러오는 중..." fields={3} />
              ) : (
                <form
                  aria-labelledby="settings-profile-heading"
                  onSubmit={handleSubmit(onSubmit)}
                  noValidate
                  className="space-y-4"
                >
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

                  <Button type="submit" disabled={isSubmitting || !isDirty}>
                    {isSubmitting ? '저장 중...' : '변경사항 저장'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>복용 대상 프로필</CardTitle>
              <CardDescription>
                가족·어르신 프로필 추가, 생활 시간대 슬롯 및 보호자 공유 권한을 관리합니다.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/profiles" className={buttonVariants({ variant: 'outline' })}>
                <Users className="h-4 w-4" aria-hidden="true" />
                프로필 관리 화면 열기
              </Link>
            </CardContent>
          </Card>
        </div>
      )}

      {activeCategory === 'notifications' && (
        <div
          role="tabpanel"
          aria-labelledby="settings-tab-notifications"
          className="space-y-6"
        >
          <Card>
            <CardHeader>
              <CardTitle id="settings-master-push-heading">전체 알림 수신 설정</CardTitle>
              <CardDescription>
                모든 복약 알림 및 보호자 케어 알림의 전체 수신 여부를 제어합니다.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isLoading ? (
                <SettingsFormSkeleton label="알림 설정을 불러오는 중..." fields={2} />
              ) : (
                <form
                  aria-labelledby="settings-master-push-heading"
                  onSubmit={handleSubmit(onSubmit)}
                  noValidate
                  className="space-y-4"
                >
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

              {pushDiagnostics && (
                <div
                  data-testid="push-diagnostics-summary"
                  className="space-y-2 rounded-xl border border-border-subtle bg-subtle/50 px-3.5 py-3"
                >
                  <p className="text-xs font-semibold text-foreground">현재 기기 알림 환경 진단</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-xs">
                      {PUSH_PLATFORM_LABELS[pushDiagnostics.platformHint]}
                    </Badge>
                    <Badge
                      variant={pushDiagnostics.isStandalone ? 'taken' : 'pending'}
                      className="text-xs"
                    >
                      {pushDiagnostics.isStandalone ? '홈 화면 앱(PWA)' : '브라우저 탭'}
                    </Badge>
                    <Badge
                      variant={
                        pushDiagnostics.permission === 'granted'
                          ? 'taken'
                          : pushDiagnostics.permission === 'denied'
                            ? 'missed'
                            : pushDiagnostics.permission === 'default'
                              ? 'pending'
                              : 'skipped'
                      }
                      className="text-xs"
                    >
                      {formatPermissionBadgeLabel(pushDiagnostics.permission)}
                    </Badge>
                    <Badge
                      variant={
                        pushDiagnostics.hasSubscription && pushDiagnostics.subscriptionEndpointHost
                          ? 'outline'
                          : 'skipped'
                      }
                      className="min-w-0 text-xs"
                    >
                      {pushDiagnostics.hasSubscription && pushDiagnostics.subscriptionEndpointHost ? (
                        <>
                          <span>푸시 서버:</span>
                          <code className="wrap-anywhere font-mono text-[11px]">
                            {pushDiagnostics.subscriptionEndpointHost}
                          </code>
                        </>
                      ) : (
                        '구독: 미등록'
                      )}
                    </Badge>
                    <Badge
                      variant={pushDiagnostics.appBadgeSupported ? 'info' : 'skipped'}
                      className="text-xs"
                    >
                      {pushDiagnostics.appBadgeSupported
                        ? '아이콘 배지: 지원'
                        : '아이콘 배지: 미지원'}
                    </Badge>
                  </div>
                </div>
              )}

              {!pushEnv.supported ? (
                <div className="space-y-3">
                  <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground break-words">
                    {pushEnv.message}
                  </p>
                  {canRunLocalOsTest && (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={localOsTestBusy}
                        aria-busy={localOsTestBusy}
                        className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                        onClick={() => void handleLocalOsNotificationTest()}
                      >
                        <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {localOsTestBusy ? '기기 알림창 점검 중...' : '기기 알림창 점검'}
                        </span>
                      </Button>
                    </div>
                  )}
                </div>
              ) : pushEnv.permission === 'denied' ? (
                <div
                  role="alert"
                  className="rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm text-missed-fg break-words"
                >
                  브라우저 알림 권한이 차단되어 있습니다. 주소창 왼쪽 사이트 설정에서 알림 권한을
                  &lsquo;허용&rsquo;으로 변경한 뒤 새로고침해 주세요.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                    {!hasDevicePush ? (
                      <Button
                        type="button"
                        disabled={pushBusy || localOsTestBusy || me?.pushEnabled === false}
                        aria-busy={pushBusy}
                        className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                        onClick={() => void handleSubscribePush()}
                      >
                        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{pushBusy ? '설정 중...' : '알림 켜기'}</span>
                      </Button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={pushBusy || testPushBusy || me?.pushEnabled === false}
                          aria-busy={testPushBusy}
                          className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                          onClick={() => void handleSendTestPush()}
                        >
                          <Send className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                          <span>{testPushBusy ? '테스트 알림 발송 중...' : '테스트 알림 보내기'}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={pushBusy || testPushBusy}
                          aria-busy={pushBusy}
                          className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                          onClick={() => void handleUnsubscribePush()}
                        >
                          <BellOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{pushBusy ? '해제 중...' : '이 기기 알림 끄기'}</span>
                        </Button>
                      </>
                    )}
                    {canRunLocalOsTest && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={pushBusy || localOsTestBusy}
                        aria-busy={localOsTestBusy}
                        className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                        onClick={() => void handleLocalOsNotificationTest()}
                      >
                        <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {localOsTestBusy ? '기기 알림창 점검 중...' : '기기 알림창 점검'}
                        </span>
                      </Button>
                    )}
                  </div>
                  {me?.pushEnabled === false && !hasDevicePush && (
                    <p className="text-xs text-muted-foreground break-words">
                      상단 &lsquo;전체 복약·케어 알림 수신&rsquo;을 켜면 이 기기에서 알림을 켤 수 있습니다.
                    </p>
                  )}
                </div>
              )}

              {testPushFeedback && (
                <div
                  role={testPushFeedback.type === 'error' ? 'alert' : 'status'}
                  className={
                    testPushFeedback.type === 'success'
                      ? 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                      : testPushFeedback.type === 'warning'
                        ? 'flex items-start gap-2 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm font-medium text-warning-fg'
                        : 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                  }
                >
                  {testPushFeedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{testPushFeedback.text}</span>
                </div>
              )}

              {localOsTestFeedback && (
                <div
                  data-testid="local-os-test-feedback"
                  role={localOsTestFeedback.type === 'error' ? 'alert' : 'status'}
                  className={
                    localOsTestFeedback.type === 'success'
                      ? 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                      : 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                  }
                >
                  {localOsTestFeedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{localOsTestFeedback.text}</span>
                </div>
              )}

              <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle/70 px-4 py-3.5 text-sm text-muted-foreground">
                <p className="text-base font-semibold text-foreground">기기별 알림 수신 안내</p>
                <ul className="list-disc space-y-1.5 pl-4 break-words">
                  <li>
                    상단 알림바에 알림이 보이지 않으면 먼저{' '}
                    <span className="font-semibold text-foreground">
                      &lsquo;기기 알림창 점검&rsquo;
                    </span>
                    으로 서버 없이 기기 알림 표시 기능부터 분리 확인할 수 있습니다.
                  </li>
                  <li>
                    기기의{' '}
                    <span className="font-semibold text-foreground">방해 금지 모드(집중 모드)</span>
                    와 OS 설정의 브라우저 알림 허용 상태를 확인해 주세요.
                  </li>
                  <li>
                    테스트 알림이 오지 않거나 구독 만료가 표시되면 &lsquo;이 기기 알림 끄기&rsquo;
                    후 다시 켜서 재연결해 주세요.
                  </li>
                </ul>

                <div className="space-y-2 pt-1">
                  <details
                    className="settings-guide-accordion rounded-xl border border-border-subtle bg-surface"
                    open={androidGuideOpen}
                    onToggle={(event) => {
                      const nextOpen = event.currentTarget.open;
                      setGuideOpenOverride((prev) =>
                        prev.android === nextOpen ? prev : { ...prev, android: nextOpen },
                      );
                    }}
                  >
                    <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm">
                      <ChevronDown
                        className="settings-guide-chevron h-4 w-4 shrink-0 text-icon-muted"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 break-words">
                        Android · 갤럭시 (One UI / 삼성 인터넷 · Chrome) 설정 단계
                      </span>
                    </summary>
                    <ol className="list-decimal space-y-1.5 border-t border-border-subtle px-4 py-3 pl-8 text-xs leading-relaxed text-muted-foreground break-words">
                      <li>
                        <span className="font-semibold text-foreground">
                          One UI 알림 카테고리(사이트) 팝업 허용
                        </span>
                        : 기기 설정 → 애플리케이션 → 사용 중인 브라우저(Chrome 또는 삼성 인터넷) →
                        알림 → 알림 카테고리 → 사이트(Sites)에서 알림 허용과{' '}
                        <span className="font-semibold text-foreground">팝업으로 표시</span>를 켜
                        주세요.
                      </li>
                      <li>
                        <span className="font-semibold text-foreground">
                          배터리 제한 없음 · 절전 예외 앱 등록
                        </span>
                        : 앱을 닫아도 정시 복약 알림을 받으려면 기기 설정 → 애플리케이션 →
                        브라우저/약이음 → 배터리에서{' '}
                        <span className="font-semibold text-foreground">배터리 제한 없음</span>을
                        선택하고, 배터리 → 백그라운드 사용 제한 →{' '}
                        <span className="font-semibold text-foreground">절전 예외 앱</span>에
                        추가해 주세요.
                      </li>
                      <li>
                        <span className="font-semibold text-foreground">
                          Android Chrome 앱 설치 권장
                        </span>
                        : 삼성 인터넷 웹앱에서 상단 알림바나 앱 아이콘 배지가 제한될 경우{' '}
                        <span className="font-semibold text-foreground">Android Chrome</span>으로
                        약이음을 열어 메뉴(⋮) → &lsquo;앱 설치&rsquo;로 설치한 뒤 알림을 켜는 것을
                        권장합니다.
                      </li>
                    </ol>
                  </details>

                  <details
                    className="settings-guide-accordion rounded-xl border border-border-subtle bg-surface"
                    open={iosGuideOpen}
                    onToggle={(event) => {
                      const nextOpen = event.currentTarget.open;
                      setGuideOpenOverride((prev) =>
                        prev.ios === nextOpen ? prev : { ...prev, ios: nextOpen },
                      );
                    }}
                  >
                    <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm">
                      <ChevronDown
                        className="settings-guide-chevron h-4 w-4 shrink-0 text-icon-muted"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 break-words">
                        iOS Safari (iPhone · iPad) 설정 단계
                      </span>
                    </summary>
                    <ol className="list-decimal space-y-1.5 border-t border-border-subtle px-4 py-3 pl-8 text-xs leading-relaxed text-muted-foreground break-words">
                      <li>
                        <span className="font-semibold text-foreground">홈 화면 앱 설치</span>: iOS
                        Safari 하단 공유 버튼 → &lsquo;홈 화면에 추가&rsquo;로 설치한 약이음 앱을
                        직접 실행해야 기기 알림을 받을 수 있습니다.
                      </li>
                      <li>
                        <span className="font-semibold text-foreground">iOS 알림 · 배지 허용</span>:
                        기기 설정 → 알림 → 약이음에서 알림 허용, 배너 스타일, 배지 표시가 켜져
                        있는지 확인해 주세요.
                      </li>
                    </ol>
                  </details>
                </div>
              </div>
            </CardContent>
          </Card>

          <NotificationPreferencesCard />
        </div>
      )}

      {activeCategory === 'display' && (
        <div
          role="tabpanel"
          aria-labelledby="settings-tab-display"
          className="space-y-6"
        >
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
              <CardTitle>홈 화면에 앱 설치 (PWA)</CardTitle>
              <CardDescription>
                홈 화면이나 바탕화면에 약이음 앱을 설치해 독립 창으로 빠르게 실행합니다.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pwaInstall.canInstall ? (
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
                  {pwaInstall.isInstalling ? '설치 진행 중...' : '약이음 앱 설치'}
                </Button>
              ) : (
                <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
                  {pwaInstall.statusMessage ??
                    '브라우저 주소창의 앱 설치 아이콘 또는 모바일 공유 메뉴의 "홈 화면에 추가"를 눌러 약이음을 앱처럼 사용할 수 있습니다.'}
                </p>
              )}
              {pwaInstall.canInstall && pwaInstall.statusMessage && (
                <p role="status" className="text-sm font-medium text-muted-foreground">
                  {pwaInstall.statusMessage}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <CardTitle>앱 버전 · 업데이트 관리</CardTitle>
                  <CardDescription className="break-words">
                    웹 앱은 재설치 없이 자동으로 최신 버전을 감지합니다. 필요 시 수동으로 최신
                    버전을 확인하거나 앱 캐시를 새로고침할 수 있습니다.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="min-w-0 text-xs">
                  <span>버전:</span>
                  <code className="wrap-anywhere font-mono text-[11px]">
                    {pwaUpdate.currentBuildId}
                  </code>
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {updateCheckFeedback && (
                <div
                  data-testid="app-update-check-feedback"
                  role={updateCheckFeedback.type === 'error' ? 'alert' : 'status'}
                  className={
                    updateCheckFeedback.type === 'success'
                      ? 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                      : updateCheckFeedback.type === 'info'
                        ? 'flex items-start gap-2 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-sm font-medium text-info-fg'
                        : 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                  }
                >
                  {updateCheckFeedback.type === 'error' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{updateCheckFeedback.text}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {pwaUpdate.updateAvailable && (
                  <Button
                    type="button"
                    disabled={pwaUpdate.isApplying}
                    aria-busy={pwaUpdate.isApplying}
                    className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                    onClick={() => void pwa.applyAppUpdate()}
                  >
                    <RefreshCw
                      className={
                        pwaUpdate.isApplying
                          ? 'h-4 w-4 shrink-0 motion-safe:animate-spin'
                          : 'h-4 w-4 shrink-0'
                      }
                      aria-hidden="true"
                    />
                    <span>{pwaUpdate.isApplying ? '업데이트 적용 중...' : '지금 업데이트'}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pwaUpdate.isChecking || pwaUpdate.isApplying}
                  aria-busy={pwaUpdate.isChecking}
                  className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                  onClick={() => void handleCheckAppUpdate()}
                >
                  <RefreshCw
                    className={
                      pwaUpdate.isChecking
                        ? 'h-4 w-4 shrink-0 motion-safe:animate-spin'
                        : 'h-4 w-4 shrink-0'
                    }
                    aria-hidden="true"
                  />
                  <span>{pwaUpdate.isChecking ? '버전 확인 중...' : '최신 버전 확인'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pwaUpdate.isApplying}
                  aria-busy={pwaUpdate.isApplying}
                  className="min-h-12 w-full max-w-full whitespace-normal text-center sm:w-auto"
                  onClick={() => void handleClearCacheAndReload()}
                >
                  <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>앱 캐시 새로고침</span>
                </Button>
              </div>

              <p className="text-xs text-muted-foreground break-words">
                앱 캐시 새로고침은 화면 파일만 최신으로 다시 내려받으며, 로그인 상태와 저장된 복약
                기록은 그대로 유지됩니다.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {activeCategory === 'security' && (
        <div
          role="tabpanel"
          aria-labelledby="settings-tab-security"
          className="space-y-6"
        >
          <Card>
            <CardHeader>
              <CardTitle id="settings-password-heading">비밀번호 변경</CardTitle>
              <CardDescription>
                이메일(LOCAL) 로그인 계정의 비밀번호를 안전하게 변경합니다.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isLoading ? (
                <SettingsFormSkeleton label="계정 정보를 불러오는 중..." fields={3} />
              ) : isLocalAccount ? (
                <form
                  aria-labelledby="settings-password-heading"
                  onSubmit={handlePasswordSubmit(onChangePasswordSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  {passwordMessage && (
                    <div
                      role={passwordMessage.type === 'error' ? 'alert' : 'status'}
                      className={
                        passwordMessage.type === 'success'
                          ? 'flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                          : 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                      }
                    >
                      {passwordMessage.type === 'success' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1 break-words">{passwordMessage.text}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-current-password">현재 비밀번호</Label>
                    <div className="relative">
                      <Input
                        id="settings-current-password"
                        type={showCurrentPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        aria-invalid={passwordErrors.currentPassword ? 'true' : 'false'}
                        aria-describedby={
                          passwordErrors.currentPassword
                            ? 'settings-current-password-error'
                            : undefined
                        }
                        className="pr-12"
                        {...registerPassword('currentPassword')}
                      />
                      <button
                        type="button"
                        aria-pressed={showCurrentPassword}
                        aria-label={
                          showCurrentPassword ? '현재 비밀번호 숨기기' : '현재 비밀번호 표시'
                        }
                        onClick={() => setShowCurrentPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0.5 my-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-icon-muted hover:text-icon focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {showCurrentPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {passwordErrors.currentPassword && (
                      <p
                        id="settings-current-password-error"
                        className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{passwordErrors.currentPassword.message}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-new-password">새 비밀번호</Label>
                    <div className="relative">
                      <Input
                        id="settings-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={100}
                        aria-invalid={passwordErrors.newPassword ? 'true' : 'false'}
                        aria-describedby={
                          passwordErrors.newPassword
                            ? 'settings-new-password-hint settings-new-password-error'
                            : 'settings-new-password-hint'
                        }
                        className="pr-12"
                        {...registerPassword('newPassword')}
                      />
                      <button
                        type="button"
                        aria-pressed={showNewPassword}
                        aria-label={showNewPassword ? '새 비밀번호 숨기기' : '새 비밀번호 표시'}
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0.5 my-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-icon-muted hover:text-icon focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <p id="settings-new-password-hint" className="text-xs text-muted-foreground">
                      8~100자, 공백 없이 입력해 주세요.
                    </p>
                    {passwordErrors.newPassword && (
                      <p
                        id="settings-new-password-error"
                        className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{passwordErrors.newPassword.message}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="settings-confirm-password">새 비밀번호 확인</Label>
                    <div className="relative">
                      <Input
                        id="settings-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        aria-invalid={passwordErrors.confirmPassword ? 'true' : 'false'}
                        aria-describedby={
                          passwordErrors.confirmPassword
                            ? 'settings-confirm-password-error'
                            : undefined
                        }
                        className="pr-12"
                        {...registerPassword('confirmPassword')}
                      />
                      <button
                        type="button"
                        aria-pressed={showConfirmPassword}
                        aria-label={
                          showConfirmPassword ? '새 비밀번호 확인 숨기기' : '새 비밀번호 확인 표시'
                        }
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0.5 my-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-icon-muted hover:text-icon focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {passwordErrors.confirmPassword && (
                      <p
                        id="settings-confirm-password-error"
                        className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{passwordErrors.confirmPassword.message}</span>
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    disabled={changePasswordMutation.isPending}
                    aria-busy={changePasswordMutation.isPending}
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    {changePasswordMutation.isPending ? '변경 중...' : '비밀번호 변경'}
                  </Button>
                </form>
              ) : (
                <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
                  소셜 로그인({me?.authProvider}) 계정은 해당 서비스에서 비밀번호를 관리하므로 약이음에서
                  비밀번호를 변경할 수 없습니다.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>계정 관리</CardTitle>
              <CardDescription>
                현재 기기에서 로그아웃하거나 약이음 계정을 영구 탈퇴할 수 있습니다.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={logoutBusy}
                  aria-busy={logoutBusy}
                  onClick={() => void handleLogout()}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {logoutBusy ? '로그아웃 중...' : '로그아웃'}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setDeleteError(null);
                    resetDeleteForm();
                    setDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  회원탈퇴
                </Button>
              </div>
              <p className="text-xs text-muted-foreground lg:text-sm">
                회원탈퇴 시 소유한 프로필과 복약 기록이 즉시 삭제되며 복구할 수 없습니다.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>약관 및 개인정보 보호</CardTitle>
              <CardDescription>
                약이음 서비스 이용약관과 개인정보·민감정보 처리방침을 언제든 다시 확인할 수 있습니다.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Link to="/terms" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                서비스 이용약관 보기
              </Link>
              <Link to="/privacy" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                개인정보처리방침 보기
              </Link>
            </CardContent>
          </Card>
        </div>
      )}
        </div>
      </div>

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={handleDeleteDialogOpenChange}
        title="회원탈퇴"
        description="계정과 소유 데이터가 즉시 영구 삭제되며 복구할 수 없습니다."
        dismissible={!deleteAccountMutation.isPending}
      >
        <form
          aria-labelledby="settings-delete-form-heading"
          onSubmit={handleDeleteSubmit(onDeleteAccountSubmit)}
          noValidate
          className="space-y-4"
        >
          <div
            id="settings-delete-form-heading"
            className="space-y-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm text-missed-fg"
          >
            <p className="font-semibold">탈퇴 전 삭제 및 보존 범위를 꼭 확인해 주세요.</p>
            <ul className="list-disc space-y-1 pl-5 text-xs">
              <li>
                <strong>즉시 물리 삭제 (복구 불가)</strong>: 계정 정보, 내가 소유한 모든 프로필,
                복용 약물, 스케줄, 복약 기록, 공유 설정 및 기기 알림 구독이 즉시 삭제됩니다.
              </li>
              <li>
                <strong>익명 보존</strong>: 다른 사람에게 공유받은 프로필에 내가 대리 체크한 복약
                기록은 기록 자체를 보존하며 체크 수행자 정보만 익명 처리됩니다.
              </li>
            </ul>
          </div>

          {deleteError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{deleteError}</span>
            </div>
          )}

          {isLocalAccount ? (
            <div className="space-y-1.5">
              <Label htmlFor="settings-delete-password">현재 비밀번호 확인</Label>
              <div className="relative">
                <Input
                  id="settings-delete-password"
                  type={showDeletePassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  aria-invalid={deleteErrors.currentPassword ? 'true' : 'false'}
                  aria-describedby={
                    deleteErrors.currentPassword ? 'settings-delete-password-error' : undefined
                  }
                  className="pr-12"
                  {...registerDelete('currentPassword')}
                />
                <button
                  type="button"
                  aria-pressed={showDeletePassword}
                  aria-label={showDeletePassword ? '비밀번호 숨기기' : '비밀번호 표시'}
                  onClick={() => setShowDeletePassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0.5 my-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-icon-muted hover:text-icon focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {showDeletePassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {deleteErrors.currentPassword && (
                <p
                  id="settings-delete-password-error"
                  className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{deleteErrors.currentPassword.message}</span>
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="settings-delete-agree"
                className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-foreground"
              >
                <input
                  id="settings-delete-agree"
                  type="checkbox"
                  aria-invalid={deleteErrors.agreed ? 'true' : 'false'}
                  aria-describedby={deleteErrors.agreed ? 'settings-delete-agree-error' : undefined}
                  className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer"
                  {...registerDelete('agreed')}
                />
                <span>위 삭제 및 보존 범위를 모두 확인했으며 회원탈퇴에 동의합니다.</span>
              </label>
              {deleteErrors.agreed && (
                <p
                  id="settings-delete-agree-error"
                  className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{deleteErrors.agreed.message}</span>
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              data-autofocus="true"
              disabled={deleteAccountMutation.isPending}
              onClick={() => handleDeleteDialogOpenChange(false)}
            >
              취소
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={deleteAccountMutation.isPending}
              aria-busy={deleteAccountMutation.isPending}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {deleteAccountMutation.isPending ? '탈퇴 처리 중...' : '영구 탈퇴'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
