import { describe, expect, it } from 'vitest';
import { overview, type DayLog } from './cycle';
import { addDays } from './dates';
import { buildReport, monthsBefore } from './report';

const day = (date: string, extra: Partial<DayLog> = {}): DayLog => ({ date, flow: 'none', symptoms: [], updatedAt: 0, ...extra });
const bleed = (start: string, flows: DayLog['flow'][]) => flows.map((flow, i) => day(addDays(start, i), { flow }));
const REGLA: DayLog['flow'][] = ['light', 'heavy', 'heavy', 'medium', 'light'];

const logs = [
  ...['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-31'].flatMap((s) => bleed(s, REGLA)),
  day('2026-02-20', { flow: 'spotting', pain: 8 }),
  day('2026-03-10', { flow: 'none', pain: 2, symptoms: [{ id: 's-1', severity: 3 }], medication: ['Ibuprofeno'], notes: 'privado' }),
  day('2026-04-08', { symptoms: [{ id: 's-1', severity: 1 }, { id: 's-2', severity: 2 }], medication: ['ibuprofeno', 'Hierro'] }),
];
const today = '2026-04-10';
const report = (months?: number, all = logs, pauses = [] as { from: string; to?: string }[]) => buildReport(all, overview(all, pauses, today), today, months);

describe('informe', () => {
  it('por ciclo da inicio, duración, días de regla, abundantes, peor dolor y sangrados fuera de la regla', () => {
    expect(report().cycles).toEqual([
      { start: '2026-01-05', length: 28, days: 5, heavy: 2, pain: undefined, other: 0, counts: true, fixed: false, unnoted: false },
      { start: '2026-02-02', length: 28, days: 5, heavy: 2, pain: 8, other: 1, counts: true, fixed: false, unnoted: false },
      { start: '2026-03-02', length: 29, days: 5, heavy: 2, pain: 2, other: 0, counts: true, fixed: false, unnoted: false },
      { start: '2026-03-31', length: undefined, days: 5, heavy: 2, pain: undefined, other: 0, counts: true, fixed: false, unnoted: false },
    ]);
    expect(report().other).toEqual([{ date: '2026-02-20', flow: 'spotting' }]);
  });

  it('el periodo elegido manda en todo: ciclos que empiezan en él, días, síntomas y notas', () => {
    const short = report(1);
    expect(short).toMatchObject({ from: '2026-03-10', to: today, days: 7, span: 32, other: [] });
    expect(short.cycles.map((c) => c.start)).toEqual(['2026-03-31']);
    expect(short.summary).toBeNull();
    expect(report().from).toBe('2026-01-05');
    expect(report().summary).toEqual({ n: 3, mean: 28, min: 28, max: 29 });
  });

  it('cuenta síntomas con su intensidad y medicación sin distinguir mayúsculas', () => {
    expect(report().symptoms).toEqual([{ name: 'Cólicos', days: 2, levels: [1, 0, 1] }, { name: 'Dolor de cabeza', days: 1, levels: [0, 1, 0] }]);
    expect(report().medication).toEqual([{ name: 'ibuprofeno', days: 2 }, { name: 'Hierro', days: 1 }]);
    expect(report().notes).toEqual([{ date: '2026-03-10', text: 'privado' }]);
  });

  it('un síntoma con el mismo nombre en dos móviles es uno: cada día cuenta una vez, con la intensidad mayor', () => {
    const list = [{ id: 'c-1', name: 'Migraña', order: 8 }, { id: 'c-2', name: 'migrana', order: 9, hidden: true }];
    const all = [
      day('2026-04-01', { symptoms: [{ id: 'c-1', severity: 1 }, { id: 'c-2', severity: 3 }] }),
      day('2026-04-02', { symptoms: [{ id: 'c-2', severity: 2 }] }),
      day('2026-04-03', { symptoms: [{ id: 'c-7', severity: 1 }, { id: 'c-8', severity: 1 }] }),
    ];
    expect(buildReport(all, overview(all, [], today), today, undefined, list).symptoms).toEqual([
      { name: 'Migraña', days: 2, levels: [0, 1, 1] },
      // De estos no se sabe si eran el mismo.
      { name: 'Síntoma quitado', days: 1, levels: [1, 0, 0] },
      { name: 'Síntoma quitado', days: 1, levels: [1, 0, 0] },
    ]);
  });

  it('respeta lo corregido y las pausas', () => {
    const fixed = logs.map((l) => (l.date === '2026-03-02' ? { ...l, period: false } : l));
    expect(report(undefined, fixed).cycles.map((c) => c.start)).toEqual(['2026-01-05', '2026-02-02', '2026-03-31']);
    expect(report(undefined, fixed).other).toHaveLength(6);
    expect(report(undefined, logs, [{ from: '2026-02-10', to: '2026-02-12' }]).cycles[1].counts).toBe(false);
  });

  it('el manchado pegado a la regla va aparte: no parece un sangrado entre reglas', () => {
    const spots = ['2026-02-01', '2026-01-31', '2026-02-07', '2026-02-15'].map((d) => day(d, { flow: 'spotting' }));
    const r = report(undefined, [...logs, ...spots]);
    expect(r.other.map((o) => o.date)).toEqual(['2026-02-15', '2026-02-20']);
    expect(r.edge).toBe(3);
    expect(r.cycles.map((c) => c.other)).toEqual([0, 2, 0, 0]);
  });

  it('un sangrado que aún no se sabe si es regla no va en la tabla ni como sangrado fuera de ella', () => {
    const start = addDays(today, -1);
    const all = [...['2026-02-02', '2026-03-02', '2026-03-26'].flatMap((s) => bleed(s, REGLA)), ...bleed(start, ['light', 'light'])];
    const r = report(undefined, all);
    expect(r.asking).toBe(start);
    expect(r.cycles.map((c) => c.start)).toEqual(['2026-02-02', '2026-03-02', '2026-03-26']);
    expect(r.other).toEqual([]);
    expect(report(undefined, all.slice(0, -2)).asking).toBeUndefined();
  });

  it('lo anotado desde un sangrado en duda no suma en la fila de la regla anterior', () => {
    const start = addDays(today, -1);
    const before = ['2026-02-02', '2026-03-02', '2026-03-26'].flatMap((s) => bleed(s, REGLA));
    const r = report(undefined, [...before, day(start, { flow: 'heavy', pain: 9 }), day(today, { flow: 'none', pain: 8 })]);
    expect(r.asking).toBe(start);
    expect(r.cycles).toEqual(report(undefined, before).cycles);
  });

  it('no cuenta días futuros y sin datos no falla', () => {
    expect(report(undefined, [...logs, day('2026-05-01', { flow: 'heavy' })]).days).toBe(logs.length);
    expect(report(undefined, [])).toMatchObject({ from: today, cycles: [], days: 0, span: 1, summary: null });
  });
});

describe('monthsBefore', () => {
  it('no se pasa al mes siguiente cuando el día no existe', () => {
    expect(monthsBefore('2026-05-31', 3)).toBe('2026-02-28');
    expect(monthsBefore('2026-01-15', 12)).toBe('2025-01-15');
  });
});

describe('regla sin detallar en el informe', () => {
  it('cuenta como regla y no como sangrado abundante, y se dice cuántos días van sin detallar', () => {
    const r = report(undefined, [...logs, ...bleed('2025-12-08', ['some', 'some', 'heavy', 'some'])]);
    expect(r.cycles[0]).toMatchObject({ start: '2025-12-08', length: 28, days: 4, heavy: 1, vague: 3 });
    expect(r.cycles[1].vague).toBeUndefined();
  });
});

describe('regla de duración desconocida en el informe', () => {
  it('se da como un mínimo', () => {
    const all = [day('2026-03-02', { flow: 'some', atLeast: true }), ...bleed('2026-03-30', REGLA)];
    expect(report(undefined, all).cycles.map((c) => [c.days, c.atLeast])).toEqual([[1, true], [5, undefined]]);
  });
});
