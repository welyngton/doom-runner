import Phaser from 'phaser';
import { audio } from '../audio';
import { WEAPONS } from '../core/catalog';
import { LEVELS } from '../core/levels';
import { Sim, type Action, type SimEvent } from '../core/sim';
import type { Mood } from '../render/sprites';
import { stage } from '../render/stage';
import { persist, save } from '../storage';
import { button, center, centered, COLORS, plate, wrap, type Text } from '../ui';
import { Controls } from './controls';
import { BAR_HEIGHT, Hud } from './hud';

const PROMPTS: Record<Action, [string, string]> = {
  jump: ['PULE!', '↑'], duck: ['ABAIXE!', '↓'], left: ['VIRE!', '←'], right: ['VIRE!', '→'], fire: ['ATIRE!', 'ESPAÇO'],
};
const SWIPES: Record<Action, string> = {
  jump: 'DESLIZE PARA CIMA', duck: 'DESLIZE PARA BAIXO', left: 'DESLIZE PARA A ESQUERDA',
  right: 'DESLIZE PARA A DIREITA', fire: 'SEGURE O BOTÃO FOGO',
};
/** Direção em que a seta do tutorial anda na tela. */
const ARROW: Record<Action, [number, number]> = { jump: [0, -1], duck: [0, 1], left: [-1, 0], right: [1, 0], fire: [0, 0] };
const STEP = 1 / 60;

interface Dialog { title: string; color: number; body: string; buttons: [string, () => void][] }

export class GameScene extends Phaser.Scene {
  sim!: Sim;
  private level = 0;
  private view!: Phaser.GameObjects.Image;
  private hud!: Hud;
  private controls!: Controls;
  private banner!: Text;
  private hint!: Text;
  private hintKey!: Text;
  private arrow!: Phaser.GameObjects.Graphics;
  private pauseButton?: Phaser.GameObjects.Container;
  private dialog: Dialog | null = null;
  private dialogItems: Phaser.GameObjects.GameObject[] = [];
  private bannerTime = 0;
  private shake = 0;
  private flash = { color: 0, amount: 0 };
  private mood: Mood = 'calm';
  private moodTime = 0;
  private endTime = 0;
  private clock = 0;

  constructor() {
    super('game');
  }

  create(data: { level: number }): void {
    this.level = data.level;
    this.sim = new Sim(this.level);
    this.dialog = null;
    this.dialogItems = [];
    this.shake = this.moodTime = this.endTime = this.bannerTime = 0;
    this.flash = { color: 0, amount: 0 };
    this.input.addPointer(Math.max(0, 4 - this.input.manager.pointersTotal));

    this.view = stage().attach(this);
    this.hud = new Hud(this);
    this.controls = new Controls(this, this.sim, () => this.layout());
    this.banner = centered(this, 0, 0, '', COLORS.gold).setDepth(9);
    this.hint = centered(this, 0, 0, '', COLORS.gold, 2).setDepth(9);
    this.hintKey = centered(this, 0, 0, '', COLORS.bone).setDepth(9);
    this.arrow = this.swipeArrow();
    this.layout();
    this.announce(`FASE ${this.level + 1}: ${this.sim.def.name}\n${this.sim.def.subtitle}`, 3);
    audio.play(this.level + 1, 112 + this.level * 5);
    audio.growl();

    const hidden = (): void => { if (document.hidden) this.pause(); };
    document.addEventListener('visibilitychange', hidden);
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', hidden);
      this.scale.off('resize', this.layout, this);
    });
    this.input.on('pointerdown', () => audio.unlock());
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      audio.unlock();
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!this.dialog) this.pause();
        else if (this.sim.status === 'running') this.closeDialog();
      } else if (e.code === 'KeyM') this.toggleSound();
      else if ((e.code === 'Enter' || e.code === 'Space') && this.dialog) this.dialog.buttons[0][1]();
    });
  }

  private toggleSound(): void {
    save.muted = !save.muted;
    audio.setMuted(save.muted);
    persist();
  }

  private layout(): void {
    const { width: w, height: h } = this.scale;
    const world = h - BAR_HEIGHT;
    stage().resize(w, world, this.view);
    this.hud.layout(w, h, this.level);
    this.controls.layout(w, world);
    this.pauseButton?.destroy();
    this.pauseButton = button(this, w - 30, 3, 27, 24, 'II', () => this.pause(), { fill: 0x3a3634, color: COLORS.bone }).setDepth(9);
    if (this.dialog) this.showDialog(this.dialog);
    this.placeTexts();
  }

  private placeTexts(): void {
    const { width: w, height: h } = this.scale;
    const y = Math.round((h - BAR_HEIGHT) * 0.2);
    const top = Math.max(w >= 300 ? 25 : 50, y);
    center(this.banner, w / 2).setY(top);
    center(this.hint, w / 2).setY(top);
    center(this.hintKey, w / 2).setY(this.hint.y + 25);
  }

  private announce(value: string, seconds: number, color = COLORS.gold): void {
    this.banner.setText(wrap(value, this.scale.width - 12)).setTint(color);
    this.bannerTime = seconds;
    this.placeTexts();
  }

  private pause(): void {
    if (this.dialog || this.sim.status !== 'running') return;
    this.controls.release();
    this.showDialog({
      title: 'PAUSA', color: COLORS.gold, body: `FASE ${this.level + 1}: ${this.sim.def.name}`,
      buttons: [
        ['CONTINUAR', () => this.closeDialog()],
        ['REINICIAR FASE', () => this.scene.restart({ level: this.level })],
        ['SAIR', () => this.scene.start('menu')],
      ],
    });
  }

  private closeDialog(): void {
    this.dialog = null;
    this.dialogItems.forEach((o) => o.destroy());
    this.dialogItems = [];
    this.controls.release();
    this.controls.setVisible(true);
  }

  private showDialog(dialog: Dialog): void {
    this.dialogItems.forEach((o) => o.destroy());
    this.dialog = dialog;
    this.controls.setVisible(false);
    this.banner.setText('');
    this.updateHint(null);
    const { width: w, height: h } = this.scale;
    const pw = Math.min(w - 16, 210), body = wrap(dialog.body, pw - 14);
    const lines = body.split('\n').length, bh = 24;
    const ph = 34 + lines * 12 + 8 + dialog.buttons.length * (bh + 4) + 4;
    const x = Math.round((w - pw) / 2), y = Math.max(2, Math.round((h - BAR_HEIGHT - ph) / 2));
    const g = this.add.graphics().setDepth(20);
    plate(g, x, y, pw, ph, 0x1c1412, 0.93);
    const title = centered(this, w / 2, y + 6, dialog.title, dialog.color, dialog.title.length * 12 <= pw - 8 ? 2 : 1).setDepth(21);
    const text = centered(this, w / 2, y + 34, body).setDepth(21);
    this.dialogItems = [g, title, text];
    dialog.buttons.forEach(([label, action], i) => {
      this.dialogItems.push(button(this, x + 8, y + 42 + lines * 12 + i * (bh + 4), pw - 16, bh, label, action,
        i === 0 ? {} : { fill: 0x3a3634, color: COLORS.bone }).setDepth(21));
    });
  }

  private finish(): void {
    const { sim, level } = this;
    const menu: [string, () => void] = ['MENU', () => this.scene.start('menu')];
    if (sim.status === 'caught') {
      this.showDialog({
        title: 'TE PEGOU!', color: COLORS.red, body: `VOCÊ CORREU ${Math.floor(sim.progress * 100)}% DA FASE`,
        buttons: [['TENTAR DE NOVO', () => this.scene.restart({ level })], menu],
      });
      return;
    }
    const last = level === LEVELS.length - 1;
    const record = sim.score > save.best[level];
    if (record) save.best[level] = sim.score;
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, level + 2));
    persist();
    const total = sim.plan.pickups.filter((p) => !p.weapon).length;
    this.showDialog({
      title: last ? 'VITÓRIA!' : 'FASE LIMPA', color: COLORS.green,
      body: `${last ? 'O ABISMO SE CALOU. VOCÊ ESCAPOU!\n' : ''}MONSTROS: ${sim.kills}\nALMAS: ${sim.souls}/${total}\nPONTOS: ${sim.score}${record ? '\nNOVO RECORDE!' : ''}`,
      buttons: last
        ? [['VOLTAR AO MENU', menu[1]], ['JOGAR DE NOVO', () => this.scene.restart({ level })]]
        : [['PRÓXIMA FASE', () => this.scene.restart({ level: level + 1 })], menu],
    });
  }

  private setMood(mood: Mood, seconds: number): void {
    this.mood = mood;
    this.moodTime = seconds;
  }

  private handle(e: SimEvent): void {
    switch (e.type) {
      case 'shoot': audio.shoot(e.weapon); if (this.mood === 'calm') this.setMood('angry', 0.3); break;
      case 'jump': audio.jump(); break;
      case 'duck': audio.duck(); break;
      case 'turn': audio.turn(); break;
      case 'soul': audio.soul(); break;
      case 'pain': audio.pain(); break;
      case 'fireball': audio.fireball(); break;
      case 'kill': audio.kill(); break;
      case 'escape': this.announce('VOCÊ DESPISTOU O MONSTRO', 1.6, COLORS.green); break;
      case 'weapon':
        audio.weapon();
        this.setMood('happy', 1.4);
        this.flash = { color: 0xffc040, amount: 0.3 };
        this.announce(`PEGOU: ${WEAPONS[e.weapon].name}!`, 2.2);
        break;
      case 'stumble':
        audio.stumble();
        navigator.vibrate?.(80);
        this.shake = 1;
        this.setMood('hurt', 1.5);
        this.flash = { color: 0xc01008, amount: 0.55 };
        this.announce('CUIDADO! ELE ESTÁ LOGO ATRÁS', 2, COLORS.red);
        break;
      case 'caught':
        this.controls.setVisible(false);
        audio.caught();
        navigator.vibrate?.([120, 60, 200]);
        this.shake = 1.5;
        this.setMood('dead', 99);
        this.flash = { color: 0xc01008, amount: 0.7 };
        break;
      case 'boss':
        audio.growl();
        this.shake = 0.8;
        this.announce('PULE O FOGO BAIXO, ABAIXE NO ALTO E ATIRE!', 3, COLORS.red);
        break;
      case 'bossDead':
        audio.bossDead();
        this.shake = 1.5;
        this.setMood('happy', 5);
        this.flash = { color: 0xffffff, amount: 0.7 };
        this.announce('CHEFE DERROTADO! CORRA PARA A SAÍDA', 3, COLORS.green);
        break;
      case 'win':
        audio.win();
        this.setMood('happy', 99);
        break;
    }
  }

  update(_time: number, delta: number): void {
    const real = Math.min(0.1, delta / 1000);
    const { sim } = this;
    if (!this.dialog && sim.status === 'running') {
      this.clock += real;
      const input = this.controls.read();
      // Passos curtos e fixos mantêm as colisões iguais em telas de 30, 60 ou 144 Hz.
      const steps = Math.max(1, Math.ceil(real / STEP - 0.01));
      for (let i = 0; i < steps; i++) sim.step(real / steps, input);
      this.controls.paint(input, sim.prompt === 'fire' && Math.floor(this.clock * 6) % 2 === 0);
    } else if (sim.status !== 'running') {
      this.clock += real;
      this.endTime += real;
      if (this.endTime > 1.1 && !this.dialog) this.finish();
    }
    for (const e of sim.events) this.handle(e);
    sim.events.length = 0;

    if (!this.dialog) {
      this.moodTime -= real;
      if (this.moodTime <= 0) this.mood = sim.chase > 0 ? 'angry' : 'calm';
      this.bannerTime -= real;
      if (this.bannerTime <= 0 && this.banner.text) this.banner.setText('');
      this.updateHint(sim.status === 'running' ? sim.prompt : null);
    }
    this.shake = Math.max(0, this.shake - real * 2.5);
    this.flash.amount = Math.max(0, this.flash.amount - real * 1.2);
    this.hud.update(sim, this.mood, this.clock);

    let { color, amount } = this.flash;
    if (sim.status === 'caught') { color = 0x7a0404; amount = Math.max(amount, Math.min(0.7, this.endTime * 0.7)); }
    else if (sim.status === 'won') { color = 0x40e070; amount = Math.min(0.7, this.endTime * 0.9); }
    else if (amount < 0.05 && sim.chase > 0) { color = 0xa00804; amount = 0.08 + Math.sin(this.clock * 6) * 0.05; }
    stage().draw(sim, this.clock, this.shake, color, amount);
  }

  /** Seta apontada para cima, montada em degraus para combinar com os pixels. */
  private swipeArrow(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics().setDepth(9).setVisible(false);
    for (const [color, grow] of [[0x000000, 2], [COLORS.gold, 0]]) {
      g.fillStyle(color);
      for (let i = 0; i < 7; i++) g.fillRect(-2 - i * 2 - grow, -17 + i * 2 - grow, 4 + i * 4 + grow * 2, 2 + grow * 2);
      g.fillRect(-5 - grow, -3 - grow, 10 + grow * 2, 18 + grow * 2);
    }
    return g;
  }

  private updateHint(prompt: Action | null): void {
    const [label, key] = prompt ? PROMPTS[prompt] : ['', ''];
    // No toque, uma seta grande mostra o caminho do dedo.
    const swiping = this.controls.touch && prompt !== null && prompt !== 'fire';
    this.arrow.setVisible(swiping);
    if (swiping) {
      const [dx, dy] = ARROW[prompt], run = ((this.clock * 1.6) % 1) * 32 - 16;
      this.arrow.setAngle(dx * 90 + (dy > 0 ? 180 : 0)).setPosition(
        Math.round(this.scale.width / 2 + dx * run), Math.round((this.scale.height - BAR_HEIGHT) * 0.62 + dy * run));
    }
    if (this.hint.text === label && (!label || this.hintKey.getData('key') === key)) return;
    this.hint.setText(label);
    this.hintKey.setText(label ? (this.controls.touch ? SWIPES[prompt!] : `TECLA ${key}`) : '').setData('key', key);
    if (label) this.banner.setText('');
    this.placeTexts();
  }
}
