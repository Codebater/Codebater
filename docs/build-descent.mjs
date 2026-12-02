// Builds "the descent", the Lantern Deep game played inside the profile README.
//
// A README cannot run scripts, but <details> opens and closes on a click, so each floor
// is a picture and three passages to open. One passage leads down: opening it shows the
// next floor inside it. The other two are a dead end with a note, or the end of the run.
// Writes docs/descent/*.svg and the README block between the DESCENT markers.
// Run by hand after changing a floor: `node docs/build-descent.mjs`.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { H, MAX_OIL, W, computeVisible, key } from './engine.mjs';
import { renderBoard, sprites } from './render.mjs';
import { textPath, textWidth } from './font.mjs';

const DOCS = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DOCS, 'descent');
const README = path.join(DOCS, '..', 'README.md');
const START = '<!-- DESCENT:START -->';
const END = '<!-- DESCENT:END -->';
const PLAY = 'https://codebater.github.io/Codebater/';
const T = 40;
const HERO = { x: 10, y: 9 };
// Where each passage's clue sits (in the lantern light), and the passage's centre line.
const MOUTH = { left: { x: 7, y: 6 }, ahead: { x: 10, y: 5 }, right: { x: 13, y: 6 } };
const COL = { left: 7 * 40, ahead: 10 * 40 + 20, right: 14 * 40 };
const ORDER = ['left', 'ahead', 'right'];
const SAY = { left: 'the left passage', ahead: 'the passage ahead', right: 'the right passage' };

// ---------------------------------------------------------------- the floors

// One junction: three passages up from a hall, the delver just below it.
const JUNCTION = [
  '#####################',
  '######..##.##..######',
  '######..##.##..######',
  '######..##.##..######',
  '######..#...#..######',
  '######..#...#..######',
  '#####...#...#...#####',
  '####.............####',
  '#####...........#####',
  '########.....########',
  '#########...#########',
  '#####################',
];

const THE_DEEP = [
  '#####################',
  '#####################',
  '#####################',
  '#####################',
  '#####################',
  '#####.....###.....###',
  '####...............##',
  '###...............###',
  '###...............###',
  '####.............####',
  '######.........######',
  '#####################',
];

const FLOORS = [
  {
    depth: 1,
    oil: 120,
    way: 'right',
    text: 'FLOOR 1 OF 4. THE WAY DOWN IS WHERE THE COLD AIR COMES FROM.',
    alt: 'Floor 1 of 4. Three passages lead on: a slime waits at the mouth of the left one, a gem glints in the one ahead, and cold air drifts out of the right one.',
    monsters: [{ type: 'slime', ...MOUTH.left }],
    items: [{ type: 'gem', ...MOUTH.ahead }],
    crystals: [{ x: 12, y: 6, hue: 0 }, { x: 4, y: 6, hue: 1 }],
    cold: ['right'],
    eyes: [],
    ends: {
      left: { dead: true, sprite: 'slime', title: 'THE LANTERN WENT OUT', line: 'THE SLIME AT THE MOUTH OF THE PASSAGE WAS NOT ASLEEP.' },
      ahead: { sprite: 'gem', title: '+1 GEM. A DEAD END.', line: "SCRATCHED IN THE ROCK: 'WHEN TWO PASSAGES BREATHE COLD, TRUST THE QUIET ONE.'" },
    },
  },
  {
    depth: 3,
    oil: 110,
    way: 'left',
    text: 'FLOOR 2 OF 4. EYES IN THE DARK MEAN A DEAD END.',
    alt: 'Floor 2 of 4. Cold air drifts out of the left passage, a cave bat hangs in the one ahead, and an oil flask lies in the right one.',
    monsters: [{ type: 'bat', ...MOUTH.ahead }],
    items: [{ type: 'oil', ...MOUTH.right }],
    crystals: [{ x: 15, y: 5, hue: 1 }, { x: 8, y: 6, hue: 2 }],
    cold: ['left'],
    eyes: [],
    ends: {
      ahead: { dead: true, sprite: 'bat', title: 'THE LANTERN WENT OUT', line: 'THE CAVE BAT WENT FOR THE FLAME FIRST.' },
      right: { sprite: 'oil', title: 'OIL, AND A DEAD END.', line: "A NOTE PINNED TO THE WALL: 'WHEN THE LIGHT FAILS, KEEP TO THE LEFT WALL.'" },
    },
  },
  {
    depth: 5,
    oil: 100,
    way: 'ahead',
    text: 'FLOOR 3 OF 4. TWO PASSAGES BREATHE COLD. LOOK CLOSELY.',
    alt: 'Floor 3 of 4. A gem lies at the mouth of the left passage. Cold air drifts out of the passage ahead and out of the right one, where something blinks far back in the dark.',
    monsters: [],
    items: [{ type: 'gem', ...MOUTH.left }],
    crystals: [{ x: 5, y: 5, hue: 0 }, { x: 4, y: 6, hue: 2 }, { x: 8, y: 6, hue: 1 }, { x: 16, y: 6, hue: 0 }],
    cold: ['ahead', 'right'],
    eyes: ['right'],
    ends: {
      left: { sprite: 'gem', title: '+1 GEM. A DEAD END.', line: 'AMETHYST, A GEM, AND NO WAY ON. THE AIR HERE IS WARM AND STILL.' },
      right: { dead: true, sprite: 'bat', title: 'THE LANTERN WENT OUT', line: 'THE COLD AIR CAME FROM A BAT ROOST. THE EYES WERE THE CLUE.' },
    },
  },
  {
    depth: 7,
    oil: 4,
    way: 'left',
    text: 'FLOOR 4 OF 4. THE LANTERN IS ALMOST OUT. YOU CANNOT SEE THE WAY.',
    alt: 'Floor 4 of 4. The lantern is almost out and the three passages are lost in the dark.',
    monsters: [],
    items: [],
    crystals: [],
    cold: [],
    eyes: [],
    dark: true,
    ends: {
      ahead: { dead: true, sprite: 'golem', title: 'THE LANTERN WENT OUT', line: 'A STONE GOLEM STOOD IN THE PASSAGE. YOU NEVER SAW IT.' },
      right: { dead: true, sprite: 'water', title: 'THE LANTERN WENT OUT', line: 'THE ROOTS GAVE WAY TO DEEP WATER. LANTERNS DO NOT FLOAT.' },
    },
  },
];

// ---------------------------------------------------------------- scenes

const r1 = (v) => Math.round(v * 10) / 10;

// Cold air: pale motes drifting out of a passage toward the delver.
function coldAir(dir, i) {
  const m = MOUTH[dir];
  const x0 = COL[dir];
  let s = `<ellipse cx="${x0}" cy="${(m.y - 0.5) * T}" rx="30" ry="70" fill="#8fe9ff" opacity=".14" filter="url(#bloom)"><animate attributeName="opacity" values=".08;.22;.08" dur="3.2s" repeatCount="indefinite"/></ellipse>`;
  for (let k = 0; k < 12; k++) {
    const x = r1(x0 - 16 + ((k * 7 + i * 5) % 32));
    const dur = r1(2.6 + ((k * 13) % 9) / 6);
    const begin = r1(-((k * 0.37 + i * 0.2) % dur));
    const drift = ((k % 3) - 1) * 6;
    s += `<rect x="${x}" y="${4 * T + 4}" width="3.5" height="3.5" fill="#d4f8ff" opacity="0">
<animate attributeName="opacity" values="0;.9;.7;0" keyTimes="0;.2;.7;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>
<animateTransform attributeName="transform" type="translate" values="0 0;${drift} ${(m.y + 1.6 - 4) * T}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></rect>`;
  }
  return s;
}

// Eyes far back in a passage, blinking.
function darkEyes(dir) {
  const x = COL[dir];
  const y = 4 * T + 14;
  return `<g><animate attributeName="opacity" values="1;1;0;1;1;1" keyTimes="0;.55;.6;.65;.9;1" dur="3.1s" repeatCount="indefinite"/>
<circle cx="${x - 5}" cy="${y}" r="4" fill="#ff4a64" opacity=".45" filter="url(#soft)"/><circle cx="${x + 5}" cy="${y}" r="4" fill="#ff4a64" opacity=".45" filter="url(#soft)"/>
<rect x="${x - 6.5}" y="${y - 1.5}" width="3" height="3" fill="#ff8a9c"/><rect x="${x + 3.5}" y="${y - 1.5}" width="3" height="3" fill="#ff8a9c"/></g>`;
}

// A small plate under each passage with its name, so the picture matches the keys.
function label(dir) {
  const name = { left: 'LEFT', ahead: 'AHEAD', right: 'RIGHT' }[dir];
  const s = 1.4;
  const w = textWidth(name, s) + 12;
  const cx = COL[dir];
  const y = 7 * T + 8;
  return `<rect x="${r1(cx - w / 2)}" y="${y}" width="${r1(w)}" height="${r1(7 * s + 8)}" rx="4" fill="#07060b" opacity=".78" stroke="#ffc861" stroke-opacity=".35"/>
<path fill="#ffd88a" d="${textPath(name, r1(cx - textWidth(name, s) / 2), y + 4, s)}"/>`;
}

function sceneState(f, map, hero, { all = !f.dark } = {}) {
  const vis = computeVisible(map, hero.x, hero.y, 1.6 + (3.4 * f.oil) / MAX_OIL);
  // Only what the camera frames (rows 4-11, columns 3-17) is drawn, which keeps the file small.
  const inView = (k) => ((k / W) | 0) >= 4 && k % W >= 3 && k % W <= 17;
  const explored = Array.from({ length: W * H }, (_, k) => ((all ? inView(k) : vis.has(k)) ? '1' : '0')).join('');
  return {
    version: 1,
    seed: `descent-${f.depth}`,
    depth: f.depth,
    run: 1,
    turn: 0,
    runs: [],
    players: {},
    log: [],
    fx: [],
    hurt: false,
    last: null,
    trail: [],
    hero: { ...hero, hp: 5, oil: f.oil, gems: f.gems || 0, facing: 'right' },
    level: {
      map,
      explored,
      stairs: { x: 10, y: 1 },
      items: f.items,
      monsters: f.monsters.map((m, i) => ({ id: i + 1, hp: 9, awake: true, ...m })),
      crystals: f.crystals,
    },
  };
}

function floorScene(f, n) {
  let overlay = '';
  f.cold.forEach((dir, i) => (overlay += coldAir(dir, i)));
  f.eyes.forEach((dir) => (overlay += darkEyes(dir)));
  ORDER.forEach((dir) => (overlay += label(dir)));
  return renderBoard(sceneState(f, JUNCTION, HERO), {
    idle: f.text,
    overlay,
    corner: [`FLOOR ${n}`, 'OF 4'],
  });
}

function deepScene() {
  const f = {
    depth: 8,
    oil: 110,
    gems: 0,
    items: [
      [5, 8], [7, 6], [8, 9], [12, 6], [14, 8], [16, 7], [6, 7], [13, 9], [15, 6], [11, 7],
    ].map(([x, y]) => ({ type: 'gem', x, y })),
    monsters: [],
    crystals: [[6, 4], [8, 4], [14, 4], [16, 4], [10, 5], [11, 5], [12, 5], [3, 6], [18, 5]].map(([x, y], i) => ({ x, y, hue: i % 3 })),
  };
  return renderBoard(sceneState(f, THE_DEEP, { x: 10, y: 10 }), {
    idle: 'YOU MADE IT. CLOSE THE PASSAGES TO PLAY AGAIN, OR KEEP GOING IN THE FULL CAVE BELOW.',
    banner: { title: 'YOU REACHED THE DEEP', sub: 'FOUR FLOORS DOWN, AND THE LANTERN STILL LIT' },
    corner: ['THE', 'DEEP'],
  });
}

// ---------------------------------------------------------------- outcome cards

function wrapText(text, max) {
  const out = [''];
  for (const word of text.split(/\s+/)) {
    const cur = out[out.length - 1];
    if (!cur) out[out.length - 1] = word;
    else if (cur.length + 1 + word.length <= max) out[out.length - 1] = `${cur} ${word}`;
    else out.push(word);
  }
  return out;
}

function spriteFor(name) {
  if (name === 'water') {
    const wave = (y, o) =>
      `<path d="M2 ${y}q5 -5 9 0t9 0t9 0t9 0" fill="none" stroke="#59b8ff" stroke-width="3" opacity="${o}" shape-rendering="geometricPrecision"><animateTransform attributeName="transform" type="translate" values="0 0;-4 0;0 0" dur="2s" repeatCount="indefinite"/></path>`;
    return `${wave(14, 1)}${wave(24, 0.7)}${wave(34, 0.45)}`;
  }
  if (name === 'gem') return sprites.gem(0, 0, 7);
  if (name === 'oil') return sprites.flask(0, 0);
  return sprites.monster({ id: 1, type: name, x: 0, y: 0, hp: 9, awake: true }, 0);
}

function outcomeCard(end) {
  const lines = wrapText(end.line, 52);
  const hint = end.dead ? 'CLOSE THIS PASSAGE AND TRY ANOTHER ONE.' : 'NO WAY ON. CLOSE THIS PASSAGE AND TRY ANOTHER ONE.';
  const h = 30 + 21 + 16 + lines.length * 22 + 10 + 14 + 26;
  const tx = 150;
  let body = '';
  lines.forEach((line, i) => (body += `<path fill="#d9d0e8" d="${textPath(line, tx, 30 + 21 + 16 + i * 22, 2)}"/>`));
  const accent = end.dead ? '#ff8a8a' : '#ffd88a';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 ${h}" width="840" height="${h}" shape-rendering="crispEdges">
<defs><radialGradient id="halo"><stop offset="0" stop-color="${end.dead ? '#ff4a64' : '#ffc861'}" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
<rect x=".5" y=".5" width="839" height="${h - 1}" rx="14" fill="#0b0910" stroke="#2c2438"/>
<rect x="14" y=".5" width="812" height="1" fill="${accent}" opacity=".3"/>
<circle cx="75" cy="${h / 2}" r="58" fill="url(#halo)"/>
<g transform="translate(39 ${r1(h / 2 - 36)}) scale(1.8)">${spriteFor(end.sprite)}</g>
<path fill="${accent}" d="${textPath(end.title, tx, 30, 3)}"/>
${body}
<path fill="#8f82ad" d="${textPath(hint, tx, h - 26 - 14, 2)}"/>
</svg>
`;
}

// ---------------------------------------------------------------- README block

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const pic = (file, alt, attrs = 'width="840"') =>
  `<picture><img src="docs/${file.includes('/') ? file : `descent/${file}`}" ${attrs} alt="${esc(alt)}"></picture>`;
// 'THE LANTERN WENT OUT' -> 'The lantern went out', for alt text.
const sentence = (s) => s.toLowerCase().replace(/(^|[.!?:]\s+|')([a-z])/g, (m, p, c) => p + c.toUpperCase());

function passageKey(dir) {
  return `<summary>${pic(`keys/take-${dir}.svg`, `Take ${SAY[dir]}`, 'height="52"')}</summary>`;
}

function floorBlock(i) {
  const f = FLOORS[i];
  const out = [pic(`floor-${i + 1}.svg`, f.alt)];
  if (i === 0) out.push('<p><sub>Open a passage to take it. Close it again to back out.</sub></p>');
  for (const dir of ORDER) {
    out.push('<details>', passageKey(dir));
    if (dir === f.way) {
      out.push(i + 1 < FLOORS.length ? floorBlock(i + 1) : deepBlock());
    } else {
      const end = f.ends[dir];
      out.push(pic(`${i + 1}-${dir}.svg`, `${sentence(end.title).replace(/([^.])$/, '$1.')} ${sentence(end.line)}`));
    }
    out.push('</details>');
  }
  return out.join('\n');
}

function deepBlock() {
  return [
    pic('the-deep.svg', 'You reached the deep: a cave full of gems and crystals, four floors down.'),
    `<p><a href="${PLAY}"><img src="docs/keys/play.svg" height="56" alt="Keep going in the full game"></a></p>`,
    '<p><sub>The full cave never ends: new floors, monsters and gems every run, in your browser.<br>The keys below this are the passages you did not take.</sub></p>',
  ].join('\n');
}

function readmeBlock() {
  return [
    START,
    '<div align="center">',
    floorBlock(0),
    `<p><sub><b>Lantern Deep</b> is a small cave crawler we built in plain JavaScript. You can play the descent right here, or <a href="${PLAY}">roam the full cave</a> in your browser.</sub></p>`,
    '</div>',
    END,
  ].join('\n');
}

// ---------------------------------------------------------------- write

fs.mkdirSync(OUT, { recursive: true });
const files = {};
FLOORS.forEach((f, i) => {
  files[`floor-${i + 1}.svg`] = floorScene(f, i + 1);
  for (const [dir, end] of Object.entries(f.ends)) files[`${i + 1}-${dir}.svg`] = outcomeCard(end);
});
files['the-deep.svg'] = deepScene();
for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), svg);

const md = fs.readFileSync(README, 'utf8');
const a = md.indexOf(START);
const b = md.indexOf(END);
if (a < 0 || b < a) throw new Error('README has no DESCENT markers');
fs.writeFileSync(README, `${md.slice(0, a)}${readmeBlock()}${md.slice(b + END.length)}`);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const total = Object.values(files).reduce((s, v) => s + v.length, 0);
console.log(`wrote ${Object.keys(files).length} images (${kb(total)}) and the README block`);
