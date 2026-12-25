import { describe, expect, it } from 'vitest';
import { isISODate } from './dates';
import { activePause, changePause, endPause, mergePauses, readPauses, restorePause, startPause, touches } from './pause';

describe('pausar y volver', () => {
  it('guarda inicio y fin; el motivo es opcional', () => {
    const on = startPause([], '2026-03-01');
    expect(on).toEqual([{ from: '2026-03-01' }]);
    expect(activePause(on)).toEqual({ from: '2026-03-01' });
    const off = endPause(changePause(on, { reason: 'embarazo' }, '2026-03-05'), '2026-06-01');
    expect(off).toEqual([{ from: '2026-03-01', to: '2026-06-01', reason: 'embarazo' }]);
    expect(activePause(off)).toBeUndefined();
  });

  it('activarla dos veces, por ejemplo en dos ventanas, no crea otra ni pisa la primera', () => {
    const on = [{ from: '2026-03-01', reason: 'otro' as const }];
    expect(startPause(on, '2026-03-09')).toEqual(on);
    expect(endPause(endPause(on, '2026-03-10'), '2026-03-12')).toEqual([{ ...on[0], to: '2026-03-10' }]);
  });

  it('un toque sin querer no deja rastro: encender y apagar el mismo día, o al revés', () => {
    expect(endPause(startPause([], '2026-03-01'), '2026-03-01')).toEqual([]);
    const on = [{ from: '2026-01-01', reason: 'perimenopausia' as const }];
    expect(startPause(endPause(on, '2026-03-01'), '2026-03-01')).toEqual(on);
  });

  it('el inicio se puede adelantar, pero no al futuro ni encima de otra pausa', () => {
    const all = [{ from: '2025-01-01', to: '2025-06-01' }, { from: '2026-03-01' }];
    expect(changePause(all, { from: '2026-01-15' }, '2026-03-02')[1].from).toBe('2026-01-15');
    for (const from of ['2026-03-03', '2025-05-01', '', '0002-01-01']) expect(changePause(all, { from }, '2026-03-02')).toEqual(all);
    expect(changePause([{ from: '2026-03-01', reason: 'otro' }], { reason: undefined }, '2026-03-02')).toEqual([{ from: '2026-03-01' }]);
  });

  it('una fecha que no existe no vale', () => {
    for (const day of ['2026-02-31', '2026-13-01', '2025-02-29']) expect(isISODate(day)).toBe(false);
    expect(isISODate('2028-02-29')).toBe(true);
    expect(readPauses([{ from: '2026-02-31' }])).toEqual([]);
  });

  it('devolver una quitada no pisa otra más nueva', () => {
    const old = { from: '2026-01-01', to: '2026-02-01' };
    expect(restorePause([{ from: '2026-03-01' }], old)).toEqual([old, { from: '2026-03-01' }]);
    expect(restorePause([{ from: '2026-01-15' }], old)).toEqual([{ from: '2026-01-15' }]);
  });
});

describe('qué ciclos toca', () => {
  const pause = [{ from: '2026-03-01', to: '2026-04-01' }];
  it('los que comparten algún día; el día en que se vuelve ya no cuenta', () => {
    expect(touches(pause, '2026-02-01', '2026-03-01')).toBe(false);
    expect(touches(pause, '2026-02-02', '2026-03-02')).toBe(true);
    expect(touches(pause, '2026-03-31', '2026-04-28')).toBe(true);
    expect(touches(pause, '2026-04-01')).toBe(false);
    expect(touches([{ from: '2026-03-01' }], '2026-02-10')).toBe(true);
  });
});

describe('copia y datos dañados', () => {
  it('de lo dañado conserva lo que se entiende', () => {
    expect(readPauses(undefined)).toEqual([]);
    expect(readPauses([{ from: 'x' }, null, { from: '2026-01-01', reason: 'inventado' }, { from: '2026-02-01', to: '2026-01-01' }, { from: '2026-01-02' }])).toEqual([
      { from: '2026-01-02' },
    ]);
  });

  it('en un móvil nuevo entran todas; una copia vieja no reactiva una pausa que ya terminó ni quita la que se retomó', () => {
    const open = [{ from: '2026-01-01' }];
    const closed = [{ from: '2026-01-01', to: '2026-03-01' }];
    expect(mergePauses([], closed)).toEqual(closed);
    expect(mergePauses(closed, open)).toEqual(closed);
    expect(mergePauses(open, closed)).toEqual(open);
    expect(mergePauses([{ from: '2026-01-05' }], open)).toEqual([{ from: '2026-01-05' }]);
    expect(mergePauses([{ from: '2026-05-01' }], closed)).toEqual([...closed, { from: '2026-05-01' }]);
  });

  it('nunca quedan dos pausas abiertas', () => {
    expect(mergePauses([{ from: '2026-05-01' }], [{ from: '2026-01-01' }])).toEqual([{ from: '2026-05-01' }]);
  });
});
