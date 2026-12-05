import type { ReactNode } from 'react';
import { useSurface } from '@/app/surface';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Props = {
  title: string;
  description?: string;
  /** Right-aligned header content (e.g. an "Add" button). */
  action?: ReactNode;
  /** Lay children out in the 2-column field grid (default true). */
  grid?: boolean;
  children: ReactNode;
};

/** A profile section: white card with a 14px semibold title and muted description. */
export function Section({ title, description, action, grid = true, children }: Props) {
  const isPopup = useSurface() === 'popup';
  return (
    <Card className={cn('rounded-lg shadow-sm', isPopup ? 'p-4' : 'p-6')}>
      <div className={cn('flex items-start justify-between gap-4', isPopup ? 'mb-4' : 'mb-6')}>
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-5 text-foreground">{title}</h3>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className={cn(grid && 'grid grid-cols-2', grid && (isPopup ? 'gap-x-2 gap-y-4' : 'gap-x-4 gap-y-4'))}>{children}</div>
    </Card>
  );
}
