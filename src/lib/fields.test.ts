import { describe, expect, it } from 'vitest';
import { clampSleep, stepSleep, toggle } from './fields';

describe('toggle', () => {
  it('elige la opción tocada y, si ya estaba elegida, la quita', () => {
    expect(toggle(undefined, 3)).toBe(3);
    expect(toggle(3, 4)).toBe(4);
    expect(toggle(3, 3)).toBeUndefined();
  });
});

describe('horas de sueño', () => {
  it('vacío, el primer toque pone 8 en los dos sentidos', () => {
    expect(stepSleep(undefined, 1)).toBe(8);
    expect(stepSleep(undefined, -1)).toBe(8);
  });

  it('sube y baja de media en media hora', () => {
    expect(stepSleep(8, 1)).toBe(8.5);
    expect(stepSleep(8, -1)).toBe(7.5);
  });

  it('un valor escrito a mano pasa a la media hora más cercana en ese sentido', () => {
    expect(stepSleep(7.3, 1)).toBe(7.5);
    expect(stepSleep(7.3, -1)).toBe(7);
  });

  it('no sale de 0 a 24, tampoco al escribir', () => {
    expect(stepSleep(0, -1)).toBe(0);
    expect(stepSleep(24, 1)).toBe(24);
    expect(clampSleep(30)).toBe(24);
    expect(clampSleep(-2)).toBe(0);
    expect(clampSleep(7.25)).toBe(7.25);
  });
});
