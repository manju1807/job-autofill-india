import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { SelectField, type Option } from '@/app/components/fields';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { QA_TYPES, type QaEntry, type QaType } from '@/shared/types';

const TYPE_OPTIONS: readonly Option<QaType>[] = QA_TYPES.map((t) => ({ value: t, label: t }));
const MAX_VARIANTS = 50;

type Props = {
  entry: QaEntry;
  onSave: (entry: QaEntry) => void;
  onCancel: () => void;
};

/** Inline editor for one Q&A entry: variants (one per line), answer, field type. */
export function QaEditor({ entry, onSave, onCancel }: Props) {
  const [variants, setVariants] = useState(entry.label_variants.join('\n'));
  const [answer, setAnswer] = useState(entry.answer);
  const [type, setType] = useState<QaType>(entry.type);
  const idBase = `qa-${entry.id}`;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const label_variants = variants
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, MAX_VARIANTS);
    if (label_variants.length === 0) {
      toast.error('Add at least one question wording.');
      return;
    }
    onSave({ ...entry, label_variants, answer, type });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-md bg-surface p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idBase}-q`}>Question wordings</Label>
        <Textarea
          id={`${idBase}-q`}
          rows={3}
          value={variants}
          onChange={(e) => setVariants(e.target.value)}
          placeholder={'How soon can you join?\nNotice period'}
          autoFocus
        />
        <p className="text-xs text-muted-foreground">One per line — every wording a form might use for this question.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idBase}-a`}>Answer</Label>
        <Textarea id={`${idBase}-a`} rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 items-end gap-2">
        <SelectField id={`${idBase}-t`} label="Field type" value={type} options={TYPE_OPTIONS} onChange={(v) => v && setType(v)} unsetLabel={null} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="outline">Save</Button>
        </div>
      </div>
    </form>
  );
}
