import { ramp } from './pixels';

/** Fonte de pixels própria, 5x7, só maiúsculas, com acentos do português. */
const GLYPHS: Record<string, string> = {
  A: '01110 11011 11011 11111 11011 11011 11011', B: '11110 11011 11011 11110 11011 11011 11110',
  C: '01111 11011 11000 11000 11000 11011 01111', D: '11110 11011 11011 11011 11011 11011 11110',
  E: '11111 11000 11000 11110 11000 11000 11111', F: '11111 11000 11000 11110 11000 11000 11000',
  G: '01111 11000 11000 11011 11011 11011 01111', H: '11011 11011 11011 11111 11011 11011 11011',
  I: '11110 01100 01100 01100 01100 01100 11110', J: '00111 00011 00011 00011 00011 11011 01110',
  K: '11011 11011 11110 11100 11110 11011 11011', L: '11000 11000 11000 11000 11000 11000 11111',
  M: '10001 11011 11111 11111 10101 10001 10001', N: '11001 11101 11101 11111 10111 10111 10011',
  O: '01110 11011 11011 11011 11011 11011 01110', P: '11110 11011 11011 11110 11000 11000 11000',
  Q: '01110 11011 11011 11011 11011 11110 01101', R: '11110 11011 11011 11110 11100 11110 11011',
  S: '01111 11000 11000 01110 00011 00011 11110', T: '11111 01110 01110 01110 01110 01110 01110',
  U: '11011 11011 11011 11011 11011 11011 01110', V: '11011 11011 11011 11011 11011 01110 00100',
  W: '11011 11011 11011 11111 11111 11011 10001', X: '11011 11011 01110 00100 01110 11011 11011',
  Y: '11011 11011 11011 01110 01110 01110 01110', Z: '11111 00011 00110 01100 11000 11000 11111',
  0: '01110 11011 11011 11011 11011 11011 01110', 1: '01100 11100 01100 01100 01100 01100 11110',
  2: '11110 00011 00011 01110 11000 11000 11111', 3: '11110 00011 00011 01110 00011 00011 11110',
  4: '11011 11011 11011 11111 00011 00011 00011', 5: '11111 11000 11110 00011 00011 11011 01110',
  6: '01110 11000 11110 11011 11011 11011 01110', 7: '11111 00011 00011 00110 01100 01100 01100',
  8: '01110 11011 11011 01110 11011 11011 01110', 9: '01110 11011 11011 01111 00011 00011 01110',
  '.': '00000 00000 00000 00000 00000 11000 11000', ',': '00000 00000 00000 00000 01100 01100 11000',
  '!': '01100 01100 01100 01100 00000 01100 01100', '?': '11110 00011 00011 01110 00000 01100 01100',
  ':': '00000 11000 11000 00000 11000 11000 00000', '-': '00000 00000 00000 11110 00000 00000 00000',
  '+': '00000 00100 00100 11111 00100 00100 00000', '/': '00011 00011 00110 00100 01100 11000 11000',
  '%': '11001 11010 00010 00100 01000 01011 10011', '(': '00110 01100 11000 11000 11000 01100 00110',
  ')': '01100 00110 00011 00011 00011 00110 01100', "'": '01100 01100 01000 00000 00000 00000 00000',
  '∞': '00000 00000 11011 10101 10101 11011 00000',
  '←': '00000 00100 01100 11111 01100 00100 00000', '→': '00000 00100 00110 11111 00110 00100 00000',
  '↑': '00100 01110 11111 00100 00100 00100 00000', '↓': '00000 00100 00100 00100 11111 01110 00100',
};

const ACCENTS: Record<string, string> = { '´': '00110 01100', '^': '01110 11011', '~': '01101 10110', '`': '01100 00110' };
const COMPOSED: Record<string, [string, string]> = {
  Á: ['A', '´'], Â: ['A', '^'], Ã: ['A', '~'], À: ['A', '`'], É: ['E', '´'], Ê: ['E', '^'], Í: ['I', '´'],
  Ó: ['O', '´'], Ô: ['O', '^'], Õ: ['O', '~'], Ú: ['U', '´'], Ç: ['C', ''],
};

export const FONT_CHARS = [' ', ...Object.keys(GLYPHS), ...Object.keys(COMPOSED)].join('');
export const CELL_W = 6;
export const CELL_H = 11;
export const FONT_COLUMNS = 16;

type Plot = (x: number, y: number, row: number) => void;

/** Percorre os pixels acesos de um caractere; `row` vai de 0 a 6 no corpo da letra. */
function plot(char: string, put: Plot): void {
  const [base, accent] = COMPOSED[char] ?? [char, ''];
  const lit = (rows: string, top: number, offset: number): void =>
    rows.split(' ').forEach((bits, y) => {
      for (let x = 0; x < bits.length; x++) if (bits[x] === '1') put(x, top + y, y + offset);
    });
  if (GLYPHS[base]) lit(GLYPHS[base], 3, 0);
  if (accent) lit(ACCENTS[accent], 0, 0);
  if (char === 'Ç') lit('00100', 10, 6);
}

/** Folha de caracteres clara com sombra preta; a cor final vem do tint do Phaser. */
export function fontSheet(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * FONT_COLUMNS;
  canvas.height = CELL_H * Math.ceil(FONT_CHARS.length / FONT_COLUMNS);
  const ctx = canvas.getContext('2d')!;
  [...FONT_CHARS].forEach((char, i) => {
    const ox = (i % FONT_COLUMNS) * CELL_W, oy = Math.floor(i / FONT_COLUMNS) * CELL_H;
    ctx.fillStyle = '#000';
    plot(char, (x, y) => { if (y + 1 < CELL_H) ctx.fillRect(ox + x + 1, oy + y + 1, 1, 1); });
    plot(char, (x, y, row) => {
      const v = 255 - row * 14;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    });
  });
  return canvas;
}

/** Letreiro grande em metal e fogo, com relevo. */
export function logo(text: string, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const depth = Math.max(2, Math.round(scale * 0.7));
  canvas.width = text.length * CELL_W * scale + depth;
  canvas.height = 7 * scale + depth + 1;
  const ctx = canvas.getContext('2d')!;
  const shades = ramp([0xffe9a0, 0xff9a28, 0xc8300c, 0x5a0a04], 7 * scale);
  const css = (c: number): string => `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;
  const each = (put: (x: number, y: number) => void): void =>
    [...text].forEach((char, i) => plot(char, (x, y) => {
      for (let j = 0; j < scale; j++) for (let k = 0; k < scale; k++) put((i * CELL_W + x) * scale + k, (y - 3) * scale + j);
    }));
  for (let d = depth; d > 0; d--) {
    ctx.fillStyle = d === depth ? '#000' : '#3a2018';
    each((x, y) => ctx.fillRect(x + d, y + d, 1, 1));
  }
  each((x, y) => {
    ctx.fillStyle = (x * 7 + y * 13 + ((x * y) % 5)) % 11 === 0 ? '#7a1a08' : css(shades[y]);
    ctx.fillRect(x, y, 1, 1);
  });
  return canvas;
}
