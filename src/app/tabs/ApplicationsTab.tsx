import { useState } from 'react';
import { Download, Inbox, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/app/components/ConfirmDialog';
import { EmptyState } from '@/app/components/EmptyState';
import { logToCsv } from '@/app/lib/csv';
import { dateStamp, downloadBlob } from '@/app/lib/download';
import { sortAndFilterLog } from '@/app/lib/filters';
import { displayDomain, errorMessage, formatDateTime, safeHttpUrl } from '@/app/lib/format';
import { useSurface } from '@/app/surface';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { clearLog } from '@/shared/storage';
import type { LogEntry } from '@/shared/types';

/** Rows rendered at once; the CSV export always contains everything. */
const MAX_ROWS = 500;
/** UTF-8 BOM so Excel opens non-ASCII job titles correctly. */
const BOM = '﻿';

type Props = {
  log: LogEntry[];
  isLoaded: boolean;
};

export function ApplicationsTab({ log, isLoaded }: Props) {
  const isPopup = useSurface() === 'popup';
  const [query, setQuery] = useState('');
  const rows = sortAndFilterLog(log, query);
  const shown = rows.slice(0, MAX_ROWS);

  const handleExport = () => {
    try {
      const blob = new Blob([BOM + logToCsv(sortAndFilterLog(log, ''))], { type: 'text/csv;charset=utf-8' });
      downloadBlob(blob, `applications-${dateStamp()}.csv`);
      toast.success(`Exported ${log.length} application${log.length === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error(`Export failed: ${errorMessage(err)}`);
    }
  };

  const handleClear = async () => {
    try {
      await clearLog();
      toast.success('Application log cleared');
    } catch (err) {
      toast.error(`Could not clear the log: ${errorMessage(err)}`);
    }
  };

  if (isLoaded && log.length === 0) {
    return (
      <EmptyState icon={Inbox} title="No applications logged yet">
        Each time you fill a form, the page is logged here so you can spot repeat applications and keep a steady daily pace.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by company or title" className="pl-8" aria-label="Filter applications" />
        </div>
        <Button variant="outline" onClick={handleExport} disabled={log.length === 0}>
          <Download /> {isPopup ? 'CSV' : 'Export CSV'}
        </Button>
        <ConfirmDialog
          title="Clear the application log?"
          description={`All ${log.length} logged applications will be deleted. Export a CSV first if you want to keep them. This cannot be undone.`}
          confirmLabel="Clear log"
          onConfirm={handleClear}
          trigger={
            <Button variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive" aria-label="Clear log">
              <Trash2 /> {!isPopup && 'Clear log'}
            </Button>
          }
        />
      </div>

      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <Table className="table-fixed tabular">
          <TableHeader className="bg-surface">
            <TableRow className="hover:bg-surface">
              <TableHead className={isPopup ? 'w-[108px]' : 'w-[150px]'}>Date</TableHead>
              <TableHead className={isPopup ? 'w-[120px]' : 'w-[200px]'}>Company</TableHead>
              <TableHead>Title</TableHead>
              <TableHead className="w-14 text-right">Filled</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((e) => (
              <TableRow key={e.id} className="even:bg-muted/40 hover:bg-accent">
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(e.date)}</TableCell>
                <TableCell className="truncate font-medium text-foreground" title={e.domain}>
                  {displayDomain(e.domain) || '—'}
                </TableCell>
                <TableCell className="truncate" title={e.title}>
                  {safeHttpUrl(e.url) ? (
                    <a href={safeHttpUrl(e.url)} target="_blank" rel="noopener noreferrer" className="text-foreground hover:text-primary hover:underline">
                      {e.title || e.url}
                    </a>
                  ) : (
                    e.title || e.url
                  )}
                </TableCell>
                <TableCell className="text-right">{e.filled}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  Nothing matches “{query}”.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {rows.length > MAX_ROWS && (
        <p className="text-sm text-muted-foreground tabular">
          Showing the latest {MAX_ROWS} of {rows.length}. Use the filter, or export the CSV for everything.
        </p>
      )}
    </div>
  );
}
