import { describe, expect, it } from 'vitest';
import { isEcho, isOutside } from './taps';

describe('segundo toque de un doble toque', () => {
  const first = { x: 100, y: 200, at: 1000 };
  it('es el que llega enseguida y al mismo sitio', () => {
    expect(isEcho(first, { x: 104, y: 190, at: 1180 })).toBe(true);
  });
  it('uno en otra parte es a propósito, aunque llegue enseguida', () => {
    expect(isEcho(first, { x: 100, y: 260, at: 1100 })).toBe(false);
  });
  it('uno más tarde, también', () => {
    expect(isEcho(first, { x: 100, y: 200, at: 1401 })).toBe(false);
  });
});

describe('toque fuera de la hoja', () => {
  const box = { left: 14, top: 300, right: 376, bottom: 830 };
  it('en el fondo, por cualquier lado', () => {
    for (const [x, y] of [[195, 20], [5, 500], [385, 500], [195, 840]]) expect(isOutside(box, x, y)).toBe(true);
  });
  it('ni dentro ni en el borde', () => {
    expect(isOutside(box, 195, 500)).toBe(false);
    expect(isOutside(box, 14, 300)).toBe(false);
  });
});
