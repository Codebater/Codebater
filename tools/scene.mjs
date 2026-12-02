// The painter for Lantern Deep's README scenes: a first-person view of a cave junction,
// faceted rock lit by the lantern you carry, three passage mouths, and whatever waits in
// them. Everything is plain SVG with SMIL animation and gradients (no filters), so it
// runs inside an <img> on GitHub and stays light to animate.

import { measure, typesetter, wrap } from './type.mjs';

// The typesetter for the picture being drawn; each scene starts a fresh one.
let TS = typesetter();

export const W = 1680;
export const H = 945;
const CL = 520; // where the left wall meets the back wall
const CR = 1160; // where the back wall meets the right wall

export const r1 = (v) => Math.round(v * 10) / 10;
const r0 = Math.round;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function rng(seed) {
  let a = 2166136261;
  for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- colour

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => {
  const B = rgb(b);
  return hex(rgb(a).map((v, i) => v + (B[i] - v) * t));
};
export function ramp(stops, t) {
  const x = clamp(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mix(stops[i], stops[i + 1], x - i);
}

export const BIOMES = {
  ochre: {
    name: 'The Ochre Hollows',
    abyss: '#070405',
    rock: ['#0a0605', '#281a12', '#583a25', '#9a663e', '#dc9f63'],
    floor: ['#090605', '#2b1d15', '#654530', '#a87449', '#e5ae78'],
    light: '#ffb25a',
    accent: '#ffcf8a',
  },
  moss: {
    name: 'Mossglow Cavern',
    abyss: '#030605',
    rock: ['#050807', '#15221d', '#2f4a3d', '#5f8566', '#a9c98f'],
    floor: ['#050806', '#1a2619', '#3c5634', '#6f8f55', '#b7d08a'],
    light: '#ffc072',
    accent: '#a9f5d9',
    glow: '#6ff7d0',
  },
  amethyst: {
    name: 'The Amethyst Vault',
    abyss: '#05030a',
    rock: ['#07050c', '#1c1430', '#3d2c66', '#7056a8', '#b69ae6'],
    floor: ['#07050b', '#1f1730', '#45346a', '#7a62aa', '#bfa8ea'],
    light: '#ffc89a',
    accent: '#d8c2ff',
    glow: '#c9a6ff',
  },
  drowned: {
    name: 'The Drowned Roots',
    abyss: '#020305',
    rock: ['#030406', '#0f151c', '#24313d', '#4a5f70', '#8aa2b4'],
    floor: ['#030405', '#10171d', '#26343f', '#4b6170', '#8ca5b5'],
    light: '#ffae5c',
    accent: '#ffcf8a',
  },
  deep: {
    name: 'The Deep',
    abyss: '#060403',
    rock: ['#090604', '#2b1d0e', '#6a4a1f', '#b8873c', '#ffd27a'],
    floor: ['#080503', '#2e200f', '#6f4f22', '#c08d40', '#ffd98a'],
    light: '#ffcf70',
    accent: '#ffe1a3',
  },
};

export const HUES = {
  cyan: ['#0e4f66', '#2fa7cc', '#a8f1ff'],
  rose: ['#6a1a40', '#d64d87', '#ffc6dd'],
  gold: ['#6e420c', '#dca13a', '#ffe8a8'],
  violet: ['#331a6e', '#8458dc', '#e0ccff'],
  emerald: ['#0c5a33', '#36c477', '#bcffd9'],
};

// Gradients are registered per picture so ids never collide across one README page.
export function defs(prefix) {
  const map = new Map();
  return {
    url(name, markup) {
      const id = `${prefix}-${name}`;
      if (!map.has(id)) map.set(id, markup.replace('ID', id));
      return `url(#${id})`;
    },
    radial(name, color, stops = [[0, 0.6], [1, 0]], attrs = '') {
      return this.url(name, `<radialGradient id="ID" ${attrs}>${stops.map(([o, a]) => `<stop offset="${o}" stop-color="${color}" stop-opacity="${a}"/>`).join('')}</radialGradient>`);
    },
    markup: () => [...map.values()].join(''),
  };
}

// ---------------------------------------------------------------- the room

export function floorY(x) {
  if (x < CL) return 860 - 220 * (x / CL);
  if (x > CR) return 640 + 220 * ((x - CR) / (W - CR));
  return 640;
}
function ceilY(x) {
  if (x < CL) return -60 + 230 * (x / CL);
  if (x > CR) return 170 - 230 * ((x - CR) / (W - CR));
  return 170 - 26 * Math.sin((Math.PI * (x - CL)) / (CR - CL));
}
function region(x, y) {
  if (y > floorY(x)) return 'floor';
  if (y < ceilY(x)) return 'ceil';
  return x < CL || x > CR ? 'side' : 'back';
}
const FACING = { floor: 0.96, side: 0.84, back: 0.64, ceil: 0.4 };

// The lantern is carried low, just below the frame.
export function lamp(k = 1, x = 840, y = 1010) {
  return (px, py) => {
    const dx = (px - x) / (980 * k);
    const dy = (py - y) / (760 * k);
    return Math.exp(-(dx * dx + dy * dy));
  };
}

// Low-poly rock: a jittered grid split into triangles, each lit on its own.
export function mesh(rnd, color, { w = W, h = H, cols = 26, rows = 16 } = {}) {
  const P = [];
  for (let j = 0; j <= rows; j++) {
    const row = [];
    for (let i = 0; i <= cols; i++) {
      let x = (i * w) / cols;
      let y = (j * h) / rows;
      if (i > 0 && i < cols) x += (rnd() - 0.5) * (w / cols) * 0.75;
      if (j > 0 && j < rows) y += (rnd() - 0.5) * (h / rows) * 0.75;
      row.push([x, y]);
    }
    P.push(row);
  }
  let out = '';
  const tri = (a, b, c) => {
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const e = (p) => `${r0(cx + (p[0] - cx) * 1.03)} ${r0(cy + (p[1] - cy) * 1.03)}`;
    out += `<path fill="${color(cx, cy, rnd() - 0.5)}" d="M${e(a)}L${e(b)}L${e(c)}Z"/>`;
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [a, b, c, d] = [P[j][i], P[j][i + 1], P[j + 1][i], P[j + 1][i + 1]];
      if ((i + j) % 2) {
        tri(a, b, d);
        tri(a, d, c);
      } else {
        tri(a, b, c);
        tri(b, d, c);
      }
    }
  }
  return out;
}

const poly = (pts) => `M${pts.map(([x, y]) => `${r0(x)} ${r0(y)}`).join('L')}Z`;
const line = (pts) => `M${pts.map(([x, y]) => `${r0(x)} ${r0(y)}`).join('L')}`;

// ---------------------------------------------------------------- passage mouths

export const MOUTHS = {
  left: { x0: 196, x1: 430, h0: 450, h1: 330, vp: [-0.5, 0.42] },
  ahead: { x0: 722, x1: 958, h0: 340, h1: 340, vp: [0, 0.4] },
  right: { x0: 1250, x1: 1484, h0: 330, h1: 450, vp: [0.5, 0.42] },
};
const RINGS = [1, 0.85, 0.71, 0.58, 0.47, 0.37, 0.28];
const RING_T = [0.55, 0.3, 0.15, 0.07, 0.03, 0.01, 0];

function mouth(dir, rnd) {
  const m = MOUTHS[dir];
  const map = (u, v) => {
    const x = m.x0 + ((u + 1) / 2) * (m.x1 - m.x0);
    const h = m.h0 + ((m.h1 - m.h0) * (u + 1)) / 2;
    return [x, floorY(x) - v * h];
  };
  // An arch in unit space: u runs -1..1 across, v 0 (floor) .. 1 (crown).
  const j = (a) => (rnd() - 0.5) * a;
  const base = [];
  const crown = 0.42 + rnd() * 0.16;
  for (let k = 0; k <= 3; k++) base.push([-1 + (k ? j(0.14) : 0), (k / 3) * (1 - crown)]);
  for (let k = 1; k < 12; k++) {
    const a = Math.PI - (k / 12) * Math.PI;
    base.push([Math.cos(a) * 0.98 + j(0.1), 1 - crown + Math.sin(a) * crown + j(0.07)]);
  }
  for (let k = 3; k >= 0; k--) base.push([1 + (k ? j(0.14) : 0), (k / 3) * (1 - crown)]);
  const [vx, vy] = m.vp;
  const ring = (s, jit = 0) =>
    base.map(([u, v]) => map(vx + (u - vx) * s + j(jit), Math.max(0, vy + (v - vy) * s + (v > 0 ? j(jit) : 0))));
  return {
    dir,
    map,
    ring,
    rings: RINGS.map((s, i) => ring(s, i ? 0.05 * s : 0)),
    lip: ring(1.05),
    deep: map(vx * 0.9, vy * 0.95),
    ground: map(vx * 0.15, 0.03),
    foot: map(0, 0),
    crown: map(vx * 0.1, 0.94),
    width: m.x1 - m.x0,
    height: (m.h0 + m.h1) / 2,
  };
}

function drawMouth(D, mo, pal, light, { cold = false } = {}) {
  const t0 = clamp(light(mo.ground[0], mo.ground[1] - mo.height * 0.35) * 1.05);
  let s = `<path fill="${ramp(pal.rock, t0 * 0.62)}" d="${poly(mo.lip)}"/>`;
  mo.rings.forEach((ring, i) => {
    let col = mix(ramp(pal.rock, t0 * RING_T[i]), pal.abyss, i < 3 ? 0 : Math.min(1, (i - 2) * 0.3));
    if (cold && i >= 3) col = mix(col, '#1f4266', ((i - 2) / 5) * 0.75);
    s += `<path fill="${col}" d="${poly(ring)}"/>`;
  });
  // the far dark of the passage, soft rather than banded
  const [dx, dy] = mo.deep;
  const hole = D.radial('hole', pal.abyss, [[0, 0.9], [0.6, 0.5], [1, 0]]);
  s += `<ellipse cx="${r0(dx)}" cy="${r0(dy)}" rx="${r0(mo.width * 0.42)}" ry="${r0(mo.height * 0.42)}" fill="${hole}"/>`;
  s += `<path d="${line(mo.rings[0])}" fill="none" stroke="${ramp(pal.rock, t0 + 0.3)}" stroke-width="3" stroke-opacity=".32" stroke-linejoin="round"/>`;
  return s;
}

// ---------------------------------------------------------------- living things and loot
// Each is drawn around its own origin: the ground under it, or the point it hangs from.

const pulse = (attr, values, dur, begin = 0) =>
  `<animate attributeName="${attr}" values="${values}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`;

export function slime(D) {
  const body = D.url('slime', `<radialGradient id="ID" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#dcffc9"/><stop offset=".38" stop-color="#6fdc87"/><stop offset="1" stop-color="#11482a"/></radialGradient>`);
  const glow = D.radial('slimeglow', '#7dff9e', [[0, 0.42], [1, 0]]);
  const shape = 'M-64 0C-72 -30 -50 -84 -6 -88C40 -92 72 -46 64 0Z';
  return `<ellipse cx="0" cy="2" rx="118" ry="28" fill="${glow}"/>
<g><animateTransform attributeName="transform" type="scale" values="1 1;1.07 .91;.97 1.05;1 1" keyTimes="0;.35;.7;1" dur="1.9s" repeatCount="indefinite"/>
<path d="${shape}" fill="${body}"/><path d="${shape}" fill="none" stroke="#d2ffd9" stroke-opacity=".35" stroke-width="2"/>
<ellipse cx="-26" cy="-62" rx="15" ry="7" fill="#fff" opacity=".62" transform="rotate(-32 -26 -62)"/>
<ellipse cx="-15" cy="-40" rx="6" ry="8.5" fill="#06180c"/><ellipse cx="17" cy="-40" rx="6" ry="8.5" fill="#06180c"/>
<circle cx="-13" cy="-43" r="2.2" fill="#fff"/><circle cx="19" cy="-43" r="2.2" fill="#fff"/></g>`;
}

export function bat(D) {
  const eye = D.radial('bateye', '#ff4b3a', [[0, 0.75], [1, 0]]);
  return `<g><animateTransform attributeName="transform" type="rotate" values="-5;5;-5" dur="3.6s" repeatCount="indefinite"/>
<path d="M-4 0L-5 18M4 0L5 18" stroke="#3a2c33" stroke-width="3.5" stroke-linecap="round"/>
<path d="M0 14C-28 16 -38 46 -30 74C-25 92 -12 104 0 108C12 104 25 92 30 74C38 46 28 16 0 14Z" fill="#150f17"/>
<path d="M0 20C-15 32 -20 58 -15 84M0 20C15 32 20 58 15 84M0 20V96" stroke="#2d2232" stroke-width="2" fill="none"/>
<path d="M-30 74C-25 92 -12 104 0 108C12 104 25 92 30 74" stroke="#7a5a6a" stroke-opacity=".5" stroke-width="2" fill="none"/>
<path d="M-12 100L-17 122L-4 106ZM12 100L17 122L4 106Z" fill="#150f17"/>
<g>${pulse('opacity', '1;1;0;1;1', 4.2)}<circle cx="-7" cy="98" r="13" fill="${eye}"/><circle cx="7" cy="98" r="13" fill="${eye}"/>
<circle cx="-6" cy="98" r="2.8" fill="#ff8070"/><circle cx="6" cy="98" r="2.8" fill="#ff8070"/></g></g>`;
}

export function golem(D) {
  const ember = D.radial('golemember', '#ffab3d', [[0, 0.8], [1, 0]]);
  const stone = ['#1d1a17', '#353029', '#4f483e', '#6d6455'];
  const blocks = [
    [[-70, 0], [-30, 0], [-26, -70], [-66, -74]],
    [[30, 0], [70, 0], [66, -74], [26, -70]],
    [[-88, -66], [88, -66], [96, -170], [56, -214], [-56, -214], [-96, -170]],
    [[-112, -196], [-86, -206], [-80, -90], [-104, -70], [-124, -120]],
    [[112, -196], [86, -206], [80, -90], [104, -70], [124, -120]],
    [[-44, -206], [44, -206], [50, -252], [0, -276], [-50, -252]],
  ];
  let s = '';
  blocks.forEach((b, i) => {
    s += `<path d="${poly(b)}" fill="${stone[1 + (i % 2)]}"/>`;
    // a lit lower face on each block, from the lantern below
    const [p, q] = [b[0], b[1]];
    s += `<path d="${poly([p, q, [q[0] * 0.8, q[1] - 26], [p[0] * 0.8, p[1] - 26]])}" fill="${stone[3]}" opacity=".7"/>`;
  });
  const cracks = 'M-40 -180L-18 -150L-30 -118L-6 -92M40 -170L22 -140L34 -104M-8 -196L6 -170';
  return `${s}<g>${pulse('opacity', '.35;1;.55;.9;.35', 3.2)}
<path d="${cracks}" fill="none" stroke="#ff9d2e" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="-18" cy="-240" r="20" fill="${ember}"/><circle cx="18" cy="-240" r="20" fill="${ember}"/>
<path d="M-26 -242h14M12 -242h14" stroke="#ffd08a" stroke-width="4" stroke-linecap="round"/></g>`;
}

export function water(D, w) {
  const pool = D.url('pool', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16364a"/><stop offset="1" stop-color="#02070c"/></linearGradient>`);
  let ripples = '';
  for (let i = 0; i < 3; i++) {
    ripples += `<ellipse cx="${(i - 1) * w * 0.12}" cy="${-w * 0.05}" rx="10" ry="3" fill="none" stroke="#a9dcff" stroke-width="2" opacity="0">
<animate attributeName="rx" values="8;${r0(w * 0.42)}" dur="3.6s" begin="${i * 1.2}s" repeatCount="indefinite"/>
<animate attributeName="ry" values="2;${r0(w * 0.09)}" dur="3.6s" begin="${i * 1.2}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;.55;0" dur="3.6s" begin="${i * 1.2}s" repeatCount="indefinite"/></ellipse>`;
  }
  return `<ellipse cx="0" cy="${-w * 0.05}" rx="${r0(w * 0.5)}" ry="${r0(w * 0.13)}" fill="${pool}"/>${ripples}
<path d="M-30 ${-w * 0.05}h22M6 ${-w * 0.05 + 6}h30" stroke="#ffcf8a" stroke-width="2.5" stroke-linecap="round" opacity=".4">${pulse('opacity', '.15;.5;.2', 2.2)}</path>`;
}

export function gem(D, hue = HUES.cyan, name = 'gem', { still = false } = {}) {
  const [d, m, l] = hue;
  const halo = still ? '' : `<ellipse cx="0" cy="-40" rx="78" ry="64" fill="${D.radial(`${name}halo`, l, [[0, 0.45], [1, 0]])}">${pulse('opacity', '.6;1;.6', 2.6)}</ellipse>`;
  return `${halo}
<g>${still ? '' : '<animateTransform attributeName="transform" type="translate" values="0 0;0 -7;0 0" dur="2.6s" repeatCount="indefinite"/>'}
<path d="M-20 -78L20 -78L36 -56L-36 -56Z" fill="${m}"/><path d="M-20 -78L0 -56L20 -78Z" fill="${l}"/>
<path d="M-36 -56L0 -56L0 -2Z" fill="${d}"/><path d="M36 -56L0 -56L0 -2Z" fill="${m}"/>
<path d="M-36 -56L-20 -78L0 -56Z" fill="${mix(m, d, 0.3)}"/>
<path d="M-22 -70l3 -9l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3Z" fill="#fff" transform="translate(-6 0)" opacity="0">${pulse('opacity', '0;1;0;0', 2.2)}</path></g>`;
}

export function flask(D) {
  const glass = D.radial('glass', '#ffffff', [[0, 0.16], [1, 0.04]], 'cx=".4" cy=".35" r=".7"');
  const oil = D.url('oil', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd877"/><stop offset="1" stop-color="#c26f12"/></linearGradient>`);
  const halo = D.radial('flaskhalo', '#ffb547', [[0, 0.4], [1, 0]]);
  return `<ellipse cx="0" cy="-40" rx="84" ry="66" fill="${halo}">${pulse('opacity', '.7;1;.7', 2.4)}</ellipse>
<path d="M-29 -34A30 30 0 0 0 29 -34Z" fill="${oil}"/><ellipse cx="0" cy="-34" rx="29" ry="5" fill="#ffe7a8" opacity=".8"/>
<circle cx="0" cy="-34" r="31" fill="${glass}" stroke="#ffe7c2" stroke-opacity=".5" stroke-width="2"/>
<rect x="-9" y="-84" width="18" height="22" rx="3" fill="#ffffff" fill-opacity=".1" stroke="#ffe7c2" stroke-opacity=".45" stroke-width="2"/>
<rect x="-11" y="-96" width="22" height="15" rx="4" fill="#8a5a33"/>
<path d="M-19 -52A22 22 0 0 1 -6 -60" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>`;
}

export function eyes(D, pairs = 2) {
  const glow = D.radial('redeye', '#ff3d2e', [[0, 0.8], [1, 0]]);
  let s = '';
  for (let p = 0; p < pairs; p++) {
    const x = p * 34 - (pairs - 1) * 17;
    const y = p % 2 ? 14 : 0;
    s += `<g>${pulse('opacity', '1;1;0;1;1;1', 3.4 + p * 0.9, p * 0.7)}
<circle cx="${x - 8}" cy="${y}" r="11" fill="${glow}"/><circle cx="${x + 8}" cy="${y}" r="11" fill="${glow}"/>
<ellipse cx="${x - 8}" cy="${y}" rx="3.4" ry="2.4" fill="#ffb09a"/><ellipse cx="${x + 8}" cy="${y}" rx="3.4" ry="2.4" fill="#ffb09a"/></g>`;
  }
  return s;
}

// A crystal: a six-sided prism seen from the front, three faces and a pointed cap,
// dark on the left and catching the light on the right. Drawn upright from 0,0.
export function shard(h, w, hue) {
  const [d, m, l] = hue;
  const xl = -w / 2, x1 = -w * 0.12, x2 = w * 0.2, xr = w / 2;
  const sl = -h * 0.74, s1 = -h * 0.84, s2 = -h * 0.82, sr = -h * 0.72;
  const tip = [w * 0.04, -h];
  const f = (pts, c) => `<path d="${poly(pts)}" fill="${c}"/>`;
  return (
    f([[xl, 0], [xl, sl], [x1, s1], [x1, 0]], mix(d, '#000000', 0.15)) +
    f([[x1, 0], [x1, s1], [x2, s2], [x2, 0]], d) +
    f([[x2, 0], [x2, s2], [xr, sr], [xr, 0]], m) +
    f([[xl, sl], tip, [x1, s1]], mix(d, m, 0.4)) +
    f([[x1, s1], tip, [x2, s2]], m) +
    f([[x2, s2], tip, [xr, sr]], l) +
    `<path d="${line([[x2, 0], [x2, s2], tip])}" fill="none" stroke="${l}" stroke-width="2" stroke-opacity=".7"/>`
  );
}

function cluster(D, x, y, size, hue, rnd, name) {
  const halo = D.radial(`${name}`, hue[2], [[0, 0.35], [1, 0]]);
  let s = `<ellipse cx="${r0(x)}" cy="${r0(y - size * 0.4)}" rx="${r0(size * 1.1)}" ry="${r0(size * 0.8)}" fill="${halo}">${pulse('opacity', '.5;1;.5', 3 + rnd() * 2, -rnd() * 3)}</ellipse>`;
  const n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * 16 + (rnd() - 0.5) * 10;
    const h = size * (0.5 + rnd() * 0.6) * (i === Math.floor(n / 2) ? 1.3 : 1);
    s += `<g transform="translate(${r0(x + (i - (n - 1) / 2) * size * 0.18)} ${r0(y)}) rotate(${r0(a)})">${shard(h, size * 0.26, hue)}</g>`;
  }
  return s;
}

function shrooms(D, x, y, s, rnd, glow) {
  const halo = D.radial('shroomglow', glow, [[0, 0.5], [1, 0]]);
  let out = `<ellipse cx="${r0(x)}" cy="${r0(y - 12 * s)}" rx="${r0(70 * s)}" ry="${r0(44 * s)}" fill="${halo}">${pulse('opacity', '.45;1;.45', 2.8 + rnd() * 2, -rnd() * 3)}</ellipse>`;
  for (let i = 0; i < 3; i++) {
    const cx = x + (i - 1) * 18 * s + (rnd() - 0.5) * 8 * s;
    const h = (14 + rnd() * 22) * s;
    const r = (8 + rnd() * 8) * s;
    out += `<rect x="${r1(cx - 2 * s)}" y="${r1(y - h)}" width="${r1(4 * s)}" height="${r1(h)}" rx="${r1(2 * s)}" fill="#cfeee0" opacity=".75"/>
<path d="M${r1(cx - r)} ${r1(y - h)}A${r1(r)} ${r1(r * 0.8)} 0 0 1 ${r1(cx + r)} ${r1(y - h)}Z" fill="${glow}"/>`;
  }
  return out;
}

// ---------------------------------------------------------------- air, eyes and dust

function coldAir(D, mo, rnd, i) {
  const glow = D.radial(`coldglow${i}`, '#b8e2ff', [[0, 0.7], [0.5, 0.18], [1, 0]]);
  const wisp = D.radial('wisp', '#dff1ff', [[0, 0.5], [0.55, 0.16], [1, 0]]);
  const [dx, dy] = mo.deep;
  const [gx, gy] = mo.ground;
  let s = `<ellipse cx="${r0(dx)}" cy="${r0(dy)}" rx="${r0(mo.width * 0.24)}" ry="${r0(mo.height * 0.22)}" fill="${glow}">${pulse('opacity', '.55;1;.55', 3.4)}</ellipse>`;
  for (let k = 0; k < 7; k++) {
    const dur = r1(5 + rnd() * 3);
    const begin = r1(-rnd() * dur);
    const sx = dx + (rnd() - 0.5) * mo.width * 0.2;
    const sy = dy + (rnd() - 0.5) * 30;
    const ex = gx + (840 - gx) * 0.3 + (rnd() - 0.5) * 220;
    const ey = gy + 40 + rnd() * 120;
    s += `<ellipse rx="70" ry="26" fill="${wisp}" opacity="0">
<animateTransform attributeName="transform" type="translate" values="${r0(sx)} ${r0(sy)};${r0(ex)} ${r0(ey)}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>
<animateTransform attributeName="transform" type="scale" additive="sum" values=".35;1.9" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;.9;.55;0" keyTimes="0;.25;.7;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></ellipse>`;
  }
  for (let k = 0; k < 9; k++) {
    const dur = r1(3.5 + rnd() * 3);
    const begin = r1(-rnd() * dur);
    const sx = dx + (rnd() - 0.5) * mo.width * 0.25;
    const ex = gx + (rnd() - 0.5) * 260;
    s += `<circle r="${r1(1.6 + rnd() * 1.8)}" fill="#eef8ff" opacity="0">
<animateTransform attributeName="transform" type="translate" values="${r0(sx)} ${r0(dy)};${r0(ex)} ${r0(gy + 30 + rnd() * 140)}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;.95;.8;0" keyTimes="0;.2;.75;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></circle>`;
  }
  return s;
}

function motes(rnd, color, n = 22, area = [180, 1500, 260, 900]) {
  let s = '';
  for (let k = 0; k < n; k++) {
    const x = area[0] + rnd() * (area[1] - area[0]);
    const y = area[2] + rnd() * (area[3] - area[2]);
    const dur = r1(6 + rnd() * 6);
    const begin = r1(-rnd() * dur);
    s += `<circle cx="${r0(x)}" cy="${r0(y)}" r="${r1(1.2 + rnd() * 2)}" fill="${color}" opacity="0">
<animateTransform attributeName="transform" type="translate" values="0 0;${r0((rnd() - 0.5) * 80)} ${r0(-60 - rnd() * 120)}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;.8;0" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></circle>`;
  }
  return s;
}

export function sparkle(x, y, s, dur, begin, color = '#fff') {
  return `<path d="M0 -10L2.4 -2.4L10 0L2.4 2.4L0 10L-2.4 2.4L-10 0L-2.4 -2.4Z" fill="${color}" transform="translate(${r0(x)} ${r0(y)}) scale(${r1(s)})" opacity="0">${pulse('opacity', '0;1;0;0', dur, begin)}</path>`;
}

// ---------------------------------------------------------------- decor

function stalactites(rnd, pal, light) {
  let s = '';
  for (let i = 0; i < 16; i++) {
    const x = 40 + i * 106 + (rnd() - 0.5) * 50;
    const top = ceilY(x) - 20;
    const len = 50 + rnd() * (x > 600 && x < 1080 ? 70 : 130);
    const w = 26 + rnd() * 34;
    const tip = [x + (rnd() - 0.5) * 12, top + len];
    const t = clamp(light(tip[0], tip[1]) * 0.75);
    const lit = x < 840 ? 1 : 0; // the face turned toward the middle catches the light
    s += `<path d="${poly([[x - w / 2, top], [x, top], tip])}" fill="${ramp(pal.rock, lit ? t * 0.55 : t)}"/>`;
    s += `<path d="${poly([[x, top], [x + w / 2, top], tip])}" fill="${ramp(pal.rock, lit ? t : t * 0.55)}"/>`;
  }
  return s;
}

function pebbles(rnd, pal, light) {
  let s = '';
  for (let i = 0; i < 34; i++) {
    const y = 660 + Math.pow(rnd(), 0.8) * 250;
    const x = 40 + rnd() * 1600;
    if (y < floorY(x) + 10) continue;
    const r = 4 + ((y - 640) / 305) * 12 * (0.6 + rnd() * 0.6);
    const t = clamp(light(x, y));
    s += `<ellipse cx="${r0(x + r * 0.4)}" cy="${r0(y + r * 0.35)}" rx="${r1(r * 1.7)}" ry="${r1(r * 0.55)}" fill="${pal.abyss}" fill-opacity=".45"/>`;
    s += `<ellipse cx="${r0(x)}" cy="${r0(y)}" rx="${r1(r * 1.5)}" ry="${r1(r * 0.72)}" fill="${ramp(pal.floor, t * 0.78)}"/>`;
    s += `<ellipse cx="${r0(x - r * 0.25)}" cy="${r0(y - r * 0.28)}" rx="${r1(r * 0.8)}" ry="${r1(r * 0.3)}" fill="${ramp(pal.floor, t * 1.12)}"/>`;
  }
  return s;
}

// Near rocks at the corners of the frame, nearly black with a lit edge: depth.
function foreground(pal, rnd) {
  const dark = mix(pal.rock[0], pal.rock[1], 0.35);
  const edge = ramp(pal.rock, 0.55);
  const j = () => (rnd() - 0.5) * 24;
  const L = [[0, 945], [0, 742 + j()], [46, 708 + j()], [112, 724 + j()], [170, 780 + j()], [214, 860 + j()], [236, 945]];
  const R = [[1680, 945], [1680, 760 + j()], [1626, 724 + j()], [1552, 748 + j()], [1500, 810 + j()], [1468, 945]];
  const TL = [[0, 0], [300, 0], [236, 52 + j()], [170, 70 + j()], [128, 168 + j()], [86, 120 + j()], [40, 250 + j()], [0, 210]];
  const TR = [[1680, 0], [1380, 0], [1446, 46 + j()], [1520, 64 + j()], [1560, 150 + j()], [1610, 110 + j()], [1650, 236 + j()], [1680, 200]];
  let s = '';
  for (const p of [L, R, TL, TR]) s += `<path d="${poly(p)}" fill="${dark}"/>`;
  s += `<path d="${line(L.slice(1, -1))}" fill="none" stroke="${edge}" stroke-width="3" stroke-opacity=".5" stroke-linejoin="round"/>`;
  s += `<path d="${line(R.slice(1, -1))}" fill="none" stroke="${edge}" stroke-width="3" stroke-opacity=".5" stroke-linejoin="round"/>`;
  return s;
}

function roots(rnd) {
  let s = '';
  for (let i = 0; i < 9; i++) {
    const x = 120 + i * 180 + (rnd() - 0.5) * 80;
    const y = ceilY(x) - 10;
    const len = 120 + rnd() * 200;
    const sw = (rnd() - 0.5) * 60;
    s += `<path d="M${r0(x)} ${r0(y)}C${r0(x + sw)} ${r0(y + len * 0.3)} ${r0(x - sw)} ${r0(y + len * 0.6)} ${r0(x + sw * 0.5)} ${r0(y + len)}" stroke="#1a1712" stroke-width="${r1(4 + rnd() * 5)}" fill="none" stroke-linecap="round"/>`;
  }
  return s;
}

// ---------------------------------------------------------------- lighting and type

function lighting(D, pal, k, { x = 840, y = 1010, wild = false } = {}) {
  const r = r0(1250 * k);
  const warm = D.url('warm', `<radialGradient id="ID" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r0(950 * k)}"><stop offset="0" stop-color="${pal.light}" stop-opacity=".42"/><stop offset=".45" stop-color="${pal.light}" stop-opacity=".12"/><stop offset="1" stop-color="${pal.light}" stop-opacity="0"/></radialGradient>`);
  const shade = D.url('shade', `<radialGradient id="ID" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><animate attributeName="r" values="${r};${r0(r * (wild ? 0.86 : 0.97))};${r0(r * 1.01)};${r0(r * (wild ? 0.8 : 0.96))};${r}" dur="${wild ? 1.3 : 2.1}s" repeatCount="indefinite"/><stop offset="0" stop-color="${pal.abyss}" stop-opacity="0"/><stop offset=".45" stop-color="${pal.abyss}" stop-opacity=".04"/><stop offset=".7" stop-color="${pal.abyss}" stop-opacity=".5"/><stop offset=".88" stop-color="${pal.abyss}" stop-opacity=".86"/><stop offset="1" stop-color="${pal.abyss}" stop-opacity=".96"/></radialGradient>`);
  const foot = D.url('foot', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.abyss}" stop-opacity="0"/><stop offset="1" stop-color="${pal.abyss}" stop-opacity=".88"/></linearGradient>`);
  const top = D.url('top', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.abyss}" stop-opacity=".75"/><stop offset="1" stop-color="${pal.abyss}" stop-opacity="0"/></linearGradient>`);
  return `<rect width="${W}" height="${H}" fill="${warm}" style="mix-blend-mode:screen">${pulse('opacity', wild ? '1;.45;.9;.3;1;.6;1' : '1;.82;.96;.78;1;.9;1', wild ? 1.7 : 2.4)}</rect>
<rect width="${W}" height="${H}" fill="${shade}"/>
<rect y="0" width="${W}" height="300" fill="${top}"/>
<rect y="700" width="${W}" height="245" fill="${foot}"/>`;
}

function hud({ floor, of, pal, oil }) {
  let s = TS.text('mono', floor, { x: 64, y: 78, size: 20, tracking: 0.28, fill: pal.accent, opacity: 0.85 });
  s += TS.text('italic', of, { x: 62, y: 132, size: 46, fill: '#f6ecdf' });
  s += TS.text('mono', 'LANTERN', { x: 1616, y: 78, size: 18, tracking: 0.3, anchor: 'end', fill: pal.accent, opacity: 0.7 });
  s += `<rect x="1396" y="96" width="220" height="6" rx="3" fill="#fff" fill-opacity=".1"/>`;
  s += `<rect x="${r0(1616 - 220 * oil)}" y="96" width="${r0(220 * oil)}" height="6" rx="3" fill="${pal.light}">${pulse('opacity', '1;.75;1;.85;1', oil < 0.2 ? 0.9 : 2.4)}</rect>`;
  return s;
}

function narration(str, y = 892) {
  const n = wrap('italic', str, 46, 1340).length;
  return TS.paragraph('italic', str, { x: 840, y: y - (n - 1) * 46 * 1.2, size: 46, width: 1340, leading: 1.2, anchor: 'middle', fill: '#f6ecdf' }).svg;
}

function mouthLabel(mo, pal) {
  const name = { left: 'LEFT', ahead: 'AHEAD', right: 'RIGHT' }[mo.dir];
  const [x, y] = mo.foot;
  const w = measure('mono', name, 18, 0.32) + 40;
  return `<rect x="${r0(x - w / 2)}" y="${r0(y + 30)}" width="${r0(w)}" height="34" rx="17" fill="${pal.abyss}" fill-opacity=".72" stroke="${pal.accent}" stroke-opacity=".3"/>${TS.text('mono', name, { x, y: y + 53, size: 18, tracking: 0.32, anchor: 'middle', fill: pal.accent })}`;
}

const svgOpen = (w, h, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w / 2}" height="${h / 2}" role="img" aria-label="${label.replace(/"/g, '&quot;')}">`;

// ---------------------------------------------------------------- a floor

// f: { id, biome, floor, of, oil, k, cold: [dirs], eyes: [dirs], things: { dir: kind }, say, title? }
export { poly, line, pulse, foreground, mesh as rockMesh };

export function floorScene(f) {
  const pal = BIOMES[f.biome];
  const D = defs(f.id);
  TS = typesetter();
  const rnd = rng(f.id);
  const light = lamp(f.k);
  const wall = (x, y, v) => {
    const reg = region(x, y);
    const t = light(x, y) * FACING[reg] + v * 0.17;
    return ramp(reg === 'floor' ? pal.floor : pal.rock, t);
  };
  let s = `<rect width="${W}" height="${H}" fill="${pal.abyss}"/>`;
  s += mesh(rnd, wall);
  const mouths = Object.fromEntries(['left', 'ahead', 'right'].map((d) => [d, mouth(d, rng(`${f.id}-${d}`))]));
  for (const d of ['left', 'ahead', 'right']) s += drawMouth(D, mouths[d], pal, light, { cold: f.cold.includes(d) });

  if (f.biome === 'drowned') s += roots(rnd);
  s += stalactites(rnd, pal, light);
  s += pebbles(rnd, pal, light);

  if (f.biome === 'moss') {
    for (const [x, sc] of [[120, 1.1], [560, 0.9], [1110, 0.8], [1560, 1.2], [640, 0.6]]) s += shrooms(D, x, floorY(x) + 18 * sc, sc, rnd, pal.glow);
  }
  if (f.biome === 'amethyst') {
    const hues = [HUES.violet, HUES.rose, HUES.violet, HUES.cyan, HUES.violet];
    [[90, 120], [560, 80], [1120, 90], [1600, 130], [650, 55]].forEach(([x, size], i) => (s += cluster(D, x, floorY(x) + 14, size, hues[i], rnd, `cl${i}`)));
  }

  // the deep end of each passage first, then what stands in its mouth
  f.cold.forEach((d, i) => (s += coldAir(D, mouths[d], rng(`${f.id}-air-${d}`), i)));
  f.eyes.forEach((d) => {
    const [x, y] = mouths[d].deep;
    s += `<g transform="translate(${r0(x)} ${r0(y - 6)}) scale(.8)">${eyes(D, 2)}</g>`;
  });
  for (const [d, kind] of Object.entries(f.things || {})) {
    const mo = mouths[d];
    const sc = r1((mo.width / 240) * 0.95) || 1;
    const [gx, gy] = mo.ground;
    if (kind === 'bat') {
      const [cx, cy] = mo.crown;
      s += `<g transform="translate(${r0(cx)} ${r0(cy)}) scale(${sc})">${bat(D)}</g>`;
    } else if (kind === 'water') s += `<g transform="translate(${r0(gx)} ${r0(gy)})">${water(D, mo.width * 0.9)}</g>`;
    else if (kind === 'golem') s += `<g transform="translate(${r0(gx)} ${r0(gy)}) scale(${r1(sc * 0.95)})" opacity="${f.k < 0.6 ? 0.45 : 1}">${golem(D)}</g>`;
    else {
      const draw = { slime, gem: (Dd) => gem(Dd, HUES[f.gemHue || 'cyan']), oil: flask }[kind];
      s += `<g transform="translate(${r0(gx)} ${r0(gy)}) scale(${sc})">${draw(D)}</g>`;
    }
  }

  s += motes(rng(`${f.id}-motes`), f.biome === 'moss' ? pal.glow : pal.accent, f.k < 0.6 ? 8 : 22);
  s += foreground(pal, rnd);
  s += lighting(D, pal, f.k, { wild: f.k < 0.6 });
  for (const d of ['left', 'ahead', 'right']) s += mouthLabel(mouths[d], pal);
  s += hud({ floor: f.floor, of: pal.name, pal, oil: f.oil });

  if (f.title) {
    const halo = D.radial('titlehalo', pal.abyss, [[0, 0.8], [1, 0]]);
    s += `<ellipse cx="840" cy="196" rx="560" ry="150" fill="${halo}"/>`;
    s += TS.text('italic', f.title, { x: 840, y: 214, size: 132, anchor: 'middle', fill: '#fff4e4' });
    s += TS.text('mono', f.subtitle, { x: 840, y: 262, size: 19, tracking: 0.3, anchor: 'middle', fill: pal.accent, opacity: 0.85 });
  }
  s += narration(f.say);
  return `${svgOpen(W, H, f.label)}<defs>${D.markup()}${TS.defs()}</defs>${s}</svg>\n`;
}

// ---------------------------------------------------------------- the deep

export function deepScene({ id = 'deep', label, title, subtitle, say }) {
  const pal = BIOMES.deep;
  const D = defs(id);
  TS = typesetter();
  const rnd = rng(id);
  const core = lamp(1.05, 840, 560);
  const wall = (x, y, v) => {
    const reg = region(x, y);
    const t = Math.max(core(x, y) * 0.92, lamp(1)(x, y)) * FACING[reg] + v * 0.2;
    return ramp(reg === 'floor' ? pal.floor : pal.rock, t);
  };
  let s = `<rect width="${W}" height="${H}" fill="${pal.abyss}"/>${mesh(rnd, wall)}`;
  // light falling from cracks in the roof
  const ray = D.url('ray', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1c8" stop-opacity=".34"/><stop offset="1" stop-color="#fff1c8" stop-opacity="0"/></linearGradient>`);
  [[640, 60, 120, 260], [800, 40, 90, 200], [930, 70, 140, 300], [1060, 50, 100, 220]].forEach(([x, w0, w1, sk], i) => {
    s += `<path d="${poly([[x - w0 / 2, 0], [x + w0 / 2, 0], [x + w1 / 2 + sk * 0.2, 760], [x - w1 / 2 + sk * 0.2, 760]])}" fill="${ray}" style="mix-blend-mode:screen">${pulse('opacity', '.5;1;.6;.9;.5', 5 + i * 1.3, -i)}</path>`;
  });
  s += stalactites(rnd, pal, core);
  // the heart of the deep: a great crystal bloom
  const bloom = D.radial('bloom', '#ffe2a0', [[0, 0.65], [0.4, 0.22], [1, 0]]);
  s += `<ellipse cx="840" cy="520" rx="520" ry="330" fill="${bloom}">${pulse('opacity', '.7;1;.7', 4)}</ellipse>`;
  const big = [
    [690, 680, 170, 64, -30, HUES.violet],
    [995, 680, 190, 66, 28, HUES.gold],
    [620, 688, 110, 48, -42, HUES.cyan],
    [1065, 688, 120, 48, 42, HUES.emerald],
    [760, 670, 250, 84, -15, HUES.cyan],
    [920, 670, 270, 86, 14, HUES.rose],
    [840, 664, 370, 110, 0, HUES.gold],
  ];
  for (const [x, y, h, w, a, hue] of big) s += `<g transform="translate(${x} ${y}) rotate(${a})">${shard(h, w, hue)}</g>`;
  [[150, 100, HUES.violet], [430, 70, HUES.cyan], [1260, 80, HUES.rose], [1540, 110, HUES.gold], [300, 60, HUES.gold], [1400, 55, HUES.cyan]].forEach(([x, size, hue], i) => (s += cluster(D, x, floorY(x) + 16, size, hue, rnd, `dcl${i}`)));
  // loot heaped around the foot of the bloom
  const hues = Object.values(HUES);
  const loot = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI;
    const rad = 0.55 + rnd() * 0.45;
    loot.push([840 + Math.cos(a) * 470 * rad, 700 + Math.sin(a) * 120 * rad + rnd() * 20, i]);
  }
  loot.sort((p, q) => p[1] - q[1]);
  for (const [x, y, i] of loot) {
    const sc = 0.42 + ((y - 690) / 160) * 0.3;
    s += `<g transform="translate(${r0(x)} ${r0(y)}) scale(${r1(sc)}) rotate(${r0((rnd() - 0.5) * 50)})">${gem(D, hues[i % hues.length], 'loot', { still: true })}</g>`;
  }
  for (let i = 0; i < 18; i++) s += sparkle(360 + rnd() * 960, 300 + rnd() * 520, 0.8 + rnd() * 1.4, r1(2 + rnd() * 3), r1(-rnd() * 4), i % 3 ? '#fff6dc' : '#bdf3ff');
  s += motes(rng(`${id}-motes`), '#ffe6a6', 30, [200, 1480, 200, 900]);
  s += foreground(pal, rnd);
  s += lighting(D, pal, 1.05, { x: 840, y: 640 });
  s += hud({ floor: 'THE BOTTOM', of: pal.name, pal, oil: 0.95 });
  const halo = D.radial('titlehalo', pal.abyss, [[0, 0.75], [1, 0]]);
  s += `<ellipse cx="840" cy="200" rx="600" ry="150" fill="${halo}"/>`;
  s += TS.text('italic', title, { x: 840, y: 220, size: 120, anchor: 'middle', fill: '#fff6e6' });
  s += TS.text('mono', subtitle, { x: 840, y: 268, size: 19, tracking: 0.3, anchor: 'middle', fill: pal.accent });
  s += narration(say);
  return `${svgOpen(W, H, label)}<defs>${D.markup()}${TS.defs()}</defs>${s}</svg>\n`;
}
