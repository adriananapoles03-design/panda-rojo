import { describe, expect, it } from 'vitest';
import { addDays, diffDays, toISO, parseISO } from './dates';
import {
  basisText,
  counted,
  cycleLengths,
  hasUnnoted,
  isOutside,
  lateNote,
  likelyMissed,
  meanLength,
  median,
  missedText,
  periodLength,
  pastNote,
  periods,
  periodStarts,
  phaseFor,
  phaseName,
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

describe('sangrado sin anotar', () => {
  const pain = (date: string): DayLog => ({ date, pain: 3, symptoms: [], updatedAt: 0 });
  const regular = ['2026-01-05', '2026-02-02', '2026-03-02'].flatMap((s) => bleed(s, 5));

  it('no es sangrado ni mueve ninguna cuenta: vale lo mismo que un día sin registro', () => {
    const logs = [...regular, pain('2026-01-20'), pain('2026-03-10')];
    expect(periods(logs)).toEqual(periods(regular));
    const starts = periodStarts(regular);
    expect(phaseOn('2026-01-20', logs, starts, null)).toEqual(phaseOn('2026-01-20', regular, starts, null));
    expect(isOutside('2026-01-20', logs)).toBe(false);
  });

  it('dentro de una regla se distingue del día sin sangrado', () => {
    const gap = [...bleed('2026-01-05', 2), ...bleed('2026-01-08', 1)]; // falta el día 3
    expect(hasUnnoted(gap, '2026-01-05')).toBe(true);
    expect(hasUnnoted([...gap, pain('2026-01-07')], '2026-01-05')).toBe(true);
    expect(hasUnnoted([...gap, ...bleed('2026-01-07', 1, 'none')], '2026-01-05')).toBe(false);
    expect(hasUnnoted(regular, '2026-02-02')).toBe(false);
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

  // Antes cualquier sangrado abría ciclo. Un manchado es común a mitad de ciclo y no es una regla (docs/rigor.md).
  it('un manchado suelto no abre ciclo', () => {
    const regular = ['2026-01-05', '2026-02-02', '2026-03-02'];
    const logs = regular.flatMap((s) => bleed(s, 5));
    for (const day of ['2026-01-19', '2026-01-30', '2026-02-20']) {
      expect(periodStarts([...logs, ...bleed(day, 1, 'spotting')])).toEqual(regular);
    }
    expect(periodStarts(bleed('2026-01-05', 3, 'spotting'))).toEqual([]);
  });

  it('un manchado pegado a la regla no la adelanta: el día 1 es el primero con sangrado leve o mayor', () => {
    const logs = [...bleed('2026-01-03', 2, 'spotting'), ...bleed('2026-01-05', 4, 'light')];
    expect(periodStarts(logs)).toEqual(['2026-01-05']);
  });

  it('un manchado cuenta como día sin regla para separar', () => {
    const logs = [...bleed('2026-01-05', 12), ...bleed('2026-01-17', 2, 'spotting'), ...bleed('2026-01-19', 3)];
    expect(periodStarts(logs)).toEqual(['2026-01-05', '2026-01-19']);
  });

  // Días contados desde 1. El corte en 7 es decisión nuestra (docs/rigor.md).
  it('un sangrado que vuelve hasta el día 7 es la misma menstruación', () => {
    const logs = [...bleed('2026-01-05', 4), ...bleed('2026-01-11', 1, 'light'), ...bleed('2026-02-02', 4)];
    expect(periods(logs)).toEqual([{ start: '2026-01-05', days: 7 }, { start: '2026-02-02', days: 4 }]);
  });

  it('si vuelve en los días 8 a 10, ni abre ciclo ni alarga la regla', () => {
    for (const day of [8, 9, 10]) {
      const date = addDays('2026-01-05', day - 1);
      const logs = [...bleed('2026-01-05', 4), ...bleed(date, 1, 'light'), ...bleed('2026-02-02', 4)];
      expect(periods(logs)).toEqual([{ start: '2026-01-05', days: 4 }, { start: '2026-02-02', days: 4 }]);
      expect(isOutside(date, logs)).toBe(true);
      expect(phaseOn(date, logs, periodStarts(logs), null)).toMatchObject({ phase: 'folicular', outside: true, cycleDay: day });
      expect(phaseOn('2026-01-06', logs, periodStarts(logs), null)).toMatchObject({ phase: 'menstrual', outside: false });
    }
  });

  it('el episodio entero queda fuera, aunque pase del día 10', () => {
    const logs = [...bleed('2026-01-05', 4), ...bleed('2026-01-12', 6), ...bleed('2026-01-19', 1)]; // días 8 a 13 y 15
    expect(periods(logs)).toEqual([{ start: '2026-01-05', days: 4 }]);
    expect(isOutside('2026-01-17', logs)).toBe(true);
    expect(isOutside('2026-01-19', logs)).toBe(true);
    expect(isOutside('2026-01-18', logs)).toBe(false); // sin sangrado
  });

  it('un episodio fuera no esconde la regla siguiente: basta con dos días sin sangrar', () => {
    const long = [...bleed('2026-01-05', 4), ...bleed('2026-01-12', 14)]; // días 8 a 21
    expect(periodStarts([...long, ...bleed('2026-01-28', 5)])).toEqual(['2026-01-05', '2026-01-28']);
    expect(periodStarts([...long, ...bleed('2026-01-27', 5)])).toEqual(['2026-01-05']); // solo un día sin sangrar
    // Si lo de los días 8 a 12 era la regla de verdad, la siguiente vuelve a contar.
    const real = [...bleed('2026-01-05', 1), ...bleed('2026-01-12', 5), ...bleed('2026-02-09', 5), ...bleed('2026-03-09', 5)];
    expect(periodStarts(real)).toEqual(['2026-01-05', '2026-02-09', '2026-03-09']);
  });

  it('desde el día 11, tras dos sin regla, ya es otro ciclo', () => {
    expect(periodStarts([...bleed('2026-01-05', 4), ...bleed('2026-01-15', 3)])).toEqual(['2026-01-05', '2026-01-15']);
  });

  it('un sangrado que sigue sin pausa, o con un solo día seco, es la misma regla', () => {
    expect(periods(bleed('2026-01-05', 12))).toEqual([{ start: '2026-01-05', days: 12 }]);
    // Regla de 9 días, uno seco y sangrado el día 11.
    expect(periods([...bleed('2026-01-05', 9), ...bleed('2026-01-15', 1)])).toEqual([{ start: '2026-01-05', days: 11 }]);
    expect(periods([...bleed('2026-01-05', 6), ...bleed('2026-01-12', 2)])).toEqual([{ start: '2026-01-05', days: 9 }]);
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

  it('con un ciclo da un margen amplio', () => {
    const p = predictNext(['2026-01-05', '2026-02-02']);
    expect(p).not.toBeNull();
    expect(p!.expected).toBe('2026-03-02');
    // ±3 acertaba entre el 62 % y el 88 % (docs/rigor.md): con un solo ciclo el margen es de ±6.
    expect(p!.from).toBe('2026-02-24');
    expect(p!.to).toBe('2026-03-08');
  });

  it('con ciclos regulares el margen se estrecha, sin llegar a prometer un día', () => {
    const starts = ['2025-06-01', '2025-06-29', '2025-07-27', '2025-08-24', '2025-09-21', '2025-10-19', '2025-11-16'];
    const p = predictNext(starts)!;
    expect(p.length).toBe(28);
    expect(p.from).toBe('2025-12-11'); // ±3: seis ciclos iguales no garantizan el séptimo
    expect(p.to).toBe('2025-12-17');
  });

  it('usa solo los últimos 6 ciclos', () => {
    const starts = ['2025-01-01', '2025-02-20', '2025-03-01', '2025-03-29', '2025-04-26', '2025-05-24', '2025-06-21', '2025-07-19'];
    const p = predictNext(starts)!;
    expect(p.cyclesUsed).toBe(6);
  });

  const from = (...lengths: number[]) => lengths.reduce((s, n) => [...s, addDays(s[s.length - 1], n)], ['2025-01-01']);

  it('el centro es la mediana: un ciclo atípico no lo mueve', () => {
    expect(predictNext(from(28, 27, 29, 28, 40, 28))!.length).toBe(28); // la media sería 30
  });

  it('un ciclo de más de 1,5 veces la mediana no entra en la cuenta', () => {
    const p = predictNext(from(28, 28, 56, 28, 28, 28))!;
    expect(p).toMatchObject({ length: 28, cyclesUsed: 5, recent: 6, wide: false });
    expect(diffDays(p.expected, p.to)).toBe(3);
  });

  it('7 días de margen aún orientan; 8, ya no', () => {
    const margin = (d: number) => {
      const p = predictNext(from(28 - d, 28, 28 + d))!;
      return [diffDays(p.expected, p.to), p.wide];
    };
    expect(margin(5)).toEqual([7, false]);
    expect(margin(6)).toEqual([8, true]);
  });

  it('dice en cuántos ciclos se basa', () => {
    expect(basisText(predictNext(from(28))!)).toBe('Según tu último ciclo');
    expect(basisText(predictNext(from(28, 29, 27))!)).toBe('Según tus últimos 3 ciclos');
    expect(basisText(predictNext(from(28, 28, 56, 28, 28, 28))!)).toBe('Según 5 de tus últimos 6 ciclos');
  });

  it('con más de 7 días de margen lo reconoce y no estima fase ni ventana fértil', () => {
    const starts = from(24, 38, 25, 36, 23, 35);
    const p = predictNext(starts)!;
    expect(diffDays(p.expected, p.to)).toBeGreaterThan(7);
    expect(p.wide).toBe(true);
    expect(p.length).toBe(30); // dentro de 21 a 35: es el margen lo que impide afinar
    for (let i = 5; i < 30; i++) {
      expect(phaseFor(addDays(p.lastStart, i), p, 5)).toMatchObject({ phase: 'sin estimar', fertile: false, ovulationDay: null });
    }
    expect(predictNext(from(26, 30, 28, 31))!.wide).toBe(false);
  });
});

describe('ciclos en los que quizá faltó anotar una regla', () => {
  it('mediana', () => {
    expect(median([30, 26, 28])).toBe(28);
    expect(median([26, 28, 29, 40])).toBe(28.5);
  });

  it('señala los que pasan de 1,5 veces la mediana, sin quitarlos', () => {
    expect(likelyMissed([28, 28, 56])).toEqual([false, false, true]);
    expect(likelyMissed([28, 28, 42])).toEqual([false, false, false]); // justo 1,5
    expect(likelyMissed([28])).toEqual([false]);
    expect(likelyMissed([])).toEqual([]);
    expect(counted([28, 30, 58])).toEqual([28, 30]);
  });

  it('con dos o tres ciclos muy distintos no da una media: no se sabe cuál es el habitual', () => {
    for (const lengths of [[28, 56], [56, 28], [28, 56, 56]]) {
      expect(meanLength(lengths)).toBeNull();
      expect(counted(lengths)).toEqual(lengths); // puede ser un ciclo real: no se quita
      expect(missedText(lengths)).toContain('son muy distintos: quizá faltó anotar una regla');
    }
    expect(missedText([28, 56])).toBe(
      'Tus ciclos de 28 y 56 días son muy distintos: quizá faltó anotar una regla. Con alguno más podré darte una media.',
    );
  });

  it('la media usa los ciclos que cuentan', () => {
    expect(meanLength([28, 30])).toBe(29);
    expect(meanLength([28, 42])).toBe(35); // justo 1,5
    expect(meanLength([28, 28, 56])).toBe(28);
    expect(meanLength([24, 38, 25, 37])).toBe(31);
    expect(meanLength([])).toBeNull();
  });

  it('compara cada ciclo con los de su época: un cambio que se mantiene no es un olvido', () => {
    const lengths = [...Array(12).fill(28), ...Array(6).fill(45)];
    expect(likelyMissed(lengths).slice(-6)).toEqual(Array(6).fill(false));
    expect(likelyMissed([...Array(6).fill(45), ...Array(12).fill(28)]).slice(0, 3)).toEqual([false, false, false]);
  });

  it('lo cuenta con amabilidad, solo si hay alguno', () => {
    expect(missedText([28, 29, 28])).toBeNull();
    expect(missedText([28, 28, 56])).toBe(
      'Un ciclo de 56 días dura mucho más que los de alrededor: quizá faltó anotar una regla. Sigue en tu historial, pero no cuenta para la media, el rango ni las estimaciones.',
    );
    expect(missedText([28, 28, 56, 28, 28, 28, 57])).toContain('Los ciclos de 56 y 57 días duran mucho más');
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
  const pred = predictNext(starts)!; // ciclo de 28 días, último inicio 30 de marzo

  it('sin predicción no estima fase', () => {
    expect(phaseFor('2026-04-01', null, 5).phase).toBe('sin estimar');
  });

  it('el primer día de sangrado es menstrual y día 1 del ciclo', () => {
    const r = phaseFor('2026-03-30', pred, 5);
    expect(r.phase).toBe('menstrual');
    expect(r.cycleDay).toBe(1);
  });

  // Eran 14 días. La media medida es de 12,4 (docs/rigor.md): con 14 se adelantaba.
  it('la ovulación estimada deja 13 días de fase lútea', () => {
    // ciclo de 28 días: ovulación en el día 15 del ciclo (k = 14)
    const r = phaseFor('2026-04-13', pred, 5);
    expect(r.ovulationDay).toBe('2026-04-13');
    expect(r.phase).toBe('ovulatoria');
    expect(r.fertile).toBe(true);
  });

  it('la ventana fértil va de 5 días antes a 1 después', () => {
    const fertile = Array.from({ length: 28 }, (_, i) => i).filter((i) => phaseFor(addDays('2026-03-30', i), pred, 5).fertile);
    expect(fertile).toEqual([9, 10, 11, 12, 13, 14, 15]);
  });

  it('la fase lútea llega después de la ovulación', () => {
    const r = phaseFor('2026-04-20', pred, 5);
    expect(r.phase).toBe('lútea');
    expect(r.fertile).toBe(false);
  });

  it('días antes del último inicio no se estiman', () => {
    expect(phaseFor('2026-03-01', pred, 5).phase).toBe('sin estimar');
  });

  // Antes saltaba con el rango anunciado aún abierto y desaparecía a los 30 días.
  it('marca retraso solo al pasar el final del margen, y no deja de marcarlo', () => {
    expect(pred.to).toBe('2026-05-01');
    expect(phaseFor('2026-05-01', pred, 5)).toMatchObject({ late: false, phase: 'lútea' });
    for (const day of ['2026-05-02', '2026-06-15', '2027-03-30']) {
      expect(phaseFor(day, pred, 5)).toMatchObject({ late: true, phase: 'sin estimar', fertile: false });
    }
  });

  it('un sangrado que sigue no es un retraso', () => {
    expect(phaseFor('2026-05-03', pred, 40)).toMatchObject({ late: false, phase: 'menstrual' });
  });

  it('el retraso se cuenta con calma y, desde los 90 días, sugiere consultar', () => {
    expect(lateNote(pred, '2026-05-02')).toBe(
      'Es frecuente que varíe. Si podría haber embarazo, puedes hacerte una prueba ya. Si sale negativa y la regla no llega, repítela en unos días y, si sigue sin llegar, consúltalo.',
    );
    expect(lateNote(pred, addDays(pred.lastStart, 89))).toContain('Es frecuente que varíe');
    expect(lateNote(pred, addDays(pred.lastStart, 90))).toContain('conviene comentarlo en una consulta');
    expect(lateNote(pred, addDays(pred.lastStart, 90))).not.toContain('Es frecuente');
  });

  it('solo la menstruación es un hecho: las demás fases se nombran como estimadas', () => {
    expect(phaseName('menstrual')).toBe('Fase menstrual');
    expect(phaseName('lútea')).toBe('Fase lútea estimada');
    expect(phaseName('sin estimar')).toBe('Fase sin estimar');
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
    expect(at('2026-01-22', inicios)).toMatchObject({ phase: 'lútea', cycleDay: 18 });
    expect(at('2026-01-25', inicios)).toMatchObject({ phase: 'lútea', cycleDay: 21 });
  });

  it('un ciclo cerrado usa su duración real, no la media', () => {
    // La mediana es 31; con 34 días la ovulación se estima en el día 21.
    expect(at('2026-02-18', inicios)).toMatchObject({ phase: 'folicular', cycleDay: 17 });
    expect(at('2026-02-22', inicios)).toMatchObject({ phase: 'ovulatoria', cycleDay: 21 });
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
    const extra = bleed('2026-01-11', 1, 'light');
    expect(at('2026-01-10', inicios, 5, extra).phase).toBe('menstrual');
    expect(at('2026-01-11', inicios, 5, extra).phase).toBe('menstrual');
    expect(at('2026-01-12', inicios, 5, extra).phase).toBe('folicular');
    // Un manchado al final ya no la alarga.
    expect(at('2026-01-10', inicios, 5, bleed('2026-01-10', 1, 'spotting')).phase).toBe('folicular');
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

  // Antes el día 8 abría otro ciclo, de 7 días.
  it('lo que vuelve hasta el día 7 cuenta igual en la tabla y en la fase; después, en ninguna', () => {
    for (const closed of [true, false]) {
      expect(both([1, 2, 3, 4, 7], closed)).toEqual([7, 7, 7]);
      expect(both([1, 2, 3, 4, 5, 9], closed)).toEqual([5, 5, 5]);
    }
  });

  it('un manchado, dentro o fuera, no la alarga', () => {
    for (const n of [6, 7, 14]) {
      expect(periodLength([...days(1, 2, 3, 4, 5), ...bleed(addDays('2026-01-05', n - 1), 1, 'spotting')], '2026-01-05')).toBe(5);
    }
  });

  it('cada día de sangrado es de una menstruación o queda fuera, nunca las dos cosas ni ninguna', () => {
    // Todas las combinaciones de 13 días que empiezan sangrando el primero.
    for (let mask = 1; mask < 1 << 13; mask += 2) {
      const ns = Array.from({ length: 13 }, (_, i) => i + 1).filter((n) => mask & (1 << (n - 1)));
      const logs = days(...ns);
      const grouped = periods(logs);
      const starts = grouped.map((p) => p.start);
      expect(cycleLengths(starts).every((n) => n >= 10)).toBe(true);
      const outside = logs.filter((l) => {
        const inside = grouped.some((p) => l.date >= p.start && l.date < addDays(p.start, p.days));
        if (inside === isOutside(l.date, logs)) throw new Error(`${ns} en ${l.date}`);
        return !inside;
      });
      // Lo que queda fuera empieza en los días 8 a 10 de su ciclo.
      if (outside.length) {
        const start = starts.filter((s) => s <= outside[0].date).pop()!;
        expect([7, 8, 9]).toContain(diffDays(start, outside[0].date));
      }
    }
  });
});

describe('ciclo actual con una duración típica fuera de 21 a 35 días', () => {
  it.each([11, 20, 36, 60])('con %i días solo nombra la menstruación', (length) => {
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
  const day = { phase: 'lútea', cycleDay: 20, fertile: false, ovulationDay: null, late: false, outside: false } as const;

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
