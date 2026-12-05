import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/app/components/ConfirmDialog';
import { dateStamp, downloadBlob } from '@/app/lib/download';
import { errorMessage } from '@/app/lib/format';
import { Button } from '@/components/ui/button';
import { buildBackup, MAX_IMPORT_BYTES, parseBackup } from '@/shared/profile';
import { loadQa, saveProfile, saveQa } from '@/shared/storage';
import type { Profile, QaEntry } from '@/shared/types';

type PendingImport = { profile: Profile; qa: QaEntry[] };

type Props = {
  profile: Profile;
  onImported: (profile: Profile) => void;
};

/** Export / import of profile + Q&A bank as a JSON backup (resume files excluded). */
export function BackupControls({ profile, onImported }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);

  const handleExport = async () => {
    try {
      const backup = buildBackup(profile, await loadQa());
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `job-autofill-profile-${dateStamp()}.json`);
      toast.success('Profile exported');
    } catch (err) {
      toast.error(`Export failed: ${errorMessage(err)}`);
    }
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      toast.error('That file is too large to be a backup (max 1 MB).');
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      toast.error('That file is not valid JSON.');
      return;
    }
    const result = parseBackup(data);
    if (!result.ok) {
      toast.error(`Can't import: ${result.error}`);
      return;
    }
    setPending({ profile: result.profile, qa: result.qa });
  };

  const handleConfirm = async () => {
    if (!pending) return;
    try {
      await saveProfile(pending.profile);
      await saveQa(pending.qa);
      onImported(pending.profile);
      toast.success(`Imported — ${pending.qa.length} Q&A answers`);
    } catch (err) {
      toast.error(`Import failed: ${errorMessage(err)}`);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={handleFile} tabIndex={-1} aria-hidden />
      <Button variant="secondary" size="sm" onClick={() => fileInput.current?.click()}>
        <Upload /> Import
      </Button>
      <Button variant="outline" size="sm" onClick={handleExport}>
        <Download /> Export
      </Button>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Replace your profile and Q&A bank?"
        description={`Your current profile and Q&A answers will be overwritten with the backup (${pending?.qa.length ?? 0} Q&A answers). Resume files are not affected.`}
        confirmLabel="Replace"
        onConfirm={handleConfirm}
      />
    </div>
  );
}
