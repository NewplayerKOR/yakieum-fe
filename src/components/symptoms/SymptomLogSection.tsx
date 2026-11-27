import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Plus,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { TimePicker } from '@/components/ui/time-picker';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { keepSameProfilePreviousData } from '@/lib/optimistic-cache';
import { getLocalDateString } from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import { DOSAGE_UNIT_LABELS } from '@/services/medication.service';
import * as symptomService from '@/services/symptom.service';
import {
  MAX_SYMPTOM_TAGS,
  SUGGESTED_SYMPTOM_TAGS,
  SYMPTOM_SEVERITY_META,
  SymptomSeverity,
  type SymptomLogItem,
} from '@/services/symptom.service';
import type { PageResponse } from '@/types/api';
import { getErrorMessage } from '@/types/error-codes';

interface SymptomLogSectionProps {
  profileId: number;
  canEdit: boolean;
}

const SEVERITY_OPTIONS: readonly SymptomSeverity[] = [
  SymptomSeverity.MILD,
  SymptomSeverity.MODERATE,
  SymptomSeverity.SEVERE,
];

function formatOccurredAtDisplay(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

function splitIsoToDateAndTime(isoString: string): { date: string; time: string } {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { date: getLocalDateString(), time: '09:00' };
  }
  const date = getLocalDateString(parsed);
  const hours = String(parsed.getHours()).padStart(2, '0');
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  return { date, time: `${hours}:${minutes}` };
}

function combineDateAndTimeToIso(date: string, time: string): string {
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : '09:00';
  const local = new Date(`${date}T${safeTime}:00`);
  if (Number.isNaN(local.getTime())) {
    return new Date().toISOString();
  }
  return local.toISOString();
}

/**
 * 복약 이상반응·증상 메모 목록(날짜·약물 필터, 페이지네이션) 및 등록/수정/삭제 섹션.
 */
export function SymptomLogSection({ profileId, canEdit }: SymptomLogSectionProps) {
  const queryClient = useQueryClient();
  const todayKey = getLocalDateString();

  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterMedicationId, setFilterMedicationId] = useState('');
  const [page, setPage] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<SymptomLogItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SymptomLogItem | null>(null);

  const [occurredDate, setOccurredDate] = useState(todayKey);
  const [occurredTime, setOccurredTime] = useState('09:00');
  const [severity, setSeverity] = useState<SymptomSeverity>(SymptomSeverity.MILD);
  const [medicationId, setMedicationId] = useState('');
  const [symptomTags, setSymptomTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [memo, setMemo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const medicationsQuery = useQuery({
    queryKey: ['medications', profileId],
    queryFn: () => medicationService.getMedications(profileId, true),
    enabled: profileId > 0,
  });

  const parsedFilterMedId = Number(filterMedicationId);
  const symptomLogsQuery = useQuery({
    queryKey: [
      'symptoms',
      profileId,
      { filterStartDate, filterEndDate, filterMedicationId, page },
    ],
    queryFn: () =>
      symptomService.getSymptomLogs(profileId, {
        startDate: filterStartDate || undefined,
        endDate: filterEndDate || undefined,
        medicationId:
          Number.isInteger(parsedFilterMedId) && parsedFilterMedId > 0
            ? parsedFilterMedId
            : undefined,
        page,
        size: 10,
      }),
    enabled: profileId > 0,
    placeholderData: keepSameProfilePreviousData<PageResponse<SymptomLogItem>>(profileId),
  });

  const invalidateSymptomQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: ['symptoms', profileId] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const actionLabel = editingLog ? '이상반응 메모 수정' : '이상반응 메모 등록';
      const offlineMessage = assertOnlineForUnsupportedAction(actionLabel);
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      const parsedMedId = Number(medicationId);
      const payload = {
        medicationId: Number.isInteger(parsedMedId) && parsedMedId > 0 ? parsedMedId : null,
        occurredAt: combineDateAndTimeToIso(occurredDate, occurredTime),
        severity,
        symptoms: symptomTags,
        memo: memo.trim() ? memo.trim() : null,
      };
      if (editingLog) {
        return symptomService.updateSymptomLog(profileId, editingLog.symptomLogId, payload);
      }
      return symptomService.createSymptomLog(profileId, payload);
    },
    onSuccess: async () => {
      await invalidateSymptomQueries();
      setDialogOpen(false);
      setEditingLog(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        text: editingLog
          ? '이상반응·증상 기록을 수정했습니다.'
          : '이상반응·증상 기록을 저장했습니다.',
      });
    },
    onError: (error) => {
      setFormError(
        getOfflineWriteErrorMessage(
          error,
          editingLog ? '이상반응 메모 수정' : '이상반응 메모 등록',
          '이상반응·증상 기록을 저장하지 못했습니다.',
        ),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (symptomLogId: number) => {
      const offlineMessage = assertOnlineForUnsupportedAction('이상반응 메모 삭제');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return symptomService.deleteSymptomLog(profileId, symptomLogId);
    },
    onMutate: async (symptomLogId) => {
      await queryClient.cancelQueries({ queryKey: ['symptoms', profileId] });
      const previousSymptomQueries = queryClient.getQueriesData<PageResponse<SymptomLogItem>>({
        queryKey: ['symptoms', profileId],
      });

      for (const [key, data] of previousSymptomQueries) {
        if (!data) {
          continue;
        }
        const filtered = data.content.filter((item) => item.symptomLogId !== symptomLogId);
        if (filtered.length !== data.content.length) {
          queryClient.setQueryData<PageResponse<SymptomLogItem>>(key, {
            ...data,
            content: filtered,
            totalElements: Math.max(0, data.totalElements - 1),
          });
        }
      }

      setDeleteTarget(null);
      return { previousSymptomQueries };
    },
    onSuccess: () => {
      setFeedback({ type: 'success', text: '이상반응·증상 기록을 삭제했습니다.' });
    },
    onError: (error, _symptomLogId, context) => {
      if (context) {
        for (const [key, data] of context.previousSymptomQueries) {
          queryClient.setQueryData(key, data);
        }
      }
      setDeleteTarget(null);
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '이상반응 메모 삭제',
          '이상반응·증상 기록을 삭제하지 못했습니다.',
        ),
      });
    },
    onSettled: async () => {
      await invalidateSymptomQueries();
    },
  });

  const openCreateDialog = () => {
    setFeedback(null);
    setFormError(null);
    setEditingLog(null);
    setOccurredDate(todayKey);
    setOccurredTime('09:00');
    setSeverity(SymptomSeverity.MILD);
    setMedicationId('');
    setSymptomTags([]);
    setCustomTagInput('');
    setMemo('');
    setDialogOpen(true);
  };

  const openEditDialog = (item: SymptomLogItem) => {
    setFeedback(null);
    setFormError(null);
    setEditingLog(item);
    const { date, time } = splitIsoToDateAndTime(item.occurredAt);
    setOccurredDate(date);
    setOccurredTime(time);
    setSeverity(item.severity);
    setMedicationId(item.medicationId ? String(item.medicationId) : '');
    setSymptomTags([...item.symptoms]);
    setCustomTagInput('');
    setMemo(item.memo ?? '');
    setDialogOpen(true);
  };

  const toggleSymptomTag = (tag: string) => {
    setFormError(null);
    setSymptomTags((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (prev.length >= MAX_SYMPTOM_TAGS) {
        setFormError(`증상 태그는 최대 ${MAX_SYMPTOM_TAGS}개까지 선택할 수 있습니다.`);
        return prev;
      }
      return [...prev, tag];
    });
  };

  const handleAddCustomTag = () => {
    const trimmed = customTagInput.trim();
    if (!trimmed) {
      return;
    }
    if (symptomTags.includes(trimmed)) {
      setCustomTagInput('');
      return;
    }
    if (symptomTags.length >= MAX_SYMPTOM_TAGS) {
      setFormError(`증상 태그는 최대 ${MAX_SYMPTOM_TAGS}개까지 입력할 수 있습니다.`);
      return;
    }
    setFormError(null);
    setSymptomTags((prev) => [...prev, trimmed]);
    setCustomTagInput('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!occurredDate) {
      setFormError('증상 발생 날짜를 선택해 주세요.');
      return;
    }
    if (symptomTags.length === 0 && !memo.trim()) {
      setFormError('증상 태그를 1개 이상 선택하거나 메모를 입력해 주세요.');
      return;
    }
    if (symptomTags.length > MAX_SYMPTOM_TAGS) {
      setFormError(`증상 태그는 최대 ${MAX_SYMPTOM_TAGS}개까지 입력할 수 있습니다.`);
      return;
    }
    saveMutation.mutate();
  };

  const medications = medicationsQuery.data ?? [];
  const pageData = symptomLogsQuery.data;
  const items = pageData?.content ?? [];

  return (
    <section aria-label="복약 이상반응 및 증상 메모">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-5 w-5 shrink-0 text-icon-brand" aria-hidden="true" />
                <CardTitle>복약 이상반응 · 증상 메모</CardTitle>
              </div>
              <CardDescription>
                약 복용 후 느껴진 부작용이나 이상반응을 기록해 두면 복약 리포트에서 의사·약사에게
                바로 보여줄 수 있습니다.
              </CardDescription>
            </div>

            {canEdit && (
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                이상반응 기록
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={
                feedback.type === 'success'
                  ? 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                  : 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
              }
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle/50 p-3.5 sm:grid-cols-3">
            <div className="min-w-0 space-y-1">
              <Label htmlFor="symptom-filter-start">시작일</Label>
              <DatePicker
                id="symptom-filter-start"
                value={filterStartDate}
                allowClear
                onChange={(val) => {
                  setFilterStartDate(val);
                  setPage(0);
                }}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor="symptom-filter-end">종료일</Label>
              <DatePicker
                id="symptom-filter-end"
                value={filterEndDate}
                allowClear
                onChange={(val) => {
                  setFilterEndDate(val);
                  setPage(0);
                }}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label htmlFor="symptom-filter-med">관련 약물</Label>
              <select
                id="symptom-filter-med"
                value={filterMedicationId}
                onChange={(event) => {
                  setFilterMedicationId(event.target.value);
                  setPage(0);
                }}
                className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              >
                <option value="">전체 약물</option>
                {medications.map((med) => (
                  <option key={med.medicationId} value={med.medicationId}>
                    {med.displayName} ({med.dosageAmount}
                    {DOSAGE_UNIT_LABELS[med.dosageUnit]})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {symptomLogsQuery.isLoading ? (
            <CardListSkeleton label="이상반응 기록을 불러오는 중입니다..." count={2} compact />
          ) : symptomLogsQuery.isError ? (
            <p role="alert" className="py-6 text-center text-sm font-medium text-missed-fg">
              {getErrorMessage(symptomLogsQuery.error, '이상반응 기록을 불러오지 못했습니다.')}
            </p>
          ) : items.length === 0 ? (
            <p className="rounded-xl border border-border-subtle bg-subtle/40 px-4 py-6 text-center text-sm text-muted-foreground">
              기록된 이상반응·증상 메모가 없습니다.
            </p>
          ) : (
            <div className="space-y-3">
              <ul className="space-y-2.5">
                {items.map((item) => {
                  const severityMeta = SYMPTOM_SEVERITY_META[item.severity];
                  return (
                    <li
                      key={item.symptomLogId}
                      className="rounded-xl border border-border-subtle bg-surface p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={severityMeta.badgeVariant} className="px-2 py-0.5 text-xs">
                              {severityMeta.label}
                            </Badge>
                            {item.medicationName && (
                              <Badge variant="outline" className="px-2 py-0.5 text-xs">
                                {item.medicationName}
                              </Badge>
                            )}
                            <span className="text-xs tabular-nums text-caption">
                              {formatOccurredAtDisplay(item.occurredAt)}
                            </span>
                          </div>

                          {item.symptoms.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {item.symptoms.map((tag) => (
                                <Badge key={tag} variant="default" className="px-2 py-0.5 text-xs">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}

                          {item.memo && (
                            <p className="text-sm text-foreground break-words">{item.memo}</p>
                          )}

                          {item.recordedByUserName && (
                            <p className="text-xs text-muted-foreground">
                              기록자: {item.recordedByUserName}
                            </p>
                          )}
                        </div>

                        {canEdit && (
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditDialog(item)}
                            >
                              <Edit3 className="h-4 w-4 text-icon-muted" aria-hidden="true" />
                              수정
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              삭제
                            </Button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {pageData && pageData.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  >
                    이전
                  </Button>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {page + 1} / {pageData.totalPages} 페이지 (총 {pageData.totalElements}건)
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!pageData.hasNext}
                    onClick={() => setPage((prev) => prev + 1)}
                  >
                    다음
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !saveMutation.isPending) {
            setDialogOpen(false);
            setEditingLog(null);
            setFormError(null);
          }
        }}
        title={editingLog ? '이상반응·증상 기록 수정' : '이상반응·증상 기록 등록'}
        description="발생 시각, 심각도, 증상 태그(최대 10개) 및 관련 약물을 기록합니다."
        className="max-w-xl"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <OfflineNotice
            actionLabel={editingLog ? '이상반응 메모 수정' : '이상반응 메모 등록'}
          />

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="symptom-occurred-date">발생 날짜</Label>
              <DatePicker
                id="symptom-occurred-date"
                value={occurredDate}
                maxDate={todayKey}
                presets={[{ label: '오늘', value: todayKey }]}
                onChange={setOccurredDate}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="symptom-occurred-time">발생 시각</Label>
              <TimePicker
                id="symptom-occurred-time"
                value={occurredTime}
                onChange={setOccurredTime}
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-foreground">증상 심각도</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SEVERITY_OPTIONS.map((option) => {
                const meta = SYMPTOM_SEVERITY_META[option];
                const checked = severity === option;
                return (
                  <label
                    key={option}
                    className={
                      checked
                        ? 'flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-primary bg-sage/40 px-3 py-2.5 text-sm font-semibold text-foreground'
                        : 'flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border-subtle bg-subtle px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground'
                    }
                  >
                    <input
                      type="radio"
                      name="symptom-severity"
                      value={option}
                      checked={checked}
                      onChange={() => setSeverity(option)}
                      className="h-4 w-4 shrink-0 cursor-pointer"
                    />
                    <span>{meta.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor="symptom-medication">관련 약물 (선택)</Label>
            <select
              id="symptom-medication"
              value={medicationId}
              onChange={(event) => setMedicationId(event.target.value)}
              className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
                <option value="">선택 안 함</option>
                {medications.map((med) => (
                  <option key={med.medicationId} value={med.medicationId}>
                    {med.displayName} ({med.dosageAmount}
                    {DOSAGE_UNIT_LABELS[med.dosageUnit]})
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="symptom-custom-tag">증상 태그 (최대 {MAX_SYMPTOM_TAGS}개)</Label>
              <span className="text-xs tabular-nums text-caption">
                {symptomTags.length} / {MAX_SYMPTOM_TAGS}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="주요 증상 빠른 선택">
              {SUGGESTED_SYMPTOM_TAGS.map((tag) => {
                const selected = symptomTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSymptomTag(tag)}
                    className={
                      selected
                        ? 'touch-target-expand min-h-10 cursor-pointer rounded-full border border-primary bg-sage px-3 py-1 text-xs font-semibold text-sage-foreground focus-visible:outline-2 focus-visible:outline-primary'
                        : 'touch-target-expand min-h-10 cursor-pointer rounded-full border border-border bg-subtle px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary'
                    }
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <Input
                id="symptom-custom-tag"
                maxLength={30}
                placeholder="직접 증상 입력 (예: 손떨림)"
                value={customTagInput}
                onChange={(event) => setCustomTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    handleAddCustomTag();
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={handleAddCustomTag}>
                추가
              </Button>
            </div>

            {symptomTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {symptomTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-sage-border bg-sage px-2.5 py-1 text-xs font-semibold text-sage-foreground"
                  >
                    {tag}
                    <button
                      type="button"
                      aria-label={`${tag} 태그 제거`}
                      onClick={() => toggleSymptomTag(tag)}
                      className="cursor-pointer rounded-full p-0.5 hover:bg-surface/60"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="symptom-memo">상세 메모 (선택)</Label>
            <textarea
              id="symptom-memo"
              rows={3}
              maxLength={500}
              placeholder="예: 식전 복용 후 30분 뒤 약한 속쓰림 발생"
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => setDialogOpen(false)}
            >
              취소
            </Button>
            <Button type="submit" disabled={saveMutation.isPending} aria-busy={saveMutation.isPending}>
              {saveMutation.isPending ? '저장 중...' : editingLog ? '수정 저장' : '기록 저장'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
        title="이상반응 기록 삭제"
        description="선택한 이상반응·증상 기록을 삭제하시겠습니까?"
      >
        <div className="flex justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            autoFocus
            data-autofocus="true"
            disabled={deleteMutation.isPending}
            onClick={() => setDeleteTarget(null)}
          >
            취소
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={deleteMutation.isPending}
            aria-busy={deleteMutation.isPending}
            onClick={() => {
              if (deleteTarget) {
                deleteMutation.mutate(deleteTarget.symptomLogId);
              }
            }}
          >
            {deleteMutation.isPending ? '삭제 중...' : '삭제'}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
