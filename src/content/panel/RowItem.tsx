import { useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { FileUp, Frame } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { Row } from '../types';
import type { PanelActions } from './store';
import { StatusDot } from './StatusDot';

const MAX_CHIPS = 12;

/** Run a handler only for real user input, never for events a page script dispatched. */
export const trusted = <E extends SyntheticEvent>(fn: (e: E) => void) => (e: E): void => {
  if (e.nativeEvent.isTrusted) fn(e);
};

interface RowItemProps {
  row: Row;
  pending: boolean;
  actions: PanelActions;
}

function AnswerEditor({ row, pending, actions }: RowItemProps) {
  // Review rows start with the default we filled, so the user edits rather than retypes.
  const [value, setValue] = useState(row.review ? row.answer ?? '' : '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (answer: string): Promise<void> => {
    setError(null);
    const res = await actions.answer(row, answer);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    if (res.learned) toast.success('Saved — will auto-fill next time');
    else if (row.sensitive) toast.success('Filled from your profile');
    else toast.success('Updated for this job');
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.nativeEvent.isTrusted && e.key === 'Enter') {
      e.preventDefault();
      void submit(value);
    }
  };

  const chips = [...new Set([...(row.choices ?? []), ...(row.options ?? []).slice(0, MAX_CHIPS)])];
  const placeholder = row.suggested ? `e.g. ${row.suggested}` : 'Type your answer once — saved for next time';
  const saveLabel = row.review ? 'Update' : 'Fill & save';

  return (
    <div className="mt-2 flex flex-col gap-2">
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Button key={c} type="button" variant="outline" size="sm" disabled={pending} className="h-7 px-2 text-xs font-normal"
              onClick={trusted(() => void submit(c))} title="Use this answer">
              {c}
            </Button>
          ))}
        </div>
      )}
      {row.multiline ? (
        <>
          <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={row.review ? 6 : 3} disabled={pending}
            placeholder={placeholder} aria-label={`Answer for ${row.label}`} />
          <div className="flex justify-end">
            <Button type="button" variant="secondary" size="sm" disabled={pending || !value.trim()} onClick={trusted(() => void submit(value))}>
              {pending ? 'Filling…' : saveLabel}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          <Input value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={onKey} disabled={pending}
            placeholder={placeholder} aria-label={`Answer for ${row.label}`} className="h-8" />
          <Button type="button" variant="secondary" size="sm" disabled={pending || !value.trim()} onClick={trusted(() => void submit(value))}>
            {pending ? 'Filling…' : saveLabel}
          </Button>
        </div>
      )}
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}

function AmberBody({ row, pending, actions }: RowItemProps) {
  if (row.frameGate) {
    return (
      <div className="mt-2">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={trusted(() => actions.approveFrame(row))}>
          <Frame className="size-3.5" aria-hidden />
          Fill this frame
        </Button>
      </div>
    );
  }
  if (row.file) {
    return (
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        <FileUp className="size-3.5 shrink-0" aria-hidden />
        Browsers never let extensions attach files — use the page&apos;s upload button.
      </p>
    );
  }
  return <AnswerEditor row={row} pending={pending} actions={actions} />;
}

/** One field in the review Sheet: status dot, label (click to scroll), answer or editor. */
export function RowItem({ row, pending, actions }: RowItemProps) {
  return (
    <div data-jaf-row="" data-status={row.status} data-review={row.review ? '' : undefined}
      className={cn('border-b border-border px-4 py-3 last:border-b-0', row.status === 'grey' && 'text-muted-foreground')}>
      <div className="flex items-start gap-2">
        <StatusDot status={row.status} className="mt-1.5" />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={trusted(() => actions.flash(row))} title="Scroll to this field"
            className="block max-w-full break-words text-left text-sm font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-sm">
            {row.label || '(unlabelled field)'}
          </button>
          {row.status === 'green' && (
            <p className="mt-0.5 break-words text-sm text-muted-foreground">
              <span className="line-clamp-3">{row.answer}</span>
              {row.source && <span className="text-xs text-disabled"> · {row.source === 'you' ? 'your answer' : row.source}</span>}
            </p>
          )}
          {row.status === 'grey' && <p className="mt-0.5 break-words text-xs">Already filled: {row.answer}</p>}
          {row.status === 'amber' && (
            <>
              <p className="mt-0.5 text-xs text-muted-foreground">{row.reason || 'Needs your answer'}</p>
              <AmberBody row={row} pending={pending} actions={actions} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
