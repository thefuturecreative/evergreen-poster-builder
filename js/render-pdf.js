// Draws the same layout into a single-page, vector PDF at true physical size.
import { FEATURES } from './fonts.js';
import { imagePlacement } from './render-svg.js';

export async function renderPDF(layout, faces, image, meta = {}) {
  const L = window.PDFLib, H = layout.height;
  const doc = await L.PDFDocument.create();
  doc.registerFontkit(window.fontkit);
  doc.setTitle(meta.title || 'Reflective Poster');
  if (meta.author) doc.setAuthor(meta.author);
  doc.setLanguage('en-US');
  doc.setCreator('Evergreen Reflective Poster Builder');
  const page = doc.addPage([layout.width, layout.height]);

  // Embed only the fonts this poster uses, complete, so printers never substitute.
  const fonts = {};
  for (const key of new Set(layout.items.filter((i) => i.t === 'text').map((i) => i.font))) {
    const f = await doc.embedFont(faces[key].bytes, { subset: false, features: FEATURES });
    fonts[key] = { f, name: page.node.newFontDictionary(f.name, f.ref) };
  }

  const num = (v) => L.PDFNumber.of(Math.round(v * 1000) / 1000);
  const rgb = (hex) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255));
  const op = (name, ...args) => L.PDFOperator.of(name, args);

  function drawText(i) {
    const { f, name } = fonts[i.font], face = faces[i.font], { glyphs, positions } = face.run(i.str);
    const hex = f.encodeText(i.str).asString().replace(/[<>]/g, '');
    let arr = '';
    // Four hex digits per glyph; the numbers between them carry the kerning.
    glyphs.forEach((g, k) => {
      const kern = Math.round((g.advanceWidth - positions[k].xAdvance) * 1000 / face.upem);
      arr += `<${hex.slice(k * 4, k * 4 + 4)}>${kern ? ` ${kern} ` : ''}`;
    });
    page.pushOperators(op('BT'), op('rg', ...rgb(i.color)), op('Tf', name, num(i.size)),
      op('Td', num(i.x), num(H - i.y)), op('TJ', `[${arr}]`), op('ET'));
  }

  function drawPath(i) {
    const ops = [op('q')];
    if (i.fill) ops.push(op('rg', ...rgb(i.fill)));
    if (i.stroke) ops.push(op('RG', ...rgb(i.stroke)), op('w', num(i.width)), op('J', num(1)), op('j', num(1)));
    for (const [c, ...v] of i.cmds) {
      const q = v.map((a, k) => num(k % 2 ? H - a : a));
      ops.push(op({ M: 'm', L: 'l', C: 'c', Z: 'h' }[c], ...q));
    }
    ops.push(op(i.fill && i.stroke ? 'B' : i.fill ? 'f' : 'S'), op('Q'));
    page.pushOperators(...ops);
  }

  async function drawImage(i) {
    const { bytes, type, orientation } = image.print;
    const x = type === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const name = page.node.newXObject('Artwork', x.ref);
    const p = imagePlacement(i), X = p.x, Y = H - p.y - p.h, w = p.w, h = p.h;
    // Phone photos are often stored sideways; turn them with a matrix, not by re-saving pixels.
    const m = {
      1: [w, 0, 0, h, X, Y], 2: [-w, 0, 0, h, X + w, Y], 3: [-w, 0, 0, -h, X + w, Y + h], 4: [w, 0, 0, -h, X, Y + h],
      5: [0, -h, -w, 0, X + w, Y + h], 6: [0, -h, w, 0, X, Y + h], 7: [0, h, w, 0, X, Y], 8: [0, h, -w, 0, X + w, Y],
    }[orientation] || [w, 0, 0, h, X, Y];
    page.pushOperators(op('q'), op('re', num(i.x), num(H - i.y - i.h), num(i.w), num(i.h)), op('W'), op('n'),
      op('cm', ...m.map(num)), op('Do', name), op('Q'));
  }

  for (const i of layout.items) {
    if (i.ghost || i.placeholder) continue;
    if (i.t === 'text') drawText(i);
    else if (i.t === 'path') drawPath(i);
    else await drawImage(i);
  }
  return doc.save();
}
