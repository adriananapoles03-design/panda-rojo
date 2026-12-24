import { describe, expect, it } from 'vitest';
import { HOME, readPlace, reopen, stepDay, toDay, toTab } from './nav';

const TODAY = '2026-12-24';
const calendar = toTab('calendario', { y: 2026, m: 10 });

describe('navegación', () => {
  it('las pestañas van una encima de Hoy, nunca unas sobre otras', () => {
    expect(toTab('ciclos')).toEqual({ n: 1, tab: 'ciclos' });
    expect(calendar).toEqual({ n: 1, tab: 'calendario', month: { y: 2026, m: 10 } });
    expect(toTab('hoy')).toEqual(HOME);
  });

  it('un día abierto en el calendario vuelve a él, también si es hoy', () => {
    expect(toDay(calendar, '2026-11-03', TODAY)).toEqual({ n: 2, tab: 'hoy', date: '2026-11-03' });
    expect(toDay(calendar, TODAY, TODAY)).toEqual({ n: 2, tab: 'hoy' }); // sin fecha: sigue siendo hoy mañana
  });

  it('desde Hoy, un día suelto vuelve a Hoy y pasar a otro no acumula', () => {
    const day = toDay(HOME, '2026-12-19', TODAY);
    expect(day).toEqual({ n: 1, tab: 'hoy', date: '2026-12-19' });
    expect(toDay(day, '2026-12-20', TODAY).n).toBe(1);
    expect(toDay(toDay(calendar, '2026-11-03', TODAY), '2026-12-20', TODAY).n).toBe(2);
    expect(toDay(day, TODAY, TODAY)).toEqual(HOME);
  });

  it('recargar el mismo día deja donde se estaba, sin la hoja; otro día abre en Hoy y sobra lo que hubiera debajo', () => {
    const day = { ...toDay(calendar, '2026-11-03', TODAY), day: TODAY };
    expect(reopen(day, TODAY)).toEqual({ place: day, extra: 0 });
    expect(reopen({ ...day, n: 3, sheet: true }, TODAY).extra).toBe(1);
    expect(reopen(day, '2026-12-25')).toEqual({ place: HOME, extra: 2 });
    expect(reopen({ ...day, n: 3, sheet: true }, '2026-12-25')).toEqual({ place: HOME, extra: 3 });
    expect(reopen(null, TODAY)).toEqual({ place: HOME, extra: 0 });
  });

  it('lee la entrada tras recargar y, si no la entiende, empieza en Hoy', () => {
    expect(readPlace(calendar)).toEqual(calendar);
    for (const bad of [null, 7, {}, { n: -1, tab: 'hoy' }, { n: 1, tab: 'otra' }, { n: 1, tab: 'hoy', date: 'ayer' }]) expect(readPlace(bad)).toEqual(HOME);
  });
});

describe('día anterior y siguiente', () => {
  it('no apilan: se queda a la misma altura, y al llegar a hoy «Atrás» lleva a donde llevaba', () => {
    const yesterday = stepDay(HOME, '2026-12-23', TODAY);
    expect(yesterday).toEqual({ n: 1, tab: 'hoy', date: '2026-12-23' });
    expect(stepDay(yesterday, '2026-12-22', TODAY).n).toBe(1);
    expect(stepDay(yesterday, TODAY, TODAY)).toEqual(HOME);
    // Abierto desde el calendario, sigue encima de él.
    const day = toDay(calendar, '2026-12-23', TODAY);
    expect(stepDay(day, TODAY, TODAY)).toEqual({ n: 2, tab: 'hoy' });
    expect(stepDay({ n: 2, tab: 'hoy' }, '2026-12-23', TODAY)).toEqual(day);
  });
});
