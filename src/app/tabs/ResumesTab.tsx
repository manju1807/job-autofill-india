import { FileText, ShieldCheck } from 'lucide-react';
import { EmptyState } from '@/app/components/EmptyState';
import { useStoredValue } from '@/app/hooks/useStoredValue';
import { AddResumeForm } from '@/app/resumes/AddResumeForm';
import { ResumeRow } from '@/app/resumes/ResumeRow';
import { loadResumeMetas } from '@/shared/storage';
import { MAX_RESUMES, STORE, type ResumeMeta } from '@/shared/types';

const EMPTY: ResumeMeta[] = [];

export function ResumesTab() {
  const { value: metas, loaded } = useStoredValue(STORE.resumes, loadResumeMetas, EMPTY);
  const isFull = metas.length >= MAX_RESUMES;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-foreground">Resume variants</h3>
          <p className="mt-1 text-sm text-muted-foreground">Keep a tailored resume per role type.</p>
        </div>
        <span className="text-sm text-muted-foreground tabular">
          {metas.length} / {MAX_RESUMES}
        </span>
      </div>

      {loaded && metas.length === 0 ? (
        <EmptyState icon={FileText} title="No resumes yet">
          Add up to {MAX_RESUMES} variants, e.g. “Backend” and “Data”.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          {metas.map((m) => (
            <ResumeRow key={m.id} meta={m} />
          ))}
        </div>
      )}

      {isFull ? (
        <p className="rounded-lg bg-surface p-4 text-sm text-muted-foreground">
          You have {MAX_RESUMES} variants — delete one to add another.
        </p>
      ) : (
        <AddResumeForm isFull={isFull} />
      )}

      <div className="flex gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          Files stay on this computer (IndexedDB). The extension never puts a file into a website's upload box — you pick it yourself; the review
          panel reminds you which variant you used on each site.
        </p>
      </div>
    </div>
  );
}
