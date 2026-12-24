import { describe, expect, it } from 'vitest';
import { echoFilter, isEcho, isOutside } from './taps';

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

describe('qué se hace con cada parte de un segundo toque', () => {
  const at = (type: string, ms: number, more = {}) => ({ type, x: 100, y: 200, at: 1000 + ms, detail: 1, slider: false, ...more });
  const run = (...events: ReturnType<typeof at>[]) => events.map(echoFilter({ x: 100, y: 200, at: 1000 }));

  it('no llega a nada, pero deja que deslizar mueva la página', () => {
    expect(run(at('pointerdown', 100), at('touchstart', 100), at('pointerup', 150), at('mousedown', 160), at('click', 160))).toEqual(['cancel', 'stop', 'cancel', 'cancel', 'cancel']);
  });
  it('sobre el control de dolor se anula entero: cambia al apoyar el dedo', () => {
    expect(run(at('pointerdown', 100, { slider: true }), at('touchstart', 100, { slider: true }))).toEqual(['cancel', 'cancel']);
  });
  it('cuenta cuándo se apoyó el dedo, no cuándo se levantó', () => {
    expect(run(at('pointerdown', 380), at('click', 470))).toEqual(['cancel', 'cancel']);
    expect(run(at('pointerdown', 100), at('click', 150), at('pointerdown', 500), at('click', 550))).toEqual(['cancel', 'cancel', 'pass', 'pass']);
  });
  it('un toque en otra parte y el teclado pasan', () => {
    expect(run(at('pointerdown', 100, { y: 400 }), at('click', 150, { y: 400 }))).toEqual(['pass', 'pass']);
    expect(run(at('pointerdown', 100), at('click', 150, { detail: 0 }))).toEqual(['cancel', 'pass']);
  });
});
