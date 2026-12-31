import type Phaser from 'phaser';
import type { Input } from '../core/sim';
import { centered, COLORS, plate, type Text } from '../ui';

type Key = keyof Input;

interface Rect { x: number; y: number; w: number; h: number }

/** Destino dos gestos laterais, que não cabem em tecla apertada ou solta. */
export interface SideGestures { swipeSide(dir: -1 | 1): void; dragSide(amount: number): void }

/** Dedo na tela: de onde o gesto atual começou a contar. */
interface Finger {
  x: number; y: number; lastX: number; lastY: number; since: number; firing: boolean;
  /** Último gesto reconhecido, para um deslize longo não valer por dois. */
  done: string; doneAt: number;
}

/** Distância mínima de um deslize, em pixels da página. */
const SWIPE_DISTANCE = 22;
/** Só é gesto se a distância for percorrida nesse tempo, em milissegundos. */
const SWIPE_TIME = 200;
/** Células que o personagem anda por pixel de arrasto. */
const DRAG_GAIN = 0.005;

const KEYS: Record<Key, string[]> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  fire: ['Space', 'ControlLeft', 'ControlRight', 'KeyJ'],
};

/** Junta teclado e toque: deslizar o dedo move o personagem, e o único botão na tela é o de fogo. */
export class Controls {
  touch: boolean;
  private readonly held = new Set<string>();
  /** Toques e gestos mais curtos que um quadro também contam. */
  private readonly tapped = new Set<Key>();
  private readonly fingers = new Map<number, Finger>();
  private fire: Rect | null = null;
  private readonly g: Phaser.GameObjects.Graphics;
  private label: Text | null = null;
  private painted = '';

  constructor(
    private readonly scene: Phaser.Scene, private readonly side: SideGestures, private readonly onTouch: () => void,
  ) {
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
    scene.input.on('pointerdown', this.begin, this);
    scene.input.on('pointermove', this.move, this);
    scene.input.on('pointerup', this.end, this);
    scene.input.on('pointerupoutside', this.end, this);
  }

  private static keyFor(code: string): Key | undefined {
    return (Object.keys(KEYS) as Key[]).find((k) => KEYS[k].includes(code));
  }

  release(): void {
    this.held.clear();
    this.tapped.clear();
    this.fingers.clear();
  }

  private begin(p: Phaser.Input.Pointer): void {
    if (!p.wasTouch) return;
    if (!this.touch) {
      this.touch = true;
      this.onTouch();
    }
    const f = this.fire;
    const firing = f !== null && p.x >= f.x - 3 && p.x <= f.x + f.w + 3 && p.y >= f.y - 3 && p.y <= f.y + f.h + 3;
    if (firing) this.tapped.add('fire');
    this.fingers.set(p.id, { x: p.x, y: p.y, lastX: p.x, lastY: p.y, since: performance.now(), firing, done: '', doneAt: 0 });
  }

  private end(p: Phaser.Input.Pointer): void {
    this.move(p);
    this.fingers.delete(p.id);
  }

  /** O dedo que segura FOGO também desliza: dá para jogar com um polegar só. */
  private move(p: Phaser.Input.Pointer): void {
    const f = this.fingers.get(p.id);
    if (!f) return;
    const now = performance.now(), zoom = this.scene.scale.zoom;
    const stepX = (p.x - f.lastX) * zoom, stepY = (p.y - f.lastY) * zoom;
    if (Math.abs(stepX) > Math.abs(stepY)) this.side.dragSide(stepX * DRAG_GAIN);
    // Movimento lento não acumula: a contagem recomeça de onde o dedo estava.
    if (now - f.since > SWIPE_TIME) {
      f.x = f.lastX;
      f.y = f.lastY;
      f.since = now;
    }
    f.lastX = p.x;
    f.lastY = p.y;
    const dx = (p.x - f.x) * zoom, dy = (p.y - f.y) * zoom;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
    const gesture: Key = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    f.x = p.x;
    f.y = p.y;
    f.since = now;
    const repeated = f.done === gesture && now - f.doneAt < 250;
    f.done = gesture;
    f.doneAt = now;
    if (repeated) return;
    if (gesture === 'left' || gesture === 'right') this.side.swipeSide(gesture === 'left' ? -1 : 1);
    else this.tapped.add(gesture);
  }

  layout(w: number, h: number): void {
    this.label?.destroy();
    this.label = null;
    this.fire = null;
    this.painted = '';
    this.g.clear();
    if (!this.touch) return;
    const size = Math.round(Math.max(44, Math.min(64, Math.min(w, h * 1.1) * 0.27)));
    this.fire = { x: w - size - 6, y: h - size - 6, w: size, h: size };
    this.label = centered(this.scene, this.fire.x + size / 2, this.fire.y + size / 2 - 6, 'FOGO', COLORS.bone).setDepth(6);
  }

  read(): Input {
    const input: Input = { left: false, right: false, up: false, down: false, fire: false };
    for (const code of this.held) {
      const key = Controls.keyFor(code);
      if (key) input[key] = true;
    }
    for (const f of this.fingers.values()) if (f.firing) input.fire = true;
    for (const key of this.tapped) input[key] = true;
    this.tapped.clear();
    return input;
  }

  /** Redesenha só quando o botão muda; ele pisca quando o tutorial pede um tiro. */
  paint(input: Input, wanted: boolean): void {
    if (!this.fire) return;
    const state = input.fire ? 'down' : wanted ? 'wanted' : 'idle';
    if (state === this.painted) return;
    this.painted = state;
    this.g.clear();
    const { x, y, w, h } = this.fire;
    plate(this.g, x, y, w, h, state === 'wanted' ? 0xd89820 : 0x7a1810, state === 'idle' ? 0.6 : 0.95);
  }

  setVisible(visible: boolean): void {
    this.g.setVisible(visible);
    this.label?.setVisible(visible);
  }
}
