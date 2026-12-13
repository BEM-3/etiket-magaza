// Seed için telifsiz örnek görseller: basit giysi silüetleri PNG olarak çizilir.
import { deflateSync, crc32 } from 'node:zlib';

type Nokta = [number, number];
type Renk = [number, number, number];
export type Sekil = 'tisort' | 'gomlek' | 'kazak' | 'trenckot' | 'mont' | 'elbise' | 'etek' | 'pantolon' | 'ceket' | 'etiket';

const ayna = (sol: Nokta[]): Nokta[] => [...sol, ...sol.map(([x, y]): Nokta => [1 - x, y]).reverse()];

const SILUET: Record<Sekil, Nokta[]> = {
  tisort: ayna([[0.5, 0.25], [0.42, 0.22], [0.32, 0.25], [0.16, 0.38], [0.23, 0.48], [0.32, 0.42], [0.31, 0.8], [0.5, 0.81]]),
  gomlek: ayna([[0.5, 0.2], [0.43, 0.16], [0.32, 0.2], [0.2, 0.3], [0.13, 0.66], [0.22, 0.68], [0.32, 0.42], [0.31, 0.83], [0.5, 0.85]]),
  kazak: ayna([[0.5, 0.21], [0.43, 0.18], [0.31, 0.22], [0.18, 0.34], [0.12, 0.7], [0.22, 0.72], [0.31, 0.46], [0.3, 0.8], [0.5, 0.8]]),
  trenckot: ayna([[0.5, 0.2], [0.43, 0.12], [0.31, 0.17], [0.21, 0.28], [0.15, 0.62], [0.24, 0.64], [0.31, 0.42], [0.29, 0.56], [0.23, 0.92], [0.5, 0.92]]),
  mont: ayna([[0.5, 0.18], [0.41, 0.12], [0.31, 0.2], [0.18, 0.3], [0.11, 0.68], [0.23, 0.7], [0.29, 0.48], [0.28, 0.77], [0.5, 0.78]]),
  elbise: ayna([[0.5, 0.2], [0.43, 0.13], [0.37, 0.13], [0.36, 0.24], [0.37, 0.42], [0.2, 0.88], [0.5, 0.9]]),
  etek: ayna([[0.5, 0.25], [0.37, 0.25], [0.36, 0.32], [0.2, 0.8], [0.5, 0.83]]),
  pantolon: [[0.34, 0.14], [0.66, 0.14], [0.69, 0.4], [0.7, 0.9], [0.56, 0.9], [0.51, 0.42], [0.49, 0.42], [0.44, 0.9], [0.3, 0.9], [0.31, 0.4]],
  ceket: ayna([[0.5, 0.42], [0.42, 0.15], [0.31, 0.2], [0.2, 0.3], [0.15, 0.68], [0.24, 0.7], [0.31, 0.44], [0.29, 0.82], [0.5, 0.83]]),
  etiket: [[0.3, 0.3], [0.38, 0.22], [0.62, 0.22], [0.7, 0.3], [0.7, 0.78], [0.3, 0.78]],
};

/** Silüetin üzerine çizilen dikiş ve kapama çizgileri: x1, y1, x2, y2, kalınlık. */
const CIZGI: Partial<Record<Sekil, [number, number, number, number, number][]>> = {
  gomlek: [[0.5, 0.22, 0.5, 0.85, 0.004]],
  kazak: [[0.3, 0.76, 0.7, 0.76, 0.005], [0.3, 0.78, 0.7, 0.78, 0.003]],
  trenckot: [[0.5, 0.22, 0.46, 0.92, 0.004], [0.28, 0.55, 0.72, 0.55, 0.014], [0.36, 0.66, 0.42, 0.65, 0.004], [0.58, 0.65, 0.64, 0.66, 0.004]],
  mont: [[0.5, 0.2, 0.5, 0.78, 0.006], [0.29, 0.34, 0.71, 0.34, 0.004], [0.29, 0.46, 0.71, 0.46, 0.004], [0.29, 0.58, 0.71, 0.58, 0.004], [0.28, 0.69, 0.72, 0.69, 0.004]],
  elbise: [[0.37, 0.42, 0.63, 0.42, 0.007]],
  etek: [[0.36, 0.31, 0.64, 0.31, 0.005]],
  pantolon: [[0.34, 0.18, 0.66, 0.18, 0.005], [0.39, 0.22, 0.37, 0.88, 0.002], [0.61, 0.22, 0.63, 0.88, 0.002]],
  ceket: [[0.5, 0.42, 0.5, 0.83, 0.004], [0.42, 0.15, 0.5, 0.42, 0.005], [0.58, 0.15, 0.5, 0.42, 0.005]],
  etiket: [[0.36, 0.5, 0.64, 0.5, 0.008], [0.36, 0.57, 0.6, 0.57, 0.005], [0.36, 0.63, 0.55, 0.63, 0.005], [0.36, 0.7, 0.64, 0.7, 0.012]],
};

function icinde(p: Nokta[], x: number, y: number): boolean {
  let ic = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ic = !ic;
  }
  return ic;
}

function uzaklik(x: number, y: number, [x1, y1, x2, y2]: number[]): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

const hex = (h: string): Renk => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Renk;
const karis = (a: Renk, b: Renk, t: number): Renk => a.map((v, i) => v + (b[i] - v) * t) as Renk;

function parca(ad: string, govde: Buffer): Buffer {
  const uzun = Buffer.alloc(4);
  uzun.writeUInt32BE(govde.length);
  const icerik = Buffer.concat([Buffer.from(ad, 'ascii'), govde]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(icerik));
  return Buffer.concat([uzun, icerik, c]);
}

/** ton: aynı üründen farklı kareler üretmek için 0, 1, 2… */
export function giysiCiz(sekil: Sekil, renkHex: string, ton = 0): Buffer {
  const G = 480;
  const Y = 600;
  const govde = hex(renkHex);
  const zemin: Renk = [[236, 238, 234], [228, 232, 235], [240, 235, 230]][ton % 3] as Renk;
  const olcek = [1, 1.25, 0.9][ton % 3];
  const kaydir = [0, 0.04, -0.03][ton % 3];
  const acik = govde[0] + govde[1] + govde[2] > 380;
  const dikis = karis(govde, acik ? [40, 40, 40] : [255, 255, 255], 0.38);
  const p = SILUET[sekil];
  const cizgiler = CIZGI[sekil] ?? [];

  const ornek = (px: number, py: number): Renk => {
    const x = (px / G - 0.5) / olcek + 0.5 + kaydir;
    const y = (py / Y - 0.5) / olcek + 0.5 + kaydir / 2;
    if (!icinde(p, x, y)) {
      const golge = icinde(p, x - 0.012, y - 0.016) ? 0.1 : 0;
      return karis(zemin, [30, 35, 32], golge + (py / Y) * 0.05);
    }
    if (sekil === 'etiket' && Math.hypot(x - 0.5, (y - 0.29) * 1.25) < 0.025) return zemin;
    for (const c of cizgiler) if (uzaklik(x, y, c) < c[4]) return dikis;
    // Hafif kumaş kıvrımı ve yan gölge.
    const kivrim = Math.sin(x * 34 + y * 7) * 0.035 + Math.abs(x - 0.5) * 0.28;
    return karis(govde, [12, 14, 13], Math.max(0, kivrim));
  };

  const ham = Buffer.alloc(Y * (1 + G * 3));
  for (let yy = 0; yy < Y; yy++) {
    for (let xx = 0; xx < G; xx++) {
      const t: Renk = [0, 0, 0];
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const r = ornek(xx + ox, yy + oy);
        for (let i = 0; i < 3; i++) t[i] += r[i] / 4;
      }
      const o = yy * (1 + G * 3) + 1 + xx * 3;
      for (let i = 0; i < 3; i++) ham[o + i] = Math.round(t[i]);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(G, 0);
  ihdr.writeUInt32BE(Y, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    parca('IHDR', ihdr),
    parca('IDAT', deflateSync(ham)),
    parca('IEND', Buffer.alloc(0)),
  ]);
}
