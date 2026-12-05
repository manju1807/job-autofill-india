import { SelectField, TextField, YesNoField, type Option } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import type { Compensation, Notice, NoticePeriod } from '@/shared/types';
import { makeSetter, type SectionProps } from './sectionProps';

const LPA_HINT = 'In lakhs per annum, e.g. 12.5';

const NOTICE_OPTIONS: readonly Option<Exclude<NoticePeriod, ''>>[] = [
  { value: 'immediate', label: 'Immediate' },
  { value: '15', label: '15 days' },
  { value: '30', label: '30 days' },
  { value: '60', label: '60 days' },
  { value: '90', label: '90 days' },
  { value: 'serving', label: 'Serving notice' },
];

export function CompensationSection({ value, onChange }: SectionProps<Compensation>) {
  const set = makeSetter(onChange);
  const lpa = { inputMode: 'decimal' as const, hint: LPA_HINT };
  return (
    <Section title="Compensation" description="Amounts in LPA; the extension converts per field when a form wants rupees.">
      <TextField id="m-ctc" label="Current CTC (LPA)" value={value.current_ctc_lpa} onChange={set('current_ctc_lpa')} {...lpa} />
      <TextField id="m-exp" label="Expected CTC (LPA)" value={value.expected_ctc_lpa} onChange={set('expected_ctc_lpa')} {...lpa} />
      <TextField id="m-fixed" label="Current fixed (LPA)" value={value.current_fixed_lpa} onChange={set('current_fixed_lpa')} inputMode="decimal" />
      <TextField id="m-var" label="Current variable (LPA)" value={value.current_variable_lpa} onChange={set('current_variable_lpa')} inputMode="decimal" />
      <YesNoField id="m-neg" label="Expected CTC negotiable" value={value.expected_ctc_negotiable} onChange={set('expected_ctc_negotiable')} />
    </Section>
  );
}

export function NoticeSection({ value, onChange }: SectionProps<Notice>) {
  const set = makeSetter(onChange);
  return (
    <Section title="Notice period" description="When you can join.">
      <SelectField
        id="n-period"
        label="Notice period"
        value={value.notice_period}
        options={NOTICE_OPTIONS}
        onChange={set('notice_period')}
      />
      <TextField id="n-lwd" label="Last working day" type="date" value={value.last_working_day} onChange={set('last_working_day')} />
      <YesNoField id="n-neg" label="Notice negotiable" value={value.notice_negotiable} onChange={set('notice_negotiable')} />
      <YesNoField id="n-offer" label="Offer in hand" value={value.offer_in_hand} onChange={set('offer_in_hand')} />
    </Section>
  );
}
