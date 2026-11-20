import { AlertCircle, CheckCircle2, Download } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as intakeService from '@/services/intake.service';
import {
  MAX_EXPORT_RANGE_DAYS,
  validateExportDateRange,
  type IntakeExportFormat,
} from '@/services/intake.service';
import { addDaysToDateKey } from '@/services/statistics.service';

interface IntakeExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number;
  todayKey: string;
}

function triggerBrowserFileDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * 복약 이력 CSV(UTF-8 BOM) / JSON 백업 파일 다운로드 모달.
 */
export function IntakeExportModal({
  open,
  onOpenChange,
  profileId,
  todayKey,
}: IntakeExportModalProps) {
  const [startDate, setStartDate] = useState(() => addDaysToDateKey(todayKey, -29));
  const [endDate, setEndDate] = useState(todayKey);
  const [format, setFormat] = useState<IntakeExportFormat>('csv');
  const [includePrn, setIncludePrn] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && !isExporting) {
      setErrorMessage(null);
      setSuccessMessage(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const validationError = validateExportDateRange(startDate, endDate);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const offlineMessage = assertOnlineForUnsupportedAction('복약 이력 백업 다운로드');
    if (offlineMessage) {
      setErrorMessage(offlineMessage);
      return;
    }

    setIsExporting(true);
    try {
      const result = await intakeService.exportIntakeLogs(profileId, {
        startDate,
        endDate,
        format,
        includePrn,
        bom: true,
      });
      triggerBrowserFileDownload(result.blob, result.filename);
      setSuccessMessage(`'${result.filename}' 파일 다운로드를 시작했습니다.`);
    } catch (error) {
      setErrorMessage(
        getOfflineWriteErrorMessage(
          error,
          '복약 이력 백업 다운로드',
          '복약 이력 백업 파일을 생성하지 못했습니다.',
        ),
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="복약 이력 백업 다운로드"
      description={`지정한 기간(최대 ${MAX_EXPORT_RANGE_DAYS}일)의 복약 기록을 CSV(Excel 호환 UTF-8 BOM) 또는 JSON 파일로 저장합니다.`}
      className="max-w-lg"
    >
      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
        <OfflineNotice actionLabel="복약 이력 백업 다운로드" />

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="export-start-date">시작일</Label>
            <DatePicker
              id="export-start-date"
              value={startDate}
              presets={[
                { label: '최근 30일', value: addDaysToDateKey(todayKey, -29) },
                { label: '최근 90일', value: addDaysToDateKey(todayKey, -89) },
              ]}
              onChange={(val) => {
                setErrorMessage(null);
                setStartDate(val);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="export-end-date">종료일</Label>
            <DatePicker
              id="export-end-date"
              value={endDate}
              presets={[{ label: '오늘', value: todayKey }]}
              onChange={(val) => {
                setErrorMessage(null);
                setEndDate(val);
              }}
            />
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-foreground">파일 형식</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label
              className={
                format === 'csv'
                  ? 'flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-primary bg-sage/40 px-3.5 py-2.5 text-sm font-semibold text-foreground'
                  : 'flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-sm text-muted-foreground'
              }
            >
              <input
                type="radio"
                name="export-format"
                value="csv"
                checked={format === 'csv'}
                onChange={() => setFormat('csv')}
                className="h-4 w-4 shrink-0 cursor-pointer"
              />
              <span>CSV (Excel 한글 호환)</span>
            </label>
            <label
              className={
                format === 'json'
                  ? 'flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-primary bg-sage/40 px-3.5 py-2.5 text-sm font-semibold text-foreground'
                  : 'flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-sm text-muted-foreground'
              }
            >
              <input
                type="radio"
                name="export-format"
                value="json"
                checked={format === 'json'}
                onChange={() => setFormat('json')}
                className="h-4 w-4 shrink-0 cursor-pointer"
              />
              <span>JSON (원본 구조 데이터)</span>
            </label>
          </div>
        </fieldset>

        <label
          htmlFor="export-include-prn"
          className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-sm"
        >
          <input
            id="export-include-prn"
            type="checkbox"
            checked={includePrn}
            onChange={(event) => setIncludePrn(event.target.checked)}
            className="h-5 w-5 shrink-0 cursor-pointer"
          />
          <span className="text-foreground">필요시 복용(PRN) 기록 함께 포함하기</span>
        </label>

        <div className="flex justify-end gap-2.5 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={isExporting}
            onClick={() => handleClose(false)}
          >
            닫기
          </Button>
          <Button type="submit" disabled={isExporting} aria-busy={isExporting}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {isExporting ? '생성 중...' : '백업 다운로드'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
