import type Phaser from 'phaser';
import type { Action, Input } from '../core/sim';
import { centered, COLORS, plate, type Text } from '../ui';

type Key = keyof Input;

interface Pad { key: Key; x: number; y: number; w: number; h: number; label: string; color: number }

const KEYS: Record<Key, string[]> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  fire: ['Space', 'ControlLeft', 'ControlRight', 'KeyJ'],
};

const ACTION_KEY: Record<Action, Key> = { left: 'left', right: 'right', jump: 'up', duck: 'down', fire: 'fire' };

/** Junta teclado e botões na tela num único estado de entrada. */
export class Controls {
  touch: boolean;
  private readonly held = new Set<string>();
  /** Toques mais curtos que um quadro também contam. */
  private readonly tapped = new Set<Key>();
  private pads: Pad[] = [];
  private readonly g: Phaser.GameObjects.Graphics;
  private labels: Text[] = [];
  private painted = '';

  constructor(private readonly scene: Phaser.Scene, private readonly onTouch: () => void) {
    this.touch = scene.sys.game.device.input.touch && matchMedia('(any-pointer: coarse)').matches;
    this.g = scene.add.graphics().setDepth(5);
    const down = (e: KeyboardEvent): void => {
      const key = Controls.keyFor(e.code);
      if (!key) return;
      e.preventDefault();
      this.held.add(e.code);
      if (!e.repeat) this.tapped.add(key);
    };
    const up = (e: KeyboardEvent): void => void this.held.delete(e.code);
    const blur = (): void => this.release();
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', blur);
    scene.events.once('shutdown', () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', blur);
    });
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch && !this.touch) {
        this.touch = true;
        this.onTouch();
      }
      const pad = this.padAt(p.x, p.y);
      if (pad) this.tapped.add(pad.key);
    });
  }

  private static keyFor(code: string): Key | undefined {
    return (Object.keys(KEYS) as Key[]).find((k) => KEYS[k].includes(code));
  }

  release(): void {
    this.held.clear();
    this.tapped.clear();
  }

  /** Setas à esquerda; pular, abaixar e fogo à direita, ao alcance dos polegares. */
  layout(w: number, h: number): void {
    this.labels.forEach((t) => t.destroy());
    this.labels = [];
    this.pads = [];
    this.painted = '';
    this.g.clear();
    if (!this.touch) return;
    const b = Math.round(Math.max(30, Math.min(46, Math.min(w, h * 1.1) * 0.175)));
    const m = 5, y = h - b - m, right = w - m;
    this.pads = [
      { key: 'left', x: m, y, w: b, h: b, label: '←', color: 0x4a4642 },
      { key: 'right', x: m + b + 4, y, w: b, h: b, label: '→', color: 0x4a4642 },
      { key: 'down', x: right - b * 2 - 4, y, w: b, h: b, label: '↓', color: 0x2c4a30 },
      { key: 'up', x: right - b, y, w: b, h: b, label: '↑', color: 0x2c4a30 },
      { key: 'fire', x: right - b * 2 - 4, y: y - b - 4, w: b * 2 + 4, h: b, label: 'FOGO', color: 0x7a1810 },
    ];
    for (const p of this.pads) {
      const scale = p.key === 'fire' ? 1 : 2;
      this.labels.push(centered(this.scene, p.x + p.w / 2, p.y + p.h / 2 - 6 * scale, p.label, COLORS.bone, scale).setDepth(6));
    }
  }

  private padAt(x: number, y: number): Pad | undefined {
    return this.pads.find((p) => x >= p.x - 2 && x <= p.x + p.w + 2 && y >= p.y - 2 && y <= p.y + p.h + 2);
  }

  read(): Input {
    const input: Input = { left: false, right: false, up: false, down: false, fire: false };
    for (const code of this.held) {
      const key = Controls.keyFor(code);
      if (key) input[key] = true;
    }
    for (const p of this.scene.input.manager.pointers) {
      const pad = p.isDown ? this.padAt(p.x, p.y) : undefined;
      if (pad) input[pad.key] = true;
    }
    for (const key of this.tapped) input[key] = true;
    this.tapped.clear();
    return input;
  }

  /** Redesenha só quando algum botão muda; o botão pedido pelo tutorial pisca. */
  paint(input: Input, prompt: Action | null, blink: boolean): void {
    if (this.pads.length === 0) return;
    const wanted = prompt && blink ? ACTION_KEY[prompt] : null;
    const state = this.pads.map((p) => (input[p.key] ? 2 : p.key === wanted ? 1 : 0)).join('');
    if (state === this.painted) return;
    this.painted = state;
    this.g.clear();
    this.pads.forEach((p, i) => {
      const on = state[i];
      plate(this.g, p.x, p.y, p.w, p.h, on === '1' ? 0xd89820 : p.color, on === '0' ? 0.6 : 0.95);
    });
  }

  setVisible(visible: boolean): void {
    this.g.setVisible(visible);
    this.labels.forEach((t) => t.setVisible(visible));
  }
}
