// Connects the form to the poster: state, live preview, warnings, download, reset.
import { DEFAULTS, OLD_DEFAULTS, FIELDS, FONTS, PALETTES, SIZES, MAX_CHARS, DPI, REQUIRE_IMAGE, SMALL_TEXT_POINTS } from './config.js';
import { loadFonts } from './fonts.js';
import { layoutPoster, unsupported, tidy } from './layout.js';
import { renderSVG } from './render-svg.js';
import { renderPDF } from './render-pdf.js';
import { loadImage } from './image.js';
import * as store from './store.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const form = $('#form');
const state = { ...DEFAULTS, image: null };
let faces, layout, frame = 0, tried = false, imageJob = 0;

// ---------- build the repeated parts of the form ----------
for (const el of $$('[data-title]')) {
  const k = el.dataset.title;
  el.className = 'title-edit';
  el.innerHTML = `<label for="${k}">${el.dataset.label || 'Section heading on the poster'}</label><input id="${k}" name="${k}" maxlength="50" placeholder="${DEFAULTS[k]}">`;
}
for (const el of $$('[data-field]')) {
  const k = el.dataset.field, f = FIELDS[k];
  el.innerHTML = `<p class="ask" id="${k}-ask">${el.textContent}</p>
    <textarea id="${k}" name="${k}" aria-label="${f.label}" aria-describedby="${k}-ask ${k}-meta"></textarea>
    <div class="meta" id="${k}-meta"><span></span><output></output></div><p class="msg" data-msg="${k}"></p>`;
}
const radios = (name, all, inner) => Object.entries(all).map(([k, v]) => `<label><input type="radio" name="${name}" value="${k}">${inner(k, v)}</label>`).join('');
$('#fonts').innerHTML = radios('font', FONTS, (k, f) => `<span class="sample ${k}" style="font-family:poster-${k}">Aa</span><b>${f.label}</b>${f.name}. ${f.note}.`);
$('#palettes').innerHTML = radios('palette', PALETTES, (k, p) => `<span style="background:${p.main}"></span>${p.label}`);
$('#sizes').innerHTML = radios('size', SIZES, (k, s) => `<b>${s.label}</b>${s.detail}`);

// ---------- state <-> form ----------
function fillForm() {
  for (const el of form.elements) {
    if (!(el.name in DEFAULTS)) continue;
    if (el.type === 'radio') el.checked = state[el.name] === el.value; else el.value = state[el.name];
  }
}
function restore(saved) {
  for (const k of Object.keys(DEFAULTS)) if (typeof saved[k] === typeof DEFAULTS[k] && !OLD_DEFAULTS[k]?.includes(saved[k])) state[k] = saved[k];
  if (!FONTS[state.font]) state.font = DEFAULTS.font;
  if (!PALETTES[state.palette]) state.palette = DEFAULTS.palette;
  if (!SIZES[state.size]) state.size = DEFAULTS.size;
}

// ---------- validation ----------
const count = (k) => Array.from(state[k].normalize('NFC')).length;
const filled = (k) => !!tidy(state[k]).split('').some((c) => c.trim() && (!faces || faces.body.has(c)));
function problems() {
  const out = [];
  if (!filled('word')) out.push(['word', 'Add your word']);
  for (const [k, f] of Object.entries(FIELDS)) {
    if (!filled(k)) out.push([k, `Add: ${f.label.toLowerCase()}`]);
    else if (count(k) > MAX_CHARS) out.push([k, `Shorten by ${count(k) - MAX_CHARS} characters: ${f.label.toLowerCase()}`]);
  }
  if (REQUIRE_IMAGE && !state.image) out.push(['image', 'Upload an image']);
  return out;
}
function jump(k) {
  const el = k === 'image' ? $('#file') : document.getElementById(k);
  el.closest('details').open = true;
  (k === 'image' ? $('#image-block') : el).scrollIntoView({ block: 'center' });
  el.focus({ preventScroll: true });
}

// ---------- drawing ----------
const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); }); };

function update() {
  if (!faces) return;
  const pal = PALETTES[state.palette], root = document.documentElement.style;
  for (const k of ['main', 'bright', 'tint']) root.setProperty(`--${k}`, pal[k]);

  layout = layoutPoster(state, faces, { imageSlot: REQUIRE_IMAGE });
  $('#poster').style.setProperty('--ratio', layout.width / layout.height);
  $('#poster').innerHTML = renderSVG(layout, state.image?.previewURL);
  $('#poster-image')?.classList.toggle('pan', state.imgZoom > 1);
  const s = SIZES[state.size];
  $('#size-note').textContent = `Prints at ${s.w / 72} × ${s.h / 72} inches`;
  feedback();
}

function feedback() {
  const bad = problems(), badKeys = new Map(bad);
  for (const [k, f] of Object.entries(FIELDS)) {
    const n = count(k), meta = $(`#${k}-meta`), over = n > MAX_CHARS, long = !over && n > f.soft;
    meta.className = `meta${over ? ' over' : long ? ' long' : ''}`;
    $('output', meta).textContent = `${n} / ${MAX_CHARS}`;
    $('span', meta).textContent = over ? `Too long by ${n - MAX_CHARS}. Only the first ${MAX_CHARS} characters are shown.`
      : long ? `Longer than suggested (${f.recommend}). It will still fit, in smaller type.`
        : `Suggested: ${f.recommend}. Up to ${MAX_CHARS} characters is fine.`;
  }
  for (const k of ['word', 'image', ...Object.keys(FIELDS)]) {
    const show = tried && badKeys.has(k);
    if (k !== 'image') {
      const el = document.getElementById(k);
      el.classList.toggle('bad-field', show || (k in FIELDS && count(k) > MAX_CHARS));
      el.setAttribute('aria-invalid', show);
      $(`[data-msg="${k}"]`).textContent = show && !filled(k) ? 'This is needed before you can download.' : '';
    }
  }
  const total = 1 + Object.keys(FIELDS).length + (REQUIRE_IMAGE ? 1 : 0), done = total - bad.length;
  $('#progress').textContent = bad.length ? `${done} of ${total} parts ready` : 'Ready to print';
  const groups = { word: ['word'], define: ['students', 'educator'], mindsets: ['mindsets'], change: ['change'], growth: ['growth', ...(REQUIRE_IMAGE ? ['image'] : [])] };
  for (const [sec, keys] of Object.entries(groups)) {
    const i = $(`[data-section="${sec}"] summary i`), left = keys.filter((k) => badKeys.has(k)).length;
    i.className = left ? '' : 'done';
    i.textContent = left ? (keys.length > 1 ? `${keys.length - left} of ${keys.length}` : 'To do') : 'Done';
  }
  const issues = $('#issues');
  if (tried && bad.length) {
    issues.innerHTML = '<b>Before you download: </b>' + bad.map(([k, m]) => `<button type="button" data-jump="${k}">${m}</button>`).join('');
  } else { issues.innerHTML = ''; if (!bad.length) tried = false; }

  const warn = [];
  const odd = unsupported(Object.keys(DEFAULTS).filter((k) => typeof state[k] === 'string').map((k) => state[k]).join(''), faces);
  if (odd.length) warn.push(`These characters can’t be printed and were left out: ${odd.slice(0, 12).join(' ')}`);
  if (!layout.fits) warn.push('There is more writing than this poster can hold. Please shorten one or more sections.');
  else if (layout.bodyPoints < SMALL_TEXT_POINTS) warn.push(`The writing will print at about ${Math.round(layout.bodyPoints)} points, which is small for a poster. Shorter responses or Arch E will make it larger.`);
  $('#warnings').replaceChildren(...warn.map((w) => Object.assign(document.createElement('p'), { textContent: w })));
  imageFeedback();
}

function imageFeedback() {
  const on = !!state.image;
  $('#image-controls').hidden = !on;
  $('#drop-text').textContent = on ? 'Choose a different image' : 'Choose an image';
  if (!on) return;
  const dpi = Math.round(layout.dpi), { w, h } = layout.imageInches, box = $('#dpi');
  const where = `It prints ${w.toFixed(1)} × ${h.toFixed(1)} inches at ${dpi} DPI`;
  if (dpi >= DPI.good) { box.className = 'note'; box.textContent = `${where}. ${dpi > DPI.max ? 'That is more detail than printing needs.' : 'That is sharp enough for print.'}`; }
  else if (dpi >= DPI.poor) { box.className = 'note warn'; box.textContent = `${where}, below the 300 DPI target. It may look slightly soft up close. Upload a higher-resolution image or reduce its printed size.`; }
  else { box.className = 'note bad'; box.textContent = `${where}, well below the 300 DPI target. It will probably look blurry. Upload a higher-resolution image or reduce its printed size.`; }
  $('#fit-dpi').hidden = dpi >= DPI.good || state.imgSize <= 0.35;
  for (const k of ['imgSize', 'imgZoom', 'imgX', 'imgY']) {
    const el = form.elements[k];
    $('output', el.parentNode).textContent = `${Math.round(state[k] * 100)}%`;
    if (k === 'imgX' || k === 'imgY') el.disabled = state.imgZoom <= 1;
  }
}

// ---------- events ----------
let saveTimer;
function changed() {
  schedule();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.saveText(state), 300);
}
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => {
  const el = e.target;
  if (!(el.name in DEFAULTS)) return;
  state[el.name] = el.type === 'range' ? +el.value : el.value;
  changed();
});
document.addEventListener('click', (e) => { const j = e.target.closest('[data-jump]'); if (j) jump(j.dataset.jump); });

async function takeImage(file) {
  if (!file) return;
  const job = ++imageJob, msg = $('#image-msg');
  msg.textContent = '';
  $('#drop-text').textContent = 'Reading image…';
  try {
    const img = await loadImage(file);
    if (job !== imageJob) return;
    if (state.image) URL.revokeObjectURL(state.image.previewURL);
    Object.assign(state, { image: img, imgSize: 1, imgZoom: 1, imgX: 0.5, imgY: 0.5 });
    fillForm(); changed(); store.saveImage(file);
  } catch (err) { if (job === imageJob) { msg.textContent = err.message; schedule(); } }
}
$('#file').addEventListener('change', (e) => { takeImage(e.target.files[0]); e.target.value = ''; });
const drop = $('#drop');
for (const t of ['dragover', 'dragleave', 'drop']) drop.addEventListener(t, (e) => {
  e.preventDefault(); drop.classList.toggle('over', t === 'dragover');
  if (t === 'drop') takeImage(e.dataTransfer.files[0]);
});
function removeImage() {
  imageJob++;
  if (state.image) URL.revokeObjectURL(state.image.previewURL);
  Object.assign(state, { image: null, imgSize: 1, imgZoom: 1, imgX: 0.5, imgY: 0.5 });
}
$('#remove-image').addEventListener('click', async () => {
  removeImage(); fillForm(); changed();
  await store.saveImage(null);
  $('#file').focus();
});
$('#fit-dpi').addEventListener('click', () => {
  // The layout can regrow the image as space frees up, so step down until the target is met.
  let s = state.imgSize;
  while (s > 0.35 && layoutPoster({ ...state, imgSize: s }, faces).dpi < DPI.good) s = Math.max(0.35, Math.round((s - 0.02) * 100) / 100);
  state.imgSize = s; fillForm(); changed();
});

// Drag the image on the poster once it is zoomed in.
let drag = null;
$('#poster').addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#poster-image') || state.imgZoom <= 1) return;
  e.preventDefault();
  const item = layout.items.find((i) => i.t === 'image'), k = $('#poster').clientWidth / layout.width;
  drag = { x: e.clientX, y: e.clientY, px: state.imgX, py: state.imgY, w: item.w * (item.zoom - 1) * k, h: item.h * (item.zoom - 1) * k };
});
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const c = (v) => Math.min(1, Math.max(0, v));
  state.imgX = c(drag.px - (e.clientX - drag.x) / drag.w); state.imgY = c(drag.py - (e.clientY - drag.y) / drag.h);
  form.elements.imgX.value = state.imgX; form.elements.imgY.value = state.imgY;
  changed();
});
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { drag = null; });

$('#zoom').addEventListener('click', (e) => {
  const big = $('#scroller').classList.toggle('big');
  e.target.textContent = big ? 'Fit to screen' : 'Enlarge'; e.target.setAttribute('aria-pressed', big);
});

function ask(title, text, no, yes) {
  const d = $('#dialog');
  $('h2', d).textContent = title; $('p', d).textContent = text;
  const [a, b] = $$('button', d); a.textContent = no; b.textContent = yes;
  d.returnValue = 'no'; d.showModal(); a.focus();
  return new Promise((ok) => {
    a.onclick = () => d.close('no'); b.onclick = () => d.close('yes');
    d.onclose = () => ok(d.returnValue === 'yes');
  });
}

$('#download').addEventListener('click', async (e) => {
  update();
  tried = true; feedback();
  if (problems().length) { $('#issues').scrollIntoView({ block: 'nearest' }); return; }
  if (!layout.fits) return;
  if (layout.dpi && layout.dpi < DPI.poor && !(await ask('Your image may print blurry',
    `It is only ${Math.round(layout.dpi)} DPI at this size. The target is 300. You can upload a sharper image or make it smaller.`, 'Go back', 'Download anyway'))) return;
  const btn = e.target;
  btn.disabled = true; btn.textContent = 'Preparing PDF…';
  await new Promise((r) => setTimeout(r, 50));
  try {
    const word = tidy(state.word);
    const bytes = await renderPDF(layout, faces, state.image, { title: `${word}: Reflective Poster`, author: tidy(state.name) });
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    a.href = url; a.download = `${word.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'Poster'}-poster-${SIZES[state.size].file}.pdf`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    console.error(err);
    $('#issues').textContent = 'The PDF could not be created. Try saving your image as a JPG and uploading it again.';
  } finally { btn.disabled = false; btn.textContent = 'Download PDF'; }
});

$('#reset').addEventListener('click', async () => {
  if (!(await ask('Reset your poster?', 'This clears all your writing, your image, and your style choices. It can’t be undone.', 'Keep my poster', 'Reset'))) return;
  clearTimeout(saveTimer);
  removeImage(); Object.assign(state, DEFAULTS); tried = false; $('#image-msg').textContent = '';
  await store.clearAll();
  fillForm(); update();
  $$('details').forEach((d) => { d.open = ['word', 'style'].includes(d.dataset.section); });
  window.scrollTo(0, 0); $('#word').focus({ preventScroll: true });
});

// ---------- start ----------
restore(store.loadText());
fillForm();
window.addEventListener('pagehide', () => store.saveText(state));
try {
  faces = await loadFonts();
  update();
  $('#download').disabled = false;
  const file = await store.loadSavedImage();
  if (file && !state.image && !imageJob) {
    const keep = { imgSize: state.imgSize, imgZoom: state.imgZoom, imgX: state.imgX, imgY: state.imgY };
    try { state.image = await loadImage(file); Object.assign(state, keep); update(); } catch { /* saved copy unreadable */ }
  }
} catch (err) {
  console.error(err);
  $('#poster').innerHTML = '<p class="loading">The poster fonts could not be loaded. Please refresh the page. If you opened this file directly from a folder, use the web address instead.</p>';
}
