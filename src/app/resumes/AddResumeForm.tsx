import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { errorMessage, formatBytes } from '@/app/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { addResume, RESUME_ACCEPT } from '@/shared/resumes';

type Props = { isFull: boolean };

/** Name + file picker for a new resume variant. */
export function AddResumeForm({ isFull }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] ?? null);
    e.target.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error('Choose a resume file first.');
      return;
    }
    setIsSaving(true);
    try {
      const meta = await addResume(name, file);
      toast.success(`Added “${meta.name}”`);
      setName('');
      setFile(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not add that resume.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-lg bg-surface p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="resume-name">Variant name</Label>
        <Input id="resume-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Backend · 2026" maxLength={60} disabled={isFull} autoComplete="off" />
      </div>
      <input ref={fileInput} type="file" accept={RESUME_ACCEPT} className="hidden" onChange={handleFile} tabIndex={-1} aria-hidden />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()} disabled={isFull}>
          <FileUp /> Choose file
        </Button>
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {file ? `${file.name} · ${formatBytes(file.size)}` : 'PDF, DOC, DOCX, RTF, ODT or TXT · max 10 MB'}
        </span>
        <Button type="submit" variant="outline" disabled={isFull || !file || isSaving}>
          <Plus /> Add resume
        </Button>
      </div>
    </form>
  );
}
