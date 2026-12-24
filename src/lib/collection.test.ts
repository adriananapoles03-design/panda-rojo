import { describe, expect, it } from 'vitest';
import { award, outfit } from './collection';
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
  const see = (starts: string[], pauses: { from: string; to?: string }[] = []) => overview(starts.flatMap(bleed), pauses, '2026-04-01');
  const two = see(['2026-01-05', '2026-02-02']);

  it('es el del ciclo que acaba de completarse', () => {
    expect(award(0, see(['2026-01-05']), '2026-01-05', 0)).toEqual({ known: 0 });
    expect(award(0, two, '2026-02-02', 0)).toEqual({ known: 1, won: 1 });
    expect(award(1, see(['2026-01-05', '2026-02-02', '2026-03-02']), '2026-03-02', 1)).toEqual({ known: 2, won: 2 });
  });

  it('solo se enseña una vez, aunque se borre la regla y se vuelva a anotar', () => {
    expect(award(1, two, '2026-02-03', 1)).toEqual({ known: 1 });
    expect(award(0, two, '2026-02-02', 1)).toEqual({ known: 1 });
    expect(award(0, two, '2026-02-02', 5)).toEqual({ known: 5 });
  });

  it('si cambiar otro día parte un ciclo en dos, no se anuncia', () => {
    expect(award(0, two, '2026-01-20', 0)).toEqual({ known: 1 });
  });

  it('si la app duda de que sea una regla calla, y no lo da por conocido', () => {
    const doubt = see(['2026-01-05', '2026-01-19']);
    expect(award(0, doubt, '2026-01-19', 0)).toEqual({ known: 0 });
    expect(award(1, doubt, '2026-01-20', 0)).toEqual({ known: 0 });
    // Tampoco mientras el titular lo pregunta: ese ciclo aún no está entre los completos.
    const asking = overview([...bleed('2026-01-05'), ...bleed('2026-02-02'), bleed('2026-02-16')[0]], [], '2026-02-16');
    expect(award(1, asking, '2026-02-16', 1)).toEqual({ known: 1 });
    expect(award(1, asking, '2026-02-16', 0)).toEqual({ known: 0 }); // uno pendiente de antes espera a otro día
    // Resuelta la duda, sale al guardar otro día.
    const sure = overview(bleed('2026-01-05').concat(bleed('2026-01-19').map((l, i) => (i ? l : { ...l, period: true }))), [], '2026-04-01');
    expect(award(1, sure, '2026-01-20', 0)).toEqual({ known: 1, won: 1 });
  });

  it('si la franja está ocupada, espera al siguiente guardado', () => {
    expect(award(0, two, '2026-02-02', 0, true)).toEqual({ known: 0 });
    expect(award(1, two, '2026-02-03', 0)).toEqual({ known: 1, won: 1 });
  });

  it('no se celebra si la regla empieza o termina un ciclo que toca una pausa, siga o haya terminado', () => {
    const starts = ['2026-01-05', '2026-02-02'];
    const pauses = [
      { from: '2026-02-01' },
      { from: '2026-01-10', to: '2026-01-20' }, // la tocó el ciclo que termina
      { from: '2026-01-10', to: '2026-02-02' }, // se quitó ese mismo día
      { from: '2026-02-10', to: '2026-02-12' }, // la toca el que empieza
    ];
    for (const pause of pauses) expect(award(0, see(starts, [pause]), '2026-02-02', 0), JSON.stringify(pause)).toEqual({ known: 1 });
    expect(award(0, see(starts, [{ from: '2025-11-01', to: '2025-12-01' }]), '2026-02-02', 0).won).toBe(1);
  });
});
