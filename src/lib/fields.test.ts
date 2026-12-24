import { describe, expect, it } from 'vitest';
import type { DayLog } from './cycle';
import { parseSleep, showSleep, stepSleep, toggle, usualSleep } from './fields';

describe('toggle', () => {
  it('elige la opción tocada y, si ya estaba elegida, la quita', () => {
    expect(toggle(undefined, 3)).toBe(3);
    expect(toggle(3, 4)).toBe(4);
    expect(toggle(3, 3)).toBeUndefined();
  });
});

describe('horas de sueño', () => {
  it('vacío, el primer toque pone lo de siempre en los dos sentidos', () => {
    expect(stepSleep(undefined, 1, 6.5)).toBe(6.5);
    expect(stepSleep(undefined, -1, 6.5)).toBe(6.5);
    expect(stepSleep(6.5, -1, 6.5)).toBe(6);
  });

  it('lo de siempre es la mediana de las noches de los últimos 30 días, a medias horas; sin ninguna, 8', () => {
    const night = (date: string, sleepHours?: number): DayLog => ({ date, sleepHours, symptoms: [], updatedAt: 0 });
    const today = '2026-12-24';
    expect(usualSleep([], today)).toBe(8);
    expect(usualSleep([night('2026-12-20')], today)).toBe(8);
    expect(usualSleep([night('2026-12-20', 6), night('2026-12-21', 5), night('2026-12-22', 11)], today)).toBe(6);
    expect(usualSleep([night('2026-12-20', 6), night('2026-12-21', 6.5)], today)).toBe(6.5); // 6,25
    expect(usualSleep([night('2026-11-24', 5), night('2026-12-25', 5)], today)).toBe(8); // antigua y futura
    expect(usualSleep([night('2026-11-25', 5)], today)).toBe(5);
  });

  it('sube y baja de media en media hora', () => {
    expect(stepSleep(8, 1)).toBe(8.5);
    expect(stepSleep(8, -1)).toBe(7.5);
  });

  it('un valor escrito a mano pasa a la media hora más cercana en ese sentido', () => {
    expect(stepSleep(7.3, 1)).toBe(7.5);
    expect(stepSleep(7.3, -1)).toBe(7);
  });

  it('los botones no salen de 0 a 24', () => {
    expect(stepSleep(0, -1)).toBe(0);
    expect(stepSleep(24, 1)).toBe(24);
  });

  it('al escribir acepta coma y punto, también a medias', () => {
    expect(parseSleep('7,5')).toBe(7.5);
    expect(parseSleep('7.5')).toBe(7.5);
    expect(parseSleep('7,')).toBe(7);
    expect(parseSleep('7.')).toBe(7);
    expect(parseSleep('07')).toBe(7);
    expect(parseSleep('0')).toBe(0);
    expect(parseSleep('24')).toBe(24);
  });

  it('vacío es sin anotar', () => {
    expect(parseSleep('')).toBeUndefined();
    expect(parseSleep(' ')).toBeUndefined();
  });

  it('lo que no es una hora válida se rechaza, no se recorta', () => {
    for (const text of ['25', '75', '24,5', '-2', ',', 'siete', '7,5,', '1e1', '7,555']) expect(parseSleep(text)).toBeNull();
  });

  it('se muestra con coma y sin ceros de más', () => {
    expect(showSleep(parseSleep('07') as number)).toBe('7');
    expect(showSleep(7.5)).toBe('7,5');
    expect(showSleep(undefined)).toBe('');
  });
});
