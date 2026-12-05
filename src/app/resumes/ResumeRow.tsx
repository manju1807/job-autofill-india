import { useState, type FormEvent } from 'react';
import { Download, FileText, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/app/components/ConfirmDialog';
import { downloadBlob } from '@/app/lib/download';
import { errorMessage, formatBytes, formatDate } from '@/app/lib/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { deleteResume, getResumeBlob, renameResume } from '@/shared/resumes';
import type { ResumeMeta } from '@/shared/types';

type Props = { meta: ResumeMeta };

/** One stored resume variant: name, file details, rename / download / delete. */
export function ResumeRow({ meta }: Props) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(meta.name);

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await renameResume(meta.id, draftName);
      setIsRenaming(false);
    } catch (err) {
      toast.error(`Rename failed: ${errorMessage(err)}`);
    }
  };

  const handleDownload = async () => {
    try {
      const blob = await getResumeBlob(meta.id);
      if (!blob) {
        toast.error('That file is missing from this computer’s storage.');
        return;
      }
      downloadBlob(blob, meta.fileName);
    } catch (err) {
      toast.error(`Download failed: ${errorMessage(err)}`);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteResume(meta.id);
      toast.success(`Deleted “${meta.name}”`);
    } catch (err) {
      toast.error(`Delete failed: ${errorMessage(err)}`);
    }
  };

  const startRename = () => {
    setDraftName(meta.name);
    setIsRenaming(true);
  };

  return (
    <Card className="flex items-center gap-4 rounded-lg p-4 shadow-sm">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-soft text-primary">
        <FileText className="size-4" aria-hidden />
      </span>
      {isRenaming ? (
        <form onSubmit={handleRename} className="flex min-w-0 flex-1 items-center gap-2">
          <Input value={draftName} onChange={(e) => setDraftName(e.target.value)} maxLength={60} aria-label="Variant name" autoFocus className="h-8" />
          <Button type="button" variant="ghost" size="sm" onClick={() => setIsRenaming(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="outline" size="sm">
            Save
          </Button>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-medium text-foreground">{meta.name}</p>
            <p className="truncate text-sm text-muted-foreground tabular">
              {meta.fileName} · {formatBytes(meta.size)} · added {formatDate(meta.addedAt)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={handleDownload} aria-label={`Download ${meta.fileName}`}>
                  <Download />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Download</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={startRename} aria-label={`Rename ${meta.name}`}>
                  <Pencil />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Rename</TooltipContent>
            </Tooltip>
            <ConfirmDialog
              title="Delete this resume?"
              description={`“${meta.name}” (${meta.fileName}) will be removed from this computer. This cannot be undone.`}
              confirmLabel="Delete"
              onConfirm={handleDelete}
              trigger={
                <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Delete ${meta.name}`}>
                  <Trash2 />
                </Button>
              }
            />
          </div>
        </>
      )}
    </Card>
  );
}
