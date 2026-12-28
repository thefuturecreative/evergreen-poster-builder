// Draws a layout as SVG for the live preview.
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = (v) => Math.round(v * 100) / 100;
export const toD = (cmds) => cmds.map(([c, ...v]) => c + v.map(n).join(' ')).join('');

/** Where the whole image sits relative to its frame, given zoom and position. */
export function imagePlacement(i) {
  const w = i.w * i.zoom, h = i.h * i.zoom;
  return { w, h, x: i.x - (w - i.w) * i.px, y: i.y - (h - i.h) * i.py };
}

export function renderSVG(layout, imageURL) {
  const out = layout.items.map((i) => {
    if (i.t === 'path') {
      if (i.ghost) return '';
      const s = i.stroke ? ` stroke="${i.stroke}" stroke-width="${n(i.width)}" stroke-linecap="round" stroke-linejoin="round"` : '';
      return `<path d="${toD(i.cmds)}" fill="${i.fill || 'none'}"${s}/>`;
    }
    if (i.t === 'text') return `<text x="${n(i.x)}" y="${n(i.y)}" font-size="${n(i.size)}" font-family="poster-${i.font}" fill="${i.color}">${esc(i.str)}</text>`;
    if (i.placeholder) {
      const cx = i.x + i.w / 2, cy = i.y + i.h / 2, u = i.w / 100;
      return `<g class="slot" data-jump="image"><rect x="${n(i.x)}" y="${n(i.y)}" width="${n(i.w)}" height="${n(i.h)}" fill="#fff" stroke="#9AA3AF" stroke-width="${n(u * 0.5)}" stroke-dasharray="${n(u * 2)} ${n(u * 1.6)}"/>`
        + `<text x="${n(cx)}" y="${n(cy)}" text-anchor="middle" font-size="${n(u * 4.6)}" font-family="poster-body" fill="#6B7482">Your drawing or artifact goes here</text></g>`;
    }
    const p = imagePlacement(i);
    return `<clipPath id="frame"><rect x="${n(i.x)}" y="${n(i.y)}" width="${n(i.w)}" height="${n(i.h)}"/></clipPath>`
      + `<g clip-path="url(#frame)" id="poster-image"><image href="${imageURL}" x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" preserveAspectRatio="none"/></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="Live preview of your poster"><rect width="100%" height="100%" fill="#fff"/>${out.join('')}</svg>`;
}
