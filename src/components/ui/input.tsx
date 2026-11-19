import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, type = 'text', ref, ...props }: ComponentPropsWithRef<'input'>) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex min-h-12 w-full rounded-xl border border-border bg-surface px-4 py-2.5 text-base text-foreground placeholder:text-caption transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary aria-[invalid=true]:border-missed-border disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
