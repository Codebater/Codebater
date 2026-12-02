// Builds docs/preview.svg, the still of the cave the profile README shows above the
// PLAY key. A test delver plays a fixed seed until the scene is worth a look.
// Runs by hand after a change to the rules or the look: `node docs/build-preview.mjs`.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIRS, W, MAX_HP, applyMove, isWall, key, newGame, visibleSet } from './engine.mjs';
import { renderBoard } from './render.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'preview.svg');
const SEED = 'codebater-preview-3';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const toward = (h, x, y) => Object.entries(DIRS).find(([, [dx, dy]]) => h.x + dx === x && h.y + dy === y)[0];

// Fights what is next to it, otherwise walks to the nearest loot, unexplored edge or stairs.
function botMove(s, rand) {
  const { level, hero: h } = s;
  const near = level.monsters.find((m) => Math.abs(m.x - h.x) + Math.abs(m.y - h.y) === 1);
  if (near) return toward(h, near.x, near.y);
  const ex = level.explored;
  const open = (x, y) => ex[key(x, y)] === '1' && !isWall(level.map, x, y);
  const gemsLeft = level.items.some((i) => i.type === 'gem' && ex[key(i.x, i.y)] === '1');
  const goal = (x, y) =>
    level.items.some((i) => i.x === x && i.y === y && (i.type !== 'heart' || h.hp < MAX_HP)) ||
    (!gemsLeft && x === level.stairs.x && y === level.stairs.y) ||
    [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => ex[key(x + dx, y + dy)] === '0');
  const prev = new Map([[key(h.x, h.y), null]]);
  const q = [[h.x, h.y]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (i > 0 && goal(x, y)) {
      let k = key(x, y);
      while (prev.get(k) !== key(h.x, h.y)) k = prev.get(k);
      return toward(h, k % W, (k / W) | 0);
    }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (prev.has(key(nx, ny)) || !open(nx, ny)) continue;
      prev.set(key(nx, ny), key(x, y));
      q.push([nx, ny]);
    }
  }
  return ['up', 'down', 'left', 'right'][Math.floor(rand() * 4)];
}

// A good still: past the first floor, lantern still bright, a monster and loot in the light.
function worthALook(s) {
  if (s.depth < 3 || s.hero.hp < 4 || s.hero.oil < 70) return false;
  const vis = visibleSet(s);
  const seen = (p) => vis.has(key(p.x, p.y));
  return s.level.monsters.some(seen) && s.level.items.filter(seen).length >= 2;
}

const rand = rng(7);
const state = newGame(SEED);
let found = false;
for (let i = 0; i < 4000 && !found; i++) {
  applyMove(state, 'preview', botMove(state, rand));
  found = state.run === 1 && worthALook(state);
}
if (!found) throw new Error('no good still in 4000 steps; try another SEED');

// A clean frame: no banner, hit flash or floating text, and the footer invites play.
state.last = null;
state.fx = [];
state.hurt = false;
fs.writeFileSync(OUT, renderBoard(state, { idle: 'PLAY IT IN YOUR BROWSER. NO SIGN-IN, NO INSTALL.' }));
console.log(`wrote ${OUT}: depth ${state.depth}, turn ${state.turn}, ${state.hero.gems} gems`);
