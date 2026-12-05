import { useMemo, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Section } from '@/app/components/Section';
import { validateExtraKey } from '@/app/lib/filters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CATALOG } from '@/shared/catalog';
import type { SectionProps } from './sectionProps';

const CATALOG_KEYS = Object.keys(CATALOG).sort();
const DATALIST_ID = 'extra-key-suggestions';

type Extra = Record<string, string>;

function withoutKey(extra: Extra, key: string): Extra {
  return Object.fromEntries(Object.entries(extra).filter(([k]) => k !== key));
}

function AddExtraForm({ value, onChange }: SectionProps<Extra>) {
  const [key, setKey] = useState('');
  const [answer, setAnswer] = useState('');
  const unused = useMemo(() => CATALOG_KEYS.filter((k) => !Object.prototype.hasOwnProperty.call(value, k)), [value]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const k = key.trim();
    const error = validateExtraKey(k, value);
    if (error) {
      toast.error(error);
      return;
    }
    onChange((prev) => ({ ...prev, [k]: answer }));
    setKey('');
    setAnswer('');
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 rounded-md bg-surface p-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="extra-new-key" className="text-xs text-muted-foreground">
          Field key
        </Label>
        <Input id="extra-new-key" list={DATALIST_ID} value={key} onChange={(e) => setKey(e.target.value)} placeholder="e.g. pan_number" autoComplete="off" />
        <datalist id={DATALIST_ID}>
          {unused.map((k) => (
            <option key={k} value={k}>
              {CATALOG[k]?.[0] ?? k}
            </option>
          ))}
        </datalist>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="extra-new-value" className="text-xs text-muted-foreground">
          Answer
        </Label>
        <Input id="extra-new-value" value={answer} onChange={(e) => setAnswer(e.target.value)} autoComplete="off" />
      </div>
      <Button type="submit" variant="secondary" aria-label="Add field">
        <Plus /> Add
      </Button>
    </form>
  );
}

export function ExtraFieldsSection({ value, onChange }: SectionProps<Extra>) {
  const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b));

  const remove = (key: string) => {
    const previous = value[key];
    onChange((prev) => withoutKey(prev, key));
    toast(`Removed “${key}”`, {
      action: { label: 'Undo', onClick: () => onChange((prev) => ({ ...prev, [key]: previous })) },
    });
  };

  return (
    <Section
      title="Other saved fields"
      description="Answers for anything not covered above (PAN, Aadhaar, languages…). Start typing a key to see suggestions."
      grid={false}
    >
      <div className="flex flex-col gap-2">
        {entries.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <Label htmlFor={`extra-${k}`} className="flex min-w-0 flex-col">
              <span className="truncate font-mono text-xs text-foreground">{k}</span>
              {CATALOG[k] && <span className="truncate text-xs font-normal text-muted-foreground">{CATALOG[k][0]}</span>}
            </Label>
            <Input id={`extra-${k}`} value={v} onChange={(e) => onChange((prev) => ({ ...prev, [k]: e.target.value }))} autoComplete="off" />
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => remove(k)} aria-label={`Remove ${k}`}>
              <X />
            </Button>
          </div>
        ))}
        <AddExtraForm value={value} onChange={onChange} />
      </div>
    </Section>
  );
}
