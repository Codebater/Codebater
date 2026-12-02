// Lantern Deep: draws the current state as one animated SVG.
// The page inlines it after every step, and the README shows a still of it in an <img>,
// so: no scripts, no external fetches, no web fonts, and SMIL-only animation.

import { W, H, MAX_HP, MAX_OIL, MONSTERS, hash, isWall, key, lightRadius, visibleSet } from './engine.mjs';
import { textPath, textWidth, fit } from './font.mjs';

export const T = 40;
export const BW = W * T;
const TOP = 56;
const BH = H * T;
const FOOT = 60;
export const VH = TOP + BH + FOOT;

const rnd = (...p) => hash(...p) / 4294967296;
const r1 = (n) => Math.round(n * 10) / 10;

// Smooth value noise over the tile grid, so shading drifts instead of checkering.
function smooth(seed, x, y, scale = 3) {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const ease = (t) => t * t * (3 - 2 * t);
  const sx = ease(gx - x0);
  const sy = ease(gy - y0);
  const v = (i, j) => rnd(seed, 'lattice', x0 + i, y0 + j);
  const top = v(0, 0) + (v(1, 0) - v(0, 0)) * sx;
  const bot = v(0, 1) + (v(1, 1) - v(0, 1)) * sx;
  return top + (bot - top) * sy;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c) => Math.max(0, Math.min(255, Math.round(c * (1 + f))));
  const [r, g, b] = [ch(n >> 16), ch((n >> 8) & 255), ch(n & 255)];
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

// ---------------------------------------------------------------- biomes

export const BIOMES = [
  {
    name: 'Upper Hollows',
    floor: ['#2b2521', '#2e2824', '#28231f', '#312a26'],
    pebble: '#40372f', crack: '#1a1512', moss: '#3d4b2c',
    roof: '#1c1815', roofDot: '#2a2420', faceTop: '#5c4b3e', faceBot: '#2c241e', lip: '#80695a', strata: '#231c17',
    hues: [0, 1, 2],
  },
  {
    name: 'Slate Galleries',
    floor: ['#1f2430', '#222835', '#1c212c', '#252b38'],
    pebble: '#323a4b', crack: '#12151c', moss: '#2b4440',
    roof: '#141823', roofDot: '#1f2533', faceTop: '#46526c', faceBot: '#222937', lip: '#6878a0', strata: '#1a1f2a',
    hues: [0, 0, 1],
  },
  {
    name: 'Amethyst Vaults',
    floor: ['#271f31', '#2a2236', '#231c2d', '#2e253a'],
    pebble: '#3b3049', crack: '#150f1b', moss: '#3a2f4f',
    roof: '#18121f', roofDot: '#251c30', faceTop: '#56436f', faceBot: '#2a2138', lip: '#8066a8', strata: '#1f182a',
    hues: [1, 1, 2],
  },
  {
    name: 'Drowned Roots',
    floor: ['#1a2826', '#1d2c2a', '#172422', '#203130'],
    pebble: '#2b3e3b', crack: '#0d1615', moss: '#2f5a44',
    roof: '#0f1a19', roofDot: '#182927', faceTop: '#3a625b', faceBot: '#1b2f2c', lip: '#5c938a', strata: '#142422',
    hues: [0, 2, 0],
  },
];
export const biomeFor = (depth) => BIOMES[Math.min(BIOMES.length - 1, Math.floor((depth - 1) / 2))];

const CRYSTAL = [
  { hi: '#c9fbff', lo: '#3fc6e6', glow: '#59e3ff' },
  { hi: '#e6d4ff', lo: '#8a5ce0', glow: '#a77bff' },
  { hi: '#ffd6ee', lo: '#d9539f', glow: '#ff7ac4' },
];

// ---------------------------------------------------------------- pixel sprites

// rows -> { paletteChar: pathData }, one path per colour, horizontal runs merged.
function pix(rows, ox, oy, s) {
  const out = {};
  rows.forEach((row, ry) => {
    for (let cx = 0; cx < row.length; ) {
      const ch = row[cx];
      if (ch === '.') {
        cx++;
        continue;
      }
      let end = cx;
      while (end < row.length && row[end] === ch) end++;
      (out[ch] ||= []).push(`M${ox + cx * s} ${oy + ry * s}h${(end - cx) * s}v${s}h${-(end - cx) * s}z`);
      cx = end;
    }
  });
  return out;
}
const paint = (d, pal, only) =>
  Object.entries(d)
    .filter(([ch]) => pal[ch] && (!only || only.includes(ch)))
    .map(([ch, list]) => `<path fill="${pal[ch]}" d="${list.join('')}"/>`)
    .join('');

const HERO = [
  '..hhhh..',
  '.hHhhhh.',
  '.hhffff.',
  '.hhfefe.',
  '..hffff.',
  '.cccccc.',
  'cCcccccf',
  '.cccccc.',
  '.bb..bb.',
];
const HERO_PAL = { h: '#d4643f', H: '#f08a5d', f: '#f3c9a0', e: '#2a1a22', c: '#9c3d2c', C: '#b9533a', b: '#3b2a2e' };

const SLIME = [
  '..gggg..',
  '.gLGGGg.',
  'gGwkGwkg',
  'gGGGGGGg',
  'gGGGGGGg',
  '.gggggg.',
];
const SLIME_PAL = { g: '#2c9a6e', G: '#5be0a4', L: '#bfffe0', w: '#ecfff6', k: '#0f2a20' };

const BAT_BODY = [
  '....b..b....',
  '....bbbb....',
  '....rbbr....',
  '....bbbb....',
  '.....bb.....',
  '............',
];
const BAT_WING = [
  '............',
  'w..........w',
  'ww........ww',
  'wwwww..wwwww',
  '.www....www.',
  '..w......w..',
];
const BAT_PAL = { b: '#9a74d4', r: '#ff4d6d', w: '#5b3f86' };

const GOLEM = [
  '..SSSS..',
  '.SsSSsS.',
  '.SeSSeS.',
  '.SSSSSS.',
  'SSsSSsSS',
  'SsSSSSsS',
  'SsSSSSsS',
  '.SS..SS.',
  '.ss..ss.',
];
const GOLEM_PAL = { S: '#8f8ba3', s: '#5d5a70', e: '#7ff8ff' };

const HEART = ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
const HEART_PAL = { r: '#ff4d6d', w: '#ffc2cc' };
const HEART_EMPTY = { r: '#3b2632', w: '#3b2632' };

const FLASK = ['..kk..', '..ff..', '.ffff.', 'fyyyyf', 'fyYYyf', 'fyyyyf', 'fyyyyf', '.ffff.'];
const FLASK_PAL = { k: '#7a4a2a', f: '#c48a3a', y: '#ffb43d', Y: '#ffe39a' };

const LANTERN_ICON = ['.kk.', 'k..k', 'kyyk', 'yYYy', 'yYYy', 'kyyk'];
const LANTERN_PAL = { k: '#7a5532', y: '#ffb43d', Y: '#fff0b8' };

// ---------------------------------------------------------------- tiles

function floorTile(b, seed, x, y) {
  const X = x * T;
  const Y = y * T;
  const tone = (smooth(seed, x, y) - 0.5) * 0.24 + (rnd(seed, x, y, 'f') - 0.5) * 0.04;
  let s = `<rect x="${X}" y="${Y}" width="${T}" height="${T}" fill="${shade(b.floor[0], tone)}"/>`;
  const pebbles = 1 + Math.floor(rnd(seed, x, y, 'pn') * 3);
  for (let i = 0; i < pebbles; i++) {
    const px = X + 4 + Math.floor(rnd(seed, x, y, 'px', i) * 30);
    const py = Y + 4 + Math.floor(rnd(seed, x, y, 'py', i) * 30);
    const w = 2 + Math.floor(rnd(seed, x, y, 'pw', i) * 4);
    s += `<rect x="${px}" y="${py}" width="${w}" height="${w > 3 ? 3 : 2}" rx="1" fill="${b.pebble}"/>`;
  }
  if (rnd(seed, x, y, 'moss') < 0.2) {
    for (let i = 0; i < 5; i++) {
      const mx = X + 6 + Math.floor(rnd(seed, x, y, 'mx', i) * 26);
      const my = Y + 6 + Math.floor(rnd(seed, x, y, 'my', i) * 26);
      s += `<rect x="${mx}" y="${my}" width="3" height="3" fill="${b.moss}"/>`;
    }
  }
  if (rnd(seed, x, y, 'crack') < 0.16) {
    const cx = X + 8 + Math.floor(rnd(seed, x, y, 'cx') * 20);
    const cy = Y + 10 + Math.floor(rnd(seed, x, y, 'cy') * 18);
    s += `<path d="M${cx} ${cy}l5 3l3 -2l5 4" fill="none" stroke="${b.crack}" stroke-width="1.5"/>`;
  }
  return s;
}

function wallTile(b, seed, map, x, y) {
  const X = x * T;
  const Y = y * T;
  const faceBelow = !isWall(map, x, y + 1);
  const tone = (smooth(seed, x, y, 2.5) - 0.5) * 0.36;
  let s = `<rect x="${X}" y="${Y}" width="${T}" height="${T}" fill="${shade(b.roof, tone)}"/>`;
  // Lumpy rock: a few rounded stones with a lit top edge and a shadow below.
  const lumps = faceBelow ? 2 : 4;
  for (let i = 0; i < lumps; i++) {
    const w = 7 + Math.floor(rnd(seed, x, y, 'lw', i) * 9);
    const hh = 4 + Math.floor(rnd(seed, x, y, 'lh', i) * 5);
    const dx = Math.floor(rnd(seed, x, y, 'rx', i) * (T - w));
    const dy = Math.floor(rnd(seed, x, y, 'ry', i) * ((faceBelow ? 14 : T) - hh));
    s += `<rect x="${X + dx}" y="${Y + dy + 2}" width="${w}" height="${hh}" rx="3" fill="#000" opacity=".28"/>`;
    s += `<rect x="${X + dx}" y="${Y + dy}" width="${w}" height="${hh}" rx="3" fill="${shade(b.roofDot, tone)}"/>`;
    s += `<rect x="${X + dx + 2}" y="${Y + dy}" width="${w - 4}" height="1" fill="${b.lip}" opacity=".28"/>`;
  }
  const rimH = faceBelow ? 16 : T;
  if (!isWall(map, x - 1, y)) s += `<rect x="${X}" y="${Y}" width="2" height="${rimH}" fill="${b.lip}" opacity=".35"/>`;
  if (!isWall(map, x + 1, y)) s += `<rect x="${X + T - 2}" y="${Y}" width="2" height="${rimH}" fill="${b.lip}" opacity=".35"/>`;
  if (!isWall(map, x, y - 1)) s += `<rect x="${X}" y="${Y}" width="${T}" height="2" fill="${b.lip}" opacity=".35"/>`;
  if (faceBelow) {
    const fy = Y + 16;
    const j = (i) => Math.floor(rnd(seed, x, y, 'st', i) * 3);
    s += `<rect x="${X}" y="${fy}" width="${T}" height="${T - 16}" fill="url(#face)"/>`;
    s += `<path d="M${X} ${fy + 8 + j(0)}h${12}l4 ${j(1) - 1}h${24}M${X} ${fy + 16 + j(2)}h${20}l3 ${j(3) - 1}h${17}" fill="none" stroke="${b.strata}" stroke-width="1.4"/>`;
    s += `<rect x="${X}" y="${fy}" width="${T}" height="2" fill="${b.lip}"/>`;
  }
  return s;
}

function stairsTile(x, y) {
  const X = x * T;
  const Y = y * T;
  const steps = ['#7a6a92', '#5c4f72', '#433a55', '#2c2539'];
  let s = `<rect x="${X + 5}" y="${Y + 5}" width="30" height="30" rx="4" fill="#06050a"/>`;
  steps.forEach((c, i) => {
    s += `<rect x="${X + 8 + i * 2}" y="${Y + 8 + i * 6}" width="${24 - i * 4}" height="4" rx="1" fill="${c}"/>`;
  });
  return s;
}

// ---------------------------------------------------------------- things

function gem(x, y, seed) {
  const cx = x * T + 20;
  const cy = y * T + 20;
  const c = CRYSTAL[Math.floor(rnd(seed, x, y, 'gem') * 3)];
  const dur = r1(2 + rnd(seed, x, y, 'gd') * 1.2);
  return `<g transform="translate(${cx} ${cy})"><g>
<animateTransform attributeName="transform" type="translate" values="0 1;0 -2;0 1" dur="${dur}s" repeatCount="indefinite"/>
<ellipse cx="0" cy="13" rx="7" ry="2" fill="#000" opacity=".35"/>
<polygon points="0,-10 8,-3 0,10 -8,-3" fill="${c.lo}"/>
<polygon points="0,-10 8,-3 0,-3" fill="${c.hi}"/>
<polygon points="-8,-3 0,-3 0,10" fill="${c.glow}" opacity=".75"/>
<path d="M7 -12l1 3l3 1l-3 1l-1 3l-1 -3l-3 -1l3 -1z" fill="#fff" opacity="0">
<animate attributeName="opacity" values="0;0;1;0" keyTimes="0;.6;.8;1" dur="${r1(dur * 1.3)}s" repeatCount="indefinite"/></path>
</g></g>`;
}

function flask(x, y) {
  const X = x * T + 11;
  const Y = y * T + 8;
  return `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="2.4s" repeatCount="indefinite"/>
<ellipse cx="${X + 9}" cy="${Y + 27}" rx="8" ry="2" fill="#000" opacity=".35"/>${paint(pix(FLASK, X, Y, 3), FLASK_PAL)}</g>`;
}

function heart(x, y) {
  const X = x * T + 9;
  const Y = y * T + 10;
  return `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="1.8s" repeatCount="indefinite"/>
<ellipse cx="${X + 11}" cy="${Y + 23}" rx="8" ry="2" fill="#000" opacity=".35"/>${paint(pix(HEART, X, Y, 3), HEART_PAL)}</g>`;
}

function monster(m, turn) {
  const X = m.x * T;
  const Y = m.y * T;
  const def = MONSTERS[m.type];
  let body = '';
  if (m.type === 'slime') {
    const ox = X + 4;
    const oy = Y + 14;
    body = `<g transform="translate(${X + 20} ${Y + 38})"><g>
<animateTransform attributeName="transform" type="scale" values="1 1;1.1 .84;.96 1.08;1 1" dur="1.1s" repeatCount="indefinite"/>
<g transform="translate(${-20 - X} ${-38 - Y})">${paint(pix(SLIME, ox, oy, 4), SLIME_PAL)}</g></g></g>`;
  } else if (m.type === 'bat') {
    const ox = X + 2;
    const oy = Y + 10;
    body = `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur=".9s" repeatCount="indefinite"/>
<g transform="translate(${X + 20} ${oy + 9})"><g>
<animateTransform attributeName="transform" type="scale" values="1 1;1 -.5;1 1" dur=".32s" repeatCount="indefinite"/>
<g transform="translate(${-X - 20} ${-oy - 9})">${paint(pix(BAT_WING, ox, oy, 3), BAT_PAL)}</g></g></g>
${paint(pix(BAT_BODY, ox, oy, 3), BAT_PAL)}</g>`;
  } else {
    const ox = X + 4;
    const oy = Y + 3;
    body = `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 1;0 0" dur="1.6s" repeatCount="indefinite"/>${paint(pix(GOLEM, ox, oy, 4), GOLEM_PAL)}</g>`;
  }
  let pips = '';
  if (m.hp < def.hp) {
    for (let i = 0; i < def.hp; i++)
      pips += `<rect x="${X + 20 - def.hp * 3 + i * 6}" y="${Y + 1}" width="4" height="3" fill="${i < m.hp ? '#ff5a6a' : '#3b2632'}"/>`;
  }
  const shadow = m.type === 'bat' ? '' : `<ellipse cx="${X + 20}" cy="${Y + 38}" rx="14" ry="3" fill="#000" opacity=".4"/>`;
  return shadow + body + pips;
}

// Monster eyes, drawn again above the darkness so they glint at the edge of the light.
function eyes(m) {
  const X = m.x * T;
  const Y = m.y * T;
  const spots = {
    slime: [[X + 10, Y + 24], [X + 26, Y + 24]],
    bat: [[X + 14.5, Y + 17.5], [X + 23.5, Y + 17.5]],
    golem: [[X + 10, Y + 13], [X + 26, Y + 13]],
  }[m.type];
  const color = { slime: '#b6ffd9', bat: '#ff6b85', golem: '#8ffaff' }[m.type];
  return spots
    .map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${color}" opacity=".5" filter="url(#soft)"/>`)
    .join('');
}

function hero(h, wobble) {
  const X = h.x * T;
  const Y = h.y * T;
  const flip = h.facing === 'left' ? ` transform="translate(${2 * X + T} 0) scale(-1 1)"` : '';
  const hx = X + 32;
  const hy = Y + 27;
  return `<ellipse cx="${X + 20}" cy="${Y + 39}" rx="13" ry="3" fill="#000" opacity=".45"/>
<g${flip}><g><animateTransform attributeName="transform" type="translate" values="0 0;0 -1.5;0 0" dur="1.3s" repeatCount="indefinite"/>
${paint(pix(HERO, X + 4, Y + 3, 4), HERO_PAL)}
<g><animateTransform attributeName="transform" type="rotate" values="-8 ${hx} ${hy};8 ${hx} ${hy};-8 ${hx} ${hy}" dur="${wobble}s" repeatCount="indefinite"/>
<rect x="${hx + 1}" y="${hy}" width="1.5" height="4" fill="#6b4a2c"/>
<rect x="${hx - 2}" y="${hy + 4}" width="8" height="2" fill="#6b4a2c"/>
<rect x="${hx - 1.5}" y="${hy + 6}" width="7" height="7" fill="#ffcf5a"/>
<rect x="${hx}" y="${hy + 7.5}" width="4" height="4" fill="#fff6d6"/>
<rect x="${hx - 2}" y="${hy + 13}" width="8" height="2" fill="#6b4a2c"/>
</g></g></g>`;
}

// ---------------------------------------------------------------- HUD

const txt = (s, x, y, scale, fill, extra = '') => `<path d="${textPath(s, x, y, scale)}" fill="${fill}"${extra}/>`;

function wrap(text, max, lines) {
  const out = [''];
  for (const word of String(text).split(/\s+/)) {
    const cur = out[out.length - 1];
    if (!cur) out[out.length - 1] = word;
    else if (cur.length + 1 + word.length <= max) out[out.length - 1] = `${cur} ${word}`;
    else out.push(word);
  }
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = fit(`${kept[lines - 1]} ${out.slice(lines).join(' ')}`, max);
    return kept;
  }
  return out;
}

function hud(state) {
  const { hero: h } = state;
  let s = `<rect x="0" y="0" width="${BW}" height="${TOP}" fill="url(#hudbg)"/>
<rect x="0" y="${TOP - 1}" width="${BW}" height="1" fill="#ffc861" opacity=".18"/>`;
  s += paint(pix(LANTERN_ICON, 18, 15, 4), LANTERN_PAL);
  s += `<circle cx="26" cy="31" r="9" fill="#ffc861" opacity=".35" filter="url(#soft)">
<animate attributeName="opacity" values=".25;.45;.3;.5;.25" dur="1.7s" repeatCount="indefinite"/></circle>`;
  s += txt('LANTERN DEEP', 44, 18, 3, '#ffc861', ' filter="url(#glow)"');
  s += txt('LANTERN DEEP', 44, 18, 3, '#ffd88a');

  for (let i = 0; i < MAX_HP; i++) s += paint(pix(HEART, 292 + i * 26, 19, 3), i < h.hp ? HEART_PAL : HEART_EMPTY);

  s += `<g transform="translate(438 28)"><polygon points="0,-9 7,-3 0,9 -7,-3" fill="#3fc6e6"/><polygon points="0,-9 7,-3 0,-3" fill="#c9fbff"/></g>`;
  s += txt(String(h.gems), 452, 21, 2, '#c9fbff');

  s += paint(pix(FLASK, 514, 16, 3), FLASK_PAL);
  const bw = 110;
  const fill = Math.max(2, Math.round((bw * h.oil) / MAX_OIL));
  s += `<rect x="540" y="22" width="${bw}" height="12" rx="3" fill="#241c26"/>
<rect x="540" y="22" width="${fill}" height="12" rx="3" fill="url(#oil)"/>
<rect x="540" y="22" width="${fill}" height="5" rx="2" fill="#fff3c4" opacity=".25"/>`;

  const depth = `DEPTH ${state.depth}`;
  s += txt(depth, BW - 18 - textWidth(depth, 2), 15, 2, '#d9ccff');
  const biome = biomeFor(state.depth).name;
  s += txt(biome, BW - 18 - textWidth(biome, 1), 36, 1, '#8f82ad');
  return s;
}

function footer(state, idle, corner) {
  const y0 = TOP + BH;
  let s = `<rect x="0" y="${y0}" width="${BW}" height="${FOOT}" fill="url(#hudbg)"/>
<rect x="0" y="${y0}" width="${BW}" height="1" fill="#ffc861" opacity=".18"/>`;
  const [right1, right2] = corner || [`RUN ${state.run}`, `TURN ${state.turn}`];
  s += txt(right1, BW - 18 - textWidth(right1, 2), y0 + 14, 2, '#8f82ad');
  s += txt(right2, BW - 18 - textWidth(right2, 2), y0 + 34, 2, '#5f5677');

  const text = state.last ? state.last.text : idle;
  const lines = wrap(text, 56, 2);
  lines.forEach((line, i) => {
    const y = y0 + (lines.length === 1 ? 23 : 13 + i * 21);
    s += txt(line, 22, y, 2, state.last ? '#d9d0e8' : '#ffd88a');
  });
  return s;
}

function banner(state) {
  const last = state.last;
  if (!last || !(last.died || last.descended)) return '';
  const title = last.died ? 'THE LANTERN WENT OUT' : `DEPTH ${state.depth}`;
  const run = state.runs[0];
  const sub = last.died
    ? `RUN ${run.run} ENDED AT DEPTH ${run.depth} WITH ${run.gems} GEMS`
    : biomeFor(state.depth).name;
  const w = Math.max(textWidth(title, 3), textWidth(sub, 2)) + 56;
  const x = (BW - w) / 2;
  const y = TOP + BH / 2 - 42;
  return `<g opacity="0"><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.8;1" dur="4.5s" begin=".4s" fill="freeze"/>
<rect x="${x}" y="${y}" width="${w}" height="84" rx="10" fill="#07060b" opacity=".88" stroke="#ffc861" stroke-opacity=".35"/>
${txt(title, (BW - textWidth(title, 3)) / 2, y + 18, 3, last.died ? '#ff8a8a' : '#ffd88a')}
${txt(sub, (BW - textWidth(sub, 2)) / 2, y + 54, 2, '#cfc3e6')}</g>`;
}

// A banner that fades in and stays, for the hand-made README scenes.
function card({ title, sub, color = '#ffd88a' }) {
  const w = Math.max(textWidth(title, 3), textWidth(sub, 2)) + 56;
  const x = (BW - w) / 2;
  const y = TOP + BH / 2 - 42;
  return `<g opacity="0"><animate attributeName="opacity" values="0;1" dur="1.2s" begin=".3s" fill="freeze"/>
<rect x="${x}" y="${y}" width="${w}" height="84" rx="10" fill="#07060b" opacity=".88" stroke="#ffc861" stroke-opacity=".35"/>
${txt(title, (BW - textWidth(title, 3)) / 2, y + 18, 3, color)}
${txt(sub, (BW - textWidth(sub, 2)) / 2, y + 54, 2, '#cfc3e6')}</g>`;
}

// ---------------------------------------------------------------- camera and minimap

const ZOOM = 1.5;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The view follows the hero, held inside the map edges.
function camera(h) {
  const vw = BW / ZOOM;
  const vh = BH / ZOOM;
  return {
    x: r1(clamp(h.x * T + 20 - vw / 2, 0, BW - vw)),
    y: r1(clamp(h.y * T + 20 - vh / 2, 0, BH - vh)),
    w: vw,
    h: vh,
  };
}

function minimap(state, cam) {
  const { level, hero: h } = state;
  const c = 5;
  const mw = W * c;
  const mh = H * c;
  const x0 = BW - mw - 14;
  const y0 = TOP + 12;
  const ex = level.explored;
  let floor = '';
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; ) {
      const open = (xx) => ex[key(xx, y)] === '1' && !isWall(level.map, xx, y);
      if (!open(x)) {
        x++;
        continue;
      }
      let end = x;
      while (end < W && open(end)) end++;
      floor += `M${x0 + x * c} ${y0 + y * c}h${(end - x) * c}v${c}h${-(end - x) * c}z`;
      x = end;
    }
  const st = level.stairs;
  const stairs =
    ex[key(st.x, st.y)] === '1'
      ? `<rect x="${x0 + st.x * c}" y="${y0 + st.y * c}" width="${c}" height="${c}" fill="#59e3ff"/>`
      : '';
  const vx = x0 + (cam.x / T) * c;
  const vy = y0 + (cam.y / T) * c;
  return `<g>
<rect x="${x0 - 6}" y="${y0 - 6}" width="${mw + 12}" height="${mh + 12}" rx="6" fill="#07060b" opacity=".72" stroke="#ffc861" stroke-opacity=".2"/>
<path d="${floor || 'M0 0h0v0z'}" fill="#8a7ca6" opacity=".55"/>${stairs}
<rect x="${r1(vx)}" y="${r1(vy)}" width="${r1((cam.w / T) * c)}" height="${r1((cam.h / T) * c)}" fill="none" stroke="#ffc861" stroke-opacity=".45" stroke-width="1"/>
<rect x="${x0 + h.x * c}" y="${y0 + h.y * c}" width="${c}" height="${c}" fill="#ffc861"><animate attributeName="opacity" values="1;.4;1" dur="1.2s" repeatCount="indefinite"/></rect>
</g>`;
}

// ---------------------------------------------------------------- the board

// Options: idle = footer text before the first step; overlay = extra SVG in cave (tile)
// coordinates, drawn over the light; banner = { title, sub, color } that stays on screen;
// corner = the two short lines bottom right (run and turn by default).
export function renderBoard(
  state,
  { idle = 'ARROW KEYS OR THE BUTTONS BELOW TO MOVE. FIND THE STAIRS.', overlay = '', banner: still = null, corner = null } = {},
) {
  const { level, hero: h } = state;
  const b = biomeFor(state.depth);
  const seed = hash(state.seed, state.depth);
  const vis = visibleSet(state);
  const ex = level.explored;
  const explored = (x, y) => ex[key(x, y)] === '1';
  const R = lightRadius(h.oil) * T;
  const cam = camera(h);
  const hx = h.x * T + 20;
  const hy = h.y * T + 20;

  let tiles = '';
  let ao = '';
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!explored(x, y)) continue;
      if (isWall(level.map, x, y)) tiles += wallTile(b, seed, level.map, x, y);
      else {
        tiles += floorTile(b, seed, x, y);
        if (isWall(level.map, x, y - 1))
          ao += `<rect x="${x * T}" y="${y * T}" width="${T}" height="9" fill="url(#ao)"/>`;
      }
    }

  // Merge runs of tiles into rectangles for the light and memory masks.
  const runs = (pred) => {
    let d = '';
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; ) {
        if (!pred(x, y)) {
          x++;
          continue;
        }
        let end = x;
        while (end < W && pred(end, y)) end++;
        d += `M${x * T} ${y * T}h${(end - x) * T}v${T}h${-(end - x) * T}z`;
        x = end;
      }
    return d;
  };
  const litD = runs((x, y) => vis.has(key(x, y)));
  const memD = runs((x, y) => explored(x, y) && !vis.has(key(x, y)));

  const trail = (state.trail || [])
    .map((p, i) => {
      const X = p.x * T + 20;
      const Y = p.y * T + 26;
      return `<g opacity="${r1(0.32 - i * 0.055)}" fill="#ffd9a0"><ellipse cx="${X - 5}" cy="${Y}" rx="2.5" ry="3.5"/><ellipse cx="${X + 5}" cy="${Y - 5}" rx="2.5" ry="3.5"/></g>`;
    })
    .join('');

  let things = '';
  if (explored(level.stairs.x, level.stairs.y)) things += stairsTile(level.stairs.x, level.stairs.y);
  for (const it of level.items) {
    if (!explored(it.x, it.y)) continue;
    if (it.type === 'gem') things += gem(it.x, it.y, seed);
    else if (it.type === 'oil') things += flask(it.x, it.y);
    else things += heart(it.x, it.y);
  }
  const seen = level.monsters.filter((m) => vis.has(key(m.x, m.y)));
  const mobs = seen.map((m) => monster(m, state.turn)).join('');
  const glints = seen.map(eyes).join('');

  // Crystals glow through the memory veil, so the explored cave keeps a few lights.
  let crystals = '';
  for (const c of level.crystals) {
    if (!explored(c.x, c.y)) continue;
    const pal = CRYSTAL[b.hues[c.hue]];
    const X = c.x * T;
    const Y = c.y * T;
    const lit = vis.has(key(c.x, c.y));
    const dur = r1(2.2 + rnd(seed, c.x, c.y, 'cd') * 2);
    crystals += `<circle cx="${X + 20}" cy="${Y + 32}" r="22" fill="url(#cg${b.hues[c.hue]})" opacity=".6">
<animate attributeName="opacity" values=".45;.8;.45" dur="${dur}s" repeatCount="indefinite"/></circle>
<g opacity="${lit ? 1 : 0.7}">
<polygon points="${X + 20},${Y + 13} ${X + 25},${Y + 29} ${X + 20},${Y + 37} ${X + 15},${Y + 29}" fill="${pal.hi}"/>
<polygon points="${X + 20},${Y + 13} ${X + 25},${Y + 29} ${X + 20},${Y + 37}" fill="${pal.lo}"/>
<polygon points="${X + 10},${Y + 23} ${X + 14},${Y + 32} ${X + 10},${Y + 38} ${X + 7},${Y + 32}" fill="${pal.hi}"/>
<polygon points="${X + 30},${Y + 21} ${X + 33},${Y + 31} ${X + 29},${Y + 38} ${X + 26},${Y + 31}" fill="${pal.lo}"/>
</g>`;
  }
  const stairsGlow = explored(level.stairs.x, level.stairs.y)
    ? `<ellipse cx="${level.stairs.x * T + 20}" cy="${level.stairs.y * T + 22}" rx="22" ry="16" fill="url(#cg0)" opacity=".5">
<animate attributeName="opacity" values=".3;.75;.3" dur="2.6s" repeatCount="indefinite"/></ellipse>`
    : '';

  // Dust in the lamp light.
  let dust = '';
  for (let i = 0; i < 14; i++) {
    const a = rnd(seed, state.turn, 'da', i) * Math.PI * 2;
    const d = Math.sqrt(rnd(seed, state.turn, 'dd', i)) * R * 0.85;
    const cx = r1(hx + Math.cos(a) * d);
    const cy = r1(hy + Math.sin(a) * d);
    const dur = r1(3 + rnd(seed, i, 'dur') * 4);
    const drift = r1((rnd(seed, i, 'dx') - 0.5) * 16);
    dust += `<circle cx="${cx}" cy="${cy}" r="${r1(0.8 + rnd(seed, i, 'r') * 1.2)}" fill="#ffe2a8" opacity="0">
<animate attributeName="opacity" values="0;.75;0" dur="${dur}s" begin="-${r1(rnd(seed, i, 'b') * dur)}s" repeatCount="indefinite"/>
<animateTransform attributeName="transform" type="translate" values="0 0;${drift} -22" dur="${dur}s" begin="-${r1(rnd(seed, i, 'b') * dur)}s" repeatCount="indefinite"/></circle>`;
  }

  const fx = (state.fx || [])
    .map((f) => {
      const cx = f.x * T + 20 - textWidth(f.text, 2) / 2;
      const cy = f.y * T - 4;
      return `<g opacity="0"><animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.08;.4;.6;1" dur="3.4s" repeatCount="indefinite"/>
<animateTransform attributeName="transform" type="translate" values="0 8;0 -10;0 -10" keyTimes="0;.6;1" dur="3.4s" repeatCount="indefinite"/>
${txt(f.text, cx + 1, cy + 1, 2, '#000', ' opacity=".7"')}${txt(f.text, cx, cy, 2, f.color)}</g>`;
    })
    .join('');

  const hurt = state.hurt
    ? `<rect x="0" y="${TOP}" width="${BW}" height="${BH}" fill="url(#hurt)" opacity="0">
<animate attributeName="opacity" values="0;1;0" dur="1s" begin=".3s" fill="freeze"/></rect>`
    : '';

  const flick = r1(R);
  const warmOp = 0.24 + 0.06 * (h.oil / MAX_OIL);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BW} ${VH}" width="${BW}" height="${VH}" shape-rendering="crispEdges">
<defs>
<clipPath id="frame"><rect width="${BW}" height="${VH}" rx="14"/></clipPath>
<clipPath id="view"><rect x="0" y="${TOP}" width="${BW}" height="${BH}"/></clipPath>
<pattern id="deep" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="#050408"/><rect x="4" y="6" width="2" height="2" fill="#100c16"/><rect x="17" y="18" width="3" height="2" fill="#0d0a12"/><rect x="20" y="3" width="1" height="1" fill="#141019"/></pattern>
<clipPath id="lit"><path d="${litD || 'M0 0h0v0z'}"/></clipPath>
<linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b.faceTop}"/><stop offset="1" stop-color="${b.faceBot}"/></linearGradient>
<linearGradient id="ao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
<linearGradient id="hudbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#110d17"/><stop offset="1" stop-color="#0a080e"/></linearGradient>
<linearGradient id="oil" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff8a2a"/><stop offset="1" stop-color="#ffd46a"/></linearGradient>
<radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="${hx}" cy="${hy}" r="${flick}">
<stop offset="0" stop-color="#05040a" stop-opacity="0"/><stop offset=".5" stop-color="#05040a" stop-opacity=".04"/>
<stop offset=".85" stop-color="#05040a" stop-opacity=".36"/><stop offset="1" stop-color="#05040a" stop-opacity=".7"/>
<animate attributeName="r" values="${flick};${r1(R * 1.05)};${r1(R * 0.97)};${r1(R * 1.03)};${flick}" dur="1.9s" repeatCount="indefinite"/>
</radialGradient>
<radialGradient id="warm" gradientUnits="userSpaceOnUse" cx="${hx + 14}" cy="${hy + 12}" r="${r1(R * 1.1)}">
<stop offset="0" stop-color="#ffb45a" stop-opacity="${r1(warmOp * 10) / 10}"/><stop offset=".6" stop-color="#ff9a3a" stop-opacity=".08"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/>
</radialGradient>
${CRYSTAL.map((c, i) => `<radialGradient id="cg${i}"><stop offset="0" stop-color="${c.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>`).join('')}
<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
<radialGradient id="hurt" cx=".5" cy=".5" r=".7"><stop offset=".5" stop-color="#ff2a4a" stop-opacity="0"/><stop offset="1" stop-color="#ff2a4a" stop-opacity=".55"/></radialGradient>
<filter id="soft" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="glow" x="-.2" y="-1" width="1.4" height="3"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="bloom" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<g clip-path="url(#frame)">
<rect width="${BW}" height="${VH}" fill="#050408"/>
<g clip-path="url(#view)">
<rect x="0" y="${TOP}" width="${BW}" height="${BH}" fill="url(#deep)"/>
<g transform="translate(0 ${TOP}) scale(${ZOOM}) translate(${-cam.x} ${-cam.y})">
<g>${tiles}</g>
<g>${ao}</g>
<g>${trail}</g>
<g>${things}</g>
<g>${mobs}</g>
<g>${hero(h, 1.7)}</g>
<path d="${memD || 'M0 0h0v0z'}" fill="#06050a" opacity=".72"/>
<rect x="0" y="0" width="${BW}" height="${BH}" fill="url(#lamp)" clip-path="url(#lit)"/>
<rect x="0" y="0" width="${BW}" height="${BH}" fill="url(#warm)" clip-path="url(#lit)">
<animate attributeName="opacity" values="1;.86;1;.92;.8;1" dur="1.3s" repeatCount="indefinite"/></rect>
<g shape-rendering="auto">${crystals}${stairsGlow}${glints}
<circle cx="${h.facing === 'left' ? h.x * T + 5 : h.x * T + 35}" cy="${h.y * T + 37}" r="12" fill="#ffc861" opacity=".55" filter="url(#bloom)">
<animate attributeName="opacity" values=".45;.65;.5;.7;.45" dur="1.3s" repeatCount="indefinite"/></circle>
${dust}</g>
<g>${fx}</g>
${overlay}
</g>
</g>
<rect x="0" y="${TOP}" width="${BW}" height="${BH}" fill="url(#vig)"/>
${minimap(state, cam)}
${hurt}
${still ? card(still) : banner(state)}
${hud(state)}
${footer(state, idle, corner)}
</g>
<rect x=".5" y=".5" width="${BW - 1}" height="${VH - 1}" rx="14" fill="none" stroke="#2c2438"/>
</svg>
`;
}

// The sprites, for the README's outcome cards (tile coordinates, no shared defs needed).
export const sprites = { monster, gem, flask, heart, hero };
