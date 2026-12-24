import { Rng } from '../core/rng';

/** Cor 0xRRGGBB. */
export type Rgb = number;

export interface Bitmap {
  w: number;
  h: number;
  /** Pixels em ABGR (formato do ImageData); zero é transparente. */
  data: Uint32Array;
}

export const pack = (c: Rgb): number => (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | (c >>> 16)) >>> 0;

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  const ch = (shift: number): number => {
    const x = (a >> shift) & 255;
    return Math.round(x + (((b >> shift) & 255) - x) * k) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Rampa de tons entre várias cores, como as faixas de uma paleta de 256 cores. */
export function ramp(colors: Rgb[], steps = 10): Uint32Array {
  const out = new Uint32Array(steps);
  for (let i = 0; i < steps; i++) {
    const p = (i / (steps - 1)) * (colors.length - 1);
    const k = Math.min(colors.length - 2, Math.floor(p));
    out[i] = pack(mix(colors[k], colors[k + 1], p - k));
  }
  return out;
}

export function bitmap(w: number, h: number): Bitmap {
  return { w, h, data: new Uint32Array(w * h) };
}

/** Ruído suave que se repete nas bordas; devolve valores de 0 a 1. */
export function tileNoise(size: number, cells: number, seed: number): (x: number, y: number) => number {
  const rng = new Rng(seed);
  const grid = Array.from({ length: cells * cells }, () => rng.next());
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = (x / size) * cells, gy = (y / size) * cells;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const at = (i: number, j: number): number =>
      grid[(((y0 + j) % cells) + cells) % cells * cells + (((x0 + i) % cells) + cells) % cells];
    const tx = smooth(gx - x0), ty = smooth(gy - y0);
    const top = at(0, 0) + (at(1, 0) - at(0, 0)) * tx;
    const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * tx;
    return top + (bottom - top) * ty;
  };
}

export function toCanvas(bmp: Bitmap): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = bmp.w;
  canvas.height = bmp.h;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(bmp.w, bmp.h);
  new Uint32Array(image.data.buffer).set(bmp.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}
