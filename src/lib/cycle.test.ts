import { describe, expect, it } from 'vitest';
import { addDays, diffDays, toISO, parseISO } from './dates';
import {
  cycleLengths,
  periodLength,
  pastNote,
  periodStarts,
  phaseFor,
  phaseOn,
  plural,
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

describe('phaseOn', () => {
  /** Fase de un día con los inicios dados, cada uno con `days` días de sangrado. */
  const at = (date: string, inicios: string[], days = 5, extra: DayLog[] = []) => {
    const logs = [...inicios.flatMap((s) => bleed(s, days)), ...extra];
    const starts = periodStarts(logs);
    return phaseOn(date, logs, starts, predictNext(starts));
  };
  // Ciclos cerrados de 28 y 34 días; el actual empieza el 8 de marzo.
  const inicios = ['2026-01-05', '2026-02-02', '2026-03-08'];

  it('un día pasado usa el ciclo al que pertenece', () => {
    expect(at('2026-01-07', inicios)).toMatchObject({ phase: 'menstrual', cycleDay: 3, length: 28 });
    expect(at('2026-01-12', inicios)).toMatchObject({ phase: 'folicular', cycleDay: 8 });
    expect(at('2026-01-18', inicios)).toMatchObject({ phase: 'ovulatoria', cycleDay: 14 });
    expect(at('2026-01-25', inicios)).toMatchObject({ phase: 'lútea', cycleDay: 21 });
  });

  it('un ciclo cerrado usa su duración real, no la media', () => {
    // La media es 31; con 34 días la ovulación se estima en el día 20.
    expect(at('2026-02-18', inicios)).toMatchObject({ phase: 'folicular', cycleDay: 17 });
    expect(at('2026-02-21', inicios)).toMatchObject({ phase: 'ovulatoria', cycleDay: 20 });
  });

  it('los bordes entre ciclos no se mezclan', () => {
    expect(at('2026-02-01', inicios)).toMatchObject({ phase: 'lútea', cycleDay: 28, length: 28 });
    expect(at('2026-02-02', inicios)).toMatchObject({ phase: 'menstrual', cycleDay: 1, length: 34 });
    expect(at('2026-03-07', inicios)).toMatchObject({ phase: 'lútea', cycleDay: 34, length: 34 });
  });

  it('antes del primer inicio no se estima', () => {
    expect(at('2026-01-04', inicios)).toMatchObject({ phase: 'sin estimar', cycleDay: null });
  });

  it('en ciclos cerrados no hay retraso ni ventana fértil', () => {
    for (let i = 0; i < 62; i++) {
      expect(at(addDays('2026-01-05', i), inicios)).toMatchObject({ late: false, fertile: false });
    }
  });

  it('la menstruación dura lo que duró, también con un día suelto sin sangrado', () => {
    expect(at('2026-01-12', inicios, 8).phase).toBe('menstrual');
    expect(at('2026-01-13', inicios, 8).phase).toBe('folicular');
    const extra = bleed('2026-01-11', 1, 'spotting');
    expect(at('2026-01-10', inicios, 5, extra).phase).toBe('menstrual');
    expect(at('2026-01-11', inicios, 5, extra).phase).toBe('menstrual');
    expect(at('2026-01-12', inicios, 5, extra).phase).toBe('folicular');
  });

  it('fuera de 21 a 35 días solo se sabe la menstruación', () => {
    for (const length of [12, 20, 36, 90]) {
      const starts = ['2026-01-05', addDays('2026-01-05', length)];
      expect(at('2026-01-06', starts)).toMatchObject({ phase: 'menstrual', cycleDay: 2 });
      expect(at('2026-01-14', starts)).toMatchObject({ phase: 'sin estimar', cycleDay: 10, length });
    }
    for (const length of [21, 35]) {
      const starts = ['2026-01-05', addDays('2026-01-05', length)];
      expect(at(addDays('2026-01-05', length - 15), starts).phase).toBe('ovulatoria');
      expect(at(addDays('2026-01-05', length - 1), starts).phase).toBe('lútea');
    }
  });

  it('el ciclo actual se estima igual que antes', () => {
    const logs = inicios.flatMap((s) => bleed(s, 5));
    const pred = predictNext(inicios)!;
    for (let i = 0; i < 80; i++) {
      const date = addDays('2026-03-08', i);
      expect(phaseOn(date, logs, inicios, pred)).toEqual(phaseFor(date, pred, 5));
    }
  });

  it('con un solo inicio, o ninguno, no se estima', () => {
    expect(at('2026-01-06', ['2026-01-05']).phase).toBe('sin estimar');
    expect(at('2026-01-06', []).phase).toBe('sin estimar');
  });

  it('los cambios de hora no mueven el día del ciclo', () => {
    // Europa cambia el 29 de marzo y el 25 de octubre de 2026; Chile, el 5 de abril y el 6 de septiembre.
    expect(at('2026-04-10', ['2026-03-16', '2026-04-13'])).toMatchObject({ cycleDay: 26, length: 28 });
    expect(at('2026-11-08', ['2026-10-12', '2026-11-09'])).toMatchObject({ cycleDay: 28, length: 28 });
    expect(at('2026-09-07', ['2026-08-24', '2026-09-21'])).toMatchObject({ cycleDay: 15, length: 28 });
  });
});

describe('días de menstruación', () => {
  const days = (...ns: number[]) => ns.flatMap((n) => bleed(addDays('2026-01-05', n - 1), 1));
  const next = bleed('2026-02-02', 5); // cierra el ciclo a los 28 días
  /** Días de la tabla y último día con fase menstrual, con el ciclo abierto o cerrado. */
  const both = (ns: number[], closed: boolean) => {
    const before = closed ? [] : bleed('2025-12-08', 5);
    const logs = [...before, ...days(...ns), ...(closed ? next : [])];
    const starts = periodStarts(logs);
    const phases = Array.from({ length: 12 }, (_, i) => phaseOn(addDays('2026-01-05', i), logs, starts, predictNext(starts)).phase);
    return [periodLength(logs, '2026-01-05'), phases.lastIndexOf('menstrual') + 1, phases.filter((p) => p === 'menstrual').length];
  };

  it('un día suelto sin sangrado no la corta, ni en la tabla ni en la fase', () => {
    expect(both([1, 2, 3, 4, 5, 7], true)).toEqual([7, 7, 7]);
    expect(both([1, 2, 3, 4, 5, 7], false)).toEqual([7, 7, 7]);
  });

  it('dos días sin sangrado la terminan, y lo siguiente es otro inicio', () => {
    const logs = days(1, 2, 3, 4, 5, 8);
    expect(periodLength(logs, '2026-01-05')).toBe(5);
    expect(periodStarts(logs)).toEqual(['2026-01-05', '2026-01-12']);
  });

  it('un manchado a mitad de ciclo no la alarga', () => {
    expect(periodLength(days(1, 2, 3, 4, 5, 14), '2026-01-05')).toBe(5);
    expect(both([1, 2, 3, 4, 5, 14], true)).toEqual([5, 5, 5]);
  });

  it('entre un inicio y el siguiente, todo el sangrado cae dentro de la menstruación', () => {
    // Todas las combinaciones de 10 días: periodStarts y periodLength agrupan igual.
    for (let mask = 1; mask < 1024; mask++) {
      const logs = days(...Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => mask & (1 << (n - 1))));
      const grouped = periodStarts(logs).flatMap((s) => {
        const end = addDays(s, periodLength(logs, s));
        return logs.filter((l) => l.date >= s && l.date < end);
      });
      expect(grouped).toEqual(logs);
    }
  });
});

describe('ciclo actual con una media fuera de 21 a 35 días', () => {
  it.each([11, 20, 36, 60])('con %i días de media solo nombra la menstruación', (length) => {
    const starts = ['2026-01-05', addDays('2026-01-05', length)];
    const pred = predictNext(starts)!;
    expect(pred.expected).toBe(addDays(starts[1], length));
    for (let i = 0; i < length; i++) {
      expect(phaseFor(addDays(starts[1], i), pred, 3)).toMatchObject({
        phase: i < 3 ? 'menstrual' : 'sin estimar',
        cycleDay: i + 1,
        fertile: false,
        ovulationDay: null,
      });
    }
  });

  it.each([21, 35])('con %i días sí estima', (length) => {
    const starts = ['2026-01-05', addDays('2026-01-05', length)];
    expect(phaseFor(addDays(starts[1], length - 15), predictNext(starts), 3)).toMatchObject({ phase: 'ovulatoria', fertile: true });
  });
});

describe('plural', () => {
  it('distingue uno de varios', () => {
    expect(plural(1, 'día')).toBe('1 día');
    expect(plural(5, 'ciclo')).toBe('5 ciclos');
  });
});

describe('pastNote', () => {
  const day = { phase: 'lútea', cycleDay: 20, fertile: false, ovulationDay: null, late: false } as const;

  it('cuenta lo que duró un ciclo cerrado y por qué no se estima', () => {
    expect(pastNote({ ...day, length: 28 })).toBe('Este ciclo duró 28 días.');
    expect(pastNote({ ...day, phase: 'sin estimar', length: 50 })).toBe(
      'Este ciclo duró 50 días. Fuera de 21 a 35 prefiero no estimar la ovulación.',
    );
  });

  it('antes del primer periodo lo explica, y en el ciclo actual no añade nada', () => {
    expect(pastNote({ ...day, phase: 'sin estimar', cycleDay: null })).toBe('Es anterior a tu primer periodo anotado.');
    expect(pastNote(day)).toBeNull();
  });
});
