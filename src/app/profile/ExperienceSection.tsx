import { TextAreaField, TextField } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import type { Experience } from '@/shared/types';
import { makeSetter, type SectionProps } from './sectionProps';

export function ExperienceSection({ value, onChange }: SectionProps<Experience>) {
  const set = makeSetter(onChange);
  return (
    <Section title="Experience" description="Your current role and overall experience.">
      <TextField id="x-company" label="Current company" value={value.current_company} onChange={set('current_company')} />
      <TextField id="x-role" label="Designation" value={value.current_designation} onChange={set('current_designation')} />
      <TextField
        id="x-total"
        label="Total experience (years)"
        inputMode="decimal"
        value={value.total_experience_years}
        onChange={set('total_experience_years')}
        placeholder="e.g. 4.5"
      />
      <TextField
        id="x-relevant"
        label="Relevant experience (years)"
        inputMode="decimal"
        value={value.relevant_experience_years}
        onChange={set('relevant_experience_years')}
        placeholder="e.g. 3"
      />
      <TextField id="x-industry" label="Industry" value={value.current_industry} onChange={set('current_industry')} wide />
      <TextAreaField id="x-skills" label="Skills" rows={3} value={value.skills} onChange={set('skills')} hint="Comma-separated, most relevant first." />
    </Section>
  );
}
