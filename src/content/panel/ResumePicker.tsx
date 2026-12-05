import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { ResumeMeta } from '@/shared/types';
import { trusted } from './RowItem';

type Props = {
  resumes: readonly ResumeMeta[];
  choice: string | null;
  onChoose: (id: string) => void;
  onOpenResumes: () => void;
};

/** Which resume variant to attach on this site (remembered per domain). Upload stays manual. */
export function ResumePicker({ resumes, choice, onChoose, onOpenResumes }: Props) {
  const chosen = resumes.find((r) => r.id === choice);
  return (
    <section aria-labelledby="jaf-resume-heading" className="mx-4 mt-3 rounded-lg border border-border bg-card p-3 shadow-sm">
      <div className="flex items-center gap-2">
        <FileText className="size-4 text-muted-foreground" aria-hidden />
        <h3 id="jaf-resume-heading" className="flex-1 text-sm font-semibold">Resume for this site</h3>
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={trusted(onOpenResumes)}>
          Manage
        </Button>
      </div>
      {resumes.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">No resumes saved yet. Add up to 3 variants in Resumes, then pick one here per site.</p>
      ) : (
        <>
          <RadioGroup value={choice ?? undefined} onValueChange={onChoose} className="mt-2 gap-1.5" aria-label="Resume variant">
            {resumes.map((r) => (
              <div key={r.id} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-surface">
                <RadioGroupItem value={r.id} id={`jaf-resume-${r.id}`} />
                <Label htmlFor={`jaf-resume-${r.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">{r.fileName}</span>
                </Label>
              </div>
            ))}
          </RadioGroup>
          {chosen && (
            <p className="mt-2 text-xs text-muted-foreground">
              Attach <span className="font-medium text-foreground">{chosen.fileName}</span> with the page&apos;s upload button.
            </p>
          )}
        </>
      )}
    </section>
  );
}
