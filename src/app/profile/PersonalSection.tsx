import { SelectField, TextField, type Option } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import type { Personal } from '@/shared/types';
import { makeSetter, type SectionProps } from './sectionProps';

const GENDERS: readonly Option<string>[] = ['Male', 'Female', 'Non-binary', 'Prefer not to say'].map((v) => ({ value: v, label: v }));
const MARITAL: readonly Option<string>[] = ['Single', 'Married', 'Divorced', 'Widowed', 'Prefer not to say'].map((v) => ({ value: v, label: v }));

export function PersonalSection({ value, onChange }: SectionProps<Personal>) {
  const set = makeSetter(onChange);
  return (
    <Section title="Personal" description="Your name exactly as it should appear on applications.">
      <TextField id="p-first" label="First name" value={value.first_name} onChange={set('first_name')} autoComplete="given-name" />
      <TextField id="p-middle" label="Middle name" value={value.middle_name} onChange={set('middle_name')} autoComplete="additional-name" />
      <TextField id="p-last" label="Last name" value={value.last_name} onChange={set('last_name')} autoComplete="family-name" />
      <TextField id="p-preferred" label="Preferred name" value={value.preferred_name} onChange={set('preferred_name')} />
      <TextField
        id="p-full"
        label="Full name (override)"
        value={value.full_name}
        onChange={set('full_name')}
        hint="Leave empty to use first + middle + last."
        wide
      />
      <TextField id="p-dob" label="Date of birth" type="date" value={value.date_of_birth} onChange={set('date_of_birth')} />
      <SelectField id="p-gender" label="Gender" value={value.gender} options={GENDERS} onChange={set('gender')} />
      <SelectField id="p-marital" label="Marital status" value={value.marital_status} options={MARITAL} onChange={set('marital_status')} />
      <TextField id="p-nationality" label="Nationality" value={value.nationality} onChange={set('nationality')} />
      <TextField id="p-father" label="Father's name" value={value.fathers_name} onChange={set('fathers_name')} wide />
    </Section>
  );
}
