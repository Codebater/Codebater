// Real typography for SVGs shown through <img>: such an SVG cannot load web fonts, so
// every line of text is set here with opentype.js and written out as path outlines.
// The fonts are Instrument Serif and Geist (SIL Open Font License, see tools/fonts/).

import fs from 'node:fs';
import opentype from 'opentype.js';

const load = (file) => {
  const b = fs.readFileSync(new URL(`./fonts/${file}`, import.meta.url));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

export const FONTS = {
  serif: load('InstrumentSerif-Regular.woff'),
  italic: load('InstrumentSerif-Italic.woff'),
  sans: load('Geist-Medium.ttf'),
  semi: load('Geist-SemiBold.ttf'),
  mono: load('GeistMono-Medium.ttf'),
};

const fontOf = (f) => (typeof f === 'string' ? FONTS[f] : f);

// Lays the glyphs out along a line; tracking is in ems, like CSS letter-spacing.
function layout(font, text, size, tracking) {
  const scale = size / font.unitsPerEm;
  const glyphs = font.stringToGlyphs(text);
  const pos = [];
  let x = 0;
  glyphs.forEach((g, i) => {
    pos.push(x);
    x += (g.advanceWidth || 0) * scale;
    if (i < glyphs.length - 1) x += font.getKerningValue(g, glyphs[i + 1]) * scale + tracking * size;
  });
  return { glyphs, pos, width: x };
}

export function measure(f, text, size, tracking = 0) {
  return layout(fontOf(f), text, size, tracking).width;
}

// One line of text as path data. anchor is start, middle or end, like SVG text.
export function text(f, str, { x = 0, y = 0, size = 16, anchor = 'start', tracking = 0 } = {}) {
  const font = fontOf(f);
  const { glyphs, pos, width } = layout(font, str, size, tracking);
  const x0 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  return glyphs.map((g, i) => g.getPath(x0 + pos[i], y, size).toPathData(1)).join('');
}

// Greedy word wrap to a pixel width.
export function wrap(f, str, size, maxWidth, tracking = 0) {
  const lines = [];
  let cur = '';
  for (const word of str.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && measure(f, next, size, tracking) > maxWidth) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

// A block of wrapped lines as one path; returns the path data and the height used.
export function paragraph(f, str, { x = 0, y = 0, size = 16, width = 400, leading = 1.35, anchor = 'start', tracking = 0 } = {}) {
  const lines = wrap(f, str, size, width, tracking);
  const d = lines.map((line, i) => text(f, line, { x, y: y + i * size * leading, size, anchor, tracking })).join('');
  return { d, lines: lines.length, height: lines.length * size * leading };
}

// For one SVG: each glyph's outline is defined once and placed with <use>, so a page of
// text costs a few bytes per letter instead of a full outline per letter.
const r1 = (v) => Math.round(v * 10) / 10;
export function typesetter() {
  const defs = new Map();
  const ids = new Map();
  const set = (f, str, { x = 0, y = 0, size = 16, anchor = 'start', tracking = 0, fill = '#fff', opacity } = {}) => {
    const font = fontOf(f);
    const key = typeof f === 'string' ? f : font.names.fullName?.en;
    const { glyphs, pos, width } = layout(font, str, size, tracking);
    const x0 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
    let out = '';
    glyphs.forEach((g, i) => {
      if (g.index === 0 && str[i] !== ' ') console.warn(`no glyph for "${str[i]}" in ${key}`);
      const k = `${key}|${size}|${g.index}`;
      if (!ids.has(k)) {
        const d = g.getPath(0, 0, size).toPathData(1);
        const id = d ? `g${ids.size.toString(36)}` : null;
        ids.set(k, id);
        if (id) defs.set(id, `<path id="${id}" d="${d}"/>`);
      }
      const id = ids.get(k);
      if (id) out += `<use href="#${id}" x="${r1(x0 + pos[i])}" y="${r1(y)}"/>`;
    });
    return `<g fill="${fill}"${opacity != null ? ` fill-opacity="${opacity}"` : ''}>${out}</g>`;
  };
  return {
    text: set,
    paragraph(f, str, { y = 0, size = 16, width = 400, leading = 1.35, ...rest } = {}) {
      const lines = wrap(f, str, size, width, rest.tracking || 0);
      const svg = lines.map((l, i) => set(f, l, { ...rest, y: y + i * size * leading, size })).join('');
      return { svg, lines: lines.length, height: lines.length * size * leading };
    },
    defs: () => [...defs.values()].join(''),
  };
}
