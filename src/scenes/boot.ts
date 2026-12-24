import Phaser from 'phaser';
import { createStage } from '../render/stage';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    createStage(this.game);
    document.getElementById('loading')?.remove();
    this.scene.start('menu');
  }
}
