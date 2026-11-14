import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full border px-3 py-1 text-left text-sm font-semibold leading-snug break-words',
  {
    variants: {
      variant: {
        default: 'border-sage-border bg-sage text-sage-foreground',
        outline: 'border-border bg-surface text-foreground',
        taken: 'border-taken-border bg-taken-bg text-taken-fg',
        pending: 'border-pending-border bg-pending-bg text-pending-fg',
        snoozed: 'border-snoozed-border bg-snoozed-bg text-snoozed-fg',
        missed: 'border-missed-border bg-missed-bg text-missed-fg',
        skipped: 'border-skipped-border bg-skipped-bg text-skipped-fg',
        danger: 'border-danger-border bg-danger-bg text-danger-fg',
        warning: 'border-warning-border bg-warning-bg text-warning-fg',
        info: 'border-info-border bg-info-bg text-info-fg',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
