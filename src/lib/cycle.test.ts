import { describe, expect, it } from 'vitest';
import { addDays, diffDays, toISO, parseISO } from './dates';
import {
  cycleLengths,
  periodLength,
  periodStarts,
  phaseFor,
  predictNext,
  stdDev,
  untilToday,
  variationText,
  type DayLog,
} from './cycle';

/** Genera registros de sangrado de `days` días desde `start`. */
function bleed(start: string, days: number, flow: DayLog['flow'] = 'medium'): DayLog[] {
  return Array.from({ length: days }, (_, i) => ({
    date: addDays(start, i),
    flow,
    symptoms: [],
    updatedAt: 0,
  }));
}

describe('fechas', () => {
  it('suma y resta días sin errores de zona horaria', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); // año bisiesto
  });

  it('calcula diferencias en días completos', () => {
    expect(diffDays('2026-01-01', '2026-01-29')).toBe(28);
    expect(diffDays('2026-03-08', '2026-03-09')).toBe(1); // cambio de horario
  });

  it('ida y vuelta con Date conserva la fecha', () => {
    expect(toISO(parseISO('2026-12-31'))).toBe('2026-12-31');
  });
});

describe('periodStarts', () => {
  it('detecta el inicio de cada periodo', () => {
    const logs = [...bleed('2026-01-05', 5), ...bleed('2026-02-02', 4)];
    expect(periodStarts(logs)).toEqual(['2026-01-05', '2026-02-02']);
  });

  it('no cuenta manchados separados por pocos días como nuevo ciclo', () => {
    const logs = [
      ...bleed('2026-01-05', 4),
      ...bleed('2026-01-08', 1, 'spotting'), // día 4 con manchado, un día después
    ];
    expect(periodStarts(logs)).toEqual(['2026-01-05']);
  });

  it('ignora días sin sangrado', () => {
    const logs: DayLog[] = [{ date: '2026-01-01', flow: 'none', symptoms: [], updatedAt: 0 }];
    expect(periodStarts(logs)).toEqual([]);
  });
});

describe('periodLength y cycleLengths', () => {
  it('cuenta días seguidos de sangrado', () => {
    const logs = bleed('2026-01-05', 6);
    expect(periodLength(logs, '2026-01-05')).toBe(6);
  });

  it('calcula la duración entre inicios', () => {
    expect(cycleLengths(['2026-01-05', '2026-02-02', '2026-03-02'])).toEqual([28, 28]);
  });
});

describe('estadística', () => {
  it('desviación estándar muestral', () => {
    expect(stdDev([28, 28, 28])).toBe(0);
    expect(stdDev([26, 30])).toBeCloseTo(Math.SQRT2 * 2, 5);
  });
});

describe('predictNext', () => {
  it('sin datos suficientes no predice', () => {
    expect(predictNext(['2026-01-05'])).toBeNull();
  });

  it('con un ciclo da un margen amplio y baja confianza', () => {
    const p = predictNext(['2026-01-05', '2026-02-02']);
    expect(p).not.toBeNull();
    expect(p!.expected).toBe('2026-03-02');
    expect(p!.from).toBe('2026-02-27');
    expect(p!.to).toBe('2026-03-05');
    expect(p!.confidence).toBe('baja');
  });

  it('con ciclos regulares da confianza alta y margen estrecho', () => {
    const starts = ['2025-06-01', '2025-06-29', '2025-07-27', '2025-08-24', '2025-09-21', '2025-10-19', '2025-11-16'];
    const p = predictNext(starts)!;
    expect(p.meanLength).toBe(28);
    expect(p.sd).toBe(0);
    expect(p.confidence).toBe('alta');
    expect(p.from).toBe('2025-12-13'); // margen mínimo de ±1 día
    expect(p.to).toBe('2025-12-15');
  });

  it('usa solo los últimos 6 ciclos', () => {
    const starts = ['2025-01-01', '2025-02-20', '2025-03-01', '2025-03-29', '2025-04-26', '2025-05-24', '2025-06-21', '2025-07-19'];
    const p = predictNext(starts)!;
    expect(p.cyclesUsed).toBe(6);
  });
});

describe('variationText', () => {
  it('cuenta la variación en días enteros', () => {
    expect(variationText([24, 28, 32])).toBe('Tus ciclos suelen variar unos 4 días.');
    expect(variationText([27, 28, 29])).toBe('Tus ciclos suelen variar alrededor de un día.');
    expect(variationText([28, 28, 28])).toBe('Tus ciclos duran casi siempre lo mismo.');
  });

  it('con menos de dos ciclos no dice nada', () => {
    expect(variationText([28])).toBeNull();
    expect(variationText([])).toBeNull();
  });
});

describe('untilToday', () => {
  it('los registros futuros no cuentan para periodos, predicciones ni fases', () => {
    const past = [...bleed('2026-01-05', 5), ...bleed('2026-02-02', 5)];
    const logs = untilToday([...past, ...bleed('2026-02-20', 4)], '2026-02-10');
    expect(logs).toEqual(past);
    const pred = predictNext(periodStarts(logs))!;
    expect(pred).toEqual(predictNext(['2026-01-05', '2026-02-02']));
    expect(phaseFor('2026-02-20', pred, periodLength(logs, pred.lastStart)).phase).not.toBe('menstrual');
  });

  it('el día de hoy sí cuenta', () => {
    expect(untilToday(bleed('2026-02-10', 3), '2026-02-10').map((l) => l.date)).toEqual(['2026-02-10']);
  });
});

describe('phaseFor', () => {
  const starts = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'];
  const pred = predictNext(starts)!; // ciclo medio 28 días, último inicio 30 de marzo

  it('sin predicción no estima fase', () => {
    expect(phaseFor('2026-04-01', null, 5).phase).toBe('sin estimar');
  });

  it('el primer día de sangrado es menstrual y día 1 del ciclo', () => {
    const r = phaseFor('2026-03-30', pred, 5);
    expect(r.phase).toBe('menstrual');
    expect(r.cycleDay).toBe(1);
  });

  it('la ovulación estimada cae 14 días antes del siguiente inicio', () => {
    // ciclo de 28 días: ovulación en el día 14 del ciclo (k = 13)
    const r = phaseFor('2026-04-12', pred, 5);
    expect(r.ovulationDay).toBe('2026-04-12');
    expect(r.phase).toBe('ovulatoria');
    expect(r.fertile).toBe(true);
  });

  it('la fase lútea llega después de la ovulación', () => {
    const r = phaseFor('2026-04-20', pred, 5);
    expect(r.phase).toBe('lútea');
    expect(r.fertile).toBe(false);
  });

  it('días antes del último inicio no se estiman', () => {
    expect(phaseFor('2026-03-01', pred, 5).phase).toBe('sin estimar');
  });

  it('marca retraso cuando pasa el inicio estimado sin sangrado nuevo', () => {
    expect(phaseFor('2026-04-27', pred, 5).late).toBe(false); // día del inicio estimado
    expect(phaseFor('2026-04-28', pred, 5).late).toBe(true);
  });
});
