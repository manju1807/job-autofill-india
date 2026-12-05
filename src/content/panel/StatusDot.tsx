import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { RowStatus } from '../types';

const DOT: Record<RowStatus, string> = { green: 'bg-success', amber: 'bg-warning', grey: 'bg-skipped' };
const SOFT: Record<RowStatus, string> = { green: 'bg-success-soft', amber: 'bg-warning-soft', grey: 'bg-skipped-soft' };

export function StatusDot({ status, className }: { status: RowStatus; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', DOT[status], className)} aria-hidden />;
}

/** Count badge: status colour only as a dot on a soft fill. */
export function CountBadge({ status, count, label }: { status: RowStatus; count: number; label: string }) {
  return (
    <Badge variant="secondary" data-jaf-count={status}
      className={cn('gap-1.5 border-transparent px-2 py-0.5 font-medium text-foreground shadow-none tabular hover:bg-inherit', SOFT[status])}>
      <StatusDot status={status} className="size-1.5" />
      {count} {label}
    </Badge>
  );
}
