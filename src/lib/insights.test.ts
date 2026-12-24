import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { allMedications, medicationFact, pearson, sleepPainInsight } from './insights';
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
    expect(sleepPainInsight(days(30, jumpy, (i) => 10 - jumpy(i)))!.text).toBe(
      'Los días con más horas de sueño anotaste menos dolor. Basado en 30 días.',
    );
    expect(sleepPainInsight(days(30, jumpy, (i) => jumpy(i) - 4))!.text).toBe(
      'Los días con más horas de sueño anotaste más dolor. Basado en 30 días.',
    );
  });

  it('sin una relación clara, lo dice', () => {
    expect(sleepPainInsight(days(30, jumpy, (i) => i % 2))!.text).toBe(
      'Sin relación clara entre el sueño y el dolor. Basado en 30 días.',
    );
  });

  it('una relación pequeña no se afirma, aunque sea estable en muchos días', () => {
    // Los dos valores coinciden en 6 de cada 10 días (r = 0,2) o en 7 (r = 0,4), en días que no se siguen.
    const agree = (tenths: number) =>
      days(400, (i) => 6 + (i % 2), (i) => 3 + ((i >> 1) % 10 < tenths ? i % 2 : 1 - (i % 2)), 20);
    const r = (logs: DayLog[]) => pearson(logs.map((l) => l.sleepHours!), logs.map((l) => l.pain!))!;
    expect(r(agree(6))).toBeCloseTo(0.2, 5);
    expect(Math.atanh(r(agree(6)))).toBeGreaterThan(1.96 / Math.sqrt(400 - 3)); // el intervalo no incluye el 0
    expect(sleepPainInsight(agree(6))!.text).toContain('Sin relación clara');
    expect(sleepPainInsight(agree(7))!.text).toContain('más dolor');
  });

  it('dos rachas no bastan: los días seguidos se parecen y valen por menos', () => {
    // Una temporada durmiendo más y con más dolor es un suceso, no 40 datos.
    const slow = (i: number) => (i < 20 ? 0 : 2);
    const logs = days(40, (i) => 6 + slow(i) + (i % 3) * 0.5, (i) => 3 + slow(i) + ((i * 2) % 5) * 1.2);
    const r = pearson(logs.map((l) => l.sleepHours!), logs.map((l) => l.pain!))!;
    expect(Math.atanh(r)).toBeGreaterThan(1.96 / Math.sqrt(40 - 3)); // contando 40 días sueltos, pasaría
    expect(sleepPainInsight(logs)!.text).toContain('Sin relación clara');
    // Los mismos valores en días que no se siguen sí cuentan enteros.
    expect(sleepPainInsight(logs.map((l, i) => ({ ...l, date: addDays('2026-02-01', i * 2) })))!.text).toContain('más dolor');
  });
});

describe('medicationFact', () => {
  const taken = (n: number, pain?: number) => Array.from({ length: n }, (_, i) => mk(addDays('2026-03-01', i), { pain, medication: ['ibuprofeno'] }));

  // Comparar con los días sin tomarlo hacía parecer que el fármaco empeora el dolor: se toma porque duele.
  it('cuenta hechos y no compara con los días sin medicación', () => {
    const logs = [...taken(4, 6), mk('2026-04-01', { pain: 1 }), mk('2026-04-02', { pain: 1 }), mk('2026-04-03', { pain: 1 })];
    expect(medicationFact(logs, 'ibuprofeno')).toEqual({ text: 'Tomaste ibuprofeno 4 días; dolor medio esos días: 6,0.', n: 4 });
  });

  it('dice en cuántos de esos días hay dolor anotado', () => {
    const logs = [...taken(3, 5), ...[1, 2].map((d) => mk(`2026-04-0${d}`, { medication: ['ibuprofeno'] }))];
    expect(medicationFact(logs, 'ibuprofeno')!.text).toBe('Tomaste ibuprofeno 5 días; dolor medio en los 3 con dolor anotado: 5,0.');
  });

  it('no informa con menos de 3 días con dolor anotado', () => {
    expect(medicationFact(taken(2, 5), 'ibuprofeno')).toBeNull();
    expect(medicationFact(taken(8), 'ibuprofeno')).toBeNull();
  });

  it('lista medicamentos sin repetir', () => {
    expect(allMedications([mk('2026-01-01', { medication: ['b', 'a'] }), mk('2026-01-02', { medication: ['a'] })])).toEqual(['a', 'b']);
  });

  it('el mismo medicamento con otra mayúscula o sin acento es uno solo', () => {
    const logs = ['Ácido', 'acido', 'ácido'].map((m, i) => mk(addDays('2026-03-01', i), { pain: 4, medication: [m] }));
    expect(allMedications(logs)).toEqual(['ácido']);
    expect(medicationFact(logs, 'ácido')!.text).toBe('Tomaste ácido 3 días; dolor medio esos días: 4,0.');
  });
});
