import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('inline-block text-sm font-semibold text-foreground lg:text-[0.9375rem]', className)}
      {...props}
    />
  );
}
