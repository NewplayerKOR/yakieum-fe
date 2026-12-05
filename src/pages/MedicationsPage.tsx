import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Edit3,
  FileText,
  PackagePlus,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { DrugDetailContent } from '@/components/medications/DrugDetailContent';
import { DrugSearchModal } from '@/components/medications/DrugSearchModal';
import { MedicationImage } from '@/components/medications/MedicationImage';
import {
  ConsultationNoticeBanner,
  WARNING_CONSULTATION_NOTICE,
} from '@/components/medications/ConsultationNoticeBanner';
import { MedicationFormModal } from '@/components/medications/MedicationFormModal';
import { MedicationRefillModal } from '@/components/medications/MedicationRefillModal';
import { PrescriptionDurCheckModal } from '@/components/medications/PrescriptionDurCheckModal';
import { PrescriptionOcrModal } from '@/components/medications/PrescriptionOcrModal';
import { WarningBadges, resolveWarningSeverity } from '@/components/medications/WarningBadges';
import { ScheduleSection } from '@/components/schedules/ScheduleSection';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { useOptionalAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { keepSameProfilePreviousData } from '@/lib/optimistic-cache';
import { useProfileContext } from '@/lib/profile';
import * as drugService from '@/services/drug.service';
import type { DrugDetail } from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';
import { DOSAGE_UNIT_LABELS, type Medication } from '@/services/medication.service';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';
import type { IntakeSchedule } from '@/services/schedule.service';
import { WarningSeverity } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const ALL_GROUP_FILTER = '__ALL__';
const UNGROUPED_FILTER = '';

export function MedicationsPage() {
  const queryClient = useQueryClient();
  const userId = useOptionalAuth()?.user?.userId ?? null;
  const { selectedProfile, selectedProfileId } = useProfileContext();

  const [searchOpen, setSearchOpen] = useState(false);
  const [durCheckOpen, setDurCheckOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [refillTarget, setRefillTarget] = useState<Medication | null>(null);
  const [selectedDrug, setSelectedDrug] = useState<DrugDetail | null>(null);
  const [editingMedication, setEditingMedication] = useState<Medication | null>(null);
  const [detailTarget, setDetailTarget] = useState<DrugDetail | null>(null);
  const [loadingDrugItemSeq, setLoadingDrugItemSeq] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);
  const [filterSelection, setFilterSelection] = useState<{
    profileId: number | null;
    group: string;
  } | null>(null);
  const [recentCreatedState, setRecentCreatedState] = useState<{
    profileId: number | null;
    medication: Medication;
  } | null>(null);
  const [pendingScheduleState, setPendingScheduleState] = useState<{
    profileId: number | null;
    medicationId: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const recentCreatedMedication =
    recentCreatedState && recentCreatedState.profileId === selectedProfileId
      ? recentCreatedState.medication
      : null;
  const pendingScheduleMedicationId =
    pendingScheduleState && pendingScheduleState.profileId === selectedProfileId
      ? pendingScheduleState.medicationId
      : null;

  const groupFilter =
    filterSelection && filterSelection.profileId === selectedProfileId
      ? filterSelection.group
      : ALL_GROUP_FILTER;
  const setGroupFilter = (nextGroup: string) => {
    setFilterSelection({ profileId: selectedProfileId, group: nextGroup });
  };

  const canEdit = selectedProfile ? selectedProfile.myRole !== 'VIEWER' : false;
  const isGroupFiltered = groupFilter !== ALL_GROUP_FILTER;

  const allMedicationsQuery = useQuery({
    queryKey: ['medications', selectedProfileId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId: selectedProfileId, resource: 'medications', variant: 'active' },
        fetcher: () => medicationService.getMedications(selectedProfileId!, true),
      }),
    enabled: selectedProfileId !== null,
  });

  const groupsQuery = useQuery({
    queryKey: ['medications', selectedProfileId, 'groups'],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId: selectedProfileId, resource: 'medication-groups' },
        fetcher: () => medicationService.getMedicationGroups(selectedProfileId!, true),
      }),
    enabled: selectedProfileId !== null,
  });

  const filteredMedicationsQuery = useQuery({
    queryKey: ['medications', selectedProfileId, 'list', groupFilter],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: {
          userId,
          profileId: selectedProfileId,
          resource: 'medications',
          variant: `group:${groupFilter}`,
        },
        fetcher: () => medicationService.getMedications(selectedProfileId!, true, groupFilter),
      }),
    enabled: selectedProfileId !== null && isGroupFiltered,
    placeholderData: keepSameProfilePreviousData<Medication[]>(selectedProfileId),
  });

  const displayedMedications = isGroupFiltered
    ? (filteredMedicationsQuery.data ?? [])
    : (allMedicationsQuery.data ?? []);

  const availableGroups = useMemo(() => {
    const fromApi = groupsQuery.data ?? [];
    const fromMeds = (allMedicationsQuery.data ?? [])
      .map((m) => m.groupName?.trim())
      .filter((g): g is string => Boolean(g));
    return Array.from(new Set([...fromApi, ...fromMeds]));
  }, [groupsQuery.data, allMedicationsQuery.data]);

  const scheduleMedications = useMemo(() => {
    const base = allMedicationsQuery.data ?? [];
    if (
      recentCreatedMedication &&
      !base.some((med) => med.medicationId === recentCreatedMedication.medicationId)
    ) {
      return [...base, recentCreatedMedication];
    }
    return base;
  }, [allMedicationsQuery.data, recentCreatedMedication]);

  const invalidateMedicationDependents = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['medications', selectedProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['schedules', selectedProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['intake-logs', selectedProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['statistics', selectedProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['profiles'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
    ]);
  };

  // 필터 적용 상태에서도 전체 활성 약물 기준 교차 warnings 및 ConsultationNoticeBanner 유지
  const allMedicationWarnings = allMedicationsQuery.data?.flatMap((m) => m.warnings) ?? [];
  const hasMedicationDanger = allMedicationWarnings.some(
    (w) => resolveWarningSeverity(w) === WarningSeverity.DANGER,
  );
  const hasMedicationWarning = allMedicationWarnings.length > 0;

  const deleteMutation = useMutation({
    mutationFn: async (medicationId: number) => {
      const offlineMessage = assertOnlineForUnsupportedAction('복용 약물 비활성화');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return medicationService.deleteMedication(selectedProfileId!, medicationId);
    },
    onMutate: async (medicationId) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['medications', selectedProfileId] }),
        queryClient.cancelQueries({ queryKey: ['schedules', selectedProfileId] }),
      ]);

      const previousMedicationQueries = queryClient.getQueriesData<Medication[]>({
        queryKey: ['medications', selectedProfileId],
      });
      const schedulesKey = ['schedules', selectedProfileId] as const;
      const previousSchedules = queryClient.getQueryData<IntakeSchedule[]>(schedulesKey);

      for (const [key, data] of previousMedicationQueries) {
        if (!Array.isArray(data) || key[2] === 'groups') {
          continue;
        }
        queryClient.setQueryData<Medication[]>(
          key,
          data.filter((med) => med.medicationId !== medicationId),
        );
      }
      if (previousSchedules) {
        queryClient.setQueryData<IntakeSchedule[]>(
          schedulesKey,
          previousSchedules.filter((item) => item.medicationId !== medicationId),
        );
      }

      setDeleteTarget(null);
      return { previousMedicationQueries, schedulesKey, previousSchedules };
    },
    onSuccess: () => {
      setRecentCreatedState(null);
      setFeedback({ type: 'success', text: '복용 약물을 비활성화했습니다.' });
    },
    onError: (error, _medicationId, context) => {
      if (context) {
        for (const [key, data] of context.previousMedicationQueries) {
          queryClient.setQueryData(key, data);
        }
        if (context.previousSchedules !== undefined) {
          queryClient.setQueryData(context.schedulesKey, context.previousSchedules);
        }
      }
      setDeleteTarget(null);
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '복용 약물 비활성화',
          '약물 비활성화에 실패했습니다.',
        ),
      });
    },
    onSettled: async () => {
      await invalidateMedicationDependents();
    },
  });

  const handleOpenManualCreate = () => {
    setFeedback(null);
    setRecentCreatedState(null);
    setSelectedDrug(null);
    setEditingMedication(null);
    setFormOpen(true);
  };

  const handleSelectDrugFromSearch = (drug: DrugDetail) => {
    setFeedback(null);
    setRecentCreatedState(null);
    setSelectedDrug(drug);
    setEditingMedication(null);
    setSearchOpen(false);
    setDurCheckOpen(false);
    setFormOpen(true);
  };

  const handleOpenEdit = (med: Medication) => {
    setFeedback(null);
    setRecentCreatedState(null);
    setSelectedDrug(null);
    setEditingMedication(med);
    setFormOpen(true);
  };

  const handleViewDrugDetail = async (itemSeq: string) => {
    if (loadingDrugItemSeq !== null) {
      return;
    }
    setFeedback(null);
    const offlineMessage = assertOnlineForUnsupportedAction('의약품 상세 조회');
    if (offlineMessage) {
      setFeedback({ type: 'error', text: offlineMessage });
      return;
    }
    setLoadingDrugItemSeq(itemSeq);
    try {
      const detail = await drugService.getDrugDetail(itemSeq, selectedProfileId);
      setDetailTarget(detail);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '의약품 상세 조회',
          '의약품 상세 정보를 불러오지 못했습니다.',
        ),
      });
    } finally {
      setLoadingDrugItemSeq(null);
    }
  };

  const handleSaved = async (saved: Medication, isNew: boolean) => {
    await invalidateMedicationDependents();
    setRecentCreatedState(isNew ? { profileId: selectedProfileId, medication: saved } : null);
    setFeedback({
      type: 'success',
      text: isNew
        ? `'${saved.displayName}' 약물을 등록했습니다.`
        : `'${saved.displayName}' 약물 정보를 수정했습니다.`,
    });
  };

  const handleBatchRegistered = async (createdCount: number, failedNames: string[]) => {
    await invalidateMedicationDependents();
    setRecentCreatedState(null);
    if (failedNames.length > 0) {
      setFeedback({
        type: 'error',
        text: `${createdCount}개 약물을 등록했으나 일부(${failedNames.join(', ')}) 등록에 실패했습니다.`,
      });
    } else {
      setFeedback({
        type: 'success',
        text: `처방전 점검 약물 ${createdCount}개를 일괄 등록했습니다.`,
      });
    }
  };

  const handleScheduleFeedback = (nextFeedback: { type: 'success' | 'error'; text: string }) => {
    setRecentCreatedState(null);
    setFeedback(nextFeedback);
  };

  return (
    <div className="space-y-6 lg:space-y-8">
      <section className="flex flex-col gap-4 2xl:flex-row 2xl:items-end 2xl:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <h1
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-foreground focus:outline-none sm:text-3xl lg:text-[2rem]"
          >
            복용 약물
          </h1>
          <p className="text-base text-muted-foreground break-words lg:text-[1.0625rem]">
            {selectedProfile
              ? `${selectedProfile.name} (${RELATIONSHIP_LABELS[selectedProfile.relationship]})님의 복용 약물 및 안전 주의사항`
              : '복용 중인 약물을 등록하고 관리합니다.'}
          </p>
        </div>

        {selectedProfileId !== null && (
          <div className="flex flex-wrap gap-2">
            <Link to="/report" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <FileText className="h-4 w-4 text-icon-brand" aria-hidden="true" />
              복약 리포트
            </Link>
            <Button variant="outline" onClick={() => setDurCheckOpen(true)}>
              <ShieldCheck className="h-4 w-4 text-icon-brand" aria-hidden="true" />
              처방전 DUR 사전 점검
            </Button>
            {canEdit && (
              <>
                <Button variant="outline" onClick={() => setOcrOpen(true)}>
                  <Camera className="h-4 w-4 text-icon-brand" aria-hidden="true" />
                  처방전 등록
                </Button>
                <Button variant="secondary" onClick={() => setSearchOpen(true)}>
                  <Search className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
                  의약품 검색 등록
                </Button>
                <Button onClick={handleOpenManualCreate}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  직접(수기) 등록
                </Button>
              </>
            )}
          </div>
        )}
      </section>

      {selectedProfile?.myRole === 'VIEWER' && (
        <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
          현재 프로필은 열람 전용(VIEWER) 권한입니다. 약물·스케줄 등록 및 수정은 편집 권한이
          있는 보호자만 가능하며, 처방전 DUR 사전 안전 점검은 이용할 수 있습니다.
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'success'
              ? 'flex flex-col gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg sm:flex-row sm:items-center sm:justify-between'
              : 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
          }
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
          </div>
          {feedback.type === 'success' && canEdit && recentCreatedMedication && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0 self-start sm:self-auto"
              onClick={() => {
                setPendingScheduleState({
                  profileId: selectedProfileId,
                  medicationId: recentCreatedMedication.medicationId,
                });
              }}
            >
              이 약물 스케줄 바로 등록
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 @[58rem]/main:grid-cols-12 @[58rem]/main:items-start @[58rem]/main:gap-8">
        <div className="workspace-column space-y-4 @[58rem]/main:col-span-7">
          {allMedicationsQuery.isLoading ? (
        <CardListSkeleton label="복용 약물 목록을 불러오는 중..." count={3} />
      ) : allMedicationsQuery.isError ? (
        <Card>
          <CardContent className="space-y-3 py-8">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">
                {getErrorMessage(allMedicationsQuery.error, '복용 약물 목록을 불러오지 못했습니다.')}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void allMedicationsQuery.refetch()}
            >
              다시 시도
            </Button>
          </CardContent>
        </Card>
      ) : !allMedicationsQuery.data || allMedicationsQuery.data.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>등록된 복용 약물이 없습니다</CardTitle>
            <CardDescription>
              식약처 e약은요 검색 또는 수기 입력으로 복용 중인 약물이나 영양제를 등록해 보세요.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-4">
          {hasMedicationWarning && (
            <ConsultationNoticeBanner
              notice={WARNING_CONSULTATION_NOTICE}
              hasDangerWarning={hasMedicationDanger}
              hasWarning
            />
          )}

          <div
            className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-subtle p-3"
            role="group"
            aria-label="복용 약물 그룹 필터"
          >
            <Button
              type="button"
              size="sm"
              variant={groupFilter === ALL_GROUP_FILTER ? 'default' : 'outline'}
              aria-pressed={groupFilter === ALL_GROUP_FILTER}
              onClick={() => setGroupFilter(ALL_GROUP_FILTER)}
            >
              전체 ({allMedicationsQuery.data.length})
            </Button>
            {availableGroups.map((group) => (
              <Button
                key={group}
                type="button"
                size="sm"
                variant={groupFilter === group ? 'default' : 'outline'}
                aria-pressed={groupFilter === group}
                onClick={() => setGroupFilter(group)}
              >
                {group}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant={groupFilter === UNGROUPED_FILTER ? 'default' : 'outline'}
              aria-pressed={groupFilter === UNGROUPED_FILTER}
              onClick={() => setGroupFilter(UNGROUPED_FILTER)}
            >
              미분류
            </Button>
          </div>

          {isGroupFiltered && filteredMedicationsQuery.isLoading ? (
            <CardListSkeleton label="선택한 그룹 약물 목록을 불러오는 중..." count={2} />
          ) : isGroupFiltered && filteredMedicationsQuery.isError ? (
            <Card>
              <CardContent className="space-y-3 py-8">
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words">
                    {getErrorMessage(
                      filteredMedicationsQuery.error,
                      '선택한 그룹 약물 목록을 불러오지 못했습니다.',
                    )}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void filteredMedicationsQuery.refetch()}
                >
                  다시 시도
                </Button>
              </CardContent>
            </Card>
          ) : displayedMedications.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  {groupFilter === UNGROUPED_FILTER
                    ? '미분류 약물이 없습니다'
                    : `'${groupFilter}' 그룹에 등록된 약물이 없습니다`}
                </CardTitle>
                <CardDescription>
                  다른 그룹을 선택하거나 전체 약물 목록을 확인하세요.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setGroupFilter(ALL_GROUP_FILTER)}
                >
                  전체 약물 보기
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {displayedMedications.map((med) => (
                <Card key={med.medicationId} className="lazy-list-item">
                  <CardHeader className="space-y-3">
                    <WarningBadges
                      warnings={med.warnings}
                      lowStockWarning={med.lowStockWarning}
                      showDetails
                    />

                    <div className="flex flex-col gap-3.5 @[46rem]:flex-row @[46rem]:items-start @[46rem]:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <MedicationImage
                          src={med.drugInfo?.itemImageUrl}
                          alt={med.drugInfo?.itemName ?? med.displayName}
                          className="h-14 w-20 shrink-0 rounded-xl border border-border-subtle object-cover"
                          fallbackClassName="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-sage text-icon-on-sage"
                          iconClassName="h-6 w-6"
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="min-w-0 break-words">{med.displayName}</CardTitle>
                            {med.groupName && <Badge variant="default">{med.groupName}</Badge>}
                            {med.drugInfo?.etcOtcName && (
                              <Badge variant="outline">{med.drugInfo.etcOtcName}</Badge>
                            )}
                            <Badge variant="outline">
                              1회 {med.dosageAmount}
                              {DOSAGE_UNIT_LABELS[med.dosageUnit]}
                            </Badge>
                            {med.prn && <Badge variant="info">필요시 복용(PRN)</Badge>}
                            {med.daysRemaining != null && (
                              <Badge
                                variant={med.daysRemaining <= 3 ? 'danger' : 'warning'}
                                data-testid={`depletion-badge-${med.medicationId}`}
                              >
                                소진 D-{med.daysRemaining}
                                {med.estimatedDepletionDate
                                  ? ` (${med.estimatedDepletionDate})`
                                  : ''}
                              </Badge>
                            )}
                          </div>
                          <CardDescription className="break-words">
                            {med.drugInfo ? med.drugInfo.itemName : '수기 등록 약물/영양제'}
                            {med.remainingQuantity !== null &&
                              ` · 잔여 ${med.remainingQuantity}${DOSAGE_UNIT_LABELS[med.dosageUnit]}`}
                            {med.prn &&
                              (med.minIntervalHours || med.maxDailyDoses) &&
                              ` · ${[
                                med.minIntervalHours ? `최소 ${med.minIntervalHours}시간 간격` : null,
                                med.maxDailyDoses ? `1일 최대 ${med.maxDailyDoses}회` : null,
                              ]
                                .filter(Boolean)
                                .join(', ')}`}
                          </CardDescription>
                          {med.instructionsMemo && (
                            <p className="text-sm text-foreground break-words">
                              {med.instructionsMemo}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRefillTarget(med)}
                        >
                          <PackagePlus className="h-4 w-4 text-icon-brand" aria-hidden="true" />
                          {canEdit ? '리필' : '리필 이력'}
                        </Button>
                        {med.drugInfo?.itemSeq && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={loadingDrugItemSeq !== null}
                            aria-busy={loadingDrugItemSeq === med.drugInfo.itemSeq}
                            onClick={() => void handleViewDrugDetail(med.drugInfo!.itemSeq)}
                          >
                            {loadingDrugItemSeq === med.drugInfo.itemSeq
                              ? '불러오는 중...'
                              : '약품 정보'}
                          </Button>
                        )}
                        {canEdit && (
                          <>
                            <Button variant="outline" size="sm" onClick={() => handleOpenEdit(med)}>
                              <Edit3 className="h-4 w-4 text-icon-muted" aria-hidden="true" />
                              수정
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeleteTarget(med)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              비활성화
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                </Card>
              ))}
            </div>
          )}
        </div>
          )}
        </div>

        {selectedProfileId !== null && (
          <div className="workspace-column @[58rem]/main:sticky @[58rem]/main:top-24 @[58rem]/main:col-span-5">
            <ScheduleSection
              profileId={selectedProfileId}
              medications={scheduleMedications}
              canEdit={canEdit}
              pendingScheduleMedicationId={pendingScheduleMedicationId}
              onPendingScheduleHandled={() => setPendingScheduleState(null)}
              onFeedback={handleScheduleFeedback}
            />
          </div>
        )}
      </div>

      <DrugSearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        profileId={selectedProfileId}
        onSelectDrug={handleSelectDrugFromSearch}
      />

      <PrescriptionDurCheckModal
        open={durCheckOpen}
        onOpenChange={setDurCheckOpen}
        profileId={selectedProfileId}
        canEdit={canEdit}
        activeMedications={scheduleMedications}
        onSelectDrugForRegistration={handleSelectDrugFromSearch}
        onBatchRegistered={handleBatchRegistered}
      />

      {selectedProfileId !== null && (
        <>
          <MedicationFormModal
            open={formOpen}
            onOpenChange={setFormOpen}
            profileId={selectedProfileId}
            selectedDrug={selectedDrug}
            editingMedication={editingMedication}
            onSaved={(saved, isNew) => void handleSaved(saved, isNew)}
          />

          <MedicationRefillModal
            open={refillTarget !== null}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setRefillTarget(null);
              }
            }}
            profileId={selectedProfileId}
            medication={refillTarget}
            canEdit={canEdit}
          />

          <PrescriptionOcrModal
            open={ocrOpen}
            onOpenChange={setOcrOpen}
            profileId={selectedProfileId}
            onRegistered={async ({ medicationCount, scheduleCount, failedNames }) => {
              await invalidateMedicationDependents();
              setRecentCreatedState(null);
              if (failedNames.length > 0) {
                setFeedback({
                  type: 'error',
                  text: `OCR 초안 ${medicationCount}개 약물(스케줄 ${scheduleCount}건)을 등록했으나 일부(${failedNames.join(', ')}) 저장에 실패했습니다.`,
                });
              } else {
                setFeedback({
                  type: 'success',
                  text: `처방전 OCR 약물 ${medicationCount}개와 스케줄 ${scheduleCount}건을 일괄 등록했습니다.`,
                });
              }
            }}
          />
        </>
      )}

      <Dialog
        open={detailTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetailTarget(null);
          }
        }}
        title={detailTarget?.itemName ?? '의약품 상세'}
        description={detailTarget?.entpName ?? undefined}
        className="max-w-2xl"
      >
        {detailTarget && (
          <div className="space-y-4">
            <DrugDetailContent detail={detailTarget} showHeader={false} sectionsMaxHeightClass="max-h-72" />
            <div className="flex justify-end">
              <Button
                variant="outline"
                autoFocus
                data-autofocus="true"
                onClick={() => setDetailTarget(null)}
              >
                닫기
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="약물 비활성화 확인"
        description={
          deleteTarget
            ? `'${deleteTarget.displayName}' 약물과 연결된 복약 스케줄이 비활성화됩니다.`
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
                deleteMutation.mutate(deleteTarget.medicationId);
              }
            }}
          >
            {deleteMutation.isPending ? '처리 중...' : '비활성화'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
