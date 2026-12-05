import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Props = {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
};

/** Quiet empty state on the elevated surface layer. */
export function EmptyState({ icon: Icon, title, children }: Props) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-surface px-4 py-8 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-card text-muted-foreground shadow-sm">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="text-base font-medium text-foreground">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
