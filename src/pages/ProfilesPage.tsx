import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Edit3,
  KeyRound,
  Plus,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ProfileShareModal } from '@/components/shares/ProfileShareModal';
import { ShareAcceptModal } from '@/components/shares/ShareAcceptModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { ProfileAvatar } from '@/components/ui/profile-avatar';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { TimePicker } from '@/components/ui/time-picker';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { useProfileContext } from '@/lib/profile';
import { getLocalDateString } from '@/services/intake.service';
import * as profileService from '@/services/profile.service';
import {
  AGE_GROUP_LABELS,
  RELATIONSHIP_LABELS,
  formatTimeForInput,
  type ProfileDetail,
  type ProfileSummary,
} from '@/services/profile.service';
import { PROFILE_ROLE_LABELS, type AcceptShareInviteResponse } from '@/services/share.service';
import { Gender, RelationshipType } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, '프로필 이름을 입력해 주세요.')
    .max(50, '이름은 50자 이하로 입력해 주세요.'),
  relationship: z.enum([
    RelationshipType.SELF,
    RelationshipType.PARENT,
    RelationshipType.CHILD,
    RelationshipType.SPOUSE,
    RelationshipType.PATIENT,
    RelationshipType.OTHER,
  ]),
  birthDate: z.string().optional(),
  gender: z.union([z.enum([Gender.MALE, Gender.FEMALE, Gender.OTHER]), z.literal('')]).optional(),
  pregnantOrNursing: z.boolean(),
  allergyMemo: z.string().max(500, '메모는 500자 이하로 입력해 주세요.').optional(),
  morningSlotTime: z.string().regex(/^\d{2}:\d{2}$/, 'HH:mm 형식으로 입력해 주세요.'),
  lunchSlotTime: z.string().regex(/^\d{2}:\d{2}$/, 'HH:mm 형식으로 입력해 주세요.'),
  dinnerSlotTime: z.string().regex(/^\d{2}:\d{2}$/, 'HH:mm 형식으로 입력해 주세요.'),
  bedtimeSlotTime: z.string().regex(/^\d{2}:\d{2}$/, 'HH:mm 형식으로 입력해 주세요.'),
  missedThresholdMinutes: z.coerce
    .number()
    .int('정수로 입력해 주세요.')
    .min(10, '최소 10분 이상이어야 합니다.')
    .max(720, '최대 720분(12시간) 이하로 입력해 주세요.'),
});

type ProfileFormInput = z.input<typeof profileSchema>;
type ProfileFormValues = z.output<typeof profileSchema>;

const DEFAULT_FORM_VALUES: ProfileFormInput = {
  name: '',
  relationship: RelationshipType.PARENT,
  birthDate: '',
  gender: '',
  pregnantOrNursing: false,
  allergyMemo: '',
  morningSlotTime: '08:00',
  lunchSlotTime: '12:30',
  dinnerSlotTime: '18:30',
  bedtimeSlotTime: '22:30',
  missedThresholdMinutes: 120,
};

function ProfileFormModal({
  open,
  onOpenChange,
  editingDetail,
  readOnly,
  onSaved,
  onImageUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingDetail: ProfileDetail | null;
  readOnly: boolean;
  onSaved: (profile: ProfileDetail, isNew: boolean) => void;
  onImageUpdated: (profile: ProfileDetail) => void | Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingImageState, setPendingImageState] = useState<{
    profileId: number;
    file: File;
    previewUrl: string | null;
  } | null>(null);
  const [imageBusy, setImageBusy] = useState<'upload' | 'delete' | null>(null);
  const [imageFeedbackState, setImageFeedbackState] = useState<{
    profileId: number;
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    mode: 'onTouched',
    defaultValues: DEFAULT_FORM_VALUES,
  });

  const isPregnantOrNursing = useWatch({ control, name: 'pregnantOrNursing' });
  const watchedName = useWatch({ control, name: 'name' });

  const editingProfileId = editingDetail?.profileId ?? null;
  const currentImageUrl = editingDetail?.profileImageUrl ?? null;
  const activePendingImage =
    editingProfileId !== null && pendingImageState?.profileId === editingProfileId
      ? pendingImageState
      : null;
  const pendingImageFile = activePendingImage?.file ?? null;
  const previewObjectUrl = activePendingImage?.previewUrl ?? null;
  const imageFeedback =
    editingProfileId !== null && imageFeedbackState?.profileId === editingProfileId
      ? imageFeedbackState
      : null;

  useEffect(() => {
    const objectUrl = pendingImageState?.previewUrl ?? null;
    return () => {
      if (objectUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [pendingImageState]);

  const clearPendingImageSelection = () => {
    setPendingImageState(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
    if (editingDetail) {
      reset({
        name: editingDetail.name,
        relationship: editingDetail.relationship,
        birthDate: editingDetail.birthDate ?? '',
        gender: editingDetail.gender ?? '',
        pregnantOrNursing: Boolean(editingDetail.pregnantOrNursing),
        allergyMemo: editingDetail.allergyMemo ?? '',
        morningSlotTime: formatTimeForInput(editingDetail.morningSlotTime, '08:00'),
        lunchSlotTime: formatTimeForInput(editingDetail.lunchSlotTime, '12:30'),
        dinnerSlotTime: formatTimeForInput(editingDetail.dinnerSlotTime, '18:30'),
        bedtimeSlotTime: formatTimeForInput(editingDetail.bedtimeSlotTime, '22:30'),
        missedThresholdMinutes: editingDetail.missedThresholdMinutes,
      });
    } else {
      reset(DEFAULT_FORM_VALUES);
    }
  }, [editingDetail, open, reset]);

  const handleImageFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (!editingDetail) {
      return;
    }
    const file = event.target.files?.[0] ?? null;
    setImageFeedbackState(null);
    if (!file) {
      clearPendingImageSelection();
      return;
    }
    const validationError = profileService.validateProfileImageFile(file);
    if (validationError) {
      clearPendingImageSelection();
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'error',
        text: validationError,
      });
      return;
    }
    const nextPreviewUrl =
      typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
    setPendingImageState({
      profileId: editingDetail.profileId,
      file,
      previewUrl: nextPreviewUrl,
    });
  };

  const handleUploadProfileImage = async () => {
    if (!editingDetail || readOnly || !pendingImageFile || imageBusy) {
      return;
    }
    setImageFeedbackState(null);
    const offlineMessage = assertOnlineForUnsupportedAction('프로필 이미지 업로드');
    if (offlineMessage) {
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'error',
        text: offlineMessage,
      });
      return;
    }
    const validationError = profileService.validateProfileImageFile(pendingImageFile);
    if (validationError) {
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'error',
        text: validationError,
      });
      return;
    }

    setImageBusy('upload');
    try {
      const updated = await profileService.uploadProfileImage(
        editingDetail.profileId,
        pendingImageFile,
      );
      clearPendingImageSelection();
      await onImageUpdated(updated);
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'success',
        text: '프로필 이미지를 저장했습니다.',
      });
    } catch (error) {
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '프로필 이미지 업로드',
          '프로필 이미지를 업로드하지 못했습니다.',
        ),
      });
    } finally {
      setImageBusy(null);
    }
  };

  const handleDeleteProfileImage = async () => {
    if (!editingDetail || readOnly || !currentImageUrl || imageBusy) {
      return;
    }
    setImageFeedbackState(null);
    const offlineMessage = assertOnlineForUnsupportedAction('프로필 이미지 삭제');
    if (offlineMessage) {
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'error',
        text: offlineMessage,
      });
      return;
    }

    setImageBusy('delete');
    try {
      const updated = await profileService.deleteProfileImage(editingDetail.profileId);
      clearPendingImageSelection();
      await onImageUpdated(updated);
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'success',
        text: '프로필 이미지를 삭제하고 기본 아바타로 복원했습니다.',
      });
    } catch (error) {
      setImageFeedbackState({
        profileId: editingDetail.profileId,
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '프로필 이미지 삭제',
          '프로필 이미지를 삭제하지 못했습니다.',
        ),
      });
    } finally {
      setImageBusy(null);
    }
  };

  const onSubmit = async (values: ProfileFormValues) => {
    if (readOnly) {
      return;
    }
    setServerError(null);
    const actionLabel = editingDetail ? '프로필 수정' : '새 프로필 등록';
    const offlineMessage = assertOnlineForUnsupportedAction(actionLabel);
    if (offlineMessage) {
      setServerError(offlineMessage);
      return;
    }
    const trimmedAllergyMemo = values.allergyMemo?.trim() ?? '';
    const payload = {
      name: values.name,
      relationship: values.relationship,
      // 백엔드 PATCH는 gender="" 입력을 400으로 거부하므로 미선택 시 필드를 생략하고, allergyMemo만 "" 전송으로 초기화한다
      birthDate: values.birthDate ? values.birthDate : undefined,
      gender: values.gender ? values.gender : undefined,
      pregnantOrNursing: values.pregnantOrNursing,
      allergyMemo: editingDetail ? trimmedAllergyMemo : trimmedAllergyMemo || undefined,
      morningSlotTime: values.morningSlotTime,
      lunchSlotTime: values.lunchSlotTime,
      dinnerSlotTime: values.dinnerSlotTime,
      bedtimeSlotTime: values.bedtimeSlotTime,
      missedThresholdMinutes: values.missedThresholdMinutes,
    };

    try {
      if (editingDetail) {
        const updated = await profileService.updateProfile(editingDetail.profileId, payload);
        onSaved(updated, false);
      } else {
        const created = await profileService.createProfile(payload);
        onSaved(created, true);
      }
      onOpenChange(false);
    } catch (error) {
      setServerError(
        getOfflineWriteErrorMessage(
          error,
          editingDetail ? '프로필 수정' : '새 프로필 등록',
          '프로필 저장에 실패했습니다.',
        ),
      );
    }
  };

  const title = editingDetail
    ? readOnly
      ? '프로필 상세 정보'
      : '프로필 수정'
    : '새 복용 대상 프로필 추가';

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && imageBusy !== null) {
      return;
    }
    if (!nextOpen) {
      setServerError(null);
      setImageFeedbackState(null);
      clearPendingImageSelection();
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title={title}
      description="기본 정보와 아침·점심·저녁·취침전 생활 시간대 슬롯을 설정합니다."
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {!readOnly && (
          <OfflineNotice actionLabel={editingDetail ? '프로필 수정' : '새 프로필 등록'} />
        )}

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        {editingDetail ? (
          <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle/60 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <ProfileAvatar
                name={watchedName || editingDetail.name}
                imageUrl={previewObjectUrl ?? currentImageUrl}
                size="2xl"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Camera className="h-4 w-4 shrink-0 text-icon-brand" aria-hidden="true" />
                  <p className="text-base font-semibold text-foreground">프로필 사진</p>
                </div>
                {readOnly ? (
                  <p className="text-sm text-muted-foreground break-words">
                    열람 전용 권한에서는 프로필 사진을 변경할 수 없습니다.
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground break-words">
                      JPG, PNG, WEBP 형식(최대 5MB)을 지원
                    </p>
                    <Label htmlFor="profile-avatar-file" className="sr-only">
                      프로필 이미지 파일 선택
                    </Label>
                    <input
                      ref={imageInputRef}
                      id="profile-avatar-file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={imageBusy !== null}
                      onChange={handleImageFileChange}
                      className="block w-full min-w-0 cursor-pointer rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-sage file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sage-foreground disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                    />
                    {pendingImageFile && (
                      <p className="text-xs font-medium text-primary break-words">
                        선택됨: {pendingImageFile.name} (
                        {(pendingImageFile.size / 1024 / 1024).toFixed(2)}MB)
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!pendingImageFile || imageBusy !== null}
                        aria-busy={imageBusy === 'upload'}
                        onClick={() => void handleUploadProfileImage()}
                      >
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        {imageBusy === 'upload' ? '업로드 중...' : '이미지 업로드'}
                      </Button>
                      {pendingImageFile && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={imageBusy !== null}
                          onClick={clearPendingImageSelection}
                        >
                          선택 취소
                        </Button>
                      )}
                      {currentImageUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={imageBusy !== null}
                          aria-busy={imageBusy === 'delete'}
                          onClick={() => void handleDeleteProfileImage()}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          {imageBusy === 'delete' ? '삭제 중...' : '사진 삭제'}
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {imageFeedback && (
              <div
                role={imageFeedback.type === 'error' ? 'alert' : 'status'}
                className={
                  imageFeedback.type === 'success'
                    ? 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-3.5 py-2.5 text-xs font-medium text-taken-fg'
                    : 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-3.5 py-2.5 text-xs font-medium text-missed-fg'
                }
              >
                {imageFeedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 break-words">{imageFeedback.text}</span>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl border border-border-subtle bg-subtle/60 px-3.5 py-2.5 text-sm text-muted-foreground break-words">
            프로필을 생성한 뒤 수정 화면에서 프로필 사진을 등록할 수 있습니다.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">이름 (별칭)</Label>
            <Input
              id="profile-name"
              autoFocus={!readOnly}
              data-autofocus={!readOnly ? 'true' : undefined}
              placeholder="예: 어머니"
              disabled={readOnly}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'profile-name-error' : undefined}
              {...register('name')}
            />
            {errors.name && (
              <p id="profile-name-error" className="text-sm font-medium text-missed-fg">
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="profile-relationship">관계</Label>
            <select
              id="profile-relationship"
              disabled={readOnly || editingDetail?.relationship === RelationshipType.SELF}
              className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
              {...register('relationship')}
            >
              {Object.entries(RELATIONSHIP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="profile-birthdate">생년월일</Label>
            <Controller
              control={control}
              name="birthDate"
              render={({ field }) => (
                <DatePicker
                  ref={field.ref}
                  id="profile-birthdate"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={readOnly}
                  maxDate={getLocalDateString()}
                  allowClear
                  ariaInvalid={Boolean(errors.birthDate)}
                  ariaDescribedBy={errors.birthDate ? 'profile-birthdate-error' : undefined}
                  placeholder="생년월일 선택"
                />
              )}
            />
            {errors.birthDate && (
              <p id="profile-birthdate-error" className="text-sm font-medium text-missed-fg">
                {errors.birthDate.message}
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="profile-gender">성별</Label>
            <select
              id="profile-gender"
              disabled={readOnly}
              className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
              {...register('gender')}
            >
              <option value="">선택 안 함</option>
              <option value={Gender.MALE}>남성</option>
              <option value={Gender.FEMALE}>여성</option>
              <option value={Gender.OTHER}>기타</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="profile-allergy">알레르기 · 기저질환 메모</Label>
          <Input
            id="profile-allergy"
            maxLength={500}
            placeholder="예: 페니실린 계열 항생제 알레르기, 고혈압"
            disabled={readOnly}
            aria-invalid={Boolean(errors.allergyMemo)}
            aria-describedby={errors.allergyMemo ? 'profile-allergy-error' : undefined}
            {...register('allergyMemo')}
          />
          {errors.allergyMemo && (
            <p id="profile-allergy-error" className="text-sm font-medium text-missed-fg">
              {errors.allergyMemo.message}
            </p>
          )}
        </div>

        <div
          className={
            isPregnantOrNursing
              ? 'space-y-2.5 rounded-xl border border-danger-border border-l-4 border-l-danger-border bg-danger-bg/50 px-4 py-3.5'
              : 'space-y-2.5 rounded-xl border border-warning-border/70 border-l-4 border-l-warning-border bg-warning-bg/40 px-4 py-3.5'
          }
        >
          <div className="flex min-h-12 items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <ShieldAlert
                className={
                  isPregnantOrNursing
                    ? 'mt-0.5 h-5 w-5 shrink-0 text-danger-fg'
                    : 'mt-0.5 h-5 w-5 shrink-0 text-warning-fg'
                }
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Label
                    htmlFor="profile-pregnant-or-nursing"
                    className={
                      readOnly
                        ? 'text-sm font-bold text-foreground'
                        : 'cursor-pointer text-sm font-bold text-foreground'
                    }
                  >
                    임신·수유 중 또는 임신 계획 중
                  </Label>
                  <Badge variant={isPregnantOrNursing ? 'danger' : 'warning'} className="px-2 py-0.5 text-xs">
                    안전 필수 확인
                  </Badge>
                </div>
                <p id="profile-pregnant-desc" className="text-xs text-muted-foreground break-words">
                  임신·수유 중이거나 임신을 계획(준비) 중인 경우 켜 두세요. 활성화하면 DUR 임부금기 의약품 조회·등록 시 위험 경보를 우선 안내합니다.
                </p>
              </div>
            </div>
            <input
              id="profile-pregnant-or-nursing"
              type="checkbox"
              disabled={readOnly}
              aria-describedby="profile-pregnant-desc"
              className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
              {...register('pregnantOrNursing')}
            />
          </div>

          {isPregnantOrNursing && (
            <p
              role="status"
              className="rounded-lg border border-danger-border/60 bg-surface/80 px-3 py-2 text-xs font-semibold text-danger-fg"
            >
              임신·수유 안전 보호 활성화됨: 의약품 검색·등록 및 DUR 사전 점검 시 임부금기·수유 주의 경보를 최우선으로 표시합니다.
            </p>
          )}
        </div>

        <div className="space-y-2 rounded-xl border border-border-subtle bg-subtle p-4">
          <p className="text-sm font-semibold text-foreground">생활 시간대 슬롯</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <Label htmlFor="slot-morning">아침</Label>
              <Controller
                control={control}
                name="morningSlotTime"
                render={({ field }) => (
                  <TimePicker
                    ref={field.ref}
                    id="slot-morning"
                    labelPrefix="아침"
                    ariaInvalid={Boolean(errors.morningSlotTime)}
                    ariaDescribedBy={errors.morningSlotTime ? 'slot-morning-error' : undefined}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={readOnly}
                  />
                )}
              />
              {errors.morningSlotTime && (
                <p id="slot-morning-error" className="text-xs font-medium text-missed-fg">
                  {errors.morningSlotTime.message}
                </p>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor="slot-lunch">점심</Label>
              <Controller
                control={control}
                name="lunchSlotTime"
                render={({ field }) => (
                  <TimePicker
                    ref={field.ref}
                    id="slot-lunch"
                    labelPrefix="점심"
                    ariaInvalid={Boolean(errors.lunchSlotTime)}
                    ariaDescribedBy={errors.lunchSlotTime ? 'slot-lunch-error' : undefined}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={readOnly}
                  />
                )}
              />
              {errors.lunchSlotTime && (
                <p id="slot-lunch-error" className="text-xs font-medium text-missed-fg">
                  {errors.lunchSlotTime.message}
                </p>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor="slot-dinner">저녁</Label>
              <Controller
                control={control}
                name="dinnerSlotTime"
                render={({ field }) => (
                  <TimePicker
                    ref={field.ref}
                    id="slot-dinner"
                    labelPrefix="저녁"
                    ariaInvalid={Boolean(errors.dinnerSlotTime)}
                    ariaDescribedBy={errors.dinnerSlotTime ? 'slot-dinner-error' : undefined}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={readOnly}
                  />
                )}
              />
              {errors.dinnerSlotTime && (
                <p id="slot-dinner-error" className="text-xs font-medium text-missed-fg">
                  {errors.dinnerSlotTime.message}
                </p>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor="slot-bedtime">취침 전</Label>
              <Controller
                control={control}
                name="bedtimeSlotTime"
                render={({ field }) => (
                  <TimePicker
                    ref={field.ref}
                    id="slot-bedtime"
                    labelPrefix="취침 전"
                    ariaInvalid={Boolean(errors.bedtimeSlotTime)}
                    ariaDescribedBy={errors.bedtimeSlotTime ? 'slot-bedtime-error' : undefined}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={readOnly}
                  />
                )}
              />
              {errors.bedtimeSlotTime && (
                <p id="slot-bedtime-error" className="text-xs font-medium text-missed-fg">
                  {errors.bedtimeSlotTime.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1 pt-2">
            <Label htmlFor="profile-missed-threshold">미복용 판정 유예 시간 (분)</Label>
            <Input
              id="profile-missed-threshold"
              type="number"
              inputMode="numeric"
              min={10}
              max={720}
              disabled={readOnly}
              aria-invalid={Boolean(errors.missedThresholdMinutes)}
              aria-describedby={
                errors.missedThresholdMinutes ? 'profile-missed-threshold-error' : undefined
              }
              {...register('missedThresholdMinutes')}
            />
            {errors.missedThresholdMinutes && (
              <p
                id="profile-missed-threshold-error"
                className="text-sm font-medium text-missed-fg"
              >
                {errors.missedThresholdMinutes.message}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button
            variant="outline"
            autoFocus={readOnly}
            data-autofocus={readOnly ? 'true' : undefined}
            onClick={() => onOpenChange(false)}
          >
            {readOnly ? '닫기' : '취소'}
          </Button>
          {!readOnly && (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? '저장 중...' : editingDetail ? '수정 저장' : '프로필 생성'}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export function ProfilesPage() {
  const queryClient = useQueryClient();
  const {
    profiles,
    profilesQuery,
    selectedProfileId,
    selectProfile,
    invalidateProfileDependents,
  } = useProfileContext();

  const [formOpen, setFormOpen] = useState(false);
  const [editingDetail, setEditingDetail] = useState<ProfileDetail | null>(null);
  const [isReadOnlyModal, setIsReadOnlyModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProfileSummary | null>(null);
  const [acceptModalOpen, setAcceptModalOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<ProfileSummary | null>(null);
  const [loadingProfileId, setLoadingProfileId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const handleOpenCreate = () => {
    setFeedback(null);
    setEditingDetail(null);
    setIsReadOnlyModal(false);
    setFormOpen(true);
  };

  const handleAcceptedShare = (accepted: AcceptShareInviteResponse) => {
    setFeedback({
      type: 'success',
      text: `'${accepted.profileName}' (${accepted.ownerName}님 공유) 프로필을 추가하고 선택했습니다.`,
    });
  };

  const handleOpenEdit = async (summary: ProfileSummary) => {
    if (loadingProfileId !== null) {
      return;
    }
    setFeedback(null);
    setLoadingProfileId(summary.profileId);
    try {
      const detail = await profileService.getProfile(summary.profileId);
      setEditingDetail(detail);
      setIsReadOnlyModal(summary.myRole === 'VIEWER');
      setFormOpen(true);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '프로필 상세 정보를 불러오지 못했습니다.'),
      });
    } finally {
      setLoadingProfileId(null);
    }
  };

  const handleSaved = async (saved: ProfileDetail, isNew: boolean) => {
    await queryClient.invalidateQueries({ queryKey: ['profiles'] });
    await queryClient.invalidateQueries({ queryKey: ['medications'] });
    await queryClient.invalidateQueries({ queryKey: ['drugs'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] });
    await invalidateProfileDependents();
    if (isNew) {
      await selectProfile(saved.profileId);
    }
    setFeedback({
      type: 'success',
      text: isNew
        ? `'${saved.name}' 프로필을 추가하고 선택했습니다.`
        : `'${saved.name}' 프로필 정보를 저장했습니다.`,
    });
  };

  const handleImageUpdated = async (updated: ProfileDetail) => {
    setEditingDetail(updated);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['profiles'] }),
      queryClient.invalidateQueries({ queryKey: ['profile'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
    ]);
  };

  const deleteMutation = useMutation({
    mutationFn: async (profileId: number) => {
      const offlineMessage = assertOnlineForUnsupportedAction('프로필 삭제');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return profileService.deleteProfile(profileId);
    },
    onSuccess: async (_data, deletedId) => {
      const remaining = profiles.filter((p) => p.profileId !== deletedId);
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      if (selectedProfileId === deletedId && remaining.length > 0) {
        const fallback =
          remaining.find((p) => p.relationship === RelationshipType.SELF) ?? remaining[0];
        await selectProfile(fallback.profileId);
      } else {
        await invalidateProfileDependents();
      }
      setDeleteTarget(null);
      setFeedback({ type: 'success', text: '프로필을 삭제했습니다.' });
    },
    onError: (error) => {
      setDeleteTarget(null);
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(error, '프로필 삭제', '프로필을 삭제하지 못했습니다.'),
      });
    },
  });

  return (
    <div className="space-y-6 lg:space-y-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <h1
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-foreground focus:outline-none sm:text-3xl lg:text-[2rem]"
          >
            복용 대상 프로필
          </h1>
          <p className="text-base text-muted-foreground break-words lg:text-[1.0625rem]">
            본인, 부모님, 자녀의 복약 슬롯과 주의사항, 보호자 공유 권한을 관리합니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setFeedback(null);
              setAcceptModalOpen(true);
            }}
          >
            <KeyRound className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
            공유 코드 등록
          </Button>
          <Button onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            프로필 추가
          </Button>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'success'
              ? 'flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
              : 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
          }
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
        </div>
      )}

      {profilesQuery.isLoading ? (
        <CardListSkeleton label="프로필 목록을 불러오는 중..." count={2} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5 2xl:grid-cols-3">
          {profiles.map((profile) => {
            const isSelected = profile.profileId === selectedProfileId;
            const canDelete =
              profile.myRole === 'OWNER' && profile.relationship !== RelationshipType.SELF;

            return (
              <Card
                key={profile.profileId}
                className={isSelected ? 'border-primary ring-1 ring-primary' : undefined}
              >
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <ProfileAvatar
                        name={profile.name}
                        imageUrl={profile.profileImageUrl}
                        size="xl"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle>{profile.name}</CardTitle>
                          <Badge>{RELATIONSHIP_LABELS[profile.relationship]}</Badge>
                          {profile.pregnantOrNursing && (
                            <Badge variant="info">임신·수유·임신 계획</Badge>
                          )}
                          {profile.isShared && (
                            <Badge variant="outline">
                              {profile.ownerName ? `${profile.ownerName}님 공유` : '공유됨'}
                            </Badge>
                          )}
                          {isSelected && <Badge variant="taken">현재 선택</Badge>}
                        </div>
                        <CardDescription className="break-words">
                          {AGE_GROUP_LABELS[profile.ageGroupWarningTarget]} · 등록 약물{' '}
                          {profile.activeMedicationCount}개 · 권한{' '}
                          {PROFILE_ROLE_LABELS[profile.myRole]}
                        </CardDescription>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {!isSelected && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void selectProfile(profile.profileId)}
                        >
                          <Users className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
                          선택
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFeedback(null);
                          setShareTarget(profile);
                        }}
                      >
                        <Share2 className="h-4 w-4 text-icon-muted" aria-hidden="true" />
                        {profile.myRole === 'OWNER' ? '공유 관리' : '공유 현황'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={loadingProfileId !== null}
                        aria-busy={loadingProfileId === profile.profileId}
                        onClick={() => void handleOpenEdit(profile)}
                      >
                        <Edit3 className="h-4 w-4 text-icon-muted" aria-hidden="true" />
                        {loadingProfileId === profile.profileId
                          ? '불러오는 중...'
                          : profile.myRole === 'VIEWER'
                            ? '상세'
                            : '수정'}
                      </Button>
                      {canDelete && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteTarget(profile)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          삭제
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                {profile.relationship === RelationshipType.SELF && (
                  <CardContent className="pt-0">
                    <p className="text-xs text-caption">
                      기본 본인(SELF) 프로필은 삭제할 수 없습니다.
                    </p>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ProfileFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingDetail={editingDetail}
        readOnly={isReadOnlyModal}
        onSaved={(saved, isNew) => void handleSaved(saved, isNew)}
        onImageUpdated={handleImageUpdated}
      />

      <ShareAcceptModal
        open={acceptModalOpen}
        onOpenChange={setAcceptModalOpen}
        onAccepted={handleAcceptedShare}
      />

      <ProfileShareModal
        open={shareTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setShareTarget(null);
          }
        }}
        profile={shareTarget}
        onFeedback={setFeedback}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="프로필 삭제 확인"
        description={
          deleteTarget
            ? `'${deleteTarget.name}' 프로필과 연결된 복약 기록이 삭제됩니다. 계속하시겠습니까?`
            : undefined
        }
      >
        <div className="flex justify-end gap-3">
          <Button
            variant="outline"
            autoFocus
            data-autofocus="true"
            onClick={() => setDeleteTarget(null)}
          >
            취소
          </Button>
          <Button
            variant="destructive"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (deleteTarget) {
                deleteMutation.mutate(deleteTarget.profileId);
              }
            }}
          >
            {deleteMutation.isPending ? '삭제 중...' : '삭제'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
