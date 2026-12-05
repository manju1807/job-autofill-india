import { useState } from 'react';
import { SelectField, TextField, YesNoField, type Option } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import { parseList } from '@/app/lib/format';
import type { Preferences, Screening } from '@/shared/types';
import { makeSetter, type SectionProps } from './sectionProps';

const WORK_MODES: readonly Option<string>[] = ['Onsite', 'Hybrid', 'Remote', 'Any'].map((v) => ({ value: v, label: v }));

type LocationsProps = { value: string[]; onChange: (next: string[]) => void };

/**
 * Comma-separated input stored as string[]. Keeps the raw text locally so a
 * trailing ", " survives while typing; resyncs when the stored list changes elsewhere.
 */
function LocationsField({ value, onChange }: LocationsProps) {
  const joined = value.join(', ');
  const [text, setText] = useState(joined);
  const [lastJoined, setLastJoined] = useState(joined);
  if (joined !== lastJoined) {
    setLastJoined(joined);
    if (parseList(text).join(', ') !== joined) setText(joined);
  }
  return (
    <TextField
      id="r-locs"
      label="Preferred locations"
      value={text}
      onChange={(t) => {
        setText(t);
        onChange(parseList(t));
      }}
      hint="Comma-separated, e.g. Bengaluru, Pune, Remote"
      wide
    />
  );
}

export function PreferencesSection({ value, onChange }: SectionProps<Preferences>) {
  const set = makeSetter(onChange);
  return (
    <Section title="Preferences" description="Location, work mode and flexibility.">
      <LocationsField value={value.preferred_locations} onChange={set('preferred_locations')} />
      <SelectField id="r-mode" label="Work mode" value={value.work_mode} options={WORK_MODES} onChange={set('work_mode')} />
      <YesNoField id="r-reloc" label="Willing to relocate" value={value.willing_to_relocate} onChange={set('willing_to_relocate')} />
      <YesNoField id="r-office" label="OK working from office" value={value.office_ok} onChange={set('office_ok')} />
      <YesNoField id="r-shift" label="OK with rotational shifts" value={value.shift_ok} onChange={set('shift_ok')} />
      <YesNoField id="r-night" label="OK with night shifts" value={value.night_shift_ok} onChange={set('night_shift_ok')} />
      <YesNoField id="r-travel" label="OK to travel" value={value.travel_ok} onChange={set('travel_ok')} />
      <YesNoField id="r-contract" label="Open to contract roles" value={value.contract_ok} onChange={set('contract_ok')} />
    </Section>
  );
}

export function ScreeningSection({ value, onChange }: SectionProps<Screening>) {
  const set = makeSetter(onChange);
  return (
    <Section title="Screening questions" description="Standard eligibility answers. Leave “—” to answer per form.">
      <YesNoField id="s-auth" label="Authorised to work in India" value={value.work_authorized_india} onChange={set('work_authorized_india')} />
      <YesNoField id="s-spons" label="Needs visa sponsorship" value={value.requires_sponsorship} onChange={set('requires_sponsorship')} />
      <YesNoField id="s-18" label="Over 18" value={value.over_18} onChange={set('over_18')} />
      <YesNoField id="s-bgv" label="OK with background check" value={value.background_check_ok} onChange={set('background_check_ok')} />
      <YesNoField id="s-prev" label="Previously employed here" value={value.previously_employed_here} onChange={set('previously_employed_here')} />
      <YesNoField id="s-rel" label="Relatives at the company" value={value.relatives_at_company} onChange={set('relatives_at_company')} />
      <TextField id="s-heard" label="How did you hear about us" value={value.how_heard} onChange={set('how_heard')} placeholder="e.g. LinkedIn" />
      <TextField id="s-dis" label="Disability" value={value.disability} onChange={set('disability')} placeholder="e.g. No" />
    </Section>
  );
}
