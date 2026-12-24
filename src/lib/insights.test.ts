import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { pearson, sleepPainInsight } from './insights';
import type { DayLog } from './cycle';

const mk = (date: string, extra: Partial<DayLog>): DayLog => ({ date, flow: 'none', symptoms: [], updatedAt: 0, ...extra });

describe('pearson', () => {
  it('detecta correlación perfecta positiva y negativa', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 10);
    expect(pearson([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1, 10);
  });
  it('no inventa correlación sin variación', () => {
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
  });
});

describe('sleepPainInsight', () => {
  /** `n` días seguidos con el sueño y el dolor que den las funciones. */
  const days = (n: number, sleep: (i: number) => number, pain: (i: number) => number, step = 1) =>
    Array.from({ length: n }, (_, i) => mk(addDays('2026-02-01', i * step), { sleepHours: sleep(i), pain: pain(i) }));
  // Sin parecido entre días seguidos: 5, 8, 6, 9, 7…
  const jumpy = (i: number) => 5 + ((i * 3) % 5);

  // Con 10 días y |r| ≥ 0,3, el 39 % de los datos al azar daba una relación (docs/rigor.md).
  it('no informa con menos de 30 días', () => {
    expect(sleepPainInsight(days(29, jumpy, (i) => 10 - jumpy(i)))).toBeNull();
    expect(sleepPainInsight(days(30, jumpy, (i) => 10 - jumpy(i)))).not.toBeNull();
  });

  it('cuenta la dirección con palabras, sin coeficientes ni «fuerte»', () => {
    expect(sleepPainInsight(days(30, jumpy, (i) => 10 - jumpy(i)))).toBe(
      'Los días con más horas de sueño anotaste menos dolor. Basado en 30 días.',
    );
    expect(sleepPainInsight(days(30, jumpy, (i) => jumpy(i) - 4))).toBe(
      'Los días con más horas de sueño anotaste más dolor. Basado en 30 días.',
    );
  });

  it('sin una relación clara, calla', () => {
    expect(sleepPainInsight(days(30, jumpy, (i) => i % 2))).toBeNull();
  });

  it('una relación pequeña no se afirma, aunque sea estable en muchos días', () => {
    // Los dos valores coinciden en 6 de cada 10 días (r = 0,2) o en 7 (r = 0,4), en días que no se siguen.
    const agree = (tenths: number) =>
      days(400, (i) => 6 + (i % 2), (i) => 3 + ((i >> 1) % 10 < tenths ? i % 2 : 1 - (i % 2)), 20);
    const r = (logs: DayLog[]) => pearson(logs.map((l) => l.sleepHours!), logs.map((l) => l.pain!))!;
    expect(r(agree(6))).toBeCloseTo(0.2, 5);
    expect(Math.atanh(r(agree(6)))).toBeGreaterThan(1.96 / Math.sqrt(400 - 3)); // el intervalo no incluye el 0
    expect(sleepPainInsight(agree(6))).toBeNull();
    expect(sleepPainInsight(agree(7))).toContain('más dolor');
  });

  it('dos rachas no bastan: los días seguidos se parecen y valen por menos', () => {
    // Una temporada durmiendo más y con más dolor es un suceso, no 40 datos.
    const slow = (i: number) => (i < 20 ? 0 : 2);
    const logs = days(40, (i) => 6 + slow(i) + (i % 3) * 0.5, (i) => 3 + slow(i) + ((i * 2) % 5) * 1.2);
    const r = pearson(logs.map((l) => l.sleepHours!), logs.map((l) => l.pain!))!;
    expect(Math.atanh(r)).toBeGreaterThan(1.96 / Math.sqrt(40 - 3)); // contando 40 días sueltos, pasaría
    expect(sleepPainInsight(logs)).toBeNull();
    // Los mismos valores en días que no se siguen sí cuentan enteros.
    expect(sleepPainInsight(logs.map((l, i) => ({ ...l, date: addDays('2026-02-01', i * 2) })))).toContain('más dolor');
  });
});
