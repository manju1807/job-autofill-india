import type { ReactNode } from 'react';
import { FileText, ListChecks, MessageSquareText, UserRound, type LucideIcon } from 'lucide-react';
import { AppHeader } from '@/app/AppHeader';
import { useStoredValue } from '@/app/hooks/useStoredValue';
import { SurfaceProvider, type Surface } from '@/app/surface';
import { ApplicationsTab } from '@/app/tabs/ApplicationsTab';
import { ProfileTab } from '@/app/tabs/ProfileTab';
import { QaBankTab } from '@/app/tabs/QaBankTab';
import { ResumesTab } from '@/app/tabs/ResumesTab';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { countToday, loadLog } from '@/shared/storage';
import { STORE, type LogEntry } from '@/shared/types';

const EMPTY_LOG: LogEntry[] = [];

const TABS: readonly { value: string; label: string; icon: LucideIcon }[] = [
  { value: 'profile', label: 'Profile', icon: UserRound },
  { value: 'qa', label: 'Q&A Bank', icon: MessageSquareText },
  { value: 'resumes', label: 'Resumes', icon: FileText },
  { value: 'applications', label: 'Applications', icon: ListChecks },
];

type Props = { surface: Surface };

/** Initial tab from the URL hash (e.g. options page opened at #resumes from the in-page panel). */
function initialTab(): string {
  const h = typeof location !== 'undefined' ? location.hash.slice(1) : '';
  return TABS.some((t) => t.value === h) ? h : 'profile';
}

function TabStrip({ isPopup }: { isPopup: boolean }) {
  return (
    <TabsList className="grid h-auto w-full grid-cols-4 gap-1 rounded-lg bg-surface p-1">
      {TABS.map(({ value, label, icon: Icon }) => (
        <TabsTrigger
          key={value}
          value={value}
          className={cn(
            'gap-1.5 rounded-md py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            'data-[state=active]:bg-brand-soft data-[state=active]:text-primary data-[state=active]:shadow-none',
            isPopup ? 'px-1' : 'px-3',
          )}
        >
          {!isPopup && <Icon className="size-4" aria-hidden />}
          {label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

/** Shared popup / options UI: header, tab strip and the four tabs. */
export function App({ surface }: Props) {
  const isPopup = surface === 'popup';
  const { value: log, loaded } = useStoredValue(STORE.log, loadLog, EMPTY_LOG);
  const todayCount = countToday(log);

  const panels: ReactNode = (
    <>
      <TabsContent value="profile" className="mt-0">
        <ProfileTab />
      </TabsContent>
      <TabsContent value="qa" className="mt-0">
        <QaBankTab />
      </TabsContent>
      <TabsContent value="resumes" className="mt-0">
        <ResumesTab />
      </TabsContent>
      <TabsContent value="applications" className="mt-0">
        <ApplicationsTab log={log} isLoaded={loaded} />
      </TabsContent>
    </>
  );

  return (
    <SurfaceProvider surface={surface}>
      <TooltipProvider delayDuration={300}>
        {isPopup ? (
          <div className="flex h-[600px] w-[420px] flex-col bg-background">
            <div className="flex flex-col gap-2 px-4 pb-2 pt-4">
              <AppHeader todayCount={todayCount} />
            </div>
            <Tabs defaultValue="profile" className="flex min-h-0 flex-1 flex-col">
              <div className="px-4 pb-2">
                <TabStrip isPopup />
              </div>
              {/* Radix wraps content in display:table, which defeats truncate / table-fixed; force block. */}
              <ScrollArea className="min-h-0 flex-1 [&_[data-radix-scroll-area-viewport]>div]:!block">
                <div className="px-4 pb-4 pt-2">{panels}</div>
              </ScrollArea>
            </Tabs>
          </div>
        ) : (
          <div className="min-h-screen bg-background">
            <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-8">
              <AppHeader todayCount={todayCount} />
              <Tabs defaultValue={initialTab()} className="flex flex-col gap-6">
                <TabStrip isPopup={false} />
                {panels}
              </Tabs>
            </main>
          </div>
        )}
      </TooltipProvider>
    </SurfaceProvider>
  );
}
