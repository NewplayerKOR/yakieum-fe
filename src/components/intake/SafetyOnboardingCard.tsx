import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import {
  markSafetyOnboardingCompleted,
  shouldShowSafetyOnboarding,
} from '@/lib/safety-onboarding';
import * as profileService from '@/services/profile.service';
import type { ProfileDetail } from '@/services/profile.service';

interface SafetyOnboardingCardProps {
  profile: ProfileDetail;
  userId?: number | null;
  onCompleted?: (saved: boolean) => void;
}

/**
 * 이메일·소셜 로그인 신규 가입자가 홈 진입 시 기본 SELF 프로필의
 * 임신·수유 여부 및 알레르기 메모를 1회성으로 빠르게 설정하는 안전 온보딩 카드.
 */
export function SafetyOnboardingCard({
  profile,
  userId = null,
  onCompleted,
}: SafetyOnboardingCardProps) {
  const queryClient = useQueryClient();
  const [dismissedProfileId, setDismissedProfileId] = useState<number | null>(null);
  const [pregnantOrNursing, setPregnantOrNursing] = useState(Boolean(profile.pregnantOrNursing));
  const [allergyMemo, setAllergyMemo] = useState(profile.allergyMemo ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isVisible =
    dismissedProfileId !== profile.profileId &&
    shouldShowSafetyOnboarding(profile.profileId, userId);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const offlineMessage = assertOnlineForUnsupportedAction('맞춤 안전 설정 저장');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return profileService.updateProfile(profile.profileId, {
        pregnantOrNursing,
        allergyMemo: allergyMemo.trim(),
      });
    },
    onSuccess: async () => {
      markSafetyOnboardingCompleted(profile.profileId, userId);
      setDismissedProfileId(profile.profileId);
      setErrorMessage(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profiles'] }),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['medications'] }),
        queryClient.invalidateQueries({ queryKey: ['drugs'] }),
      ]);
      onCompleted?.(true);
    },
    onError: (error) => {
      setErrorMessage(
        getOfflineWriteErrorMessage(
          error,
          '맞춤 안전 설정 저장',
          '맞춤 안전 설정을 저장하지 못했습니다.',
        ),
      );
    },
  });

  if (!isVisible) {
    return null;
  }

  const handleDismiss = () => {
    markSafetyOnboardingCompleted(profile.profileId, userId);
    setDismissedProfileId(profile.profileId);
    onCompleted?.(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    saveMutation.mutate();
  };

  return (
    <section aria-label="맞춤 의약품 안전 경보 설정">
      <Card className="border-warning-border/80 border-l-4 border-l-warning-border bg-surface">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning-fg" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">맞춤 의약품 안전 경보 설정</CardTitle>
                  <Badge variant="warning" className="px-2 py-0.5 text-xs">
                    가입 직후 1회 안내
                  </Badge>
                </div>
                <CardDescription className="break-words">
                  {profile.name}님의 임신·수유 여부와 알레르기 정보를 등록해 두면 의약품 검색·처방 등록 시 DUR 금기 경보를 우선 안내합니다.
                </CardDescription>
              </div>
            </div>
            <button
              type="button"
              aria-label="맞춤 안전 설정 닫기"
              onClick={handleDismiss}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex min-h-12 items-start justify-between gap-3 rounded-xl border border-warning-border/60 bg-warning-bg/30 px-4 py-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <Label
                  htmlFor="onboarding-pregnant-or-nursing"
                  className="cursor-pointer text-sm font-bold text-foreground"
                >
                  임신·수유 중 또는 임신 계획 중
                </Label>
                <p id="onboarding-pregnant-desc" className="text-xs text-muted-foreground break-words">
                  체크하면 DUR 임부금기 의약품 조회·등록 시 위험 경보를 최우선으로 표시합니다.
                </p>
              </div>
              <input
                id="onboarding-pregnant-or-nursing"
                type="checkbox"
                checked={pregnantOrNursing}
                onChange={(event) => setPregnantOrNursing(event.target.checked)}
                aria-describedby="onboarding-pregnant-desc"
                className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onboarding-allergy-memo">알레르기 · 기저질환 메모 (선택)</Label>
              <Input
                id="onboarding-allergy-memo"
                maxLength={500}
                placeholder="예: 페니실린 계열 항생제 알레르기, 아스피린 과민증"
                value={allergyMemo}
                onChange={(event) => setAllergyMemo(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={handleDismiss}
              >
                해당 없음 · 닫기
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                aria-busy={saveMutation.isPending}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {saveMutation.isPending ? '저장 중...' : '안전 설정 저장'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
