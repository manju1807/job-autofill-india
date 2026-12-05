import { TextAreaField, TextField } from '@/app/components/fields';
import { Section } from '@/app/components/Section';
import type { Contact } from '@/shared/types';
import { makeSetter, type SectionProps } from './sectionProps';

export function ContactSection({ value, onChange }: SectionProps<Contact>) {
  const set = makeSetter(onChange);
  return (
    <>
      <Section title="Contact" description="How recruiters reach you.">
        <TextField id="c-email" label="Email" type="email" inputMode="email" value={value.email} onChange={set('email')} autoComplete="email" wide />
        <TextField id="c-cc" label="Country code" inputMode="tel" value={value.phone_country_code} onChange={set('phone_country_code')} placeholder="+91" />
        <TextField id="c-phone" label="Phone" type="tel" inputMode="tel" value={value.phone} onChange={set('phone')} hint="10-digit mobile number" />
        <TextField id="c-alt" label="Alternate phone" type="tel" inputMode="tel" value={value.alternate_phone} onChange={set('alternate_phone')} wide />
      </Section>

      <Section title="Address" description="Current location and permanent address.">
        <TextField id="c-city" label="Current city" value={value.current_city} onChange={set('current_city')} />
        <TextField id="c-state" label="State" value={value.current_state} onChange={set('current_state')} />
        <TextField id="c-country" label="Country" value={value.country} onChange={set('country')} />
        <TextField id="c-pin" label="Pincode" inputMode="numeric" value={value.pincode} onChange={set('pincode')} />
        <TextField id="c-addr1" label="Address line 1" value={value.address_line1} onChange={set('address_line1')} wide />
        <TextField id="c-addr2" label="Address line 2" value={value.address_line2} onChange={set('address_line2')} wide />
        <TextField id="c-home" label="Hometown" value={value.hometown} onChange={set('hometown')} wide />
        <TextAreaField id="c-perm" label="Permanent address" rows={2} value={value.permanent_address} onChange={set('permanent_address')} />
      </Section>

      <Section title="Links" description="Public profiles you are happy to share.">
        <TextField id="c-li" label="LinkedIn URL" type="url" inputMode="url" value={value.linkedin_url} onChange={set('linkedin_url')} placeholder="https://linkedin.com/in/…" wide />
        <TextField id="c-gh" label="GitHub URL" type="url" inputMode="url" value={value.github_url} onChange={set('github_url')} placeholder="https://github.com/…" wide />
        <TextField id="c-pf" label="Portfolio URL" type="url" inputMode="url" value={value.portfolio_url} onChange={set('portfolio_url')} wide />
      </Section>
    </>
  );
}
