// Builds the extension icons from the shadcn/ui mark (svgl.app/library/shadcn-ui.svg):
// white strokes on a lavender (#7C6CD9) rounded tile. Run: npm run icons
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const src = readFileSync(new URL('../assets/shadcn-ui.svg', import.meta.url), 'utf8');
const paths = src.match(/d="(M208[^"]+)"/)[1];

// Mark scaled to 62% of the tile and centred; thicker stroke so it survives 16px.
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="58" fill="#7C6CD9"/>
  <g transform="translate(48.6 48.6) scale(0.62)">
    <path fill="none" stroke="#FFFFFF" stroke-width="${size <= 16 ? 40 : 30}" stroke-linecap="round" d="${paths}"/>
  </g>
</svg>`;

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/icons/icon.svg', import.meta.url), svg(128));
for (const size of [16, 32, 48, 128]) {
  const png = new Resvg(svg(size), { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(new URL(`../public/icons/icon-${size}.png`, import.meta.url), png);
}
console.log('icons written');
