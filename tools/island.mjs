// The hero picture of the profile README: a small floating island with a landmark for
// every project in Selected work, living through a whole day in DUR seconds: golden hour,
// dusk while the lights come on one by one, night, dawn and day.
//
// A README shows SVG through <img>, which runs SMIL and CSS animation but no scripts, so
// the whole day is declared up front. Shapes are solids in an isometric projection, lit
// by one sun and drawn back to front. Night is a multiply layer over the scene; whatever
// glows is drawn above it, masked where a nearer object stands in front.

import { measure, typesetter } from './type.mjs';
import { defs, mix, ramp, rng, shade } from './util.mjs';

export const IW = 1680;
export const IH = 1000;
const DUR = 36; // one day, in seconds
const U = 50; // pixels per world unit
const CS = Math.cos(Math.PI / 6);
const OX = 840;
const OY = 422;
const R = 7.2; // the island's radius
const LIP = 0.55; // grass and soil above the hanging rock
const DEPTH = 10.5; // how far the rock hangs below

const SITES = {
  hq: [-2.1, -2.3],
  hill: [0.9, -4.5],
  lighthouse: [5.2, -2.9],
  film: [4.2, 0.4],
  duet: [3.3, 3.4],
  nokia: [0.6, 4.9],
  paper: [-3.6, 2.5],
  pond: [-2.0, 4.4],
  plaza: [0.8, 0.6],
};
const HILL_H = 0.95;
const FALL_ANGLE = (112 * Math.PI) / 180; // where the stream leaves the island

// ---------------------------------------------------------------- projection and light

const f1 = (v) => Math.round(v * 10) / 10;
const f3 = (v) => Math.round(v * 1000) / 1000;
const P = (x, y, z = 0) => [OX + (x - y) * CS * U, OY + (x + y) * 0.5 * U - z * U];
const d2 = (pts, close = true) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}${close ? 'Z' : ''}`;
const dp = (pts) => d2(pts.map((p) => P(...p)));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
const mean = (pts) => [0, 1, 2].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
function normal(pts) {
  const n = [0, 0, 0];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  });
  return unit(n);
}
const VIEW = [1, 1, 1];
const LIGHT = unit([-0.3, 0.7, 1]);
const UP = [0, 0, 1];
const SPHERE = 1.2247 * U; // a sphere of radius 1 is drawn this many pixels wide

// Colour of a surface facing n: lit by the sun, with cool shadows and a warm bounce from
// the clouds below.
function lit(c, n) {
  const k = 0.52 + 0.5 * Math.max(0, dot(n, LIGHT)) + 0.16 * Math.max(0, -n[2]);
  const s = shade(c, k);
  return k < 0.8 ? mix(s, '#42518c', (0.8 - k) * 0.5) : mix(s, '#fff2d8', Math.min(0.2, (k - 0.8) * 0.3));
}

// Faces that meet other faces get an outline in their own colour, which hides the hairline
// seams anti-aliasing leaves between them. Foliage and rocks sit on grass and skip it.
let STROKE = true;
const facePath = (d, fill) => (STROKE ? `<path fill="${fill}" stroke="${fill}" d="${d}"/>` : `<path fill="${fill}" d="${d}"/>`);
function plain(fn) {
  STROKE = false;
  const out = fn();
  STROKE = true;
  return out;
}

// A convex solid: faces turned away from the viewer are dropped, the rest are lit.
function solid(faces, ctr) {
  let svg = '';
  const sil = [];
  const pts = [];
  for (const f of faces) {
    let n = normal(f.p);
    if (dot(n, sub(mean(f.p), ctr)) < 0) n = n.map((v) => -v);
    if (dot(n, VIEW) <= 1e-4) continue;
    const fill = f.flat ? f.c : lit(f.c, n);
    const scr = f.p.map((p) => P(...p));
    const d = d2(scr);
    svg += facePath(d, fill);
    sil.push(d);
    pts.push(...scr);
  }
  return { svg, sil, pts };
}

const pick = (c, rnd) => (Array.isArray(c) ? c[Math.floor(rnd() * c.length)] : c);

function box(x, y, z, w, d, h, c) {
  const top = typeof c === 'object' ? c.top : c;
  const side = typeof c === 'object' ? c.side : c;
  const v = (i, j, k) => [x + i * w, y + j * d, z + k * h];
  return solid(
    [
      { p: [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)], c: top },
      { p: [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)], c: side },
      { p: [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)], c: side },
      { p: [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)], c: side },
      { p: [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)], c: side },
    ],
    [x + w / 2, y + d / 2, z + h / 2],
  );
}

// A cylinder, a frustum (r2 < r) or a cone (r2 = 0) with n sides.
function frustum(cx, cy, z, r, h, n, c, r2 = r, rot = 0) {
  const top = typeof c === 'object' ? c.top : c;
  const side = typeof c === 'object' ? c.side : c;
  const ring = (rr, zz) =>
    Array.from({ length: n }, (_, i) => {
      const a = rot + (i / n) * 2 * Math.PI;
      return [cx + rr * Math.cos(a), cy + rr * Math.sin(a), zz];
    });
  const A = ring(r, z);
  const B = ring(r2, z + h);
  const faces = A.map((a, i) => ({ p: r2 > 0 ? [a, A[(i + 1) % n], B[(i + 1) % n], B[i]] : [a, A[(i + 1) % n], B[0]], c: side }));
  if (r2 > 0) faces.push({ p: B, c: top });
  return solid(faces, [cx, cy, z + h / 3]);
}

// A faceted ball, for tree crowns and rocks.
function ball(cx, cy, cz, r, c, rnd, { lat = 3, lon = 6, sz = 1, jit = 0.1 } = {}) {
  const rows = [];
  for (let i = 1; i < lat; i++) {
    const t = (i / lat) * Math.PI;
    rows.push(
      Array.from({ length: lon }, (_, j) => {
        const a = ((j + (i % 2) * 0.5) / lon) * 2 * Math.PI;
        const rr = r * Math.sin(t) * (1 + (rnd() - 0.5) * jit);
        return [cx + rr * Math.cos(a), cy + rr * Math.sin(a), cz + r * sz * Math.cos(t)];
      }),
    );
  }
  const top = [cx, cy, cz + r * sz];
  const bot = [cx, cy, cz - r * sz];
  const faces = [];
  const last = rows[rows.length - 1];
  for (let j = 0; j < lon; j++) {
    const k = (j + 1) % lon;
    faces.push({ p: [top, rows[0][j], rows[0][k]], c: pick(c, rnd) });
    faces.push({ p: [bot, last[k], last[j]], c: pick(c, rnd) });
    for (let i = 0; i < rows.length - 1; i++) {
      const A = rows[i];
      const B = rows[i + 1];
      const odd = i % 2 === 0;
      faces.push({ p: [A[j], B[odd ? j : k], A[k]], c: pick(c, rnd) });
      faces.push({ p: odd ? [A[k], B[j], B[k]] : [A[j], B[j], B[k]], c: pick(c, rnd) });
    }
  }
  return solid(faces, [cx, cy, cz]);
}

// A gable roof over a footprint, ridge along x.
function roof(x, y, z, w, d, h, c, wall, o = 0.12) {
  const a = [x - o, y - o, z];
  const b = [x + w + o, y - o, z];
  const cc = [x + w + o, y + d + o, z];
  const dd = [x - o, y + d + o, z];
  const r1 = [x - o, y + d / 2, z + h];
  const r2 = [x + w + o, y + d / 2, z + h];
  return solid(
    [
      { p: [a, b, r2, r1], c },
      { p: [dd, cc, r2, r1], c },
      { p: [b, cc, r2], c: wall },
      { p: [a, dd, r1], c: wall },
    ],
    [x + w / 2, y + d / 2, z + h / 3],
  );
}

// Draws content onto a wall: local u runs along the wall to the right, w runs down from
// the wall's top edge, both in world units. 'y' walls face +y, 'x' walls face +x.
function onWall(axis, x, y, ztop, content) {
  const [e, f] = P(x, y, ztop);
  const m = axis === 'y' ? [CS * U, 0.5 * U, 0, U] : [CS * U, -0.5 * U, 0, U];
  return `<g transform="matrix(${m.map(f3).join(' ')} ${f1(e)} ${f1(f)})">${content}</g>`;
}
const wallQuad = (axis, x, y, ztop, u0, u1, w0, w1) =>
  axis === 'y'
    ? [[x + u0, y, ztop - w0], [x + u1, y, ztop - w0], [x + u1, y, ztop - w1], [x + u0, y, ztop - w1]]
    : [[x, y - u0, ztop - w0], [x, y - u1, ztop - w0], [x, y - u1, ztop - w1], [x, y - u0, ztop - w1]];

// ---------------------------------------------------------------- the day

const KT = '0;.1;.2;.55;.65;.76;.9;1';
const tl = (attr, vals) => `<animate attributeName="${attr}" values="${vals.join(';')}" keyTimes="${KT}" dur="${DUR}s" repeatCount="indefinite"/>`;
//               gold  dusk night night dawn  day  day  gold
const NIGHT = [0, 0.5, 1, 1, 0.3, 0, 0, 0];
const WARM = [0.42, 0.45, 0.12, 0, 0.3, 0, 0.06, 0.42];
const DAY = [0.45, 0.1, 0, 0, 0.25, 1, 1, 0.45];
const INK = ['#2b2420', '#f3e9dc', '#f3e9dc', '#f3e9dc', '#2b2420', '#2b2420', '#2b2420', '#2b2420'];

// Each light switches on at its own moment in the dusk and off at dawn.
function switchOn(rnd) {
  const on = 0.08 + rnd() * 0.1;
  const off = 0.58 + rnd() * 0.07;
  return `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;${f3(on)};${f3(on + 0.012)};${f3(off)};${f3(off + 0.02)};1" dur="${DUR}s" repeatCount="indefinite"/>`;
}
const loop = (attr, values, dur, begin = 0, extra = '') =>
  `<animate attributeName="${attr}" values="${values}" dur="${dur}s" begin="${f3(begin)}s" repeatCount="indefinite"${extra}/>`;

// ---------------------------------------------------------------- the island

const wob = (a) => 1 + 0.07 * Math.sin(3 * a + 0.8) + 0.05 * Math.sin(5 * a + 2.1) + 0.025 * Math.sin(9 * a + 0.3);
const rimR = (a) => R * wob(a);

// Triangulates the band between two closed rings of points, both starting near angle 0.
function zip(A, B) {
  const out = [];
  let i = 0;
  let j = 0;
  while (i < A.length || j < B.length) {
    if (j >= B.length || (i < A.length && (i + 1) / A.length < (j + 1) / B.length)) {
      out.push([A[i % A.length], A[(i + 1) % A.length], B[j % B.length]]);
      i++;
    } else {
      out.push([A[i % A.length], B[(j + 1) % B.length], B[j % B.length]]);
      j++;
    }
  }
  return out;
}

const GRASS = ['#7db158', '#90c162', '#a6cf6b', '#b9d877'];
const ROCK = ['#9b6446', '#ae775a', '#a07088', '#6e5b8e'];

function terrain(rnd) {
  const FR = [1, 0.85, 0.69, 0.53, 0.37, 0.21];
  const N = [72, 60, 48, 36, 24, 12];
  const bump = (x, y) => 0.07 * Math.sin(0.7 * x + 0.4) * Math.cos(0.6 * y - 0.3);
  const rings = FR.map((f, k) =>
    Array.from({ length: N[k] }, (_, i) => {
      const a = ((i + (k ? (rnd() - 0.5) * 0.5 : 0)) / N[k]) * 2 * Math.PI;
      const r = rimR(a) * f * (k ? 1 + (rnd() - 0.5) * 0.05 : 1);
      const x = r * Math.cos(a);
      const y = r * Math.sin(a);
      return [x, y, k ? bump(x, y) + (rnd() - 0.5) * 0.04 : 0];
    }),
  );
  const rim = rings[0];

  // the hanging rock: rings shrinking down to a point
  const rows = [rim.map(([x, y]) => [x, y, -LIP])];
  const UN = [44, 30, 20, 12, 6];
  UN.forEach((n, k) => {
    const t = (k + 1) / (UN.length + 1);
    const s = Math.pow(1 - t, 0.95);
    rows.push(
      Array.from({ length: n }, (_, i) => {
        const a = ((i + (rnd() - 0.5) * 0.6) / n) * 2 * Math.PI;
        const r = rimR(a) * s * (1 + (rnd() - 0.5) * 0.18);
        return [r * Math.cos(a) + t * 0.4, r * Math.sin(a) + t * 0.2, -LIP - DEPTH * Math.pow(t, 1.1) + (rnd() - 0.5) * 0.3];
      }),
    );
  });
  const tip = [0.45, 0.25, -LIP - DEPTH];
  const under = [];
  for (let k = 0; k < rows.length - 1; k++) under.push(...zip(rows[k], rows[k + 1]));
  const lastRow = rows[rows.length - 1];
  lastRow.forEach((p, i) => under.push([p, lastRow[(i + 1) % lastRow.length], tip]));
  const rock = under
    .map((tri) => {
      const m = mean(tri);
      const t = (-m[2] - LIP) / DEPTH;
      let n = normal(tri);
      if (dot(n, sub(m, [t * 0.4, t * 0.2, m[2]])) < 0) n = n.map((v) => -v);
      return { tri, m, n, t };
    })
    .filter((f) => dot(f.n, VIEW) > 0)
    .sort((a, b) => a.m[0] + a.m[1] + a.m[2] - (b.m[0] + b.m[1] + b.m[2]))
    .map((f) => facePath(dp(f.tri), lit(ramp(ROCK, f.t + (rnd() - 0.5) * 0.12), f.n)))
    .join('');

  // the lip: a band of turf and a band of soil all round the edge
  let lip = '';
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length];
    const n = unit([b[1] - a[1], -(b[0] - a[0]), 0]);
    if (dot(n, VIEW) <= 0) return;
    const at = (p, z) => [p[0], p[1], z];
    lip += facePath(dp([at(a, 0), at(b, 0), at(b, -0.14), at(a, -0.14)]), lit('#73a752', n));
    lip += facePath(dp([at(a, -0.14), at(b, -0.14), at(b, -LIP), at(a, -LIP)]), lit(mix('#a06a48', '#8a5a3e', rnd()), n));
  });

  // the grass
  const tris = [];
  for (let k = 0; k < rings.length - 1; k++) tris.push(...zip(rings[k], rings[k + 1]));
  const inner = rings[rings.length - 1];
  const c0 = [0, 0, bump(0, 0)];
  inner.forEach((p, i) => tris.push([p, inner[(i + 1) % inner.length], c0]));
  const grass = tris
    .map((tri) => {
      const m = mean(tri);
      let n = normal(tri);
      if (n[2] < 0) n = n.map((v) => -v);
      const noise = 0.5 + 0.25 * Math.sin(0.55 * m[0] + 1.3) + 0.25 * Math.cos(0.45 * m[1] - 0.7);
      const edge = Math.hypot(m[0], m[1]) / rimR(Math.atan2(m[1], m[0]));
      const c = mix(ramp(GRASS, noise + (rnd() - 0.5) * 0.14), '#6f9f4f', Math.max(0, edge - 0.86) * 2.2);
      return `<path fill="${lit(c, n)}" d="${dp(tri)}"/>`;
    })
    .join('');
  const base = `<path fill="${lit('#93c463', UP)}" d="${dp(rim)}"/>`;

  return { rock, lip, grass: base + grass, rim, rows };
}

// Vines hanging over the front edge.
function vines(rim, rnd) {
  let s = '';
  rim.forEach((p, i) => {
    const a = Math.atan2(p[1], p[0]);
    if (a < 0.15 || a > 2.05 || Math.abs(a - FALL_ANGLE) < 0.12 || rnd() < 0.55) return;
    const [x, y] = P(p[0], p[1], -0.12);
    const len = 22 + rnd() * 52;
    const bend = (rnd() - 0.5) * 10;
    let leaves = '';
    for (let k = 1; k <= 3; k++) {
      const t = k / 3.4;
      leaves += `<ellipse cx="${f1(x + bend * t * t + (k % 2 ? 3 : -3))}" cy="${f1(y + len * t)}" rx="3.4" ry="2" fill="#5d9447" transform="rotate(${k % 2 ? 30 : -30} ${f1(x + bend * t * t)} ${f1(y + len * t)})"/>`;
    }
    s += `<g><animateTransform attributeName="transform" type="rotate" values="-3 ${f1(x)} ${f1(y)};3 ${f1(x)} ${f1(y)};-3 ${f1(x)} ${f1(y)}" dur="${f1(5 + rnd() * 3)}s" begin="-${f1(rnd() * 5)}s" repeatCount="indefinite"/>
<path d="M${f1(x)} ${f1(y)}Q${f1(x + bend)} ${f1(y + len * 0.5)} ${f1(x + bend * 0.6)} ${f1(y + len)}" fill="none" stroke="#4a7a3a" stroke-width="1.6"/>${leaves}</g>`;
  });
  return s;
}

// ---------------------------------------------------------------- ground: paths, plaza, pond

const PATHS = [
  [SITES.plaza, [-0.4, -0.5], [-1.15, -1.15]],
  [SITES.plaza, [1.15, -1.0], [0.95, -2.3]],
  [SITES.plaza, [2.7, -0.9], [4.45, -2.25]],
  [SITES.plaza, [2.6, 1.25], [3.7, 1.2]],
  [SITES.plaza, [2.0, 2.2], [2.85, 2.95]],
  [SITES.plaza, [0.75, 2.6], [0.62, 4.05]],
  [SITES.plaza, [-1.0, 1.75], [-2.95, 3.35]],
];

function ribbon(pts, w, z = 0.02) {
  const L = [];
  const Rt = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const l = Math.hypot(dx, dy);
    dx /= l;
    dy /= l;
    L.push([p[0] - dy * (w / 2), p[1] + dx * (w / 2), z]);
    Rt.push([p[0] + dy * (w / 2), p[1] - dx * (w / 2), z]);
  });
  return [...L, ...Rt.reverse()];
}
const disk = (x, y, r, n = 20, z = 0.02, k = [1, 1]) =>
  Array.from({ length: n }, (_, i) => [x + r * k[0] * Math.cos((i / n) * 2 * Math.PI), y + r * k[1] * Math.sin((i / n) * 2 * Math.PI), z]);

function distToPaths(x, y) {
  let best = 1e9;
  for (const path of PATHS) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, ay] = path[i];
      const [bx, by] = path[i + 1];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      best = Math.min(best, Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))));
    }
  }
  return best;
}

function ground(D, rnd) {
  const sand = lit('#ecdcbb', UP);
  const edge = lit('#cdb791', UP);
  let s = '';
  for (const p of PATHS) s += `<path fill="${edge}" d="${dp(ribbon(p, 0.56))}"/>`;
  for (const p of PATHS) for (const end of [p[p.length - 1]]) s += `<path fill="${edge}" d="${dp(disk(end[0], end[1], 0.28, 12))}"/>`;
  for (const p of PATHS) s += `<path fill="${sand}" d="${dp(ribbon(p, 0.42))}"/>`;
  for (const p of PATHS) for (const end of [p[p.length - 1]]) s += `<path fill="${sand}" d="${dp(disk(end[0], end[1], 0.21, 12))}"/>`;
  const [px, py] = SITES.plaza;
  s += `<path fill="${edge}" d="${dp(disk(px, py, 1.4, 28))}"/><path fill="${sand}" d="${dp(disk(px, py, 1.28, 28))}"/>`;
  s += `<path fill="none" stroke="${edge}" stroke-width="2" d="${dp(disk(px, py, 0.95, 28))}"/>`;

  // the pond, and the stream that runs off the edge
  const [wx, wy] = SITES.pond;
  const fall = [rimR(FALL_ANGLE) * Math.cos(FALL_ANGLE), rimR(FALL_ANGLE) * Math.sin(FALL_ANGLE)];
  const stream = [[wx - 0.1, wy + 0.6], [wx - 0.35, wy + 1.35], fall];
  const water = D.url('water', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fdbe6"/><stop offset="1" stop-color="#3f97bd"/></linearGradient>`);
  s += `<path fill="${lit('#d9c69a', UP)}" d="${dp(ribbon(stream, 0.5))}"/>`;
  s += `<path fill="${lit('#e3d2a8', UP)}" d="${dp(disk(wx, wy, 1.12, 24, 0.02, [1.15, 0.92]))}"/>`;
  s += `<path fill="#5fb8d0" d="${dp(ribbon(stream, 0.34, 0.03))}"/>`;
  s += `<path fill="${water}" d="${dp(disk(wx, wy, 0.95, 24, 0.03, [1.15, 0.92]))}"/>`;
  for (let i = 0; i < 4; i++) {
    const [x, y] = P(wx + (rnd() - 0.5) * 1.1, wy + (rnd() - 0.5) * 0.9, 0.03);
    s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="9" ry="2.4" fill="#e9fbff" opacity="0">${loop('opacity', '0;.8;0', 3 + rnd() * 2, -rnd() * 4)}</ellipse>`;
  }
  for (const [dx, dy] of [[-0.5, 0.2], [0.35, -0.35], [0.1, 0.45]]) {
    const [x, y] = P(wx + dx, wy + dy, 0.04);
    s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="7" ry="4" fill="#6aa84f"/><ellipse cx="${f1(x + 2)}" cy="${f1(y - 1)}" rx="2" ry="1.4" fill="#f7c8d8"/>`;
  }
  // flowers in the grass
  const FL = ['#ffffff', '#ffd9e4', '#ffe9a6', '#f4a6c0', '#cfd9ff'];
  for (let i = 0; i < 90; i++) {
    const a = rnd() * 2 * Math.PI;
    const r = Math.sqrt(rnd()) * rimR(a) * 0.9;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (distToPaths(x, y) < 0.4 || Math.hypot(x - wx, y - wy) < 1.4 || Math.hypot(x - px, y - py) < 1.6) continue;
    const [sx, sy] = P(x, y, 0.05);
    s += `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(1.6 + rnd() * 1.4)}" fill="${pick(FL, rnd)}"/>`;
  }
  return { svg: s, fall };
}

// The waterfall, in screen space, from the lip down into the clouds.
function waterfall(D, fall, rnd) {
  const [x, y] = P(fall[0], fall[1], 0);
  const bottom = 930;
  const sheet = D.url('fall', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fe0ee" stop-opacity=".95"/><stop offset=".6" stop-color="#d7f4fa" stop-opacity=".75"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`);
  let s = `<path d="M${f1(x - 10)} ${f1(y - 2)}L${f1(x + 9)} ${f1(y + 3)}L${f1(x + 16)} ${bottom}L${f1(x - 18)} ${bottom}Z" fill="${sheet}"/>`;
  for (let i = 0; i < 6; i++) {
    const xx = x - 8 + i * 3.2 + (rnd() - 0.5) * 2;
    const dash = 26 + rnd() * 30;
    s += `<path d="M${f1(xx)} ${f1(y)}L${f1(xx + (xx - x) * 0.8)} ${bottom - 30}" stroke="#ffffff" stroke-opacity=".75" stroke-width="${f1(1.4 + rnd() * 1.6)}" stroke-dasharray="${f1(dash)} ${f1(dash * 1.6)}" fill="none">${loop('stroke-dashoffset', `0;${-f1(dash * 2.6)}`, f1(0.7 + rnd() * 0.5))}</path>`;
  }
  s += `<ellipse cx="${f1(x)}" cy="${f1(y + 1)}" rx="12" ry="4" fill="#ffffff" opacity=".9"/>`;
  const mist = D.radial('mist', '#ffffff', [[0, 0.85], [1, 0]]);
  for (let i = 0; i < 3; i++) {
    s += `<ellipse cx="${f1(x + (i - 1) * 26)}" cy="${bottom - 20}" rx="70" ry="34" fill="${mist}">${loop('ry', '28;40;28', 3 + i, -i)}</ellipse>`;
  }
  return { svg: s, x, y, bottom };
}

// ---------------------------------------------------------------- things on the island

function thing(depth) {
  return { depth, svg: '', sil: [], box: [1e9, 1e9, -1e9, -1e9], lights: '', lbox: [1e9, 1e9, -1e9, -1e9], air: '' };
}
const grow = (b, x, y, m = 0) => {
  b[0] = Math.min(b[0], x - m);
  b[1] = Math.min(b[1], y - m);
  b[2] = Math.max(b[2], x + m);
  b[3] = Math.max(b[3], y + m);
};
function add(o, s) {
  o.svg += s.svg;
  o.sil.push(...s.sil);
  s.pts.forEach(([x, y]) => grow(o.box, x, y));
  return o;
}
function glow(o, svg, x, y, r) {
  o.lights += svg;
  grow(o.lbox, x, y, r);
}
const circleSil = (x, y, r) => d2(Array.from({ length: 12 }, (_, i) => [x + r * Math.cos((i / 12) * 2 * Math.PI), y + r * Math.sin((i / 12) * 2 * Math.PI)]));

function lampGlow(D, x, y, rnd, color = '#ffc978', r = 46) {
  const g = D.radial(`lamp-${color.slice(1)}`, color, [[0, 0.55], [0.35, 0.18], [1, 0]]);
  return `<g opacity="0">${switchOn(rnd)}<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${g}"/><circle cx="${f1(x)}" cy="${f1(y)}" r="3.4" fill="#fff4d6"/></g>`;
}

function lampPost(D, x, y, rnd) {
  const o = thing(x + y);
  add(o, frustum(x, y, 0, 0.045, 1.1, 5, '#3d3b44', 0.035));
  add(o, box(x - 0.07, y - 0.07, 1.1, 0.14, 0.14, 0.14, { top: '#3d3b44', side: '#f6e7c4' }));
  const [lx, ly] = P(x, y, 1.17);
  glow(o, lampGlow(D, lx, ly, rnd), lx, ly, 46);
  return o;
}

function roundTree(x, y, s, c, rnd) {
  const o = thing(x + y);
  plain(() => add(o, frustum(x, y, 0, 0.08 * s, 0.55 * s, 5, '#8a5a3c', 0.055 * s)));
  plain(() => add(o, ball(x, y, 0.95 * s, 0.55 * s, c, rnd, { sz: 1.05 })));
  return sway(o, x, y, rnd);
}
function pine(x, y, s, c, rnd) {
  const o = thing(x + y);
  plain(() => {
    add(o, frustum(x, y, 0, 0.07 * s, 0.3 * s, 5, '#7a4f35'));
    add(o, frustum(x, y, 0.22 * s, 0.5 * s, 0.85 * s, 7, c, 0, rnd() * 6));
    add(o, frustum(x, y, 0.72 * s, 0.37 * s, 0.8 * s, 7, c, 0, rnd() * 6));
  });
  return sway(o, x, y, rnd);
}
function sway(o, x, y, rnd) {
  const [bx, by] = P(x, y, 0);
  const a = f1(0.8 + rnd() * 0.8);
  o.svg = `<g><animateTransform attributeName="transform" type="rotate" values="-${a} ${f1(bx)} ${f1(by)};${a} ${f1(bx)} ${f1(by)};-${a} ${f1(bx)} ${f1(by)}" dur="${f1(4 + rnd() * 3)}s" begin="-${f1(rnd() * 6)}s" repeatCount="indefinite"/>${o.svg}</g>`;
  return o;
}

// GRAPHIQ Studio: a white block with glass floors and the GRAPHIQ ball on the roof.
function studio(D, rnd) {
  const [cx, cy] = SITES.hq;
  const o = thing(cx + cy);
  const x0 = cx - 1.1;
  const y0 = cy - 1.1;
  add(o, box(x0, y0, 0, 2.2, 2.2, 0.28, { top: '#e7dccb', side: '#d6c7b1' }));
  add(o, box(x0 + 0.2, y0 + 0.2, 0.28, 1.8, 1.8, 2.35, { top: '#f5efe7', side: '#f2ece3' }));
  const top = 2.63;
  for (const axis of ['x', 'y']) {
    const wx = axis === 'y' ? x0 + 0.2 : x0 + 2.005;
    const wy = axis === 'y' ? y0 + 2.005 : y0 + 2.0;
    const n = axis === 'y' ? [0, 1, 0] : [1, 0, 0];
    for (let i = 0; i < 3; i++) {
      const w0 = 0.32 + i * 0.72;
      const q = wallQuad(axis, wx, wy, top, 0.14, 1.66, w0, w0 + 0.44);
      o.svg += `<path fill="${lit('#41698a', n)}" d="${dp(q)}"/>`;
      const sheen = wallQuad(axis, wx, wy, top, 0.14, 0.7, w0, w0 + 0.44);
      o.svg += `<path fill="#ffffff" opacity=".12" d="${dp(sheen)}"/>`;
      for (let k = 1; k < 6; k++) {
        const u = 0.14 + (k * 1.52) / 6;
        o.svg += `<path fill="${lit('#efe8de', n)}" d="${dp(wallQuad(axis, wx, wy, top, u - 0.015, u + 0.015, w0, w0 + 0.44))}"/>`;
      }
      const [lx, ly] = P(...mean(q));
      glow(o, `<path fill="#ffd994" opacity="0" d="${dp(q)}">${switchOn(rnd)}</path>`, lx, ly, 60);
    }
  }
  add(o, box(x0 + 0.15, y0 + 0.15, 2.63, 1.9, 1.9, 0.09, { top: '#ede6dc', side: '#e4dccf' }));
  add(o, box(cx - 0.45, cy - 0.45, 2.72, 0.9, 0.9, 0.45, { top: '#f5efe7', side: '#ece4d8' }));
  add(o, frustum(cx, cy, 3.17, 0.18, 0.12, 8, '#d9d1c5'));
  // the ball
  const [bx, by] = P(cx, cy, 3.29 + 0.5);
  const br = 0.5 * SPHERE;
  const orb = D.url('orb', `<radialGradient id="ID" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".2" stop-color="#ffd9f2">${loop('stop-color', '#ffd9f2;#c8fff1;#ffe6b5;#ffd9f2', 9)}</stop><stop offset=".6" stop-color="#9d8cff">${loop('stop-color', '#9d8cff;#5fc8ff;#ff8fc8;#9d8cff', 9)}</stop><stop offset="1" stop-color="#3a3f99"/></radialGradient>`);
  const ballSvg = `<circle cx="${f1(bx)}" cy="${f1(by)}" r="${f1(br)}" fill="${orb}"/><ellipse cx="${f1(bx - br * 0.32)}" cy="${f1(by - br * 0.4)}" rx="${f1(br * 0.26)}" ry="${f1(br * 0.16)}" fill="#ffffff" opacity=".75" transform="rotate(-30 ${f1(bx - br * 0.32)} ${f1(by - br * 0.4)})"/>`;
  o.svg += ballSvg;
  o.sil.push(circleSil(bx, by, br));
  grow(o.box, bx, by, br);
  const halo = D.radial('orb-halo', '#c9a6ff', [[0, 0.6], [0.4, 0.2], [1, 0]]);
  glow(o, `<g opacity="0">${tl('opacity', NIGHT)}<circle cx="${f1(bx)}" cy="${f1(by)}" r="110" fill="${halo}"/>${ballSvg}</g>`, bx, by, 110);
  o.anchor = [bx, by - br];
  return o;
}

// travel-radar: a station on the hill with a turning dish and radar pings.
function radar(D, rnd) {
  const [hx, hy] = SITES.hill;
  const z = HILL_H;
  const o = thing(hx + hy + 1.5);
  add(o, box(hx - 0.85, hy - 0.2, z, 0.95, 0.85, 0.55, { top: '#eceee8', side: '#e9ebe4' }));
  const q = wallQuad('y', hx - 0.85, hy + 0.651, z + 0.55, 0.15, 0.8, 0.16, 0.34);
  o.svg += `<path fill="${lit('#3f6a84', [0, 1, 0])}" d="${dp(q)}"/>`;
  const [qx, qy] = P(...mean(q));
  glow(o, `<path fill="#ffd994" opacity="0" d="${dp(q)}">${switchOn(rnd)}</path>`, qx, qy, 30);
  add(o, box(hx - 0.85, hy - 0.2, z + 0.55, 0.95, 0.85, 0.06, '#7ee08f'));
  const mx = hx + 0.5;
  const my = hy + 0.15;
  add(o, frustum(mx, my, z, 0.08, 1.3, 6, '#d8d2c8', 0.05));
  const [dx, dy] = P(mx, my, z + 1.42);
  o.svg += `<g transform="translate(${f1(dx)} ${f1(dy)}) rotate(-28)"><g><animateTransform attributeName="transform" type="scale" values="1 1;.14 1;1 1" dur="6s" repeatCount="indefinite"/>
<ellipse rx="42" ry="21" fill="#f4f2ec" stroke="#bfb8ac" stroke-width="2.5"/><ellipse cx="3" cy="3" rx="31" ry="14" fill="#d6d0c6"/><path d="M0 0L-3 -28" stroke="#a49d91" stroke-width="3"/><circle cx="-3" cy="-29" r="4" fill="#a49d91"/></g></g>`;
  grow(o.box, dx, dy, 44);
  o.sil.push(d2([[dx - 40, dy - 30], [dx + 40, dy - 30], [dx + 40, dy + 22], [dx - 40, dy + 22]]));
  const red = D.radial('beacon', '#ff6a5a', [[0, 0.8], [1, 0]]);
  o.svg += `<circle cx="${f1(dx - 13)}" cy="${f1(dy - 26)}" r="2.8" fill="#ff6a5a">${loop('opacity', '1;0;0;1', 1.6)}</circle>`;
  glow(o, `<g>${loop('opacity', '1;0;0;1', 1.6)}<circle cx="${f1(dx - 13)}" cy="${f1(dy - 26)}" r="14" fill="${red}"/><circle cx="${f1(dx - 13)}" cy="${f1(dy - 26)}" r="2.8" fill="#ff8a7a"/></g>`, dx - 13, dy - 26, 14);
  // pings across the hill top
  const [px, py] = P(hx - 0.3, hy + 0.3, z);
  let pings = '';
  for (let i = 0; i < 2; i++) {
    pings += `<ellipse cx="${f1(px)}" cy="${f1(py)}" rx="6" ry="3.5" fill="none" stroke="#7ee08f" stroke-width="2.5" opacity="0">${loop('rx', '6;120', 4, i * 2)}${loop('ry', '3.5;69', 4, i * 2)}${loop('opacity', '.95;0', 4, i * 2)}</ellipse>`;
  }
  o.svg += pings;
  o.anchor = [dx, dy - 28];
  return o;
}

// pocket4-luts: a lighthouse whose beam sweeps through colour grades at night.
function lighthouse(D, rnd) {
  const [lx, ly] = SITES.lighthouse;
  const o = thing(lx + ly);
  add(o, ball(lx, ly, 0.12, 0.9, ['#a88f7b', '#b59c87', '#9a836f'], rnd, { lat: 3, lon: 7, sz: 0.42 }));
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const z = 0.38 + i * 0.4;
    const r = 0.46 - i * 0.022;
    add(o, frustum(lx, ly, z, r, 0.4, 12, i % 2 ? '#d0604a' : '#f6f1e9', r - 0.022));
  }
  const zg = 0.38 + segs * 0.4;
  add(o, frustum(lx, ly, zg, 0.47, 0.07, 12, '#3a3742'));
  add(o, frustum(lx, ly, zg + 0.07, 0.25, 0.4, 8, { top: '#3a3742', side: '#bfe3ea' }));
  add(o, frustum(lx, ly, zg + 0.47, 0.34, 0.36, 10, '#d0604a', 0));
  const [bx, by] = P(lx, ly, zg + 0.27);
  const warm = D.radial('lantern', '#fff0c2', [[0, 0.9], [0.3, 0.35], [1, 0]]);
  const beam = D.url('beam', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4fd6c8" stop-opacity=".7">${loop('stop-color', '#4fd6c8;#ffb35c;#f2a0b8;#b79bff;#4fd6c8', 14)}</stop><stop offset="1" stop-color="#4fd6c8" stop-opacity="0">${loop('stop-color', '#4fd6c8;#ffb35c;#f2a0b8;#b79bff;#4fd6c8', 14)}</stop></linearGradient>`);
  // the beam is light in open air, so nothing needs to cover it
  o.air = `<g opacity="0">${tl('opacity', NIGHT)}<g transform="translate(${f1(bx)} ${f1(by)}) scale(1 .58)"><g><animateTransform attributeName="transform" type="rotate" values="0;360" dur="7s" repeatCount="indefinite"/><path d="M0 -7L820 -110L820 110L0 7Z" fill="${beam}"/></g></g></g>`;
  glow(o, `<g opacity="0">${tl('opacity', NIGHT)}<circle cx="${f1(bx)}" cy="${f1(by)}" r="60" fill="${warm}"/><circle cx="${f1(bx)}" cy="${f1(by)}" r="5" fill="#fffbe9"/></g>`, bx, by, 60);
  o.anchor = [bx, by - 0.65 * U];
  return o;
}

// claude-film-skills: an open-air cinema screen with a reel of frames running.
function cinema(D, rnd) {
  const [fx, fy] = SITES.film;
  const o = thing(fx + fy);
  const x0 = fx - 1.15;
  add(o, box(x0, fy - 0.06, 0, 0.12, 0.12, 2.05, '#4a4552'));
  add(o, box(x0 + 2.18, fy - 0.06, 0, 0.12, 0.12, 2.05, '#4a4552'));
  add(o, box(x0, fy, 0.6, 2.3, 0.1, 1.4, '#38343f'));
  const PAL = [['#2b1f4a', '#b79bff'], ['#3a1f1a', '#ffb35c'], ['#12313a', '#4fd6c8'], ['#2a1a2e', '#f2a0b8']];
  let frames = '';
  for (let i = 0; i < 8; i++) {
    const [bg, fg] = PAL[i % 4];
    const u = i * 0.7;
    frames += `<rect x="${f3(u)}" y=".18" width=".64" height=".84" fill="${bg}"/><circle cx="${f3(u + 0.22 + (i % 3) * 0.08)}" cy="${f3(0.48 - (i % 2) * 0.08)}" r="${f3(0.12 + (i % 3) * 0.03)}" fill="${fg}"/><path d="M${f3(u)} 1.02L${f3(u + 0.24)} .78L${f3(u + 0.42)} .9L${f3(u + 0.64)} .7V1.02Z" fill="${fg}" opacity=".5"/>`;
  }
  let holes = '';
  for (let i = 0; i < 16; i++) holes += `<rect x="${f3(0.05 + i * 0.35)}" y=".05" width=".16" height=".08" fill="#120f14"/><rect x="${f3(0.05 + i * 0.35)}" y="1.07" width=".16" height=".08" fill="#120f14"/>`;
  const content = (clip) => `<clipPath id="${clip}"><rect x=".07" y=".08" width="2.16" height="1.24"/></clipPath><rect x=".07" y=".08" width="2.16" height="1.24" fill="#efe6d6"/>
<g clip-path="url(#${clip})"><g transform="translate(0 .1)"><g>${`<animateTransform attributeName="transform" type="translate" values="0 0;-2.8 0" dur="7s" repeatCount="indefinite"/>`}<rect x="-.1" y="0" width="6" height="1.2" fill="#e9dfcf"/>${holes}${frames}</g></g></g>`;
  const screen = (id) => onWall('y', x0, fy + 0.101, 2.0, content(id));
  const corners = wallQuad('y', x0, fy + 0.101, 2.0, 0, 2.3, 0, 1.4).map((p) => P(...p));
  corners.forEach(([x, y]) => grow(o.lbox, x, y, 4));
  o.svg += screen('cine-a');
  o.lights += `<g opacity="0">${tl('opacity', NIGHT)}${screen('cine-b')}</g>`;
  const [gx, gy] = P(fx, fy + 1.4, 0);
  const pool = D.radial('cine-pool', '#b79bff', [[0, 0.45], [1, 0]]);
  glow(o, `<ellipse cx="${f1(gx)}" cy="${f1(gy)}" rx="150" ry="70" fill="${pool}" opacity="0">${tl('opacity', NIGHT)}</ellipse>`, gx, gy, 150);
  o.anchor = P(x0 + 2.3, fy, 2.05);
  return o;
}

// duet: two people on a bench, talking over each other.
function figure(x, y, shirt, skin, sit = false) {
  const h = sit ? 17 : 24;
  return `<path d="M${f1(x - 6)} ${f1(y)}V${f1(y - h + 6)}a6 6 0 0 1 12 0V${f1(y)}Z" fill="${shirt}"/><circle cx="${f1(x)}" cy="${f1(y - h - 3)}" r="6.2" fill="${skin}"/>`;
}
function duet(D, rnd) {
  const [dx, dy] = SITES.duet;
  const o = thing(dx + dy);
  add(o, box(dx - 0.5, dy - 0.1, 0, 0.06, 0.2, 0.2, '#5a463a'));
  add(o, box(dx + 0.44, dy - 0.1, 0, 0.06, 0.2, 0.2, '#5a463a'));
  add(o, box(dx - 0.55, dy - 0.17, 0.2, 1.1, 0.05, 0.36, '#a8754a'));
  add(o, box(dx - 0.55, dy - 0.12, 0.2, 1.1, 0.3, 0.06, '#b98455'));
  const people = [
    [dx - 0.25, '#4fd6c8', '#e8b896', 0],
    [dx + 0.27, '#ffb35c', '#c98d6a', 2],
  ];
  for (const [x, shirt, skin] of people) {
    const [sx, sy] = P(x, dy + 0.05, 0.26);
    o.svg += figure(sx, sy, shirt, skin, true);
    grow(o.box, sx, sy - 30, 8);
  }
  let rings = '';
  for (const [x, col, , begin] of people) {
    const [sx, sy] = P(x, dy + 0.05, 0.26);
    for (let k = 0; k < 2; k++) {
      rings += `<ellipse cx="${f1(sx)}" cy="${f1(sy - 18)}" rx="4" ry="3" fill="none" stroke="${col}" stroke-width="2.4" opacity="0">${loop('rx', '6;46', 2, begin + k * 0.5)}${loop('ry', '4;30', 2, begin + k * 0.5)}${loop('opacity', '.9;0', 2, begin + k * 0.5)}</ellipse>`;
    }
  }
  // each speaks for two seconds of every four, over the other
  o.svg += rings;
  const post = lampPost(D, dx - 0.95, dy + 0.3, rnd);
  o.svg = post.svg + o.svg;
  o.sil.push(...post.sil);
  o.lights += post.lights;
  o.lbox = post.lbox;
  grow(o.box, ...P(dx, dy, 0));
  o.anchor = P(dx, dy, 0.95);
  return o;
}

// nokify: a giant phone on a plinth, its screen playing a ringtone.
function nokia(D, rnd) {
  const [nx, ny] = SITES.nokia;
  const o = thing(nx + ny);
  add(o, box(nx - 0.55, ny - 0.36, 0, 1.1, 0.72, 0.2, { top: '#e4d8c6', side: '#cfc1ab' }));
  add(o, box(nx - 0.45, ny - 0.18, 0.2, 0.9, 0.36, 2.1, { top: '#3a4842', side: '#2f3a35' }));
  const fy = ny + 0.181;
  const fit = (c) => onWall('y', nx - 0.45, fy, 2.3, `<g transform="scale(1.125 1.1667)">${c}</g>`);
  let keys = '';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) keys += `<rect x="${f3(0.16 + c * 0.17)}" y="${f3(1.05 + r * 0.15)}" width=".13" height=".09" rx=".03" fill="#6d7a73"/>`;
  o.svg += fit(`<rect x=".08" y=".2" width=".64" height=".6" rx=".05" fill="#1b221e"/><rect x=".3" y=".08" width=".2" height=".04" rx=".02" fill="#1b221e"/><rect x=".24" y=".88" width=".32" height=".1" rx=".05" fill="#56635c"/>${keys}`);
  const seq = [3, 5, 4, 6, 2, 5, 7, 4, 3, 6, 5, 2];
  let notes = '';
  seq.forEach((n, i) => {
    notes += `<rect x="${f3(0.16 + i * 0.1)}" y="${f3(0.68 - n * 0.055)}" width=".065" height=".03" fill="#24331a"/>`;
  });
  const lcd = (id) => `<clipPath id="${id}"><rect x=".12" y=".24" width=".56" height=".52"/></clipPath><rect x=".12" y=".24" width=".56" height=".52" fill="#b6e36a"/>
<g clip-path="url(#${id})"><g><animateTransform attributeName="transform" type="translate" values="0 0;-1.2 0" dur="5s" repeatCount="indefinite"/>${notes}<g transform="translate(1.2 0)">${notes}</g></g></g><rect x=".39" y=".26" width=".012" height=".48" fill="#24331a" opacity=".5"/>`;
  o.svg += fit(lcd('lcd-a'));
  o.lights += `<g opacity="0">${tl('opacity', NIGHT)}${fit(lcd('lcd-b'))}</g>`;
  wallQuad('y', nx - 0.45, fy, 2.3, 0, 0.9, 0, 1.05).forEach((p) => grow(o.lbox, ...P(...p), 4));
  // notes drifting up off the screen
  const [tx, ty] = P(nx, fy, 2.36);
  const lime = D.radial('lcd-glow', '#c9f27a', [[0, 0.5], [1, 0]]);
  glow(o, `<ellipse cx="${f1(tx + 6)}" cy="${f1(ty + 28)}" rx="60" ry="46" fill="${lime}" opacity="0">${tl('opacity', NIGHT)}</ellipse>`, tx, ty + 28, 62);
  let drift = '';
  for (let i = 0; i < 3; i++) {
    const x = tx - 10 + i * 12;
    drift += `<g opacity="0">${loop('opacity', '0;1;0', 4.5, i * 1.5)}<animateTransform attributeName="transform" type="translate" values="0 0;${(i - 1) * 14} -90" dur="4.5s" begin="${i * 1.5}s" repeatCount="indefinite"/>
<ellipse cx="${f1(x)}" cy="${f1(ty)}" rx="4.6" ry="3.4" fill="#b6e36a" transform="rotate(-20 ${f1(x)} ${f1(ty)})"/><path d="M${f1(x + 4)} ${f1(ty - 1)}V${f1(ty - 18)}l7 4" fill="none" stroke="#b6e36a" stroke-width="2"/></g>`;
  }
  o.svg += drift;
  o.anchor = [tx, ty - 6];
  return o;
}

// folio (Paperwire): a newsstand with papers in the window and a radio mast on the roof,
// broadcasting the news.
function newsstand(D, rnd) {
  const [ax, ay] = SITES.paper;
  const o = thing(ax + ay);
  const x0 = ax - 0.8;
  const y0 = ay - 0.65;
  const W = 1.6;
  const Dp = 1.3;
  const H = 1.15;
  // the mast rises out of the ridge, so it goes down first and the roof covers its foot
  const mx = x0 + W * 0.72;
  const my = y0 + Dp / 2;
  add(o, frustum(mx, my, H + 0.4, 0.04, 1.05, 5, '#4a4552', 0.022));
  add(o, box(x0, y0, 0, W, Dp, H, { top: '#f3eadb', side: '#f6eddf' }));
  add(o, roof(x0, y0, H, W, Dp, 0.62, '#9a4b1c', '#f6eddf'));
  const fy = y0 + Dp + 0.005;
  const glass = wallQuad('y', x0, fy, H, 0.16, 1.04, 0.36, 0.98);
  o.svg += `<path fill="${lit('#45506a', [0, 1, 0])}" d="${dp(glass)}"/>`;
  const paper = (u, tilt) =>
    `<g transform="rotate(${tilt} ${f3(u + 0.1)} .7)"><rect x="${f3(u)}" y=".5" width=".2" height=".36" fill="#f7f1e6"/><rect x="${f3(u + 0.025)}" y=".54" width=".15" height=".045" fill="#2b2420"/>` +
    `<rect x="${f3(u + 0.025)}" y=".61" width=".15" height=".022" fill="#8a7d72"/><rect x="${f3(u + 0.025)}" y=".65" width=".1" height=".022" fill="#8a7d72"/><rect x="${f3(u + 0.025)}" y=".7" width=".15" height=".11" fill="#c9a77e"/></g>`;
  const papers = `${paper(0.27, -4)}${paper(0.52, 2)}${paper(0.77, -2)}<path d="M.2 .9h.8" stroke="#8a6a4f" stroke-width=".03"/>`;
  o.svg += onWall('y', x0, fy, H, papers);
  o.svg += `<path fill="${lit('#5b3a2a', [0, 1, 0])}" d="${dp(wallQuad('y', x0, fy, H, 1.16, 1.44, 0.42, 1.15))}"/>`;
  // awning
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    const xa = x0 + 0.1 + (i * 1.0) / stripes;
    const xb = xa + 1.0 / stripes;
    const c = i % 2 ? '#f7efe2' : '#b8612c';
    add(o, solid([{ p: [[xa, fy, 1.0], [xb, fy, 1.0], [xb, fy + 0.36, 0.8], [xa, fy + 0.36, 0.8]], c }], [xa, fy - 1, 0]));
    add(o, solid([{ p: [[xa, fy + 0.36, 0.8], [xb, fy + 0.36, 0.8], [xb, fy + 0.36, 0.72], [xa, fy + 0.36, 0.72]], c }], [xa, fy - 1, 0.76]));
  }
  // side window
  const side = wallQuad('x', x0 + W + 0.005, y0 + Dp, H, 0.35, 0.95, 0.4, 0.8);
  o.svg += `<path fill="${lit('#45506a', [1, 0, 0])}" d="${dp(side)}"/>`;
  const shop = D.radial('shop', '#ffd59a', [[0, 0.5], [1, 0]]);
  const [gx, gy] = P(...mean(glass));
  glow(o, `<g opacity="0">${switchOn(rnd)}<path fill="#ffe6bf" d="${dp(glass)}"/>${onWall('y', x0, fy, H, papers)}<path fill="#ffdcae" d="${dp(side)}"/><ellipse cx="${f1(gx)}" cy="${f1(gy + 30)}" rx="110" ry="60" fill="${shop}"/></g>`, gx, gy + 30, 110);
  // the mast top: a beacon, and the news going out in rings
  const [tx, ty] = P(mx, my, H + 1.45);
  o.svg += `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="4.2" fill="#e0a458"/>`;
  for (let k = 0; k < 3; k++) {
    o.svg += `<ellipse cx="${f1(tx)}" cy="${f1(ty)}" rx="5" ry="3.5" fill="none" stroke="#f7d78c" stroke-width="2.2" opacity="0">${loop('rx', '6;44', 3, k)}${loop('ry', '4;28', 3, k)}${loop('opacity', '.9;0', 3, k)}</ellipse>`;
  }
  grow(o.box, tx, ty, 6);
  glow(o, lampGlow(D, tx, ty, rnd, '#ffd27a', 34), tx, ty, 34);
  o.anchor = [tx, ty - 4];
  return o;
}

// A blossom tree in the middle of the plaza, dropping petals.
function blossom(D, rnd) {
  const [px, py] = SITES.plaza;
  const o = thing(px + py);
  add(o, frustum(px, py, 0, 0.14, 1.0, 6, '#7d5038', 0.08));
  const PINK = ['#f2b3c6', '#f7c6d4', '#eaa0b9', '#f9d5df'];
  const crowns = [
    [px - 0.2, py - 0.5, 1.55, 0.62],
    [px - 0.55, py + 0.15, 1.3, 0.55],
    [px, py, 1.75, 0.8],
    [px + 0.45, py - 0.15, 1.35, 0.55],
    [px + 0.1, py + 0.45, 1.3, 0.55],
  ].sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  for (const [x, y, z, r] of crowns) plain(() => add(o, ball(x, y, z, r, PINK, rnd, { lat: 3, lon: 7 })));
  const [cx, cy] = P(px, py, 1.4);
  let petals = '';
  for (let i = 0; i < 9; i++) {
    const x = cx + (rnd() - 0.5) * 90;
    const y = cy + (rnd() - 0.5) * 30;
    const dur = 5 + rnd() * 4;
    petals += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="2.6" ry="1.6" fill="#f9c9d6" opacity="0">${loop('opacity', '0;1;1;0', dur, -rnd() * dur)}<animateTransform attributeName="transform" type="translate" values="0 0;${f1(14 + rnd() * 20)} ${f1(60 + rnd() * 30)}" dur="${f1(dur)}s" begin="-${f1(rnd() * dur)}s" repeatCount="indefinite"/></ellipse>`;
  }
  o.svg += petals;
  return sway(o, px, py, rnd);
}

function rocks(x, y, s, rnd) {
  const o = thing(x + y);
  plain(() => add(o, ball(x, y, 0.05 * s, 0.3 * s, ['#b8ada0', '#a99c8e', '#c6bcb0'], rnd, { lat: 3, lon: 5, sz: 0.55 })));
  return o;
}

// The hill behind the studio, with steps up from the plaza.
function hill(rnd) {
  const [hx, hy] = SITES.hill;
  const n = 30;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    const r = 1.75 * (1 + 0.08 * Math.sin(3 * a + 1) + (rnd() - 0.5) * 0.06);
    return [hx + r * Math.cos(a), hy + r * Math.sin(a)];
  });
  let s = '';
  const faces = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % n];
    const nn = unit([b[1] - a[1], -(b[0] - a[0]), 0]);
    if (dot(nn, VIEW) <= 0) return;
    faces.push({ d: a[0] + a[1], svg: facePath(dp([[...a, HILL_H], [...b, HILL_H], [...b, HILL_H - 0.12], [...a, HILL_H - 0.12]]), lit('#73a752', nn)) + facePath(dp([[...a, HILL_H - 0.12], [...b, HILL_H - 0.12], [...b, 0], [...a, 0]]), lit(mix('#cfb391', '#b99a7b', rnd()), nn)) });
  });
  s += faces.sort((p, q) => p.d - q.d).map((f) => f.svg).join('');
  s += facePath(dp(pts.map(([x, y]) => [x, y, HILL_H])), lit('#9cca67', UP));
  // steps
  for (let k = 0; k < 4; k++) {
    s += box(hx - 0.25, hy + 1.58 + k * 0.2, 0, 0.5, 0.2, HILL_H * (1 - (k + 0.6) / 4.4), { top: '#efe3cb', side: '#d6c3a3' }).svg;
  }
  return s;
}

// ---------------------------------------------------------------- sky, clouds and life

function cloud(x, y, s, rnd, { fill = '#ffffff', shadow = '#dce2ef' } = {}) {
  const n = 4 + Math.floor(rnd() * 3);
  const w = 52 * s * n;
  let body = '';
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const r = s * (24 + 34 * Math.sin(Math.PI * t) + rnd() * 12);
    body += `<circle cx="${f1(x - w / 2 + t * w)}" cy="${f1(y - r * 0.35)}" r="${f1(r)}"/>`;
  }
  body += `<rect x="${f1(x - w / 2 - 18 * s)}" y="${f1(y - 16 * s)}" width="${f1(w + 36 * s)}" height="${f1(30 * s)}" rx="${f1(15 * s)}"/>`;
  return `<g fill="${shadow}" transform="translate(0 ${f1(7 * s)})">${body}</g><g fill="${fill}">${body}</g>`;
}

function drifting(svg, dx, dur, begin) {
  return `<g><animateTransform attributeName="transform" type="translate" values="0 0;${dx} 0" dur="${dur}s" begin="${f1(begin)}s" repeatCount="indefinite"/>${svg}</g>`;
}

function farIsland(x, y, s, rnd) {
  const haze = (c) => mix(c, '#c7cfe4', 0.5);
  const w = 90 * s;
  let t = `<path d="M${f1(x - w)} ${f1(y)}Q${f1(x)} ${f1(y - 30 * s)} ${f1(x + w)} ${f1(y)}L${f1(x + w * 0.2)} ${f1(y + 120 * s)}Z" fill="${haze('#a07386')}"/>`;
  t += `<path d="M${f1(x - w)} ${f1(y)}L${f1(x + w * 0.2)} ${f1(y + 120 * s)}L${f1(x - w * 0.25)} ${f1(y + 40 * s)}Z" fill="${haze('#b98266')}"/>`;
  t += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(24 * s)}" fill="${haze('#94c463')}"/>`;
  for (const [dx, h] of [[-0.35, 1], [0.25, 0.8], [0.05, 1.2]]) {
    const tx = x + dx * w;
    t += `<path d="M${f1(tx - 12 * s)} ${f1(y - 2)}L${f1(tx)} ${f1(y - 50 * s * h)}L${f1(tx + 12 * s)} ${f1(y - 2)}Z" fill="${haze('#4f8a5c')}"/>`;
  }
  return `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 ${f1(-8 * s)};0 0" dur="${f1(7 + rnd() * 3)}s" repeatCount="indefinite"/>${t}</g>`;
}

const BIRD = (w) => `M${-w} 0Q${-w / 2} ${-w * 0.7} 0 0Q${w / 2} ${-w * 0.7} ${w} 0`;
const BIRD_UP = (w) => `M${-w} ${-w * 0.5}Q${-w / 2} ${-w * 0.2} 0 0Q${w / 2} ${-w * 0.2} ${w} ${-w * 0.5}`;
function birds(rnd) {
  let s = '';
  for (const [y, begin, n] of [[250, 0, 3], [180, -9, 4]]) {
    let flock = '';
    for (let i = 0; i < n; i++) {
      const w = 7 + rnd() * 2;
      flock += `<path transform="translate(${i * 26} ${(i % 2) * 12 + i * 4})" d="${BIRD(w)}" fill="none" stroke="#3b3550" stroke-width="2.2" stroke-linecap="round"><animate attributeName="d" values="${BIRD(w)};${BIRD_UP(w)};${BIRD(w)}" dur="${f1(0.5 + rnd() * 0.2)}s" repeatCount="indefinite"/></path>`;
    }
    s += `<g><animateTransform attributeName="transform" type="translate" values="1780 ${y};-200 ${y - 60}" dur="20s" begin="${begin}s" repeatCount="indefinite"/>${flock}</g>`;
  }
  return `<g opacity="0">${tl('opacity', DAY)}${s}</g>`;
}

const PLANE = `<g transform="scale(1.25)"><path d="M3 0L-5 -13L-8 -13L-4 0L-8 13L-5 13Z" fill="#dfe3ea"/><path d="M-11 0L-14 -5.5L-15.5 -5.5L-13.5 0L-15.5 5.5L-14 5.5Z" fill="#dfe3ea"/><ellipse rx="13" ry="2.8" fill="#f7f7f5"/></g>`;
function plane(front) {
  const cx = 840;
  const cy = OY - 4.6 * U;
  const rx = SPHERE * 8.6;
  const ry = 0.7071 * 8.6 * U;
  const path = `M${f1(cx - rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 0 0 ${f1(cx + rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 0 0 ${f1(cx - rx)} ${f1(cy)}`;
  const vis = `<animate attributeName="opacity" values="${front ? '1;0' : '0;1'}" keyTimes="0;.5" calcMode="discrete" dur="26s" repeatCount="indefinite"/>`;
  return { svg: `<g>${vis}<animateMotion dur="26s" repeatCount="indefinite" rotate="auto" path="${path}"/>${PLANE}</g>`, path, vis };
}

// ---------------------------------------------------------------- labels and title

const LABELS = [
  { key: 'hq', name: 'GRAPHIQ Studio', tint: '#c9a6ff', at: [840, 46] },
  { key: 'radar', name: 'travel-radar', tint: '#7ee08f', at: [1250, 150] },
  { key: 'lighthouse', name: 'pocket4-luts', tint: '#ffb35c', at: [1420, 255] },
  { key: 'cinema', name: 'claude-film-skills', tint: '#b79bff', at: [1400, 470] },
  { key: 'duet', name: 'duet', tint: '#4fd6c8', at: [1130, 760] },
  { key: 'nokia', name: 'nokify', tint: '#b6e36a', at: [610, 800] },
  { key: 'paper', name: 'folio', tint: '#f7d78c', at: [290, 300] },
];

function label(T, l, anchor) {
  const size = 30;
  const tw = T.measure(l.name, size);
  const h = 50;
  const w = tw + 70;
  const [x, y] = l.at;
  const x0 = x - w / 2;
  const [ax, ay] = anchor;
  // the leader runs from the pill's nearest edge to the landmark
  const ex = Math.max(x0, Math.min(x0 + w, ax));
  const ey = ay > y ? y + h / 2 : y - h / 2;
  const sx = Math.abs(ax - x) > w / 2 ? (ax > x ? x0 + w : x0) : ex;
  const sy = Math.abs(ax - x) > w / 2 ? y : ey;
  return `<g><path d="M${f1(sx)} ${f1(sy)}L${f1(ax)} ${f1(ay)}" stroke="#1b1512" stroke-opacity=".35" stroke-width="4"/><path d="M${f1(sx)} ${f1(sy)}L${f1(ax)} ${f1(ay)}" stroke="#fbf3e8" stroke-width="1.6"/>
<circle cx="${f1(ax)}" cy="${f1(ay)}" r="5.5" fill="#fbf3e8" stroke="#1b1512" stroke-opacity=".5" stroke-width="2"/>
<rect x="${f1(x0)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${h}" rx="${h / 2}" fill="#16110e" fill-opacity=".72" stroke="#ffffff" stroke-opacity=".14" stroke-width="1.5"/>
<circle cx="${f1(x0 + 26)}" cy="${f1(y)}" r="6.5" fill="${l.tint}"/>
${T.text('italic', l.name, { x: x0 + 44, y: y + 10, size, fill: '#f8efe3' })}</g>`;
}

// ---------------------------------------------------------------- the whole picture

export function islandSVG() {
  const D = defs('i');
  const TS = typesetter();
  const T = { ...TS, measure: (s, size) => measure('italic', s, size) };
  const rnd = rng('graphiq-island');

  const land = terrain(rnd);
  const grd = ground(D, rnd);
  const fall = waterfall(D, grd.fall, rnd);

  // things, back to front
  const objs = [studio(D, rnd), radar(D, rnd), lighthouse(D, rnd), cinema(D, rnd), duet(D, rnd), nokia(D, rnd), newsstand(D, rnd), blossom(D, rnd)];
  const named = { hq: objs[0], radar: objs[1], lighthouse: objs[2], cinema: objs[3], duet: objs[4], nokia: objs[5], paper: objs[6] };
  for (const [x, y] of [[-0.35, -0.05], [1.65, -0.45], [1.85, 1.6], [0.35, 2.5], [-1.05, 1.25], [3.35, -1.45], [2.7, 1.75]]) objs.push(lampPost(D, x, y, rnd));

  const AVOID = [
    [SITES.hq, 1.9], [SITES.hill, 2.3], [SITES.lighthouse, 1.15], [SITES.film, 1.45], [[4.2, 1.4], 1.1], [SITES.duet, 1.15],
    [SITES.nokia, 0.95], [SITES.paper, 1.35], [SITES.pond, 1.5], [SITES.plaza, 1.75], [[-2.5, 5.7], 0.9],
    // keep the view to each landmark clear
    [[1.6, 5.9], 1.3], [[4.3, 4.4], 1.3], [[-2.6, 3.6], 1.0], [[5.4, 1.6], 1.0], [[-0.8, -1.0], 1.0], [[6.0, -1.9], 0.9],
  ];
  const trees = [];
  const GREENS = [['#5e9b4d', '#6aa755'], ['#6fae58', '#7cb95f'], ['#4f8f52', '#5c9c57']];
  const PINES = ['#3f7d55', '#4a8a5c', '#36704c'];
  for (let tries = 0; tries < 900 && trees.length < 27; tries++) {
    const a = rnd() * 2 * Math.PI;
    const r = Math.sqrt(rnd()) * rimR(a) * 0.9;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (AVOID.some(([[ax, ay], ar]) => Math.hypot(x - ax, y - ay) < ar)) continue;
    if (distToPaths(x, y) < 0.55) continue;
    if (trees.some(([tx, ty]) => Math.hypot(x - tx, y - ty) < 1.0)) continue;
    trees.push([x, y]);
  }
  // soft contact shadows on the grass, thrown away from the sun
  const blot = (x, y, r) => {
    const [sx, sy] = P(x + 0.25 * r, y - 0.25 * r, 0.03);
    return `<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(SPHERE * r)}" ry="${f1(0.7071 * U * r)}"/>`;
  };
  let shadows = [[...SITES.hq, 1.6], [...SITES.paper, 1.05], [...SITES.plaza, 1.3], [...SITES.nokia, 0.62], [...SITES.duet, 0.7]].map(([x, y, r]) => blot(x, y, r)).join('');
  trees.forEach(([x, y], i) => {
    const s = 0.85 + rnd() * 0.45;
    shadows += blot(x, y, 0.55 * s);
    objs.push(i % 3 === 0 ? pine(x, y, s * 1.05, pick(PINES, rnd), rnd) : roundTree(x, y, s, pick(GREENS, rnd), rnd));
  });
  for (const [x, y, s] of [[2.2, -2.6, 1], [-4.6, 3.8, 1.2], [5.6, 0.9, 0.9], [-0.2, 5.9, 1], [3.9, 4.6, 0.8]]) objs.push(rocks(x, y, s, rnd));
  for (let i = 0, placed = 0; i < 400 && placed < 22; i++) {
    const a = rnd() * 2 * Math.PI;
    const r = rimR(a) * (0.8 + rnd() * 0.12);
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (Math.abs(a - FALL_ANGLE) < 0.25 || distToPaths(x, y) < 0.45) continue;
    if (AVOID.slice(0, 11).some(([[ax, ay], ar]) => Math.hypot(x - ax, y - ay) < ar * 0.8)) continue;
    if (trees.some(([tx, ty]) => Math.hypot(x - tx, y - ty) < 0.6)) continue;
    const o = thing(x + y);
    const rr = 0.22 + rnd() * 0.16;
    plain(() => add(o, ball(x, y, rr * 0.6, rr, pick(GREENS, rnd), rnd, { lat: 3, lon: 6, sz: 0.75 })));
    objs.push(o);
    shadows += blot(x, y, rr);
    placed++;
  }
  objs.sort((a, b) => a.depth - b.depth);

  // what glows is drawn above the night, clipped where a nearer thing stands in front
  const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  let masks = '';
  let glows = objs.map((o) => o.air).join('');
  objs.forEach((o, i) => {
    if (!o.lights) return;
    const occ = objs.slice(i + 1).filter((q) => overlap(q.box, o.lbox)).flatMap((q) => q.sil);
    if (!occ.length) {
      glows += o.lights;
      return;
    }
    const [x0, y0, x1, y1] = o.lbox.map(f1);
    masks += `<clipPath id="m${i}"><path clip-rule="evenodd" d="M${x0} ${y0}H${x1}V${y1}H${x0}Z${occ.join('')}"/></clipPath>`;
    glows += `<g clip-path="url(#m${i})">${o.lights}</g>`;
  });

  // sky
  const SK = [
    ['#8aa7d3', '#46518f', '#33427f', '#33427f', '#7d92cf', '#6db3e6', '#6db3e6', '#8aa7d3'],
    ['#e9b8a8', '#a9789f', '#41569a', '#41569a', '#d7aec6', '#a9d5ee', '#a9d5ee', '#e9b8a8'],
    ['#ffd59d', '#f29c79', '#5a6db0', '#5a6db0', '#ffd6b6', '#e4f2ef', '#e4f2ef', '#ffd59d'],
  ];
  const skyFill = D.url('sky', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1">${[0, 0.55, 1].map((o, i) => `<stop offset="${o}" stop-color="${SK[i][0]}">${tl('stop-color', SK[i])}</stop>`).join('')}</linearGradient>`);
  const halo = D.radial('sun-halo', '#fff1cf', [[0, 0.8], [0.22, 0.35], [1, 0]]);
  const sunKT = '0;.12;.62;.7;.8;.9;1';
  const sun = `<g><animateTransform attributeName="transform" type="translate" values="215 520;200 800;1480 800;1420 360;1150 150;640 170;215 520" keyTimes="${sunKT}" dur="${DUR}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="1;0;0;1;1;1;1" keyTimes="${sunKT}" dur="${DUR}s" repeatCount="indefinite"/><circle r="320" fill="${halo}"/><circle r="46" fill="#fff6dd"/></g>`;

  let farClouds = '';
  [[260, 420, 0.8, 140, -20], [1350, 360, 1, 160, -70], [700, 150, 0.6, 180, -120], [1530, 560, 0.9, 150, -40], [120, 760, 1.1, 170, -100]].forEach(([x, y, s, dur, begin]) => {
    farClouds += drifting(`<g opacity=".92">${cloud(x, y, s, rnd)}</g>`, 260, dur, begin);
  });

  const back = plane(false);
  const front = plane(true);

  let seaBack = '';
  let seaFront = '';
  for (let i = 0; i < 16; i++) {
    const x = -60 + i * 118 + rnd() * 40;
    seaBack += `<circle cx="${f1(x)}" cy="${f1(905 + rnd() * 30)}" r="${f1(70 + rnd() * 50)}"/>`;
  }
  for (let i = 0; i < 14; i++) {
    const x = -40 + i * 132 + rnd() * 50;
    const y = 955 + rnd() * 30 - (Math.abs(x - 840) < 260 ? 0 : 10);
    seaFront += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(60 + rnd() * 45)}"/>`;
  }
  const seaShade = D.url('sea', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d8dcf0"/></linearGradient>`);

  // floating rocks
  let floaters = '';
  [[-6.6, 3.2, -3.5, 0.55], [7.4, -4.6, -3.0, 0.5], [-3.2, 8.2, -6.5, 0.4], [6.6, 2.2, -6.8, 0.35]].forEach(([x, y, z, r], i) => {
    const rock = plain(() => ball(x, y, z, r, ['#a77158', '#b98063', '#8d6474'], rnd, { lat: 3, lon: 6, sz: 0.8, jit: 0.3 }));
    const top = plain(() => ball(x, y, z + r * 0.55, r * 0.98, ['#8cbf5f', '#9ccb68'], rnd, { lat: 3, lon: 6, sz: 0.25, jit: 0.1 }));
    floaters += `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -14;0 0" dur="${6 + i}s" begin="-${i * 1.7}s" repeatCount="indefinite"/>${rock.svg}${top.svg}</g>`;
  });

  // paper lanterns hung from the edge, lit at night
  let lanterns = '';
  let lanternGlow = '';
  const warmGlow = D.radial('paper', '#ffc46b', [[0, 0.7], [0.35, 0.22], [1, 0]]);
  for (const [ang, len] of [[0.3, 58], [0.72, 92], [1.12, 66], [1.48, 104], [1.82, 72]]) {
    const near = land.rim.reduce((q, p) => (Math.abs(Math.atan2(p[1], p[0]) - ang) < Math.abs(Math.atan2(q[1], q[0]) - ang) ? p : q));
    const [x, y] = P(near[0], near[1], -0.2);
    const ly = y + len;
    const sw = `<animateTransform attributeName="transform" type="rotate" values="-4 ${f1(x)} ${f1(y)};4 ${f1(x)} ${f1(y)};-4 ${f1(x)} ${f1(y)}" dur="${f1(4 + rnd() * 2)}s" begin="-${f1(rnd() * 4)}s" repeatCount="indefinite"/>`;
    const body = (fill, band) => `<rect x="${f1(x - 8)}" y="${f1(ly)}" width="16" height="21" rx="7" fill="${fill}"/><rect x="${f1(x - 5)}" y="${f1(ly - 2.5)}" width="10" height="3.5" rx="1" fill="${band}"/><rect x="${f1(x - 5)}" y="${f1(ly + 20)}" width="10" height="3.5" rx="1" fill="${band}"/>`;
    lanterns += `<g>${sw}<path d="M${f1(x)} ${f1(y)}V${f1(ly)}" stroke="#4a3a34" stroke-width="1.4"/>${body('#f3dcc0', '#b2493f')}</g>`;
    lanternGlow += `<g opacity="0">${switchOn(rnd)}<g>${sw}<circle cx="${f1(x)}" cy="${f1(ly + 10)}" r="52" fill="${warmGlow}"/>${body('#ffd58c', '#c4523f')}</g></g>`;
  }

  // rainbow in the spray
  let rainbow = '';
  ['#ff8a8a', '#ffc27a', '#fff08a', '#9be38f', '#8fc8ff', '#b79bff'].forEach((c, i) => {
    const r = 150 - i * 7;
    rainbow += `<path d="M${f1(fall.x - 40 - r)} ${fall.bottom - 10}A${r} ${r} 0 0 1 ${f1(fall.x - 40 + r)} ${fall.bottom - 10}" fill="none" stroke="${c}" stroke-width="7"/>`;
  });

  // stars, kept to open sky
  let stars = '';
  for (let i = 0; i < 120 && stars.length < 9000; i++) {
    const x = rnd() * IW;
    const y = rnd() * 660;
    const open = (y < 112 && x > 760) || ((x < 370 || x > 1330) && y > 200) || (y < 200 && x > 1330);
    if (!open) continue;
    const r = f1(0.8 + rnd() * 1.6);
    stars += rnd() < 0.4 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="#fff">${loop('opacity', '1;.2;1', 2 + rnd() * 3, -rnd() * 3)}</circle>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="#fff"/>`;
  }
  const moonKT = '0;.16;.21;.38;.56;.62;1';
  const moonHalo = D.radial('moon-halo', '#dfe6ff', [[0, 0.5], [0.3, 0.15], [1, 0]]);
  const moon = `<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;1;0;0" keyTimes="${moonKT}" dur="${DUR}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="1520 250;1520 250;1470 175;1230 92;990 66;960 66;960 66" keyTimes="${moonKT}" dur="${DUR}s" repeatCount="indefinite"/>
<circle r="150" fill="${moonHalo}"/><circle r="30" fill="#fbf6e8"/><circle cx="-9" cy="-6" r="6" fill="#e9e2d0"/><circle cx="8" cy="9" r="4" fill="#e9e2d0"/><circle cx="10" cy="-10" r="2.6" fill="#e9e2d0"/></g>`;

  // fireflies
  let flies = '';
  for (let i = 0; i < 18; i++) {
    const a = rnd() * 2 * Math.PI;
    const r = Math.sqrt(rnd()) * 6;
    const [x, y] = P(r * Math.cos(a), r * Math.sin(a), 0.6 + rnd());
    const path = `M0 0c${f1(rnd() * 30 - 15)} ${f1(-rnd() * 20)} ${f1(rnd() * 30)} ${f1(rnd() * 20 - 10)} ${f1(rnd() * 20 - 10)} ${f1(rnd() * 16 - 8)}c${f1(rnd() * 20 - 10)} ${f1(rnd() * 10)} ${f1(-rnd() * 20)} ${f1(rnd() * 10)} 0 0`;
    flies += `<g transform="translate(${f1(x)} ${f1(y)})"><g><animateMotion dur="${f1(6 + rnd() * 5)}s" repeatCount="indefinite" path="${path}"/><circle r="5" fill="#e9ff9c" opacity=".25"/><circle r="1.8" fill="#f4ffc9">${loop('opacity', '1;.2;1', 1.5 + rnd() * 2, -rnd() * 2)}</circle></g></g>`;
  }

  const strobe = `<g>${front.vis}<animateMotion dur="26s" repeatCount="indefinite" rotate="auto" path="${front.path}"/><circle cx="-2" r="2.4" fill="#ff5a4a">${loop('opacity', '1;0;0;0;1', 1.2)}</circle><circle cx="-10" cy="-15" r="2" fill="#ffffff">${loop('opacity', '0;0;1;0;0', 1.2)}</circle></g>`;

  // title, labels
  const labels = LABELS.map((l) => label(T, l, named[l.key].anchor)).join('');
  const title = `<g fill="${INK[0]}">${tl('fill', INK)}${TS.text('mono', 'GRAPHIQ STUDIO', { x: 70, y: 74, size: 17, tracking: 0.3, fill: 'inherit' })}</g>
<g fill="${INK[0]}">${tl('fill', INK)}${TS.text('italic', 'Everything on this island', { x: 66, y: 136, size: 50, fill: 'inherit' })}${TS.text('italic', 'is something we built.', { x: 66, y: 190, size: 50, fill: 'inherit' })}</g>`;

  const overlays = `<rect width="${IW}" height="${IH}" fill="#ff9d68" opacity="${f3(WARM[0] * 0.4)}">${tl('opacity', WARM.map((v) => f3(v * 0.4)))}</rect>
<rect width="${IW}" height="${IH}" fill="#36427f" opacity="0" style="mix-blend-mode:multiply">${tl('opacity', NIGHT.map((v) => f3(v * 0.9)))}</rect>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${IW} ${IH}" width="${IW / 2}" height="${IH / 2}" role="img" aria-label="A small floating island that lives through a whole day. Each landmark is one of our projects.">
<defs>${D.markup()}${TS.defs()}${masks}<clipPath id="frame"><rect width="${IW}" height="${IH}" rx="30"/></clipPath></defs>
<g clip-path="url(#frame)"><rect width="${IW}" height="${IH}" fill="${skyFill}"/>${sun}
${farIsland(185, 610, 0.75, rnd)}${farIsland(1500, 690, 0.6, rnd)}${farClouds}${back.svg}
<g fill="${seaShade}" opacity=".9">${drifting(seaBack, -40, 30, 0)}</g>
<g stroke-width=".8" stroke-linejoin="round">${land.rock}${land.lip}${vines(land.rim, rnd)}${lanterns}${land.grass}</g>
${grd.svg}<g fill="#1e3317" opacity=".2">${shadows}</g><g stroke-width=".8" stroke-linejoin="round">${hill(rnd)}${objs.map((o) => o.svg).join('')}${floaters}</g>
<g opacity="0">${tl('opacity', DAY.map((v) => f3(v * 0.45)))}${rainbow}</g>${fall.svg}
<g fill="${seaShade}">${drifting(seaFront, 50, 24, 0)}</g>${front.svg}${birds(rnd)}
${overlays}
<g opacity="0">${tl('opacity', [0, 1, 1, 1, 1, 0, 0, 0])}<g opacity="0">${tl('opacity', NIGHT)}${stars}${flies}</g>${moon}${glows}${lanternGlow}${strobe}</g>
${title}${labels}</g>
<rect x="1" y="1" width="${IW - 2}" height="${IH - 2}" rx="29" fill="none" stroke="#ffffff" stroke-opacity=".1" stroke-width="2"/>
</svg>
`;
}

