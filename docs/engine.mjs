// Lantern Deep: the rules.
// Everything here is a pure function over a plain JSON state, deterministic from the
// seed, with no dependencies. The page (index.html) keeps that state in localStorage.

export const W = 21;
export const H = 12;
export const MAX_HP = 5;
export const MAX_OIL = 120;
export const START_OIL = 100;
export const OIL_FLASK = 50;
export const HEART_HEAL = 2;

export const DIRS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
  wait: [0, 0],
};

export const MONSTERS = {
  slime: { name: 'slime', hp: 2, dmg: 1, every: 2, erratic: 0, minDepth: 1, weight: 3 },
  bat: { name: 'cave bat', hp: 1, dmg: 1, every: 1, erratic: 0.45, minDepth: 2, weight: 2 },
  golem: { name: 'stone golem', hp: 3, dmg: 2, every: 2, erratic: 0, minDepth: 4, weight: 1 },
};

// ---------------------------------------------------------------- randomness

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0x9e3779b9;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// The state's own dice: each roll is keyed by a counter saved in the state,
// so replaying the same moves from the same state gives the same cave.
function roll(state) {
  state.rolls = (state.rolls || 0) + 1;
  return mulberry(hash(state.seed, 'roll', state.rolls))();
}

// ---------------------------------------------------------------- map helpers

export const key = (x, y) => y * W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const isWall = (map, x, y) => !inBounds(x, y) || map[y][x] === '#';
const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function bfs(isOpen, sx, sy) {
  const dist = new Map([[key(sx, sy), 0]]);
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    const d = dist.get(key(x, y));
    for (const [dx, dy] of N4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny) || dist.has(key(nx, ny)) || !isOpen(nx, ny)) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// ---------------------------------------------------------------- level generation

export function generateLevel(seed, depth) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const r = mulberry(hash(seed, 'level', depth, attempt));
    const edge = (x, y) => x === 0 || y === 0 || x === W - 1 || y === H - 1;

    // Cellular-automaton cave: noise, then four smoothing passes.
    let g = Array.from({ length: H }, (_, y) =>
      Array.from({ length: W }, (_, x) => edge(x, y) || r() < 0.45),
    );
    for (let pass = 0; pass < 4; pass++) {
      g = g.map((row, y) =>
        row.map((wall, x) => {
          if (edge(x, y)) return true;
          let n = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && g[y + dy][x + dx]) n++;
          return wall ? n >= 4 : n >= 5;
        }),
      );
    }

    // Keep only the largest open region so every tile can be reached.
    const seen = new Set();
    let region = [];
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        if (g[y][x] || seen.has(key(x, y))) continue;
        const dist = bfs((nx, ny) => !g[ny][nx], x, y);
        const cells = [...dist.keys()];
        cells.forEach((k) => seen.add(k));
        if (cells.length > region.length) region = cells;
      }
    if (region.length < 80) continue;
    const open = new Set(region);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!open.has(key(x, y))) g[y][x] = true;

    const cells = [...region].sort((a, b) => a - b).map((k) => ({ x: k % W, y: (k / W) | 0 }));
    const start = cells[Math.floor(r() * cells.length)];
    const dist = bfs((nx, ny) => !g[ny][nx], start.x, start.y);
    const far = Math.max(...dist.values());
    if (far < 12) continue;
    const ends = cells.filter((c) => dist.get(key(c.x, c.y)) === far);
    const stairs = ends[Math.floor(r() * ends.length)];

    const free = cells.filter(
      (c) => !(c.x === start.x && c.y === start.y) && !(c.x === stairs.x && c.y === stairs.y),
    );
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [free[i], free[j]] = [free[j], free[i]];
    }
    const take = (minDist) => {
      const i = free.findIndex((c) => dist.get(key(c.x, c.y)) >= minDist);
      return i < 0 ? null : free.splice(i, 1)[0];
    };

    const items = [];
    const place = (type, minDist) => {
      const c = take(minDist);
      if (c) items.push({ type, x: c.x, y: c.y });
    };
    for (let i = 0; i < 3 + Math.min(depth, 4); i++) place('gem', 2);
    place('oil', 4);
    if (depth >= 3 && r() < 0.5) place('oil', 4);
    if (depth >= 2) place('heart', 3);
    if (depth >= 2 && r() < 0.3) place('heart', 3);

    const pool = Object.entries(MONSTERS).filter(([, m]) => m.minDepth <= depth);
    const total = pool.reduce((s, [, m]) => s + m.weight, 0);
    const monsters = [];
    const count = Math.min(1 + Math.floor(depth * 0.75), 6);
    for (let i = 0; i < count; i++) {
      const c = take(6);
      if (!c) break;
      let pick = r() * total;
      let type = pool[0][0];
      for (const [name, m] of pool) {
        if ((pick -= m.weight) < 0) {
          type = name;
          break;
        }
      }
      monsters.push({ id: i + 1, type, x: c.x, y: c.y, hp: MONSTERS[type].hp, awake: false });
    }

    const crystals = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!g[y][x]) continue;
        // Crystals grow out of cliff faces, i.e. rock with open floor just below it.
        const faceBelow = y + 1 < H && !g[y + 1][x];
        if (faceBelow && r() < 0.16) crystals.push({ x, y, hue: Math.floor(r() * 3) });
      }

    return {
      map: g.map((row) => row.map((w) => (w ? '#' : '.')).join('')),
      start,
      stairs,
      items,
      monsters,
      crystals,
    };
  }
  throw new Error(`could not generate depth ${depth}`);
}

// ---------------------------------------------------------------- light

export const lightRadius = (oil) => 1.6 + 3.4 * (oil / MAX_OIL);

function lineOfSight(map, x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  while (!(x === x1 && y === y1)) {
    if (!(x === x0 && y === y0) && isWall(map, x, y)) return false;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return true;
}

export function computeVisible(map, hx, hy, radius) {
  const vis = new Set();
  const R = Math.ceil(radius);
  for (let y = hy - R; y <= hy + R; y++)
    for (let x = hx - R; x <= hx + R; x++) {
      if (!inBounds(x, y)) continue;
      if ((x - hx) ** 2 + (y - hy) ** 2 > radius * radius) continue;
      if (lineOfSight(map, hx, hy, x, y)) vis.add(key(x, y));
    }
  // Rock that frames a lit floor tile is lit too, so cave edges read cleanly.
  for (const k of [...vis]) {
    const x = k % W;
    const y = (k / W) | 0;
    if (isWall(map, x, y)) continue;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (inBounds(nx, ny) && isWall(map, nx, ny) && (nx - hx) ** 2 + (ny - hy) ** 2 <= (radius + 1) ** 2)
          vis.add(key(nx, ny));
      }
  }
  return vis;
}

function reveal(state) {
  const vis = computeVisible(state.level.map, state.hero.x, state.hero.y, lightRadius(state.hero.oil));
  const explored = state.level.explored.split('');
  for (const k of vis) explored[k] = '1';
  state.level.explored = explored.join('');
  for (const m of state.level.monsters) if (vis.has(key(m.x, m.y))) m.awake = true;
  return vis;
}

export function visibleSet(state) {
  return computeVisible(state.level.map, state.hero.x, state.hero.y, lightRadius(state.hero.oil));
}

// ---------------------------------------------------------------- runs and levels

function enterLevel(state, depth) {
  const lvl = generateLevel(state.seed, depth);
  state.depth = depth;
  state.level = {
    map: lvl.map,
    stairs: lvl.stairs,
    items: lvl.items,
    monsters: lvl.monsters,
    crystals: lvl.crystals,
    explored: '0'.repeat(W * H),
  };
  state.hero.x = lvl.start.x;
  state.hero.y = lvl.start.y;
  state.trail = [];
  reveal(state);
}

function startRun(state) {
  state.run = (state.run || 0) + 1;
  state.seed = hash(state.genesis, 'run', state.run);
  state.runTurn = 0;
  state.runGems = 0;
  state.runDelvers = [];
  state.hero = { x: 0, y: 0, hp: MAX_HP, oil: START_OIL, gems: 0, facing: 'right' };
  enterLevel(state, 1);
}

export function newGame(genesis = 'lantern-deep') {
  const state = {
    version: 1,
    genesis,
    turn: 0,
    rolls: 0,
    players: {},
    runs: [],
    log: [],
    processed: [],
    fx: [],
    hurt: false,
    last: null,
  };
  startRun(state);
  return state;
}

// ---------------------------------------------------------------- monsters

function monsterPhase(state, events) {
  const { level, hero } = state;
  const hits = [];
  const occupied = (x, y, self) => level.monsters.some((m) => m !== self && m.x === x && m.y === y);
  const toHero = bfs((x, y) => !isWall(level.map, x, y), hero.x, hero.y);

  for (const m of level.monsters) {
    const def = MONSTERS[m.type];
    if ((state.runTurn + m.id) % def.every !== 0) continue;

    const adjacent = Math.abs(m.x - hero.x) + Math.abs(m.y - hero.y) === 1;
    if (adjacent && m.awake) {
      hero.hp -= def.dmg;
      state.hurt = true;
      hits.push(def);
      if (hero.hp <= 0) {
        state.killer = def.name;
        break;
      }
      continue;
    }

    const steps = N4.map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })).filter(
      (c) => !isWall(level.map, c.x, c.y) && !occupied(c.x, c.y, m) && !(c.x === hero.x && c.y === hero.y),
    );
    if (!steps.length) continue;

    let next = null;
    const here = toHero.get(key(m.x, m.y)) ?? Infinity;
    if (m.awake && roll(state) >= def.erratic && here <= 12) {
      next = steps
        .filter((c) => (toHero.get(key(c.x, c.y)) ?? Infinity) < here)
        .sort((a, b) => toHero.get(key(a.x, a.y)) - toHero.get(key(b.x, b.y)))[0];
    } else if (roll(state) < (m.awake ? 1 : 0.3)) {
      next = steps[Math.floor(roll(state) * steps.length)];
    }
    if (next) {
      m.x = next.x;
      m.y = next.y;
    }
  }

  if (!hits.length) return;
  const dmg = hits.reduce((n, d) => n + d.dmg, 0);
  state.fx.push({ x: hero.x, y: hero.y, text: `-${dmg}`, color: '#ff5a6a' });
  if (hero.hp > 0) {
    events.push(hits.length === 1 ? `A ${hits[0].name} hits for ${dmg}.` : `Took ${hits.length} hits for ${dmg}.`);
  }
}

// ---------------------------------------------------------------- the turn

const PAST = { up: 'Stepped up.', down: 'Stepped down.', left: 'Stepped left.', right: 'Stepped right.', wait: 'Waited.' };

export function applyMove(state, login, dir, at = new Date().toISOString()) {
  if (!(dir in DIRS)) throw new Error(`unknown move ${dir}`);
  const { hero } = state;
  const events = [];
  state.fx = [];
  state.hurt = false;
  state.killer = null;
  const player = (state.players[login] ||= { moves: 0, gems: 0, kills: 0, descents: 0, deaths: 0, best: 1 });
  player.moves++;
  if (!state.runDelvers.includes(login)) state.runDelvers.push(login);
  const runBefore = state.run;

  let descended = false;
  const [dx, dy] = DIRS[dir];
  if (dx < 0) hero.facing = 'left';
  if (dx > 0) hero.facing = 'right';

  if (dir === 'wait') {
    events.push(PAST.wait);
  } else {
    const nx = hero.x + dx;
    const ny = hero.y + dy;
    const lvl = state.level;
    const foe = lvl.monsters.find((m) => m.x === nx && m.y === ny);
    if (foe) {
      const def = MONSTERS[foe.type];
      foe.hp -= 1;
      foe.awake = true;
      state.fx.push({ x: nx, y: ny, text: '-1', color: '#ffe08a' });
      if (foe.hp <= 0) {
        lvl.monsters = lvl.monsters.filter((m) => m !== foe);
        player.kills++;
        events.push(`Slew a ${def.name}.`);
      } else {
        events.push(`Struck a ${def.name}.`);
      }
    } else if (isWall(lvl.map, nx, ny)) {
      events.push('Bumped into rock.');
    } else {
      state.trail = [{ x: hero.x, y: hero.y }, ...(state.trail || [])].slice(0, 5);
      hero.x = nx;
      hero.y = ny;
      events.push(PAST[dir]);

      const item = lvl.items.find((i) => i.x === nx && i.y === ny);
      if (item?.type === 'gem') {
        hero.gems++;
        state.runGems++;
        player.gems++;
        state.fx.push({ x: nx, y: ny, text: '+1', color: '#7af0ff' });
        events.push(`Found a gem (${hero.gems}).`);
        lvl.items = lvl.items.filter((i) => i !== item);
      } else if (item?.type === 'oil') {
        hero.oil = Math.min(MAX_OIL, hero.oil + OIL_FLASK);
        state.fx.push({ x: nx, y: ny, text: 'OIL', color: '#ffc861' });
        events.push('Refilled the lantern.');
        lvl.items = lvl.items.filter((i) => i !== item);
      } else if (item?.type === 'heart') {
        if (hero.hp < MAX_HP) {
          hero.hp = Math.min(MAX_HP, hero.hp + HEART_HEAL);
          state.fx.push({ x: nx, y: ny, text: `+${HEART_HEAL}`, color: '#ff7a8a' });
          events.push('Drank a heart tonic.');
          lvl.items = lvl.items.filter((i) => i !== item);
        } else {
          events.push('Left the tonic for later.');
        }
      }

      if (nx === lvl.stairs.x && ny === lvl.stairs.y) {
        player.descents++;
        enterLevel(state, state.depth + 1);
        events.push(`Went down to depth ${state.depth}.`);
        descended = true;
      }
    }
  }

  hero.oil = Math.max(0, hero.oil - 1);
  if (!descended) {
    reveal(state);
    monsterPhase(state, events);
  }
  player.best = Math.max(player.best, state.depth);

  let died = false;
  if (hero.hp <= 0) {
    died = true;
    player.deaths++;
    const record = {
      run: state.run,
      depth: state.depth,
      gems: state.runGems,
      turns: state.runTurn + 1,
      killer: state.killer || 'the dark',
      delvers: state.runDelvers.length,
      lastStep: login,
      endedAt: at,
    };
    state.runs.unshift(record);
    state.runs = state.runs.slice(0, 50);
    events.push(`Fell to a ${record.killer} at depth ${record.depth}. A new delver lights a lantern.`);
    startRun(state);
  } else {
    reveal(state);
    state.runTurn++;
  }

  state.turn++;
  const entry = { turn: state.turn, run: runBefore, login, dir, text: events.join(' '), at, died, descended };
  state.log.unshift(entry);
  state.log = state.log.slice(0, 30);
  state.last = entry;
  return entry;
}

// ---------------------------------------------------------------- read-outs

export function bestRuns(state, n = 5) {
  return [...state.runs].sort((a, b) => b.depth - a.depth || b.gems - a.gems || a.run - b.run).slice(0, n);
}

export function topPlayers(state, n = 5) {
  return Object.entries(state.players)
    .map(([login, p]) => ({ login, ...p }))
    .sort((a, b) => b.moves - a.moves || b.gems - a.gems || a.login.localeCompare(b.login))
    .slice(0, n);
}
