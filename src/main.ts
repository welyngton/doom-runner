import Phaser from 'phaser';
import { audio } from './audio';
import { BootScene } from './scenes/boot';
import { GameScene } from './scenes/game';
import { MenuScene } from './scenes/menu';
import { save } from './storage';

/**
 * O jogo roda numa tela de baixa resolução ampliada em blocos inteiros, como em 1993.
 * O lado menor fica perto de 200 pixels no celular e 250 nas telas grandes;
 * o lado maior ocupa o que sobrar, seja celular em pé, deitado, quadrado, dobrável, tablet ou monitor.
 */
function fit(): { width: number; height: number; zoom: number } {
  const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
  const small = Math.min(w, h);
  const zoom = Math.max(1, Math.round((small / (small < 500 ? 200 : 250)) * dpr) / dpr);
  return { width: Math.ceil(w / zoom), height: Math.ceil(h / zoom), zoom };
}

audio.setMuted(save.muted);
const { width, height, zoom } = fit();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width,
  height,
  zoom,
  pixelArt: true,
  backgroundColor: '#000000',
  banner: false,
  audio: { noAudio: true },
  scale: { mode: Phaser.Scale.NONE },
  input: { activePointers: 4 },
  scene: [BootScene, MenuScene, GameScene],
});

let pending = 0;
const resize = (): void => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const next = fit();
    game.scale.setZoom(next.zoom);
    game.scale.resize(next.width, next.height);
  });
};
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
visualViewport?.addEventListener('resize', resize);

if (import.meta.env.DEV) Object.assign(window, { game });
