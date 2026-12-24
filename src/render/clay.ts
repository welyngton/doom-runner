import { Rng } from '../core/rng';
import { bitmap, pack, ramp, type Bitmap, type Rgb } from './pixels';

/**
 * Modelador de "massinha": os sprites do Doom nasceram de bonecos fotografados,
 * então aqui cada personagem é um conjunto de volumes iluminados e reduzidos a poucos tons.
 * Eixos em pixels: x para a direita, y para cima a partir do chão, z na direção de quem olha.
 */
export interface Material { shades: Uint32Array; glow: boolean; grain: number }

export const clay = (colors: Rgb[], grain = 0.12): Material => ({ shades: ramp(colors, 9), glow: false, grain });
export const glow = (color: Rgb): Material => ({ shades: new Uint32Array(9).fill(pack(color)), glow: true, grain: 0 });

export class Clay {
  private readonly depth: Float32Array;
  private readonly light: Float32Array;
  private readonly material: (Material | null)[];
  private readonly cos: number;
  private readonly sin: number;

  constructor(readonly w: number, readonly h: number, yaw = 0, private readonly ground = 1) {
    this.depth = new Float32Array(w * h).fill(-1e9);
    this.light = new Float32Array(w * h);
    this.material = new Array<Material | null>(w * h).fill(null);
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
  }

  ball(x: number, y: number, z: number, r: number | [number, number, number], m: Material): this {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const cx = x * this.cos + z * this.sin + this.w / 2;
    const cz = -x * this.sin + z * this.cos;
    const cy = this.h - this.ground - y;
    const wx = Math.hypot(rx * this.cos, rz * this.sin), wz = Math.hypot(rx * this.sin, rz * this.cos);
    for (let py = Math.max(0, Math.floor(cy - ry)); py <= Math.min(this.h - 1, Math.ceil(cy + ry)); py++) {
      for (let px = Math.max(0, Math.floor(cx - wx)); px <= Math.min(this.w - 1, Math.ceil(cx + wx)); px++) {
        const nx = (px + 0.5 - cx) / wx, ny = (py + 0.5 - cy) / ry;
        const q = 1 - nx * nx - ny * ny;
        if (q < 0) continue;
        const nz = Math.sqrt(q);
        const d = cz + nz * wz;
        const i = py * this.w + px;
        if (d <= this.depth[i]) continue;
        this.depth[i] = d;
        this.material[i] = m;
        this.light[i] = 0.16 + Math.max(0, -nx * 0.42 - ny * 0.6 + nz * 0.62) * 0.86;
      }
    }
    return this;
  }

  /** Membro: esferas encadeadas de um ponto ao outro, com raio variável. */
  limb(a: [number, number, number], ra: number, b: [number, number, number], rb: number, m: Material): this {
    const len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const steps = Math.max(2, Math.ceil(len / Math.max(0.7, Math.min(ra, rb) * 0.28)));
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
        let tone = this.light[i] + noise * m.grain;
        if (!m.glow) {
          // Contorno escuro onde um volume passa na frente do outro.
          for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + ox, ny = y + oy;
            const d = nx < 0 || ny < 0 || nx >= w || ny >= h ? -1e9 : this.depth[ny * w + nx];
            if (d < -1e8) tone -= 0.13;
            else if (d - this.depth[i] > 2.2) tone -= 0.17;
          }
        }
        out.data[i] = m.shades[Math.max(0, Math.min(8, Math.round(tone * 8)))];
      }
    }
    return out;
  }
}
