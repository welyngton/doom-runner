import { Rng } from '../core/rng';
import { bitmap, pack, ramp, tileNoise, type Bitmap, type Rgb } from './pixels';

/**
 * Modelador de "massinha": os sprites do Doom nasceram de bonecos fotografados,
 * então aqui cada personagem é um conjunto de volumes iluminados e reduzidos a poucos tons.
 * Eixos em pixels: x para a direita, y para cima a partir do chão, z na direção de quem olha.
 */
export interface Material { shades: Uint32Array; glow: boolean; grain: number }

const TONES = 6;

/** Tamanho dos sprites em relação às medidas do modelo: perto da densidade das paredes (64 pixels por célula). */
const RESOLUTION = 0.6;

export const clay = (colors: Rgb[], grain = 0.3): Material => ({ shades: ramp(colors, TONES), glow: false, grain });
export const glow = (color: Rgb): Material => ({ shades: new Uint32Array(TONES).fill(pack(color)), glow: true, grain: 0 });

type Point = [number, number, number];

export class Clay {
  readonly w: number;
  readonly h: number;
  private readonly depth: Float32Array;
  private readonly light: Float32Array;
  private readonly material: (Material | null)[];
  private readonly cos: number;
  private readonly sin: number;
  private readonly rough: (x: number, y: number) => number;
  private readonly bumps: (x: number, y: number) => number;

  constructor(w: number, h: number, yaw = 0, private readonly ground = 1, private readonly scale = RESOLUTION) {
    this.w = Math.round(w * scale);
    this.h = Math.round(h * scale);
    const size = this.w * this.h;
    this.depth = new Float32Array(size).fill(-1e9);
    this.light = new Float32Array(size);
    this.material = new Array<Material | null>(size).fill(null);
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
    this.rough = tileNoise(64, 30, 7);
    this.bumps = tileNoise(64, 17, 8);
  }

  /** Volume orgânico, com borda irregular e relevo quebrado para não parecer bola lisa. */
  ball(x: number, y: number, z: number, r: number | Point, m: Material): this {
    return this.solid(x, y, z, r, m, 2);
  }

  /** Volume de quinas marcadas: placas, blocos de músculo, metal. */
  slab(x: number, y: number, z: number, r: number | Point, m: Material): this {
    return this.solid(x, y, z, r, m, 5);
  }

  private solid(x: number, y: number, z: number, r: number | Point, m: Material, power: number): this {
    const k = this.scale;
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const cx = (x * this.cos + z * this.sin) * k + this.w / 2;
    const cz = (-x * this.sin + z * this.cos) * k;
    const cy = this.h - (this.ground + y) * k;
    const wx = Math.max(0.55, Math.hypot(rx * this.cos, rz * this.sin) * k), wz = Math.hypot(rx * this.sin, rz * this.cos) * k;
    const wy = Math.max(0.55, ry * k);
    for (let py = Math.max(0, Math.floor(cy - wy)); py <= Math.min(this.h - 1, Math.ceil(cy + wy)); py++) {
      for (let px = Math.max(0, Math.floor(cx - wx)); px <= Math.min(this.w - 1, Math.ceil(cx + wx)); px++) {
        const nx = (px + 0.5 - cx) / wx, ny = (py + 0.5 - cy) / wy;
        const q = 1 - Math.abs(nx) ** power - Math.abs(ny) ** power;
        const chip = wx > 1.6 && wy > 1.6 ? this.rough(px, py) * m.grain * 0.9 : 0;
        if (q < chip) continue;
        const nz = Math.sqrt(q);
        const d = cz + nz * wz;
        const i = py * this.w + px;
        if (d <= this.depth[i]) continue;
        this.depth[i] = d;
        this.material[i] = m;
        const relief = (this.bumps(px, py) - 0.5) * m.grain * 2.6;
        // Luz dura de cima: topo claro, laterais e barriga na sombra.
        this.light[i] = 0.3 + relief - ny * 0.52 - nx * 0.24 + (nz - 0.5) * 0.5;
      }
    }
    return this;
  }

  /** Membro: volumes encadeados de um ponto ao outro, com raio variável. */
  limb(a: Point, ra: number, b: Point, rb: number, m: Material): this {
    const len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const steps = Math.max(2, Math.ceil(len / Math.max(0.6, Math.min(ra, rb) * 0.28)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.ball(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, Math.max(0.55, ra + (rb - ra) * t), m);
    }
    return this;
  }

  bake(seed = 1): Bitmap {
    const { w, h } = this;
    const rng = new Rng(seed);
    const out = bitmap(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const m = this.material[i];
        const noise = rng.next() - 0.5;
        if (!m) continue;
        let tone = this.light[i] + noise * m.grain * 0.7 + ((x + y) % 2 ? 0.05 : -0.05);
        if (!m.glow) {
          // Contorno escuro onde um volume passa na frente do outro.
          for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + ox, ny = y + oy;
            const d = nx < 0 || ny < 0 || nx >= w || ny >= h ? -1e9 : this.depth[ny * w + nx];
            if (d < -1e8) tone -= 0.12;
            else if (d - this.depth[i] > 1.4) tone -= 0.26;
          }
        }
        out.data[i] = m.shades[Math.max(0, Math.min(TONES - 1, Math.round(tone * (TONES - 1))))];
      }
    }
    return out;
  }
}
