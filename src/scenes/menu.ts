import Phaser from 'phaser';
import { audio } from '../audio';
import { botInput } from '../core/bot';
import { LEVELS } from '../core/levels';
import { Sim } from '../core/sim';
import { stage } from '../render/stage';
import { isUnlocked, persist, save } from '../storage';
import { button, centered, COLORS, wrap } from '../ui';

type Page = 'title' | 'levels' | 'help';

/** Menu sobre uma partida de demonstração jogada pelo próprio computador. */
export class MenuScene extends Phaser.Scene {
  private view!: Phaser.GameObjects.Image;
  private items: Phaser.GameObjects.GameObject[] = [];
  private page: Page = 'title';
  private demo!: Sim;

  constructor() {
    super('menu');
  }

  create(data: { page?: Page }): void {
    this.page = data.page ?? 'title';
    this.items = [];
    this.newDemo();
    this.view = stage().attach(this);
    this.layout();
    audio.play(66, 104);
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.input.on('pointerdown', () => audio.unlock());
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      audio.unlock();
      if (e.code === 'Escape') this.open('title');
      else if (e.code === 'Enter' || e.code === 'Space') this.start(this.nextLevel());
      else if (e.code === 'KeyM') this.toggleSound();
    });
  }

  private nextLevel(): number {
    return Math.min(LEVELS.length, save.unlocked) - 1;
  }

  private newDemo(): void {
    this.demo = new Sim(1 + Math.floor(Math.random() * (LEVELS.length - 1)));
  }

  private start(level: number): void {
    this.scene.start('game', { level });
  }

  private open(page: Page): void {
    this.page = page;
    this.layout();
  }

  private toggleSound(): void {
    save.muted = !save.muted;
    audio.setMuted(save.muted);
    persist();
    this.layout();
  }

  private layout(): void {
    const { width: w, height: h } = this.scale;
    stage().resize(w, h, this.view);
    this.items.forEach((o) => o.destroy());
    this.items = [];
    if (this.page === 'title') this.title(w, h);
    else if (this.page === 'levels') this.levels(w, h);
    else this.help(w, h);
  }

  private title(w: number, h: number): void {
    const cx = w / 2;
    const top = this.add.image(0, 0, 'logo-top').setOrigin(0.5, 0), bottom = this.add.image(0, 0, 'logo-bottom').setOrigin(0.5, 0);
    const wide = h < 250;
    const bw = Math.min(150, w - 24), bh = wide ? 22 : 28, gap = wide ? 4 : 8;
    const block = 48 + 34 + 14 + (bh + gap) * 3;
    let y = Math.max(8, Math.round((h - block) / 2) - 4);
    top.setPosition(Math.round(cx), y);
    bottom.setPosition(Math.round(cx), y + 48);
    y += 48 + 34 + (wide ? 4 : 14);
    const next = this.nextLevel();
    this.items.push(top, bottom,
      button(this, cx - bw / 2, y, bw, bh, next === 0 ? 'JOGAR' : `CONTINUAR: FASE ${next + 1}`, () => this.start(next)),
      button(this, cx - bw / 2, y + bh + gap, bw, bh, 'ESCOLHER FASE', () => this.open('levels'), { fill: 0x3a3634, color: COLORS.bone }),
      button(this, cx - bw / 2, y + (bh + gap) * 2, bw / 2 - 2, bh, 'AJUDA', () => this.open('help'), { fill: 0x3a3634, color: COLORS.bone }),
      button(this, cx + 2, y + (bh + gap) * 2, bw / 2 - 2, bh, save.muted ? 'SOM: NÃO' : 'SOM: SIM', () => this.toggleSound(), { fill: 0x3a3634, color: COLORS.bone }));
  }

  private levels(w: number, h: number): void {
    const cols = w > h * 1.15 ? 5 : 2, rows = 10 / cols, gap = 5;
    const area = Math.min(w - 12, cols === 5 ? 440 : 260);
    const bw = Math.floor((area - gap * (cols - 1)) / cols);
    const bh = Math.min(50, Math.floor((h - 66 - gap * (rows - 1)) / rows));
    const x0 = Math.round((w - bw * cols - gap * (cols - 1)) / 2);
    const y0 = Math.max(24, Math.round((h - (bh + gap) * rows - 30) / 2));
    this.items.push(centered(this, w / 2, y0 - 18, 'ESCOLHA A FASE', COLORS.gold));
    LEVELS.forEach((level, i) => {
      const enabled = isUnlocked(i);
      const name = wrap(level.name, bw - 4).split('\n');
      const lines = [`${i + 1}${level.boss ? ' - CHEFE' : ''}`, ...(bh >= 12 * (name.length + 1) ? name : [])];
      this.items.push(button(this, x0 + (i % cols) * (bw + gap), y0 + Math.floor(i / cols) * (bh + gap), bw, bh,
        lines.join('\n'), () => this.start(i), { enabled, fill: level.boss ? 0x5a1410 : 0x3a3634, color: level.boss ? COLORS.gold : COLORS.bone }));
    });
    this.items.push(button(this, w / 2 - 45, y0 + rows * (bh + gap) + 2, 90, 24, 'VOLTAR', () => this.open('title')));
  }

  private help(w: number, h: number): void {
    const width = Math.min(w - 16, 330);
    const touch = this.sys.game.device.input.touch;
    const keys = touch
      ? 'DESLIZE O DEDO EM QUALQUER LUGAR:\n↑ PULAR   ↓ ABAIXAR\n← → ANDAR E VIRAR\nSEGURE FOGO PARA ATIRAR.'
      : '← → OU A D: ANDAR E VIRAR\n↑ OU W: PULAR\n↓ OU S: ABAIXAR\nESPAÇO: ATIRAR\nP: PAUSA   M: SOM';
    const body = wrap(`${keys}\n\nVIRE NAS SETAS AMARELAS.\nPULE O QUE É BAIXO E ABAIXE NO QUE É ALTO.\nSE ESBARRAR, O MONSTRO COLA EM VOCÊ POR 10 SEGUNDOS.\nOUTRO ESBARRÃO NESSE TEMPO E ELE TE PEGA.`, width);
    const height = body.split('\n').length * 12;
    const y = Math.max(20, Math.round((h - height - 34) / 2));
    this.items.push(centered(this, w / 2, y - 18, 'COMO JOGAR', COLORS.gold), centered(this, w / 2, y, body),
      button(this, w / 2 - 45, Math.min(h - 26, y + height + 8), 90, 24, 'VOLTAR', () => this.open('title')));
  }

  update(time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.demo.step(dt, botInput(this.demo));
    this.demo.events.length = 0;
    if (this.demo.status !== 'running') this.newDemo();
    stage().draw(this.demo, time / 1000, 0, 0x080202, this.page === 'title' ? 0.45 : 0.72);
  }
}
