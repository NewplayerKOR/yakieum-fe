import { CheckCircle2, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { LEGAL_DOCUMENTS, type LegalDocumentId } from '@/data/legal-documents';

export interface LegalDocumentDialogProps {
  documentId: LegalDocumentId | null;
  onOpenChange: (open: boolean) => void;
  /** 회원가입 동의 맥락에서 제공 시 [동의하고 닫기] 버튼을 활성화한다. */
  onAgree?: (documentId: LegalDocumentId) => void;
  isAgreed?: boolean;
}

/**
 * 서비스 이용약관·개인정보처리방침·민감정보 처리 고지를 네이티브 <Dialog>로 표시하는 뷰어.
 */
export function LegalDocumentDialog({
  documentId,
  onOpenChange,
  onAgree,
  isAgreed = false,
}: LegalDocumentDialogProps) {
  const doc = documentId ? LEGAL_DOCUMENTS[documentId] : null;

  return (
    <Dialog
      open={doc !== null}
      onOpenChange={onOpenChange}
      title={doc?.title ?? '약관 안내'}
      description={
        doc ? `${doc.version} · 시행일 ${doc.effectiveDate}` : undefined
      }
      className="max-w-2xl"
    >
      {doc && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-sage-border bg-sage/45 px-4 py-3 text-sm text-sage-foreground">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
            <p className="min-w-0 flex-1 leading-relaxed break-words">{doc.summary}</p>
          </div>

          <div
            role="region"
            aria-label={`${doc.title} 전문`}
            tabIndex={0}
            className="max-h-[min(56dvh,28rem)] space-y-5 overflow-y-auto rounded-xl border border-border-subtle bg-subtle/40 p-4 text-sm leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5 sm:text-base"
          >
            {doc.sections.map((section) => (
              <section key={section.id} className="space-y-2">
                <h3 className="text-base font-bold text-foreground sm:text-lg">
                  {section.heading}
                </h3>
                {section.paragraphs.map((paragraph, index) => (
                  <p key={`${section.id}-p-${index}`} className="text-muted-foreground break-words">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
                    {section.bullets.map((item, index) => (
                      <li key={`${section.id}-b-${index}`} className="break-words">
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              data-autofocus="true"
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto"
            >
              닫기
            </Button>
            {onAgree && (
              <Button
                type="button"
                onClick={() => {
                  onAgree(doc.id);
                  onOpenChange(false);
                }}
                className="w-full sm:w-auto"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {isAgreed ? '동의 상태 유지하고 닫기' : '내용 확인 및 동의하기'}
              </Button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
