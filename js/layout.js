// =============================================================================
//  Shared layout engine.
//  layoutPoster() turns the form state into a flat list of drawing instructions
//  (text, path, image) in PDF points. render-svg.js and render-pdf.js both draw
//  that same list, which is why the preview and the PDF match.
//
//  Internally everything is measured on a sheet 2592 units wide. Arch E is then
//  3456 units tall and Arch D 3888, so each size gets its own composition.
// =============================================================================
import { SIZES, FONTS, PALETTES, INK, PROMPTS, DEFAULTS, MAX_CHARS } from './config.js';
import * as S from './shapes.js';

const W = 2592;
const lerp = (a, b, t) => a + (b - a) * t;
const GHOST = '#7B8492'; // on-screen prompts only

// ---------- text helpers ----------------------------------------------------

/** Tidy text: normalize accents, trim, and keep at most six line breaks. */
export function tidy(str, max = MAX_CHARS) {
  let s = Array.from((str || '').normalize('NFC')).slice(0, max).join('');
  s = s.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim();
  let breaks = 0;
  return s.replace(/\n/g, () => (++breaks <= 6 ? '\n' : ' '));
}

/** Characters that the bundled fonts cannot draw (emoji, some scripts). */
export function unsupported(str, faces) {
  const bad = new Set();
  for (const ch of (str || '').normalize('NFC')) {
    if (/\s/.test(ch) || /[\u200B-\u200D\uFE0E\uFE0F]/.test(ch)) continue;
    if (!faces.body.has(ch)) bad.add(ch);
  }
  return [...bad];
}
const strip = (str, face) => Array.from(str).filter((c) => c === '\n' || face.has(c)).join('').replace(/ {2,}/g, ' ');

function wrap(face, str, size, maxW) {
  const lines = [], space = face.width(' ', size);
  for (const para of str.split('\n')) {
    let cur = '', w = 0;
    for (let word of para.split(' ').filter(Boolean)) {
      let ww = face.width(word, size);
      while (ww > maxW) { // a single "word" wider than the column: break it
        if (cur) { lines.push(cur); cur = ''; w = 0; }
        const chars = Array.from(word);
        let n = chars.length;
        while (n > 1 && face.width(chars.slice(0, n).join(''), size) > maxW) n = Math.max(1, Math.floor(n * 0.9));
        if (n === chars.length) break;
        lines.push(chars.slice(0, n).join(''));
        word = chars.slice(n).join(''); ww = face.width(word, size);
      }
      if (cur && w + space + ww > maxW - 1) { lines.push(cur); cur = word; w = ww; }
      else { w += (cur ? space : 0) + ww; cur = cur ? `${cur} ${word}` : word; }
    }
    if (cur) lines.push(cur);
  }
  return lines.length ? lines : [''];
}

const BODY = { asc: 0.72, desc: 0.22, lead: 1.34 };
const bodyHeight = (n, size) => ((n - 1) * BODY.lead + BODY.asc + BODY.desc) * size;

// ---------- composition -----------------------------------------------------

function compose(state, faces, H, M, p) {
  const items = [], regions = [];
  const pal = PALETTES[state.palette], font = FONTS[state.font], look = font.look;
  const head = faces[state.font], body = faces.body, bold = faces.bold;
  const CW = W - 2 * M;
  const stroke = look === 'editorial' ? 4 : 8;
  let tag = '';

  const path = (cmds, o) => items.push({ t: 'path', cmds, tag, ...o });
  const text = (str, x, y, size, face, color, extra) => items.push({ t: 'text', str, x, y, size, font: face, color, tag, ...extra });
  const region = (name, x, y, w, h) => regions.push({ name, x, y, w, h });
  const rayGroup = (cx, cy, r1, r2, angles, color, w = 15) => S.rays(cx, cy, r1, r2, angles)
    .forEach((c) => path(c, { stroke: color, width: look === 'editorial' ? w * 0.6 : w }));

  /** Field text, or a grey prompt while the field is still empty. */
  const content = (key) => {
    const v = strip(tidy(state[key]), body);
    return v ? { str: v, color: INK } : { str: PROMPTS[key], color: GHOST, ghost: true };
  };
  const heading = (key) => tidy(state[key], 60).replace(/\n/g, ' ') || DEFAULTS[key];
  /** Headings fall back to the body bold if the display font lacks a letter. */
  const headFace = (str) => (Array.from(str).every((c) => head.has(c)) ? [head, state.font] : [bold, 'bold']);

  function measureHeading(str, maxW, scale = 1, maxLines = 3) {
    const [face, key] = headFace(str);
    const s = strip(str, face);
    let size = p.head * scale * (key === 'bold' ? 0.95 : font.headScale), lines;
    for (;;) {
      const longest = Math.max(...s.split(' ').map((w) => face.width(w, size)));
      lines = wrap(face, s, size, maxW);
      if ((longest <= maxW && lines.length <= maxLines) || size < 30) break;
      size *= 0.95;
    }
    // Balance the lines so a heading never ends with one stranded word.
    const widest = Math.max(...s.split(' ').map((q) => face.width(q, size))) + 2; // never split a word
    for (let w = maxW * 0.97; lines.length > 1 && w > Math.max(maxW * 0.4, widest); w -= maxW * 0.03) {
      const tighter = wrap(face, s, size, w);
      if (tighter.length > lines.length || tighter.some((l) => face.width(l, size) > w)) break;
      lines = tighter;
    }
    const lh = size * font.leading, asc = face.ink('Hd').top * size, desc = -face.ink('gy').bottom * size;
    return { lines, size, lh, asc, desc, key, face, h: (lines.length - 1) * lh + asc + desc,
      w: Math.max(...lines.map((l) => face.width(l, size))) };
  }
  function drawHeading(m, x, y, { mark = true, seed = 1 } = {}) {
    m.lines.forEach((l, i) => {
      const base = y + m.asc + i * m.lh, w = m.face.width(l, m.size);
      if (mark) {
        const hh = look === 'editorial' ? m.asc * 0.42 : m.asc * 0.72;
        path(S.swash(x - 14, base - hh + m.asc * 0.16, w + 28, hh, look, seed + i), { fill: pal.tint });
      }
      text(l, x, base, m.size, m.key, pal.main);
    });
  }
  const measureBody = (c, w, size) => { const lines = wrap(body, c.str, size, w); return { ...c, lines, size, h: bodyHeight(lines.length, size) }; };
  function drawBody(b, x, y) {
    b.lines.forEach((l, i) => text(l, x, y + (BODY.asc + i * BODY.lead) * b.size, b.size, 'body', b.color, b.ghost && { ghost: true }));
  }
  /** Largest size up to `max` × the base size at which a text fits a height. */
  function growBody(c, w, h, max) {
    let best = measureBody(c, w, p.body);
    for (let k = 1.04; k <= max + 0.001; k += 0.04) {
      const b = measureBody(c, w, p.body * k);
      if (b.h > h) break;
      best = b;
    }
    return best;
  }

  let y = M;

  // ---- Main word ----
  {
    tag = 'title';
    let word = tidy(state.word, 40).replace(/\n/g, ' ');
    const ghost = !word;
    if (ghost) word = PROMPTS.word;
    if (font.uppercaseTitle) word = word.toUpperCase();
    else word = word.charAt(0).toUpperCase() + word.slice(1);
    const [face, key] = headFace(word);
    word = strip(word, face) || ' ';
    const ink = face.ink(word), inkW = ink.right - ink.left || 0.5;
    const room = 190; // space for the ray accent to the right
    const size = Math.min(p.title * font.titleScale * (inkW < 2.6 ? 1.18 : 1), (CW - room) / inkW);
    const w = inkW * size, base = y + ink.top * size;
    const under = base - ink.bottom * size * 0.55 + 34 + size * 0.05, bw = Math.max(20, Math.min(44, size * 0.075));
    path(S.brush(M + w * 0.06, under + bw, M + (w < CW * 0.6 ? CW : w * 0.98), under + bw * 0.6, bw, look, 3), { fill: pal.spark });
    text(word, M - ink.left * size, base, size, key, ghost ? '#A9B4B0' : pal.main, ghost && { ghost: true });
    const rs = Math.min(1.25, Math.max(0.8, size / 380));
    rayGroup(M + w + 24, y + 118 * rs, 46 * rs, 108 * rs, [78, 42, 6], pal.bright, 17 * rs);
    const bottom = Math.max(base - ink.bottom * size, under + bw * 1.6);
    region('title', M, y, CW, bottom - y);
    y = bottom + p.gap;
  }

  // ---- Define Creativity ----
  {
    tag = 'define';
    const y0 = y, defs = [['students', 'studentsTitle', 'people'], ['educator', 'educatorTitle', 'bulb']];
    const colGap = 96;
    const plan = (side) => {
      const hw = side ? CW * 0.27 : CW, m = measureHeading(heading('defineTitle'), hw - 80);
      const x0 = side ? M + hw + 40 : M, w = (M + CW - x0 - colGap) / 2, ic = p.icon;
      const cols = defs.map(([k, tk, ico], i) => {
        const [sf, sk] = [bold, 'bold'];
        const sub = strip(heading(tk), sf);
        let ss = p.body * 0.98, sl;
        for (;;) { sl = wrap(sf, sub, ss, w - ic - 30); if (sl.length <= 2 || ss < 24) break; ss *= 0.95; }
        const subH = Math.max(ic, bodyHeight(sl.length, ss) * 0.98);
        return { x: x0 + i * (w + colGap), w, ico, sl, ss, sk, subH, b: measureBody(content(k), w, p.body) };
      });
      const subH = Math.max(...cols.map((c) => c.subH)), defH = subH + 42 + Math.max(...cols.map((c) => c.b.h));
      return { side, m, cols, subH, defH, ic, h: side ? Math.max(m.h, defH) : m.h + p.pad * 0.8 + defH };
    };
    let L = plan(true);
    if (L.defH > L.m.h * 2.1 && L.defH > 430) L = plan(false); // longer writing: heading moves above, columns widen
    drawHeading(L.m, M + 14, y, { seed: 11 });
    if (L.side && L.defH - L.m.h > 190) rayGroup(M + 60, y + L.m.h + 170, 44, 104, [128, 90, 52], pal.spark);
    if (!L.side && L.m.w + 140 < CW) path(S.line(M + L.m.w + 80, y + L.m.asc * 0.62, M + CW, y + L.m.asc * 0.62), { stroke: pal.bright, width: stroke * 0.75 });
    const dy = L.side ? y : y + L.m.h + p.pad * 0.8;
    L.cols.forEach((c, i) => {
      const sh = bodyHeight(c.sl.length, c.ss);
      S.icon(c.ico, c.x, dy + (L.subH - L.ic) / 2, L.ic).forEach((q) => path(q, { stroke: pal.bright, width: 6.5 }));
      c.sl.forEach((l, j) => text(l, c.x + L.ic + 30, dy + (L.subH - sh) / 2 + (BODY.asc + j * BODY.lead) * c.ss, c.ss, c.sk, pal.main));
      drawBody(c.b, c.x, dy + L.subH + 42);
      if (L.side || i) path(S.line(c.x - (i ? colGap / 2 : 34), dy + 6, c.x - (i ? colGap / 2 : 34), dy + L.defH - 4), { stroke: pal.bright, width: stroke * 0.55 });
    });
    region('define', M, y0, CW, L.h);
    y += L.h + p.gap;
  }

  // ---- Creative Mindsets (left, larger) + Identified Growth (right) ----
  {
    const y0 = y, g = 84, pad = p.pad, ca = content('mindsets'), cb = content('change');
    let best;
    for (const f of [0.6, 0.57, 0.63, 0.54, 0.66]) {
      const wa = (CW - g) * f, wb = CW - g - wa;
      const ha = measureHeading(heading('mindsetsTitle'), wa - pad * 2 - 90), hb = measureHeading(heading('changeTitle'), wb - pad * 2, 0.94);
      const ba = measureBody(ca, wa - pad * 2, p.body), bb = measureBody(cb, wb - pad * 2, p.body);
      const Ha = ha.h + pad * 0.7 + ba.h + pad, Hb = pad * 0.8 + hb.h + pad * 0.45 + pad * 0.9 + bb.h + pad;
      const h = Math.max(Ha, Hb);
      if (!best || h < best.h - 12) best = { wa, wb, ha, hb, h };
    }
    const { wa, wb, ha, hb } = best, h = best.h + p.boxExtra;

    tag = 'mindsets';
    const fy = y + ha.h * 0.5;
    path(S.openBox(M, fy, wa, y + h - fy, 46, M + pad + ha.w + 44, look, 21), { stroke: pal.bright, width: stroke });
    drawHeading(ha, M + pad, y, { seed: 23 });
    const ta = y + ha.h + pad * 0.7, roomA = y + h - pad - ta, ba = growBody(ca, wa - pad * 2, roomA, 1.6);
    drawBody(ba, M + pad, ta + Math.min(40, (roomA - ba.h) / 2));
    region('mindsets', M, y0, wa, h);

    tag = 'change';
    const x = M + wa + g, headerH = pad * 0.8 + hb.h + pad * 0.45;
    path(look === 'hand' ? S.swash(x + 24, y + 14, wb - 50 - headerH * 0.12, headerH - 14, look, 31) : S.headerFill(x, y, wb, headerH, 46), { fill: pal.tint });
    path(S.box(x, y, wb, h, 46, look, 33), { stroke: pal.main, width: stroke });
    if (look !== 'hand') path(S.line(x, y + headerH, x + wb, y + headerH), { stroke: pal.main, width: stroke * 0.6 });
    drawHeading(hb, x + pad, y + pad * 0.8, { mark: false });
    const tb = y + headerH + pad * 0.9, roomB = y + h - pad - tb, bb = growBody(cb, wb - pad * 2, roomB, 1.6);
    drawBody(bb, x + pad, tb + Math.min(40, (roomB - bb.h) / 2));
    region('change', x, y0, wb, h);
    y += h + p.gap;
  }

  // ---- Building on Your Growth + image ----
  let image = null;
  {
    tag = 'growth';
    const y0 = y, m = measureHeading(heading('growthTitle'), CW - 260, 1.22, 2);
    rayGroup(M + 90, y + m.asc * 0.95, 40, 96, [152, 118, 84], pal.spark);
    const hx = M + 140;
    drawHeading(m, hx, y, { seed: 41 });
    const ly = y + m.asc * 0.62;
    if (M + CW - (hx + m.w + 70) > 60) path(S.line(hx + m.w + 70, ly, M + CW, ly), { stroke: pal.bright, width: stroke });
    y += m.h + p.pad * 0.85;

    const c = content('growth'), img = state.image, show = img || p.imageSlot;
    if (!show) {
      const b = growBody(c, CW, p.imgH * 0.4, 1.5);
      drawBody(b, M, y);
      y += b.h;
    } else {
      const a = img ? img.w / img.h : 1.45;
      const stacked = a > 2.8;
      const maxW = stacked ? CW : CW * (a >= 1 ? 0.6 : 0.5);
      const iw = Math.min(maxW, p.imgH * (a < 1 ? 1.22 : 1) * a) * state.imgSize, ih = iw / a;
      const cap = strip(tidy(state.caption, 120).replace(/\n/g, ' '), faces.ital);
      const cs = Math.max(34, p.body * 0.64);
      const capL = cap ? wrap(faces.ital, cap, cs, Math.max(iw, 420)) : [];
      const capW = Math.max(iw, cap ? 420 : 0), capH = cap ? 26 + bodyHeight(capL.length, cs) : 0;
      const colGap = 90, tw = stacked ? CW : CW - capW - colGap;
      const markH = 64;
      let ix, iy, b;
      if (stacked) {
        b = measureBody(c, tw, p.body * 1.25);
        drawBody(b, M, y);
        ix = M + (CW - iw) / 2; iy = y + b.h + p.pad;
        y = iy + ih + capH;
      } else {
        b = growBody(c, tw, ih + capH - markH, 1.8);
        const rowH = Math.max(b.h + markH, ih + capH);
        const ty = y + Math.min(260, (rowH - b.h - markH) / 2);
        drawBody(b, M, ty);
        const uy = ty + b.h + 40;
        path(S.brush(M, uy, M + Math.min(tw, 420), uy - 6, 16, look, 51), { fill: pal.spark });
        ix = M + CW - capW + (capW - iw) / 2; iy = y;
        y += rowH;
      }
      image = { x: ix, y: iy, w: iw, h: ih };
      items.push({ t: 'image', tag, ...image, zoom: state.imgZoom, px: state.imgX, py: state.imgY, placeholder: !img });
      path(S.box(ix, iy, iw, ih, look === 'hand' ? 10 : 1, look, 61), { stroke: pal.main, width: stroke, ghost: !img });
      capL.forEach((l, i) => text(l, ix + (iw - faces.ital.width(l, cs)) / 2, iy + ih + 26 + (BODY.asc + i * BODY.lead) * cs, cs, 'ital', INK));
    }
    region('growth', M, y0, CW, y - y0);
  }

  // ---- Footer (only when there is something to show) ----
  const name = strip(tidy(state.name, 80).replace(/\n/g, ' '), bold), subject = strip(tidy(state.subject, 100).replace(/\n/g, ' '), body);
  const pine = state.speak === 'yes';
  const footH = pine ? 214 : name || subject ? (name && subject ? 128 : 84) : 0;
  const footTop = H - M - footH;
  if (footH) {
    tag = 'footer';
    const right = pine ? 170 : 0;
    path(S.line(M, footTop, M + CW - right, footTop), { stroke: pal.bright, width: stroke * 0.5 });
    const fit = (face, s, size) => Math.min(size, (size * (CW - right - 20)) / Math.max(1, face.width(s, size)));
    let fy = pine ? footTop + (name && subject ? 146 : 122) : H - M - 8;
    if (subject) { const s = fit(body, subject, 42); text(subject, M, fy, s, 'body', INK); fy -= 56; }
    if (name) text(name, M, fy, fit(bold, name, 46), 'bold', pal.main);
    if (pine) S.pineapple(M + CW - 124, H - M - 208, 206).forEach((q) => path(q.cmds, { ...q }));
    region('footer', M, footTop, CW, footH);
  }
  return { items, regions, image, bottom: y, limit: footH ? footTop - Math.min(p.gap, 70) : H - M, body: p.body };
}

// ---------- fitting ---------------------------------------------------------

/** t = 1 is generous (short writing), t = 0 compact, below 0 only for extreme input. */
const params = (t, tall, imageSlot) => ({
  body: Math.max(24, lerp(43, 76, t)), head: Math.max(56, lerp(92, 146, t)), title: Math.max(230, lerp(330, 640, t)),
  gap: Math.max(44, lerp(66, 112, t)), pad: Math.max(34, lerp(46, 68, t)), icon: Math.max(70, lerp(92, 140, t)),
  imgH: Math.max(420, lerp(640, 1000, t)) * tall, boxExtra: 0, imageSlot,
});

/**
 * @param state form state; state.image = {w, h, ...} or null
 * @param opts.imageSlot reserve a dashed placeholder when no image is uploaded (preview only)
 */
export function layoutPoster(state, faces, { imageSlot = true } = {}) {
  const page = SIZES[state.size], k = page.w / W, H = page.h / k, M = Math.max(132, 72 / k + 8);
  const tall = H / 3456;
  // Find the most generous fit: coarse steps down, then fine steps back up.
  let r, p;
  const attempt = (t) => { const q = params(t, tall, imageSlot); return [compose(state, faces, H, M, q), q]; };
  for (let i = 0; i <= 20; i++) {
    const t = 1.2 - i * 0.12;
    [r, p] = attempt(t);
    if (r.bottom > r.limit) continue;
    for (let j = i ? 1 : 4; j < 4; j++) {
      const [r2, p2] = attempt(t + j * 0.03);
      if (r2.bottom > r2.limit) break;
      r = r2; p = p2;
    }
    break;
  }
  const fits = r.bottom <= r.limit;

  // Share out leftover height: a larger image first, then roomier boxes and gaps.
  if (fits) {
    for (const dh of [500, 300, 180, 100, 50]) {
      const q = { ...p, imgH: p.imgH + dh }, n = compose(state, faces, H, M, q);
      if (n.bottom <= n.limit) { p = q; r = n; break; }
    }
    const spare = r.limit - r.bottom;
    if (spare > 4) {
      const q = { ...p, boxExtra: Math.min(spare * 0.3, 130) };
      q.gap = p.gap + (spare - q.boxExtra) / 3 * 0.97;
      const n = compose(state, faces, H, M, q);
      if (n.bottom <= n.limit + 1) { r = n; }
    }
  }

  const sc = (v) => v * k;
  const items = r.items.map((i) => {
    if (i.t === 'path') return { ...i, cmds: i.cmds.map(([c, ...n]) => [c, ...n.map(sc)]), width: sc(i.width || 0) };
    if (i.t === 'image') return { ...i, x: sc(i.x), y: sc(i.y), w: sc(i.w), h: sc(i.h) };
    return { ...i, x: sc(i.x), y: sc(i.y), size: sc(i.size) };
  });
  const img = r.image && state.image ? r.image : null;
  return {
    width: page.w, height: page.h, items, fits,
    regions: r.regions.map((g) => ({ name: g.name, x: sc(g.x), y: sc(g.y), w: sc(g.w), h: sc(g.h) })),
    bodyPoints: r.body * k,
    dpi: img ? (state.image.w / state.imgZoom) / (sc(img.w) / 72) : null,
    imageInches: img ? { w: sc(img.w) / 72, h: sc(img.h) / 72 } : null,
  };
}
