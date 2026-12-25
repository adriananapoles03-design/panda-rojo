import { describe, expect, it } from 'vitest';
import { award, awaited, newPandas, outfit, tint } from './collection';
import { overview, type DayLog } from './cycle';
import { addDays } from './dates';

describe('colección', () => {
  it('los accesorios se turnan y cada tres ciclos cambia la expresión', () => {
    expect([1, 2, 3].map(outfit)).toMatchObject([
      { mood: 'happy', wears: ['flor'] },
      { mood: 'happy', wears: ['bufanda'] },
      { mood: 'happy', wears: ['gorro'] },
    ]);
    expect(outfit(4)).toMatchObject({ mood: 'calm', wears: ['flor'] });
  });

  it('cada 6 ciclos hay un conjunto especial, y el de cada 12 es otro', () => {
    expect(outfit(6)).toMatchObject({ mood: 'happy', wears: ['bufanda', 'flor'], milestone: true });
    expect(outfit(12)).toMatchObject({ mood: 'happy', wears: ['bufanda', 'gorro'], milestone: true });
    expect(outfit(18).wears).toEqual(outfit(6).wears);
    expect([1, 5, 7, 13].some((n) => outfit(n).milestone)).toBe(false);
  });

  /** Lo que se ve de cada uno, menos la expresión, que se nota menos. */
  const look = (n: number) => {
    const { wears, turn, back } = outfit(n);
    return [...wears.map((a) => a + tint(a, turn)), back].join(' ');
  };

  it('los tres primeros y el primer conjunto llevan los colores de siempre', () => {
    const colors = (n: number) => outfit(n).wears.map((a) => tint(a, outfit(n).turn));
    expect([1, 2, 3, 6].map(colors)).toEqual([['#ff9fb0'], ['#3b7d6b'], ['#5a3b8c'], ['#3b7d6b', '#ff9fb0']]);
  });

  it('en los 24 primeros no se repite ninguno', () => {
    expect(new Set(Array.from({ length: 24 }, (_, i) => look(i + 1))).size).toBe(24);
  });

  it('cada ciclo da siempre el suyo: estos no pueden cambiar', () => {
    expect([1, 4, 6, 24].map(look)).toEqual(['flor#ff9fb0 #3b7d6b', 'flor#3b7d6b #5a3b8c', 'bufanda#3b7d6b flor#ff9fb0 #f6b93b', 'bufanda#ff9fb0 gorro#3b7d6b #5a3b8c']);
  });

  it('el fondo nunca es del color de lo que lleva puesto', () => {
    for (let n = 1; n <= 72; n++) {
      const { wears, turn, back } = outfit(n);
      expect(wears.map((a) => tint(a, turn)), `ciclo ${n}`).not.toContain(back);
    }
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

  it('el que quedó pendiente se anuncia al abrir otro día, una vez', () => {
    const care = { pandas: 0, waits: '2026-02-02' };
    expect(awaited(two, care, '2026-02-02')).toEqual({ known: 0 }); // el mismo día, solo al guardar
    expect(awaited(two, care, '2026-02-03')).toEqual({ known: 1, won: 1 });
    expect(awaited(two, { ...care, pandas: 1 }, '2026-02-04')).toEqual({ known: 1 });
    expect(awaited(two, { pandas: 0 }, '2026-02-03').won).toBe(1); // pendiente de una versión anterior
    expect(awaited(two, {}, '2026-02-03')).toEqual({ known: 1 }); // la primera vez no anuncia nada
  });

  it('al abrir tampoco se anuncia si hay algo más importante, en duda o con una pausa', () => {
    const care = { pandas: 0, waits: '2026-02-02' };
    expect(awaited(two, care, '2026-02-03', true)).toEqual({ known: 0 });
    expect(awaited(see(['2026-01-05', '2026-01-19']), care, '2026-02-03')).toEqual({ known: 0 });
    expect(awaited(see(['2026-01-05', '2026-02-02'], [{ from: '2026-01-10', to: '2026-01-20' }]), care, '2026-02-03')).toEqual({ known: 1 });
    expect(awaited(see(['2026-01-05', '2026-02-02'], [{ from: '2026-02-03' }]), care, '2026-02-03')).toEqual({ known: 1 });
  });

  it('si quedaron varios, se dice una vez, con cuántos', () => {
    const three = see(['2026-01-05', '2026-02-02', '2026-03-02']);
    expect(awaited(three, { pandas: 0, waits: '2026-03-02' }, '2026-03-03')).toEqual({ known: 2, won: 2 });
    expect(newPandas(2)).toBe('¡2 panditos nuevos!');
    expect(newPandas(1)).toBe('¡Un pandito nuevo!');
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
