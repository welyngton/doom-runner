import type Phaser from 'phaser';
import type { Sim } from '../core/sim';
import { buildSprites, type SpriteSet } from './sprites';
import { buildTextures } from './textures';
import { toCanvas, type Bitmap } from './pixels';
import { FONT_CHARS, FONT_COLUMNS, CELL_H, CELL_W, fontSheet, logo } from './font';
import { WorldRenderer } from './world';
import PhaserLib from 'phaser';

const WORLD = 'world';

/** Ponte entre o renderizador por software e o Phaser: a cena 3D vira uma textura comum. */
export class Stage {
  readonly renderer: WorldRenderer;
  readonly sprites: SpriteSet;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private image: ImageData;

  constructor(game: Phaser.Game) {
    const textures = buildTextures();
    this.sprites = buildSprites();
    this.renderer = new WorldRenderer(textures, this.sprites);
    this.texture = game.textures.createCanvas(WORLD, 16, 16)!;
    this.image = new ImageData(16, 16);

    const add = (key: string, bmp: Bitmap): void => void game.textures.addCanvas(key, toCanvas(bmp));
    for (const [mood, bmp] of Object.entries(this.sprites.faces)) add(`face-${mood}`, bmp);
    for (const [id, bmp] of Object.entries(this.sprites.weapons)) add(`weapon-${id}`, bmp);
    add('steel', textures.walls.concrete);
    add('soul', this.sprites.soul[0]);
    game.textures.addCanvas('logo-top', logo('DOOM', 6));
    game.textures.addCanvas('logo-bottom', logo('RUNNER', 4));
    game.textures.addCanvas('font', fontSheet());
    game.cache.bitmapFont.add('pixel', PhaserLib.GameObjects.RetroFont.Parse(game.scene.getScene('boot'), {
      image: 'font', width: CELL_W, height: CELL_H, chars: FONT_CHARS, charsPerRow: FONT_COLUMNS,
      'offset.x': 0, 'offset.y': 0, 'spacing.x': 0, 'spacing.y': 0, lineSpacing: 1,
    } as unknown as Phaser.Types.GameObjects.BitmapText.RetroFontConfig));
  }

  attach(scene: Phaser.Scene): Phaser.GameObjects.Image {
    return scene.add.image(0, 0, WORLD).setOrigin(0).setDepth(-10);
  }

  resize(w: number, h: number, view: Phaser.GameObjects.Image): void {
    if (this.image.width !== w || this.image.height !== h) {
      this.texture.setSize(w, h);
      this.image = new ImageData(w, h);
      this.renderer.resize(w, h, this.image.data.buffer as ArrayBuffer);
    }
    view.setTexture(WORLD).setPosition(0, 0);
  }

  draw(sim: Sim, clock: number, shake = 0, tint = 0, amount = 0): void {
    this.renderer.render(sim, clock, shake);
    this.renderer.tint(tint, amount);
    this.texture.context.putImageData(this.image, 0, 0);
    this.texture.refresh();
  }
}

let shared: Stage | undefined;
export const createStage = (game: Phaser.Game): Stage => (shared = new Stage(game));
export const stage = (): Stage => shared!;
