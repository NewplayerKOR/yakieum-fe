import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Edit3, Pill, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DrugSearchModal } from '@/components/medications/DrugSearchModal';
import {
  ConsultationNoticeBanner,
  WARNING_CONSULTATION_NOTICE,
} from '@/components/medications/ConsultationNoticeBanner';
import { MedicationFormModal } from '@/components/medications/MedicationFormModal';
import { WarningBadges, resolveWarningSeverity } from '@/components/medications/WarningBadges';
import { ScheduleSection } from '@/components/schedules/ScheduleSection';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { useProfileContext } from '@/lib/profile';
import * as drugService from '@/services/drug.service';
import type { DrugDetail } from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';
import { DOSAGE_UNIT_LABELS, type Medication } from '@/services/medication.service';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';
import { WarningSeverity } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

export function MedicationsPage() {
  const queryClient = useQueryClient();
  const { selectedProfile, selectedProfileId } = useProfileContext();

  const [searchOpen, setSearchOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedDrug, setSelectedDrug] = useState<DrugDetail | null>(null);
  const [editingMedication, setEditingMedication] = useState<Medication | null>(null);
  const [detailTarget, setDetailTarget] = useState<DrugDetail | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const canEdit = selectedProfile ? selectedProfile.myRole !== 'VIEWER' : false;

  const medicationsQuery = useQuery({
    queryKey: ['medications', selectedProfileId],
    queryFn: () => medicationService.getMedications(selectedProfileId!, true),
    enabled: selectedProfileId !== null,
  });

  const allMedicationWarnings = medicationsQuery.data?.flatMap((m) => m.warnings) ?? [];
  const hasMedicationDanger = allMedicationWarnings.some(
    (w) => resolveWarningSeverity(w) === WarningSeverity.DANGER,
  );
  const hasMedicationWarning = allMedicationWarnings.length > 0;

  const deleteMutation = useMutation({
    mutationFn: (medicationId: number) =>
      medicationService.deleteMedication(selectedProfileId!, medicationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['medications', selectedProfileId] });
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      await queryClient.invalidateQueries({ queryKey: ['schedules', selectedProfileId] });
      await queryClient.invalidateQueries({ queryKey: ['intake-logs', selectedProfileId] });
      setDeleteTarget(null);
      setFeedback({ type: 'success', text: '복용 약물을 비활성화했습니다.' });
    },
    onError: (error) => {
      setDeleteTarget(null);
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '약물 비활성화에 실패했습니다.'),
      });
    },
  });

  const handleOpenManualCreate = () => {
    setFeedback(null);
    setSelectedDrug(null);
    setEditingMedication(null);
    setFormOpen(true);
  };

  const handleSelectDrugFromSearch = (drug: DrugDetail) => {
    setFeedback(null);
    setSelectedDrug(drug);
    setEditingMedication(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (med: Medication) => {
    setFeedback(null);
    setSelectedDrug(null);
    setEditingMedication(med);
    setFormOpen(true);
  };

  const handleViewDrugDetail = async (itemSeq: string) => {
    setFeedback(null);
    try {
      const detail = await drugService.getDrugDetail(itemSeq, selectedProfileId);
      setDetailTarget(detail);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '의약품 상세 정보를 불러오지 못했습니다.'),
      });
    }
  };

  const handleSaved = async (saved: Medication, isNew: boolean) => {
    await queryClient.invalidateQueries({ queryKey: ['medications', selectedProfileId] });
    await queryClient.invalidateQueries({ queryKey: ['profiles'] });
    setFeedback({
      type: 'success',
      text: isNew
        ? `'${saved.displayName}' 약물을 등록했습니다.`
        : `'${saved.displayName}' 약물 정보를 수정했습니다.`,
    });
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">복용 약물</h1>
          <p className="text-sm text-muted-foreground">
            {selectedProfile
              ? `${selectedProfile.name} (${RELATIONSHIP_LABELS[selectedProfile.relationship]})님의 복용 약물 및 안전 주의사항`
              : '복용 중인 약물을 등록하고 관리합니다.'}
          </p>
        </div>

        {canEdit && selectedProfileId !== null && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setSearchOpen(true)}>
              <Search className="h-4 w-4" aria-hidden="true" />
              의약품 검색 등록
            </Button>
            <Button onClick={handleOpenManualCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              직접(수기) 등록
            </Button>
          </div>
        )}
      </section>

      {selectedProfile?.myRole === 'VIEWER' && (
        <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
          현재 프로필은 열람 전용(VIEWER) 권한입니다. 약물·스케줄 등록 및 수정은 편집 권한이
          있는 보호자만 가능합니다.
        </div>
      )}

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
          <span>{feedback.text}</span>
        </div>
      )}

      {medicationsQuery.isLoading ? (
        <Card>
          <CardContent className="py-8">
            <p className="text-sm text-muted-foreground">복용 약물 목록을 불러오는 중...</p>
          </CardContent>
        </Card>
      ) : medicationsQuery.data && medicationsQuery.data.length === 0 ? (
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
          <div className="grid grid-cols-1 gap-4">
            {medicationsQuery.data?.map((med) => (
              <Card key={med.medicationId}>
                <CardHeader className="space-y-3">
                  <WarningBadges
                    warnings={med.warnings}
                    lowStockWarning={med.lowStockWarning}
                    showDetails
                  />

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {med.drugInfo?.itemImageUrl ? (
                        <img
                          src={med.drugInfo.itemImageUrl}
                          alt={med.drugInfo.itemName}
                          className="h-14 w-20 shrink-0 rounded-xl border border-border-subtle object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-sage text-primary">
                          <Pill className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle>{med.displayName}</CardTitle>
                          {med.drugInfo?.etcOtcName && (
                            <Badge variant="outline">{med.drugInfo.etcOtcName}</Badge>
                          )}
                          <Badge variant="outline">
                            1회 {med.dosageAmount}
                            {DOSAGE_UNIT_LABELS[med.dosageUnit]}
                          </Badge>
                        </div>
                      <CardDescription>
                        {med.drugInfo ? med.drugInfo.itemName : '수기 등록 약물/영양제'}
                        {med.remainingQuantity !== null &&
                          ` · 잔여 ${med.remainingQuantity}${DOSAGE_UNIT_LABELS[med.dosageUnit]}`}
                      </CardDescription>
                      {med.instructionsMemo && (
                        <p className="text-sm text-foreground">{med.instructionsMemo}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {med.drugInfo?.itemSeq && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleViewDrugDetail(med.drugInfo!.itemSeq)}
                      >
                        약품 정보
                      </Button>
                    )}
                    {canEdit && (
                      <>
                        <Button variant="outline" size="sm" onClick={() => handleOpenEdit(med)}>
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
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
        </div>
      )}

      {selectedProfileId !== null && (
        <ScheduleSection
          profileId={selectedProfileId}
          medications={medicationsQuery.data ?? []}
          canEdit={canEdit}
          onFeedback={setFeedback}
        />
      )}

      <DrugSearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        profileId={selectedProfileId}
        onSelectDrug={handleSelectDrugFromSearch}
      />

      {selectedProfileId !== null && (
        <MedicationFormModal
          open={formOpen}
          onOpenChange={setFormOpen}
          profileId={selectedProfileId}
          selectedDrug={selectedDrug}
          editingMedication={editingMedication}
          onSaved={(saved, isNew) => void handleSaved(saved, isNew)}
        />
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
            <WarningBadges warnings={detailTarget.warnings} showDetails />
            {detailTarget.itemImageUrl && (
              <img
                src={detailTarget.itemImageUrl}
                alt={detailTarget.itemName}
                className="h-24 w-36 rounded-xl border border-border-subtle object-cover"
              />
            )}
            <dl className="max-h-72 space-y-2.5 overflow-y-auto text-sm">
              {[
                { label: '효능·효과', value: detailTarget.efcyQesitm },
                { label: '용법·용량', value: detailTarget.useMethodQesitm },
                { label: '경고', value: detailTarget.atpnWarnQesitm },
                { label: '주의사항', value: detailTarget.atpnQesitm },
                { label: '상호작용', value: detailTarget.intrcQesitm },
                { label: '부작용', value: detailTarget.seQesitm },
                { label: '보관법', value: detailTarget.depositMethodQesitm },
              ].map(({ label, value }) =>
                value ? (
                  <div key={label} className="rounded-xl bg-subtle p-3">
                    <dt className="font-semibold text-foreground">{label}</dt>
                    <dd className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                      {value}
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setDetailTarget(null)}>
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
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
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
