import { useState } from 'react';
import { MessageSquareText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/app/components/ConfirmDialog';
import { EmptyState } from '@/app/components/EmptyState';
import { useStoredValue } from '@/app/hooks/useStoredValue';
import { filterQa } from '@/app/lib/filters';
import { errorMessage } from '@/app/lib/format';
import { QaEditor } from '@/app/qa/QaEditor';
import { useSurface } from '@/app/surface';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { newId } from '@/shared/profile';
import { loadQa, updateQa } from '@/shared/storage';
import { STORE, type QaEntry } from '@/shared/types';

const EMPTY: QaEntry[] = [];

type RowProps = {
  entry: QaEntry;
  showType: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

function QaRow({ entry, showType, onEdit, onDelete }: RowProps) {
  const [first, ...rest] = entry.label_variants;
  return (
    <TableRow className="align-top hover:bg-accent">
      <TableCell className="max-w-0 py-2">
        <p className="line-clamp-2 font-medium text-foreground">{first}</p>
        {rest.length > 0 && (
          <Badge variant="secondary" className="mt-1 border-transparent bg-brand-soft px-1.5 py-0 font-medium text-primary tabular hover:bg-brand-soft">
            +{rest.length} variant{rest.length === 1 ? '' : 's'}
          </Badge>
        )}
      </TableCell>
      <TableCell className="max-w-0 py-2">
        <p className="line-clamp-3 whitespace-pre-line text-foreground">{entry.answer || <span className="text-muted-foreground">—</span>}</p>
        {!showType && <p className="mt-1 text-xs text-muted-foreground">{entry.type}</p>}
      </TableCell>
      {showType && <TableCell className="py-2 text-muted-foreground">{entry.type}</TableCell>}
      <TableCell className="py-2">
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={onEdit} aria-label={`Edit “${first}”`}>
            <Pencil />
          </Button>
          <ConfirmDialog
            title="Delete this answer?"
            description={`“${first}” will be removed from your Q&A bank.`}
            confirmLabel="Delete"
            onConfirm={onDelete}
            trigger={
              <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Delete “${first}”`}>
                <Trash2 />
              </Button>
            }
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

export function QaBankTab() {
  const isPopup = useSurface() === 'popup';
  const { value: qa, loaded } = useStoredValue(STORE.qa, loadQa, EMPTY);
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<QaEntry | null>(null);
  const visible = filterQa(qa, query);
  const columns = isPopup ? 3 : 4;

  const persist = async (update: (list: QaEntry[]) => QaEntry[], success: string) => {
    try {
      await updateQa(update);
      toast.success(success);
    } catch (err) {
      toast.error(`Could not save: ${errorMessage(err)}`);
    }
  };

  const handleAdd = () => {
    setEditingId(null);
    setDraft({ id: newId(), label_variants: [], answer: '', type: 'text' });
  };

  const handleSave = async (entry: QaEntry) => {
    const isNew = draft?.id === entry.id;
    await persist((list) => (isNew ? [entry, ...list] : list.map((e) => (e.id === entry.id ? entry : e))), 'Answer saved');
    if (isNew) setDraft(null);
    else setEditingId(null);
  };

  const handleDelete = (id: string) => persist((list) => list.filter((e) => e.id !== id), 'Answer deleted');

  const editorRow = (entry: QaEntry, onCancel: () => void) => (
    <TableRow key={entry.id} className="hover:bg-transparent">
      <TableCell colSpan={columns} className="p-2">
        <QaEditor entry={entry} onSave={handleSave} onCancel={onCancel} />
      </TableCell>
    </TableRow>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions and answers" className="pl-8" aria-label="Search Q&A bank" />
        </div>
        <Button variant="outline" onClick={handleAdd} disabled={draft !== null}>
          <Plus /> Add answer
        </Button>
      </div>
      <p className="text-sm text-muted-foreground tabular">
        {query ? `${visible.length} of ${qa.length} answers` : `${qa.length} saved answer${qa.length === 1 ? '' : 's'}`}
      </p>

      {loaded && qa.length === 0 && !draft ? (
        <EmptyState icon={MessageSquareText} title="No saved answers yet">
          Add answers to questions that are not in your profile — e.g. “Why do you want to join us?” — and they will be filled wherever a matching question appears.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
          <Table className="table-fixed">
            <TableHeader className="bg-surface">
              <TableRow className="hover:bg-surface">
                <TableHead className="w-[42%]">Question</TableHead>
                <TableHead>Answer</TableHead>
                {!isPopup && <TableHead className="w-24">Type</TableHead>}
                <TableHead className="w-[76px]">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {draft && editorRow(draft, () => setDraft(null))}
              {visible.map((entry) =>
                entry.id === editingId ? (
                  editorRow(entry, () => setEditingId(null))
                ) : (
                  <QaRow key={entry.id} entry={entry} showType={!isPopup} onEdit={() => setEditingId(entry.id)} onDelete={() => handleDelete(entry.id)} />
                ),
              )}
              {visible.length === 0 && query && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columns} className="py-8 text-center text-muted-foreground">
                    No answers match “{query}”.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
