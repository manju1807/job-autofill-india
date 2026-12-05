import type { HTMLInputTypeAttribute, ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { YesNo } from '@/shared/types';

/** Radix Select forbids empty-string item values, so "unset" maps to this. */
const UNSET = '__unset';

export type Option<V extends string> = { value: V; label: string };

export const YES_NO_OPTIONS: readonly Option<Exclude<YesNo, ''>>[] = [
  { value: 'Yes', label: 'Yes' },
  { value: 'No', label: 'No' },
];

type FieldShellProps = {
  id: string;
  label: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
};

/** Label + control + optional hint, laid out for the 2-column section grid. */
export function FieldShell({ id, label, hint, wide, children }: FieldShellProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', wide && 'col-span-2')}>
      <Label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  wide?: boolean;
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'tel' | 'email' | 'url';
  autoComplete?: string;
};

export function TextField({ id, label, value, onChange, hint, wide, type = 'text', placeholder, inputMode, autoComplete = 'off' }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} wide={wide}>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(type === 'date' && 'tabular')}
      />
    </FieldShell>
  );
}

type TextAreaFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  rows?: number;
  placeholder?: string;
  className?: string;
};

export function TextAreaField({ id, label, value, onChange, hint, rows = 3, placeholder, className }: TextAreaFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} wide>
      <Textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      />
    </FieldShell>
  );
}

type SelectFieldProps<V extends string> = {
  id: string;
  label: string;
  value: string;
  options: readonly Option<V>[];
  onChange: (value: V | '') => void;
  hint?: string;
  wide?: boolean;
  /** Text of the "not set" entry; pass null to disallow clearing. */
  unsetLabel?: string | null;
};

/**
 * shadcn Select with an optional "—" (unset) entry. A stored value that is not
 * among `options` (e.g. from an older backup) is still shown and kept.
 */
export function SelectField<V extends string>({ id, label, value, options, onChange, hint, wide, unsetLabel = '—' }: SelectFieldProps<V>) {
  const known = options.some((o) => o.value === value);
  const all: readonly Option<string>[] = value && !known ? [...options, { value, label: value }] : options;
  return (
    <FieldShell id={id} label={label} hint={hint} wide={wide}>
      <Select value={value || UNSET} onValueChange={(v) => onChange(v === UNSET ? '' : (v as V))}>
        <SelectTrigger id={id} aria-describedby={hint ? `${id}-hint` : undefined}>
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {unsetLabel !== null && (
            <SelectItem value={UNSET} className="text-muted-foreground">
              {unsetLabel}
            </SelectItem>
          )}
          {all.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

type YesNoFieldProps = {
  id: string;
  label: string;
  value: YesNo;
  onChange: (value: YesNo) => void;
  hint?: string;
  wide?: boolean;
};

/** Yes / No / "—" (unset) select. */
export function YesNoField({ id, label, value, onChange, hint, wide }: YesNoFieldProps) {
  return <SelectField id={id} label={label} value={value} options={YES_NO_OPTIONS} onChange={onChange} hint={hint} wide={wide} />;
}
