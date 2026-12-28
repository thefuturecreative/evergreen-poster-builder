// Open tests/index.html through a local server after changing the layout.
// Every combination of font, color, size, word and writing length is laid out and
// checked for overflow, overlap, safe margins and preview/PDF agreement.
import { DEFAULTS, FONTS, PALETTES, SIZES, FIELDS } from '../js/config.js';
import { loadFonts } from '../js/fonts.js';
import { layoutPoster } from '../js/layout.js';
import { renderSVG } from '../js/render-svg.js';
import { renderPDF } from '../js/render-pdf.js';
import { loadImage } from '../js/image.js';

const filler = 'Students show creativity when they connect ideas from different places, test them with classmates, and revise their thinking after honest feedback. In our poetry toolkit, pairs exchanged drafts and used a shared protocol to name one strength and one question. Over several weeks they began asking for feedback before I suggested it. That shift tells me the mindset is becoming a habit. Next I want every student to lead one feedback round, record what changed, and explain why the revision made the work stronger overall.';
export const max = (filler + ' ' + filler).slice(0, 500);
export const TEXTS = {
  short: {
    students: 'Sharing ideas to make something new and meaningful.', educator: 'Connecting people, perspectives, and possibilities.',
    mindsets: 'Collaborative: In our poetry toolkit, students exchanged feedback and revised their poems using a peer-feedback protocol.',
    change: 'I now build peer feedback into the creative process rather than leaving it until the end.',
    growth: 'By June, students will exchange feedback and revise a poem in two lessons each month.', caption: 'Peer feedback in action',
  },
  tiny: { students: 'Making new things.', educator: 'Trying things.', mindsets: 'Curious.', change: 'I wait longer.', growth: 'Ask more.', caption: '' },
  max: { students: max, educator: max, mindsets: max, change: max, growth: max, caption: 'A caption that uses nearly all of the one hundred characters that are available to describe the image.' },
  uneven: { students: 'Making new things.', educator: max, mindsets: 'Curious.', change: max, growth: 'Ask more.', caption: '' },
  uneven2: { students: max, educator: 'Trying things.', mindsets: max, change: 'I wait longer.', growth: max, caption: 'Short' },
  wide: Object.fromEntries([...Object.keys(FIELDS).map((k) => [k, 'WOMMWW MWMWOMW '.repeat(40).slice(0, 500)]), ['caption', 'W'.repeat(100)]]),
  unbroken: Object.fromEntries([...Object.keys(FIELDS).map((k) => [k, 'm'.repeat(500)]), ['caption', '']]),
  breaks: Object.fromEntries([...Object.keys(FIELDS).map((k) => [k, 'One line\n\n'.repeat(50)]), ['caption', '']]),
};
export const WORDS = ['Joy', 'Connection', 'Interconnectedness', 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW'];
export const LONG_TITLES = { defineTitle: 'What creativity really means in our school today', studentsTitle: 'The wonderful young people in my classroom', educatorTitle: 'Me as an educator, a colleague and a learner', mindsetsTitle: 'The creative mindsets we put into action together', changeTitle: 'Reflecting on how my own teaching has changed', growthTitle: 'Building on our growth together into the next year' };

export async function testImage(w, h, type = 'image/jpeg') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#EAF3F7'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a5d78'; g.lineWidth = Math.min(w, h) / 60;
  const r = Math.min(w, h) * 0.35;
  g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke();
  g.fillStyle = '#c4552d'; g.fillRect(0, 0, w / 8, h / 8);
  g.fillStyle = '#2a5d78'; g.font = `${r / 3}px sans-serif`; g.textAlign = 'center'; g.fillText('TOP', w / 2, h / 2 - r / 2);
  return loadImage(await new Promise((ok) => c.toBlob(ok, type, 0.9)));
}

export function check(state, faces) {
  const L = layoutPoster(state, faces), errs = [], safe = 72, e = 2;
  if (!L.fits) errs.push('does not fit');
  const inside = (x1, y1, x2, y2, what) => { if (x1 < safe || y1 < safe || x2 > L.width - safe || y2 > L.height - safe) errs.push(`${what} outside safe margin`); };
  // Heading words must stay whole.
  const words = new Set(['defineTitle', 'studentsTitle', 'educatorTitle', 'mindsetsTitle', 'changeTitle', 'growthTitle'].flatMap((k) => state[k].split(' ')));
  for (const i of L.items) if (i.t === 'text' && ['define', 'mindsets', 'change', 'growth'].includes(i.tag) && !['body', 'ital'].includes(i.font)) {
    for (const w of i.str.split(' ')) if (!words.has(w)) errs.push(`heading word split: "${w}"`);
  }
  const reg = Object.fromEntries(L.regions.map((r) => [r.name, r]));
  for (const i of L.items) {
    if (i.t === 'text') {
      const k = faces[i.font].ink(i.str), b = [i.x + k.left * i.size, i.y - k.top * i.size, i.x + k.right * i.size, i.y - k.bottom * i.size], r = reg[i.tag];
      inside(...b, `"${i.str.slice(0, 20)}"`);
      const slack = i.size * 0.22;
      if (b[0] < r.x - slack || b[2] > r.x + r.w + slack || b[1] < r.y - slack || b[3] > r.y + r.h + slack) errs.push(`"${i.str.slice(0, 20)}" leaves ${i.tag}`);
      if (/^(\s*|undefined)$/.test(i.str)) errs.push(`blank line in ${i.tag}`);
    } else if (i.t === 'path') {
      const xs = [], ys = [];
      i.cmds.forEach(([, ...v]) => v.forEach((a, n) => (n % 2 ? ys : xs).push(a)));
      const h = i.stroke ? i.width / 2 : 0;
      inside(Math.min(...xs) - h, Math.min(...ys) - h, Math.max(...xs) + h, Math.max(...ys) + h, `${i.tag} line work`);
    } else {
      inside(i.x, i.y, i.x + i.w, i.y + i.h, 'image');
      if (state.image && Math.abs(i.w / i.h - state.image.w / state.image.h) > 0.01 * (i.w / i.h)) errs.push('image distorted');
      for (const q of L.items) if (q.t === 'text' && q.x < i.x + i.w - e && q.x + faces[q.font].width(q.str, q.size) > i.x + e && q.y > i.y + e && q.y - q.size * 0.6 < i.y + i.h - e) errs.push(`"${q.str.slice(0, 20)}" over image`);
    }
  }
  L.regions.forEach((a, n) => L.regions.slice(n + 1).forEach((b) => {
    if (a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.y < b.y + b.h - e && b.y < a.y + a.h - e) errs.push(`${a.name} overlaps ${b.name}`);
  }));
  return { L, errs: [...new Set(errs)] };
}

export const stateFor = (o) => ({ ...DEFAULTS, word: 'Connection', name: 'Alexandra Montgomery-Okafor', subject: 'Grade 5 Humanities', speak: 'yes', ...o });

const TITLE_SETS = { '': {}, '/long titles': LONG_TITLES, '/old titles': { changeTitle: 'Reflecting on Change' }, '/big words': { defineTitle: 'Understanding Resourcefulness', mindsetsTitle: 'Interdisciplinary Experimentation', changeTitle: 'Professional Transformation', growthTitle: 'Strengthening Collaboration' } };
const SHAPES = { landscape: { w: 1600, h: 1100 }, portrait: { w: 1000, h: 1500 }, panorama: { w: 2400, h: 700 }, wide: { w: 2400, h: 1000 }, tall: { w: 400, h: 1600 }, none: null };

/** The full matrix, as independent groups that can run side by side in workers. */
export const GROUPS = Object.keys(FONTS).flatMap((font) => Object.keys(SIZES).flatMap((size) => [...Object.keys(TEXTS), 'colors'].map((texts) => ({ font, size, texts }))));

export function runGroup({ font, size, texts }, faces) {
  const out = { n: 0, fails: [], smallest: 999, slowest: 0 };
  const run = (name, s) => {
    const t = performance.now(), { L, errs } = check(s, faces);
    out.slowest = Math.max(out.slowest, performance.now() - t); out.n++;
    if (texts === 'max' || texts === 'short') out.smallest = Math.min(out.smallest, L.bodyPoints);
    if (errs.length) out.fails.push(`${name}: ${errs.slice(0, 3).join('; ')}`);
  };
  if (texts === 'colors') {
    for (const palette of Object.keys(PALETTES)) for (const speak of ['yes', 'no']) {
      run(`${palette}/${font}/${size}/pineapple ${speak}`, stateFor({ palette, font, size, speak, name: '', subject: '', ...TEXTS.short, image: SHAPES.landscape }));
    }
  } else {
    for (const word of WORDS) for (const [ik, image] of Object.entries(SHAPES)) for (const [set, titles] of Object.entries(TITLE_SETS)) {
      run(`${font}/${size}/${texts}/${word.slice(0, 12)}/${ik}${set}`, stateFor({ font, size, word, image, ...TEXTS[texts], ...titles }));
    }
  }
  return out;
}

/** Share the groups between at most four workers, so the computer stays usable. */
function runMatrix() {
  const queue = [...GROUPS], results = [], count = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
  return Promise.all(Array.from({ length: count }, () => new Promise((ok, no) => {
    const w = new Worker(new URL('worker.js', import.meta.url), { type: 'module' });
    const next = () => { const g = queue.shift(); if (g) w.postMessage(g); else { w.terminate(); ok(); } };
    w.onmessage = (e) => { if (e.data.ready) next(); else { results.push(e.data); next(); } };
    w.onerror = (e) => { w.terminate(); no(new Error(`Test worker: ${e.message}`)); };
  }))).then(() => results);
}

async function main() {
  const t0 = performance.now(), matrix = runMatrix();
  const faces = await loadFonts(), fails = [], sheet = document.querySelector('#sheet');
  const images = { landscape: await testImage(1600, 1100), portrait: await testImage(1000, 1500) };

  // Contact sheet, browser text widths, and a real PDF for each font and size.
  const pals = Object.keys(PALETTES); let k = 0, drift = 0;
  for (const size of Object.keys(SIZES)) for (const font of Object.keys(FONTS)) for (const tk of ['short', 'max']) {
    const image = tk === 'max' ? images.portrait : images.landscape, s = stateFor({ font, size, palette: pals[k++ % 5], word: WORDS[k % 3], ...TEXTS[tk], image }), L = layoutPoster(s, faces);
    const fig = document.createElement('figure');
    fig.innerHTML = renderSVG(L, image.previewURL) + `<figcaption>${size} · ${font} · ${tk} · body ${L.bodyPoints.toFixed(0)} pt</figcaption>`;
    sheet.append(fig);
    const texts = L.items.filter((i) => i.t === 'text');
    fig.querySelectorAll('text').forEach((el, i) => {
      const want = faces[texts[i].font].width(texts[i].str, texts[i].size), off = Math.abs(el.getComputedTextLength() - want) / want;
      drift = Math.max(drift, off);
      if (off > 0.01) fails.push(`${size}/${font}/${tk}: browser width differs ${(off * 100).toFixed(1)}% for "${texts[i].str.slice(0, 30)}"`);
    });
    const doc = await PDFLib.PDFDocument.load(await renderPDF(L, faces, image)), p = doc.getPage(0).getSize();
    if (doc.getPageCount() !== 1 || p.width !== SIZES[size].w || p.height !== SIZES[size].h) fails.push(`${size}/${font}: wrong PDF page size`);
  }
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [key, p] of Object.entries(PALETTES)) {
    const c = (lum(p.tint) + 0.05) / (lum(p.main) + 0.05);
    if (c < 4.5) fails.push(`${key}: heading contrast on tint is only ${c.toFixed(1)}:1`);
  }
  const groups = await matrix, n = groups.reduce((a, g) => a + g.n, 0);
  if (groups.length !== GROUPS.length) fails.push(`only ${groups.length} of ${GROUPS.length} groups ran`);
  groups.forEach((g) => fails.push(...g.fails));
  const smallest = Math.min(...groups.map((g) => g.smallest)), slowest = Math.max(...groups.map((g) => g.slowest)), seconds = (performance.now() - t0) / 1000;
  document.querySelector('#result').textContent = `${n} layouts checked, ${fails.length} problems. Smallest body text ${smallest.toFixed(1)} pt. Slowest layout ${slowest.toFixed(0)} ms. Largest preview/PDF width difference ${(drift * 100).toFixed(2)}%. Took ${seconds.toFixed(0)} s.`;
  document.querySelector('#fails').textContent = fails.slice(0, 60).join('\n');
  window.testsDone = { n, fails, smallest, slowest, drift, seconds };
}
if (globalThis.document?.querySelector('#sheet')) main().catch((e) => { document.querySelector('#fails').textContent = e.stack; window.testsDone = { error: e.stack }; });
