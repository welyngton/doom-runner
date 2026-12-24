import type { BossId, MonsterId, WeaponId } from '../core/catalog';
import { Rng } from '../core/rng';
import { clay, Clay, glow, type Material } from './clay';
import { bitmap, pack, type Bitmap } from './pixels';

const SKIN = clay([0x2a120a, 0x7a4428, 0xc08058, 0xf0bc90], 0.26);
const HAIR = clay([0x140a04, 0x3e240e, 0x6e4520]);
const ARMOR = clay([0x08120a, 0x1f4426, 0x3f7a42, 0x86c47c], 0.26);
const PANTS = clay([0x28251a, 0x45402c, 0x6f6848, 0x968e68], 0.26);
const BOOT = clay([0x080808, 0x262422, 0x4c4844]);
const SOLE = clay([0x1c1814, 0x4a4038, 0x6e6254]);
const SEAM = clay([0x14120c, 0x2a2618], 0);
const GUN = clay([0x060708, 0x26292c, 0x55595e, 0xa8adb2], 0.14);
const WOODEN = clay([0x1a0d04, 0x5a3516, 0x945f2c]);
const HORN = clay([0x2c2418, 0x8a7a5c, 0xe8dcb8], 0.14);
const TOOTH = clay([0x6a6048, 0xe0d8b8, 0xfffff0], 0.03);
const HIDE = clay([0x1a0d06, 0x573820, 0x94683e, 0xcf9f68], 0.42);
const RAGS = clay([0x10110c, 0x3a3a28, 0x5f5d40, 0x84805c], 0.42);
const ZOMBIE = clay([0x181c10, 0x55603a, 0x8f9a66, 0xc4cc98], 0.42);
const PINK = clay([0x2a0a0c, 0x853a3c, 0xc7716a, 0xf2b0a0], 0.42);
const ORB = clay([0x140620, 0x44206a, 0x7a42a8, 0xbe8ae0], 0.26);
const BARON = clay([0x2a0606, 0x842018, 0xc8483a, 0xf49a80], 0.42);
const FUR = clay([0x0c0604, 0x33201a, 0x5c4034], 0.42);
const CHROME = clay([0x0a0e14, 0x3c4a5a, 0x8596a6, 0xf0f8ff], 0.14);
const IRON = clay([0x0c0c0e, 0x3a3b40, 0x6c6e74, 0xb4b6ba], 0.14);
const OCHRE = clay([0x201004, 0x6e3f16, 0xb0752f, 0xe6b468], 0.42);
const BLOODY = clay([0x240000, 0x7a0808, 0xc01c14, 0xf06a50], 0.12);
const ABYSS = clay([0x100204, 0x4a0a12, 0x8e1a20, 0xe05540], 0.42);
const BONE = clay([0x2a2018, 0x86765c, 0xd4c6a4, 0xfff8e0], 0.14);
const MOUTH = clay([0x100000, 0x300404, 0x5a0c0c], 0.05);
const RED_EYE = glow(0xff3010);
const YELLOW_EYE = glow(0xffe040);
const GREEN_EYE = glow(0x60ff70);

export type MonsterFrame = 'walk0' | 'walk1' | 'attack' | 'pain' | 'die0' | 'die1' | 'die2';
export type FrameSet = Record<MonsterFrame, Bitmap>;

interface Pose { swing: number; attack: boolean; pain: boolean }

const POSES: Record<'walk0' | 'walk1' | 'attack' | 'pain', Pose> = {
  walk0: { swing: 1, attack: false, pain: false },
  walk1: { swing: -1, attack: false, pain: false },
  attack: { swing: 0.3, attack: true, pain: false },
  pain: { swing: -0.4, attack: false, pain: true },
};

interface Body {
  /** Escala geral sobre um corpo de 60 pixels de altura. */
  k: number;
  bulk: number;
  leg: Material;
  shin: Material;
  foot: Material;
  torso: Material;
  arm: Material;
  hand: Material;
  head: Material;
  headSize?: number;
  hunch?: number;
  /** Pernas de bode e garras. */
  beast?: boolean;
  /** Tronco coberto por armadura ou roupa. */
  plated?: boolean;
}

/** Corpo bípede comum a zumbis, demônios e chefes. Devolve pontos de encaixe dos detalhes. */
function biped(c: Clay, b: Body, p: Pose): { head: [number, number, number]; r: number; hands: [number, number, number][]; chest: number } {
  const k = b.k, w = b.bulk * k, sw = p.swing, lean = (p.pain ? -3 : b.hunch ?? 0) * k;
  for (const side of [-1, 1]) {
    const z = side * sw * 6 * k, lift = Math.max(0, side * sw) * 4 * k;
    const hip: [number, number, number] = [side * 4.4 * w, 25 * k, 0];
    const knee: [number, number, number] = [side * 7.2 * w, 15.5 * k + lift, z * 0.6 + 4 * k];
    if (b.beast) {
      // Perna de bode: joelho para a frente, jarrete para trás, casco.
      const hock: [number, number, number] = [side * 6 * w, 8.5 * k + lift, z - 4 * k];
      const hoof: [number, number, number] = [side * 6.8 * w, 2 * k + lift, z + 1.5 * k];
      c.limb(hip, 5.2 * w, knee, 3.6 * w, b.leg).limb(knee, 3 * w, hock, 1.9 * w, b.shin).limb(hock, 1.8 * w, hoof, 1.7 * w, b.shin);
      c.slab(hoof[0], 1.8 * k + lift, hoof[2] + 1 * k, [2.9 * w, 2 * k, 3.4 * w], b.foot);
      continue;
    }
    const ankle: [number, number, number] = [side * 6.4 * w, 4 * k + lift, z];
    c.limb(hip, 4.6 * w, knee, 3 * w, b.leg).limb(knee, 3.1 * w, ankle, 2 * w, b.shin);
    c.slab(ankle[0] + side * 0.8 * k, 2.4 * k + lift, z + 1.8 * k, [3.3 * w, 2.4 * k, 4.8 * w], b.foot);
  }
  // Tronco em cunha: cintura fina, peito e ombros largos e caídos.
  c.slab(0, 26 * k, 0, [6.6 * w, 3.6 * k, 4.4 * w], b.leg);
  c.slab(0, 32 * k, lean * 0.3, [5.8 * w, 5 * k, 4.4 * w], b.torso);
  c.slab(0, 38.5 * k, lean * 0.7, [8 * w, 4.4 * k, 5.6 * w], b.torso);
  for (const s of [-1, 1]) {
    c.slab(s * 5 * w, 43.5 * k, 2 * w + lean, [5 * w, 4 * k, 4.4 * w], b.torso);
    c.limb([s * 2 * w, 49 * k, lean], 2.6 * w, [s * 10 * w, 45.5 * k, lean], 3 * w, b.torso);
  }
  // Costelas e barriga marcadas a sangue e sombra.
  for (const y of b.plated ? [] : [30, 33.5, 37]) c.limb([-3.6 * w, y * k, 5.4 * w + lean * 0.6], 0.5, [3.6 * w, (y + 0.8) * k, 5.4 * w + lean * 0.6], 0.5, MOUTH);
  const hands: [number, number, number][] = [];
  for (const side of [-1, 1]) {
    const shoulder: [number, number, number] = [side * 10.6 * w, 43.5 * k, lean];
    const up = p.attack && side > 0, wide = p.pain ? 4 * k : 0;
    const elbow: [number, number, number] = [side * (14 * w + wide), (up ? 46 : 33.5) * k + wide, (up ? 2 : side * sw * 3) * k + lean];
    const hand: [number, number, number] = up
      ? [side * 14 * w, 56 * k, 6 * k]
      : [side * (12.6 * w + wide * 1.6), 23.5 * k + wide, (6 + side * -sw * 3) * k + lean];
    c.slab(...shoulder, [3.7 * w, 3.6 * w, 3.7 * w], b.arm).limb(shoulder, 3.5 * w, elbow, 2 * w, b.arm);
    c.limb(elbow, 2.7 * w, hand, 1.6 * w, b.arm).slab(...hand, 2.3 * w, b.hand);
    // Garras.
    if (b.beast) for (const f of [-1, 0, 1]) c.limb([hand[0] + f * 1.7 * w, hand[1] + (up ? 2 : -2) * w, hand[2] + 1], 0.9 * w, [hand[0] + f * 2.6 * w, hand[1] + (up ? 6 : -5.6) * w, hand[2] + 2.5], 0.5, HORN);
    hands.push(hand);
  }
  const r = (b.headSize ?? 4.8) * k;
  const head: [number, number, number] = [p.pain ? -2 * k : 0, 49 * k + r * 0.7 - Math.max(0, lean) * 0.7, lean * 1.5 + 2 * k];
  c.limb([0, 46.5 * k, lean], 3.4 * w, head, r * 0.7, b.head);
  // Crânio de testa baixa e mandíbula quadrada.
  c.slab(head[0], head[1] + r * 0.25, head[2], [r * 0.92, r * 0.8, r], b.head).slab(head[0], head[1] - r * 0.6, head[2] + r * 0.25, [r * 0.72, r * 0.5, r * 0.85], b.head);
  c.slab(head[0], head[1] + r * 0.46, head[2] + r * 0.7, [r * 0.88, r * 0.2, r * 0.45], b.head);
  return { head, r, hands, chest: 42 * k };
}

type Painter = (p: Pose) => Clay;

function face(c: Clay, h: [number, number, number], r: number, eye: Material, p: Pose): void {
  for (const s of [-1, 1]) {
    c.slab(h[0] + s * r * 0.42, h[1] + r * 0.12, h[2] + r * 0.8, [r * 0.34, r * 0.26, r * 0.3], MOUTH);
    c.ball(h[0] + s * r * 0.4, h[1] + r * 0.08, h[2] + r * 1.2, [r * 0.2, r * 0.13, 1], eye);
  }
  const open = r * (p.attack || p.pain ? 0.6 : 0.34);
  c.slab(h[0], h[1] - r * 0.62, h[2] + r * 0.9, [r * 0.62, open, r * 0.4], MOUTH);
  for (const s of [-0.5, -0.1, 0.4]) c.limb([h[0] + s * r, h[1] - r * 0.62 + open, h[2] + r * 1.4], 0.7, [h[0] + s * r, h[1] - r * 0.62 + open * 0.1, h[2] + r * 1.4], 0.5, TOOTH);
}

function horns(c: Clay, h: [number, number, number], r: number, spread: number, rise: number, m = HORN): void {
  for (const s of [-1, 1]) {
    const base: [number, number, number] = [h[0] + s * r * 0.6, h[1] + r * 0.65, h[2]];
    const mid: [number, number, number] = [h[0] + s * spread, h[1] + r * 0.8 + rise * 0.3, h[2] + 0.5];
    c.limb(base, r * 0.32, mid, r * 0.24, m).limb(mid, r * 0.24, [h[0] + s * spread * 1.05, h[1] + r * 0.8 + rise, h[2] + 1.5], 0.5, m);
  }
}

const zombie: Painter = (p) => {
  const c = new Clay(56, 64);
  const { head, r, hands } = biped(c, { k: 0.98, bulk: 0.94, leg: PANTS, shin: PANTS, foot: BOOT, torso: RAGS, arm: ZOMBIE, hand: ZOMBIE, head: ZOMBIE, hunch: 4, plated: true }, p);
  face(c, head, r, RED_EYE, p);
  c.ball(3, 38, 6, [3, 4, 2], BLOODY).ball(head[0] - 3, head[1] + 4, head[2] + 1, [2.6, 2, 2.6], BLOODY);
  c.limb([hands[0][0] + 3, 30, 9], 1.8, [hands[1][0] - 3, 32, 10], 1.4, GUN);
  return c;
};

const imp: Painter = (p) => {
  const c = new Clay(60, 66);
  const { head, r, hands } = biped(c, { k: 0.98, bulk: 1, leg: HIDE, shin: HIDE, foot: HIDE, torso: HIDE, arm: HIDE, hand: HIDE, head: HIDE, hunch: 5, beast: true }, p);
  face(c, head, r, YELLOW_EYE, p);
  for (const s of [-1, 1]) {
    c.limb([s * 11, 47, 2], 1.6, [s * 17, 53, 3], 0.5, HORN).limb([s * 13, 38, 0], 1.3, [s * 19, 41, 0], 0.5, HORN);
    c.limb([s * 6, 16, 4], 1.2, [s * 9, 19, 8], 0.5, HORN);
  }
  if (p.attack) c.ball(hands[1][0], hands[1][1] + 2, hands[1][2] + 2, 5, glow(0xff8a18)).ball(hands[1][0], hands[1][1] + 2, hands[1][2] + 5, 3, glow(0xfff0a0));
  return c;
};

const brute: Painter = (p) => {
  const c = new Clay(68, 62);
  for (const s of [-1, 1]) {
    const z = s * p.swing * 5, lift = Math.max(0, s * p.swing) * 3;
    c.limb([s * 9, 24, 0], 7.5, [s * 12, 13 + lift, z + 3], 5, PINK).limb([s * 12, 13 + lift, z + 3], 4.6, [s * 11, 4 + lift, z], 3.4, PINK);
    c.ball(s * 11.5, 3 + lift, z + 3, [5, 3, 6], HORN);
    c.limb([s * 17, 38, 4], 5, [s * 23, 28, 9], 3.4, PINK).limb([s * 23, 28, 9], 3.2, [s * 19, 21, 15], 2.4, PINK).ball(s * 19, 20, 16, 3, HORN);
  }
  c.slab(0, 32, 0, [17, 15, 13], PINK).slab(0, 42, 5, [14, 11, 12], PINK).limb([-17, 45, 0], 5, [17, 45, 0], 5, PINK);
  for (const [x, y] of [[-12, 30], [12, 38], [-9, 48]]) c.limb([x, y, 17], 1.4, [x + 3, y - 7, 17], 0.6, BLOODY);
  const open = p.attack || p.pain ? 9 : 6.5;
  c.ball(0, 34, 14, [10.5, open, 5], MOUTH);
  for (let i = -3; i <= 3; i++) {
    c.limb([i * 2.8, 34 + open * 0.95 - Math.abs(i) * 0.7, 18.6], 1.3, [i * 2.8, 34 + open * 0.3, 19.6], 0.5, TOOTH);
    c.limb([i * 2.8, 34 - open * 0.95 + Math.abs(i) * 0.7, 18.6], 1.3, [i * 2.8, 34 - open * 0.3, 19.6], 0.5, TOOTH);
  }
  for (const s of [-1, 1]) c.ball(s * 6.5, 47.5, 16.4, 1.7, YELLOW_EYE).limb([s * 11, 50, 5], 3, [s * 18, 58, 8], 0.7, HORN);
  return c;
};

const skull: Painter = (p) => {
  const c = new Clay(52, 54);
  const rng = new Rng(p.swing > 0 ? 5 : 9);
  for (let i = 0; i < 20; i++) {
    const a = rng.range(-1.1, 1.1), up = rng.range(14, 31) * Math.cos(a);
    const x = Math.sin(a) * 18;
    c.limb([x * 0.7, 20, -8], 4.6, [x * 1.1 + rng.range(-3, 3), 20 + up, -11], 0.8, glow([0xd02c08, 0xff7a10, 0xffc838][i % 3]));
  }
  c.ball(0, 23, 0, [13, 13, 12], BONE).ball(0, 11, 4, [8.5, 7, 7], BONE);
  for (const s of [-1, 1]) {
    c.ball(s * 5, 22, 9.6, [4, 4.4, 4], MOUTH).ball(s * 5, 22, 12, 1.9, RED_EYE);
    c.limb([s * 10, 31, 2], 3, [s * 19, 38, 5], 0.8, HORN);
  }
  c.ball(0, 15.5, 11, [1.7, 2.4, 1.8], MOUTH);
  c.ball(0, p.attack ? 7 : 9, 9.4, [6, 3.4, 3], MOUTH);
  for (let i = -2; i <= 2; i++) c.ball(i * 2.2, 11, 12, [1, 1.6, 1], TOOTH).ball(i * 2.2, 6.4, 11.4, [1, 1.4, 1], TOOTH);
  return c;
};

const orb: Painter = (p) => {
  const c = new Clay(68, 66);
  c.ball(0, 32, 0, [24, 24, 22], ORB);
  c.ball(0, 41, 19, [9, 8, 5], BONE).ball(0, 41, 22, [5, 5.4, 4], glow(0x30d050)).ball(0, 41, 25, [2, 3.6, 2], MOUTH);
  const open = p.attack ? 9 : 6;
  c.ball(0, 22, 17, [15, open, 6], MOUTH);
  if (p.attack) c.ball(0, 22, 20, [7, 6, 4], glow(0xff8a18)).ball(0, 22, 22, [4, 3.4, 3], glow(0xfff0a0));
  for (let i = -4; i <= 4; i++) {
    c.limb([i * 3, 22 + open * 0.9 - Math.abs(i) * 0.7, 21.6], 1.4, [i * 3, 22 + open * 0.2, 22.6], 0.5, TOOTH);
    c.limb([i * 3, 22 - open * 0.9 + Math.abs(i) * 0.7, 21.6], 1.4, [i * 3, 22 - open * 0.2, 22.6], 0.5, TOOTH);
  }
  for (const s of [-1, 1]) c.limb([s * 14, 50, 2], 3.6, [s * (24 + p.swing), 60, 5], 0.7, HORN).limb([s * 22, 26, 2], 2.8, [s * 30, 18 - p.swing, 5], 0.7, HORN);
  c.limb([0, 54, 0], 3.2, [0, 63, 2], 0.7, HORN);
  return c;
};

const baron: Painter = (p) => {
  const c = new Clay(80, 88);
  const { head, r, hands } = biped(c, { k: 1.26, bulk: 1.12, leg: FUR, shin: FUR, foot: HORN, torso: BARON, arm: BARON, hand: BARON, head: BARON, hunch: 2, beast: true }, p);
  face(c, head, r, GREEN_EYE, p);
  horns(c, head, r, 12, 11);
  if (p.attack) c.ball(hands[1][0], hands[1][1] + 1, hands[1][2] + 3, 6, glow(0x38c840)).ball(hands[1][0], hands[1][1] + 1, hands[1][2] + 6, 3.6, glow(0xe0ffc0));
  return c;
};

const butcher: Painter = (p) => {
  const c = new Clay(108, 104);
  const { head, r, hands } = biped(c, { k: 1.5, bulk: 1.3, leg: PANTS, shin: PINK, foot: BOOT, torso: PINK, arm: PINK, hand: PINK, head: PINK, headSize: 5, hunch: 4, plated: true }, p);
  face(c, head, r, RED_EYE, p);
  horns(c, head, r, 11, 6);
  c.slab(0, 50, 5, [16, 13, 12], PINK).slab(0, 42, 11, [12, 17, 8.6], RAGS);
  for (const [x, y] of [[-9, 60], [8, 56], [2, 34]]) c.limb([x, y, 19], 1.6, [x + 5, y - 12, 19], 0.8, BLOODY);
  c.ball(-4, 46, 17.6, [4, 6, 1.6], BLOODY).ball(5, 39, 17, [3, 5, 1.8], BLOODY);
  // Cutelo gigante.
  const [hx, hy, hz] = hands[1];
  c.limb([hx, hy - 5, hz + 2], 2, [hx, hy + 6, hz + 2], 2, WOODEN);
  for (let i = 0; i < 9; i++) c.limb([hx - 3, hy + 8 + i * 1.7, hz + 2], 1.4, [hx + 9, hy + 8 + i * 1.7, hz + 2], 1, i > 6 ? BLOODY : CHROME);
  return c;
};

const tyrant: Painter = (p) => {
  const c = new Clay(116, 110);
  const { head, r, hands } = biped(c, { k: 1.58, bulk: 1.24, leg: FUR, shin: IRON, foot: IRON, torso: OCHRE, arm: OCHRE, hand: OCHRE, head: OCHRE, hunch: 3, plated: true }, p);
  face(c, head, r, RED_EYE, p);
  horns(c, head, r, 15, 13);
  c.slab(0, 64, 4, [18, 8, 9], IRON).slab(0, 50, 5, [10, 8, 8], IRON).ball(0, 50, 12.6, 3, p.attack ? glow(0xffe080) : glow(0xd02010));
  for (const s of [-1, 1]) c.slab(s * 21, 71, 1, [8, 6.4, 9], IRON).limb([s * 21, 75, 1], 2, [s * 25, 84, 2], 0.6, HORN);
  // Braço-canhão.
  const [hx, hy, hz] = hands[0];
  c.limb([hx, hy + 9, hz], 6, [hx, hy - 3, hz + 7], 6.8, IRON).ball(hx, hy - 4, hz + 12, 4.6, p.attack ? glow(0xff9020) : MOUTH);
  return c;
};

const widow: Painter = (p) => {
  const c = new Clay(136, 96);
  for (const s of [-1, 1]) {
    [[30, 14], [44, 4], [52, -8]].forEach(([reach, z], i) => {
      const lift = Math.max(0, (i % 2 ? 1 : -1) * s * p.swing) * 6;
      const knee: [number, number, number] = [s * reach * 0.72, 50 - i * 2 + lift, z];
      c.limb([s * 14, 36, 0], 4.4, knee, 3.2, CHROME).ball(...knee, 4.4, IRON).limb(knee, 3, [s * reach * 1.12, 3 + lift, z + 4], 1.2, CHROME);
    });
    c.limb([s * 9, 28, 14], 3, [s * 9, 25, 26], 3, GUN).ball(s * 9, 24.6, 28, 2.4, p.attack ? glow(0xffd050) : MOUTH);
  }
  c.slab(0, 36, 0, [21, 9, 17], IRON).slab(0, 31, 12, [13, 6, 8], CHROME);
  c.ball(0, 56, 0, [21, 19, 18], PINK);
  const brain = new Rng(77);
  for (let i = 0; i < 30; i++) {
    const a = brain.range(0, Math.PI), b = brain.range(0.25, 1.4);
    c.ball(Math.cos(a) * 19 * Math.cos(b * 0.7), 57 + Math.sin(b) * 17, Math.sin(a) * 15 * Math.cos(b * 0.7), 4.6, i % 3 ? PINK : BARON);
  }
  for (const s of [-1, 1]) c.ball(s * 7, 53, 16.6, [4, 3.4, 3], MOUTH).ball(s * 7, 53, 19, 2, p.pain ? YELLOW_EYE : RED_EYE);
  c.ball(0, 44, 16, [9, p.attack || p.pain ? 5 : 3, 3], MOUTH);
  for (let i = -3; i <= 3; i++) c.limb([i * 2.5, 47, 18.6], 1.2, [i * 2.5, 43.6, 19], 0.5, TOOTH);
  return c;
};

const overlord: Painter = (p) => {
  const c = new Clay(144, 124);
  // Asas.
  for (const s of [-1, 1]) {
    const flap = p.swing * 4;
    const joint: [number, number, number] = [s * 42, 104 + flap, -12];
    c.limb([s * 12, 74, -8], 3.4, joint, 2.6, FUR);
    for (let i = 0; i < 5; i++) {
      const tip: [number, number, number] = [s * (66 - i * 10), 74 - i * 9 + flap * 0.6, -14];
      c.limb(joint, 2, tip, 0.8, FUR);
      for (let j = 1; j < 9; j++) {
        const t = j / 9;
        c.limb([joint[0] + (tip[0] - joint[0]) * t, joint[1] + (tip[1] - joint[1]) * t, -15], 2.8, [s * (56 - i * 10) * t + joint[0] * (1 - t), joint[1] + (66 - i * 9 - joint[1]) * t, -15], 2.8, BLOODY);
      }
    }
  }
  const { head, r, hands } = biped(c, { k: 1.72, bulk: 1.24, leg: ABYSS, shin: FUR, foot: HORN, torso: ABYSS, arm: ABYSS, hand: ABYSS, head: BONE, headSize: 5.6, hunch: 2, beast: true }, p);
  face(c, head, r, YELLOW_EYE, p);
  horns(c, head, r, 19, 13);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) c.limb([s * 2, 74 - i * 6, 13], 1.5, [s * 11, 77 - i * 6, 9], 1, BONE);
  c.ball(0, 62, 14, 3.6, glow(0xffa020));
  for (const s of [-1, 1]) c.limb([s * 21, 80, 0], 3, [s * 28, 91, 2], 0.7, HORN);
  for (const h of p.attack ? hands : []) c.ball(h[0], h[1] + 2, h[2] + 4, 7, glow(0xff5a10)).ball(h[0], h[1] + 2, h[2] + 8, 4, glow(0xfff0a0));
  return c;
};

/** Desaba o sprite sobre si mesmo e cobre de sangue: vira o cadáver. */
function collapse(src: Bitmap, height: number, spread: number, blood: number, seed: number): Bitmap {
  const rng = new Rng(seed);
  const out = bitmap(src.w, src.h);
  const reds = [0x4a0202, 0x7c0808, 0xa81410, 0xd03020].map(pack);
  const nh = Math.max(3, Math.round(src.h * height));
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < src.w; x++) {
      const sx = Math.round((x - src.w / 2) / spread + src.w / 2), sy = Math.floor((y / nh) * src.h);
      if (sx < 0 || sx >= src.w) continue;
      const c = src.data[sy * src.w + sx];
      if (!c) continue;
      const i = (src.h - nh + y) * src.w + x;
      out.data[i] = rng.next() < blood ? reds[rng.int(0, 3)] : c;
    }
  }
  return out;
}

function frames(paint: Painter, seed: number): FrameSet {
  const walk0 = paint(POSES.walk0).bake(seed), walk1 = paint(POSES.walk1).bake(seed);
  const attack = paint(POSES.attack).bake(seed), pain = paint(POSES.pain).bake(seed);
  return {
    walk0, walk1, attack, pain,
    die0: collapse(pain, 0.82, 1, 0.3, seed),
    die1: collapse(pain, 0.48, 1.12, 0.45, seed + 1),
    die2: collapse(pain, 0.2, 1.3, 0.5, seed + 2),
  };
}

export const RUN_FRAMES = 8;

export interface PlayerSprites { run: Bitmap[]; jump: Bitmap; duck: Bitmap; stand: Bitmap }

/** Ângulos de uma perna, em radianos: coxa para a frente e dobra do joelho. */
interface Leg { thigh: number; knee: number }

const LEG = 12;

/** Passada: a perna vem esticada para trás no apoio e dobrada para a frente no balanço. */
function stride(phase: number): Leg {
  const swing = Math.max(0, Math.cos(phase));
  return { thigh: 0.22 + 0.72 * Math.sin(phase), knee: 0.22 + 1.5 * swing ** 1.3 };
}

/** Fuzileiro visto de costas (o jogo é em terceira pessoa). Em z, positivo é a frente dele. */
function marine(pose: 'run' | 'jump' | 'duck' | 'stand', step = 0): Bitmap {
  const c = new Clay(64, 72, Math.PI, 2, 0.9);
  const phase = (step / RUN_FRAMES) * Math.PI * 2;
  const legs: [Leg, Leg] = pose === 'run' ? [stride(phase), stride(phase + Math.PI)]
    : pose === 'jump' ? [{ thigh: 1.15, knee: 1.5 }, { thigh: -0.1, knee: 1.35 }]
      : [{ thigh: 0.06, knee: 0.1 }, { thigh: 0.06, knee: 0.1 }];
  const reach = ({ thigh, knee }: Leg): number => LEG * (Math.cos(thigh) + Math.cos(thigh - knee));
  // O quadril fica na altura que encosta no chão o pé mais baixo.
  const base = pose === 'duck' ? 11 : pose === 'jump' ? 25 : 3.4 + Math.max(...legs.map(reach));
  legs.forEach((leg, i) => {
    const s = i ? 1 : -1;
    const hip: [number, number, number] = [s * 4.3, base, 0];
    if (pose === 'duck') {
      // Agachado: joelhos abertos à frente, calcanhares sob o quadril.
      const bent: [number, number, number] = [s * 10.5, 11, 9];
      c.limb(hip, 4.8, bent, 3.6, PANTS).limb(bent, 3.3, [s * 8, 4, 1], 2.6, PANTS).slab(s * 8, 2.8, 0, [3, 2.8, 4.6], BOOT);
      return;
    }
    const shin = leg.thigh - leg.knee;
    const knee: [number, number, number] = [s * 4.7, base - LEG * Math.cos(leg.thigh), LEG * Math.sin(leg.thigh)];
    const ankle: [number, number, number] = [s * 4.2, knee[1] - LEG * Math.cos(shin), knee[2] + LEG * Math.sin(shin)];
    c.limb(hip, 4.7, knee, 3.4, PANTS);
    // Panturrilha mais cheia em cima e cano da bota embaixo.
    const calf: [number, number, number] = [s * 4.6, knee[1] + (ankle[1] - knee[1]) * 0.45, knee[2] + (ankle[2] - knee[2]) * 0.45 - 0.6];
    c.limb(knee, 3.1, calf, 3.2, PANTS).limb(calf, 3.1, ankle, 2.5, BOOT);
    if (Math.abs(shin) > 0.85) {
      // Pé levantado para trás: quem está atrás vê a sola.
      c.slab(ankle[0], ankle[1] - 0.5, ankle[2] - 2, [2.9, 4.4, 2], BOOT).slab(ankle[0], ankle[1] - 0.3, ankle[2] - 4.2, [1.9, 3.3, 0.6], SOLE);
    } else {
      c.slab(ankle[0], ankle[1] - 0.8, ankle[2] + 1.4, [3, 2.6, 4.8], BOOT);
    }
  });
  // Quadril de costas: dois glúteos e a costura no meio, encobrindo o alto das coxas.
  c.slab(0, base + 3.4, 0, [7.4, 3, 5], PANTS);
  for (const s of [-1, 1]) c.ball(s * 3.9, base - 0.2, -3.4, [4.5, 5, 4.6], PANTS);
  c.limb([0, base + 4, -8.4], 0.5, [0, base - 3.4, -8.4], 0.5, SEAM);
  // O tronco balança de leve, contra o movimento das pernas.
  const sway = pose === 'run' ? Math.sin(phase) : 0;
  const y = base;
  c.slab(0, y + 6, 0, [7.8, 1.6, 5.8], BOOT);
  c.slab(0, y + 11, 0, [7.6, 5, 5.6], ARMOR).slab(0, y + 17.5, 0, [10.6, 5.6, 6.4], ARMOR);
  // Mochila gasta.
  c.slab(0, y + 14, -6, [5.8, 6.6, 3.6], IRON).limb([3, y + 9, -9.6], 1.4, [3, y + 19, -9.6], 1.4, GUN);
  for (const s of [-1, 1]) {
    const swing = s * sway * 1.3;
    c.slab(s * 12, y + 20.5 + swing * 0.5, 0, [4.6, 3.8, 5], ARMOR);
    const elbow: [number, number, number] = [s * 16, y + 11.5 + swing, 3 + swing * 2];
    c.limb([s * 12.6, y + 18, 0], 3.2, elbow, 2.5, SKIN).limb(elbow, 2.7, [s * 9, y + 14, 12], 2.2, SKIN);
    c.slab(s * 14.8, y + 12, 5.5, [2.6, 2.8, 3], BOOT);
  }
  c.limb([0, y + 22, 0], 3.4, [0, y + 25, 1], 3.2, SKIN);
  // Capacete amassado, com a faixa do visor dando a volta.
  c.slab(0, y + 29.5, 1, [5.6, 5.8, 6], ARMOR).slab(0, y + 27.4, 1, [6, 1.5, 6.4], BOOT).slab(0, y + 33.4, 0, [1.6, 1.8, 5.6], IRON);
  c.limb([2, y + 21, -6.6], 1, [6, y + 12, -6.6], 0.6, BLOODY);
  return c.bake(3);
}

/** O perseguidor visto por trás, debruçado sobre o jogador: ombros, espinhos, chifres e garras. */
function hunterBack(reach: number): Bitmap {
  const c = new Clay(132, 96, 0, 0);
  for (const s of [-1, 1]) {
    const r = s * reach * 4;
    c.slab(s * 19, 17, 0, [19, 20, 12], ABYSS).slab(s * 31, 29, 2, [10, 9, 9], ABYSS);
    const elbow: [number, number, number] = [s * 52, 27 + r, 4];
    const hand: [number, number, number] = [s * 45, 54 + r, 0];
    c.limb([s * 34, 29, 2], 8, elbow, 5, ABYSS).limb(elbow, 6.4, hand, 3.4, ABYSS).slab(...hand, [5, 4.4, 4], ABYSS);
    c.limb([elbow[0], elbow[1] - 2, 5], 2.4, [elbow[0] + s * 8, elbow[1] - 10, 3], 0.6, HORN);
    for (const f of [-1.2, -0.2, 0.8]) c.limb([hand[0] - f * s * 4, hand[1] + 3, 1], 1.7, [hand[0] - s * (7 + f * 5), hand[1] + 16 - Math.abs(f) * 3, 3], 0.6, HORN);
    // Músculos rasgados das costas.
    for (const y of [10, 19, 28]) c.limb([s * 7, y, 13], 1.3, [s * (25 - y * 0.2), y + 6, 11], 0.7, BLOODY);
    c.limb([s * 28, 36, 6], 2.6, [s * 33, 48, 5], 0.7, HORN);
  }
  c.slab(0, 24, 3, [14, 20, 12], FUR).slab(0, 47, 4, [10, 9, 9], FUR);
  for (let i = 0; i < 5; i++) c.slab(0, 6 + i * 9, 15, [3, 2.6, 3], BONE).limb([0, 6 + i * 9, 16], 2, [0, 13 + i * 9, 22], 0.6, HORN);
  for (const s of [-1, 1]) {
    c.limb([s * 7, 53, 4], 4, [s * 23, 58, 4], 3.4, HORN).limb([s * 23, 58, 4], 3.4, [s * 31, 71, 5], 2.4, HORN).limb([s * 31, 71, 5], 2.4, [s * 25, 89, 6], 0.6, HORN);
  }
  return c.bake(8);
}

/** O bote: a cara do monstro enche a tela quando ele pega o jogador. */
function hunterMaw(): Bitmap {
  const c = new Clay(132, 122, 0, 0);
  for (const s of [-1, 1]) {
    c.slab(s * 34, 22, -8, [22, 22, 12], ABYSS);
    c.limb([s * 48, 28, 0], 8, [s * 54, 52, 8], 6, ABYSS).slab(s * 50, 60, 12, [8, 7, 5], ABYSS);
    for (const f of [-1, 0, 1]) c.limb([s * (50 + f * 5), 65, 15], 2.4, [s * (43 + f * 8), 84 - Math.abs(f) * 4, 20], 0.7, HORN);
    c.limb([s * 13, 84, 2], 5.6, [s * 33, 90, 2], 4.6, HORN).limb([s * 33, 90, 2], 4.6, [s * 42, 104, 3], 3, HORN).limb([s * 42, 104, 3], 3, [s * 34, 120, 4], 0.8, HORN);
  }
  // Crânio exposto, com restos de carne.
  c.slab(0, 72, 4, [22, 18, 16], BONE).slab(0, 54, 6, [16, 12, 14], BONE).slab(0, 24, 4, [17, 9, 14], ABYSS);
  for (const s of [-1, 1]) {
    c.slab(s * 9.5, 68, 17, [7, 6, 4], MOUTH).ball(s * 9, 67, 22, [2.8, 2, 2], RED_EYE).ball(s * 9, 67, 24, [1, 1.6, 1], YELLOW_EYE);
    c.limb([s * 3, 76, 21], 3, [s * 18, 82, 17], 2.4, ABYSS).limb([s * 17, 60, 12], 3.4, [s * 16, 28, 12], 3.6, ABYSS);
    c.limb([s * 13, 88, 16], 1.6, [s * 15, 73, 18], 0.8, BLOODY);
  }
  c.slab(0, 57, 20, [3, 3.6, 2], MOUTH).slab(0, 38, 14, [15, 13, 5], MOUTH);
  for (let i = -3; i <= 3; i++) {
    const long = Math.abs(i) === 2 ? 1.5 : 1;
    c.limb([i * 4.4, 51, 21], 2.1, [i * 4.2, 51 - 9 * long, 23], 0.6, TOOTH).limb([i * 4.2, 27, 21], 2, [i * 4, 27 + 8 * long, 23], 0.6, TOOTH);
  }
  c.limb([-5, 50, 24], 0.8, [-6, 30, 24], 0.6, BLOODY).limb([7, 28, 24], 1.2, [8, 12, 22], 0.8, BLOODY);
  return c.bake(9);
}

const WEAPON_PAINTERS: Record<WeaponId, (c: Clay) => void> = {
  pistol: (c) => { c.limb([-7, 14, 0], 2.6, [10, 14, 0], 2.2, GUN).limb([-6, 13, 0], 2.8, [-8, 5, 0], 2.6, BOOT); },
  shotgun: (c) => {
    c.limb([-6, 14, 0], 2.8, [20, 16, 0], 1.8, GUN).limb([-6, 11.5, 0], 2, [14, 13, 0], 2, WOODEN).limb([-7, 13, 0], 3, [-20, 7, 0], 3.6, WOODEN);
  },
  chaingun: (c) => {
    for (const y of [17, 14, 11]) c.limb([-2, y, 0], 1.5, [21, y, 0], 1.5, GUN);
    c.ball(-8, 14, 0, [9, 7, 6], IRON).ball(-8, 6, 0, [5, 5, 4], RAGS).ball(12, 14, 0, [2, 5.4, 4], CHROME);
  },
  plasma: (c) => {
    c.ball(-6, 13, 0, [14, 6.6, 6], IRON).limb([4, 14, 0], 4, [19, 14, 0], 3, CHROME);
    for (const x of [-12, -7, -2]) c.limb([x, 10, 5], 1.3, [x, 17, 5], 1.3, glow(0x40a0ff));
    c.ball(20, 14, 0, 2.6, glow(0xa0e0ff));
  },
  rocket: (c) => {
    c.limb([-18, 14, 0], 4.6, [17, 14, 0], 4.6, PANTS).ball(18, 14, 0, [3, 6, 5], IRON).ball(20, 14, 2, [2.6, 3, 3], BLOODY).limb([-3, 10, 0], 2.4, [-5, 3, 0], 2.2, BOOT);
  },
  cannon: (c) => {
    c.ball(-7, 14, 0, [14, 9, 8], BARON).limb([2, 14, 0], 6, [18, 14, 0], 5, IRON).ball(20, 14, 0, [3, 5, 4], glow(0xff7010)).ball(-7, 15, 7, 4, glow(0xffc040));
    c.limb([-14, 20, 0], 2, [-20, 27, 0], 0.6, HORN).limb([-2, 21, 0], 2, [2, 28, 0], 0.6, HORN);
  },
};

export type Mood = 'calm' | 'angry' | 'hurt' | 'happy' | 'dead';

/** Boca de cada expressão: e = escuro, d e m = dentes, l = língua, b = lábio. */
const MOUTHS: Record<Mood, string[]> = {
  calm: ['.....', 'beeeb', '.bbb.'],
  angry: ['.eee.', 'emdme', 'ellle', '.bbb.'],
  hurt: ['.eee.', 'eelee', 'eelee', '.bbb.'],
  happy: ['e...e', 'emdme', '.ebe.'],
  dead: ['.....', '.eee.', '.ele.'],
};
const MOUTH_COLORS: Record<string, number> = { e: 0x240806, d: 0xa89478, m: 0x846f58, l: 0x7c1c18, b: 0x6e3a26 };

/** Rosto do fuzileiro para a barra de status, em meia resolução (o HUD amplia em dobro). */
function portrait(mood: Mood): Bitmap {
  const c = new Clay(26, 28, 0, 0, 0.5);
  c.ball(0, -1, -3, [13, 6, 6], ARMOR).limb([0, 3, 0], 5, [0, 8, 0], 5, SKIN);
  c.ball(0, 14, 0, [9, 11.4, 9], SKIN).ball(0, 21, -1.4, [9.6, 6.4, 9], HAIR).ball(0, 7.4, 3, [6, 4, 5.6], SKIN);
  const white = glow(0xf0e8d8), pupil = glow(mood === 'hurt' ? 0x902010 : 0x203848);
  const shift = mood === 'angry' ? 0.8 : 0;
  for (const s of [-1, 1]) {
    if (mood === 'dead') c.limb([s * 4 - 1.4, 16, 9], 0.6, [s * 4 + 1.4, 13.6, 9], 0.6, BLOODY).limb([s * 4 + 1.4, 16, 9], 0.6, [s * 4 - 1.4, 13.6, 9], 0.6, BLOODY);
    else c.ball(s * 3.9, 14.6, 8.4, [2, 1.1, 1.4], white).ball(s * 3.9 + shift, 14.6, 9.8, 1, pupil);
    c.limb([s * 1.8, 17 - (mood === 'angry' || mood === 'hurt' ? 1.2 : 0), 9], 0.9, [s * 6.4, 17.8, 7.4], 0.9, HAIR);
  }
  c.ball(0, 11.6, 9.4, [1.6, 2.2, 1.8], SKIN);
  if (mood === 'hurt' || mood === 'dead') c.limb([5, 22, 7], 1.3, [6.6, 11, 6.6], 0.8, BLOODY).limb([-1, 10, 10], 0.7, [-1.6, 6, 9.4], 0.6, BLOODY);
  const out = c.bake(6);
  // Nesse tamanho a boca precisa ser desenhada pixel a pixel.
  MOUTHS[mood].forEach((row, j) => [...row].forEach((key, i) => {
    if (key !== '.') out.data[(9 + j) * out.w + 4 + i] = pack(MOUTH_COLORS[key]);
  }));
  return out;
}

function blob(size: number, seed: number, colors: number[], rays = 0): Bitmap {
  const out = bitmap(size, size);
  const rng = new Rng(seed);
  const shades = colors.map(pack), half = size / 2;
  const jag = Array.from({ length: 24 }, () => rng.range(0.7, 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - half, dy = y + 0.5 - half;
      const a = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 24) % 24;
      const edge = half * (rays ? (a % rays ? 0.55 : 1) : jag[a]);
      const d = Math.hypot(dx, dy) / edge + (rng.next() - 0.5) * 0.14;
      if (d < 1) out.data[y * size + x] = shades[Math.min(shades.length - 1, Math.floor((1 - d) * shades.length))];
    }
  }
  return out;
}

function splatter(size: number, seed: number, colors: number[], spread: number): Bitmap {
  const out = bitmap(size, size);
  const rng = new Rng(seed);
  for (let n = 0; n < 46; n++) {
    const a = rng.range(0, Math.PI * 2), d = Math.sqrt(rng.next()) * spread * size * 0.48;
    const x = Math.floor(size / 2 + Math.cos(a) * d), y = Math.floor(size / 2 + Math.sin(a) * d);
    const r = rng.int(1, 2), c = pack(rng.pick(colors));
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) if (x + i < size && y + j < size && x + i >= 0 && y + j >= 0) out.data[(y + j) * size + x + i] = c;
  }
  return out;
}

/** Onda de fogo que ocupa a largura toda do corredor. */
function wave(seed: number, tall: boolean): Bitmap {
  const w = 64, h = tall ? 32 : 20;
  const out = bitmap(w, h);
  const rng = new Rng(seed);
  const fire = [0x8c1402, 0xd83a06, 0xff7a10, 0xffc040, 0xfff4c0].map(pack);
  for (let x = 0; x < w; x++) {
    const top = rng.range(0, h * 0.4), bottom = tall ? h - rng.range(0, h * 0.4) : h;
    for (let y = Math.floor(top); y < bottom; y++) {
      const center = tall ? 1 - Math.abs(y - h / 2) / (h / 2) : (y - top) / (h - top);
      out.data[y * w + x] = fire[Math.max(0, Math.min(4, Math.floor(center * 5 + rng.range(-0.6, 0.6))))];
    }
  }
  return out;
}

function crystal(k: number): Bitmap {
  const c = new Clay(18, 22, k * 0.8, 1, 1);
  const m = clay([0x052a38, 0x0c7a98, 0x38d0e8, 0xe8ffff], 0.04);
  for (let i = 0; i < 9; i++) c.ball(0, 3 + i * 1.8, 0, [1 + Math.min(i, 8 - i) * 1.3, 1.8, 1 + Math.min(i, 8 - i) * 0.6], m);
  return c.bake(4);
}

export interface SpriteSet {
  monsters: Record<MonsterId, FrameSet>;
  bosses: Record<BossId, FrameSet>;
  player: PlayerSprites;
  hunter: Bitmap[];
  hunterMaw: Bitmap;
  weapons: Record<WeaponId, Bitmap>;
  faces: Record<Mood, Bitmap>;
  shots: Record<WeaponId, Bitmap>;
  muzzle: Record<WeaponId, Bitmap>;
  fireball: Bitmap[];
  lowWave: Bitmap[];
  highWave: Bitmap[];
  blood: Bitmap[];
  spark: Bitmap[];
  boom: Bitmap[];
  soulBurst: Bitmap[];
  soul: Bitmap[];
}

const FIRE = [0xa01804, 0xe04a08, 0xff9020, 0xffd860, 0xffffe0];
const PLASMA = [0x1030a0, 0x2060f0, 0x60b0ff, 0xd0f4ff];

export function buildSprites(): SpriteSet {
  const gun = (id: WeaponId): Bitmap => {
    const c = new Clay(48, 32, 0, 1, 1);
    WEAPON_PAINTERS[id](c);
    return c.bake(2);
  };
  const bullet = blob(8, 1, [0xd08010, 0xffd040, 0xffffd0]);
  const flash = blob(26, 2, [0xb01008, 0xff5010, 0xffc040, 0xffffff], 3);
  const blueFlash = blob(26, 2, PLASMA, 3);
  return {
    monsters: {
      zombie: frames(zombie, 11), imp: frames(imp, 12), brute: frames(brute, 13),
      skull: frames(skull, 14), orb: frames(orb, 15), baron: frames(baron, 16),
    },
    bosses: { butcher: frames(butcher, 21), tyrant: frames(tyrant, 22), widow: frames(widow, 23), overlord: frames(overlord, 24) },
    player: {
      run: Array.from({ length: RUN_FRAMES }, (_, i) => marine('run', i)),
      jump: marine('jump'), duck: marine('duck'), stand: marine('stand'),
    },
    hunter: [hunterBack(1), hunterBack(-1)],
    hunterMaw: hunterMaw(),
    weapons: { pistol: gun('pistol'), shotgun: gun('shotgun'), chaingun: gun('chaingun'), plasma: gun('plasma'), rocket: gun('rocket'), cannon: gun('cannon') },
    faces: { calm: portrait('calm'), angry: portrait('angry'), hurt: portrait('hurt'), happy: portrait('happy'), dead: portrait('dead') },
    shots: { pistol: bullet, shotgun: splatter(14, 5, [0xffd040, 0xffffd0, 0xd08010], 0.8), chaingun: bullet, plasma: blob(14, 3, PLASMA), rocket: blob(14, 4, FIRE), cannon: blob(20, 6, [0x801004, 0xff4010, 0xffb030, 0xffffff]) },
    muzzle: { pistol: flash, shotgun: flash, chaingun: flash, plasma: blueFlash, rocket: flash, cannon: flash },
    fireball: [blob(24, 7, FIRE), blob(24, 8, FIRE)],
    lowWave: [wave(1, false), wave(2, false)],
    highWave: [wave(3, true), wave(4, true)],
    blood: [0.35, 0.65, 1].map((k, i) => splatter(26, 20 + i, [0x7a0404, 0xb01010, 0xe03020], k)),
    spark: [0.4, 0.8].map((k, i) => splatter(18, 30 + i, [0xffc040, 0xfff0b0, 0x909090], k)),
    boom: [blob(30, 41, FIRE), blob(38, 42, FIRE), blob(44, 43, [0x301008, 0x802008, 0xd05010, 0xffa030])],
    soulBurst: [0.4, 0.8].map((k, i) => splatter(18, 50 + i, [0x38d0e8, 0xe8ffff], k)),
    soul: [crystal(0), crystal(1), crystal(2), crystal(1)],
  };
}
