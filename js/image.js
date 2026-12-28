// Reads an uploaded image entirely in the browser. The original pixels go into the
// PDF whenever possible; only a small copy is made for the on-screen preview.

/** Orientation tag and number of color channels from a JPEG header. */
export function readJpeg(bytes) {
  const v = new DataView(bytes);
  const info = { orientation: 1, channels: 3 };
  let o = 2;
  while (o + 4 < v.byteLength) {
    if (v.getUint8(o) !== 0xff) { o++; continue; }
    const m = v.getUint8(o + 1);
    if (m === 0xff) { o++; continue; }
    if (m === 0xda || m === 0xd9) break;
    const len = v.getUint16(o + 2);
    if (m === 0xe1 && len > 14 && v.getUint32(o + 4) === 0x45786966) {
      const tiff = o + 10, le = v.getUint16(tiff) === 0x4949, dir = tiff + v.getUint32(tiff + 4, le);
      if (dir + 2 < v.byteLength) {
        const n = v.getUint16(dir, le);
        for (let i = 0; i < n && dir + 14 + i * 12 <= v.byteLength; i++) {
          if (v.getUint16(dir + 2 + i * 12, le) === 0x0112) info.orientation = v.getUint16(dir + 10 + i * 12, le) || 1;
        }
      }
    }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) info.channels = v.getUint8(o + 9);
    o += 2 + len;
  }
  return info;
}

function toCanvas(img, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  return c;
}
const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This image is too large for the browser to convert.'))), type, q));

export async function loadImage(blob) {
  const bytes = await blob.arrayBuffer(), sig = new Uint8Array(bytes.slice(0, 4));
  const jpeg = sig[0] === 0xff && sig[1] === 0xd8, png = sig[0] === 0x89 && sig[1] === 0x50;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch {
      throw new Error('This browser can’t open that file. Please save it as a JPG or PNG and try again. (iPhone HEIC photos can be exported as JPG.)');
    }
    const w = img.naturalWidth, h = img.naturalHeight; // already turned upright by the browser
    if (!w || !h) throw new Error('That image has no readable size. Please save it as a JPG or PNG and try again.');
    const k = Math.min(1, 1600 / Math.max(w, h));
    const preview = await toBlob(toCanvas(img, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), 'image/jpeg', 0.88);

    let print;
    const info = jpeg ? readJpeg(bytes) : null;
    if (jpeg && info.channels !== 4) print = { bytes, type: 'image/jpeg', orientation: info.orientation };
    else if (png && w * h < 6e6) print = { bytes, type: 'image/png', orientation: 1 };
    else { // very large PNG, WebP, GIF, HEIC, CMYK JPEG: convert at the same pixel size, never larger
      const b = await toBlob(toCanvas(img, w, h), 'image/jpeg', 0.95);
      print = { bytes: await b.arrayBuffer(), type: 'image/jpeg', orientation: 1 };
    }
    return { w, h, previewURL: URL.createObjectURL(preview), print, name: blob.name || 'image', blob };
  } finally { URL.revokeObjectURL(url); }
}
