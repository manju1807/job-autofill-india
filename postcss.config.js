// rem → px: the in-page Sheet lives inside a shadow root on arbitrary sites whose
// <html> font-size may be 10px or 62.5%. Pixel units keep the UI the same size everywhere.
const ROOT_PX = 16;
const remToPx = () => ({
  postcssPlugin: 'rem-to-px',
  Declaration(decl) {
    if (decl.value.includes('rem')) {
      decl.value = decl.value.replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${parseFloat(n) * ROOT_PX}px`);
    }
  },
});
remToPx.postcss = true;

export default { plugins: [(await import('tailwindcss')).default, remToPx(), (await import('autoprefixer')).default] };
