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
  const old = day('2026-05-01', 100, { pain: 2 });
  const recent = day('2026-05-01', 200, { pain: 7 });

  it('gana el más reciente, esté donde esté', () => {
    expect(merge([recent], [old])).toMatchObject({ logs: [], added: 0, updated: 0, kept: 1 });
    expect(merge([old], [recent])).toMatchObject({ logs: [recent], added: 0, updated: 1, kept: 0 });
  });

  it('si empatan, o dicen lo mismo, no cambia nada ni se cuenta', () => {
    for (const copy of [{ ...recent, pain: 1 }, { ...recent, updatedAt: 999 }, { ...recent, updatedAt: 1 }, { ...recent, medication: undefined }]) {
      expect(merge([recent], [copy])).toMatchObject({ logs: [], added: 0, updated: 0, kept: 0, changes: false });
    }
  });

  it('un día que aquí no está entra, también si se borró después de hacer la copia', () => {
    expect(merge([], [old])).toMatchObject({ logs: [old], added: 1, updated: 0, kept: 0, changes: true });
  });

  it('una fecha de cambio que aún no ha llegado no gana a nada, y al entrar no se queda con ella', () => {
    const wrong = { ...recent, updatedAt: Date.UTC(2099, 0, 1), pain: 10 };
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

describe('un día que está en los dos sitios', () => {
  const at = '2026-05-01';
  const both = (mine: Partial<DayLog>, copy: Partial<DayLog>, list = DEFAULT_SYMPTOMS, theirs = DEFAULT_SYMPTOMS) => {
    const plan = mergeCopy(has([day(at, 100, mine)], list), has([day(at, 200, copy)], theirs), NOW);
    const back = mergeCopy(has([day(at, 200, copy)], theirs), has([day(at, 100, mine)], list), NOW);
    // Da igual desde cuál de los dos se importe.
    if (plan.logs[0] && back.logs[0]) expect(back.logs[0]).toEqual(plan.logs[0]);
    return { plan, log: plan.logs[0] ?? day(at, 100, mine), back: back.logs[0] ?? day(at, 200, copy) };
  };
  const full: Partial<DayLog> = { flow: 'heavy', pain: 0, energy: 1, mood: 5, sleepHours: 7, symptoms: [{ id: 's-1', severity: 2 }], medication: ['ibuprofeno'], notes: 'nota importante' };

  it('lo que el más reciente no trae se conserva, gane quien gane', () => {
    const { log, plan, back } = both(full, { flow: 'light' });
    expect(log).toEqual({ ...day(at, 200), ...full, flow: 'light' });
    expect(back).toEqual(log);
    expect(plan).toMatchObject({ updated: 1, completed: 0, replaced: 1, lost: ['el sangrado'] });
    expect(both(full, {}).plan).toMatchObject({ changes: false, logs: [] });
    expect(both({}, full).plan).toMatchObject({ completed: 1, replaced: 0, lost: [] });
  });

  it('«Ninguno» y 0 son datos: ganan', () => {
    expect(both({ flow: 'heavy', pain: 8 }, { flow: 'none', pain: 0 }).log).toMatchObject({ flow: 'none', pain: 0 });
  });

  it('síntomas, medicación y notas se suman; de un mismo síntoma vale la intensidad más reciente', () => {
    const { log, plan } = both(
      { symptoms: [{ id: 's-1', severity: 3 }, { id: 's-2', severity: 1 }], medication: ['Ibuprofeno', 'hierro'], notes: 'ayer mal' },
      { symptoms: [{ id: 's-3', severity: 2 }, { id: 's-1', severity: 1 }], medication: ['ibuprofeno'], notes: 'hoy bien' },
    );
    expect(log).toMatchObject({ symptoms: [{ id: 's-3', severity: 2 }, { id: 's-1', severity: 1 }, { id: 's-2', severity: 1 }], medication: ['ibuprofeno', 'hierro'], notes: 'hoy bien\nayer mal', updatedAt: 200 });
    expect(plan.lost).toEqual(['la intensidad de algún síntoma']);
  });

  it('el mismo síntoma con otro id, por venir de otro móvil, no se repite', () => {
    const own = (id: string) => [...DEFAULT_SYMPTOMS, { id, name: id === 'c-1' ? 'Migraña' : 'migrana', order: 8 }];
    const { log } = both({ symptoms: [{ id: 'c-1', severity: 3 }], notes: 'x' }, { symptoms: [{ id: 'c-2', severity: 1 }] }, own('c-1'), own('c-2'));
    expect(log.symptoms).toEqual([{ id: 'c-2', severity: 1 }]);
    // Solo cambia el id: para ella no cambia nada.
    expect(both({ symptoms: [{ id: 'c-1', severity: 1 }] }, { symptoms: [{ id: 'c-2', severity: 1 }] }, own('c-1'), own('c-2')).plan).toMatchObject({ logs: [], updated: 0 });
  });

  it('si aquí ya estaba dos veces el mismo síntoma, cuenta la intensidad mayor', () => {
    const list = [...DEFAULT_SYMPTOMS, { id: 'c-1', name: 'Migraña', order: 8 }, { id: 'c-2', name: 'migrana', order: 9 }];
    const twins = [{ id: 'c-1', severity: 1 as const }, { id: 'c-2', severity: 3 as const }];
    expect(both({ symptoms: twins }, { mood: 3 }, list, list).plan).toMatchObject({ completed: 1, replaced: 0, lost: [] });
    expect(both({ symptoms: twins }, { symptoms: [{ id: 'c-1', severity: 3 }] }, list, list).plan.changes).toBe(false);
    expect(both({ symptoms: twins }, { symptoms: [{ id: 'c-1', severity: 1 }] }, list, list).plan.lost).toEqual(['la intensidad de algún síntoma']);
  });

  it('una nota corta que cabe dentro de una palabra de la otra también se conserva', () => {
    expect(both({ notes: 'mal' }, { notes: 'Día normal' }).log.notes).toBe('Día normal\nmal');
  });

  it('un «al menos» sin sangrado no se queda junto a «Ninguno»', () => {
    expect(both({ flow: 'none' }, { pain: 1, atLeast: true }).log.atLeast).toBeUndefined();
  });

  it('si solo cambia el orden, no cambia nada', () => {
    const [a, b] = [{ id: 's-1', severity: 1 as const }, { id: 's-2', severity: 1 as const }];
    expect(both({ symptoms: [a, b], medication: ['x', 'y'], notes: 'uno\ndos' }, { symptoms: [b, a], medication: ['Y', 'x'], notes: 'dos\nuno' }).plan.changes).toBe(false);
  });

  it('con el sangrado vuelve lo que se dijo de él, y si se había apagado, eso manda', () => {
    expect(both({ flow: 'some', atLeast: true, counts: false, gap: true }, { pain: 3 }).log).toMatchObject({ flow: 'some', atLeast: true, counts: false, gap: true, pain: 3 });
    const { log } = both({ flow: 'light' }, { pain: 3, off: { period: false } });
    expect(log).toMatchObject({ flow: 'light', period: false, pain: 3 });
    expect(log.off).toBeUndefined();
    // Lo que ya dice algo del sangrado no recibe respuestas de otro.
    expect(both({ flow: 'light', period: false }, { flow: 'none' }).log.period).toBeUndefined();
  });

  it('al empatar, o con el reloj de la copia mal, manda lo de aquí y se completa igual', () => {
    for (const updatedAt of [100, Date.UTC(2099, 0, 1)]) {
      const plan = merge([day(at, 100, { pain: 2, notes: 'aquí' })], [day(at, updatedAt, { pain: 9, mood: 1, notes: 'allí' })]);
      expect(plan.logs).toEqual([day(at, 100, { pain: 2, mood: 1, notes: 'aquí\nallí' })]);
      expect(plan).toMatchObject({ completed: 1, replaced: 0, kept: 0 });
    }
  });
});

describe('una copia hecha en este mismo dispositivo', () => {
  const [a, b, c] = ['2026-05-01', '2026-05-02', '2026-05-03'];
  const made = Date.UTC(2026, 4, 10);
  const copy = { ...has([day(a, 100, { flow: 'heavy', pain: 3, notes: 'fuera' }), day(b, 100, { pain: 3 }), day(c, 100, { mood: 2 })]), exportedAt: new Date(made).toISOString() };
  const mine = has([day(a, made + 5, { pain: 1 }), day(b, 100, { pain: 3 })]);

  it('lo guardado aquí después se queda entero, y vuelve lo que falta', () => {
    const plan = mergeCopy(mine, copy, NOW, true);
    expect(plan.logs).toEqual([day(c, 100, { mood: 2 })]);
    expect(plan).toMatchObject({ added: 1, updated: 0, fixed: 0, kept: 1 });
    expect(importText(plan)).toEqual(['Vuelve 1 día que ya no está aquí.', '1 día se queda como está: cambió después de hacer esta copia. Si quieres el de la copia, borra antes ese día.']);
  });

  it('la misma copia, si no se sabe que es de aquí, se mezcla como las demás', () => {
    expect(mergeCopy(mine, copy, NOW).logs[0]).toMatchObject({ date: a, flow: 'heavy', pain: 1, notes: 'fuera' });
  });

  it('lo que llegó de otro móvil y ya estaba al hacerla se mezcla igual', () => {
    const later = has([day(a, 200, { pain: 1 })]);
    expect(mergeCopy(later, copy, NOW, true).logs[0]).toMatchObject({ date: a, flow: 'heavy', pain: 1 });
  });

  it('si no falta nada, no cambia nada', () => {
    const plan = mergeCopy(has([...mine.logs, day(c, 100, { mood: 2 })]), copy, NOW, true);
    expect(importText(plan)).toEqual(['No cambia nada.', '1 día se queda como está: cambió después de hacer esta copia. Si quieres el de la copia, borra antes ese día.']);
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

  it('si el día se completa y además pierde su respuesta para encajar, no se dice que la copia sea más reciente', () => {
    const plan = merge([bled('2026-05-01', 100, { period: true })], [bled('2026-05-04', 200, { period: true }), day('2026-05-01', 50, { pain: 4 })]);
    expect(plan).toMatchObject({ added: 1, updated: 1, completed: 1, replaced: 0, lost: [], fixed: 1 });
    expect(importText(plan).join(' ')).not.toContain('más reciente');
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

/** Lo demás que se puede anotar, a veces nada; algunas notas y nombres se repiten o van uno dentro de otro. */
const richer = (roll: (n: number) => number): Partial<DayLog> => {
  const some = <T,>(all: T[]) => all.filter(() => !roll(3));
  const maybe = (v: number) => (roll(2) ? v : undefined);
  return {
    pain: maybe(roll(11)), energy: maybe(1 + roll(5)), mood: maybe(1 + roll(5)), sleepHours: maybe(roll(24)),
    symptoms: some(['s-1', 's-2', 'c-1', 'c-2', 'c-9']).map((id) => ({ id, severity: (1 + roll(3)) as 1 | 2 | 3 })),
    medication: roll(2) ? some(['Ibuprofeno', 'ibuprofeno', 'hierro', 'Páracetamol']) : undefined,
    notes: some(['mal', 'Día normal', 'muy mal', 'mal otra vez', 'cita el lunes', '', 'reposo']).join('\n') || undefined,
  };
};

/** Unos cuantos cambios como los de la app: anotar, borrar y corregir. */
function live(logs: DayLog[], roll: (n: number) => number, clock: { t: number }, steps: number, erase = true, rich = false): DayLog[] {
  let now = logs;
  for (let i = 0; i < steps; i++) {
    const date = addDays('2026-01-01', roll(45));
    const updatedAt = ++clock.t;
    const kind = roll(erase ? 8 : 7);
    const old = now.find((l) => l.date === date);
    const changed =
      kind < 4 ? carryFix(now, date, day(date, updatedAt, { flow: FLOWS[roll(FLOWS.length)], pain: roll(11), ...(rich && richer(roll)) }))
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

/** Con MEZCLAS=20000 se prueban muchas más. */
const RUNS = Number(process.env.MEZCLAS ?? 300);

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
        // Sin anotar no es un dato: vale lo que dijera el otro.
        expect(content(now.find((l) => l.date === date)!), `${seed} ${date}`).toEqual({ ...content(best), flow: best.flow ?? a?.flow ?? b?.flow });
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

  it('nunca desaparece una nota, un medicamento ni un síntoma de ninguno de los dos lados', () => {
    const list = [...DEFAULT_SYMPTOMS, { id: 'c-1', name: 'Migraña', order: 8 }];
    const theirs = [...DEFAULT_SYMPTOMS, { id: 'c-2', name: 'migraña ', order: 8 }];
    const key = (id: string) => (id === 'c-2' ? 'c-1' : id);
    const lines = (l?: DayLog) => (l?.notes ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
    // Por palabras enteras y desde el principio de una línea: «mal» no está en «Día normal».
    const says = (l: DayLog, x: string) => lines(l).some((y) => `${y} `.startsWith(`${x} `));
    const bad: string[] = [];
    for (let seed = 1; seed <= RUNS; seed++) {
      const roll = dice(seed);
      // Con relojes propios hay empates y también gana quien no toca.
      const [one, two] = [{ t: 0 }, { t: roll(40) }];
      const start = live([], roll, one, 25, true, true);
      const mine = live(start, roll, one, 25, true, true);
      const copy = live(roll(3) ? start : [], roll, two, 25, true, true);
      const plan = mergeCopy(has(mine, list), has(copy, theirs), NOW);
      const now = [...mine.filter((l) => !plan.logs.some((c) => c.date === l.date)), ...plan.logs];
      for (const side of [mine, copy]) for (const was of side) {
        const l = now.find((x) => x.date === was.date)!;
        if (
          lines(was).some((x) => !says(l, x)) ||
          was.medication?.some((x) => !l.medication?.some((y) => y.toLowerCase() === x.toLowerCase())) ||
          was.symptoms.some((s) => !l.symptoms.some((x) => key(x.id) === key(s.id))) ||
          (['flow', 'pain', 'energy', 'mood', 'sleepHours'] as const).some((k) => was[k] !== undefined && l[k] === undefined)
        ) bad.push(`${seed} ${was.date}`);
      }
      // Lo que se dice que se sustituye es justo lo que cambia.
      const changed = { flow: 'el sangrado', pain: 'el dolor', energy: 'la energía', mood: 'el ánimo', sleepHours: 'el sueño' };
      const differ = Object.entries(changed).filter(([k]) => mine.some((was) => was[k as 'pain'] !== undefined && now.find((l) => l.date === was.date)![k as 'pain'] !== was[k as 'pain']));
      expect(plan.lost.filter((w) => Object.values(changed).includes(w)), `dicho ${seed}`).toEqual(differ.map(([, w]) => w));
      expect(mergeCopy(has(now, plan.symptoms), has(copy, theirs), NOW), `otra vez ${seed}`).toMatchObject({ changes: false, logs: [] });
      // «La copia es más reciente» solo se dice de los días en que lo es.
      const newer = mine.filter((was) => copy.find((l) => l.date === was.date)?.updatedAt! > was.updatedAt && !same(was, now.find((l) => l.date === was.date)));
      expect(plan.replaced, `más reciente ${seed}`).toBeLessThanOrEqual(newer.length);
      expect(undoLogs(mine, now, now).logs.sort((a, b) => (a.date < b.date ? -1 : 1)), `deshacer ${seed}`).toEqual(mine);
      for (const l of now) if (!isBleeding(l)) expect(l.period ?? l.counts ?? l.atLeast, `sin sangrado ${seed}`).toBeUndefined();
      expect(near(now) && !near(mine) && !near(copy), `cerca ${seed}`).toBe(false);
      expect(repeated(now) && !repeated(mine) && !repeated(copy), `repetida ${seed}`).toBe(false);
    }
    expect(bad).toEqual([]);
  }, 600_000);

  it('una copia vieja de este mismo dispositivo no toca lo guardado después, y devuelve los días que faltan', () => {
    const moved: string[] = [];
    for (let seed = 1; seed <= RUNS; seed++) {
      const roll = dice(seed);
      const clock = { t: 0 };
      const old = live([], roll, clock, 25, true, true);
      const copy = { ...has(old), exportedAt: new Date(++clock.t).toISOString() };
      const mine = live(old, roll, clock, 1 + roll(25), true, true);
      const plan = mergeCopy(has(mine), copy, NOW, true);
      const now = [...mine.filter((l) => !plan.logs.some((c) => c.date === l.date)), ...plan.logs];
      const missing = old.filter((l) => !mine.some((m) => m.date === l.date));
      expect(plan.added, `vuelven ${seed}`).toBe(missing.length);
      expect([plan.completed, plan.replaced], `nada más ${seed}`).toEqual([0, 0]);
      for (const was of mine) {
        const l = now.find((x) => x.date === was.date)!;
        // Solo puede cambiar lo que se dijo de una regla, si no encaja con un día que vuelve, y se dice.
        const bare = (x: DayLog) => ({ ...x, period: undefined, counts: undefined, gap: undefined, instead: undefined, from: undefined, off: undefined });
        if (!same(bare(l), bare(was))) moved.push(`${seed} ${was.date}`);
      }
      expect(mergeCopy(has(now), copy, NOW, true).changes, `otra vez ${seed}`).toBe(false);
      expect(undoLogs(mine, now, now).logs.sort((a, b) => (a.date < b.date ? -1 : 1)), `deshacer ${seed}`).toEqual(mine);
    }
    expect(moved).toEqual([]);
  }, 600_000);

  it('entre dos móviles da igual quién importe primero, y tras pasarse la copia varias veces dicen lo mismo', () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const roll = dice(seed);
      const clock = { t: 0 };
      const start = live([], roll, clock, 25, true, true);
      const [a, b] = [live(start, roll, clock, 20, true, true), live(start, roll, clock, 20, true, true)];
      const [ab, ba] = [after(a, b), after(b, a)];
      const levels = (l: DayLog) => l.symptoms.map((s) => s.id + s.severity).sort();
      // Una respuesta puede quedar en otro día del mismo ciclo: se compara lo que dice de cada uno.
      const answers = (logs: DayLog[]) => periods(logs).map((p, i, all) => {
        const cycle = logs.filter((l) => l.date >= p.start && !(l.date >= all[i + 1]?.start));
        return [p.start, cycle.filter((l) => l.period !== undefined).map((l) => [l.date, l.period]), [...new Set(cycle.filter((l) => l.counts !== undefined).map((l) => `${l.counts} ${l.gap}`))]];
      });
      const noted = (logs: DayLog[]) => logs.map((l) => [l.date, l.flow, l.pain, l.energy, l.mood, l.sleepHours, levels(l)]);
      expect(noted(ab), String(seed)).toEqual(noted(ba));
      expect(periods(ab), `reglas ${seed}`).toEqual(periods(ba));
      expect(answers(ab), `respuestas ${seed}`).toEqual(answers(ba));
      expect(merge(ab, ba).changes, `cruzada ${seed}`).toBe(false);
      expect(merge(ba, ab).changes, `cruzada ${seed}`).toBe(false);
    }
  }, 600_000);

  it('una copia vieja de este mismo móvil no cambia nada si no se ha borrado ningún día', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const roll = dice(seed);
      const clock = { t: 0 };
      const copy = live([], roll, clock, 60);
      // Lo que se dejó sin anotar es lo único que puede volver.
      const mine = live(copy, roll, clock, 40, false);
      for (const l of merge(mine, copy).logs) expect(mine.some((o) => !o.flow && copy.some((c) => c.date === o.date && c.flow)), `${seed} ${l.date}`).toBe(true);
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

  it('de una nota unida se va lo que trajo la copia y se queda lo que ella añadió', () => {
    const joined = after(mine, [day('2026-05-01', 200, { notes: 'de la copia' })]);
    expect(joined[0].notes).toBe('de la copia\nmía');
    const { logs } = undoLogs(mine, joined, [{ ...joined[0], notes: `${joined[0].notes}\ny más`, updatedAt: 300 }]);
    expect(logs[0]).toMatchObject({ pain: 2, notes: 'mía\ny más' });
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
    expect(text(days(2, 1), [...days(2, 2), ...days(3, 2, 5)])).toBe('Entran 3 días que aquí no están. En 2 días la copia es más reciente y sustituye algo tuyo: el dolor. Lo demás se queda.');
    expect(text([...days(1, 1), ...days(1, 5, 1)], days(2, 2))).toBe('En 1 día la copia es más reciente y sustituye algo tuyo: el dolor. Lo demás se queda. 1 día se queda como está: lo tuyo es más reciente.');
    expect(text(days(4, 5), [...days(4, 2), ...days(1, 1, 9)])).toBe('Entra 1 día que aquí no está. 4 días se quedan como están: lo tuyo es más reciente.');
  });

  it('dice cuántos días se completan y qué se sustituye, sin repetir ni callar nada', () => {
    const [a, b, c] = ['2026-05-01', '2026-05-02', '2026-05-03'];
    expect(text([day(a, 1, { flow: 'heavy', notes: 'x' })], [day(a, 2, { mood: 3 })])).toBe('1 día se completa con lo que le faltaba, también si lo habías quitado.');
    expect(text([day(a, 2, { flow: 'heavy' }), day(b, 1, { pain: 1 })], [day(a, 1, { notes: 'x' }), day(b, 2, { energy: 1 })])).toBe('2 días se completan con lo que les faltaba, también si lo habías quitado.');
    expect(text(
      [day(a, 1, { flow: 'heavy', pain: 1, notes: 'x' }), day(b, 1, { pain: 1, sleepHours: 3 }), day(c, 1, { pain: 1 })],
      [day(a, 2, { flow: 'light', notes: 'y' }), day(b, 2, { pain: 2, sleepHours: 4 }), day(c, 2, { mood: 1 })],
    )).toBe('1 día se completa con lo que le faltaba, también si lo habías quitado. En 2 días la copia es más reciente y sustituye algo tuyo: el sangrado, el dolor y el sueño. Lo demás se queda.');
    expect(text([day(a, 1, { flow: 'light', period: false })], [day(a, 2, { flow: 'light' })])).toContain('sustituye algo tuyo: lo que dijiste de tu regla.');
    // Si aquí ya está todo lo de una copia más vieja, y más, no se habla de lo que es más reciente.
    expect(text([day(a, 2, { flow: 'light', notes: 'hoy bien, y más' })], [day(a, 1, { notes: 'hoy bien' })])).toBe('No cambia nada: ya tienes aquí todo lo de esta copia.');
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
