import { describe, expect, it } from 'vitest';
import { applyFix, carryFix, isBleeding, periods, same, type DayLog, type Flow } from './cycle';
import { addDays, diffDays } from './dates';
import { importedText, importText, mergeCopy, undoLogs, undoneText, undoPauses, undoSymptoms, type Stored } from './merge';
import type { Pause } from './pause';
import { DEFAULT_SYMPTOMS } from './symptoms';

const NOW = Date.UTC(2026, 4, 30);
const day = (date: string, updatedAt: number, rest: Partial<DayLog> = {}): DayLog => ({ date, symptoms: [], updatedAt, ...rest });
const has = (logs: DayLog[], symptoms = DEFAULT_SYMPTOMS): Stored => ({ logs, symptoms, pauses: [] });
const merge = (mine: DayLog[], copy: DayLog[]) => mergeCopy(has(mine), has(copy), NOW);
/** Todo lo que queda después de importar. */
const after = (mine: DayLog[], copy: DayLog[]) => {
  const { logs } = merge(mine, copy);
  return [...mine.filter((l) => !logs.some((c) => c.date === l.date)), ...logs].sort((a, b) => (a.date < b.date ? -1 : 1));
};

describe('qué registro vale al importar', () => {
  const old = day('2026-05-01', 100, { notes: 'vieja' });
  const recent = day('2026-05-01', 200, { notes: 'nueva' });

  it('gana el más reciente, esté donde esté', () => {
    expect(merge([recent], [old])).toMatchObject({ logs: [], added: 0, updated: 0, kept: 1 });
    expect(merge([old], [recent])).toMatchObject({ logs: [recent], added: 0, updated: 1, kept: 0 });
  });

  it('si empatan, o dicen lo mismo, no cambia nada ni se cuenta', () => {
    for (const copy of [{ ...recent, notes: 'otra' }, { ...recent, updatedAt: 999 }, { ...recent, updatedAt: 1 }, { ...recent, medication: undefined }]) {
      expect(merge([recent], [copy])).toMatchObject({ logs: [], added: 0, updated: 0, kept: 0, changes: false });
    }
  });

  it('un día que aquí no está entra, también si se borró después de hacer la copia', () => {
    expect(merge([], [old])).toMatchObject({ logs: [old], added: 1, updated: 0, kept: 0, changes: true });
  });

  it('una fecha de cambio que aún no ha llegado no gana a nada, y al entrar no se queda con ella', () => {
    const wrong = { ...recent, updatedAt: Date.UTC(2099, 0, 1), notes: 'reloj mal' };
    // Tampoco se dice que lo de aquí sea más reciente: no se sabe.
    expect(merge([old], [wrong])).toMatchObject({ logs: [], updated: 0, kept: 0, doubted: 1 });
    expect(merge([], [wrong]).logs).toEqual([{ ...wrong, updatedAt: 0 }]);
    // Una vez dentro, cualquier copia con una fecha buena puede ponerla al día.
    expect(after(after([], [wrong]), [old])).toEqual([old]);
    // Unas horas de diferencia entre dos relojes no cuentan como error.
    expect(merge([old], [{ ...recent, updatedAt: NOW + 3_600_000 }]).updated).toBe(1);
  });

  it('en la duda manda lo de aquí: un registro propio con la fecha mal se queda', () => {
    for (const updatedAt of [Date.UTC(2099, 0, 1), NaN, undefined as never]) expect(merge([{ ...old, updatedAt }], [recent]).logs).toEqual([]);
  });

  it('si la copia trae dos veces un día, vale el más reciente', () => {
    expect(merge([], [recent, old]).logs).toEqual([recent]);
  });
});

describe('las respuestas al mezclar', () => {
  const bled = (date: string, updatedAt: number, rest: Partial<DayLog> = {}) => day(date, updatedAt, { flow: 'light', ...rest });
  const saidOf = (logs: DayLog[]) => logs.map(({ date, period, counts, from }) => [date.slice(5), period ?? counts, from?.period ?? from?.counts]);

  it('de dos reglas elegidas a menos de 10 días vale la más nueva, y se dice que algo de aquí cambia', () => {
    const mine = [bled('2026-05-01', 100, { period: true })];
    const plan = merge(mine, [bled('2026-05-04', 200, { period: true })]);
    expect(plan).toMatchObject({ added: 1, updated: 0, kept: 0, fixed: 1 });
    expect(after(mine, [bled('2026-05-04', 200, { period: true })]).filter((l) => l.period).map((l) => l.date)).toEqual(['2026-05-04']);
    expect(merge([bled('2026-05-04', 200, { period: true })], mine)).toMatchObject({ added: 1, fixed: 0 });
  });

  it('un día borrado que vuelve recupera su respuesta, sin dejarla repetida en el que la recibió', () => {
    const copy = [bled('2026-05-01', 100, { period: false }), bled('2026-05-02', 100)];
    const mine = [bled('2026-05-02', 200, { period: false, from: { period: '2026-05-01' } })];
    expect(saidOf(after(mine, copy))).toEqual([['05-01', false, undefined], ['05-02', undefined, undefined]]);
  });

  it('si solo cambia el porqué de no contar un ciclo, también se dice', () => {
    const mine = [bled('2026-05-01', 100, { counts: false, gap: true }), bled('2026-05-28', 100)];
    const copy = [bled('2026-05-02', 200, { counts: false, from: { counts: '2026-05-01' } })];
    expect(after(mine, copy)[0]).toMatchObject({ counts: false, gap: undefined });
    expect(merge(mine, copy)).toMatchObject({ added: 1, fixed: 1 });
  });

  it('una respuesta que pasó a otro día no se pierde si ese día llega más nuevo sin ella', () => {
    const mine = [day('2026-05-01', 200, { flow: 'none', off: { period: false } }), bled('2026-05-02', 200, { period: false, from: { period: '2026-05-01' } })];
    const copy = [bled('2026-05-01', 100, { period: false }), bled('2026-05-02', 300, { pain: 4 })];
    const now = after(mine, copy);
    expect(now[1]).toMatchObject({ pain: 4, period: false, from: { period: '2026-05-01' } });
  });

  it('si un ciclo tiene dos respuestas sobre si cuenta, vale la más nueva aunque esté en un día posterior', () => {
    const next = bled('2026-05-28', 50);
    const now = after([bled('2026-05-02', 200, { counts: false }), next], [bled('2026-05-01', 100, { counts: true }), next]);
    expect(periods(now)[0]).toMatchObject({ start: '2026-05-01', said: false });
    expect(now.filter((l) => l.counts !== undefined)).toHaveLength(1);
  });

  it('un ciclo que se parte al entrar una regla deja de tener lo que se dijo del entero, venga de donde venga', () => {
    const whole = [bled('2026-01-05', 100, { counts: true }), bled('2026-03-06', 100)];
    const middle = [bled('2026-01-05', 50), bled('2026-02-04', 100), bled('2026-03-06', 100)];
    for (const now of [after(whole, middle), after(middle, whole)]) {
      expect(periods(now)).toHaveLength(3);
      expect(now.some((l) => l.counts !== undefined)).toBe(false);
    }
  });

  it('lo que se dijo del ciclo ya partido se queda', () => {
    const mine = [bled('2026-01-05', 300, { counts: true }), bled('2026-02-04', 200), bled('2026-03-06', 100)];
    expect(after(mine, [bled('2026-01-05', 100, { counts: true }), bled('2026-03-06', 100)])).toEqual(mine);
  });
});

/** Números al azar que siempre son los mismos. */
function dice(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s >> 8) % n;
  };
}

const FLOWS: (Flow | undefined)[] = ['light', 'medium', 'light', 'heavy', 'spotting', 'none', undefined];

/** Unos cuantos cambios como los de la app: anotar, borrar y corregir. */
function live(logs: DayLog[], roll: (n: number) => number, clock: { t: number }, steps: number, erase = true): DayLog[] {
  let now = logs;
  for (let i = 0; i < steps; i++) {
    const date = addDays('2026-01-01', roll(45));
    const updatedAt = ++clock.t;
    const kind = roll(erase ? 8 : 7);
    const old = now.find((l) => l.date === date);
    const changed =
      kind < 4 ? carryFix(now, date, day(date, updatedAt, { flow: FLOWS[roll(FLOWS.length)], pain: roll(11) }))
      : kind === 4 ? applyFix(now, date, { period: [true, false, undefined][roll(3)] })
      : kind < 7 ? applyFix(now, date, [{ counts: true }, { counts: false }, { counts: false, gap: true }, { counts: undefined }][roll(4)])
      : old ? carryFix(now, date) : [];
    const rest = kind === 7 ? now.filter((l) => l.date !== date) : now;
    now = [...rest.filter((l) => !changed.some((c) => c.date === l.date)), ...changed.map((l) => ({ ...l, updatedAt }))];
  }
  return now.sort((a, b) => (a.date < b.date ? -1 : 1));
}

const near = (logs: DayLog[]) => {
  const chosen = logs.filter((l) => l.period && isBleeding(l));
  return chosen.some((a) => chosen.some((b) => a.date < b.date && diffDays(a.date, b.date) < 10));
};
const repeated = (logs: DayLog[]) =>
  (['period', 'counts'] as const).some((key) => {
    const origins = logs.filter((l) => l[key] !== undefined).map((l) => l.from?.[key] ?? l.date);
    return new Set(origins).size < origins.length;
  });

describe('mezclas al azar', () => {
  const content = ({ date, flow, pain }: DayLog) => ({ date, flow, pain });

  it('dos móviles que siguen por separado: gana lo más nuevo de cada día y nada se contradice', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const roll = dice(seed);
      const clock = { t: 0 };
      const start = live([], roll, clock, 60);
      const [mine, copy] = [live(start, roll, clock, 25), live(start, roll, clock, 25)];
      const now = after(mine, copy);
      for (const date of new Set([...mine, ...copy].map((l) => l.date))) {
        const [a, b] = [mine, copy].map((side) => side.find((l) => l.date === date));
        const best = !a || (b && b.updatedAt > a.updatedAt) ? b! : a;
        expect(content(now.find((l) => l.date === date)!), `${seed} ${date}`).toEqual(content(best));
      }
      expect(near(now), `cerca ${seed}`).toBe(near(mine) && near(now));
      expect(repeated(now) && !repeated(mine) && !repeated(copy), `repetida ${seed}`).toBe(false);
      for (const l of now) if (!isBleeding(l)) expect(l.period ?? l.counts, `sin sangrado ${seed}`).toBeUndefined();
      // Importarla otra vez no cambia nada.
      expect(mergeCopy(has(now), has(copy), NOW).logs, `otra vez ${seed}`).toEqual([]);
      // Y deshacerlo devuelve justo lo que había.
      expect(undoLogs(mine, now, now)).toEqual({ logs: mine, kept: [] });
    }
  });

  it('una copia vieja de este mismo móvil no cambia nada si no se ha borrado ningún día', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const roll = dice(seed);
      const clock = { t: 0 };
      const copy = live([], roll, clock, 60);
      expect(merge(live(copy, roll, clock, 40, false), copy).logs, String(seed)).toEqual([]);
    }
  });

  it('deshacer respeta lo que ella cambió después y tampoco deja contradicciones', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const roll = dice(seed);
      const clock = { t: 0 };
      const start = live([], roll, clock, 60);
      const [mine, copy] = [live(start, roll, clock, 25), live(start, roll, clock, 25)];
      const imported = after(mine, copy);
      const later = live(imported, roll, clock, 6);
      const { logs } = undoLogs(mine, imported, later);
      const at = (side: DayLog[], date: string) => side.find((l) => l.date === date);
      for (const l of later) {
        const was = at(imported, l.date);
        if (l.flow !== was?.flow) expect(at(logs, l.date)?.flow, `${seed} ${l.date}`).toBe(l.flow);
        if (l.pain !== was?.pain) expect(at(logs, l.date)?.pain, `${seed} ${l.date}`).toBe(l.pain);
      }
      for (const l of mine) if (same(at(imported, l.date), at(later, l.date))) expect(content(at(logs, l.date)!)).toEqual(content(l));
      expect(near(logs) && !near(mine) && !near(later), `cerca ${seed}`).toBe(false);
      expect(repeated(logs) && !repeated(mine) && !repeated(later), `repetida ${seed}`).toBe(false);
      for (const l of logs) if (!isBleeding(l)) expect(l.period ?? l.counts, `sin sangrado ${seed}`).toBeUndefined();
    }
  });
});

describe('deshacer una importación', () => {
  const mine = [day('2026-05-01', 100, { pain: 2, notes: 'mía' })];
  const now = [day('2026-05-01', 200, { pain: 6, energy: 3 }), day('2026-05-02', 200, { mood: 4 })];

  it('si solo cambió una cosa de un día, eso se queda y lo demás vuelve', () => {
    const later = [{ ...now[0], sleepHours: 7, updatedAt: 300 }, { ...now[1], notes: 'nueva', updatedAt: 300 }];
    const { logs, kept } = undoLogs(mine, now, later);
    expect(logs.map((l) => JSON.parse(JSON.stringify(l)))).toEqual([
      { date: '2026-05-01', pain: 2, sleepHours: 7, symptoms: [], notes: 'mía', updatedAt: 300 },
      { date: '2026-05-02', symptoms: [], notes: 'nueva', updatedAt: 300 },
    ]);
    expect(kept).toEqual(['2026-05-01', '2026-05-02']);
  });

  it('un día guardado otra vez sin cambios vuelve a estar como antes, y uno borrado no reaparece', () => {
    expect(undoLogs(mine, now, now.map((l) => ({ ...l, updatedAt: 300 })))).toEqual({ logs: mine, kept: [] });
    expect(undoLogs(mine, now, [now[1]])).toEqual({ logs: [], kept: ['2026-05-01'] });
  });

  it('un síntoma que trajo la copia se va, salvo que ya se use: entonces solo se oculta', () => {
    const own = { id: 'c-1', name: 'Migraña', order: 8 };
    const all = [...DEFAULT_SYMPTOMS, own];
    expect(undoSymptoms(DEFAULT_SYMPTOMS, all, all, [])).toEqual(DEFAULT_SYMPTOMS);
    expect(undoSymptoms(DEFAULT_SYMPTOMS, all, all, ['c-1'])).toEqual([...DEFAULT_SYMPTOMS, { ...own, hidden: true }]);
    // Lo que ella quitó después sigue quitado.
    const later = all.map((s) => (s.id === 'c-1' ? { ...s, hidden: true } : s));
    expect(undoSymptoms(DEFAULT_SYMPTOMS, all, later, [])).toEqual(later);
  });
});

describe('deshacer las pausas', () => {
  const mine: Pause[] = [{ from: '2025-01-01', to: '2025-02-01' }];
  const all: Pause[] = [...mine, { from: '2026-03-01' }];
  const undo = (now: Pause[]) => undoPauses(now, mine, all);

  it('la que trajo la copia se va, también si ella solo la terminó', () => {
    expect(undo(all)).toEqual({ pauses: mine, kept: false });
    expect(undo([...mine, { from: '2026-03-01', to: '2026-05-30' }])).toEqual({ pauses: mine, kept: false });
    expect(undo(mine)).toEqual({ pauses: mine, kept: false });
  });

  it('si le cambió otra cosa, se queda y se dice', () => {
    for (const p of [{ from: '2026-03-01', reason: 'embarazo' as const }, { from: '2026-03-01', to: '2026-05-30', reason: 'otro' as const }, { from: '2026-02-20' }])
      expect(undo([...mine, p])).toEqual({ pauses: [...mine, p], kept: true });
  });

  it('una que terminaba y ella retomó también se queda; una suya aparte no se toca ni se nombra', () => {
    expect(undoPauses([{ from: '2026-03-01' }], [], [{ from: '2026-03-01', to: '2026-05-30' }])).toEqual({ pauses: [{ from: '2026-03-01' }], kept: true });
    const own = { from: '2026-05-30' };
    expect(undoPauses([...mine, own], [], mine)).toEqual({ pauses: [own], kept: false });
  });
});

describe('lo que se dice', () => {
  const text = (mine: DayLog[], copy: DayLog[]) => importText(merge(mine, copy)).join(' ');
  const days = (n: number, updatedAt: number, from = 0) => Array.from({ length: n }, (_, i) => day(addDays('2026-05-01', from + i), updatedAt, { pain: updatedAt }));

  it('antes: solo las frases que hacen falta, en singular y en plural', () => {
    expect(text([], days(1, 1))).toBe('Entra 1 día que aquí no está.');
    expect(text(days(2, 1), [...days(2, 2), ...days(3, 2, 5)])).toBe('Entran 3 días que aquí no están. 2 días se actualizan: en la copia son más recientes.');
    expect(text([...days(1, 1), ...days(1, 5, 1)], days(2, 2))).toBe('1 día se actualiza: en la copia es más reciente. 1 día se queda como está: lo tuyo es más reciente.');
    expect(text(days(4, 5), [...days(4, 2), ...days(1, 1, 9)])).toBe('Entra 1 día que aquí no está. 4 días se quedan como están: lo tuyo es más reciente.');
  });

  it('si no cambia nada, lo dice', () => {
    expect(text(days(2, 2), days(2, 2))).toBe('No cambia nada: ya tienes aquí todo lo de esta copia.');
    expect(text(days(2, 5), days(2, 2))).toBe('No cambia nada: lo que tienes aquí es igual o más reciente.');
    // Guardados a la vez y distintos: ni es lo mismo ni es más reciente.
    expect(text(days(1, 2), days(1, 2).map((l) => ({ ...l, pain: 9 })))).toBe('No cambia nada: se queda lo que tienes aquí.');
    const hidden = DEFAULT_SYMPTOMS.map((s, i) => (i ? s : { ...s, hidden: true }));
    expect(importText(mergeCopy(has([], hidden), has([]), NOW))).toEqual(['No cambia nada: se queda lo que tienes aquí.']);
  });

  it('una pausa de la copia que no entra se dice, también si aquí sigue abierta y allí ya terminó', () => {
    const say = (mine: Pause[], copy: Pause[]) => importText(mergeCopy({ ...has([]), pauses: mine }, { ...has([]), pauses: copy }, NOW));
    const [open, ended] = [{ from: '2026-01-01' }, { from: '2026-01-01', to: '2026-02-01' }];
    const none = 'No cambia nada: se queda lo que tienes aquí.';
    const one = 'Una pausa de la copia no entra: coincide con la que tienes aquí.';
    expect(say([open], [ended])).toEqual([none, one]);
    expect(say([ended], [open])).toEqual([none, one]);
    expect(say([open], [{ from: '2026-01-05', to: '2026-01-09' }, { from: '2026-03-01' }])).toEqual([none, '2 pausas de la copia no entran: coinciden con lo que tienes aquí.']);
    expect(say([ended], [ended, { from: '2025-01-01', to: '2025-02-01' }])).toEqual(['Entra 1 pausa.']);
    expect(say([ended], [ended])).toEqual(['No cambia nada: ya tienes aquí todo lo de esta copia.']);
  });

  it('avisa si la copia parece del futuro: quizá el reloj de este móvil va atrasado', () => {
    const later = (n: number) => days(n, 1).map((l) => ({ ...l, updatedAt: NOW + 10 * 86_400_000 }));
    expect(text([], later(1))).toBe('Entra 1 día que aquí no está. 1 día de la copia parece guardado en el futuro: mira si este móvil tiene bien la fecha.');
    expect(text(days(2, 5), later(2))).toBe('No cambia nada: se queda lo que tienes aquí. 2 días de la copia parecen guardados en el futuro: mira si este móvil tiene bien la fecha.');
    expect(text(days(1, 1), later(1))).toBe('No cambia nada: ya tienes aquí todo lo de esta copia.');
  });

  it('nombra las pausas y los síntomas si también cambian', () => {
    const copy = { logs: [], symptoms: [...DEFAULT_SYMPTOMS, { id: 'c-1', name: 'Migraña', order: 8 }], pauses: [{ from: '2026-01-01', to: '2026-02-01' }, { from: '2026-03-01' }] };
    const plan = mergeCopy(has([]), copy, NOW);
    expect(importText(plan)).toEqual(['Entran 2 pausas, y las estimaciones quedarán en pausa.', 'Tu lista de síntomas se completa con la de la copia.']);
    expect(importedText(plan)).toBe('Copia importada. Las estimaciones han quedado en pausa.');
  });

  it('después: lo que entró y, al deshacer, lo que se respetó', () => {
    expect(importedText(merge([], days(1, 1)))).toBe('Copia importada: 1 día nuevo.');
    expect(importedText(merge(days(2, 1), days(5, 2)))).toBe('Copia importada: 3 días nuevos y 2 actualizados.');
    expect(importedText(merge(days(1, 1), days(1, 2)))).toBe('Copia importada: 1 día actualizado.');
    expect(undoneText([], '2026-05-30')).toBeUndefined();
    expect(undoneText([], '2026-05-30', true)).toBe('Deshecho, salvo lo que cambiaste después en la pausa.');
    expect(undoneText(['2026-05-01'], '2026-05-30', true)).toBe('Deshecho, salvo lo que cambiaste después el 1 may y en la pausa.');
    expect(undoneText(['2026-05-01'], '2026-05-30')).toBe('Deshecho, salvo lo que cambiaste después el 1 may.');
    expect(undoneText(['2026-05-01', '2026-05-02'], '2026-05-30')).toBe('Deshecho, salvo lo que cambiaste después en 2 días.');
  });
});
