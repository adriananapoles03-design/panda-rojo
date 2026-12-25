import { describe, expect, it } from 'vitest';
import { doubtOn, isOutside, overview, periods, type DayLog } from './cycle';
import { addDays } from './dates';
import type { Pause } from './pause';
import { addedText, MAX_PAST_DAYS, pastPeriod, planText, undoneText } from './past';

const TODAY = '2026-12-24';
const day = (date: string, extra: Partial<DayLog> = {}): DayLog => ({ date, symptoms: [], updatedAt: 1, ...extra });
const bleed = (start: string, days: number, flow: DayLog['flow'] = 'medium') => Array.from({ length: days }, (_, i) => day(addDays(start, i), { flow }));
/** Cómo queda el diario al guardar. */
const apply = (logs: DayLog[], { changed }: { changed: DayLog[] }) => [...logs.filter((l) => !changed.some((c) => c.date === l.date)), ...changed];
const plan = (logs: DayLog[], start: string, days: number, pauses: Pause[] = []) => pastPeriod(logs, start, days, TODAY, pauses);

describe('añadir una regla pasada', () => {
  it('anota cada día como regla sin detallar, sin inventar nada más', () => {
    const { changed, kept, problem } = plan([], '2026-12-03', 5);
    expect(problem).toBeUndefined();
    expect(kept).toEqual([]);
    expect(changed.map((l) => l.date)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
    for (const l of changed) expect(l).toEqual({ date: l.date, flow: 'some', symptoms: [], updatedAt: 0 });
  });

  it('cuenta como regla: fase, día del ciclo, duración y predicción', () => {
    const one = apply([], plan([], '2026-12-13', 5));
    expect(periods(one)).toEqual([{ start: '2026-12-13', days: 5 }]);
    expect(overview(one, [], TODAY).day(TODAY).cycleDay).toBe(12);
    expect(isOutside('2026-12-14', one)).toBe(false);
    const two = apply(one, plan(one, '2026-11-15', 4));
    const view = overview(two, [], TODAY);
    expect(view.lengths).toEqual([28]);
    expect(view.pred?.length).toBe(28);
    expect(doubtOn('2026-12-13', view)).toBeNull();
  });

  it('una que llega hasta hoy no crea días futuros', () => {
    const p = plan([], '2026-12-22', 5);
    expect(p.changed.map((l) => l.date)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24']);
    expect(planText(p, '2026-12-22', 5, TODAY)).toContain('cuando lleguen');
    expect(plan([], TODAY, 1).problem).toBeUndefined();
  });

  it('sin saber cuánto duró, solo el primer día, y queda dicho; el de hoy aún sigue', () => {
    const p = plan([], '2026-12-03', 0);
    expect(p.changed).toEqual([{ date: '2026-12-03', flow: 'some', atLeast: true, symptoms: [], updatedAt: 0 }]);
    expect(p.result).toEqual({ start: '2026-12-03', days: 1, atLeast: true });
    expect(plan([], '2026-12-03', 1).changed[0].atLeast).toBeUndefined();
    expect(plan([], TODAY, 0).changed[0].atLeast).toBeUndefined();
    // Si luego lo recuerda, se completa.
    expect(plan(apply([], p), '2026-12-03', 5).result).toEqual({ start: '2026-12-03', days: 5 });
  });

  it('no admite fechas futuras ni duraciones imposibles', () => {
    expect(plan([], '2026-12-25', 3).problem).toBeTruthy();
    expect(plan([], 'ayer', 3).problem).toBeTruthy();
    for (const n of [-1, 2.5, NaN, MAX_PAST_DAYS + 1]) expect(plan([], '2026-12-01', n)).toMatchObject({ changed: [], problem: expect.any(String) });
  });
});

describe('lo ya anotado', () => {
  it('conserva todo lo suyo y solo completa el sangrado que estaba sin anotar', () => {
    const pain = day('2026-12-04', { pain: 8, notes: 'mal', symptoms: [{ id: 's-1', severity: 3 }], medication: ['Ibuprofeno'] });
    const { changed, kept } = plan([pain], '2026-12-03', 3);
    expect(kept).toEqual([]);
    expect(changed.find((l) => l.date === pain.date)).toEqual({ ...pain, flow: 'some', updatedAt: 0 });
  });

  it('un sangrado, un manchado o un «Ninguno» se respetan, y se avisa', () => {
    const logs = [day('2026-12-04', { flow: 'heavy' }), day('2026-12-05', { flow: 'none', notes: 'nada' })];
    const p = plan(logs, '2026-12-03', 5);
    expect(p.kept).toEqual(['2026-12-04', '2026-12-05']);
    expect(p.changed.map((l) => l.date)).toEqual(['2026-12-03', '2026-12-06', '2026-12-07']);
    expect(p.problem).toBeUndefined();
    expect(planText(p, '2026-12-03', 5, TODAY)).toContain('se quedan como están');
    expect(planText(plan(logs.slice(1), '2026-12-03', 5), '2026-12-03', 5, TODAY)).toContain('El 5 dic ya tenía el sangrado anotado y se queda como está');
  });

  it('si lo que se respeta cambia cuándo empieza o acaba, lo dice', () => {
    const p = plan([day('2026-12-03', { flow: 'none' })], '2026-12-03', 3);
    expect(p.result).toEqual({ start: '2026-12-04', days: 2 });
    expect(planText(p, '2026-12-03', 3, TODAY)).toContain('Tu regla quedará del 4 dic al 5 dic.');
  });

  it('completa una regla a medias: es la misma si su inicio cae dentro', () => {
    const p = plan(bleed('2026-12-05', 1), '2026-12-03', 5);
    expect(p.problem).toBeUndefined();
    expect(p.result).toEqual({ start: '2026-12-03', days: 5 });
  });

  it('si no falta nada por anotar, lo dice', () => {
    expect(plan(bleed('2026-12-03', 5), '2026-12-03', 5).problem).toMatch(/ya/i);
  });

  it('otra regla a menos de 10 días no cabe, ni antes ni después', () => {
    const logs = bleed('2026-12-10', 5);
    for (const start of ['2026-12-01', '2026-12-08', '2026-12-12', '2026-12-19']) {
      expect(plan(logs, start, 1), start).toMatchObject({ changed: [], problem: expect.stringContaining('10 dic') });
    }
    expect(plan(logs, '2026-11-30', 1).problem).toBeUndefined();
    expect(plan(logs, '2026-12-20', 1).problem).toBeUndefined();
  });

  it('ningún día se queda fuera de la regla: no se anota, y se dice', () => {
    const logs = [day('2026-12-07', { flow: 'light', period: false }), ...bleed('2026-12-08', 2)];
    const p = plan(logs, '2026-12-04', 8);
    expect(p.changed.map((l) => l.date)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06']);
    expect(p.left).toEqual(['2026-12-10', '2026-12-11']);
    expect(planText(p, '2026-12-04', 8, TODAY)).toContain('2 días quedarían fuera de esa regla y no los anoto.');
  });

  it('nunca se come una regla que ya estaba, aunque empiece más tarde', () => {
    // Hasta el 10; la del 12 quedaría pegada y dejaría de abrir ciclo.
    expect(plan(bleed('2026-12-12', 4), '2026-12-01', 10)).toMatchObject({ changed: [], problem: expect.stringContaining('12 dic') });
  });

  it('un «no es una regla» al lado manda: no se contradice sin decirlo', () => {
    const logs = [day('2026-12-02', { flow: 'light', period: false })];
    expect(plan(logs, '2026-12-03', 4)).toMatchObject({ changed: [], problem: expect.any(String) });
  });

  it('sea cual sea el diario, ni pierde reglas ni toca un sangrado anotado', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    const flows: DayLog['flow'][] = ['none', 'spotting', 'light', 'heavy', 'some', undefined];
    for (let t = 0; t < 400; t++) {
      const logs = Array.from({ length: 60 }, (_, i) => i)
        .filter(() => rnd(3) === 0)
        .map((i) => day(addDays('2026-11-01', i), { flow: flows[rnd(6)], pain: rnd(11), ...(rnd(12) === 0 && { period: !!rnd(2) }) }));
      const start = addDays('2026-11-01', rnd(54));
      const p = plan(logs, start, 1 + rnd(10));
      if (p.problem) { expect(p.changed).toEqual([]); continue; }
      const after = apply(logs, p);
      for (const l of logs) expect(after.find((x) => x.date === l.date)).toMatchObject({ pain: l.pain, ...(l.flow && { flow: l.flow }) });
      const last = p.changed[p.changed.length - 1].date;
      expect(last <= TODAY).toBe(true);
      for (const l of p.changed) if (l.flow === 'some' && !logs.find((x) => x.date === l.date)?.flow) expect(l.date >= p.result!.start && l.date < addDays(p.result!.start, p.result!.days)).toBe(true);
      const now = periods(after.filter((l) => l.date <= TODAY)).map((x) => x.start);
      for (const old of periods(logs.filter((l) => l.date <= TODAY)))
        if (old.start < start || old.start > addDays(start, 9)) expect(now).toContain(old.start);
    }
  });
});

describe('lo que se dice', () => {
  it('antes de guardar, qué se va a anotar', () => {
    expect(planText(plan([], '2026-12-03', 5), '2026-12-03', 5, TODAY)).toBe('Anotaré del 3 dic al 7 dic como regla, sin detallar cuánto.');
    expect(planText(plan([], '2026-12-03', 0), '2026-12-03', 0, TODAY)).toBe('Anotaré solo el primer día, el 3 dic. Con eso ya puedo contar.');
  });

  it('si una pausa toca ese hueco, no pregunta por él', () => {
    const logs = bleed('2026-12-10', 5);
    const far = (from: string, to?: string) => plan(logs, '2026-09-10', 5, [{ from, to }]).far;
    expect(far('2026-10-01', '2026-11-01')).toBeUndefined();
    expect(far('2026-08-01', '2026-09-11')).toBeUndefined();
    expect(far('2026-08-01', '2026-09-10')?.days).toBe(91);
    expect(far('2026-12-10')?.days).toBe(91);
  });

  it('las fechas de otro año lo llevan', () => {
    expect(planText(plan([], '2025-12-30', 5), '2025-12-30', 5, TODAY)).toBe('Anotaré del 30 dic 2025 al 3 ene como regla, sin detallar cuánto.');
    expect(planText(plan(bleed('2025-06-10', 4), '2025-06-15', 2), '2025-06-15', 2, TODAY)).toContain('10 jun 2025');
    expect(planText(plan(bleed('2025-06-10', 4), '2026-12-10', 2), '2026-12-10', 2, TODAY)).toContain('la del 10 jun 2025');
  });

  it('si queda un hueco muy largo hasta otra regla, pregunta por las de en medio', () => {
    const logs = bleed('2026-12-10', 5);
    expect(planText(plan(logs, '2026-09-10', 5), '2026-09-10', 5, TODAY)).toContain('Entre esta y la del 10 dic pasan 91 días');
    expect(planText(plan(logs, '2026-11-10', 5), '2026-11-10', 5, TODAY)).not.toContain('pasan');
  });

  it('después, lo que ya se sabe', () => {
    const see = (...starts: string[]) => overview(starts.flatMap((s) => bleed(s, 4, 'some')), [], TODAY);
    expect(addedText(see(), see('2026-12-13'), TODAY)).toBe('Regla anotada. Hoy es el día 12 del ciclo.');
    expect(addedText(see('2026-12-13'), see('2026-11-15', '2026-12-13'), TODAY)).toBe('Regla anotada. Ya puedo estimar la próxima.');
    expect(addedText(see('2026-07-15'), see('2026-06-15', '2026-07-15'), TODAY)).toBe('Regla anotada. Ya tienes un ciclo completo.');
    expect(addedText(see('2026-11-15', '2026-12-13'), see('2026-10-18', '2026-11-15', '2026-12-13'), TODAY)).toBe('Regla anotada. Ya tienes 2 ciclos completos.');
    expect(addedText(see(), see('2026-08-01'), TODAY)).toBe('Regla anotada. Con la próxima empiezo a contar.');
    expect(addedText(see('2026-12-13'), see('2026-07-06', '2026-12-13'), TODAY)).toBe('Regla anotada. Hoy es el día 12 del ciclo.');
    // Con un sangrado en duda, el titular pregunta: aquí tampoco se dice el día.
    const doubt = overview([...bleed('2026-12-08', 4), ...bleed(TODAY, 1)], [], TODAY);
    expect(doubt.asking).toBeDefined();
    expect(addedText(overview(bleed(TODAY, 1), [], TODAY), doubt, TODAY)).toBe('Regla anotada.');
    const paused = overview(bleed('2026-12-13', 4), [{ from: '2026-12-01' }], TODAY);
    expect(addedText(see(), paused, TODAY)).toBe('Regla anotada en tu historial.');
  });
});

describe('lo que se dice al deshacer', () => {
  it('si ella lo detalló, que esa regla sigue; si no, qué días se quedan', () => {
    expect(undoneText([], TODAY)).toBeUndefined();
    expect(undoneText([{ date: '2026-12-04', rule: true }, { date: '2026-12-05', rule: false }], TODAY)).toBe('El 4 dic lo cambiaste después, así que esa regla sigue.');
    expect(undoneText([{ date: '2026-12-04', rule: true }, { date: '2026-12-05', rule: true }], TODAY)).toBe('Cambiaste 2 días después, así que esa regla sigue.');
    expect(undoneText([{ date: '2025-12-05', rule: false }], TODAY)).toBe('El 5 dic 2025 cambió después y lo he dejado como está.');
  });
});
