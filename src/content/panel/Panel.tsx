import { useSyncExternalStore } from 'react';
import { ShieldCheck, WandSparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PortalContainerProvider } from '@/components/ui/portal-context';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Toaster } from '@/components/ui/sonner';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { DAILY_PACE_LIMIT } from '@/shared/types';
import type { Row, RowStatus } from '../types';
import { ResumePicker } from './ResumePicker';
import { RowItem, trusted } from './RowItem';
import { CountBadge, StatusDot } from './StatusDot';
import { rowKey, type PanelActions, type PanelState, type Store } from './store';

type Props = {
  store: Store<PanelState>;
  actions: PanelActions;
  portal: HTMLElement;
};

const ORDER: Record<RowStatus, number> = { amber: 0, green: 1, grey: 2 };
const fmtDay = (iso: string): string => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function Fab({ onClick }: { onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" data-jaf-fab="" onClick={trusted(onClick)} aria-label="Autofill this application (Ctrl+Shift+F)"
          className="fixed bottom-5 right-5 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-[transform,background-color] duration-150 hover:bg-primary-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2">
          <WandSparkles className="size-5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side="left">Autofill · Ctrl+Shift+F</TooltipContent>
    </Tooltip>
  );
}

function ProgressLine({ state }: { state: PanelState }) {
  const p = state.progress;
  if (!state.filling) return null;
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : 0;
  return (
    <div className="px-4 pb-3" aria-live="polite">
      <div className="mb-1 flex justify-between text-xs text-muted-foreground tabular">
        <span>Filling one field at a time…</span>
        {p && <span>{p.done} of {p.total}</span>}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function DuplicateBanner({ date }: { date: string }) {
  return (
    <div role="status" data-jaf-duplicate="" className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
      <StatusDot status="amber" />
      <span>You already applied here on <span className="font-medium tabular">{fmtDay(date)}</span></span>
    </div>
  );
}

function EmptyRows({ filling }: { filling: boolean }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{filling ? 'Looking for fields…' : 'No form fields found on this page yet.'}</p>;
}

function SheetBody({ state, actions }: { state: PanelState; actions: PanelActions }) {
  const rows: Row[] = [...state.rows.values()].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const count = (s: RowStatus): number => rows.filter((r) => r.status === s).length;
  const needsResume = rows.some((r) => r.file && r.fileKind === 'resume');
  const overPace = state.today > DAILY_PACE_LIMIT;
  return (
    <>
      <SheetHeader className="space-y-2 px-4 pb-3 pt-4 pr-12 text-left">
        <div className="flex items-center gap-2">
          <SheetTitle className="text-base">Review autofill</SheetTitle>
          <Badge variant="secondary" className={cn('ml-auto border-transparent px-2 py-0.5 font-medium shadow-none tabular', overPace ? 'bg-warning-soft' : 'bg-secondary')}>
            Today: {state.today}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <CountBadge status="green" count={count('green')} label="filled" />
          <CountBadge status="amber" count={count('amber')} label="need you" />
          <CountBadge status="grey" count={count('grey')} label="skipped" />
        </div>
        <SheetDescription className="flex items-center gap-1.5 text-xs">
          <ShieldCheck className="size-3.5" aria-hidden />
          Never submits and never attaches files — you stay in control.
        </SheetDescription>
      </SheetHeader>
      <ProgressLine state={state} />
      <Separator />
      <ScrollArea className="min-h-0 flex-1 [&_[data-radix-scroll-area-viewport]>div]:!block">
        {state.duplicateOf && <DuplicateBanner date={state.duplicateOf} />}
        {needsResume && (
          <ResumePicker resumes={state.resumes} choice={state.resumeChoice} onChoose={actions.chooseResume} onOpenResumes={actions.openResumes} />
        )}
        <div className="py-1" data-jaf-rows="">
          {rows.length === 0 ? <EmptyRows filling={state.filling} /> : rows.map((r) => (
            <RowItem key={rowKey(r)} row={r} pending={state.pending.has(rowKey(r))} actions={actions} />
          ))}
        </div>
      </ScrollArea>
      <Separator />
      <div className="flex gap-2 bg-card px-4 py-3">
        <Button type="button" className="flex-1 gap-1.5" disabled={state.filling} onClick={trusted(actions.trigger)} data-jaf-fill-remaining="">
          <WandSparkles className="size-4" aria-hidden />
          {state.filling ? 'Filling…' : 'Fill remaining'}
        </Button>
        <Button type="button" variant="secondary" onClick={trusted(actions.dismiss)}>Dismiss</Button>
      </div>
    </>
  );
}

/** In-page UI: lavender FAB + non-modal review Sheet + toasts, all inside our shadow root. */
export function Panel({ store, actions, portal }: Props) {
  const state = useSyncExternalStore(store.subscribe, store.get);
  return (
    <PortalContainerProvider container={portal}>
      <TooltipProvider delayDuration={300}>
        {state.fab && !state.open && <Fab onClick={actions.trigger} />}
        <Sheet open={state.open} modal={false} onOpenChange={(o) => { if (!o) actions.closeSheet(); }}>
          <SheetContent side="right" hideOverlay data-jaf-sheet=""
            className="flex w-[380px] max-w-[calc(100vw-16px)] flex-col gap-0 border-border bg-background p-0 shadow-lg sm:max-w-[380px]"
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
            onOpenAutoFocus={(e) => e.preventDefault()}>
            <SheetBody state={state} actions={actions} />
          </SheetContent>
        </Sheet>
        <Toaster position="bottom-left" />
      </TooltipProvider>
    </PortalContainerProvider>
  );
}
