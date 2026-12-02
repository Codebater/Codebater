// Builds the keycap buttons (docs/keys/*.svg): five moves for the game page, the wide
// PLAY key that links to it, and the three passage keys of the README descent.
// They never change, so this runs by hand: `node docs/build-keys.mjs`.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { textPath, textWidth } from './font.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'keys');

const ARROW = ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..'];
const ROT = { up: 0, right: 90, down: 180, left: 270 };

function arrowPath(ox, oy, s) {
  let d = '';
  ARROW.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (row[x] !== '#') {
        x++;
        continue;
      }
      let end = x;
      while (end < row.length && row[end] === '#') end++;
      d += `M${ox + x * s} ${oy + y * s}h${(end - x) * s}v${s}h${-(end - x) * s}z`;
      x = end;
    }
  });
  return d;
}

function keycap(glyph, delay) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" width="72" height="72" shape-rendering="crispEdges">
<defs>
<linearGradient id="cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f2640"/><stop offset="1" stop-color="#1a1524"/></linearGradient>
<linearGradient id="side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2f4f"/><stop offset="1" stop-color="#140f1b"/></linearGradient>
<filter id="g" x="-.5" y="-.5" width="2" height="2"><feGaussianBlur stdDeviation="2.6"/></filter>
</defs>
<rect x="3" y="7" width="66" height="62" rx="13" fill="#07060a"/>
<rect x="4" y="4" width="64" height="61" rx="12" fill="url(#side)"/>
<rect x="8" y="6" width="56" height="50" rx="9" fill="url(#cap)"/>
<rect x="14" y="7" width="44" height="1.5" rx=".75" fill="#ffffff" opacity=".12"/>
<g filter="url(#g)" opacity=".5"><animate attributeName="opacity" values=".3;.85;.3" dur="2.4s" begin="${delay}s" repeatCount="indefinite"/>${glyph('#ffb43d')}</g>
${glyph('#ffd27a')}
</svg>
`;
}

fs.mkdirSync(OUT, { recursive: true });
const order = ['up', 'left', 'wait', 'right', 'down'];
for (const [i, name] of order.entries()) {
  const delay = (i * 0.25).toFixed(2);
  const glyph =
    name === 'wait'
      ? (fill) => `<path fill="${fill}" d="${textPath('WAIT', 36 - textWidth('WAIT', 2) / 2, 24, 2)}"/>`
      : (fill) => `<path fill="${fill}" transform="rotate(${ROT[name]} 36 31)" d="${arrowPath(36 - 14, 31 - 14, 4)}"/>`;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), keycap(glyph, delay));
}

// A wide key: the same cap, stretched to fit a glyph and a label.
function wideKey(label, glyph) {
  const s = 2;
  const w = 66 + textWidth(label, s) + 30;
  const text = (fill) => `<path fill="${fill}" d="${textPath(label, 66, 24, s)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 72" width="${w}" height="72" shape-rendering="crispEdges">
<defs>
<linearGradient id="cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f2640"/><stop offset="1" stop-color="#1a1524"/></linearGradient>
<linearGradient id="side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2f4f"/><stop offset="1" stop-color="#140f1b"/></linearGradient>
<filter id="g" x="-.2" y="-.5" width="1.4" height="2"><feGaussianBlur stdDeviation="2.6"/></filter>
</defs>
<rect x="3" y="7" width="${w - 6}" height="62" rx="13" fill="#07060a"/>
<rect x="4" y="4" width="${w - 8}" height="61" rx="12" fill="url(#side)"/>
<rect x="8" y="6" width="${w - 16}" height="50" rx="9" fill="url(#cap)"/>
<rect x="14" y="7" width="${w - 28}" height="1.5" rx=".75" fill="#ffffff" opacity=".12"/>
<g filter="url(#g)" opacity=".5"><animate attributeName="opacity" values=".3;.85;.3" dur="2.4s" repeatCount="indefinite"/>${glyph('#ffb43d')}${text('#ffb43d')}</g>
${glyph('#ffd27a')}${text('#ffd27a')}
</svg>
`;
}

const triangle = (fill) => `<path fill="${fill}" d="M30 22l14 9l-14 9z" shape-rendering="geometricPrecision"/>`;
const arrow = (dir) => (fill) =>
  `<path fill="${fill}" transform="rotate(${ROT[dir]} 37 31)" d="${arrowPath(37 - 14, 31 - 14, 4)}"/>`;

// PLAY opens the full game page; the passage keys are the README game's choices.
fs.writeFileSync(path.join(OUT, 'play.svg'), wideKey('PLAY IN YOUR BROWSER', triangle));
const passages = { left: 'LEFT', ahead: 'AHEAD', right: 'RIGHT' };
const arrows = { left: 'left', ahead: 'up', right: 'right' };
for (const [name, label] of Object.entries(passages))
  fs.writeFileSync(path.join(OUT, `take-${name}.svg`), wideKey(label, arrow(arrows[name])));
console.log(`wrote ${order.length + 4} keys to ${OUT}`);
