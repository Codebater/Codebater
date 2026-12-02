// Builds the profile README's pictures and writes them into it:
//   - Lantern Deep, a four-floor descent played inside the README. A README runs no
//     scripts, but <details> opens on a click, so every floor is a picture with three
//     passages to open. The right one holds the next floor; the others end the run or
//     hold a note that helps further down.
//   - Selected work: one animated card per public project.
// Writes docs/descent/*.svg, docs/keys/take-*.svg, docs/keys/play.svg, docs/work/*.svg
// and the README blocks between the DESCENT and WORK markers.
// Run after changing anything here: `npm run build` (needs `npm install` once).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, typesetter } from './type.mjs';
import { BIOMES, HUES, bat, defs, deepScene, flask, floorScene, gem, golem, mix, pulse, r1, rng, slime } from './scene.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(ROOT, 'docs');
const README = path.join(ROOT, 'README.md');
const PLAY = 'https://codebater.github.io/Codebater/';
const ORDER = ['left', 'ahead', 'right'];
const SAY = { left: 'the left passage', ahead: 'the passage ahead', right: 'the right passage' };
const r0 = Math.round;

// ---------------------------------------------------------------- the floors

const FLOORS = [
  {
    biome: 'ochre',
    k: 1,
    oil: 1,
    way: 'right',
    cold: ['right'],
    eyes: [],
    things: { left: 'slime', ahead: 'gem' },
    say: 'A slime blocks the left. Something glints ahead. Cold air breathes from the right.',
    alt: 'Floor 1 of 4, the Ochre Hollows. Three passages lead on: a slime waits at the mouth of the left one, a gem glints in the one ahead, and cold air drifts out of the right one.',
    title: 'Lantern Deep',
    subtitle: 'A DESCENT IN FOUR FLOORS · PLAYABLE RIGHT HERE',
    ends: {
      left: { dead: true, who: 'slime', title: 'The lantern went out.', body: 'The slime at the mouth of the passage was not asleep.' },
      ahead: { item: 'gem', title: 'A gem, and a dead end.', lead: 'Scratched into the rock:', note: 'When two passages breathe cold, trust the quiet one.' },
    },
  },
  {
    biome: 'moss',
    k: 0.95,
    oil: 0.82,
    way: 'left',
    cold: ['left'],
    eyes: [],
    things: { ahead: 'bat', right: 'oil' },
    say: 'A bat hangs in the passage ahead. Oil glints on the right. The left one breathes cold.',
    alt: 'Floor 2 of 4, Mossglow Cavern. Cold air drifts out of the left passage, a cave bat hangs in the one ahead, and an oil flask lies in the right one.',
    ends: {
      ahead: { dead: true, who: 'bat', title: 'The lantern went out.', body: 'The bat went for the flame first.' },
      right: { item: 'oil', title: 'Oil, and a dead end.', lead: 'A note pinned to the wall:', note: 'When the light fails, keep to the left wall.' },
    },
  },
  {
    biome: 'amethyst',
    k: 0.9,
    oil: 0.6,
    way: 'ahead',
    cold: ['ahead', 'right'],
    eyes: ['right'],
    things: { left: 'gem' },
    gemHue: 'violet',
    say: 'Two passages breathe cold. Far back in the right one, something blinks.',
    alt: 'Floor 3 of 4, the Amethyst Vault. An amethyst lies at the mouth of the left passage. Cold air drifts out of the passage ahead and out of the right one, where something blinks far back in the dark.',
    ends: {
      left: { item: 'amethyst', title: 'An amethyst, and a dead end.', body: 'The air in here is warm and still. The way down always breathes cold.' },
      right: { dead: true, who: 'eyes', title: 'The lantern went out.', body: 'The cold air came from a bat roost. The eyes were the clue.' },
    },
  },
  {
    biome: 'drowned',
    k: 0.56,
    oil: 0.06,
    way: 'left',
    cold: [],
    eyes: [],
    things: { ahead: 'golem', right: 'water' },
    say: 'The lantern gutters. You can barely make out the passages.',
    alt: 'Floor 4 of 4, the Drowned Roots. The lantern is almost out and the three passages are lost in the dark. Embers glow faintly in the one ahead, and water ripples in the right one.',
    ends: {
      ahead: { dead: true, who: 'golem', title: 'The lantern went out.', body: 'A stone golem stood in the passage. You never saw it.' },
      right: { dead: true, who: 'water', title: 'The lantern went out.', body: 'The roots gave way to deep water. Lanterns do not float.' },
    },
  },
];

// ---------------------------------------------------------------- outcome cards

const CW = 1680;
const CREAM = '#f6ecdf';

function snuffedLantern(D, x, y, glow) {
  const ember = D.radial('ember', '#ff6a2a', [[0, 0.9], [1, 0]]);
  const back = D.radial('back', glow, [[0, 0.3], [1, 0]]);
  let smoke = '';
  for (let i = 0; i < 3; i++) {
    smoke += `<path d="M0 0c-14 -20 14 -36 0 -56c-12 -18 10 -34 0 -50" fill="none" stroke="#b9ada3" stroke-width="5" stroke-linecap="round" opacity="0">
<animateTransform attributeName="transform" type="translate" values="0 0;${i * 6 - 6} -90" dur="4.2s" begin="${i * 1.4}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;.45;0" dur="4.2s" begin="${i * 1.4}s" repeatCount="indefinite"/></path>`;
  }
  return `<ellipse cx="${x}" cy="${y - 60}" rx="250" ry="200" fill="${back}"/>
<g transform="translate(${x} ${y})">
<ellipse cx="0" cy="100" rx="110" ry="14" fill="#000" opacity=".5"/>
<path d="M-26 -150a26 26 0 0 1 52 0" fill="none" stroke="#5c5148" stroke-width="6"/>
<path d="M-46 -124h92l-14 -22h-64Z" fill="#3a322c"/>
<rect x="-56" y="-124" width="112" height="196" rx="18" fill="#141110" stroke="#4a4038" stroke-width="5"/>
<path d="M-56 -50h112M0 -124v196" stroke="#2c2622" stroke-width="4"/>
<rect x="-66" y="72" width="132" height="26" rx="8" fill="#3a322c"/>
<path d="M-4 30v-24h8v24Z" fill="#2a2420"/>
<circle cx="0" cy="4" r="22" fill="${ember}">${pulse('opacity', '.9;.4;.8;.3;.9', 2.6)}</circle>
<circle cx="0" cy="5" r="3.5" fill="#ff9a5a">${pulse('opacity', '1;.5;1;.4;1', 2.6)}</circle>
<g transform="translate(0 -2)">${smoke}</g></g>`;
}

function watcher(D, who, h) {
  // what got you, as two eyes (or a ripple) in the dark behind the lantern
  const col = { slime: '#8dff9e', bat: '#ff4b3a', eyes: '#ff4b3a', golem: '#ffab3d', water: '#9fd6ff' }[who];
  const glow = D.radial('watch', col, [[0, 0.85], [1, 0]]);
  if (who === 'water') {
    let s = '';
    for (let i = 0; i < 3; i++) {
      s += `<ellipse cx="260" cy="${h - 46}" rx="20" ry="5" fill="none" stroke="${col}" stroke-width="2.5" opacity="0">
<animate attributeName="rx" values="20;190" dur="4s" begin="${i * 1.33}s" repeatCount="indefinite"/><animate attributeName="ry" values="5;34" dur="4s" begin="${i * 1.33}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;.5;0" dur="4s" begin="${i * 1.33}s" repeatCount="indefinite"/></ellipse>`;
    }
    return s;
  }
  const gap = who === 'golem' ? 40 : 30;
  const [x, y] = [420, 96];
  return `<g>${pulse('opacity', '1;1;0;1;1', 3.8)}
<circle cx="${x - gap / 2}" cy="${y}" r="20" fill="${glow}"/><circle cx="${x + gap / 2}" cy="${y}" r="20" fill="${glow}"/>
<ellipse cx="${x - gap / 2}" cy="${y}" rx="5" ry="3.4" fill="#fff" opacity=".85"/><ellipse cx="${x + gap / 2}" cy="${y}" rx="5" ry="3.4" fill="#fff" opacity=".85"/></g>`;
}

function outcomeCard(f, n, dir, end) {
  const pal = BIOMES[f.biome];
  const D = defs('c');
  const T = typesetter();
  const red = '#ff9a85';
  const accent = end.dead ? red : pal.accent;
  const x = 560;
  const wText = 1040;
  let y = 104;
  let body = T.text('mono', `FLOOR ${n} · ${dir.toUpperCase()}`, { x, y, size: 20, tracking: 0.28, fill: accent, opacity: 0.9 });
  y += 92;
  body += T.text('italic', end.title, { x: x - 4, y, size: 88, fill: CREAM });
  y += 66;
  if (end.body) {
    const p = T.paragraph('sans', end.body, { x, y, size: 32, width: wText, leading: 1.4, fill: '#cdbfb1' });
    body += p.svg;
    y += p.height;
  }
  if (end.note) {
    body += T.text('sans', end.lead, { x, y, size: 28, fill: '#a99b8e' });
    y += 64;
    const p = T.paragraph('italic', `“${end.note}”`, { x: x - 14, y, size: 52, width: wText, leading: 1.15, fill: pal.accent });
    body += p.svg;
    y += p.height - 20;
  }
  y += 48;
  body += T.text('mono', 'CLOSE THIS PASSAGE AND TRY ANOTHER', { x, y, size: 20, tracking: 0.28, fill: '#9c8e80' });
  const h = Math.max(430, r0(y + 70));
  const glowCol = end.dead ? '#ff5a3a' : pal.light;
  let left = '';
  if (end.dead) {
    left = watcher(D, end.who, h) + snuffedLantern(D, 260, h / 2 + 10, glowCol);
  } else {
    const halo = D.radial('itemhalo', pal.light, [[0, 0.32], [1, 0]]);
    const item = end.item === 'oil' ? flask(D) : gem(D, end.item === 'amethyst' ? HUES.violet : HUES.cyan);
    left = `<ellipse cx="260" cy="${h / 2}" rx="260" ry="220" fill="${halo}"/>
<path d="M150 ${h / 2 + 120}l40 -46h140l40 46Z" fill="${mix(pal.rock[1], pal.rock[2], 0.4)}"/><path d="M190 ${h / 2 + 74}h140l-16 -14h-108Z" fill="${pal.rock[3]}" opacity=".7"/>
<g transform="translate(260 ${h / 2 + 64}) scale(1.7)">${item}</g>`;
  }
  const edge = D.url('edge', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${accent}" stop-opacity="0"/><stop offset=".5" stop-color="${accent}" stop-opacity=".5"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></linearGradient>`);
  const label = end.dead ? `${end.title} ${end.body}` : `${end.title} ${end.lead || ''} ${end.note || end.body || ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CW} ${h}" width="${CW / 2}" height="${h / 2}" role="img" aria-label="${label.trim().replace(/"/g, '&quot;')}">
<defs>${D.markup()}${T.defs()}</defs>
<rect x="1" y="1" width="${CW - 2}" height="${h - 2}" rx="28" fill="${pal.abyss}" stroke="#ffffff" stroke-opacity=".08" stroke-width="2"/>
<rect x="120" y="1" width="${CW - 240}" height="2" fill="${edge}"/>
${left}${body}</svg>\n`;
}

// ---------------------------------------------------------------- keys

const AMBER = ['#ffd894', '#f0a24c'];

function arrowGlyph(dir) {
  const rot = { left: 180, ahead: -90, right: 0, play: 0 }[dir];
  if (dir === 'play') return '<path d="M-8 -12L13 0L-8 12Z" fill="#1b1209"/>';
  return `<path d="M-11 0H11M3 -9L12 0L3 9" fill="none" stroke="#1b1209" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${rot})"/>`;
}

function key(label, dir) {
  const T = typesetter();
  const D = defs('k');
  const tw = measure('semi', label, 34, -0.01);
  const w = r0(52 + 34 + 26 + tw + 46);
  const h = 104;
  const words = T.text('semi', label, { x: 112, y: 64, size: 34, tracking: -0.01, fill: '#f6ead8' });
  const fill = D.url('fill', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241c16"/><stop offset="1" stop-color="#130f0c"/></linearGradient>`);
  const rim = D.url('rim', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${AMBER[0]}" stop-opacity=".7"/><stop offset="1" stop-color="${AMBER[1]}" stop-opacity=".18"/></linearGradient>`);
  const knob = D.url('knob', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${AMBER[0]}"/><stop offset="1" stop-color="${AMBER[1]}"/></linearGradient>`);
  const sheen = D.url('sheen', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
  const clip = `<clipPath id="pill"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${(h - 4) / 2}"/></clipPath>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w / 2}" height="${h / 2}" role="img" aria-label="${label}">
<defs>${D.markup()}${clip}${T.defs()}</defs>
<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${(h - 4) / 2}" fill="${fill}" stroke="${rim}" stroke-width="2.5"/>
<g clip-path="url(#pill)"><g transform="skewX(-20)"><rect x="-160" y="0" width="120" height="${h}" fill="${sheen}"><animateTransform attributeName="transform" type="translate" values="0 0;0 0;${w + 260} 0" keyTimes="0;.55;1" dur="4.5s" repeatCount="indefinite"/></rect></g></g>
<circle cx="52" cy="52" r="34" fill="${knob}"/><g transform="translate(52 52)">${arrowGlyph(dir)}</g>
${words}
</svg>\n`;
}

// ---------------------------------------------------------------- section heading

function heading(title, kicker) {
  const T = typesetter();
  const D = defs('h');
  const line = D.url('hair', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9c4a6" stop-opacity="0"/><stop offset="1" stop-color="#d9c4a6" stop-opacity=".45"/></linearGradient>`);
  const tw = measure('italic', title, 76);
  const txt = T.text('italic', title, { x: 840, y: 110, size: 76, anchor: 'middle', fill: '#f1e6d6' }) + T.text('mono', kicker, { x: 840, y: 150, size: 17, tracking: 0.32, anchor: 'middle', fill: '#9a8b7c' });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1680 180" width="840" height="90" role="img" aria-label="${title}">
<defs>${D.markup()}${T.defs()}</defs>
<rect x="${r0(840 - tw / 2 - 420)}" y="84" width="380" height="2" fill="${line}"/>
<rect x="${r0(840 + tw / 2 + 40)}" y="84" width="380" height="2" fill="${line}" transform="rotate(180 ${r0(840 + tw / 2 + 230)} 85)"/>
${txt}</svg>\n`;
}

// ---------------------------------------------------------------- selected work

const WW = 820;
const WH = 440;

const WORK = [
  {
    repo: 'duet',
    kicker: 'VOICE AI · PYTHON',
    text: 'A full-duplex voice agent built from small models on one laptop: its own echo canceller, replies in about 300 ms, barge-in.',
    tint: '#4fd6c8',
    motif: duetMotif,
  },
  {
    repo: 'travel-radar',
    kicker: 'AGENTS · TYPESCRIPT',
    text: 'A standing radar for award travel. Flights, hotel awards and packages, watched around the clock.',
    tint: '#7ee08f',
    motif: radarMotif,
  },
  {
    repo: 'armoire',
    kicker: 'PRODUCT · NEXT.JS',
    text: 'A local-first digital wardrobe. Photograph your clothes, compose outfits scored for colour, weather and rotation.',
    tint: '#f2a0b8',
    motif: armoireMotif,
  },
  {
    repo: 'pocket4-luts',
    kicker: 'COLOUR SCIENCE · PYTHON',
    text: 'Twelve free D-Log 2 LUTs for the DJI Osmo Pocket 4P, built from measurements of its own colour science.',
    tint: '#ffb35c',
    motif: lutMotif,
  },
  {
    repo: 'claude-film-skills',
    kicker: 'AI FILM · AGENT SKILLS',
    text: 'Three Agent Skills for Claude Code: idea to film, Seedance prompt craft and motion-UI video.',
    tint: '#b79bff',
    motif: filmMotif,
  },
  {
    repo: 'nokify',
    kicker: 'AUDIO · WEB AUDIO',
    text: 'Any song to a Nokia ringtone, transcribed in the browser with YIN pitch detection.',
    tint: '#b6e36a',
    motif: nokiaMotif,
  },
];

// Each motif draws into the right half of the card, roughly x 480..790, y 40..400.
function duetMotif(D, rnd) {
  let s = '';
  const bars = 22;
  for (let i = 0; i < bars; i++) {
    const x = 500 + i * 13;
    for (const [cy, col, phase] of [[170, '#4fd6c8', 0], [290, '#ffb35c', 1.6]]) {
      const hs = [8, 18 + rnd() * 70, 10, 30 + rnd() * 60, 8].map(r0);
      const dur = r1(1.6 + rnd() * 0.8);
      s += `<rect x="${x}" y="${cy - hs[0] / 2}" width="7" height="${hs[0]}" rx="3.5" fill="${col}" opacity=".9">
<animate attributeName="height" values="${hs.join(';')}" dur="${dur}s" begin="${r1(-phase - i * 0.05)}s" repeatCount="indefinite"/>
<animate attributeName="y" values="${hs.map((v) => cy - v / 2).join(';')}" dur="${dur}s" begin="${r1(-phase - i * 0.05)}s" repeatCount="indefinite"/></rect>`;
    }
  }
  return `${s}<circle cx="490" cy="170" r="5" fill="#4fd6c8"/><circle cx="490" cy="290" r="5" fill="#ffb35c"/>`;
}

function radarMotif(D, rnd) {
  const cx = 640;
  const cy = 220;
  const sweep = D.url('sweep', `<linearGradient id="ID" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7ee08f" stop-opacity="0"/><stop offset="1" stop-color="#7ee08f" stop-opacity=".45"/></linearGradient>`);
  let s = '';
  for (const r of [50, 100, 150]) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#7ee08f" stroke-opacity=".22" stroke-width="2"/>`;
  s += `<path d="M${cx - 160} ${cy}H${cx + 160}M${cx} ${cy - 160}V${cy + 160}" stroke="#7ee08f" stroke-opacity=".12" stroke-width="2"/>`;
  s += `<g><animateTransform attributeName="transform" type="rotate" values="0 ${cx} ${cy};360 ${cx} ${cy}" dur="4s" repeatCount="indefinite"/>
<path d="M${cx} ${cy}L${cx + 150} ${cy}A150 150 0 0 0 ${r1(cx + 150 * Math.cos(-0.7))} ${r1(cy + 150 * Math.sin(-0.7))}Z" fill="${sweep}"/>
<path d="M${cx} ${cy}H${cx + 150}" stroke="#bfffc8" stroke-width="2.5"/></g>`;
  [[0.6, 70], [2.1, 120], [3.6, 95], [4.9, 135]].forEach(([a, r], i) => {
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    const begin = r1(((a / (2 * Math.PI)) * 4) % 4);
    s += `<circle cx="${r0(x)}" cy="${r0(y)}" r="6" fill="#d9ffd9" opacity="0"><animate attributeName="opacity" values="1;0" dur="4s" begin="${begin}s" repeatCount="indefinite"/></circle>`;
    s += `<circle cx="${r0(x)}" cy="${r0(y)}" r="6" fill="none" stroke="#7ee08f" stroke-width="2" opacity="0"><animate attributeName="r" values="6;22" dur="4s" begin="${begin}s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0" dur="1.2s" begin="${begin}s" repeatCount="indefinite"/></circle>`;
  });
  return s;
}

function armoireMotif(D) {
  const cards = [
    ['#f2a0b8', '#7a3348', -10, 560],
    ['#f5d9a8', '#7a5a2c', 2, 640],
    ['#9fc4f0', '#2c4a7a', 12, 720],
  ];
  let s = '';
  cards.forEach(([bg, ink, rot, x], i) => {
    const dur = 6;
    s += `<g transform="translate(${x} 220) rotate(${rot})"><g>
<animateTransform attributeName="transform" type="translate" values="0 0;0 -16;0 0" dur="${dur}s" begin="${-i * 2}s" repeatCount="indefinite"/>
<rect x="-70" y="-110" width="140" height="210" rx="16" fill="${bg}"/>
<path d="M-38 -60l22 -16h32l22 16l-10 22h-10v74h-36v-74h-10Z" fill="${ink}" opacity=".85"/>
<rect x="-44" y="60" width="88" height="10" rx="5" fill="${ink}" opacity=".35"/></g></g>`;
  });
  return s;
}

function lutMotif(D) {
  // the same little landscape twice, flat log footage and graded, with a wiping split
  const land = (sky, sun, hill, near) =>
    `<rect x="480" y="60" width="300" height="300" rx="18" fill="${sky}"/><circle cx="690" cy="150" r="36" fill="${sun}"/>
<path d="M480 280L560 200L630 250L700 180L780 240V360H480Z" fill="${hill}"/><path d="M480 320Q600 270 780 310V360H480Z" fill="${near}"/>`;
  const sk = D.url('sky', `<linearGradient id="ID" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a63c9"/><stop offset="1" stop-color="#ff9e6a"/></linearGradient>`);
  return `<clipPath id="card"><rect x="480" y="60" width="300" height="300" rx="18"/></clipPath>
<clipPath id="split"><rect x="480" y="60" width="150" height="300"><animate attributeName="width" values="40;260;40" dur="6s" repeatCount="indefinite"/></rect></clipPath>
<g clip-path="url(#card)">${land('#8c8a86', '#c9c5bd', '#6f6c66', '#5b5853')}
<g clip-path="url(#split)">${land(sk, '#ffe08a', '#2d6b5a', '#1d3f36')}</g>
<rect x="628" y="60" width="3" height="300" fill="#fff" opacity=".9"><animate attributeName="x" values="518;738;518" dur="6s" repeatCount="indefinite"/></rect></g>`;
}

function filmMotif(D, rnd) {
  const frames = [];
  const palettes = [['#2b1f4a', '#b79bff'], ['#3a1f1a', '#ffb35c'], ['#12313a', '#4fd6c8'], ['#2a1a2e', '#f2a0b8']];
  for (let i = 0; i < 8; i++) {
    const [bg, fg] = palettes[i % 4];
    const x = 480 + i * 150;
    frames.push(`<rect x="${x}" y="150" width="136" height="120" rx="6" fill="${bg}"/><circle cx="${x + 46 + (i % 3) * 18}" cy="${196 - (i % 2) * 12}" r="${16 + (i % 3) * 5}" fill="${fg}"/><path d="M${x} 270L${x + 50} 226L${x + 90} 250L${x + 136} 214V270Z" fill="${fg}" opacity=".45"/>`);
  }
  let holes = '';
  for (let i = 0; i < 16; i++) holes += `<rect x="${484 + i * 75}" y="122" width="34" height="16" rx="4" fill="#100d0c"/><rect x="${484 + i * 75}" y="282" width="34" height="16" rx="4" fill="#100d0c"/>`;
  return `<clipPath id="win"><rect x="496" y="100" width="290" height="220" rx="14"/></clipPath>
<g clip-path="url(#win)"><g><animateTransform attributeName="transform" type="translate" values="0 0;-600 0" dur="9s" repeatCount="indefinite"/>
<rect x="470" y="110" width="1260" height="200" fill="#e9dfcf"/>${holes}${frames.join('')}</g></g>`;
}

function nokiaMotif(D) {
  const lcd = '#b6e36a';
  let notes = '';
  const seq = [3, 5, 4, 6, 2, 5, 7, 4, 3, 6, 5, 2];
  seq.forEach((n, i) => {
    notes += `<rect x="${520 + i * 46}" y="${300 - n * 22}" width="30" height="14" rx="2" fill="#24331a"/>`;
  });
  let staff = '';
  for (let i = 0; i < 5; i++) staff += `<rect x="510" y="${144 + i * 36}" width="240" height="2" fill="#24331a" opacity=".22"/>`;
  return `<rect x="476" y="52" width="308" height="316" rx="34" fill="#1c2520"/>
<rect x="500" y="80" width="260" height="260" rx="10" fill="${lcd}"/>${staff}
<clipPath id="lcd"><rect x="510" y="96" width="240" height="228"/></clipPath>
<g clip-path="url(#lcd)"><g><animateTransform attributeName="transform" type="translate" values="0 0;-276 0" dur="5s" repeatCount="indefinite"/>${notes}<g transform="translate(552 0)">${notes}</g></g>
<rect x="628" y="96" width="3" height="228" fill="#24331a" opacity=".6"/></g>`;
}

function workCard(w) {
  const D = defs('w');
  const T = typesetter();
  const rnd = rng(w.repo);
  let size = 72;
  while (measure('italic', w.repo, size) > 400) size -= 2;
  const glow = D.radial('glow', w.tint, [[0, 0.22], [1, 0]]);
  const desc = T.paragraph('sans', w.text, { x: 44, y: 212, size: 22, width: 410, leading: 1.42, fill: '#bfb3a6' });
  const text =
    T.text('mono', w.kicker, { x: 44, y: 70, size: 15, tracking: 0.26, fill: w.tint, opacity: 0.95 }) +
    T.text('italic', w.repo, { x: 42, y: 150, size, fill: '#f6ecdf' }) +
    desc.svg +
    T.text('mono', 'VIEW REPOSITORY  →', { x: 44, y: 400, size: 14, tracking: 0.26, fill: '#8a7d72' });
  const art = w.motif(D, rnd);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WW} ${WH}" width="${WW / 2}" height="${WH / 2}" role="img" aria-label="${w.repo}: ${w.text.replace(/"/g, '&quot;')}">
<defs>${D.markup()}${T.defs()}</defs>
<clipPath id="frame"><rect x="1" y="1" width="${WW - 2}" height="${WH - 2}" rx="26"/></clipPath>
<g clip-path="url(#frame)"><rect width="${WW}" height="${WH}" fill="#100d0c"/><ellipse cx="640" cy="220" rx="360" ry="300" fill="${glow}"/>${art}</g>
<rect x="1" y="1" width="${WW - 2}" height="${WH - 2}" rx="26" fill="none" stroke="#ffffff" stroke-opacity=".09" stroke-width="2"/>
${text}</svg>\n`;
}

// ---------------------------------------------------------------- README blocks

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// <picture> keeps GitHub from wrapping the image in a link to itself, which would
// open the SVG instead of the passage.
const pic = (src, alt, attrs = 'width="840"') => `<picture><img src="docs/${src}" ${attrs} alt="${esc(alt)}"></picture>`;

function floorBlock(i) {
  const f = FLOORS[i];
  const out = [pic(`descent/floor-${i + 1}.svg`, f.alt)];
  if (i === 0) out.push('<p><sub>Open a passage to take it. Close it again to back out.</sub></p>');
  for (const dir of ORDER) {
    out.push('<details>', `<summary>${pic(`keys/take-${dir}.svg`, `Take ${SAY[dir]}`, 'height="52"')}</summary>`);
    if (dir === f.way) out.push(i + 1 < FLOORS.length ? floorBlock(i + 1) : deepBlock());
    else {
      const e = f.ends[dir];
      out.push(pic(`descent/${i + 1}-${dir}.svg`, [e.title, e.body, e.lead, e.note && `“${e.note}”`].filter(Boolean).join(' ')));
    }
    out.push('</details>');
  }
  return out.join('\n');
}

function deepBlock() {
  return [
    pic('descent/the-deep.svg', 'You reached the deep: a hall of crystal and gems, four floors down.'),
    `<p><a href="${PLAY}"><img src="docs/keys/play.svg" height="52" alt="Play the full game"></a></p>`,
    '<p><sub>The full cave never ends: new floors, monsters and gems on every run.<br>The keys below are the passages you did not take.</sub></p>',
  ].join('\n');
}

function descentBlock() {
  return [
    '<!-- DESCENT:START -->',
    '<div align="center">',
    floorBlock(0),
    `<p><sub><b>Lantern Deep</b> is drawn and animated in plain SVG, and played with nothing but the fold-outs GitHub allows. <a href="${PLAY}">The endless version</a> runs in your browser.</sub></p>`,
    '</div>',
    '<!-- DESCENT:END -->',
  ].join('\n');
}

function workBlock() {
  const cards = WORK.map((w) => `<a href="https://github.com/Codebater/${w.repo}"><img src="docs/work/${w.repo}.svg" width="400" alt="${esc(`${w.repo}: ${w.text}`)}"></a>`);
  const rows = [];
  for (let i = 0; i < cards.length; i += 2) rows.push(`<p>\n${cards[i]}\n${cards[i + 1] || ''}\n</p>`);
  return [
    '<!-- WORK:START -->',
    '<div align="center">',
    `<picture><img src="docs/work/heading.svg" width="840" alt="Selected work"></picture>`,
    ...rows,
    '</div>',
    '<!-- WORK:END -->',
  ].join('\n');
}

function replaceBlock(md, name, block) {
  const a = md.indexOf(`<!-- ${name}:START -->`);
  const b = md.indexOf(`<!-- ${name}:END -->`);
  if (a < 0) return `${md.trimEnd()}\n\n${block}\n`;
  if (b < a) throw new Error(`README has a broken ${name} block`);
  return md.slice(0, a) + block + md.slice(b + `<!-- ${name}:END -->`.length);
}

// ---------------------------------------------------------------- write

const files = {};
FLOORS.forEach((f, i) => {
  const n = i + 1;
  files[`descent/floor-${n}.svg`] = floorScene({ ...f, id: `f${n}`, floor: `FLOOR ${n} / 4`, label: f.alt });
  for (const [dir, end] of Object.entries(f.ends)) files[`descent/${n}-${dir}.svg`] = outcomeCard(f, n, dir, end);
});
files['descent/the-deep.svg'] = deepScene({
  label: 'You reached the deep: a hall of crystal and gems, four floors down.',
  title: 'You reached the deep.',
  subtitle: 'FOUR FLOORS DOWN, AND THE LANTERN STILL LIT',
  say: 'Close the passages to play again, or keep going in the endless version.',
});
files['keys/take-left.svg'] = key('Left passage', 'left');
files['keys/take-ahead.svg'] = key('Straight ahead', 'ahead');
files['keys/take-right.svg'] = key('Right passage', 'right');
files['keys/play.svg'] = key('Play the endless version', 'play');
files['work/heading.svg'] = heading('Selected work', 'OPEN SOURCE, BUILT END TO END');
for (const w of WORK) files[`work/${w.repo}.svg`] = workCard(w);

for (const [name, svg] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(path.join(DOCS, name)), { recursive: true });
  fs.writeFileSync(path.join(DOCS, name), svg);
}
let md = fs.readFileSync(README, 'utf8');
md = replaceBlock(md, 'DESCENT', descentBlock());
md = replaceBlock(md, 'WORK', workBlock());
fs.writeFileSync(README, md);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
for (const [name, svg] of Object.entries(files)) console.log(name.padEnd(28), kb(svg.length));
console.log('total', kb(Object.values(files).reduce((s, v) => s + v.length, 0)));
