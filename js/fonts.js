// Loads the bundled font files once and measures text with them. The same bytes
// are embedded in the PDF, so preview and print share identical metrics.
import { FONTS, BODY_FONTS } from './config.js';

// Ligatures are off in the browser (CSS), here, and in the PDF so all three agree.
export const FEATURES = { liga: false, clig: false, dlig: false, calt: false, rlig: false };

const base = new URL('../assets/fonts/', import.meta.url);

class Face {
  constructor(file, bytes) {
    this.file = file;
    this.bytes = bytes;
    this.fk = globalThis.fontkit.create(new Uint8Array(bytes));
    this.upem = this.fk.unitsPerEm;
    this.cache = new Map();
  }
  run(str) {
    let r = this.cache.get(str);
    if (!r) {
      const l = this.fk.layout(str, FEATURES);
      r = { glyphs: l.glyphs, positions: l.positions, width: l.positions.reduce((s, p) => s + p.xAdvance, 0) / this.upem };
      if (this.cache.size > 6000) this.cache.clear();
      this.cache.set(str, r);
    }
    return r;
  }
  width(str, size) { return this.run(str).width * size; }
  /** Ink extents of a string in em units: {top, bottom, left, right}, y up. */
  ink(str) {
    const { glyphs, positions } = this.run(str);
    let x = 0, top = 0, bottom = 0, left = Infinity, right = 0;
    glyphs.forEach((g, i) => {
      const b = g.bbox;
      if (Number.isFinite(b.maxY) && b.maxX > b.minX) {
        top = Math.max(top, b.maxY); bottom = Math.min(bottom, b.minY);
        left = Math.min(left, x + b.minX); right = Math.max(right, x + b.maxX);
      }
      x += positions[i].xAdvance;
    });
    const u = this.upem;
    return { top: top / u, bottom: bottom / u, left: Number.isFinite(left) ? left / u : 0, right: right / u };
  }
  has(ch) { return this.fk.hasGlyphForCodePoint(ch.codePointAt(0)); }
}

const faces = {};

export async function loadFonts() {
  const wanted = { ...BODY_FONTS };
  for (const [key, f] of Object.entries(FONTS)) wanted[key] = f.file;
  await Promise.all(Object.entries(wanted).map(async ([key, file]) => {
    const res = await fetch(new URL(file, base));
    if (!res.ok) throw new Error(`Could not load font ${file}`);
    const bytes = await res.arrayBuffer();
    faces[key] = new Face(file, bytes);
    if (globalThis.document) { // the test workers only measure, they never draw
      const ff = new FontFace(`poster-${key}`, bytes.slice(0));
      document.fonts.add(await ff.load());
    }
  }));
  return faces;
}
