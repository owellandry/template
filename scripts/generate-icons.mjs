// Genera los iconos PNG de la PWA sin dependencias: cuadrado negro con "CL" en blanco.
// Uso: node scripts/generate-icons.mjs  (escribe en public/)
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Cobertura (0..1) de la letra en el punto, en coordenadas de un lienzo 100x100. */
function inside(x, y, safe) {
  // Las letras ocupan el recuadro [lo, hi]; con `safe` quedan dentro del 80 % central (maskable).
  const lo = safe ? 26 : 20;
  const hi = safe ? 74 : 80;
  const span = hi - lo;
  const u = (x - lo) / span;
  const v = (y - lo) / span;
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  const t = 0.2;
  // C: anillo abierto por la derecha, ocupa u en [0, 0.5].
  const cx = 0.25;
  const cy = 0.5;
  const dx = (u - cx) * 2;
  const dy = v - cy;
  const r = Math.hypot(dx, dy);
  const ring = r <= 0.5 && r >= 0.5 - t && !(dx > 0 && Math.abs(dy) < 0.22);
  // L: trazo vertical y base, u en [0.58, 1].
  const stem = u >= 0.58 && u <= 0.58 + t * 0.5 && v >= 0 && v <= 1;
  const base = u >= 0.58 && u <= 1 && v >= 1 - t && v <= 1;
  return ring || stem || base;
}

function render(size, safe) {
  const rows = [];
  const samples = 3;
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let sy = 0; sy < samples; sy++)
        for (let sx = 0; sx < samples; sx++) {
          const px = ((x + (sx + 0.5) / samples) / size) * 100;
          const py = ((y + (sy + 0.5) / samples) / size) * 100;
          if (inside(px, py, safe)) hit++;
        }
      const value = Math.round((hit / (samples * samples)) * 255);
      row[1 + x * 3] = value;
      row[2 + x * 3] = value;
      row[3 + x * 3] = value;
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // 8 bits
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

writeFileSync("public/icon-192.png", render(192, false));
writeFileSync("public/icon-512.png", render(512, false));
writeFileSync("public/icon-maskable-512.png", render(512, true));
console.log("Iconos generados en public/");
