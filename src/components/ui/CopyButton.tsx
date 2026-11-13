import { AlertCircle, Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}

function legacyExecCopy(value: string): boolean {
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  document.body.append(field);
  field.select();
  try {
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } finally {
    field.remove();
  }
}

async function copyText(value: string): Promise<boolean> {
  if (!value) {
    return false;
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
    return legacyExecCopy(value);
  } catch {
    try {
      return legacyExecCopy(value);
    } catch {
      return false;
    }
  }
}

/**
 * 클립보드 복사 버튼.
 * 복사 피드백 중에도 포커스를 유지하기 위해 버튼을 비활성화하지 않고,
 * 버튼 외부의 live region(role="status")으로 시각·스크린리더 피드백을 함께 제공한다.
 */
export function CopyButton({
  text,
  label = '복사',
  copiedLabel = '복사됨',
  className,
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState('');
  const timerRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef('');

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    const ok = await copyText(text);
    const baseMessage = ok ? '클립보드에 복사되었습니다.' : '클립보드 복사에 실패했습니다.';
    const message =
      baseMessage === lastAnnouncementRef.current ? `${baseMessage}\u00A0` : baseMessage;
    lastAnnouncementRef.current = message;

    setStatus(ok ? 'copied' : 'failed');
    setLiveMessage(message);

    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setLiveMessage('');
    }, 2200);
  };

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void handleCopy()}
        data-copied={status === 'copied' ? 'true' : undefined}
        data-failed={status === 'failed' ? 'true' : undefined}
        className="min-h-10 min-w-10"
      >
        {status === 'copied' ? (
          <Check className="h-4 w-4 text-taken-fg" aria-hidden="true" />
        ) : status === 'failed' ? (
          <AlertCircle className="h-4 w-4 text-missed-fg" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{status === 'copied' ? copiedLabel : label}</span>
      </Button>
      <span
        role="status"
        className={cn(
          'text-xs font-medium transition-opacity',
          status === 'idle'
            ? 'sr-only opacity-0'
            : status === 'copied'
              ? 'text-taken-fg opacity-100'
              : 'text-missed-fg opacity-100',
        )}
      >
        {liveMessage}
      </span>
    </span>
  );
}
