// Draws the installer artwork (NSIS sidebar + header) as 24-bit BMPs, no dependencies.
// Run: node installer/make-images.js
const fs = require('fs'), path = require('path');
const BLUE = [0x2f, 0x6b, 0xff], WHITE = [255, 255, 255], INK = [0x0f, 0x10, 0x12];

// Logo shapes in a 128x128 box (same as client/logo.svg)
const inRoundRect = (x, y, x0, y0, w, h, r) => {
  const cx = Math.max(x0 + r, Math.min(x, x0 + w - r)), cy = Math.max(y0 + r, Math.min(y, y0 + h - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h;
};
const inTri = (x, y, [ax, ay], [bx, by], [cx, cy]) => {
  const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / d, v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / d;
  return u >= 0 && v >= 0 && u + v <= 1;
};
const inBubble = (x, y) => ((x - 64) / 37) ** 2 + ((y - 60.6) / 32.6) ** 2 <= 1 || inTri(x, y, [36, 100], [42, 80], [58, 91]);
const inBars = (x, y) => inRoundRect(x, y, 47, 52, 8, 18, 4) || inRoundRect(x, y, 60, 44, 8, 34, 4) || inRoundRect(x, y, 73, 52, 8, 18, 4);
// logo colour at logo-space point, or null if outside the tile
function logo(x, y, tile) {
  if (tile && !inRoundRect(x, y, 0, 0, 128, 128, 32)) return null;
  if (inBubble(x, y)) return inBars(x, y) ? BLUE : WHITE;
  return tile ? BLUE : null;
}

function image(w, h, bg, logos) {
  const px = new Array(w * h);
  const SS = 4; // 4x4 supersampling for smooth edges
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const fx = x + (sx + .5) / SS, fy = y + (sy + .5) / SS;
      let c = bg;
      for (const L of logos) {
        const lx = (fx - L.x) / L.s * 128, ly = (fy - L.y) / L.s * 128;
        if (lx < 0 || ly < 0 || lx > 128 || ly > 128) continue;
        const v = logo(lx, ly, L.tile); if (v) c = v;
      }
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
    }
    px[y * w + x] = acc.map(v => Math.round(v / (SS * SS)));
  }
  return { w, h, px };
}

function bmp({ w, h, px }, file) {
  const row = Math.ceil(w * 3 / 4) * 4, size = 54 + row * h, b = Buffer.alloc(size);
  b.write('BM'); b.writeUInt32LE(size, 2); b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28);
  b.writeUInt32LE(row * h, 34); b.writeInt32LE(2835, 38); b.writeInt32LE(2835, 42);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, bl] = px[(h - 1 - y) * w + x], o = 54 + y * row + x * 3;
    b[o] = bl; b[o + 1] = g; b[o + 2] = r;
  }
  fs.writeFileSync(path.join(__dirname, file), b);
  console.log('wrote', file, w + 'x' + h);
}

// Sidebar (welcome / finish pages): flat brand blue with a large white bubble
bmp(image(164, 314, BLUE, [{ x: 22, y: 96, s: 120, tile: false }]), 'sidebar.bmp');
// Header (inner pages): white with the app tile on the right
bmp(image(150, 57, WHITE, [{ x: 100, y: 8, s: 41, tile: true }]), 'header.bmp');
