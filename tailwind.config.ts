import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const channel = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{ts,tsx,html}', './*.html'],
  theme: {
    extend: {
      colors: {
        border: channel('border'),
        input: channel('input'),
        ring: channel('ring'),
        background: channel('background'),
        foreground: channel('foreground'),
        surface: channel('surface'),
        disabled: channel('disabled'),
        primary: { DEFAULT: channel('primary'), hover: channel('primary-hover'), foreground: channel('primary-foreground') },
        'brand-soft': channel('brand-soft'),
        secondary: { DEFAULT: channel('secondary'), foreground: channel('secondary-foreground') },
        destructive: { DEFAULT: channel('destructive'), foreground: channel('destructive-foreground') },
        muted: { DEFAULT: channel('muted'), foreground: channel('muted-foreground') },
        accent: { DEFAULT: channel('accent'), foreground: channel('accent-foreground') },
        popover: { DEFAULT: channel('popover'), foreground: channel('popover-foreground') },
        card: { DEFAULT: channel('card'), foreground: channel('card-foreground') },
        success: { DEFAULT: channel('success'), soft: channel('success-soft') },
        warning: { DEFAULT: channel('warning'), soft: channel('warning-soft') },
        skipped: { DEFAULT: channel('skipped'), soft: channel('skipped-soft') },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(39, 39, 42, 0.05)',
        DEFAULT: '0 1px 3px rgba(39, 39, 42, 0.08), 0 1px 2px rgba(39, 39, 42, 0.04)',
        lg: '0 12px 32px -8px rgba(39, 39, 42, 0.18), 0 2px 6px rgba(39, 39, 42, 0.06)',
      },
      fontSize: {
        xs: ['12px', '16px'],
        sm: ['13px', '18px'],
        base: ['14px', '20px'],
      },
      keyframes: {
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
      },
    },
  },
  plugins: [animate],
} satisfies Config;
