import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { useProfileContext } from '@/lib/profile';
import * as shareService from '@/services/share.service';
import type { AcceptShareInviteResponse } from '@/services/share.service';

const acceptInviteSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .min(1, '공유 코드를 입력해 주세요.')
    .transform((value) => value.toUpperCase())
    .refine(
      (value) => /^YI-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value),
      'YI-XXXX-XXXX 형식의 공유 코드를 입력해 주세요.',
    ),
});

type AcceptInviteFormValues = z.infer<typeof acceptInviteSchema>;

interface ShareAcceptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccepted: (accepted: AcceptShareInviteResponse) => void;
}

export function ShareAcceptModal({ open, onOpenChange, onAccepted }: ShareAcceptModalProps) {
  const queryClient = useQueryClient();
  const { selectProfile, invalidateProfileDependents } = useProfileContext();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInviteFormValues>({
    resolver: zodResolver(acceptInviteSchema),
    mode: 'onTouched',
    defaultValues: { inviteCode: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ inviteCode: '' });
    }
  }, [open, reset]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setServerError(null);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async (values: AcceptInviteFormValues) => {
    setServerError(null);
    const offlineMessage = assertOnlineForUnsupportedAction('공유 코드 등록');
    if (offlineMessage) {
      setServerError(offlineMessage);
      return;
    }
    try {
      const accepted = await shareService.acceptShareInvite({
        inviteCode: values.inviteCode,
      });
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      await invalidateProfileDependents();
      await selectProfile(accepted.profileId);
      onAccepted(accepted);
      onOpenChange(false);
    } catch (error) {
      setServerError(
        getOfflineWriteErrorMessage(error, '공유 코드 등록', '공유 코드 등록에 실패했습니다.'),
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title="공유 코드로 프로필 등록"
      description="가족이나 보호자에게 전달받은 YI-XXXX-XXXX 형식의 공유 코드를 입력하면, 해당 프로필을 함께 확인·관리할 수 있습니다."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <OfflineNotice actionLabel="공유 코드 등록" />

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="accept-invite-code">전달받은 공유 코드</Label>
          <Input
            id="accept-invite-code"
            autoFocus
            data-autofocus="true"
            placeholder="YI-9F8A-2C4B"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="done"
            className="font-mono uppercase"
            aria-invalid={Boolean(errors.inviteCode)}
            aria-describedby={errors.inviteCode ? 'accept-invite-code-error' : undefined}
            {...register('inviteCode')}
          />
          {errors.inviteCode && (
            <p
              id="accept-invite-code-error"
              className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errors.inviteCode.message}</span>
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => handleDialogOpenChange(false)}>
            취소
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '확인 중...' : '프로필 공유받기'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
