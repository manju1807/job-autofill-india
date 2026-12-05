import { Settings } from 'lucide-react';
import { toast } from 'sonner';
import { useSurface } from '@/app/surface';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { DAILY_PACE_LIMIT } from '@/shared/types';

type Props = { todayCount: number };

function TodayBadge({ todayCount }: Props) {
  const isOverPace = todayCount > DAILY_PACE_LIMIT;
  const tip = isOverPace
    ? `More than ${DAILY_PACE_LIMIT} today — consider slowing down; quality beats volume.`
    : `Forms filled today. A healthy pace is up to ${DAILY_PACE_LIMIT} a day.`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="secondary"
          tabIndex={0}
          className={cn(
            'gap-1.5 whitespace-nowrap px-2 py-1 font-medium tabular shadow-none',
            isOverPace ? 'border-warning/40 bg-warning-soft text-foreground hover:bg-warning-soft' : 'border-transparent bg-secondary text-foreground hover:bg-secondary',
          )}
        >
          <span className={cn('size-1.5 rounded-full', isOverPace ? 'bg-warning' : 'bg-success')} aria-hidden />
          Today: {todayCount} application{todayCount === 1 ? '' : 's'}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-[240px]">{tip}</TooltipContent>
    </Tooltip>
  );
}

function openOptions() {
  chrome.runtime.openOptionsPage().catch(() => toast.error('Could not open the settings page.'));
}

/** App name + icon, today's application count, and (popup only) a settings shortcut. */
export function AppHeader({ todayCount }: Props) {
  const isPopup = useSurface() === 'popup';
  return (
    <header className="flex items-center gap-2">
      <img src="/icons/icon-32.png" alt="" width={isPopup ? 20 : 28} height={isPopup ? 20 : 28} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <h1 className={cn('truncate font-semibold text-foreground', isPopup ? 'text-base' : 'text-lg leading-6')}>Job Autofill India</h1>
        {!isPopup && <p className="text-sm text-muted-foreground">Your profile, answers and resumes — stored only on this computer.</p>}
      </div>
      <TodayBadge todayCount={todayCount} />
      {isPopup && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={openOptions} aria-label="Open full settings page">
              <Settings />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open in a full tab</TooltipContent>
        </Tooltip>
      )}
    </header>
  );
}
