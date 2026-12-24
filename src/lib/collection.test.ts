import { describe, expect, it } from 'vitest';
import { earned, outfit } from './collection';
import { overview, type DayLog } from './cycle';
import { addDays } from './dates';

describe('colección', () => {
  it('los accesorios se turnan y cada tres ciclos cambia la expresión', () => {
    expect([1, 2, 3].map(outfit)).toEqual([
      { mood: 'happy', wears: ['flor'] },
      { mood: 'happy', wears: ['bufanda'] },
      { mood: 'happy', wears: ['gorro'] },
    ]);
    expect(outfit(4)).toEqual({ mood: 'calm', wears: ['flor'] });
  });

  it('cada 6 ciclos hay un conjunto especial, y el de cada 12 es otro', () => {
    expect(outfit(6)).toEqual({ mood: 'happy', wears: ['bufanda', 'flor'], milestone: true });
    expect(outfit(12)).toEqual({ mood: 'happy', wears: ['bufanda', 'gorro'], milestone: true });
    expect(outfit(18)).toEqual(outfit(6));
    expect([1, 5, 7, 13].some((n) => outfit(n).milestone)).toBe(false);
  });
});

describe('pandito recién ganado', () => {
  const bleed = (start: string): DayLog[] => [0, 1, 2, 3].map((i) => ({ date: addDays(start, i), flow: 'medium', symptoms: [], updatedAt: 0 }));
  const see = (starts: string[], pauses: { from: string }[] = []) => overview(starts.flatMap(bleed), pauses, '2026-04-01');

  it('es el del ciclo que acaba de completarse', () => {
    expect(earned(see(['2026-01-05']), '2026-01-05', 0)).toBeUndefined();
    expect(earned(see(['2026-01-05', '2026-02-02']), '2026-02-02', 0)).toBe(1);
    expect(earned(see(['2026-01-05', '2026-02-02', '2026-03-02']), '2026-03-02', 1)).toBe(2);
  });

  it('solo se enseña una vez: ni al guardar otro día, ni si ya se conocían tantos', () => {
    const view = see(['2026-01-05', '2026-02-02']);
    expect(earned(view, '2026-02-03', 0)).toBeUndefined();
    expect(earned(view, '2026-02-02', 1)).toBeUndefined();
    expect(earned(view, '2026-02-02', 5)).toBeUndefined();
  });

  it('calla si la app duda de que sea una regla, y en pausa', () => {
    expect(earned(see(['2026-01-05', '2026-01-19']), '2026-01-19', 0)).toBeUndefined();
    expect(earned(see(['2026-01-05', '2026-02-02'], [{ from: '2026-02-01' }]), '2026-02-02', 0)).toBeUndefined();
  });
});
