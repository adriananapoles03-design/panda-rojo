import { describe, expect, it } from 'vitest';
import { allMedications, medicationPainInsight, pearson, sleepPainInsight } from './insights';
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
  it('no informa con menos de 10 pares', () => {
    const logs = Array.from({ length: 5 }, (_, i) => mk(`2026-01-0${i + 1}`, { sleepHours: 6 + i, pain: i }));
    expect(sleepPainInsight(logs)).toBeNull();
  });
  it('describe la dirección cuando hay datos suficientes', () => {
    const logs = Array.from({ length: 12 }, (_, i) => mk(`2026-02-${String(i + 1).padStart(2, '0')}`, { sleepHours: 4 + i * 0.5, pain: 8 - i * 0.5 }));
    const ins = sleepPainInsight(logs)!;
    expect(ins.n).toBe(12);
    expect(ins.text).toContain('menos dolor con más horas de sueño');
  });
  it('lo cuenta con palabras, sin coeficientes', () => {
    const day = (i: number, pain: number) => mk(`2026-02-${String(i + 1).padStart(2, '0')}`, { sleepHours: 4 + i, pain });
    const clear = Array.from({ length: 12 }, (_, i) => day(i, i / 2));
    const none = Array.from({ length: 12 }, (_, i) => day(i, i % 2));
    expect(sleepPainInsight(clear)!.text).toBe('Relación fuerte: más dolor con más horas de sueño. Basado en 12 días.');
    expect(sleepPainInsight(none)!.text).toBe('Sin relación clara entre el sueño y el dolor. Basado en 12 días.');
  });
});

describe('medicationPainInsight', () => {
  it('compara dolor con y sin medicamento', () => {
    const logs = [
      ...[1, 2, 3].map((i) => mk(`2026-03-0${i}`, { pain: 2, medication: ['ibuprofeno'] })),
      ...[4, 5, 6].map((i) => mk(`2026-03-0${i}`, { pain: 6 })),
    ];
    const ins = medicationPainInsight(logs, 'ibuprofeno')!;
    expect(ins.text).toContain('2,0');
    expect(ins.text).toContain('6,0');
  });
  it('no informa con grupos pequeños', () => {
    expect(medicationPainInsight([mk('2026-03-01', { pain: 2, medication: ['x'] })], 'x')).toBeNull();
  });
  it('lista medicamentos sin repetir', () => {
    expect(allMedications([mk('2026-01-01', { medication: ['b', 'a'] }), mk('2026-01-02', { medication: ['a'] })])).toEqual(['a', 'b']);
  });
});
