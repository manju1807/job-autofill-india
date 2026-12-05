import { GraduationCap, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/app/components/ConfirmDialog';
import { SelectField, TextField, type Option } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import { useSurface } from '@/app/surface';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { EDU_DEFAULT } from '@/shared/profile';
import { EDU_LEVELS, type Education } from '@/shared/types';
import type { SectionProps } from './sectionProps';

const LEVEL_OPTIONS: readonly Option<string>[] = EDU_LEVELS.map((l) => ({ value: l, label: l }));
const SCORE_OPTIONS: readonly Option<string>[] = [
  { value: 'Percentage', label: 'Percentage' },
  { value: 'CGPA', label: 'CGPA' },
];

type EntryProps = {
  index: number;
  value: Education;
  onChange: <K extends keyof Education>(key: K, v: Education[K]) => void;
  onRemove: () => void;
};

function EducationEntry({ index, value, onChange, onRemove }: EntryProps) {
  const isPopup = useSurface() === 'popup';
  const id = (k: string) => `e${index}-${k}`;
  const set =
    <K extends keyof Education>(key: K) =>
    (v: Education[K]) =>
      onChange(key, v);
  const isCgpa = value.score_type === 'CGPA';
  const heading = [value.level, value.degree].filter(Boolean).join(' · ') || `Education ${index + 1}`;

  return (
    <div className={cn('rounded-md bg-surface', isPopup ? 'p-2' : 'p-4')}>
      <div className="mb-2 flex items-center justify-between gap-2 pl-2">
        <p className="truncate text-sm font-medium text-foreground">{heading}</p>
        <ConfirmDialog
          title="Remove this education entry?"
          description={`"${heading}" will be removed from your profile.`}
          confirmLabel="Remove"
          onConfirm={onRemove}
          trigger={
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Remove ${heading}`}>
              <Trash2 />
            </Button>
          }
        />
      </div>
      <div className={cn('grid grid-cols-2 rounded-md bg-card p-4 shadow-sm', isPopup ? 'gap-x-2 gap-y-4' : 'gap-4')}>
        <SelectField id={id('level')} label="Level" value={value.level} options={LEVEL_OPTIONS} onChange={set('level')} unsetLabel={null} />
        <TextField id={id('year')} label="Year of passing" inputMode="numeric" value={value.year_of_passing} onChange={set('year_of_passing')} placeholder="e.g. 2021" />
        <TextField id={id('degree')} label="Degree" value={value.degree} onChange={set('degree')} placeholder="e.g. B.Tech" />
        <TextField id={id('spec')} label="Specialization" value={value.specialization} onChange={set('specialization')} />
        <TextField id={id('inst')} label="Institution" value={value.institution} onChange={set('institution')} wide />
        <TextField id={id('board')} label="Board / University" value={value.board_university} onChange={set('board_university')} wide />
        <SelectField id={id('stype')} label="Score type" value={value.score_type} options={SCORE_OPTIONS} onChange={set('score_type')} unsetLabel={null} />
        <TextField id={id('score')} label={isCgpa ? 'CGPA' : 'Marks (%)'} inputMode="decimal" value={value.score_value} onChange={set('score_value')} />
        {isCgpa && <TextField id={id('scale')} label="CGPA scale" inputMode="decimal" value={value.cgpa_scale} onChange={set('cgpa_scale')} placeholder="10" />}
      </div>
    </div>
  );
}

export function EducationSection({ value, onChange }: SectionProps<Education[]>) {
  const add = () => onChange((prev) => [...prev, { ...EDU_DEFAULT }]);
  const remove = (index: number) => onChange((prev) => prev.filter((_, i) => i !== index));
  const update =
    (index: number) =>
    <K extends keyof Education>(key: K, v: Education[K]) =>
      onChange((prev) => prev.map((e, i) => (i === index ? { ...e, [key]: v } : e)));

  return (
    <Section
      title="Education"
      description="Most recent first. 10th and 12th are often asked separately."
      grid={false}
      action={
        <Button variant="secondary" size="sm" onClick={add}>
          <Plus /> Add
        </Button>
      }
    >
      {value.length === 0 ? (
        <div className="flex items-center gap-2 rounded-md bg-surface px-4 py-4 text-sm text-muted-foreground">
          <GraduationCap className="size-4 shrink-0" aria-hidden />
          No education added yet.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {value.map((edu, i) => (
            // Education entries have no id; inputs are fully controlled, so index keys are safe here.
            <EducationEntry key={i} index={i} value={edu} onChange={update(i)} onRemove={() => remove(i)} />
          ))}
        </div>
      )}
    </Section>
  );
}
