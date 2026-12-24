import type { FloorTex, SkyId, WallTex } from '../core/levels';
import { Rng } from '../core/rng';
import { bitmap, mix, pack, ramp, tileNoise, type Bitmap, type Rgb } from './pixels';

export const TEX = 64;

/** Superfície em construção: um tom (0 a 1) e um material por pixel. */
class Surface {
  readonly tone = new Float32Array(TEX * TEX);
  readonly material = new Uint8Array(TEX * TEX);
  readonly rng: Rng;

  constructor(readonly seed: number) {
    this.rng = new Rng(seed);
  }

  each(fn: (x: number, y: number, i: number) => void): void {
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) fn(x, y, y * TEX + x);
  }

  fill(tone: number, noise: number, coarse = 8): this {
    const big = tileNoise(TEX, coarse, this.seed + 1);
    const fine = tileNoise(TEX, 32, this.seed + 2);
    this.each((x, y, i) => {
      this.tone[i] = tone + (big(x, y) - 0.5) * noise + (fine(x, y) - 0.5) * noise * 0.7 + (this.rng.next() - 0.5) * noise * 0.5;
    });
    return this;
  }

  add(x: number, y: number, amount: number): void {
    this.tone[((y + TEX) % TEX) * TEX + ((x + TEX) % TEX)] += amount;
  }

  set(x: number, y: number, tone: number, material = 0): void {
    const i = ((y + TEX) % TEX) * TEX + ((x + TEX) % TEX);
    this.tone[i] = tone;
    this.material[i] = material;
  }

  /** Placa em relevo: brilho em cima e à esquerda, sombra embaixo e à direita. */
  panel(x: number, y: number, w: number, h: number, lift = 0.22, offset = 0): this {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let d = offset;
        if (j === 0 || i === 0) d += lift;
        else if (j === h - 1 || i === w - 1) d -= lift * 1.5;
        this.add(x + i, y + j, d);
      }
    }
    return this;
  }

  rect(x: number, y: number, w: number, h: number, tone: number, material: number): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, tone + (this.rng.next() - 0.5) * 0.08, material);
    return this;
  }

  rivet(x: number, y: number): void {
    this.add(x, y, 0.4);
    this.add(x + 1, y + 1, -0.35);
    this.add(x + 1, y, -0.05);
    this.add(x, y + 1, -0.1);
  }

  /** Escorridos verticais de sujeira ou sangue. */
  drips(count: number, amount: number, material = -1): this {
    for (let n = 0; n < count; n++) {
      const x = this.rng.int(0, 63), top = this.rng.int(0, 20), len = this.rng.int(8, 38);
      for (let j = 0; j < len; j++) {
        this.add(x, top + j, amount * (1 - j / len));
        if (material >= 0) this.material[((top + j) % TEX) * TEX + x] = material;
      }
    }
    return this;
  }

  /** Pedras irregulares: cada pixel pertence à semente mais próxima. */
  stones(count: number, squash: number, gapWidth: number, depth: number): this {
    const pts: [number, number, number][] = [];
    const cols = Math.round(Math.sqrt(count * squash)), rows = Math.round(count / cols);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        pts.push([
          ((c + 0.5 * (r % 2) + this.rng.range(0.2, 0.8)) / cols) * TEX,
          ((r + this.rng.range(0.25, 0.75)) / rows) * TEX,
          this.rng.range(-0.12, 0.12),
        ]);
      }
    }
    const wrap = (d: number): number => (d > TEX / 2 ? d - TEX : d < -TEX / 2 ? d + TEX : d);
    this.each((x, y, i) => {
      let d1 = 1e9, d2 = 1e9, near = pts[0], nx = 0, ny = 0;
      for (const p of pts) {
        const dx = wrap(x - p[0]), dy = wrap(y - p[1]) * squash;
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; near = p; nx = dx; ny = dy; } else if (d < d2) d2 = d;
      }
      const edge = d2 - d1;
      if (edge < gapWidth) this.tone[i] -= depth;
      else this.tone[i] += near[2] - ((nx + ny) / TEX) * 1.5 + (edge < gapWidth + 1.6 ? -0.08 : 0.05);
    });
    return this;
  }

  bricks(w: number, h: number, lift: number): this {
    for (let row = 0; row * h < TEX; row++) {
      for (let col = 0; col * w < TEX; col++) {
        this.panel(col * w + (row % 2 ? w / 2 : 0), row * h, w, h, lift, this.rng.range(-0.09, 0.09));
      }
    }
    return this;
  }

  bake(...materials: Rgb[][]): Bitmap {
    const ramps = materials.map((m) => ramp(m, 12));
    const out = bitmap(TEX, TEX);
    this.each((_x, _y, i) => {
      const shades = ramps[this.material[i]] ?? ramps[0];
      out.data[i] = shades[Math.max(0, Math.min(11, Math.round(this.tone[i] * 11)))];
    });
    return out;
  }
}

const GRAY = [0x131313, 0x4b4b4b, 0x7f7f7f, 0xb7b7b7];
const BROWN = [0x140c05, 0x43301b, 0x6f5132, 0xa07a50];
const STEEL = [0x0d1013, 0x363c42, 0x666e74, 0xaab2b4];
const TAN = [0x1a140c, 0x4f4330, 0x85734f, 0xb8a67a];
const EARTH = [0x120a05, 0x3c2716, 0x64452a, 0x8d6a45];
const MOSS = [0x0a0f06, 0x26341a, 0x43562c, 0x6b7d45];
const MARBLE = [0x060d07, 0x1e3a22, 0x3d6a41, 0x7fa67a];
const FLESH = [0x1c0505, 0x5b1712, 0x9b3d2f, 0xd98f73];
const RUST = [0x180603, 0x52200f, 0x8b4021, 0xc77a48];
const LAVA = [0x2a0500, 0xb02a00, 0xff8a10, 0xfff2a0];
const BLUE = [0x04082a, 0x1430a0, 0x3f77f0, 0xc8e8ff];
const HAZARD = [0x6b4a00, 0xb88a00, 0xe8b818, 0xffe070];
const BLACK = [0x000000, 0x0c0c0c, 0x1c1c1c, 0x303030];
const BLOOD = [0x200000, 0x680000, 0xa01010, 0xd84030];
const BONE = [0x1c140c, 0x5e4c38, 0x9b8668, 0xddcba6];

const WALL_PAINTERS: Record<WallTex, () => Bitmap> = {
  concrete: () => {
    const t = new Surface(11).fill(0.55, 0.22, 6);
    t.panel(0, 0, 32, 64, 0.14).panel(32, 0, 32, 64, 0.14).panel(0, 42, 64, 3, 0.2, -0.12);
    for (const x of [4, 27, 36, 59]) for (const y of [5, 36, 58]) t.rivet(x, y);
    return t.drips(9, -0.16).bake(GRAY);
  },
  brick: () => new Surface(12).fill(0.5, 0.26, 10).bricks(16, 8, 0.2).drips(5, -0.1).bake([0x101010, 0x3c3c3e, 0x68686a, 0x9a9a98]),
  wood: () => {
    const t = new Surface(13).fill(0.5, 0.1);
    const grain = tileNoise(TEX, 16, 99);
    t.each((x, y, i) => { t.tone[i] += (grain(x * 3, y * 0.5) - 0.5) * 0.34; });
    for (let x = 0; x < 64; x += 11) t.panel(x, 0, 11, 64, 0.16, t.rng.range(-0.08, 0.08));
    t.rect(0, 30, 64, 8, 0.3, 1).panel(0, 30, 64, 8, 0.2);
    for (let x = 3; x < 64; x += 11) { t.rivet(x, 33); t.rivet(x + 4, 33); }
    return t.bake(BROWN, STEEL);
  },
  stone: () => new Surface(14).fill(0.5, 0.28, 12).stones(20, 1.7, 1.3, 0.42).bake(TAN),
  metal: () => {
    const t = new Surface(15).fill(0.48, 0.14, 4);
    t.panel(0, 0, 64, 20, 0.2).panel(0, 20, 32, 44, 0.2, -0.05).panel(32, 20, 32, 44, 0.2, 0.04);
    for (let x = 4; x < 64; x += 8) { t.rivet(x, 3); t.rivet(x, 15); }
    for (let y = 26; y < 56; y += 5) for (let x = 38; x < 58; x++) t.add(x, y, -0.3);
    return t.drips(7, -0.14).bake(STEEL);
  },
  tech: () => {
    const t = new Surface(16).fill(0.42, 0.12, 4);
    t.panel(0, 0, 64, 64, 0.16).panel(6, 6, 52, 22, 0.24, -0.12).panel(6, 36, 24, 22, 0.24).panel(34, 36, 24, 22, 0.24);
    for (let y = 9; y < 25; y += 4) for (let x = 10; x < 54; x += 1) if (t.rng.next() < 0.62) t.set(x, y, t.rng.range(0.45, 1), 1);
    t.rect(10, 42, 16, 3, 0.8, 2).rect(10, 49, 10, 3, 0.75, 1);
    for (let y = 40; y < 55; y += 3) for (let x = 38; x < 54; x++) t.add(x, y, -0.3);
    return t.bake(STEEL, BLUE, LAVA);
  },
  marble: () => {
    const t = new Surface(17).fill(0.46, 0.4, 6);
    const vein = tileNoise(TEX, 7, 44);
    t.each((x, y, i) => { if (Math.abs(vein(x, y) - 0.5) < 0.025) t.tone[i] += 0.28; });
    return t.bricks(32, 32, 0.24).bake(MARBLE);
  },
  flesh: () => {
    const t = new Surface(18).fill(0.42, 0.3, 8);
    const a = tileNoise(TEX, 5, 71), b = tileNoise(TEX, 9, 72);
    t.each((x, y, i) => { t.tone[i] += Math.sin(a(x, y) * 26 + b(x, y) * 9) * 0.24; });
    return t.drips(6, -0.2).bake(FLESH);
  },
  redrock: () => {
    const t = new Surface(19).fill(0.46, 0.34, 7);
    const a = tileNoise(TEX, 4, 81);
    t.each((x, y, i) => { t.tone[i] += Math.sin(y * 0.55 + a(x, y) * 9) * 0.17; });
    return t.bake(RUST);
  },
  castle: () => new Surface(20).fill(0.52, 0.24, 9).bricks(32, 16, 0.24).drips(8, -0.13).bake([0x15100b, 0x4a3b2c, 0x7a6650, 0xab9678]),
};

const FLOOR_PAINTERS: Record<FloorTex, () => Bitmap> = {
  tiles: () => new Surface(31).fill(0.42, 0.18, 8).panel(0, 0, 32, 32, 0.14).panel(32, 0, 32, 32, 0.14, -0.06)
    .panel(0, 32, 32, 32, 0.14, -0.06).panel(32, 32, 32, 32, 0.14).bake([0x101112, 0x3c3d3f, 0x66676a, 0x909194]),
  planks: () => {
    const t = new Surface(32).fill(0.42, 0.14);
    const grain = tileNoise(TEX, 16, 98);
    t.each((x, y, i) => { t.tone[i] += (grain(x * 0.5, y * 3) - 0.5) * 0.3; });
    for (let y = 0; y < 64; y += 16) t.panel(0, y, 64, 16, 0.15, t.rng.range(-0.08, 0.08));
    return t.bake(BROWN);
  },
  dirt: () => new Surface(33).fill(0.44, 0.46, 14).bake(EARTH),
  grass: () => {
    const t = new Surface(34).fill(0.44, 0.42, 9);
    for (let n = 0; n < 260; n++) { const x = t.rng.int(0, 63), y = t.rng.int(0, 63); t.add(x, y, 0.24); t.add(x, y + 1, -0.14); }
    return t.bake(MOSS);
  },
  cobble: () => new Surface(35).fill(0.46, 0.2, 12).stones(36, 1, 1.4, 0.36).bake([0x0c0c0c, 0x383735, 0x625f5a, 0x949088]),
  grate: () => {
    const t = new Surface(36).fill(0.36, 0.14, 6);
    for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x += 8) t.panel(x, y, 7, 7, 0.16, (x + y) % 16 ? 0 : -0.07);
    return t.bake(STEEL);
  },
  lava: () => {
    const t = new Surface(37).fill(0.36, 0.24, 8).stones(14, 1, 3, 0);
    const probe = new Surface(37).stones(14, 1, 3, 9);
    t.each((_x, _y, i) => { if (probe.tone[i] < -5) { t.material[i] = 1; t.tone[i] = t.rng.range(0.4, 0.75); } });
    return t.bake([0x0b0504, 0x2b1a16, 0x4c332b, 0x755247], LAVA);
  },
  bone: () => new Surface(38).fill(0.4, 0.3, 10).stones(44, 1.4, 1.2, 0.34).bake(BONE.map((c) => mix(c, 0x1a0c08, 0.35))),
  ash: () => new Surface(39).fill(0.4, 0.5, 11).bake([0x120605, 0x3a1b14, 0x613426, 0x8f5a42]),
};

/** Placa de seta amarela e preta, na parede do fim do corredor. */
function arrowSign(dir: -1 | 1): Bitmap {
  const t = new Surface(51).fill(0.4, 0.14, 4).panel(0, 0, 64, 64, 0.2);
  t.rect(3, 14, 58, 36, 0.35, 2);
  for (const start of [6, 24, 42]) {
    for (let y = 0; y < 28; y++) {
      const reach = y < 14 ? y : 27 - y;
      for (let k = 0; k < 9; k++) {
        const x = start + Math.floor(reach * 0.62) + k;
        t.set(dir > 0 ? x : 63 - x, 18 + y, 0.72 + (k < 2 ? 0.2 : 0), 1);
      }
    }
  }
  return t.panel(2, 13, 60, 38, 0.2).bake(STEEL, HAZARD, BLACK);
}

/** Barreiras baixas (pular) e altas (abaixar), três aparências de cada. */
function lowBarrier(skin: number): Bitmap {
  const t = new Surface(60 + skin);
  if (skin === 0) {
    t.fill(0.6, 0.18, 6);
    for (const x of [0, 32]) {
      t.panel(x, 0, 32, 64, 0.3).panel(x + 4, 12, 24, 40, 0.3, -0.12);
      for (let i = 0; i < 24; i++) { t.add(x + 4 + i, 12 + Math.floor(i * 1.6), 0.24); t.add(x + 4 + i, 14 + Math.floor(i * 1.6), -0.24); }
    }
    return t.bake([0x1b1108, 0x5e4426, 0x96713f, 0xcfa86a]);
  }
  if (skin === 1) {
    t.fill(0.6, 0.14, 6);
    t.each((x, y, i) => {
      const stripe = Math.floor((x + y * 0.5) / 8) % 2;
      t.material[i] = stripe;
      if (y < 8 || y > 55) { t.material[i] = 2; t.tone[i] = 0.5; }
    });
    return t.panel(0, 0, 64, 64, 0.2).bake(HAZARD, BLACK, STEEL);
  }
  return t.fill(0.58, 0.26, 12).stones(12, 1.4, 1.6, 0.4).bake(GRAY);
}

function highBarrier(skin: number): Bitmap {
  const t = new Surface(70 + skin);
  if (skin === 0) {
    t.fill(0.45, 0.14, 4).panel(0, 0, 64, 40, 0.22).panel(0, 40, 64, 24, 0.22);
    t.each((x, y, i) => {
      if (y > 43 && y < 61) { t.material[i] = Math.floor((x + y) / 8) % 2 ? 1 : 2; t.tone[i] = 0.7; }
    });
    for (let x = 4; x < 64; x += 8) { t.rivet(x, 4); t.rivet(x, 34); }
    return t.bake(STEEL, BLOOD, BONE);
  }
  if (skin === 1) {
    t.fill(0.55, 0.16, 6);
    for (let y = 0; y < 64; y += 16) t.panel(0, y, 64, 16, 0.26, t.rng.range(-0.08, 0.08));
    t.rect(10, 0, 6, 64, 0.4, 1).rect(48, 0, 6, 64, 0.4, 1).panel(10, 0, 6, 64, 0.2).panel(48, 0, 6, 64, 0.2);
    return t.bake([0x1b1108, 0x57401f, 0x8b6a3c, 0xc09a60], STEEL);
  }
  t.fill(0.45, 0.2, 8);
  const out = t.bake(STEEL);
  // Grade com pontas: os vãos ficam transparentes.
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const bar = x % 8 < 4, beam = y < 7 || (y > 34 && y < 41);
      const tip = y > 52 && Math.abs((x % 8) - 1.5) > (64 - y) / 5;
      if ((!bar && !beam) || (tip && !beam)) out.data[y * 64 + x] = 0;
      else if (bar && x % 8 === 0) out.data[y * 64 + x] = pack(0xaab2b4);
    }
  }
  return out;
}

function portal(): Bitmap {
  const t = new Surface(80).fill(0.4, 0.2, 8);
  const n = tileNoise(TEX, 6, 82);
  t.each((x, y, i) => {
    const d = Math.hypot(x - 31.5, y - 31.5);
    t.tone[i] = 0.55 + Math.sin(d * 0.6 + n(x, y) * 6) * 0.3 + (d < 12 ? 0.3 : 0);
  });
  return t.bake([0x021a0a, 0x0a7a30, 0x40e070, 0xe8ffe0]);
}

function sky(id: SkyId): Bitmap {
  const w = 256, h = 128;
  const out = bitmap(w, h);
  const cfg = {
    mountains: { top: 0x55595d, low: 0xb4b6b6, cloud: 0xd0d2d2, far: 0x6a6e70, near: 0x2c2e2d, tall: 34 },
    dusk: { top: 0x5a1c04, low: 0xf09030, cloud: 0xffc060, far: 0x6b3a1c, near: 0x2a1a10, tall: 22 },
    hell: { top: 0x2a0202, low: 0xc02a08, cloud: 0xff7028, far: 0x5a1208, near: 0x1c0503, tall: 40 },
  }[id];
  const clouds = tileNoise(w, 8, 91), fine = tileNoise(w, 24, 92), ridge = tileNoise(w, 12, 93), jag = tileNoise(w, 48, 94);
  const air = Array.from({ length: 14 }, (_, i) => pack(mix(cfg.top, cfg.low, i / 13)));
  const puff = Array.from({ length: 14 }, (_, i) => pack(mix(mix(cfg.top, cfg.low, i / 13), cfg.cloud, 0.45)));
  const far = ramp([mix(cfg.far, 0, 0.4), cfg.far], 5), near = ramp([mix(cfg.near, 0, 0.4), mix(cfg.near, 0xffffff, 0.12)], 5);
  for (let x = 0; x < w; x++) {
    const farTop = h - 12 - ridge(x, 0) * cfg.tall - jag(x, 9) * 7;
    const nearTop = h - 2 - ridge(x + 90, 60) * cfg.tall * 0.8 - jag(x, 40) * 9;
    for (let y = 0; y < h; y++) {
      const band = Math.min(13, Math.floor((y / h) * 14 + ((x + y) % 2) * 0.5));
      const c = clouds(x, y * 3) * 0.65 + fine(x, y * 4) * 0.35;
      let color = c > 0.55 ? puff[band] : air[band];
      const grit = Math.min(4, Math.floor(fine(x * 2, y * 2) * 5));
      if (y > farTop) color = far[grit];
      if (y > nearTop) color = near[grit];
      out.data[y * w + x] = color;
    }
  }
  return out;
}

export interface TextureSet {
  walls: Record<WallTex, Bitmap>;
  floors: Record<FloorTex, Bitmap>;
  skies: Record<SkyId, Bitmap>;
  arrows: { left: Bitmap; right: Bitmap };
  low: Bitmap[];
  high: Bitmap[];
  portal: Bitmap;
}

export function buildTextures(): TextureSet {
  const paint = <K extends string>(painters: Record<K, () => Bitmap>): Record<K, Bitmap> => {
    const out = {} as Record<K, Bitmap>;
    for (const key in painters) out[key] = painters[key]();
    return out;
  };
  return {
    walls: paint(WALL_PAINTERS),
    floors: paint(FLOOR_PAINTERS),
    skies: { mountains: sky('mountains'), dusk: sky('dusk'), hell: sky('hell') },
    arrows: { left: arrowSign(-1), right: arrowSign(1) },
    low: [0, 1, 2].map(lowBarrier),
    high: [0, 1, 2].map(highBarrier),
    portal: portal(),
  };
}
