import type Phaser from 'phaser';
import { CHASE_SECONDS, type Sim } from '../core/sim';
import type { Mood } from '../render/sprites';
import { center, centered, COLORS, plate, type Text } from '../ui';

export const BAR_HEIGHT = 32;

/** Barra de status inferior, com o rosto do fuzileiro no meio. */
export class Hud {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private g!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private souls!: Text;
  private score!: Text;
  private danger!: Text;
  private bossName!: Text;
  private weapon!: Phaser.GameObjects.Image;
  private face!: Phaser.GameObjects.Image;
  private w = 0;
  private y = 0;
  private column = 0;
  /** Topo da barra do chefe: sobe quando a tela é baixa, para não cobrir a ação. */
  private bossY = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  layout(w: number, h: number, level: number): void {
    this.objects.forEach((o) => o.destroy());
    const { scene } = this;
    this.w = w;
    this.y = h - BAR_HEIGHT;
    const y = this.y, col = Math.min(74, Math.floor((w - 32) / 4)), cx = Math.round(w / 2);
    this.column = col;
    this.bossY = w >= 300 ? 14 : 38;
    const back = scene.add.tileSprite(0, y, w, BAR_HEIGHT, 'steel').setOrigin(0).setTint(0xb0b0b0).setDepth(7);
    this.g = scene.add.graphics().setDepth(8);
    this.overlay = scene.add.graphics().setDepth(3);
    plate(this.g, 0, y, w, BAR_HEIGHT, 0x000000, 0.18);
    const at = (i: number): number => cx + (i < 2 ? -16 - col * (1.5 - i) : 16 + col * (i - 1.5));
    for (let i = 0; i < 4; i++) plate(this.g, Math.round(at(i) - col / 2) + 1, y + 2, col - 2, BAR_HEIGHT - 4, 0x3c3a38, 0.72);
    plate(this.g, cx - 15, y + 1, 30, 30, 0x0a0808);
    const label = (i: number, value: string): Text => centered(scene, at(i), y + 17, value, COLORS.dim).setDepth(9);
    const value = (i: number, color: number): Text => centered(scene, at(i), y + 3, '0', color).setDepth(9);
    const phase = value(0, COLORS.red);
    center(phase.setText(String(level + 1)), at(0));
    this.souls = value(1, COLORS.cyan);
    this.danger = value(2, COLORS.green);
    this.weapon = scene.add.image(Math.round(at(3)), y + 11, 'weapon-pistol').setDepth(9).setScale(col < 44 ? 0.75 : 1);
    this.face = scene.add.image(cx, y + 16, 'face-calm').setDepth(9).setScale(2);
    this.score = centered(scene, 0, 4, '0', COLORS.gold).setX(6).setDepth(9);
    this.bossName = centered(scene, cx, this.bossY - 12, '', COLORS.red).setDepth(9);
    this.objects = [back, this.g, this.overlay, phase, this.souls, this.danger, this.weapon, this.face, this.score, this.bossName,
      label(0, 'FASE'), label(1, 'ALMAS'), label(2, 'PERIGO'), label(3, 'ARMA')];
  }

  update(sim: Sim, mood: Mood, clock: number): void {
    const cx = Math.round(this.w / 2), col = this.column;
    this.score.setText(String(sim.score).padStart(6, '0'));
    center(this.souls.setText(String(sim.souls)), cx - 16 - col / 2);
    const chasing = sim.chase > 0;
    const left = Math.ceil(sim.chase);
    this.danger.setTint(chasing ? (Math.floor(clock * 5) % 2 ? COLORS.red : COLORS.gold) : COLORS.green);
    center(this.danger.setText(chasing ? `${Math.min(CHASE_SECONDS, left)}S` : 'OK'), cx + 16 + col / 2);
    this.weapon.setTexture(`weapon-${sim.weapon}`);
    this.face.setTexture(`face-${mood}`);

    const g = this.overlay.clear();
    const bw = Math.min(this.w - 90, 200), bx = cx - Math.round(bw / 2);
    if (sim.boss?.active) {
      const k = Math.max(0, sim.boss.hp / sim.boss.def.hp), wide = Math.min(this.w - (this.w >= 300 ? 110 : 40), 240), x = cx - Math.round(wide / 2);
      plate(g, x, this.bossY, wide, 8, 0x200404, 0.9);
      if (k > 0) g.fillStyle(0xd82810).fillRect(x + 2, this.bossY + 2, Math.round((wide - 4) * k), 4);
      center(this.bossName.setText(sim.boss.def.name), cx);
    } else {
      this.bossName.setText('');
      plate(g, bx, 8, bw, 5, 0x181412, 0.8);
      g.fillStyle(0xd8a030).fillRect(bx + 1, 9, Math.round((bw - 2) * sim.progress), 3);
    }
    // Vida dos monstros que pedem mais de um tiro.
    const target = sim.monsters.find((m) => m.dead === 0 && !m.spent && m.hp < m.def.hp && m.s > sim.s);
    if (target && !sim.boss?.active) {
      plate(g, cx - 21, 18, 42, 5, 0x200404, 0.9);
      g.fillStyle(0xe04020).fillRect(cx - 20, 19, Math.round(40 * (target.hp / target.def.hp)), 3);
    }
  }
}
