#!/usr/bin/env node
// Lantern Deep runner.
//
//   node game/play.mjs            workflow, step 1: apply every open move issue (oldest first),
//                                 redraw the board and the README block. Nothing is posted yet.
//   node game/play.mjs --close    workflow, step 2, only after the commit is pushed: comment on
//                                 and close the issues step 1 took. If the push failed, the
//                                 issues stay open and the next run takes them again.
//   node game/play.mjs --local up left wait     try moves locally as "local"
//   node game/play.mjs --render                 redraw board + README from state.json
//   node game/play.mjs --reset                  start a brand-new game (state is replaced)
//
// Issue titles are untrusted input: they are only ever matched against MOVE below and
// never reach a shell.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIRS, MAX_HP, MAX_OIL, applyMove, newGame } from './engine.mjs';
import { renderBoard } from './render.mjs';
import { updateReadme } from './readme.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = path.join(ROOT, 'game');
const STATE = path.join(GAME, 'state.json');
const TMP = process.env.RUNNER_TEMP || os.tmpdir();
const PENDING = path.join(TMP, 'lantern-pending.json');
const MESSAGE = path.join(TMP, 'lantern-commit.txt');
const REPO = process.env.GITHUB_REPOSITORY || 'Codebater/Codebater';
const OWNER = REPO.split('/')[0];
const TOKEN = process.env.GITHUB_TOKEN;
const MOVE = /^\s*lantern\s*\|\s*([a-z]{1,10})\s*$/i;
const MAX_PER_RUN = 40;

// ---------------------------------------------------------------- GitHub

async function api(method, url, body) {
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'lantern-deep',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function openMoveIssues() {
  const found = [];
  for (let page = 1; page <= 5; page++) {
    const list = await api('GET', `/repos/${REPO}/issues?state=open&sort=created&direction=asc&per_page=100&page=${page}`);
    for (const i of list) if (!i.pull_request && MOVE.test(i.title)) found.push(i);
    if (list.length < 100) break;
  }
  // The list endpoint can lag behind new issues, so the issue that triggered this run
  // (or one named on a manual run) is also fetched directly by number.
  for (const n of extraIssueNumbers()) {
    if (found.some((i) => i.number === n)) continue;
    try {
      const i = await api('GET', `/repos/${REPO}/issues/${n}`);
      if (i.state === 'open' && !i.pull_request && MOVE.test(i.title)) found.push(i);
    } catch (e) {
      console.error(`issue ${n}: ${e.message}`);
    }
  }
  found.sort((a, b) => a.number - b.number);
  return found.slice(0, MAX_PER_RUN);
}

function extraIssueNumbers() {
  const nums = [];
  try {
    const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    if (Number.isInteger(event.issue?.number)) nums.push(event.issue.number);
  } catch {
    // no event file outside Actions
  }
  const asked = Number.parseInt(process.env.LANTERN_ISSUE || '', 10);
  if (Number.isInteger(asked) && asked > 0) nums.push(asked);
  return nums;
}

// The last delver's avatar is inlined: an SVG in a README <img> cannot fetch anything.
async function avatarData(url) {
  try {
    const u = new URL(url);
    u.searchParams.set('s', '64');
    const res = await fetch(u, { headers: { 'user-agent': 'lantern-deep' } });
    const type = (res.headers.get('content-type') || '').split(';')[0];
    if (!res.ok || !/^image\/(png|jpeg|gif|webp)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 40000 ? null : `data:${type};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

function output(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

// ---------------------------------------------------------------- files

const load = () => (fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : newGame(`${OWNER}-lantern`));

function save(state) {
  for (const f of fs.readdirSync(GAME)) if (/^board-\d+\.svg$/.test(f)) fs.unlinkSync(path.join(GAME, f));
  // A new file name per turn, so GitHub's image cache never shows a stale cave.
  const name = `board-${String(state.turn).padStart(6, '0')}.svg`;
  fs.writeFileSync(path.join(GAME, name), renderBoard(state, { avatar: state.lastAvatar }));
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 1)}\n`);
  updateReadme(path.join(ROOT, 'README.md'), state, `game/${name}`, REPO);
  return name;
}

function reply(state, entry) {
  const h = state.hero;
  const lines = [`**${entry.text}**`, ''];
  if (entry.died) {
    const r = state.runs[0];
    lines.push(`Run ${r.run} is in the record book: depth ${r.depth}, ${r.gems} gems, ${r.turns} steps, ${r.delvers} delvers.`, '');
  }
  lines.push(
    `Depth ${state.depth} · ❤️ ${h.hp}/${MAX_HP} · 💎 ${h.gems} · 🏮 ${Math.round((100 * h.oil) / MAX_OIL)}% · turn ${state.turn}`,
    '',
    `[Back to the cave](https://github.com/${OWNER}) and take another step.`,
  );
  return lines.join('\n');
}

// ---------------------------------------------------------------- modes

async function workflow() {
  if (!TOKEN) throw new Error('GITHUB_TOKEN is not set');
  const issues = await openMoveIssues();
  const state = load();
  const pending = [];
  const steps = [];
  let lastUser = null;

  for (const issue of issues) {
    if (state.processed.includes(issue.number)) {
      pending.push({ number: issue.number, ok: true, comment: null });
      continue;
    }
    const dir = issue.title.match(MOVE)[1].toLowerCase();
    state.processed = [issue.number, ...state.processed].slice(0, 500);
    if (!(dir in DIRS)) {
      pending.push({
        number: issue.number,
        ok: false,
        comment: `\`${dir}\` is not a move here. The arrows on [the profile](https://github.com/${OWNER}) open the right issue: \`lantern|up\`, \`down\`, \`left\`, \`right\` or \`wait\`.`,
      });
      continue;
    }
    const entry = applyMove(state, issue.user.login, dir, issue.created_at);
    pending.push({ number: issue.number, ok: true, comment: reply(state, entry) });
    steps.push(`@${issue.user.login} ${dir}`);
    lastUser = issue.user;
  }

  if (lastUser) state.lastAvatar = await avatarData(lastUser.avatar_url);
  const changed = pending.some((p) => p.comment !== null);
  if (changed) save(state);

  fs.writeFileSync(PENDING, JSON.stringify(pending));
  fs.writeFileSync(
    MESSAGE,
    `Lantern Deep: turn ${state.turn}\n\n${steps.length ? steps.join('\n') : 'Rejected an unknown move.'}\n`,
  );
  output('changed', changed ? 'true' : 'false');
  output('pending', pending.length ? 'true' : 'false');
  console.log(`issues ${issues.length}, steps ${steps.length}, turn ${state.turn}`);
}

async function close() {
  if (!fs.existsSync(PENDING)) return;
  const pending = JSON.parse(fs.readFileSync(PENDING, 'utf8'));
  for (const p of pending) {
    try {
      if (p.comment) await api('POST', `/repos/${REPO}/issues/${p.number}/comments`, { body: p.comment });
      await api('PATCH', `/repos/${REPO}/issues/${p.number}`, {
        state: 'closed',
        state_reason: p.ok ? 'completed' : 'not_planned',
      });
    } catch (e) {
      console.error(`issue ${p.number}: ${e.message}`);
    }
  }
  console.log(`closed ${pending.length}`);
}

function local(moves) {
  const state = load();
  for (const dir of moves) {
    const entry = applyMove(state, 'local', dir);
    console.log(`turn ${entry.turn}: ${entry.text}`);
  }
  console.log(`wrote game/${save(state)}`);
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--close') await close();
else if (mode === '--local') local(rest.length ? rest : ['wait']);
else if (mode === '--render') console.log(`wrote game/${save(load())}`);
else if (mode === '--reset') {
  fs.rmSync(STATE, { force: true });
  console.log(`wrote game/${save(load())}`);
} else await workflow();
