import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure-Node PNG + ICO generator for Dynamic Island Liquid Glass app icon (256x256)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - half + 0.5) / half; // -1..1
      const ny = (y - half + 0.5) / half;

      // Squircle backdrop
      const dOuter = sdRoundedBox(nx, ny, 0.88, 0.88, 0.42);
      const aaOuter = Math.max(0, Math.min(1, 0.5 - dOuter * (size * 0.35)));
      if (aaOuter <= 0) continue;

      // Deep dark liquid glass background gradient
      let r = 14 + (1 - ny) * 18 + Math.max(0, -nx) * 10;
      let g = 18 + (1 - ny) * 20 + Math.max(0, nx) * 14;
      let b = 32 + (1 - ny) * 32 + Math.max(0, nx) * 24;

      // Specular rim glow on outer squircle
      const rim = Math.exp(-Math.abs(dOuter + 0.03) * 26);
      r += rim * 120;
      g += rim * 150;
      b += rim * 210;

      // Top liquid specular sheen
      const sheen = Math.exp(-Math.pow((ny + 0.62) * 3.4, 2)) * Math.max(0, 1 - Math.abs(nx) * 1.15);
      r += sheen * 48;
      g += sheen * 58;
      b += sheen * 78;

      // Center Dynamic Island pill
      const dPill = sdRoundedBox(nx, ny, 0.64, 0.25, 0.25);
      const pillMask = Math.max(0, Math.min(1, 0.5 - dPill * (size * 0.4)));

      if (pillMask > 0) {
        const pr = 6;
        const pg = 8;
        const pb = 14;
        r = r * (1 - pillMask) + pr * pillMask;
        g = g * (1 - pillMask) + pg * pillMask;
        b = b * (1 - pillMask) + pb * pillMask;
      }

      // Pill glowing iridescent border
      const pillRim = Math.exp(-Math.abs(dPill) * 42);
      r += pillRim * (145 + nx * 60);
      g += pillRim * (155 - nx * 20);
      b += pillRim * (255 - nx * 40);

      // Left glowing AI orb (Claude terracotta / amber)
      const dLeft = Math.hypot(nx + 0.32, ny);
      const leftCore = Math.max(0, Math.min(1, 0.5 - (dLeft - 0.12) * (size * 0.45)));
      const leftGlow = Math.exp(-dLeft * 7.5);
      r += leftGlow * 130;
      g += leftGlow * 62;
      b += leftGlow * 34;
      if (leftCore > 0) {
        r = r * (1 - leftCore) + 235 * leftCore;
        g = g * (1 - leftCore) + 126 * leftCore;
        b = b * (1 - leftCore) + 84 * leftCore;
      }

      // Right glowing AI orb (AGY / Codex cyan-indigo)
      const dRight = Math.hypot(nx - 0.32, ny);
      const rightCore = Math.max(0, Math.min(1, 0.5 - (dRight - 0.12) * (size * 0.45)));
      const rightGlow = Math.exp(-dRight * 7.5);
      r += rightGlow * 45;
      g += rightGlow * 115;
      b += rightGlow * 185;
      if (rightCore > 0) {
        r = r * (1 - rightCore) + 96 * rightCore;
        g = g * (1 - rightCore) + 210 * rightCore;
        b = b * (1 - rightCore) + 255 * rightCore;
      }

      // Center subtle pulse dot
      const dMid = Math.hypot(nx, ny);
      const midCore = Math.max(0, Math.min(1, 0.5 - (dMid - 0.045) * (size * 0.45)));
      if (midCore > 0) {
        r = r * (1 - midCore) + 240 * midCore;
        g = g * (1 - midCore) + 248 * midCore;
        b = b * (1 - midCore) + 255 * midCore;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = clamp(r);
      rgba[idx + 1] = clamp(g);
      rgba[idx + 2] = clamp(b);
      rgba[idx + 3] = clamp(aaOuter * 255);
    }
  }
  return encodePNG(size, size, rgba);
}

function buildIco(pngBuffers) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, data } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers.map((p) => p.data)]);
}

const buildDir = path.resolve(process.cwd(), 'build');
fs.mkdirSync(buildDir, { recursive: true });

const png256 = renderIcon(256);
const png64 = renderIcon(64);
const png32 = renderIcon(32);

fs.writeFileSync(path.join(buildDir, 'icon.png'), png256);
fs.writeFileSync(
  path.join(buildDir, 'icon.ico'),
  buildIco([
    { size: 256, data: png256 },
    { size: 64, data: png64 },
    { size: 32, data: png32 },
  ])
);

console.log('[generate-icon] Generated build/icon.png & build/icon.ico');
