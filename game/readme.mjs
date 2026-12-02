// Lantern Deep: writes the game block of the profile README between two markers.

import fs from 'node:fs';
import { MAX_HP, MAX_OIL, MONSTERS, key, visibleSet, bestRuns, topPlayers } from './engine.mjs';
import { biomeFor } from './render.mjs';

export const START = '<!-- LANTERN:START -->';
export const END = '<!-- LANTERN:END -->';

const ICON = { up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️', wait: '⏳' };
const LABEL = { up: 'Step up', down: 'Step down', left: 'Step left', right: 'Step right', wait: 'Wait a turn' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cell = (s) => String(s).replace(/\|/g, '\\|');
const when = (iso) => iso.slice(0, 16).replace('T', ' ');
const user = (login) => `[@${login}](https://github.com/${login})`;

export function moveLink(repo, dir) {
  const owner = repo.split('/')[0];
  const body = [
    'Just press **Create**. The title is your move, nothing else to type.',
    '',
    `Within a minute a GitHub Action takes the step, redraws the cave on [the profile](https://github.com/${owner}) and closes this issue.`,
  ].join('\n');
  return `https://github.com/${repo}/issues/new?title=${encodeURIComponent(`lantern|${dir}`)}&body=${encodeURIComponent(body)}`;
}

function where(p, h) {
  const dx = p.x - h.x;
  const dy = p.y - h.y;
  const parts = [];
  if (dy) parts.push(`${Math.abs(dy)} ${dy < 0 ? 'up' : 'down'}`);
  if (dx) parts.push(`${Math.abs(dx)} ${dx < 0 ? 'left' : 'right'}`);
  return parts.join(' and ');
}

// The board's alt text: what a sighted player would read off the picture.
export function describe(state) {
  const h = state.hero;
  const vis = visibleSet(state);
  const lvl = state.level;
  const seen = [];
  for (const m of lvl.monsters) if (vis.has(key(m.x, m.y))) seen.push(`a ${MONSTERS[m.type].name} ${where(m, h)}`);
  const names = { gem: 'a gem', oil: 'an oil flask', heart: 'a heart tonic' };
  for (const i of lvl.items) if (vis.has(key(i.x, i.y))) seen.push(`${names[i.type]} ${where(i, h)}`);
  if (vis.has(key(lvl.stairs.x, lvl.stairs.y))) seen.push(`the stairs down ${where(lvl.stairs, h)}`);
  const light = seen.length ? `In the lantern light: ${seen.join(', ')}.` : 'Nothing else in the lantern light.';
  return `Lantern Deep, turn ${state.turn}. The delver is at depth ${state.depth}, ${biomeFor(state.depth).name}, with ${h.hp} of ${MAX_HP} hearts, ${h.gems} gems and the lantern at ${Math.round((100 * h.oil) / MAX_OIL)}%. ${light}`;
}

export function block(state, board, repo) {
  const button = (dir) =>
    `<a href="${moveLink(repo, dir)}"><img src="game/keys/${dir}.svg" width="64" alt="${LABEL[dir]}"></a>`;
  const delvers = Object.keys(state.players).length;
  const out = [];

  out.push(
    '<p align="center">',
    `  <img src="${board}" width="840" alt="${esc(describe(state))}">`,
    '</p>',
    '',
    '<p align="center">',
    `  ${button('up')}<br>`,
    `  ${button('left')}`,
    `  ${button('wait')}`,
    `  ${button('right')}<br>`,
    `  ${button('down')}`,
    '</p>',
    '',
    '<p align="center">',
    '  <b>One delver, played by everyone who passes through.</b><br>',
    '  Press an arrow, then <b>Create</b> on the issue that opens. A GitHub Action takes the step,<br>',
    '  redraws the cave and closes the issue, usually within a minute.',
    '</p>',
    '',
  );

  out.push('<details>', '<summary><b>How to play</b></summary>', '<br>', '');
  out.push(
    '- Walk into a monster to strike it. Slimes are slow, cave bats flit about, stone golems hit for two.',
    '- Gems are the score. The lantern burns a little oil every step, so pick up flasks to keep the light wide. Heart tonics heal.',
    '- Take the stairs to go deeper. Every two floors the cave changes.',
    '- When the delver falls, the run goes into the record book and a fresh delver starts again at depth 1.',
    '- Opening an issue needs a GitHub account. The game state is plain JSON in [`game/state.json`](game/state.json), the rules are in [`game/engine.mjs`](game/engine.mjs).',
    '',
    '</details>',
    '',
  );

  if (state.log.length) {
    out.push('**Latest steps**', '', '| | Delver | What happened | When (UTC) |', '|:-:|---|---|---|');
    for (const e of state.log.slice(0, 5)) {
      out.push(`| ${ICON[e.dir]} | ${user(e.login)} | ${cell(e.text)} | ${when(e.at)} |`);
    }
  } else {
    out.push('<p align="center"><i>No steps yet. The first one is yours.</i></p>');
  }
  out.push('');

  const runs = bestRuns(state, 5);
  const top = topPlayers(state, 5);
  out.push(
    '<details>',
    `<summary><b>Record book</b> · run ${state.run} · ${delvers} ${delvers === 1 ? 'delver' : 'delvers'} so far</summary>`,
    '<br>',
    '',
  );
  if (top.length) {
    out.push('**Most steps**', '', '| Delver | Steps | Gems | Monsters | Deepest |', '|---|--:|--:|--:|--:|');
    for (const p of top) out.push(`| ${user(p.login)} | ${p.moves} | ${p.gems} | ${p.kills} | ${p.best} |`);
    out.push('');
  }
  if (runs.length) {
    out.push('**Deepest runs**', '', '| Run | Depth | Gems | Steps | Fell to | Delvers |', '|--:|--:|--:|--:|---|--:|');
    for (const r of runs) out.push(`| ${r.run} | ${r.depth} | ${r.gems} | ${r.turns} | ${r.killer} | ${r.delvers} |`);
    out.push('');
  } else {
    out.push('_No run has ended yet._', '');
  }
  out.push('</details>');
  return out.join('\n');
}

export function updateReadme(file, state, board, repo) {
  const md = fs.readFileSync(file, 'utf8');
  const i = md.indexOf(START);
  const j = md.indexOf(END);
  if (i < 0 || j < i) throw new Error('README has no LANTERN markers');
  const next = `${md.slice(0, i)}${START}\n${block(state, board, repo)}\n${md.slice(j)}`;
  fs.writeFileSync(file, next);
}
