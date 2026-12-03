// Small helpers shared by the picture builders.

export const r0 = Math.round;
export const r1 = (v) => Math.round(v * 10) / 10;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// A seeded random number generator, so every build draws the same pictures.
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

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => {
  const B = rgb(b);
  return hex(rgb(a).map((v, i) => v + (B[i] - v) * t));
};
export const shade = (c, k) => hex(rgb(c).map((v) => v * k));
export function ramp(stops, t) {
  const x = clamp(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mix(stops[i], stops[i + 1], x - i);
}

// Gradients and other <defs>, each defined once per SVG under a prefixed id.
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
