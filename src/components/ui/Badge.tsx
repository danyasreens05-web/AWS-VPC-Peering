import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'outline' | 'amber' | 'slate';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variants: Record<BadgeVariant, string> = {
  default: 'bg-slate-100 text-slate-700',
  success: 'bg-green-100 text-green-800 border border-green-200',
  warning: 'bg-amber-100 text-amber-800 border border-amber-200',
  danger: 'bg-red-100 text-red-800 border border-red-200',
  info: 'bg-cyan-100 text-cyan-800 border border-cyan-200',
  neutral: 'bg-slate-100 text-slate-600 border border-slate-200',
  outline: 'bg-transparent text-slate-500 border border-slate-300',
  amber: 'bg-amber-100 text-amber-800 border border-amber-300',
  slate: 'bg-slate-200 text-slate-700 border border-slate-300',
};

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

import type { DeployStatus } from '@/types/inventory';

export function StatusBadge({ status }: { status: DeployStatus }) {
  const map: Record<DeployStatus, { variant: BadgeVariant; label: string }> = {
    'NOT_DEPLOYED': { variant: 'neutral', label: 'NOT DEPLOYED' },
    'DEPLOYING': { variant: 'amber', label: 'DEPLOYING' },
    'ACTIVE': { variant: 'success', label: 'ACTIVE' },
    'FAILED': { variant: 'danger', label: 'FAILED' },
    'DESTROYED': { variant: 'slate', label: 'DESTROYED' },
    'UNKNOWN': { variant: 'outline', label: 'UNKNOWN' },
  };
  const { variant, label } = map[status];
  return <Badge variant={variant}>{label}</Badge>;
}
