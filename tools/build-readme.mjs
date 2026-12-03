// Builds the profile README's pictures and writes them into it:
//   - the island: one animated SVG of a floating island with a landmark for every
//     project, living through a whole day (tools/island.mjs draws it);
//   - Side projects: one animated card per pinned repository.
// Writes docs/island.svg and docs/work/*.svg, and the README blocks between the HERO and
// WORK markers. Run after changing anything here: `npm run build` (needs `npm install` once).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { islandSVG } from './island.mjs';
import { measure, typesetter } from './type.mjs';
import { defs, r0, r1, rng } from './util.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(ROOT, 'docs');
const README = path.join(ROOT, 'README.md');

// ---------------------------------------------------------------- headings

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

// The same six as the profile's pinned repositories, in the pinned order.
const WORK = [
  {
    repo: 'duet',
    kicker: 'VOICE AI · PYTHON',
    text: 'A full-duplex voice agent built from small models on one laptop: its own echo canceller, replies in about 300 ms, barge-in.',
    tint: '#4fd6c8',
    motif: duetMotif,
  },
  {
    repo: 'folio',
    kicker: 'PAPERWIRE · iOS · SWIFT',
    text: 'Paperwire, an iPhone RSS reader. Syncs with your own FreshRSS and reads every article aloud offline, highlighting each word.',
    tint: '#f7d78c',
    motif: folioMotif,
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
    repo: 'travel-radar',
    kicker: 'AGENTS · TYPESCRIPT',
    text: 'A standing radar for award travel. Flights, hotel awards and packages, watched around the clock.',
    tint: '#7ee08f',
    motif: radarMotif,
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

// A page read aloud: the highlight steps word by word, the player's level meter moves.
function folioMotif(D, rnd) {
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const words = [];
  for (let l = 0; l < 5; l++) {
    const y = 182 + l * 30;
    const end = l === 4 ? 660 : 744;
    let x = 516;
    while (x < end - 26) {
      const w = Math.min(r0(22 + rnd() * 46), end - x);
      words.push([x, y, w]);
      x += w + 11;
    }
  }
  const per = 0.34;
  const dur = r1(words.length * per + 1.4);
  const key = [...words.map((_, i) => r3((i * per) / dur)), r3((words.length * per) / dur)].join(';');
  const last = words[words.length - 1];
  const vals = (f, end) => [...words.map(f), end].join(';');
  const step = (attr, v) => `<animate attributeName="${attr}" values="${v}" keyTimes="${key}" calcMode="discrete" dur="${dur}s" repeatCount="indefinite"/>`;
  let s = `<rect x="502" y="70" width="276" height="324" rx="24" fill="#000" opacity=".35"/><rect x="492" y="58" width="276" height="324" rx="24" fill="#f7f1e6"/>
<rect x="516" y="86" width="70" height="9" rx="4.5" fill="#9a4b1c"/><rect x="516" y="108" width="226" height="17" rx="5" fill="#2b2420"/><rect x="516" y="133" width="150" height="17" rx="5" fill="#2b2420"/>`;
  s += `<rect x="${words[0][0] - 5}" y="${words[0][1] - 10}" width="${words[0][2] + 10}" height="20" rx="6" fill="#f7d78c">${step('x', vals((w) => w[0] - 5, last[0] - 5))}${step('y', vals((w) => w[1] - 10, last[1] - 10))}${step('width', vals((w) => w[2] + 10, 0))}</rect>`;
  s += words.map(([x, y, w]) => `<rect x="${x}" y="${y - 5}" width="${w}" height="10" rx="5" fill="#2b2420" opacity=".78"/>`).join('');
  // the mini player
  s += `<rect x="512" y="336" width="236" height="32" rx="16" fill="#2b2420"/><rect x="528" y="345" width="4.5" height="14" rx="2" fill="#f7f1e6"/><rect x="536" y="345" width="4.5" height="14" rx="2" fill="#f7f1e6"/>`;
  for (let i = 0; i < 14; i++) {
    const hs = [4, 6 + rnd() * 12, 4, 6 + rnd() * 12, 4].map(r0);
    const d = r1(1.1 + rnd() * 0.6);
    const b = r1(-rnd() * 2);
    s += `<rect x="${556 + i * 12}" y="${352 - hs[0] / 2}" width="5" height="${hs[0]}" rx="2.5" fill="#f7d78c"><animate attributeName="height" values="${hs.join(';')}" dur="${d}s" begin="${b}s" repeatCount="indefinite"/><animate attributeName="y" values="${hs.map((v) => 352 - v / 2).join(';')}" dur="${d}s" begin="${b}s" repeatCount="indefinite"/></rect>`;
  }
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

const ISLAND_ALT =
  'A small floating island that lives through a whole day, from golden hour to night to morning. ' +
  'Each landmark is a side project: a radar station for travel-radar, a lighthouse for pocket4-luts, ' +
  'an open-air cinema for claude-film-skills, two people talking on a bench for duet, a giant phone for nokify and a newsstand with a radio mast for folio. The GRAPHIQ Studio building stands in the middle.';

// <picture> keeps GitHub from wrapping the image in a link to the raw file.
function heroBlock() {
  return [
    '<!-- HERO:START -->',
    '<div align="center">',
    `<picture><img src="docs/island.svg" width="840" alt="${esc(ISLAND_ALT)}"></picture>`,
    '<p><sub>One SVG, drawn and animated in code. A whole day passes on the island every 36 seconds.</sub></p>',
    '</div>',
    '<!-- HERO:END -->',
  ].join('\n');
}

function workBlock() {
  const cards = WORK.map((w) => `<a href="https://github.com/Codebater/${w.repo}"><img src="docs/work/${w.repo}.svg" width="400" alt="${esc(`${w.repo}: ${w.text}`)}"></a>`);
  const rows = [];
  for (let i = 0; i < cards.length; i += 2) rows.push(`<p>\n${cards[i]}\n${cards[i + 1] || ''}\n</p>`);
  return [
    '<!-- WORK:START -->',
    '<div align="center">',
    `<picture><img src="docs/work/heading.svg" width="840" alt="Side projects"></picture>`,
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

const files = { 'island.svg': islandSVG(), 'work/heading.svg': heading('Side projects', 'OPEN SOURCE, BUILT AFTER HOURS') };
for (const w of WORK) files[`work/${w.repo}.svg`] = workCard(w);

for (const [name, svg] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(path.join(DOCS, name)), { recursive: true });
  fs.writeFileSync(path.join(DOCS, name), svg);
}
let md = fs.readFileSync(README, 'utf8');
md = replaceBlock(md, 'HERO', heroBlock());
md = replaceBlock(md, 'WORK', workBlock());
fs.writeFileSync(README, md);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
for (const [name, svg] of Object.entries(files)) console.log(name.padEnd(28), kb(svg.length));
console.log('total', kb(Object.values(files).reduce((s, v) => s + v.length, 0)));
