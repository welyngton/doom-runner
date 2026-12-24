import type Phaser from 'phaser';
import { audio } from './audio';

export const COLORS = {
  red: 0xe03418, gold: 0xffc848, bone: 0xe8dcc0, dim: 0x9a9084, green: 0x68e070, cyan: 0x58d8f0,
};

export type Text = Phaser.GameObjects.BitmapText;

export function text(scene: Phaser.Scene, x: number, y: number, value: string, color = COLORS.bone, scale = 1): Text {
  return scene.add.bitmapText(Math.round(x), Math.round(y), 'pixel', value).setTint(color).setScale(scale);
}

/** Texto centralizado em coordenadas inteiras, para a fonte não borrar. */
export function centered(scene: Phaser.Scene, cx: number, y: number, value: string, color = COLORS.bone, scale = 1): Text {
  const t = text(scene, 0, y, value, color, scale);
  return center(t, cx);
}

export function center(t: Text, cx: number): Text {
  t.setCenterAlign();
  return t.setX(Math.round(cx - t.width / 2));
}

/** Quebra em linhas que cabem na largura dada. */
export function wrap(value: string, width: number, scale = 1): string {
  const limit = Math.max(8, Math.floor(width / (6 * scale)));
  return value.split('\n').map((line) => {
    const out: string[] = [];
    for (const word of line.split(' ')) {
      const last = out[out.length - 1];
      if (last !== undefined && last.length + 1 + word.length <= limit) out[out.length - 1] = `${last} ${word}`;
      else out.push(word);
    }
    return out.join('\n');
  }).join('\n');
}

export function plate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, alpha = 1): void {
  g.fillStyle(0x000000, alpha).fillRect(x, y, w, h);
  g.fillStyle(fill, alpha).fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle(0xffffff, 0.22 * alpha).fillRect(x + 1, y + 1, w - 2, 1).fillRect(x + 1, y + 1, 1, h - 2);
  g.fillStyle(0x000000, 0.4 * alpha).fillRect(x + 1, y + h - 2, w - 2, 1).fillRect(x + w - 2, y + 1, 1, h - 2);
}

export interface ButtonOptions { fill?: number; color?: number; enabled?: boolean }

/** Botão de menu. Devolve um contêiner para a cena posicionar e destruir em bloco. */
export function button(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, action: () => void,
  { fill = 0x5a1410, color = COLORS.gold, enabled = true }: ButtonOptions = {},
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const paint = (c: number): void => {
    g.clear();
    plate(g, 0, 0, w, h, c, 0.94);
  };
  paint(enabled ? fill : 0x24201e);
  const lines = label.split('\n').length;
  const t = centered(scene, w / 2, h / 2 - (lines * 12) / 2 - 0.5, label, enabled ? color : 0x5c544c);
  const box = scene.add.container(Math.round(x), Math.round(y), [g, t]);
  if (enabled) {
    const zone = scene.add.zone(0, 0, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    box.add(zone);
    zone.on('pointerover', () => paint(fill + 0x201408));
    zone.on('pointerout', () => paint(fill));
    zone.on('pointerup', () => {
      audio.unlock();
      audio.click();
      action();
    });
  }
  return box;
}
