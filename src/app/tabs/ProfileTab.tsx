import { AlertCircle, Check, Loader2 } from 'lucide-react';
import { BackupControls } from '@/app/BackupControls';
import { TextAreaField } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import { useProfile, type SaveStatus } from '@/app/hooks/useProfile';
import { CompensationSection, NoticeSection } from '@/app/profile/CompensationSection';
import { ContactSection } from '@/app/profile/ContactSection';
import { EducationSection } from '@/app/profile/EducationSection';
import { ExperienceSection } from '@/app/profile/ExperienceSection';
import { ExtraFieldsSection } from '@/app/profile/ExtraFieldsSection';
import { PersonalSection } from '@/app/profile/PersonalSection';
import { PreferencesSection, ScreeningSection } from '@/app/profile/PreferencesSection';
import { cn } from '@/lib/utils';

function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === 'idle') return <span className="text-sm text-muted-foreground">Changes save automatically</span>;
  const map = {
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: 'Saving…', tone: 'text-muted-foreground' },
    saved: { icon: <Check className="size-3.5" />, text: 'Saved', tone: 'text-muted-foreground' },
    error: { icon: <AlertCircle className="size-3.5" />, text: 'Not saved', tone: 'text-destructive' },
  } as const;
  const { icon, text, tone } = map[status];
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm', tone)} role="status" aria-live="polite">
      {icon}
      {text}
    </span>
  );
}

export function ProfileTab() {
  const { profile, status, updateSection, replace } = useProfile();

  if (!profile) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Loading profile…</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <SaveIndicator status={status} />
        <BackupControls profile={profile} onImported={replace} />
      </div>
      <PersonalSection value={profile.personal} onChange={(u) => updateSection('personal', u)} />
      <ContactSection value={profile.contact} onChange={(u) => updateSection('contact', u)} />
      <ExperienceSection value={profile.experience} onChange={(u) => updateSection('experience', u)} />
      <EducationSection value={profile.education} onChange={(u) => updateSection('education', u)} />
      <CompensationSection value={profile.compensation} onChange={(u) => updateSection('compensation', u)} />
      <NoticeSection value={profile.notice} onChange={(u) => updateSection('notice', u)} />
      <PreferencesSection value={profile.preferences} onChange={(u) => updateSection('preferences', u)} />
      <ScreeningSection value={profile.screening} onChange={(u) => updateSection('screening', u)} />
      <Section title="Default cover letter" description="Used for cover-letter boxes; always highlighted for review before you submit." grid={false}>
        <TextAreaField
          id="cover-letter"
          label="Cover letter"
          rows={10}
          className="min-h-[240px]"
          value={profile.default_cover_letter}
          onChange={(v) => updateSection('default_cover_letter', () => v)}
        />
      </Section>
      <ExtraFieldsSection value={profile.extra} onChange={(u) => updateSection('extra', u)} />
    </div>
  );
}
