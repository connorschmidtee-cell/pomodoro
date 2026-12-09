import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
mkdirSync(root, { recursive: true });

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    raw[start] = 0;
    rgba.copy(raw, start + 1, y * stride, y * stride + stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const PAPER = [0xf3, 0xf1, 0xed];
const TRACK = [0xd5, 0xce, 0xc4];
const ACCENT = [0x24, 0x3f, 0x4c];

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mix(dst, src, amount) {
  const a = Math.min(1, Math.max(0, amount));
  return [
    dst[0] * (1 - a) + src[0] * a,
    dst[1] * (1 - a) + src[1] * a,
    dst[2] * (1 - a) + src[2] * a,
  ];
}

function draw(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const radius = size * (maskable ? 0.22 : 0.32);
  const stroke = size * (maskable ? 0.038 : 0.046);
  const inner = radius - stroke / 2;
  const outer = radius + stroke / 2;
  const arcStart = 0.42;
  const arcEnd = Math.PI * 2 - 0.42;
  const capA = [cx + Math.sin(arcStart) * radius, cy - Math.cos(arcStart) * radius];
  const capB = [cx + Math.sin(arcEnd) * radius, cy - Math.cos(arcEnd) * radius];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      let ang = Math.atan2(dx, -dy);
      if (ang < 0) ang += Math.PI * 2;
      const ring = smoothstep(inner - 1.1, inner + 0.15, d) * (1 - smoothstep(outer - 0.15, outer + 1.1, d));
      const inArc = ang >= arcStart && ang <= arcEnd;
      const cap = (center) => 1 - smoothstep(stroke / 2 - 0.2, stroke / 2 + 1.05, Math.hypot(x - center[0], y - center[1]));
      const accent = Math.max(inArc ? ring : 0, cap(capA), cap(capB));
      let rgb = PAPER;
      rgb = mix(rgb, TRACK, ring);
      rgb = mix(rgb, ACCENT, accent);
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(rgb[0]);
      rgba[i + 1] = Math.round(rgb[1]);
      rgba[i + 2] = Math.round(rgb[2]);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

for (const [name, size, maskable] of [
  ["pwa-192.png", 192, false],
  ["pwa-512.png", 512, false],
  ["maskable-192.png", 192, true],
  ["maskable-512.png", 512, true],
]) {
  writeFileSync(join(root, name), encodePNG(size, size, draw(size, maskable)));
  console.log(name);
}
