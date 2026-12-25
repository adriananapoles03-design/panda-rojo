import { describe, expect, it } from 'vitest';
import { addDays, diffDays, parseISO, shortRange, toISO } from './dates';
import {
  adviceSeen,
  apartText,
  applyFix,
  askedOn,
  askNote,
  carryFix,
  basisText,
  countCycles,
  countNoted,
  bringBack,
  counted,
  cycleLengths,
  cycleTags,
  dayDetail,
  dayTitle,
  doubtOn,
  dueUntil,
  fixNote,
  hasUnnoted,
  MAX_CYCLE_DAY,
  isOutside,
  lateAdvice,
  lineOn,
  likelyMissed,
  longBefore,
  lookAlike,
  meanLength,
  median,
  missedText,
  nextAway,
  overview,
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
  unsureCycles,
  untilToday,
  summary,
  savedText,
  settle,
  waitText,
  wideText,
  type DayLog,
  type DayPhase,
  type Overview,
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
      'Un ciclo de 56 días dura mucho más que los de alrededor: quizá faltó anotar una regla. Sigue en tu historial, pero no entra en estas cuentas ni en las estimaciones.',
    );
    expect(missedText([28, 28, 56, 28, 28, 28, 57])).toContain('Los ciclos de 56 y 57 días duran mucho más');
  });
});

describe('ciclos que duran casi lo mismo', () => {
  it('lo son hasta con 3 días de diferencia, si todos están dentro de lo habitual', () => {
    expect(lookAlike([27, 28, 30])).toBe(true);
    expect(lookAlike([28, 28])).toBe(true);
    expect(lookAlike([27, 28, 31])).toBe(false);
    expect(lookAlike([40, 41, 40])).toBe(false); // el gráfico dice que se salen de 21 a 35
    expect(lookAlike([35, 36])).toBe(false);
  });
});

describe('summary', () => {
  /** Lo que dice Ciclos de un historial con esas duraciones. */
  const of = (lengths: number[]) => {
    const starts = lengths.reduce((all, n) => [...all, addDays(all[all.length - 1], n)], ['2024-01-05']);
    return summary(overview(starts.flatMap((s) => bleed(s, 5)), [], addDays(starts[starts.length - 1], 12)));
  };
  const last = [27, 28, 29, 28, 27, 28, 29, 28, 28, 27, 28, 28];

  it('la media manda, y una sola frase dice el rango y cuánto varían', () => {
    expect(of([27, 29, 28, 31, 26, 38, 28])).toEqual({ days: 30, label: 'días de media', text: 'Tus 7 ciclos han durado entre 26 y 38 días y suelen variar unos 4.' });
  });

  it('con 3 días o menos entre el más corto y el más largo, el rango ya lo dice todo', () => {
    expect(of([27, 30, 28])!.text).toBe('Tus 3 ciclos han durado entre 27 y 30 días.');
  });

  it('con ciclos idénticos no repite el número', () => {
    expect(of([27, 27, 27])).toEqual({ days: 27, label: 'días de media', text: 'Tus 3 ciclos han durado lo mismo.' });
  });

  it('con dos los nombra, y con uno no habla de media ni de variación', () => {
    expect(of([30, 27])!.text).toBe('Tus 2 ciclos han durado 30 y 27 días.');
    expect(of([28])).toEqual({ days: 28, label: 'días', text: 'Es lo que duró el único ciclo que cuenta por ahora.' });
  });

  it('con ciclos muy variables da el rango y cuánto varían, sin prometer más', () => {
    expect(of([22, 38, 24, 36, 30])).toEqual({ days: 30, label: 'días de media', text: 'Tus 5 ciclos han durado entre 22 y 38 días y suelen variar unos 7.' });
  });

  it('si los últimos se parecen y no hay gráfico, dice cuánto duran en vez de cuánto varían', () => {
    expect(of([24, 33, ...last])!.text).toBe('Tus 14 ciclos han durado entre 24 y 33 días; los últimos 12, entre 27 y 29.');
    expect(of([24, 32, ...last.map(() => 28)])!.text).toBe('Tus 14 ciclos han durado entre 24 y 32 días; los últimos 12, siempre 28.');
  });

  it('si solo uno se sale entre muchos, no dice que varíen 0 días', () => {
    expect(of([...Array.from({ length: 80 }, () => 28), 24])!.text).toBe('Tus 81 ciclos han durado entre 24 y 28 días.');
  });

  it('habla solo de los que cuentan', () => {
    const lengths = [24, 33, ...last];
    const said = (out: number) => summary({ lengths, said: lengths.map((_, i) => (i === out ? false : undefined)) });
    expect(said(5)!.text).toBe('Tus 13 ciclos que cuentan han durado entre 24 y 33 días y suelen variar unos 2.');
    expect(said(0)!.text).toBe('Tus 13 ciclos que cuentan han durado entre 27 y 33 días; los últimos 12, entre 27 y 29.');
    expect(of([28, 28, 56])!.text).toBe('Tus 2 ciclos que cuentan han durado lo mismo.');
  });

  it('sin una media de fiar no dice nada', () => {
    expect(of([28, 56])).toBeNull();
    expect(of([62, 70])).toBeNull();
    expect(summary({ lengths: [28, 29], said: [false, false] })).toBeNull();
  });
});

describe('apartText', () => {
  const view = (n: number, ...out: number[]) => ({
    cycles: Array.from({ length: n }, (_, i) => ({ length: i < n - 1 ? 28 : undefined })),
    said: Array.from({ length: n }, (_, i) => (out.includes(i) ? false : undefined)),
  }) as unknown as Overview;

  it('dice cuántos quedan fuera y dónde se ven, en singular y en plural', () => {
    expect(apartText(view(6, 0), 6)).toBe('Un ciclo queda fuera de estas cuentas. Lo ves en el historial.');
    expect(apartText(view(6, 0, 3), 6)).toBe('2 ciclos quedan fuera de estas cuentas. Los ves en el historial.');
  });

  it('si alguno no está entre las filas que se ven, nombra «Ver todos»', () => {
    expect(apartText(view(7, 0), 6)).toBe('Un ciclo queda fuera de estas cuentas. Lo ves en el historial, con «Ver todos».');
    expect(apartText(view(9, 1, 8 - 1), 6)).toBe('2 ciclos quedan fuera de estas cuentas. Los ves en el historial, con «Ver todos».');
    expect(apartText(view(7, 1), 6)).toBe('Un ciclo queda fuera de estas cuentas. Lo ves en el historial.');
  });

  it('calla si todos cuentan, y con el ciclo en curso, que aún no ha terminado', () => {
    expect(apartText(view(7), 6)).toBeNull();
    expect(apartText(view(7, 6), 6)).toBeNull();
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

  it('con retraso el titular dice que no ha llegado, y el día del ciclo se cuenta solo hasta el 45', () => {
    const day = (n: number) => phaseFor(addDays(pred.lastStart, n - 1), pred, 5);
    expect(dayTitle(day(33))).not.toContain('llegado');
    expect(day(34)).toMatchObject({ late: true, cycleDay: 34 });
    expect(dayTitle(day(34))).toBe('Aún no ha llegado');
    expect(day(MAX_CYCLE_DAY).cycleDay).toBe(MAX_CYCLE_DAY);
    for (const n of [MAX_CYCLE_DAY + 1, 201]) {
      expect(day(n)).toMatchObject({ late: true, cycleDay: null });
      expect(dayTitle(day(n))).toBe('Aún no ha llegado');
      expect(pastNote(day(n))).toBeNull(); // no es anterior al primer periodo
    }
    // En un día futuro, si hoy aún no hay retraso, no se da por hecho.
    expect(dayTitle(day(34), false)).toBe('Día 34 del ciclo');
    expect(dayTitle(day(60), false)).toBe('Fase sin estimar');
  });

  it('un sangrado que sigue no es un retraso', () => {
    expect(phaseFor('2026-05-03', pred, 40)).toMatchObject({ late: false, phase: 'menstrual' });
  });

  it('el retraso se cuenta con calma y, desde los 90 días, sugiere consultar', () => {
    const note = (today: string) => lateAdvice(overview(starts.flatMap((s) => bleed(s, 4)), [], today), today);
    expect(note('2026-05-04')).toBe(
      'Es frecuente que la regla varíe. Si podría haber embarazo, puedes hacerte una prueba ya. Si sale negativa y la regla no llega, repítela en unos días y, si sigue sin llegar, consúltalo.',
    );
    expect(note(addDays(pred.lastStart, 89))).toContain('Es frecuente que la regla varíe');
    expect(note(addDays(pred.lastStart, 90))).toContain('conviene comentarlo en una consulta');
    expect(note(addDays(pred.lastStart, 90))).not.toContain('Es frecuente');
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
      expect(at(addDays('2026-01-05', length - 15), starts, 5, bleed('2026-01-10', 1, 'none')).phase).toBe('ovulatoria');
      expect(at(addDays('2026-01-05', length - 1), starts).phase).toBe('lútea');
    }
  });

  it('el ciclo actual se estima igual que antes', () => {
    const logs = [...inicios.flatMap((s) => bleed(s, 5)), ...bleed('2026-03-13', 1, 'none')];
    const pred = predictNext(inicios)!;
    for (let i = 0; i < 80; i++) {
      const date = addDays('2026-03-08', i);
      expect(phaseOn(date, logs, inicios, pred)).toEqual(phaseFor(date, pred, 5));
    }
  });

  it('con un solo inicio se sabe la regla y el día del ciclo, sin estimar nada más', () => {
    const one = ['2026-01-05'];
    expect(at('2026-01-04', one)).toMatchObject({ phase: 'sin estimar', cycleDay: null });
    expect(at('2026-01-05', one)).toMatchObject({ phase: 'menstrual', cycleDay: 1 });
    expect(at('2026-01-09', one)).toMatchObject({ phase: 'menstrual', cycleDay: 5 });
    for (let i = 5; i < 200; i++) {
      const cycleDay = i < MAX_CYCLE_DAY ? i + 1 : null;
      expect(at(addDays('2026-01-05', i), one)).toMatchObject({ phase: 'sin estimar', cycleDay, fertile: false, ovulationDay: null, late: false });
    }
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
    const pred = predictNext(starts, [length > MAX_CYCLE_DAY || undefined])!; // uno tan largo, confirmado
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

describe('sin predicción', () => {
  const logs = bleed('2026-01-05', 4);

  it('el titular es el día del ciclo y debajo va la fase, si se sabe', () => {
    const says = (day: DayPhase, late?: boolean) => [dayTitle(day, late), dayDetail(day, late)];
    const { day } = overview(logs, [], '2026-01-12');
    expect(says(day('2026-01-06'))).toEqual(['Día 2 del ciclo', 'Fase menstrual']);
    expect(says(day('2026-01-12'))).toEqual(['Día 8 del ciclo', null]);
    expect(says(day('2026-01-01'))).toEqual(['Fase sin estimar', null]);
    const two = overview([...logs, ...bleed('2026-02-02', 4)], [], '2026-02-10');
    expect(says(two.day('2026-02-10'))).toEqual(['Día 9 del ciclo', 'Fase folicular estimada']);
    // Con retraso manda que no ha llegado, y el día va debajo mientras se cuenta.
    const late = two.day('2026-03-14');
    expect(says(late)).toEqual(['Aún no ha llegado', 'Día 41 del ciclo']);
    expect(says(late, false)).toEqual(['Día 41 del ciclo', null]);
    expect(says(two.day('2026-03-30'))).toEqual(['Aún no ha llegado', null]);
  });

  it('dice qué falta para estimar', () => {
    expect(waitText(overview([], [], '2026-01-12'))).toContain('dos reglas');
    expect(waitText(overview(logs, [], '2026-01-12'))).toBe('Con tu próxima regla sabré cuánto dura tu ciclo y podré estimar fechas.');
  });

  it('mientras pregunta si un sangrado es la regla, no habla de la próxima', () => {
    const doubt = overview([...bleed('2026-01-05', 4), ...bleed('2026-01-19', 1)], [], '2026-01-19');
    expect(doubt.asking?.start).toBe('2026-01-19');
    expect(waitText(doubt)).toBe('');
    // Al tercer día de sangrado ya no pregunta.
    expect(overview([...bleed('2026-01-05', 4), ...bleed('2026-01-19', 3)], [], '2026-01-21').asking).toBeUndefined();
  });

  it('con un margen muy amplio dice primero que no puede afinar, y después entre qué días', () => {
    const { pred } = overview(['2025-12-06', '2025-12-30', '2026-02-02', '2026-02-24', '2026-03-31'].flatMap((s) => bleed(s, 4)), [], '2026-04-06');
    const [from, to] = shortRange(pred!.from, pred!.to);
    expect(pred!.wide).toBe(true);
    expect(wideText(pred!, '2026-04-06')).toBe(`Tus ciclos varían mucho; aún no puedo afinar. Podría llegar entre el ${from} y el ${to}.`);
    // Ya dentro de esas fechas, hasta cuándo; al mirar otro día, el rango.
    expect(wideText(pred!, pred!.from)).toBe(`Tus ciclos varían mucho; aún no puedo afinar. Podría llegar estos días, hasta el ${to}.`);
    expect(wideText(pred!, pred!.from, addDays(pred!.from, 1))).toContain(`entre el ${from}`);
  });

  it('si el último inicio es muy antiguo deja de contar días, y lo dice sin culpar', () => {
    const last = addDays('2026-01-05', MAX_CYCLE_DAY - 1);
    expect(overview(logs, [], last).day(last).cycleDay).toBe(MAX_CYCLE_DAY);
    expect(waitText(overview(logs, [], last))).toContain('podré estimar');
    const old = overview(logs, [], addDays(last, 1));
    expect(dayTitle(old.day(addDays(last, 1)))).toBe('Fase sin estimar');
    expect(waitText(old)).toContain('45 días o más');
    expect(old.day('2026-01-10').cycleDay).toBe(6); // aquel día sigue siendo cierto
  });

  it('respeta las correcciones y las pausas', () => {
    const fix = (date: string, period: boolean) => {
      const changed = applyFix(logs, date, { period });
      return logs.map((l) => changed.find((c) => c.date === l.date) ?? l);
    };
    expect(overview(fix('2026-01-05', false), [], '2026-01-12').day('2026-01-12')).toMatchObject({ cycleDay: null, phase: 'sin estimar' });
    expect(overview(fix('2026-01-06', true), [], '2026-01-12').day('2026-01-12').cycleDay).toBe(7);
    expect(overview(logs, [{ from: '2026-01-10' }], '2026-01-12').day('2026-01-06')).toMatchObject({ cycleDay: null, phase: 'sin estimar' });
    const back = [{ from: '2026-01-10', to: '2026-01-20' }];
    expect(overview(logs, back, '2026-01-25').day('2026-01-25').cycleDay).toBeNull();
    // La primera regla tras volver ya se reconoce, aunque aún no haya con qué estimar.
    const next = overview([...logs, ...bleed('2026-02-02', 4)], back, '2026-02-03');
    expect(next.pred).toBeNull();
    expect(next.day('2026-02-03')).toMatchObject({ phase: 'menstrual', cycleDay: 2 });
  });

  it('un sangrado fuera de la regla se sigue diciendo', () => {
    const odd = [...logs, ...bleed('2026-01-13', 1)];
    expect(overview(odd, [], '2026-01-13').day('2026-01-13')).toMatchObject({ outside: true, cycleDay: 9, phase: 'sin estimar' });
  });
});

describe('countCycles', () => {
  it('cuenta los ciclos completos hasta hoy, con lo corregido', () => {
    const logs = [...bleed('2026-01-05', 4), ...bleed('2026-02-02', 4)];
    expect(countCycles([], '2026-02-10')).toBe(0);
    expect(countCycles(logs, '2026-01-10')).toBe(0);
    expect(countCycles(logs, '2026-02-10')).toBe(1);
    expect(countCycles(logs.map((l) => (l.date === '2026-02-02' ? { ...l, period: false } : l)), '2026-02-10')).toBe(0);
  });
});

describe('savedText', () => {
  const logs = bleed('2026-01-05', 4);
  const TODAY = '2026-02-20';
  const said = (before: DayLog[], after: DayLog[], date: string, pauses = [] as { from: string; to?: string }[]) =>
    savedText(overview(before, pauses, TODAY).day(date), overview(after, pauses, TODAY).day(date));

  it('cuenta que empieza un ciclo, también si es otro día o si se adelanta el inicio', () => {
    expect(said([], bleed('2026-02-20', 1), '2026-02-20')).toBe('Guardado · Día 1 del ciclo');
    expect(said(logs, [...logs, ...bleed('2026-02-02', 1)], '2026-02-02')).toBe('Guardado · Día 1 del ciclo');
    expect(said(logs, [...logs, ...bleed('2026-01-04', 1)], '2026-01-04')).toBe('Guardado · Día 1 del ciclo');
  });

  it('cuenta que ese día deja de ser el día 1 y que un sangrado queda fuera de la regla', () => {
    expect(said(logs, logs.slice(1), '2026-01-05')).toBe('Guardado · Ya no es el día 1');
    expect(said(logs, [...logs, ...bleed('2026-01-13', 1)], '2026-01-13')).toBe('Guardado · Fuera de la regla');
  });

  it('si no cambia nada importante, solo «Guardado»', () => {
    expect(said(logs, logs, '2026-01-05')).toBe('Guardado');
    expect(said(logs, [...logs, ...bleed('2026-01-09', 1)], '2026-01-09')).toBe('Guardado');
    expect(said([], bleed('2026-02-20', 1, 'spotting'), '2026-02-20')).toBe('Guardado');
  });

  it('en pausa no nombra el día del ciclo', () => {
    expect(said([], bleed('2026-02-20', 1), '2026-02-20', [{ from: '2026-02-01' }])).toBe('Guardado');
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

  it('antes de la primera regla lo explica, y en el ciclo actual no añade nada', () => {
    expect(pastNote({ ...day, phase: 'sin estimar', cycleDay: null })).toBe('Es anterior a tu primera regla anotada.');
    expect(pastNote(day)).toBeNull();
  });
});

describe('corregir', () => {
  const starts = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'];
  const regular = starts.flatMap((s) => bleed(s, 5));
  const mid = bleed('2026-03-16', 3, 'light'); // a mitad de ciclo: abre otro
  const mark = (logs: DayLog[], date: string, fix: Partial<DayLog>) => logs.map((l) => (l.date === date ? { ...l, ...fix } : l));
  const fix = (logs: DayLog[], date: string, change: Parameters<typeof applyFix>[2]) => {
    const changed = applyFix(logs, date, change);
    return logs.map((l) => changed.find((c) => c.date === l.date) ?? l);
  };

  it('«No es una regla» saca ese sangrado y los días que le siguen, sin tocar lo anotado', () => {
    const logs = [...regular, ...mid];
    expect(periodStarts(logs)).toHaveLength(5);
    const fixed = fix(logs, '2026-03-16', { period: false });
    expect(periodStarts(fixed)).toEqual(starts);
    expect(isOutside('2026-03-17', fixed)).toBe(true);
    expect(fixed.map((l) => l.flow)).toEqual(logs.map((l) => l.flow));
    expect(periodStarts(fix(fixed, '2026-03-16', { period: undefined }))).toEqual(periodStarts(logs));
  });

  it('en medio de una regla, la termina el día anterior', () => {
    expect(periods(fix(bleed('2026-01-05', 7), '2026-01-09', { period: false }))).toEqual([{ start: '2026-01-05', days: 4 }]);
  });

  it('el primer sangrado de todos también puede no ser una regla', () => {
    const logs = fix([...bleed('2025-12-20', 3), ...regular], '2025-12-20', { period: false });
    expect(periodStarts(logs)).toEqual(starts);
  });

  it('«Es mi regla» abre ciclo en los días 8 a 10 y con un manchado, y sustituye a la que quedaría a menos de 10 días', () => {
    const early = [...bleed('2026-01-05', 2), ...bleed('2026-01-13', 4)];
    expect(periods(early)).toHaveLength(1);
    expect(periods(fix(early, '2026-01-13', { period: true }))).toEqual([{ start: '2026-01-13', days: 4, fixed: true }]);
    const spot = [...regular, ...bleed('2026-04-26', 1, 'spotting'), ...bleed('2026-04-27', 4)];
    expect(periods(fix(spot, '2026-04-26', { period: true })).pop()).toEqual({ start: '2026-04-26', days: 5, fixed: true });
  });

  it('con sangrado seguido, mueve el inicio al día elegido', () => {
    const logs = fix([...regular, ...bleed('2026-04-25', 6, 'light')], '2026-04-27', { period: true });
    expect(periods(logs).pop()).toEqual({ start: '2026-04-27', days: 4, fixed: true });
    expect(isOutside('2026-04-25', logs)).toBe(true);
  });

  it('nunca quedan dos reglas elegidas a menos de 10 días: vale la última que se elige', () => {
    const once = fix(bleed('2026-01-05', 8), '2026-01-08', { period: true });
    const twice = fix(once, '2026-01-06', { period: true });
    expect(periodStarts(twice)).toEqual(['2026-01-06']);
    expect(twice.filter((l) => l.period)).toHaveLength(1);
  });

  it('al restablecer la última elegida vuelve la de antes, y no se queda dando vueltas entre las dos', () => {
    const logs = bleed('2026-01-05', 8);
    const twice = fix(fix(logs, '2026-01-08', { period: true }), '2026-01-06', { period: true });
    for (const period of [undefined, false]) {
      const back = fix(twice, '2026-01-06', { period });
      expect(back.filter((l) => l.period).map((l) => l.date)).toEqual(['2026-01-08']);
    }
    const again = fix(twice, '2026-01-08', { period: true });
    expect(periodStarts(again)).toEqual(['2026-01-08']);
    const first = fix(again, '2026-01-08', { period: undefined });
    expect(first.filter((l) => l.period).map((l) => l.date)).toEqual(['2026-01-06']);
    expect(fix(first, '2026-01-06', { period: undefined }).filter((l) => l.period)).toEqual([]);
    // Si entretanto dejó de tener sangrado, no hay nada que devolver.
    const dry = mark(twice, '2026-01-08', { flow: 'none' });
    expect(fix(dry, '2026-01-06', { period: undefined }).filter((l) => l.period)).toEqual([]);
  });

  it('lo que vuelve en los primeros días tras un «no» sigue fuera', () => {
    const logs = [...bleed('2026-03-30', 3), ...bleed('2026-04-05', 1)];
    expect(periods(logs)).toEqual([{ start: '2026-03-30', days: 7 }]);
    expect(periods(fix(logs, '2026-04-01', { period: false }))).toEqual([{ start: '2026-03-30', days: 2 }]);
  });

  describe('si cambia el sangrado del día corregido', () => {
    /** Guarda o borra un día como hace la base. */
    const edited = (logs: DayLog[], date: string, flow?: DayLog['flow'] | null) => {
      const old = logs.find((l) => l.date === date);
      const next = flow === null ? undefined : { date, symptoms: old?.symptoms ?? [], updatedAt: 1, flow };
      const changed = carryFix(logs, date, next);
      const rest = logs.filter((l) => l.date !== date && !changed.some((c) => c.date === l.date));
      return [...rest, ...changed].sort((a, b) => (a.date < b.date ? -1 : 1));
    };
    const no = fix([...regular, ...mid], '2026-03-16', { period: false });
    const denied = (logs: DayLog[]) => logs.filter((l) => l.period === false).map((l) => l.date);

    it('«No es una regla» pasa al siguiente día del mismo sangrado', () => {
      for (const flow of ['spotting', 'none', undefined, null] as const) {
        const after = edited(no, '2026-03-16', flow);
        expect(periodStarts(after)).toEqual(starts);
        expect(denied(after)).toEqual(['2026-03-17']);
      }
      // Y vuelve si ese día vuelve a tener sangrado.
      expect(denied(edited(edited(no, '2026-03-16', 'none'), '2026-03-16', 'light'))).toEqual(['2026-03-16']);
    });

    it('sin más días, un manchado conserva la respuesta y lo demás la pierde', () => {
      const one = fix([...regular, ...bleed('2026-03-16', 1)], '2026-03-16', { period: false });
      expect(denied(edited(one, '2026-03-16', 'spotting'))).toEqual(['2026-03-16']);
      expect(denied(edited(one, '2026-03-16', 'none'))).toEqual([]);
    });

    it('sigue fuera aunque se vacíe un día de en medio', () => {
      const long = fix([...regular, ...bleed('2026-03-16', 4)], '2026-03-16', { period: false });
      const after = edited(edited(long, '2026-03-17', 'none'), '2026-03-18', null);
      expect(periodStarts(after)).toEqual(starts);
    });

    it('un día añadido justo antes de un «no» no lo hereda: abre ciclo si le toca, y se pregunta', () => {
      for (const day of ['2026-03-15', '2026-03-14']) {
        const after = edited(no, day, 'light');
        expect(periodStarts(after)).toContain(day);
        expect(denied(after)).toEqual(['2026-03-16']);
        expect(doubtOn(day, overview(after, [], '2026-04-01'))).not.toBeNull();
      }
      const tail = fix([...bleed('2026-01-05', 3), ...bleed('2026-01-09', 2)], '2026-01-09', { period: false });
      const joined = edited(tail, '2026-01-08', 'light');
      expect(periods(joined)).toEqual([{ start: '2026-01-05', days: 4 }]);
      expect(denied(joined)).toEqual(['2026-01-09']);
    });

    it('vaciar y volver a anotar un día de una regla de verdad no la quita', () => {
      const logs = fix(['2026-09-28', '2026-10-28', '2026-11-26'].flatMap((s) => bleed(s, 4)), '2026-11-27', { period: false });
      for (const flow of ['spotting', 'none', undefined, null] as const) {
        const back = edited(edited(logs, '2026-11-26', flow), '2026-11-26', 'light');
        expect(periodStarts(back)).toEqual(['2026-09-28', '2026-10-28', '2026-11-26']);
        expect(denied(back)).toEqual(['2026-11-27']);
      }
      const view = overview(logs, [], '2026-12-01');
      expect(doubtOn('2026-11-26', view)).toEqual({ kind: 'near', days: 29 });
      expect(fixNote(logs.find((l) => l.date === '2026-11-26'), view)?.action).toBe('¿Es una regla?');
      const said = fix(logs, '2026-11-26', { period: true });
      expect(doubtOn('2026-11-26', overview(said, [], '2026-12-01'))).toBeNull();
    });

    it('un día corregido recupera su respuesta si vuelve a tener el mismo sangrado', () => {
      const spot = fix([...regular, ...bleed('2026-04-26', 1, 'spotting')], '2026-04-26', { period: true });
      const early = fix([...bleed('2026-01-05', 2), ...bleed('2026-01-13', 4)], '2026-01-13', { period: true });
      const middle = fix(fix(regular, '2026-02-04', { period: true }), '2026-02-04', { counts: false });
      for (const [logs, date] of [[spot, '2026-04-26'], [early, '2026-01-13'], [middle, '2026-02-04'], [no, '2026-03-16']] as const) {
        const { flow } = logs.find((l) => l.date === date)!;
        const back = edited(edited(logs, date, 'none'), date, flow);
        expect(periods(back)).toEqual(periods(logs));
        expect(back.filter((l) => l.period !== undefined || l.counts !== undefined)).toHaveLength(1);
      }
    });

    it('no recupera la suya si en el otro día se contestó algo más nuevo', () => {
      const off = edited(no, '2026-03-16', 'none');
      const yes = fix(off, '2026-03-17', { period: undefined });
      expect(periodStarts(yes)).toContain('2026-03-17');
      const back = edited(yes, '2026-03-16', 'light');
      expect(periodStarts(back)).toContain('2026-03-16');
      expect(denied(back)).toEqual([]);
    });

    it('al devolver un día borrado, su respuesta no queda también en otro', () => {
      const out = fix(regular, '2026-02-02', { counts: false });
      for (const [logs, date, next] of [[no, '2026-03-16', '2026-03-17'], [out, '2026-02-02', '2026-02-03']] as const) {
        const log = logs.find((l) => l.date === date)!;
        const without = edited(edited(logs, date, null), next, 'none');
        const back = bringBack(without, log);
        const all = [...without.filter((l) => !back.some((b) => b.date === l.date)), ...back];
        expect(all.filter((l) => l.period !== undefined || l.counts !== undefined).map((l) => l.date)).toEqual([date]);
      }
    });

    it('deshacer un borrado también la quita del inicio si había pasado a un día anterior', () => {
      const logs = mark(regular, '2026-02-04', { counts: false });
      const log = logs.find((l) => l.date === '2026-02-04')!;
      const back = bringBack(edited(logs, '2026-02-04', null), log);
      expect(back.map((l) => [l.date, l.counts])).toEqual([['2026-02-02', undefined], ['2026-02-04', false]]);
    });

    it('volver a guardar un día que ya sangraba no mueve la respuesta', () => {
      const cut = fix(bleed('2026-01-05', 5), '2026-01-06', { period: false });
      expect(denied(edited(cut, '2026-01-05', 'heavy'))).toEqual(['2026-01-06']);
    });

    it('«Es mi regla» y «No contar» pasan al día en que ahora empieza', () => {
      const early = fix([...bleed('2026-01-05', 2), ...bleed('2026-01-13', 4)], '2026-01-13', { period: true });
      expect(periodStarts(edited(early, '2026-01-13', 'none'))).toEqual(['2026-01-14']);
      const out = fix(regular, '2026-02-02', { counts: false });
      const { cycles } = overview(edited(out, '2026-02-02', null), [], '2026-04-01');
      expect(cycles[1]).toMatchObject({ start: '2026-02-03', counts: false });
    });

    it('sin nada corregido no cambia ningún otro día', () => {
      for (const flow of ['none', 'spotting', 'heavy', undefined] as const) {
        expect(carryFix([...regular, ...mid], '2026-03-16', { ...mid[0], flow })).toEqual([{ ...mid[0], flow }]);
      }
      expect(carryFix(regular, '2026-02-02')).toEqual([]);
    });
  });

  it('«No contar este ciclo» sigue si se mueve su inicio, y se puede cambiar o quitar allí', () => {
    const moved = fix(fix(regular, '2026-02-02', { counts: false }), '2026-02-04', { period: true });
    const second = (logs: DayLog[]) => overview(logs, [], '2026-04-01').cycles[1];
    expect(second(moved)).toMatchObject({ start: '2026-02-04', said: false, counts: false });
    expect(second(fix(moved, '2026-02-04', { counts: true }))).toMatchObject({ said: true, counts: true });
    expect(second(fix(moved, '2026-02-04', { counts: undefined })).said).toBeUndefined();
    expect(second(fix(moved, '2026-02-04', { period: undefined, counts: undefined }))).toMatchObject({ start: '2026-02-02', said: false });
  });

  it('un día sin sangrado no se corrige', () => {
    for (const flow of ['none', undefined] as const) {
      expect(applyFix([{ ...bleed('2026-01-05', 1)[0], flow }], '2026-01-05', { period: true })).toEqual([]);
    }
  });

  it('de dos reglas elegidas a menos de 10 días queda la corregida más tarde, y la otra se puede recuperar', () => {
    const [a] = bleed('2026-03-18', 1);
    const [b] = bleed('2026-03-22', 1);
    const both = [{ ...a, period: true, updatedAt: 9 }, { ...b, period: true, updatedAt: 5 }];
    const changed = settle(both);
    const logs = both.map((l) => changed.find((c) => c.date === l.date) ?? l);
    expect(logs.filter((l) => l.period).map((l) => l.date)).toEqual(['2026-03-18']);
    expect(fix(logs, '2026-03-18', { period: undefined }).filter((l) => l.period).map((l) => l.date)).toEqual(['2026-03-22']);
    expect(settle(logs)).toEqual([]);
  });

  it('una corrección en un día sin sangrado no inventa una regla', () => {
    expect(periods(mark(bleed('2026-01-05', 1, 'none'), '2026-01-05', { period: true }))).toEqual([]);
  });

  it('«No contar este ciclo» lo quita de la media y la predicción, sigue en el historial y se puede volver atrás', () => {
    const logs = [...regular, ...bleed('2026-05-09', 5), ...bleed('2026-06-06', 5)]; // 28, 28, 28, 40 y 28
    const today = '2026-06-10';
    const out = fix(logs, '2026-03-30', { counts: false });
    const view = overview(out, [], today);
    expect(view.lengths).toEqual([28, 28, 28, 40, 28]);
    expect(view.cycles.map((c) => c.counts)).toEqual([true, true, true, false, true, true]);
    expect(meanLength(view.lengths, view.said)).toBe(28);
    expect(view.pred).toMatchObject({ length: 28, cyclesUsed: 4 });
    expect(basisText(view.pred!)).toBe('Según 4 ciclos, sin los que no cuentan');
    expect(cycleTags(view.cycles[3])).toEqual(['No cuenta: lo elegiste tú']);
    expect(overview(fix(out, '2026-03-30', { counts: undefined }), [], today).pred).toEqual(overview(logs, [], today).pred);
  });

  it('sigue valiendo si la regla pasa a empezar un día antes', () => {
    const logs = [...fix(regular, '2026-02-02', { counts: false }), ...bleed('2026-02-01', 1)];
    const { cycles } = overview(logs, [], '2026-04-01');
    expect(cycles[1]).toMatchObject({ start: '2026-02-01', counts: false });
    expect(overview(fix(logs, '2026-02-01', { counts: undefined }), [], '2026-04-01').cycles[1].counts).toBe(true);
  });

  it('un ciclo largo de verdad se puede contar, y la app deja de sospechar un olvido', () => {
    const logs = [...regular, ...bleed('2026-05-25', 5)]; // 28, 28, 28 y 56
    const before = overview(logs, [], '2026-05-26');
    expect(before.cycles[3].counts).toBe(false);
    expect(cycleTags(before.cycles[3])).toEqual(['No cuenta: quizá falta una regla']);
    const after = overview(fix(logs, '2026-03-30', { counts: true }), [], '2026-05-26');
    expect(after.cycles[3].counts).toBe(true);
    expect(missedText(after.lengths, after.said)).toBeNull();
    const two = overview(fix([...bleed('2026-01-05', 5), ...bleed('2026-02-02', 5), ...bleed('2026-03-30', 5)], '2026-02-02', { counts: true }), [], '2026-04-01');
    expect(missedText(two.lengths, two.said)).toBeNull();
    expect(meanLength(two.lengths, two.said)).toBe(42);
  });

  it('si no cuenta ningún ciclo no estima, y lo explica', () => {
    const logs = fix([...bleed('2026-01-05', 5), ...bleed('2026-02-02', 5)], '2026-01-05', { counts: false });
    const view = overview(logs, [], '2026-02-10');
    expect(view.pred).toBeNull();
    expect(meanLength(view.lengths, view.said)).toBeNull();
    expect(waitText(view)).toContain('ningún ciclo que cuente');
  });
});

describe('duda', () => {
  const regular = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'].flatMap((s) => bleed(s, 5));
  const at = (logs: DayLog[], date: string) => doubtOn(date, overview(logs, [], '2026-12-31'));
  const mark = (logs: DayLog[], date: string, fix: Partial<DayLog>) => logs.map((l) => (l.date === date ? { ...l, ...fix } : l));

  it('pregunta en un inicio que deja un ciclo de menos de 21 días, y calla al contestar', () => {
    const logs = [...regular, ...bleed('2026-04-15', 3, 'light')];
    expect(at(logs, '2026-04-15')).toEqual({ kind: 'short', days: 16 });
    expect(at(logs, '2026-04-16')).toBeNull();
    expect(at(mark(logs, '2026-04-15', { period: true }), '2026-04-15')).toBeNull();
    expect(at(mark(logs, '2026-04-15', { period: false }), '2026-04-15')).toBeNull();
  });

  it('no pregunta con lo habitual, ni a quien suele tener ciclos cortos, ni si ya confirmó uno así', () => {
    expect(at(regular, '2026-03-30')).toBeNull();
    const short = ['2026-01-05', '2026-01-24', '2026-02-12', '2026-03-03'].flatMap((s) => bleed(s, 4));
    expect(at(short, '2026-03-03')).toBeNull();
    const again = [...regular, ...mark(bleed('2026-04-15', 3), '2026-04-15', { period: true }), ...bleed('2026-05-13', 3), ...bleed('2026-05-30', 3)];
    expect(at(again, '2026-05-30')).toBeNull();
  });

  it('pregunta por un ciclo mucho más largo que los anteriores, hasta que se decide si cuenta', () => {
    const logs = [...regular, ...bleed('2026-05-25', 5)];
    expect(at(logs, '2026-05-25')).toEqual({ kind: 'long', days: 56 });
    for (const counts of [true, false]) expect(at(mark(logs, '2026-03-30', { counts }), '2026-05-25')).toBeNull();
    // Sin anteriores no hay con qué comparar: solo si pasa de 45 días. Con uno, sí.
    expect(at([...bleed('2026-01-05', 5), ...bleed('2026-02-19', 5)], '2026-02-19')).toBeNull();
    expect(at([...bleed('2026-01-05', 5), ...bleed('2026-02-20', 5)], '2026-02-20')).toEqual({ kind: 'long', days: 46 });
    expect(at([...bleed('2026-01-05', 5), ...bleed('2026-02-02', 5), ...bleed('2026-03-30', 5)], '2026-03-30')).toEqual({ kind: 'long', days: 56 });
  });
});

describe('un sangrado que llega muy pronto y aún no se sabe si es regla', () => {
  const regular = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'].flatMap((s) => bleed(s, 5));
  const START = '2026-04-13'; // día 15
  const early = (days: number, flow: DayLog['flow'] = 'light') => [...regular, ...bleed(START, days, flow)];
  /** Todo lo que se dice del ciclo, sin la duda. */
  const facts = ({ asking: _, day, ...view }: Overview, dates: string[]) => ({ ...view, days: dates.map(day) });

  it('con 1 o 2 días anotados pregunta, y la previsión, los ciclos y las fases son los de antes', () => {
    for (const [days, today] of [[1, START], [1, '2026-04-14'], [2, '2026-04-14'], [2, '2026-04-19']] as const) {
      const view = overview(early(days), [], today);
      const before = overview(regular, [], today);
      expect(view.asking).toEqual({ start: START, days, after: 14 });
      const other = Array.from({ length: 200 }, (_, i) => addDays('2026-01-01', i)).filter((d) => d < START || d > today);
      expect(facts(view, other)).toEqual(facts(before, other));
      for (let d = START; d <= today; d = addDays(d, 1)) {
        expect(view.day(d)).toEqual({ ...before.day(d), phase: 'sin estimar', doubt: true });
        expect(dayTitle(view.day(d))).toBe('¿Es una regla?');
        expect(dayDetail(view.day(d))).toBeNull();
      }
      expect(savedText(before.day(START), view.day(START))).toBe('Guardado');
      expect(doubtOn(START, view)).toEqual({ kind: 'short', days: 14 });
    }
  });

  it('al tercer día de sangrado, al contestar o desde el día 8 sin contestar, sigue como siempre', () => {
    const third = overview(early(3), [], '2026-04-15');
    expect(third.asking).toBeUndefined();
    expect(third.pred?.lastStart).toBe(START);
    expect(third.day(START)).toMatchObject({ phase: 'menstrual', cycleDay: 1 });
    expect(doubtOn(START, third)?.kind).toBe('short'); // bajo el sangrado se sigue preguntando
    const answer = (period: boolean) => overview(early(1).map((l) => (l.date === START ? { ...l, period } : l)), [], START);
    expect(answer(true).pred?.lastStart).toBe(START);
    expect(answer(false).pred?.lastStart).toBe('2026-03-30');
    for (const period of [true, false]) expect(answer(period).asking).toBeUndefined();
    expect(answer(false).day(START).outside).toBe(true);
    expect(overview(early(1), [], '2026-04-19').asking).toBeDefined();
    const later = overview(early(1), [], '2026-04-20');
    expect(later.asking).toBeUndefined();
    expect(later.pred?.lastStart).toBe(START);
  });

  it('no pregunta en el titular si ella ya dijo que era regla, si no llega pronto, en pausa ni a quien suele tener ciclos cortos', () => {
    expect(overview(early(1, 'some'), [], START).asking).toBeUndefined();
    expect(overview([...regular, ...bleed('2026-04-20', 1)], [], '2026-04-20').asking).toBeUndefined(); // día 22
    expect(overview(early(1), [{ from: START }], START).asking).toBeUndefined();
    const short = ['2026-01-05', '2026-01-24', '2026-02-12'].flatMap((s) => bleed(s, 4));
    expect(overview([...short, ...bleed('2026-03-03', 1)], [], '2026-03-03').asking).toBeUndefined();
  });

  it('si llega en las fechas previstas o después, no se duda en el titular: es la regla que se esperaba', () => {
    const every = (days: number) => Array.from({ length: 6 }, (_, i) => addDays('2026-01-05', i * days));
    const see = (days: number, on: number, seen: number) => {
      const start = addDays('2026-01-05', 5 * days + on);
      const today = addDays(start, seen);
      const logs = [...every(days).flatMap((s) => bleed(s, 5)), ...bleed(start, seen ? 2 : 1)];
      return { start, today, view: overview(logs, [], today), before: overview(every(days).flatMap((s) => bleed(s, 5)), [], start).pred! };
    };
    // Ciclos de 22 días: llega el 21, dentro del margen.
    const inside = see(22, 20, 0);
    expect(inside.before.wide).toBeFalsy();
    expect(inside.start >= inside.before.from).toBe(true);
    expect(inside.view.asking).toBeUndefined();
    expect(inside.view.day(inside.today)).toMatchObject({ phase: 'menstrual', cycleDay: 1 });
    expect(doubtOn(inside.start, inside.view)?.kind).toBe('short'); // bajo el sangrado se sigue pudiendo decir
    // Ciclos de 21 días: llega el 21 y, pasado el margen, no se dice que no llegó ni se aconseja una prueba.
    const after = see(21, 20, 6);
    expect(after.today > after.before.to).toBe(true);
    expect(after.view.asking).toBeUndefined();
    expect(after.view.pred?.lastStart).toBe(after.start);
    expect(after.view.day(after.today).late).toBe(false);
    expect(lateAdvice(after.view, after.today)).toBeNull();
  });

  it('nunca se dice que la regla no llegó, ni se aconseja una prueba, con ese sangrado anotado', () => {
    let past = 0;
    for (const lengths of [[21, 21, 21], [22, 22, 22], [24, 24, 24], [21, 33], [21, 38, 22, 22], [21, 21, 21, 21, 21, 40]]) {
      const starts = lengths.reduce((all, n) => [...all, addDays(all[all.length - 1], n)], ['2026-01-05']);
      const logs = starts.flatMap((s) => bleed(s, 4));
      for (let on = 12; on < 21; on++) {
        for (let seen = 0; seen < 7; seen++) {
          const start = addDays(starts[starts.length - 1], on);
          const today = addDays(start, seen);
          const before = overview(logs, [], start).pred;
          const view = overview([...logs, ...bleed(start, 1)], [], today);
          if (before && today > before.to) {
            past++;
            expect(view.asking).toBeUndefined();
          }
          for (let d = start; d <= addDays(today, 3); d = addDays(d, 1)) {
            expect(view.pred && today > view.pred.to && view.day(d).late).toBeFalsy();
            expect(lateAdvice(view, today, d)).toBeNull();
          }
        }
      }
    }
    expect(past).toBeGreaterThan(3);
  });

  it('también con una sola regla anterior: no inventa una fecha', () => {
    const view = overview([...bleed('2026-03-30', 4), ...bleed(START, 1)], [], START);
    expect(view).toMatchObject({ asking: { start: START }, pred: null, lengths: [] });
  });

  it('la cuenta de panditos que ya se conocen incluye el que está en duda', () => {
    for (const logs of [regular, early(1), early(3)]) expect(countNoted(overview(logs, [], '2026-04-15'))).toBe(countCycles(logs, '2026-04-15'));
  });

  it('la pregunta dice de qué sangrado habla, también al día siguiente', () => {
    const view = overview(early(1), [], '2026-04-14');
    expect(askNote(view)).toEqual({ text: 'El sangrado del 13 abr llegó 14 días después de tu regla anterior.', action: '¿Es una regla?' });
    expect(fixNote(early(1).find((l) => l.date === START), view)?.text).toBe('Han pasado 14 días desde tu regla anterior.');
    expect(askNote(overview(regular, [], '2026-04-14'))).toBeNull();
  });

  it('en historias al azar solo cambia este caso, y entonces todo es como sin ese sangrado', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    let asked = 0;
    for (let n = 0; n < 4000; n++) {
      const logs: DayLog[] = [];
      let start = '2026-01-05';
      for (let c = 0; c < 1 + random() * 6; c++) {
        for (const l of bleed(start, 1 + Math.floor(random() * 6), random() < 0.3 ? 'light' : 'medium')) {
          const roll = random();
          if (roll < 0.9) logs.push(roll < 0.05 ? { ...l, flow: 'spotting' } : roll < 0.08 ? { ...l, flow: 'some' } : l);
        }
        start = addDays(start, random() < 0.3 ? 10 + Math.floor(random() * 12) : 22 + Math.floor(random() * 30));
      }
      if (!logs.length) continue;
      if (random() < 0.2) logs[logs.length - 1].period = random() < 0.5;
      const today = addDays(logs[logs.length - 1].date, Math.floor(random() * 10));
      const pauses = random() < 0.1 ? [{ from: '2026-02-01', to: '2026-02-20' }] : [];
      const view = overview(logs, pauses, today);
      const all = periods(logs);
      const last = all[all.length - 1];
      if (!view.asking) {
        expect(view.cycles.map((c) => c.start)).toEqual(all.map((p) => p.start));
        if (!view.rest) expect(view.pred).toEqual(predictNext(all.map((p) => p.start), view.said));
        continue;
      }
      asked++;
      expect(view.asking.start).toBe(last.start);
      expect(diffDays(last.start, today)).toBeLessThan(7);
      expect(view.pred && (today > view.pred.to || (!view.pred.wide && last.start >= view.pred.from))).toBeFalsy(); // la duda acaba antes que las fechas
      expect(lateAdvice(view, today)).toBeNull();
      const rest = logs.filter((l) => !(l.flow !== 'spotting' && l.date >= last.start));
      const dates = Array.from({ length: 60 }, (_, i) => addDays(last.start, i - 40)).filter((d) => d < last.start || d > today);
      expect(facts(view, dates)).toEqual(facts(overview(rest, pauses, today), dates));
    }
    expect(asked).toBeGreaterThan(50);
  });
});

describe('una duda, un solo sitio para contestar', () => {
  const logs = ['2026-01-05', '2026-02-02', '2026-03-02'].flatMap((s) => bleed(s, 4));
  const START = '2026-03-16';
  const seen = (all: DayLog[], date: string, today = date) => {
    const view = overview(all, [], today);
    return { asked: askedOn(date, view), line: lineOn(date, all.find((l) => l.date === date), view) };
  };

  it('si lo pregunta el titular, la línea bajo el sangrado solo responde, también al día siguiente', () => {
    const early = [...logs, ...bleed(START, 1)];
    expect(seen(early, START)).toEqual({ asked: '¿Es una regla?', line: { text: 'Han pasado 14 días desde tu regla anterior.', action: 'Responder' } });
    expect(seen(early, '2026-03-17')).toEqual({ asked: '¿Es una regla?', line: { text: 'El sangrado del 16 mar llegó 14 días después de tu regla anterior.', action: 'Responder' } });
  });

  it('si el titular no pregunta, lo hace la línea', () => {
    expect(seen([...logs, ...bleed(START, 4)], START, '2026-03-20')).toMatchObject({ asked: '¿Es una regla?', line: { action: '¿Es una regla?' } });
    expect(seen([...logs, ...bleed('2026-05-04', 1)], '2026-05-04')).toMatchObject({ asked: '¿Faltó alguna?', line: { action: '¿Faltó alguna?' } });
  });

  it('sin duda, o ya contestada, no se pregunta nada', () => {
    expect(seen(logs, '2026-03-02')).toEqual({ asked: undefined, line: null });
    expect(seen([...logs, { ...bleed(START, 1)[0], period: false }], START)).toMatchObject({ asked: undefined, line: { action: 'Cambiar' } });
  });
});

describe('fixNote', () => {
  const view = (logs: DayLog[]) => overview(logs, [], '2026-12-31');
  const logs = ['2026-01-05', '2026-02-02', '2026-02-16'].flatMap((s) => bleed(s, 3));
  const note = (date: string, fix: Partial<DayLog> = {}) => {
    const all = logs.map((l) => (l.date === date ? { ...l, ...fix } : l));
    return fixNote(all.find((l) => l.date === date), view(all));
  };

  it('pregunta si hay duda, cuenta lo corregido y, si no hay nada que decir, calla', () => {
    expect(note('2026-02-16')).toEqual({ text: 'Han pasado 14 días desde tu regla anterior.', action: '¿Es una regla?' });
    expect(note('2026-02-16', { period: false })).toEqual({ text: 'Dijiste que este sangrado no es una regla.', action: 'Cambiar' });
    expect(note('2026-02-02', { period: true, counts: false })?.text).toBe('Dijiste que tu regla empezó este día. Pediste no contar este ciclo.');
    expect(note('2026-02-02')).toBeNull();
    expect(note('2026-02-16', { flow: 'none', period: false })).toBeNull();
    expect(fixNote(undefined, view(logs))).toBeNull();
  });

  it('la respuesta a «¿Faltó alguna?» se ve en ese mismo día', () => {
    const long = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-04-27'].flatMap((s) => bleed(s, 3));
    const said = (counts?: boolean) => {
      const all = long.map((l) => (l.date === '2026-03-02' ? { ...l, counts } : l));
      return fixNote(all.find((l) => l.date === '2026-04-27'), view(all));
    };
    expect(said()?.action).toBe('¿Faltó alguna?');
    expect(said(true)).toEqual({ text: 'El ciclo anterior cuenta: lo elegiste tú.', action: 'Cambiar' });
    expect(said(false)).toEqual({ text: 'El ciclo anterior no cuenta: lo elegiste tú.', action: 'Cambiar' });
  });
});

describe('ahora no estimar', () => {
  const starts = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'];
  const logs = starts.flatMap((s) => bleed(s, 5));

  it('en pausa no hay fases, ventana, predicción ni retraso en ningún día', () => {
    const view = overview(logs, [{ from: '2026-04-10' }], '2026-06-30');
    expect(view.rest).toBe('paused');
    expect(view.pred).toBeNull();
    for (let i = 0; i < 200; i++) {
      expect(view.day(addDays('2026-01-01', i))).toMatchObject({ phase: 'sin estimar', cycleDay: null, fertile: false, late: false, outside: false });
    }
    expect(view.cycles).toHaveLength(4); // el historial sigue
    expect(waitText(view)).toContain('Tu diario sigue');
  });

  it('al volver espera a la próxima regla, y los ciclos que tocan la pausa no cuentan', () => {
    const pause = [{ from: '2026-04-10', to: '2026-06-20' }];
    const bled = [...logs, ...bleed('2026-05-01', 4)];
    const back = overview(bled, pause, '2026-06-25');
    expect(back.rest).toBe('resuming');
    expect(back.pred).toBeNull();
    expect(back.day('2026-06-25')).toMatchObject({ phase: 'sin estimar', late: false });
    expect(waitText(back)).toContain('próxima regla');

    const next = overview([...bled, ...bleed('2026-07-01', 4)], pause, '2026-07-10');
    expect(next.rest).toBeNull();
    expect(next.lengths).toEqual([28, 28, 28, 32, 61]);
    expect(next.cycles.map((c) => c.counts)).toEqual([true, true, true, false, false, true]);
    expect(next.pred).toMatchObject({ lastStart: '2026-07-01', length: 28, cyclesUsed: 3 });
    expect(missedText(next.lengths, next.said)).toBeNull();
    expect(cycleTags(next.cycles[4])).toEqual(['No cuenta: en pausa']);
    expect(next.day('2026-05-02')).toMatchObject({ phase: 'sin estimar', length: 61, paused: true });
    expect(pastNote(next.day('2026-05-02'))).toBe('Este ciclo duró 61 días. Coincidió con una pausa, así que no lo estimo.');
    expect(next.day('2026-02-10').phase).toBe('folicular');
    expect(next.day('2026-07-10').phase).toBe('folicular');
  });

  it('un ciclo de la pausa se puede contar si se pide', () => {
    const asked = logs.map((l) => (l.date === '2026-02-02' ? { ...l, counts: true } : l));
    const { cycles } = overview(asked, [{ from: '2026-02-10', to: '2026-02-12' }], '2026-04-05');
    expect(cycles[1].counts).toBe(true);
  });

  it('en pausa no hay dudas que preguntar', () => {
    const odd = [...logs, ...bleed('2026-04-15', 3)];
    expect(doubtOn('2026-04-15', overview(odd, [], '2026-04-15'))).not.toBeNull();
    expect(doubtOn('2026-04-15', overview(odd, [{ from: '2026-04-15' }], '2026-04-15'))).toBeNull();
    expect(doubtOn('2026-04-15', overview(odd, [{ from: '2026-04-02', to: '2026-04-05' }], '2026-04-15'))).toBeNull();
  });

  it('sin pausas ni correcciones da lo mismo que antes', () => {
    const view = overview(logs, [], '2026-04-10');
    const pred = predictNext(starts);
    expect(view.pred).toEqual(pred);
    expect(view.rest).toBeNull();
    for (let i = 0; i < 130; i++) {
      const d = addDays('2026-01-01', i);
      expect(view.day(d)).toEqual(phaseOn(d, logs, starts, pred));
    }
  });
});

describe('dueUntil', () => {
  const pred = predictNext(['2026-10-01', '2026-10-29', '2026-11-26'])!;

  it('solo dentro de las fechas esperadas, con el primer y el último día incluidos', () => {
    const until = dueUntil(pred, pred.from);
    expect(until).toMatch(/^hasta el \d+ /);
    expect(dueUntil(pred, pred.to)).toBe(until);
    expect(dueUntil(pred, addDays(pred.from, -1))).toBeNull();
    expect(dueUntil(pred, addDays(pred.to, 1))).toBeNull();
    expect(dueUntil(null, pred.from)).toBeNull();
    expect(dueUntil(pred, pred.from, pred.to)).toBeNull(); // al mirar otro día, las fechas de siempre
  });
});

describe('la próxima regla en el calendario, si cae en otro mes', () => {
  const regular = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'].flatMap((s) => bleed(s, 5));
  const TODAY = '2026-04-08';
  const view = overview(regular, [], TODAY); // abril y quizá mayo
  const { from, to } = view.pred!;
  const month = (iso: string) => ({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 });

  it('da las fechas y el mes al que lleva, antes y después de él', () => {
    for (const seen of [{ y: 2026, m: 1 }, { y: 2026, m: 7 }, { y: 2027, m: month(from).m }]) {
      expect(nextAway(view, seen, TODAY)).toEqual({ from, to, due: null, month: null });
    }
    const next = overview([...regular, ...bleed('2026-04-27', 3)], [], '2026-04-29');
    expect(nextAway(next, null, '2026-04-29')).toEqual({ from: next.pred!.from, to: next.pred!.to, due: null, month: { y: 2026, m: 4 } });
  });

  it('si algún día de esas fechas está a la vista, no se repite', () => {
    expect(nextAway(view, month(from), TODAY)).toBeNull();
    expect(nextAway(view, month(to), TODAY)).toBeNull();
    expect(nextAway(view, null, TODAY)).toBeNull();
  });

  it('dentro de las fechas dice hasta cuándo y lleva a este mes', () => {
    expect(nextAway(view, { y: 2026, m: 7 }, to)).toEqual({ from, to, due: dueUntil(view.pred, to), month: null });
  });

  it('calla en pausa, con retraso, sin predicción y si el margen no orienta', () => {
    const away = { y: 2026, m: 9 };
    expect(nextAway(overview(regular, [{ from: '2026-04-05' }], TODAY), away, TODAY)).toBeNull();
    expect(nextAway(overview(regular, [{ from: '2026-04-01', to: '2026-04-05' }], TODAY), away, TODAY)).toBeNull();
    expect(nextAway(overview(regular, [], addDays(to, 1)), away, addDays(to, 1))).toBeNull();
    expect(nextAway(overview(bleed('2026-03-30', 5), [], TODAY), away, TODAY)).toBeNull();
    const wide = overview(['2025-12-06', '2025-12-30', '2026-02-02', '2026-02-24', '2026-03-31'].flatMap((s) => bleed(s, 4)), [], TODAY);
    expect(wide.pred?.wide).toBe(true);
    expect(nextAway(wide, away, TODAY)).toBeNull();
  });

  it('con un sangrado en duda, las fechas son las de antes de él', () => {
    const doubt = overview([...regular, ...bleed('2026-04-13', 1)], [], '2026-04-13');
    expect(doubt.asking).toBeDefined();
    expect(nextAway(doubt, { y: 2026, m: 9 }, '2026-04-13')).toMatchObject({ from, to });
  });
});

describe('regla de duración desconocida', () => {
  const day = (date: string, extra: Partial<DayLog> = {}): DayLog => ({ date, symptoms: [], updatedAt: 0, ...extra });
  const first = day('2026-01-05', { flow: 'some', atLeast: true });
  const at = (logs: DayLog[], date: string) => overview(logs, [], '2026-02-10').day(date);

  it('dura al menos lo anotado, hasta que se anota algo más o que ya no había sangrado', () => {
    expect(periods([first])).toEqual([{ start: '2026-01-05', days: 1, atLeast: true }]);
    expect(periods([first, ...bleed('2026-01-06', 2)])).toEqual([{ start: '2026-01-05', days: 3 }]);
    expect(periods([first, day('2026-01-06', { flow: 'none' })])).toEqual([{ start: '2026-01-05', days: 1 }]);
    expect(periods([first, day('2026-01-06', { pain: 3 })])[0].atLeast).toBe(true);
  });

  it('los días siguientes no se dan por terminados: sin fase hasta el 7, con el día del ciclo', () => {
    const logs = [first, ...bleed('2026-02-02', 4)];
    expect(at(logs, '2026-01-05').phase).toBe('menstrual');
    for (const d of ['2026-01-06', '2026-01-11']) expect(at(logs, d)).toMatchObject({ phase: 'sin estimar', cycleDay: diffDays('2026-01-05', d) + 1 });
    expect(at(logs, '2026-01-12').phase).toBe('folicular');
    expect(pastNote(at(logs, '2026-01-06'))).toBe('Este ciclo duró 28 días.');
    const now = [...bleed('2026-01-05', 4), day('2026-02-02', { flow: 'some', atLeast: true })];
    expect(at(now, '2026-02-04')).toMatchObject({ phase: 'sin estimar', cycleDay: 3 });
    expect(at(now, '2026-02-10').phase).toBe('folicular');
  });

  it('guardar otra cosa de ese día, o detallarlo, no inventa cuánto duró', () => {
    const [log] = carryFix([first], first.date, day(first.date, { flow: 'heavy', pain: 4 }));
    expect(log).toMatchObject({ flow: 'heavy', pain: 4, atLeast: true });
  });
});

describe('sin nada anotado desde el último sangrado', () => {
  const day = (date: string, extra: Partial<DayLog> = {}): DayLog => ({ date, symptoms: [], updatedAt: 0, ...extra });
  const before = ['2026-01-05', '2026-02-02'].flatMap((s) => bleed(s, 5));
  const at = (extra: DayLog[], date: string, today = date) => overview([...before, ...extra], [], today).day(date);
  const start = bleed('2026-03-02', 1);

  it('hasta el día 7 no se nombra fase: la regla pudo seguir', () => {
    for (const d of ['2026-03-03', '2026-03-08']) expect(at(start, d)).toMatchObject({ phase: 'sin estimar', cycleDay: diffDays('2026-03-02', d) + 1, open: true });
    expect(dayTitle(at(start, '2026-03-03'))).toBe('Día 2 del ciclo');
    expect(at(start, '2026-03-09')).toMatchObject({ phase: 'folicular', cycleDay: 8 });
    expect(at(start, '2026-03-09').open).toBeUndefined();
    expect(at(start, '2026-03-02').phase).toBe('menstrual');
  });

  it('una nota o un dolor sin sangrado no dicen que terminara', () => {
    expect(at([...start, day('2026-03-03', { pain: 7, notes: 'mal' })], '2026-03-03').phase).toBe('sin estimar');
  });

  it('con «Ninguno» o «Manchado», ese día o antes, la fase de siempre', () => {
    for (const flow of ['none', 'spotting'] as const) {
      const logs = [...start, day('2026-03-04', { flow })];
      expect(at(logs, '2026-03-04').phase).toBe('folicular');
      expect(at(logs, '2026-03-06').phase).toBe('folicular');
      expect(at(logs, '2026-03-03', '2026-03-06').phase).toBe('sin estimar'); // de ese día aún no se sabe
    }
  });

  it('igual en un ciclo terminado, y con «No lo sé»', () => {
    expect(at([], '2026-01-10', '2026-03-01')).toMatchObject({ phase: 'sin estimar', cycleDay: 6, length: 28 });
    expect(at([], '2026-01-12', '2026-03-01').phase).toBe('folicular');
    const unknown = [day('2026-03-02', { flow: 'some', atLeast: true })];
    expect(at(unknown, '2026-03-04')).toMatchObject({ phase: 'sin estimar', open: true });
    // Dicho algo más tarde, ya no se pregunta, pero sigue sin saberse cuándo terminó.
    const later = at([...unknown, day('2026-03-04', { flow: 'none' })], '2026-03-05');
    expect(later.phase).toBe('sin estimar');
    expect(later.open).toBeUndefined();
  });
});

describe('solo ciclos tan largos que quizá falte una regla', () => {
  const see = (...starts: string[]) => overview(starts.flatMap((s) => bleed(s, 4)), [], '2026-12-24');
  const from = (...lengths: number[]) => {
    const starts = ['2026-12-20'];
    for (const n of [...lengths].reverse()) starts.unshift(addDays(starts[0], -n));
    return see(...starts);
  };
  const mark = (starts: string[], said: Record<number, boolean>) =>
    overview(starts.flatMap((s, i) => bleed(s, 4).map((l, k) => (k || said[i] === undefined ? l : { ...l, counts: said[i] }))), [], '2026-12-24');

  it('uno de más de 45 días sin confirmar no da fechas ni media, y se dice', () => {
    const view = from(160);
    expect(view.pred).toBeNull();
    expect(meanLength(view.lengths, view.said)).toBeNull();
    expect(counted(view.lengths, view.said)).toEqual([]);
    expect(waitText(view)).toBe('Entre tus reglas pasan 160 días: quizá falte alguna en medio. Puedes añadirla o decirme que fue así.');
    // También cuando la última queda lejos: la duda no se tapa.
    expect(waitText(overview([...bleed('2026-03-01', 4), ...bleed('2026-08-08', 4)], [], '2026-12-24'))).toContain('quizá falte alguna');
    expect(missedText(view.lengths, view.said, true)).toBe('Entre tus reglas pasan 160 días: quizá falte alguna en medio.'); // en pausa
    expect(missedText(view.lengths, view.said)).toBe('Entre tus reglas pasan 160 días: quizá falte alguna en medio. Si la recuerdas, añádela. Si fue así, dímelo y lo uso para estimar.');
    expect(cycleTags(view.cycles[0])).toEqual(['No cuenta: quizá falta una regla']);
    expect(unsureCycles(view).map((c) => c.length)).toEqual([160]);
    expect(from(45).pred?.length).toBe(45); // justo 45
  });

  it('se pregunta en el día en que terminó, y confirmado se usa', () => {
    const view = from(160);
    expect(doubtOn('2026-12-20', view)).toEqual({ kind: 'long', days: 160 });
    expect(longBefore('2026-12-20', view)?.length).toBe(160);
    const yes = mark([addDays('2026-12-20', -160), '2026-12-20'], { 0: true });
    expect(yes.pred?.length).toBe(160);
    expect(meanLength(yes.lengths, yes.said)).toBe(160);
    expect(doubtOn('2026-12-20', yes)).toBeNull();
    expect(longBefore('2026-12-20', yes)?.said).toBe(true); // para poder cambiarlo
    expect(unsureCycles(yes)).toEqual([]);
    const no = mark([addDays('2026-12-20', -160), '2026-12-20'], { 0: false });
    expect(no.pred).toBeNull();
    expect(waitText(no)).toContain('ningún ciclo que cuente');
  });

  it('dos o tres así tampoco, también si uno parece el doble; con cuatro es lo suyo', () => {
    for (const lengths of [[60, 62], [60, 62, 61], [50, 160]]) {
      const view = from(...lengths);
      expect(view.pred, lengths.join()).toBeNull();
      expect(unsureCycles(view).map((c) => c.length)).toEqual(lengths);
      expect(waitText(view)).toContain('quizá falte alguna en medio');
    }
    expect(from(60, 62, 61, 60).pred?.length).toBe(61);
    const starts = [addDays('2026-12-20', -122), addDays('2026-12-20', -62), '2026-12-20'];
    expect(mark(starts, { 0: true }).pred?.length).toBe(61);
  });

  it('con alguno de 45 días o menos sigue como estaba, aunque el último sea largo', () => {
    expect(from(28, 160).pred?.length).toBe(28);
    expect(from(160, 28).pred?.length).toBe(28);
    expect(from(28, 60).pred).toMatchObject({ length: 44, wide: true });
  });

  it('en pausa no se pregunta', () => {
    const logs = [...bleed('2026-01-05', 4), ...bleed('2026-06-05', 4)];
    expect(unsureCycles(overview(logs, [{ from: '2026-12-01' }], '2026-12-24'))).toEqual([]);
    expect(unsureCycles(overview(logs, [{ from: '2026-02-01', to: '2026-04-01' }], '2026-12-24'))).toEqual([]);
  });
});

describe('consejo durante una visita', () => {
  const TODAY = '2026-12-24';
  const view = (...days: number[]) => overview(days.flatMap((n) => bleed(addDays(TODAY, -n), 4)), [], TODAY);
  const text = (v: ReturnType<typeof view>) => lateAdvice(v, TODAY);

  it('sale en cuanto hace falta y, si deja de hacer falta, no deja un hueco ni juzga', () => {
    const late = view(68, 40);
    const seen = adviceSeen(late, text(late))!;
    expect(seen.text).toBe(text(late));
    expect(adviceSeen(view(), null)).toBeUndefined();
    // Sin consejo al abrir y con él después: el de ahora.
    expect(adviceSeen(late, text(late), undefined)?.text).toMatch(/^Es frecuente/);
    const bled = adviceSeen(view(68, 40, 0), null, seen)!;
    expect(bled.text).toBe('Ya está anotado. Si algo te preocupa, aquí tienes'); // sigue el enlace: «cuándo consultar»
    expect(bled.settled).toBe(true);
    // Y si vuelve a hacer falta, vuelve.
    expect(adviceSeen(late, text(late), bled)?.text).toBe(text(late));
  });

  it('desde 90 días el de consultar se queda hasta la próxima visita', () => {
    const long = view(128, 100);
    const seen = adviceSeen(long, text(long))!;
    expect(adviceSeen(view(128, 100, 0), null, seen)).toEqual(seen);
    expect(seen.text).toContain('conviene comentarlo en una consulta');
  });

  it('si calla sin un sangrado nuevo, no dice que lo haya', () => {
    const late = view(68, 40);
    const seen = adviceSeen(late, text(late))!;
    expect(adviceSeen(view(68), null, seen)).toEqual(seen);
  });
});

describe('consejo cuando la regla no llega', () => {
  const TODAY = '2026-12-24';
  const ago = (...days: number[]) => days.flatMap((n) => bleed(addDays(TODAY, -n), 4));
  const said = (logs: DayLog[], pauses: { from: string; to?: string }[] = [], date = TODAY) => lateAdvice(overview(logs, pauses, TODAY), TODAY, date);

  it('con retraso, el de siempre', () => {
    expect(said(ago(68, 40))).toMatch(/^Es frecuente que la regla varíe/);
    expect(said(ago(48, 20))).toBeNull();
  });

  it('desde 45 días tras la última regla anotada, aunque no haya predicción', () => {
    const text = 'Han pasado 45 días o más desde la última regla anotada. Es frecuente que la regla varíe. Si podría haber embarazo';
    expect(said(ago(44))).toBeNull();
    expect(said(ago(45))).toContain(text); // una sola regla
    expect(said(ago(210, 50))).toContain(text); // un ciclo sin confirmar
    expect(said(ago(100))).toContain('conviene comentarlo en una consulta');
    expect(said([])).toBeNull();
  });

  it('con ciclos largos confirmados o habituales espera a que pase su fecha', () => {
    /** Ciclos de esas duraciones, con el último inicio hace `now` días; `yes`, los confirmados. */
    const past = (lengths: number[], now: number, yes: number[] = []) => {
      const back = lengths.map((_, i) => now + lengths.slice(i).reduce((a, b) => a + b, 0));
      return [...back, now].flatMap((n, i) => bleed(addDays(TODAY, -n), 4).map((l, k) => (!k && yes.includes(i) ? { ...l, counts: true } : l)));
    };
    for (const [lengths, yes] of [[[60], [0]], [[60, 62, 61], [2]], [[60, 62, 61, 60], []], [[28, 60, 62, 61, 60], []]] as const) {
      const view = overview(past([...lengths], 50, [...yes]), [], TODAY);
      const wait = diffDays(view.pred!.lastStart, view.pred!.to);
      const at = (now: number) => said(past([...lengths], now, [...yes]));
      expect(at(50), lengths.join()).toBeNull();
      expect(at(wait), lengths.join()).toBeNull();
      expect(at(wait + 1), lengths.join()).toMatch(/^Es frecuente que la regla varíe/);
      expect(at(90), lengths.join()).toContain('conviene comentarlo en una consulta');
    }
    // Con uno suelto, o sin confirmar y con pocos, pudo faltar una regla: el consejo sale igual.
    for (const [lengths, yes] of [[[40, 60], [1]], [[56, 28, 56], []], [[28, 60], []]] as const) {
      const logs = past([...lengths], 46, [...yes]);
      expect(TODAY <= overview(logs, [], TODAY).pred!.to, lengths.join()).toBe(true);
      expect(said(logs), lengths.join()).toContain('Han pasado 45 días o más');
    }
    // El de 90 días sale aunque la fecha quede más lejos.
    expect(said(past([85], 90, [0]))).toContain('conviene comentarlo en una consulta');
  });

  it('también si la predicción queda aún lejos, porque se confirmó un ciclo muy largo', () => {
    const logs = ago(210, 50).map((l, i) => (i ? l : { ...l, counts: true }));
    expect(overview(logs, [], TODAY).pred?.to! > TODAY).toBe(true);
    expect(said(logs)).toContain('Han pasado 45 días o más');
  });

  it('calla en pausa, al volver de ella, mientras sigue la regla y en los días de antes', () => {
    expect(said(ago(60), [{ from: '2026-12-01' }])).toBeNull();
    expect(said(ago(60), [{ from: '2026-12-01', to: '2026-12-10' }])).toBeNull();
    expect(said(bleed(addDays(TODAY, -60), 61))).toBeNull();
    expect(said(ago(60), [], addDays(TODAY, -30))).toBeNull();
  });
});

describe('respuesta retirada desde otro día de la regla', () => {
  it('no reaparece al volver a sangrar el día que la guardaba apagada', () => {
    const save = (all: DayLog[], date: string, flow: DayLog['flow']) => {
      const changed = carryFix(all, date, bleed(date, 1, flow)[0]);
      return all.map((l) => changed.find((c) => c.date === l.date) ?? l);
    };
    const fix = (all: DayLog[], date: string, change: Parameters<typeof applyFix>[2]) => {
      const changed = applyFix(all, date, change);
      return all.map((l) => changed.find((c) => c.date === l.date) ?? l);
    };
    let logs = [...bleed('2026-03-01', 3), ...bleed('2026-04-20', 1)];
    logs = save(fix(logs, '2026-03-01', { counts: false }), '2026-03-01', 'none');
    expect(periods(logs)[0]).toMatchObject({ start: '2026-03-02', said: false });
    for (const counts of [undefined, true]) {
      // Contestado desde el tercer día: ni el inicio ni el día apagado lo tienen ya.
      const said = fix(logs, '2026-03-03', { counts });
      expect(periods(said)[0].said).toBe(counts);
      const [back] = periods(save(said, '2026-03-01', 'medium'));
      expect([back.start, back.said]).toEqual(['2026-03-01', counts]);
    }
  });
});

describe('ciclo confirmado que se parte', () => {
  const starts = ['2026-03-01', '2026-08-08'];
  const logs = starts.flatMap((s) => bleed(s, 3)).map((l) => (l.date === starts[0] ? { ...l, counts: true } : l));
  const put = (all: DayLog[], date: string, log?: DayLog) => {
    const changed = carryFix(all, date, log);
    return [...all.filter((l) => l.date !== date && !changed.some((c) => c.date === l.date)), ...changed];
  };
  const see = (all: DayLog[]) => periods(all).map((p) => [p.start, p.said]);

  it('lo confirmado era de aquel ciclo: el nuevo no lo hereda', () => {
    expect(see(put(logs, '2026-05-20', bleed('2026-05-20', 1)[0]))).toEqual([['2026-03-01', undefined], ['2026-05-20', undefined], ['2026-08-08', undefined]]);
    const spot = [...logs, ...bleed('2026-05-20', 1, 'spotting')];
    const fixed = applyFix(spot, '2026-05-20', { period: true });
    expect(fixed.find((l) => l.date === '2026-03-01')?.counts).toBeUndefined();
    expect(fixed).toHaveLength(2);
  });

  it('«No contar» por si falta una regla se va al añadirla; por otra razón, se respeta', () => {
    const other = '2026-05-20';
    const plain = starts.flatMap((s) => bleed(s, 3));
    const mark = (change: Parameters<typeof applyFix>[2]) => {
      const changed = applyFix(plain, starts[0], change);
      return plain.map((l) => changed.find((c) => c.date === l.date) ?? l);
    };
    const gap = mark({ counts: false, gap: true });
    expect(see(gap)[0]).toEqual([starts[0], false]);
    expect(see(put(gap, other, bleed(other, 1)[0]))[0]).toEqual([starts[0], undefined]);
    expect(put(gap, other, bleed(other, 1)[0]).find((l) => l.date === starts[0])?.gap).toBeUndefined();
    // Las de antes de existir la marca no dicen por qué: se quedan.
    expect(see(put(mark({ counts: false }), other, bleed(other, 1)[0]))[0]).toEqual([starts[0], false]);
    // Si no se parte, sigue; y contestar otra cosa, o quitarla, se lleva la marca.
    expect(see(put(gap, '2026-03-04', bleed('2026-03-04', 1)[0]))[0]).toEqual([starts[0], false]);
    for (const change of [{ counts: false }, { counts: true }, { counts: undefined }])
      expect(applyFix(gap, starts[0], change).find((l) => l.date === starts[0])?.gap).toBeUndefined();
  });

  it('esa marca va con la respuesta: pasa al nuevo inicio, se guarda apagada y vuelve', () => {
    const gap = starts.flatMap((s) => bleed(s, 3)).map((l) => (l.date === starts[0] ? { ...l, counts: false, gap: true } : l));
    const moved = put(gap, starts[0], bleed(starts[0], 1, 'none')[0]);
    expect(moved.find((l) => l.date === '2026-03-02')).toMatchObject({ counts: false, gap: true });
    expect(moved.find((l) => l.date === starts[0])).toMatchObject({ off: { counts: false, gap: true } });
    const back = put(moved, starts[0], bleed(starts[0], 1)[0]);
    expect(back.find((l) => l.date === starts[0])).toMatchObject({ counts: false, gap: true });
    expect(back.find((l) => l.date === '2026-03-02')?.gap).toBeUndefined();
  });

  it('si no se parte, sigue confirmado: al completar la regla o mover un inicio', () => {
    expect(see(put(logs, '2026-03-04', bleed('2026-03-04', 1)[0]))[0]).toEqual(['2026-03-01', true]);
    expect(see(put(logs, '2026-08-07', bleed('2026-08-07', 1)[0]))).toEqual([['2026-03-01', true], ['2026-08-07', undefined]]);
  });
});
