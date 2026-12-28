// Decorative line work. Every shape is a list of absolute M/L/C/Z commands so the
// SVG and PDF renderers can both draw it as true vector artwork.

const K = 0.5523;

/** Repeatable "randomness", so a poster never changes between preview and export. */
function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 - 0.5; };
}

/** Smooth curve through points (Catmull-Rom converted to Béziers). */
function curve(pts, move = true) {
  const out = move ? [['M', ...pts[0]]] : [['L', ...pts[0]]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    out.push(['C', p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]]);
  }
  return out;
}

export function circle(cx, cy, rx, ry = rx) {
  return [['M', cx + rx, cy],
    ['C', cx + rx, cy + ry * K, cx + rx * K, cy + ry, cx, cy + ry],
    ['C', cx - rx * K, cy + ry, cx - rx, cy + ry * K, cx - rx, cy],
    ['C', cx - rx, cy - ry * K, cx - rx * K, cy - ry, cx, cy - ry],
    ['C', cx + rx * K, cy - ry, cx + rx, cy - ry * K, cx + rx, cy], ['Z']];
}

export const line = (x1, y1, x2, y2) => [['M', x1, y1], ['L', x2, y2]];

/** Three short strokes fanning out from a point. Angles in degrees, 0 = right, 90 = up. */
export function rays(cx, cy, r1, r2, angles) {
  return angles.map((a, i) => {
    const t = a * Math.PI / 180, far = r2 * (i === 1 ? 1.12 : 1);
    return line(cx + Math.cos(t) * r1, cy - Math.sin(t) * r1, cx + Math.cos(t) * far, cy - Math.sin(t) * far);
  });
}

/** A tapered paint stroke running left to right. */
export function brush(x1, y1, x2, y2, w, look, seed = 1) {
  if (look === 'modern') {
    return [['M', x1, y1 - w / 2], ['L', x2, y2 - w / 2], ['L', x2 - w * 0.7, y2 + w / 2], ['L', x1, y1 + w / 2], ['Z']];
  }
  const r = rng(seed), n = 5, bow = look === 'hand' ? w * 0.9 : w * 0.35, top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x1 + (x2 - x1) * t, taper = Math.sin(Math.PI * (0.1 + 0.8 * t)) ** 0.7;
    const y = y1 + (y2 - y1) * t - Math.sin(Math.PI * t) * bow + r() * w * (look === 'hand' ? 0.25 : 0.05);
    top.push([x, y - w * taper / 2]); bot.unshift([x, y + w * taper / 2]);
  }
  return [...curve(top), ...curve(bot, false), ['Z']];
}

/** Highlighter swash placed behind a heading line. */
export function swash(x, y, w, h, look, seed = 1) {
  if (look === 'modern') {
    const s = h * 0.18;
    return [['M', x + s, y], ['L', x + w + s, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  }
  if (look === 'editorial') return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  const r = rng(seed), n = 6, top = [], bot = [], j = h * 0.12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    top.push([x + w * t + (i === n ? h * 0.12 : 0), y + r() * j]);
    bot.unshift([x + w * t - (i === 0 ? h * 0.1 : 0), y + h + r() * j]);
  }
  return [...curve(top), ...curve(bot, false), ['Z']];
}

const jitter = (look) => (look === 'hand' ? 14 : 0);

/** Closed rounded box, slightly uneven in the handwritten style. */
export function box(x, y, w, h, r, look, seed = 1) {
  const q = rng(seed), j = jitter(look), o = () => q() * j;
  const a = [x + Math.abs(o()), y + Math.abs(o())], b = [x + w - Math.abs(o()), y + Math.abs(o())];
  const c = [x + w - Math.abs(o()), y + h - Math.abs(o())], d = [x + Math.abs(o()), y + h - Math.abs(o())];
  const k = r * (1 - K);
  return [['M', a[0] + r, a[1]], ['L', b[0] - r, b[1]], ['C', b[0] - k, b[1], b[0], b[1] + k, b[0], b[1] + r],
    ['L', c[0], c[1] - r], ['C', c[0], c[1] - k, c[0] - k, c[1], c[0] - r, c[1]],
    ['L', d[0] + r, d[1]], ['C', d[0] + k, d[1], d[0], d[1] - k, d[0], d[1] - r],
    ['L', a[0], a[1] + r], ['C', a[0], a[1] + k, a[0] + k, a[1], a[0] + r, a[1]], ['Z']];
}

/** Rounded box whose top edge is left open from the left corner to x = gapEnd. */
export function openBox(x, y, w, h, r, gapEnd, look, seed = 1) {
  const full = box(x, y, w, h, r, look, seed);
  const [, tr, trc, ...rest] = full;
  const start = Math.min(gapEnd, x + w - r - 4);
  const left = rest.slice(0, 4);           // right side, bottom-right corner, bottom, bottom-left corner
  const end = [rest[4][1], y + r * 0.4];   // stop just short of the top-left corner
  return [['M', start, tr[2]], tr, trc, ...left, ['L', ...end]];
}

/** Rectangle with only its top corners rounded: the tinted header inside a box. */
export function headerFill(x, y, w, h, r) {
  const k = r * (1 - K);
  return [['M', x, y + h], ['L', x, y + r], ['C', x, y + k, x + k, y, x + r, y], ['L', x + w - r, y],
    ['C', x + w - k, y, x + w, y + k, x + w, y + r], ['L', x + w, y + h], ['Z']];
}

const place = (cmds, x, y, s) => cmds.map(([c, ...n]) => [c, ...n.map((v, i) => (i % 2 ? y : x) + v * s)]);

/** Line icons drawn in a 100 × 100 box. */
const ICONS = {
  people: () => {
    const person = (cx, cy, k) => [circle(cx, cy, 11 * k), [['M', cx - 19 * k, cy + 40 * k],
      ['C', cx - 19 * k, cy + 8 * k, cx + 19 * k, cy + 8 * k, cx + 19 * k, cy + 40 * k]]];
    return [...person(50, 40, 1.15), ...person(17, 50, 0.85), ...person(83, 50, 0.85),
      line(50, 6, 50, 17), line(30, 10, 35, 20), line(70, 10, 65, 20)];
  },
  bulb: () => [
    [['M', 39, 70], ['C', 39, 58, 26, 54, 26, 38], ['C', 26, 24, 37, 14, 50, 14], ['C', 63, 14, 74, 24, 74, 38], ['C', 74, 54, 61, 58, 61, 70], ['Z']],
    line(40, 80, 60, 80), line(45, 90, 55, 90),
    [['M', 50, 69], ['L', 50, 50], ['M', 41, 42], ['L', 50, 50], ['L', 59, 42]],
    line(5, 38, 14, 38), line(86, 38, 95, 38), line(15, 8, 21, 14), line(85, 8, 79, 14),
  ],
};
export const icon = (name, x, y, size) => ICONS[name]().map((c) => place(c, x, y, size / 100));

/** Pineapple, drawn in a 100 × 170 box. Returns [{cmds, fill, stroke, width}]. */
export function pineapple(x, y, h) {
  const s = h / 170, out = [];
  const add = (cmds, o) => out.push({ cmds: place(cmds, x, y, s), ...o, width: (o.width || 0) * s });
  const leaf = (tx, ty, bx, spread) => [['M', bx - spread, 72],
    ['C', bx - spread * 1.5, 50, tx - (tx - bx) * 0.25 - 5, ty + 18, tx, ty],
    ['C', tx - (tx - bx) * 0.1 + 6, ty + 24, bx + spread * 1.6, 52, bx + spread, 72], ['Z']];
  const g1 = '#2F7D4F', g2 = '#4FA36B', edge = '#1F5B38';
  [[8, 34, 42, 8, g1], [92, 34, 58, 8, g1], [24, 14, 45, 9, g2], [76, 14, 55, 9, g2], [50, 2, 50, 10, g1]]
    .forEach(([tx, ty, bx, sp, f]) => add(leaf(tx, ty, bx, sp), { fill: f, stroke: edge, width: 2 }));
  const cx = 50, cy = 116, rx = 37, ry = 50;
  add(circle(cx, cy, rx, ry), { fill: '#F7C64B' });
  // Diagonal cross-hatching, cut exactly at the edge of the fruit.
  for (const dir of [1, -1]) {
    for (let k = -3; k <= 3; k++) {
      const m = dir * 1.05, c = k * 25; // y = m·x + c, relative to the fruit's center
      const A = 1 / rx ** 2 + m * m / ry ** 2, B = 2 * m * c / ry ** 2, C = c * c / ry ** 2 - 1, D = B * B - 4 * A * C;
      if (D <= 0) continue;
      const xa = (-B - Math.sqrt(D)) / (2 * A), xb = (-B + Math.sqrt(D)) / (2 * A);
      add(line(cx + xa, cy + m * xa + c, cx + xb, cy + m * xb + c), { stroke: '#C98612', width: 2.6 });
    }
  }
  add(circle(cx, cy, rx, ry), { stroke: '#A96A08', width: 3.6 });
  return out;
}
