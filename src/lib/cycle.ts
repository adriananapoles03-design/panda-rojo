// Lógica del ciclo. Funciones puras: sin DOM, sin base de datos, fáciles de probar.
// Cada regla, su porqué y su referencia están en docs/rigor.md: si cambias un cálculo, actualízalo.
import { addDays, diffDays, shortDate, shortRange, toISO } from './dates';
import { moveMonth, shownMonth, type Month } from './day';
import { activePause, touches, type Pause } from './pause';

/** 'some': hubo regla, sin decir cuánta. No es «leve» ni ninguna otra intensidad. */
export type Flow = 'none' | 'spotting' | 'some' | 'light' | 'medium' | 'heavy';
export type Severity = 1 | 2 | 3;

export interface SymptomEntry {
  id: string;
  severity: Severity;
}

export interface DayLog {
  date: string; // YYYY-MM-DD, clave primaria: un registro por día
  flow?: Flow; // sin valor: sin anotar, que no es lo mismo que «ninguno»
  pain?: number; // 0 a 10
  energy?: number; // 1 a 5
  mood?: number; // 1 a 5
  sleepHours?: number;
  symptoms: SymptomEntry[];
  medication?: string[]; // nombres de medicamentos tomados ese día
  notes?: string;
  period?: boolean; // corregido a mano: aquí empieza una regla, o este sangrado no lo es
  atLeast?: boolean; // inicio de una regla de la que no se sabe cuánto duró: al menos, lo anotado
  counts?: boolean; // corregido a mano, en el inicio: si el ciclo entra o no en las cuentas
  gap?: boolean; // con `counts: false`: no cuenta por si falta una regla en medio. Al añadirla, deja de valer
  instead?: string[]; // al elegir esta regla dejaron de valer las elegidas estos días; vuelven si se restablece
  from?: { period?: string; counts?: string }; // el día en que se contestó, si la respuesta pasó de otro
  off?: Pick<DayLog, 'period' | 'counts' | 'gap' | 'instead' | 'from'>; // lo que valía aquí antes de quitar el sangrado, por si vuelve
  updatedAt: number; // marca de tiempo local, para sincronizar después
}

/** Días sin regla que separan dos menstruaciones. */
export const MIN_GAP_DAYS = 2;
/** Un ciclo no puede ser más corto: lo que sangra antes no abre otro. */
export const MIN_CYCLE_DAYS = 10;
/** Días desde el inicio en los que un sangrado que vuelve aún es la misma menstruación. */
export const REJOIN_DAYS = 7;
/** Días tras la ovulación. Es una media: en cada cuerpo y cada ciclo cambia. */
export const LUTEAL_DAYS = 13;
/** Con más margen que este a cada lado, la estimación no orienta. */
export const WIDE_PAD = 7;
/** Sin predicción o con retraso, último día del ciclo que se cuenta: después es más probable que falte una regla por anotar. */
export const MAX_CYCLE_DAY = 45;

/** Lo habitual en adultas, en días. */
export const isUsual = (length: number) => length >= 21 && length <= 35;

/** Sangrado de regla. El manchado se guarda y se ve, pero no abre ni alarga la menstruación. */
export const isPeriodDay = ({ flow }: DayLog) => !!flow && flow !== 'none' && flow !== 'spotting';

/** Cualquier sangrado anotado, también el manchado: es lo que se puede corregir. */
export const isBleeding = (log?: DayLog) => !!log?.flow && log.flow !== 'none';

/** Registros hasta hoy. Los futuros no han ocurrido: no cuentan para periodos, fases ni predicciones. */
export const untilToday = (logs: DayLog[], today: string): DayLog[] => logs.filter((l) => l.date <= today);

/** Lo que mira `periods`: sangrado de regla, o un manchado del que se dijo que lo es. */
const inPeriods = (log: DayLog) => isPeriodDay(log) || (!!log.period && isBleeding(log));

export interface Period {
  start: string;
  days: number; // del inicio al último sangrado, contando los huecos
  fixed?: boolean; // el inicio se eligió a mano
  said?: boolean; // lo que se pidió sobre contar el ciclo que empieza aquí
  atLeast?: boolean; // no se sabe cuánto duró: `days` es lo mínimo
}

/**
 * Menstruaciones, ordenadas. Es la única regla que las agrupa: de aquí salen fases, tabla, calendario y predicción.
 * Un sangrado que sigue, o que vuelve tras un solo día seco, continúa lo anterior. Tras MIN_GAP_DAYS sin regla:
 * hasta el día 7 es la misma menstruación; del 8 al 10 queda fuera, con los días que le sigan; desde el 11 abre ciclo.
 * Lo corregido a mano manda: «es mi regla» abre ciclo ese día, y si había un inicio a menos de MIN_CYCLE_DAYS ocupa
 * su lugar y hereda si el ciclo cuenta; «no es una regla» deja fuera ese sangrado desde ese día, y lo que vuelva antes
 * de poder abrir otro ciclo.
 */
export function periods(logs: DayLog[]): Period[] {
  let found = grouped.get(logs);
  if (!found) grouped.set(logs, (found = groupPeriods(logs)));
  return found;
}

/** Cada día y cada fila preguntan por lo mismo: se agrupa una vez por lista, que nunca se modifica. */
const grouped = new WeakMap<DayLog[], Period[]>();

function groupPeriods(logs: DayLog[]): Period[] {
  const out: Period[] = [];
  let before = ''; // último día con sangrado de regla, dentro o fuera
  let outside = false;
  const days = logs.filter(inPeriods).sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const { date, period, counts, atLeast } of days) {
    const last = out[out.length - 1];
    const k = last ? diffDays(last.start, date) : Infinity;
    const apart = !before || diffDays(before, date) > MIN_GAP_DAYS;
    before = date;
    if (period || (period === undefined && apart && k >= MIN_CYCLE_DAYS)) {
      const replaced = k < MIN_CYCLE_DAYS ? out.pop() : undefined;
      const said = counts ?? replaced?.said;
      out.push({ start: date, days: 1, ...(period && { fixed: true }), ...(said !== undefined && { said }), ...(atLeast && { atLeast }) });
      outside = false;
      continue;
    }
    if (period === false) outside = true;
    else if (apart) outside ||= k >= REJOIN_DAYS;
    if (outside || !last) continue;
    last.days = k + 1;
    delete last.atLeast; // ya se anotó más
    if (counts !== undefined) last.said ??= counts;
  }
  // Si del día siguiente se dijo algo, ya se sabe que acabó.
  for (const p of out) if (p.atLeast && logs.some((l) => l.flow && l.date === addDays(p.start, p.days))) delete p.atLeast;
  return out;
}

export type Fix = Partial<Pick<DayLog, 'period' | 'counts' | 'gap' | 'instead' | 'from'>>;

/** Lo que se puede contestar: qué es ese sangrado y si el ciclo cuenta. */
const ANSWERS = ['period', 'counts'] as const;
type Answer = (typeof ANSWERS)[number];

/** ¿Dicen lo mismo? Sin mirar cuándo se guardaron, el orden de los campos ni los que están vacíos. */
export const same = (a: unknown, b: unknown) => a === b || plain(a) === plain(b);
export const plain = (value: unknown) =>
  JSON.stringify(value, (key, v) =>
    key === 'updatedAt' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v);

const within = (date: string, p: Period) => date >= p.start && date < addDays(p.start, p.days);

/** ¿Hay otra regla elegida tan cerca que no caben las dos? */
const near = (a: DayLog, b: DayLog) => !!a.period && !!b.period && isBleeding(a) && isBleeding(b) && a.date !== b.date && Math.abs(diffDays(a.date, b.date)) < MIN_CYCLE_DAYS;

/** Quita una respuesta; las demás siguen. */
function without<T extends Fix>(fix: T, key: Answer): T {
  const { [key]: _, ...from } = fix.from ?? {};
  return { ...fix, [key]: undefined, ...(key === 'period' ? { instead: undefined } : { gap: undefined }), from: Object.keys(from).length ? from : undefined };
}

/** Pone en un día la respuesta que venía de `origin`. */
function given<T extends Fix>(to: T, key: Answer, answer: Fix, date: string, origin: string): T {
  const clean = without(to, key);
  return {
    ...clean,
    [key]: answer[key],
    ...(key === 'period' ? { instead: answer.instead } : { gap: answer.gap }),
    ...(origin !== date && { from: { ...clean.from, [key]: origin } }),
  };
}

type Days = Map<string, DayLog>;
export const byDay = (logs: DayLog[]): Days => new Map(logs.map((l) => [l.date, l]));
const originOf = (fix: Fix, key: Answer, date: string) => fix.from?.[key] ?? date;

/** Quita una respuesta de los días a los que pasó, y de los que la guardan apagada. */
function recall(days: Days, key: Answer, origin: string) {
  for (const [date, day] of days) {
    let log = day.from?.[key] === origin ? without(day, key) : day;
    if (log.off?.[key] !== undefined && originOf(log.off, key, date) === origin) log = { ...log, off: without(log.off, key) };
    days.set(date, log);
  }
}

/** ¿Volvió ya esa respuesta a un día anterior, de los que la tuvieron? Entonces manda allí. */
const heldBefore = (days: Days, key: Answer, origin: string, date: string) =>
  [...days.values()].some((l) => l.date >= origin && l.date < date && l[key] !== undefined && originOf(l, key, l.date) === origin);

const changedFrom = (logs: DayLog[], days: Days) => {
  const old = byDay(logs);
  return [...days.values()].filter((l) => old.get(l.date) !== l);
};

/** Los ciclos de los que se dijo algo y que quedan partidos con los inicios `starts`. */
const splitBy = (found: Period[], starts: string[]) =>
  found.filter((p, i) => {
    const next = found[i + 1]?.start;
    return p.said !== undefined && !!next && [p.start, next].every((s) => starts.includes(s)) && starts.some((s) => s > p.start && s < next);
  });

/**
 * Lo que cambia, sin que un ciclo que se parte deje al trozo lo que se dijo del entero: si se confirmó, era otro más
 * largo; si no contaba por si faltaba una regla, ya está. Un «no contar» por otra razón, o sin decir cuál, se queda.
 */
function settled(logs: DayLog[], days: Days): DayLog[] {
  const found = periods(logs);
  if (!found.some((p) => p.said !== undefined)) return changedFrom(logs, days);
  for (const p of splitBy(found, periodStarts([...days.values()]))) {
    for (const l of days.values()) if ((l.counts || l.gap) && within(l.date, p)) days.set(l.date, without(l, 'counts'));
  }
  return changedFrom(logs, days);
}

/** Si el inicio se movió, lo que se dijo del ciclo quedó en otro día: de la misma regla, o del inicio al que sustituyó. */
const replacedBy = (date: string, p: Period, found: Period[]) =>
  date < p.start && diffDays(date, p.start) < MIN_CYCLE_DAYS && !found.some((o) => within(date, o));

/**
 * Los registros que cambian al corregir un día; con `undefined` se quita la corrección. El sangrado no se toca, y un día
 * sin sangrado no se corrige.
 */
export function applyFix(logs: DayLog[], date: string, change: Fix): DayLog[] {
  const now = byDay(logs);
  const day = now.get(date);
  if (!isBleeding(day)) return [];
  const all = () => [...now.values()];
  const found = periods(logs);
  const own = found.find((p) => within(date, p));

  for (const key of ANSWERS) {
    if (!(key in change)) continue;
    recall(now, key, originOf(day!, key, date));
    now.set(date, { ...without(now.get(date)!, key), [key]: change[key], ...(key === 'counts' && change.gap && { gap: true }) });
  }
  if (change.period) {
    // Dos reglas no caben en menos de 10 días: la última elegida sustituye a la otra, y se apunta cuál era.
    const others = all().filter((l) => near(l, now.get(date)!));
    for (const l of others) now.set(l.date, { ...without(l, 'period'), instead: l.instead?.filter((d) => d !== date) });
    const instead = [...new Set([...others.map((l) => l.date), ...(day!.instead ?? [])])];
    now.set(date, { ...now.get(date)!, instead: instead.length ? instead : undefined });
  } else if ('period' in change) {
    for (const d of (day!.period && day!.instead) || []) {
      const old = now.get(d);
      const back = old && { ...old, period: true };
      if (back && isBleeding(old) && old.period === undefined && !all().some((l) => near(l, back))) now.set(d, back);
    }
  }
  if ('counts' in change && own) {
    for (const { date: d, counts } of logs) {
      if (d === date || counts === undefined) continue;
      if (!within(d, own) && ('period' in change || !replacedBy(d, own, found))) continue;
      recall(now, 'counts', originOf(now.get(d)!, 'counts', d)); // tampoco queda apagada en el día en que se contestó
      now.set(d, without(now.get(d)!, 'counts'));
    }
  }
  return settled(logs, now);
}

/** El siguiente día del mismo sangrado. */
const nextOf = (logs: DayLog[], date: string) =>
  logs.filter((l) => inPeriods(l) && l.date > date && diffDays(date, l.date) <= MIN_GAP_DAYS).sort((a, b) => (a.date < b.date ? -1 : 1))[0];

const startsOn = (logs: DayLog[], date: string) => periods(logs).some((p) => p.start === date);

/**
 * Los registros que cambian al guardar `next` en un día, o al borrarlo si no hay `next`. Lo que se corrigió vale para
 * todo ese sangrado: si el día corregido deja de sangrar, pasa a otro posterior, y el día lo guarda apagado (`off`) por
 * si vuelve. Un día que no estaba corregido nunca recibe la respuesta de otro posterior: podría borrar una regla.
 */
export function carryFix(logs: DayLog[], date: string, next?: DayLog): DayLog[] {
  const now = byDay(logs);
  const all = () => [...now.values()];
  const old = now.get(date);
  const was = !!old && inPeriods(old);
  now.delete(date);
  const rest = all();
  if (next) now.set(date, { ...next, period: old?.period, counts: old?.counts, gap: old?.gap, instead: old?.instead, from: old?.from, off: old?.off, atLeast: next.atLeast ?? old?.atLeast });
  const is = all().some((l) => l.date === date && inPeriods(l));

  if (old && !is) {
    const moved: Partial<Record<Answer, boolean>> = {};
    const after = was ? nextOf(rest, date) : undefined;
    if (after && after.period === undefined) {
      const dry = old.period === undefined && denied(logs, date) && startsOn(rest, after.date);
      moved.period = old.period === false || (!!old.period && !startsOn([...rest, { ...old, period: undefined }], date));
      if (dry) now.set(after.date, given(after, 'period', { period: false }, after.date, date));
      if (moved.period) now.set(after.date, given(after, 'period', old, after.date, originOf(old, 'period', date)));
    }
    const own = was && old.counts !== undefined && periods(logs).find((p) => within(date, p));
    const start = own && periods(all()).find((p) => within(p.start, own));
    if (start && start.said === undefined) {
      moved.counts = true;
      now.set(start.start, given(now.get(start.start)!, 'counts', old, start.start, originOf(old, 'counts', date)));
    }
    for (const key of ANSWERS) {
      const day = now.get(date);
      if (!day || old[key] === undefined || (isBleeding(day) && !moved[key])) continue;
      now.set(date, { ...without(day, key), off: given(day.off ?? {}, key, old, date, originOf(old, key, date)) });
    }
  }

  const day = now.get(date);
  if (day && !was && (is || (day.off?.period && isBleeding(day)))) {
    for (const key of ANSWERS) {
      const off = day.off?.[key];
      const origin = originOf(day.off ?? {}, key, date);
      if (off === undefined) {
        // Se borró y se ha vuelto a anotar: lo que pasó a otro día ya es de ese día.
        for (const l of all()) if (l.from?.[key] === date) now.set(l.date, given(l, key, l, l.date, l.date));
        continue;
      }
      if (day[key] !== undefined || heldBefore(now, key, origin, date)) continue;
      // Un sangrado que entretanto ya es una regla no se pierde por volver a anotar este.
      const after = nextOf(rest, date);
      if (key === 'period' && !off && after?.period === undefined && after && startsOn(rest, after.date)) continue;
      recall(now, key, origin);
      const back = given(now.get(date)!, key, day.off!, date, origin);
      if (key === 'counts' || !all().some((l) => near(l, back))) now.set(date, back);
    }
    now.set(date, { ...now.get(date)!, off: undefined });
  }
  return settled(logs, now);
}

/** Los registros que cambian al devolver un día borrado. Su respuesta vuelve con él, salvo que haya otra más nueva. */
export function bringBack(logs: DayLog[], log: DayLog): DayLog[] {
  const now = byDay(logs);
  let back = log;
  for (const key of ANSWERS) {
    const origin = originOf(log, key, log.date);
    if (log[key] !== undefined && heldBefore(now, key, origin, log.date)) back = without(back, key);
    else if (log.off?.[key] === undefined) recall(now, key, origin);
  }
  if ([...now.values()].some((l) => near(l, back))) back = without(back, 'period');
  return [...changedFrom(logs, now), back];
}

/** Los registros que cambian para que no queden dos reglas elegidas a menos de 10 días: vale la corregida más tarde. */
export function settle(logs: DayLog[]): DayLog[] {
  const now = byDay(logs);
  const chosen = logs.filter((l) => l.period && isBleeding(l)).sort((a, b) => b.updatedAt - a.updatedAt || (a.date < b.date ? 1 : -1));
  const kept: string[] = [];
  for (const log of chosen) {
    const winner = kept.map((d) => now.get(d)!).find((l) => near(l, log));
    if (!winner) kept.push(log.date);
    else {
      now.set(winner.date, { ...winner, instead: [...new Set([...(winner.instead ?? []), log.date])] });
      now.set(log.date, without(log, 'period'));
    }
  }
  return changedFrom(logs, now);
}

const newest = (logs: DayLog[]) => logs.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));

/**
 * Los registros que cambian para que una mezcla de `sides`, dos momentos del mismo diario, no tenga respuestas repetidas
 * ni contradictorias: de cada una vale la más reciente. Lo que ya convivía en uno de los dos no se toca.
 */
export function reconcile(logs: DayLog[], sides: DayLog[][]): DayLog[] {
  const now = byDay(logs);
  const all = () => [...now.values()];
  const olds = sides.map(byDay);
  const held = olds.map((old) => new Set(logs.filter((l) => same(l, old.get(l.date))).map((l) => l.date)));
  const together = (some: DayLog[]) => held.some((dates) => some.every((l) => dates.has(l.date)));
  if (together(logs)) return [];

  for (const key of ANSWERS) {
    const holders = (from: DayLog[], origin: string) => from.filter((l) => l[key] !== undefined && originOf(l, key, l.date) === origin);
    // La misma respuesta en dos días: vuelve al primero, como al devolver un día borrado.
    for (const origin of new Set(logs.filter((l) => l[key] !== undefined).map((l) => originOf(l, key, l.date)))) {
      const twice = holders(all(), origin);
      if (twice.length < 2 || together(twice)) continue;
      const first = twice.reduce((a, b) => (b.date < a.date ? b : a)).date;
      for (const l of twice) now.set(l.date, without(now.get(l.date)!, key));
      now.set(first, given(now.get(first)!, key, newest(twice), first, origin));
    }
    // La que había pasado a un día que llega sin ella: el día de origen aún la guarda apagada, así que nadie la quitó.
    for (const { date, off } of logs) {
      if (off?.[key] === undefined) continue;
      const origin = originOf(off, key, date);
      if (holders(all(), origin).length) continue;
      const moved = sides.flatMap((side, i) => (held[i].has(date) ? holders(side, origin) : []))[0];
      const to = moved && now.get(moved.date);
      // Si de ese ciclo ya se dijo otra cosa, manda esa.
      if (key === 'counts' && to && periods(all()).some((p) => p.said !== undefined && within(to.date, p))) continue;
      if (to && isBleeding(to) && to[key] === undefined) now.set(to.date, given(to, key, moved, to.date, origin));
    }
  }

  for (const l of settle(all())) now.set(l.date, l);

  // Un ciclo, una sola respuesta sobre si cuenta.
  const found = periods(all());
  const about = (p: Period, of: Period[]) => (l: DayLog) => within(l.date, p) || replacedBy(l.date, p, of);
  for (const p of found) {
    const said = all().filter((l) => l.counts !== undefined && about(p, found)(l));
    const before = sides.some((side, i) => said.every((l) => held[i].has(l.date)) && periods(side).some((q) => q.start === p.start && said.every(about(q, periods(side)))));
    if (said.length < 2 || before) continue;
    const last = newest(said);
    for (const l of said) if (l !== last) now.set(l.date, without(l, 'counts'));
  }

  // Lo que se dijo de un ciclo más largo que el que ha quedado, salvo que donde se dijo ya fuera este.
  const starts = found.map((p) => p.start);
  const split = sides.map((side) => splitBy(periods(side), starts));
  for (const l of all()) {
    if (!l.counts && !l.gap) continue;
    const from = split.filter((_, i) => olds[i].get(l.date)?.counts === l.counts && held[i].has(l.date));
    if (from.length && from.every((cut) => cut.some((p) => within(l.date, p)))) now.set(l.date, without(l, 'counts'));
  }
  return changedFrom(logs, now);
}

/** ¿El sangrado seguido que llega hasta ese día empieza por un «no es una regla»? */
function denied(logs: DayLog[], date: string): boolean {
  const days = logs.filter((l) => inPeriods(l) && l.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const [i, { date: d, period }] of days.entries()) {
    if (period !== undefined) return !period;
    if (!days[i + 1] || diffDays(days[i + 1].date, d) > MIN_GAP_DAYS) return false;
  }
  return false;
}

/** Hay sangrado de regla ese día, pero no es de ninguna menstruación. */
export const isOutside = (date: string, logs: DayLog[]): boolean =>
  logs.some((l) => l.date === date && isPeriodDay(l)) &&
  !periods(logs).some((p) => date >= p.start && date < addDays(p.start, p.days));

/** Ciclos completos hasta hoy. */
export const countCycles = (logs: DayLog[], today: string): number => cycleLengths(periodStarts(untilToday(logs, today))).length;

/** Los mismos que `countCycles`: con el que terminaría el sangrado en duda, para no dar por conocido su pandito. */
export const countNoted = ({ lengths, asking }: Overview): number => lengths.length + (asking ? 1 : 0);

export const periodStarts = (logs: DayLog[]): string[] => periods(logs).map((p) => p.start);

/** Días de la menstruación que empieza en `start`. */
export const periodLength = (logs: DayLog[], start: string): number =>
  periods(logs).find((p) => p.start === start)?.days ?? 0;

/** ¿Hay algún día sin sangrado anotado, ni siquiera «ninguno», dentro de la menstruación que empieza en `start`? */
export function hasUnnoted(logs: DayLog[], start: string): boolean {
  const days = periodLength(logs, start);
  const end = addDays(start, days);
  return logs.filter((l) => l.flow && l.date >= start && l.date < end).length < days;
}

/** Días de esa menstruación en los que no se dijo cuánto se sangró. */
export const vagueDays = (logs: DayLog[], p: Period): number => logs.filter((l) => l.flow === 'some' && within(l.date, p)).length;

/** Duraciones de ciclo en días entre inicios consecutivos. */
export function cycleLengths(starts: string[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    out.push(diffDays(starts[i - 1], starts[i]));
  }
  return out;
}

export function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const half = s.length >> 1;
  return s.length % 2 ? s[half] : (s[half - 1] + s[half]) / 2;
}

/** Desviación estándar muestral. Con menos de dos valores devuelve 0. */
export function stdDev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

/** «1 día», «5 días». */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Ciclos que enseña el gráfico. */
export const CHARTED = 12;
/** Días de diferencia que en el gráfico casi no se ven: menos de una décima parte de su alto. */
const ALIKE_DAYS = 3;

/** ¿Duran casi lo mismo y ninguno se sale de lo habitual? Entonces el gráfico no aporta: serían barras iguales. */
export const lookAlike = (lengths: number[]) => lengths.every(isUsual) && Math.max(...lengths) - Math.min(...lengths) <= ALIKE_DAYS;

/** Ciclos recientes que miran la predicción y la búsqueda de reglas sin anotar. */
const RECENT = 6;

/** Lo que se pidió de cada ciclo: true, que cuente; false, que no (también si coincide con una pausa); sin valor, decide la app. */
type Said = (boolean | undefined)[];

/**
 * Qué ciclos parecen dos, por una regla sin anotar: más de 1,5 veces la mediana de los 6 desde ese, o de los últimos 6.
 * Se comparan con los de su época para que un cambio que se mantiene no parezca un olvido. Los que se pidió no contar
 * no entran en la comparación, y uno que se pidió contar no se pone en duda.
 */
export function likelyMissed(lengths: number[], said: Said = []): boolean[] {
  const kept = lengths.filter((_, i) => said[i] !== false);
  const last = Math.max(0, kept.length - RECENT);
  let k = 0;
  return lengths.map((length, i) => {
    if (said[i] === false) return false;
    const from = Math.min(k++, last);
    return !said[i] && length > 1.5 * median(kept.slice(from, from + RECENT));
  });
}

/**
 * Qué ciclos entran en las cuentas. Con menos de cuatro, y todos de más de MAX_CYCLE_DAY sin confirmar, ninguno: no hay
 * con qué compararlos y es más probable que falte una regla.
 */
function usable(lengths: number[], said: Said): boolean[] {
  const missed = likelyMissed(lengths, said);
  const ok = lengths.map((_, i) => !missed[i] && said[i] !== false);
  const sure = ok.filter(Boolean).length > 3 || lengths.some((n, i) => ok[i] && (said[i] || n <= MAX_CYCLE_DAY));
  return ok.map((yes) => yes && sure);
}

/** Los ciclos que entran en las cuentas. */
export function counted(lengths: number[], said: Said = []): number[] {
  const ok = usable(lengths, said);
  return lengths.filter((_, i) => ok[i]);
}

/** Con dos o tres ciclos y uno de más de 1,5 veces otro, no se sabe cuál es el habitual, salvo que se haya confirmado el largo. */
function tooFewToTell(lengths: number[], said: Said): boolean {
  const used = counted(lengths, said);
  const max = Math.max(...used);
  return used.length < 4 && max > 1.5 * Math.min(...used) && !lengths.some((l, i) => l === max && said[i]);
}

/** Media de los ciclos que cuentan, o nada si aún no sería de fiar. */
export function meanLength(lengths: number[], said: Said = []): number | null {
  const used = counted(lengths, said);
  return used.length && !tooFewToTell(lengths, said) ? mean(used) : null;
}

/** El resumen de Ciclos: la media y una frase con el rango y cuánto varían. Nada si aún no hay una media de fiar. */
export function summary({ lengths, said }: Pick<Overview, 'lengths' | 'said'>): { days: number; label: string; text: string } | null {
  const average = meanLength(lengths, said);
  if (average === null) return null;
  const used = counted(lengths, said);
  const days = Math.round(average);
  if (used.length === 1) return { days, label: 'días', text: 'Es lo que duró el único ciclo que cuenta por ahora.' };
  const [min, max] = [Math.min(...used), Math.max(...used)];
  const recent = lengths.slice(-CHARTED);
  const [low, high] = [Math.min(...recent), Math.max(...recent)];
  const varies = Math.round(stdDev(used));
  const span =
    min === max ? 'lo mismo'
    : used.length === 2 ? `${list(used)} días`
    : `entre ${min} y ${max} días`;
  // Con 3 días o menos, el rango ya dice cuánto varían. Si lo que se parece son los últimos, no hay gráfico: se dice aquí.
  const more =
    used.length === 2 || max - min <= ALIKE_DAYS ? ''
    : lookAlike(recent) && usable(lengths, said).slice(-CHARTED).every(Boolean) ? `; los últimos ${recent.length}, ${low === high ? `siempre ${low}` : `entre ${low} y ${high}`}`
    : varies ? ` y suelen variar ${varies === 1 ? 'alrededor de un día' : `unos ${varies}`}`
    : '';
  return { days, label: 'días de media', text: `Tus ${used.length} ciclos${used.length < lengths.length ? ' que cuentan' : ''} han durado ${span}${more}.` };
}

const list = (xs: number[]) => `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;

/** Lo que se dice cuando solo hay ciclos demasiado largos para fiarse sin preguntar. */
const gapText = (days: number[]) => `Entre tus reglas pasan ${days.length === 1 ? days[0] : list(days)} días: quizá falte alguna en medio.`;

/** Avisa de los ciclos que quedan fuera de las cuentas, o de que son pocos y muy distintos. En pausa no pide nada. */
export function missedText(lengths: number[], said: Said = [], paused = false): string | null {
  const unsure = counted(lengths, said).length ? [] : lengths.filter((n, i) => n > MAX_CYCLE_DAY && said[i] === undefined);
  if (unsure.length && paused) return gapText(unsure);
  if (unsure.length)
    return `${gapText(unsure)} Si la recuerdas, añádela. Si fue así, dímelo y ${unsure.length === 1 ? 'lo' : 'los'} uso para estimar.`;
  const missed = likelyMissed(lengths, said);
  const long = lengths.filter((_, i) => missed[i]);
  if (!long.length) {
    return tooFewToTell(lengths, said)
      ? `Tus ciclos de ${list(counted(lengths, said))} días son muy distintos: quizá faltó anotar una regla. Con alguno más podré darte una media.`
      : null;
  }
  const one = long.length === 1;
  const which = one ? `Un ciclo de ${long[0]} días dura` : `Los ciclos de ${list(long)} días duran`;
  return `${which} mucho más que los de alrededor: quizá faltó anotar ${one ? 'una' : 'alguna'} regla. ${
    one ? 'Sigue en tu historial, pero no entra' : 'Siguen en tu historial, pero no entran'
  } en estas cuentas ni en las estimaciones.`;
}

export interface Prediction {
  lastStart: string;
  from: string; // inicio más temprano esperado
  expected: string; // inicio esperado
  to: string; // inicio más tardío esperado
  length: number; // duración típica, en días enteros
  cyclesUsed: number;
  recent: number; // ciclos recientes mirados, con los que quedan fuera de la cuenta
  skipped: boolean; // entre ellos hay alguno que se pidió no contar o que coincide con una pausa
  wide: boolean; // el margen es tan amplio que no orienta
}

/** Usa los últimos 6 ciclos que no se pidió dejar fuera. Necesita al menos uno que cuente. */
export function predictNext(starts: string[], said: Said = []): Prediction | null {
  const lengths = cycleLengths(starts);
  const ok = usable(lengths, said);
  const recent = lengths.flatMap((_, i) => (said[i] === false ? [] : i)).slice(-RECENT);
  const used = recent.filter((i) => ok[i]).map((i) => lengths[i]);
  if (!used.length) return null;
  const n = used.length;
  const length = Math.round(median(used));
  // Mezcla lo que varían tus ciclos con ±3 días de partida, que pesan como 3 ciclos y ceden según anotas.
  const s = Math.sqrt((3 * 3 ** 2 + (n - 1) * stdDev(used) ** 2) / (n + 2));
  const pad = Math.round(1.5 * s * Math.sqrt(1 + 1 / n));
  const lastStart = starts[starts.length - 1];
  return {
    lastStart,
    from: addDays(lastStart, length - pad),
    expected: addDays(lastStart, length),
    to: addDays(lastStart, length + pad),
    length,
    cyclesUsed: n,
    recent: recent.length,
    skipped: recent[0] + recent.length < lengths.length,
    wide: pad > WIDE_PAD,
  };
}

/** En qué se basa la estimación, con palabras. */
export function basisText({ cyclesUsed, recent, skipped }: Prediction): string {
  if (skipped) return `Según ${plural(cyclesUsed, 'ciclo')}, sin los que no cuentan`;
  if (cyclesUsed < recent) return `Según ${cyclesUsed} de tus últimos ${recent} ciclos`;
  return recent === 1 ? 'Según tu último ciclo' : `Según tus últimos ${recent} ciclos`;
}

/** Hoy, ya dentro de las fechas esperadas, hasta cuándo puede llegar; si no, o al mirar otro día, nada. */
export const dueUntil = (pred: Prediction | null, today: string, date = today) =>
  pred && date === today && today >= pred.from && today <= pred.to ? `hasta el ${shortDate(pred.to)}` : null;

/** Con un margen que no orienta: primero que no se puede afinar, y después entre qué días. */
export function wideText(pred: Prediction, today: string, date = today): string {
  const due = dueUntil(pred, today, date);
  return `Tus ciclos varían mucho; aún no puedo afinar. Podría llegar ${due ? `estos días, ${due}` : `entre el ${shortRange(pred.from, pred.to).join(' y el ')}`}.`;
}

/** Las fechas que el calendario marca. Caducadas o demasiado amplias, llenarían el mes sin orientar. */
export const markedDates = ({ pred }: Overview, today: string) => (pred && !pred.wide && today <= pred.to ? pred : null);

/** La próxima regla, si no asoma en el mes que se ve: sus fechas, o hasta cuándo puede llegar, y el mes al que ir. */
export function nextAway(view: Overview, month: Month, today: string): { from: string; to: string; due: string | null; month: Month } | null {
  const dates = markedDates(view, today);
  if (!dates) return null;
  const { from, to } = dates;
  const { y, m } = shownMonth(month, today);
  const seen = toISO(new Date(y, m, 1)).slice(0, 7);
  if (seen >= from.slice(0, 7) && seen <= to.slice(0, 7)) return null;
  const due = dueUntil(dates, today);
  return { from, to, due, month: due ? null : moveMonth(shownMonth(null, from), 0, today) };
}

/** Una prueba negativa muy pronto no es definitiva: por eso no se promete que sea fiable ya. */
export const TEST_ADVICE =
  'Si podría haber embarazo, puedes hacerte una prueba ya. Si sale negativa y la regla no llega, repítela en unos días y, si sigue sin llegar, consúltalo.';

/** Qué decir cuando la regla no llega. Pasados 90 días ya no toca restarle importancia. */
const lateNote = (days: number, late: boolean) =>
  days < LONG_WAIT
    ? `${late ? '' : `Han pasado ${MAX_CYCLE_DAY} días o más desde la última regla anotada. `}Es frecuente que la regla varíe. ${TEST_ADVICE}`
    : 'Han pasado 90 días o más desde la última regla anotada: conviene comentarlo en una consulta, salvo que estés embarazada o dando el pecho. Si podría haber embarazo, puedes hacerte una prueba ya. Si sale negativa, consúltalo igualmente.';

export type CyclePhase = 'menstrual' | 'folicular' | 'ovulatoria' | 'lútea' | 'sin estimar';

export interface DayPhase {
  phase: CyclePhase;
  cycleDay: number | null; // día 1 = primer día de sangrado
  fertile: boolean;
  ovulationDay: string | null; // fecha estimada de ovulación del ciclo actual
  late: boolean; // pasó todo el margen y no hay otra regla anotada
  outside: boolean; // hay sangrado que no es de la menstruación
  length?: number; // duración real, solo si el ciclo ya terminó
  paused?: boolean; // el ciclo coincide con una pausa: no se estima
  open?: boolean; // quizá siga la regla: desde el último sangrado no se ha dicho nada
  doubt?: boolean; // hay un sangrado reciente que llegó muy pronto y no se sabe si es una regla
}

const UNKNOWN: DayPhase = { phase: 'sin estimar', cycleDay: null, fertile: false, ovulationDay: null, late: false, outside: false };

/** La menstruación se anota; las demás fases se deducen del calendario, y así se dice. */
export const phaseName = (phase: CyclePhase) =>
  `Fase ${phase}${phase === 'menstrual' || phase === 'sin estimar' ? '' : ' estimada'}`;

/** Lo primero que se dice de un día: que no se sabe si es una regla, que no ha llegado o el día del ciclo. */
export const dayTitle = ({ phase, cycleDay, late, doubt }: DayPhase, isLate = late) =>
  doubt ? '¿Es una regla?'
  : isLate ? 'Aún no ha llegado'
  : cycleDay ? `Día ${cycleDay} del ciclo` : phaseName(phase);

/** Lo que va debajo: la fase, si se nombra, o el día del ciclo cuando no es el titular. */
export const dayDetail = ({ phase, cycleDay, late, doubt }: DayPhase, isLate = late) =>
  doubt || !cycleDay ? null
  : isLate ? `Día ${cycleDay} del ciclo`
  : phase === 'sin estimar' ? null : phaseName(phase);

/** Qué decir al guardar un día: lo importante que cambió en él, si algo cambió. */
export function savedText(before: DayPhase, after: DayPhase): string {
  const what =
    after.cycleDay === 1 && before.cycleDay !== 1 ? 'Día 1 del ciclo'
    : before.cycleDay === 1 && after.cycleDay !== 1 ? 'Ya no es el día 1'
    : after.outside && !before.outside ? 'Fuera de la regla'
    : '';
  return what ? `Guardado · ${what}` : 'Guardado';
}

/** Días desde el inicio (0 = primer día) hasta la ovulación estimada: el día (ciclo - 13), contando desde 1. */
const ovulationOffset = (cycleLen: number) => cycleLen - LUTEAL_DAYS - 1;

/** Fase tras la menstruación, a `k` días del inicio. */
function phaseAt(k: number, cycleLen: number): CyclePhase {
  // Fuera de lo habitual, contar días hacia atrás no es de fiar: mejor no decir fase.
  if (!isUsual(cycleLen)) return 'sin estimar';
  const ov = ovulationOffset(cycleLen);
  return k < ov - 1 ? 'folicular' : k <= ov + 1 ? 'ovulatoria' : 'lútea';
}

/** Fase estimada de un día del ciclo actual, según el último inicio y la duración típica. */
export function phaseFor(date: string, pred: Prediction | null, lastPeriodLen: number): DayPhase {
  if (!pred) return UNKNOWN;
  const k = diffDays(pred.lastStart, date); // días desde el inicio, 0 = primer día
  if (k < 0) return UNKNOWN;
  const menstrual = k < lastPeriodLen;
  const late = !menstrual && date > pred.to;
  // Con ciclos muy variables, señalar una ovulación sería falsa precisión.
  const usual = isUsual(pred.length) && !pred.wide;
  const ovOffset = ovulationOffset(pred.length);
  return {
    phase: menstrual ? 'menstrual' : late || !usual ? 'sin estimar' : phaseAt(k, pred.length),
    cycleDay: late && k >= MAX_CYCLE_DAY ? null : k + 1,
    fertile: usual && k >= ovOffset - 5 && k <= ovOffset + 1,
    ovulationDay: usual ? addDays(pred.lastStart, ovOffset) : null,
    late,
    outside: false,
  };
}

/**
 * Fase de cualquier día según su ciclo: el del inicio más reciente que no es posterior.
 * Los ciclos terminados usan lo que duraron de verdad, sin retraso ni ventana fértil, que ya no orientan.
 */
export function phaseOn(date: string, logs: DayLog[], starts: string[], pred: Prediction | null): DayPhase {
  const day = phaseAsNoted(date, logs, starts, pred);
  if (day.phase === 'menstrual' || !day.cycleDay || day.cycleDay > REJOIN_DAYS) return day;
  // Hasta el día 7, sin nada dicho del sangrado desde el último anotado, la regla pudo seguir: no se nombra otra fase.
  // Con «No lo sé» tampoco, aunque se diga algo más tarde: sigue sin saberse cuándo terminó.
  const own = periods(logs).find((p) => p.start === addDays(date, 1 - day.cycleDay!))!;
  const open = !logs.some((l) => l.flow && l.date >= addDays(own.start, own.days) && l.date <= date);
  return open || own.atLeast ? { ...day, phase: 'sin estimar', ...(open && { open }) } : day;
}

function phaseAsNoted(date: string, logs: DayLog[], starts: string[], pred: Prediction | null): DayPhase {
  const outside = isOutside(date, logs);
  const i = starts.findIndex((s) => s > date);
  if (i < 0 && !pred && starts.length) {
    // Sin nada con qué estimar, lo anotado basta para saber si hay regla y, un tiempo prudente, el día del ciclo.
    const last = starts[starts.length - 1];
    const k = diffDays(last, date);
    const menstrual = k < periodLength(logs, last);
    return { ...UNKNOWN, phase: menstrual ? 'menstrual' : 'sin estimar', cycleDay: menstrual || k < MAX_CYCLE_DAY ? k + 1 : null, outside };
  }
  if (i < 0) return { ...phaseFor(date, pred, pred ? periodLength(logs, pred.lastStart) : 0), outside };
  if (i === 0) return UNKNOWN;
  const length = diffDays(starts[i - 1], starts[i]);
  const k = diffDays(starts[i - 1], date);
  const phase = k < periodLength(logs, starts[i - 1]) ? 'menstrual' : phaseAt(k, length);
  return { ...UNKNOWN, phase, cycleDay: k + 1, length, outside };
}

/** Lo que conviene explicar de un día pasado, si hay algo. */
export function pastNote({ cycleDay, length, paused, late }: DayPhase): string | null {
  if (late) return null;
  if (!cycleDay) return 'Es anterior a tu primera regla anotada.';
  if (!length) return null;
  if (paused) return `Este ciclo duró ${length} días. Coincidió con una pausa, así que no lo estimo.`;
  return `Este ciclo duró ${length} días.${isUsual(length) ? '' : ' Fuera de 21 a 35 prefiero no estimar la ovulación.'}`;
}

export interface Cycle extends Period {
  length?: number; // sin valor, el ciclo en curso
  counts: boolean; // entra en la media y en la predicción
  paused: boolean; // coincide con una pausa de las estimaciones
  near: boolean; // a 2 días o menos hay un sangrado del que se dijo que no es una regla
}

/** Un sangrado reciente que llegó muy pronto, sin saber si es una regla. */
export interface Asking {
  start: string;
  days: number;
  after: number; // días desde la regla anterior
}

/** Con más días de sangrado que estos, se da por regla aunque llegara pronto. */
const DOUBT_DAYS = 2;

export interface Overview {
  cycles: Cycle[]; // el último está en curso
  lengths: number[];
  said: Said;
  pred: Prediction | null;
  rest: 'paused' | 'resuming' | null; // sin estimar a petición, o a la espera de la primera regla tras volver
  asking?: Asking; // no está en `cycles` ni mueve nada hasta que se sepa
  stale: boolean; // sin predicción y con el último inicio tan atrás que ya no se cuenta el día del ciclo
  day: (date: string) => DayPhase;
}

/**
 * Todo lo que las pantallas saben del ciclo, con lo corregido y las pausas ya aplicadas. Hoy, Calendario, Ciclos y el
 * informe salen de aquí: así no se contradicen. Mientras no se sepa si un sangrado que llegó muy pronto es una regla,
 * todo sigue como antes de él: se pregunta, y no se cambia ninguna fecha.
 */
export function overview(logs: DayLog[], pauses: Pause[], today: string): Overview {
  const past = untilToday(logs, today);
  const found = periods(past);
  const view = viewOf(past, found, pauses, today);
  const last = found[found.length - 1];
  if (!last || view.rest || diffDays(last.start, today) >= REJOIN_DAYS) return view;
  const doubt = doubtOn(last.start, view);
  const bled = past.filter((l) => inPeriods(l) && within(l.date, last));
  // «Regla, sin detallar» ya dice que lo es.
  if (doubt?.kind !== 'short' || bled.length > DOUBT_DAYS || bled.some((l) => l.flow === 'some')) return view;
  const before = viewOf(past, found.slice(0, -1), pauses, today);
  // En las fechas previstas es la regla que se esperaba. Si llega antes, la duda acaba antes que ellas: el margen es de
  // 3 días o más a cada lado, y así nunca se dice que no llegó.
  if (before.pred && !before.pred.wide && last.start >= before.pred.from) return view;
  return {
    ...before,
    asking: { start: last.start, days: last.days, after: doubt.days },
    day: (date) => ({ ...before.day(date), ...(date >= last.start && date <= today && { phase: 'sin estimar', doubt: true }) }),
  };
}

/** Lo que se sabe del ciclo si las reglas son `found`. */
function viewOf(past: DayLog[], found: Period[], pauses: Pause[], today: string): Overview {
  const starts = found.map((p) => p.start);
  const lengths = cycleLengths(starts);
  const paused = starts.map((s, i) => touches(pauses, s, starts[i + 1]));
  const said = found.map((p, i) => p.said ?? (paused[i] ? false : undefined));
  const ok = usable(lengths, said);
  const denials = past.filter((l) => l.period === false && isBleeding(l));
  const rest = activePause(pauses) ? 'paused' : paused[paused.length - 1] ? 'resuming' : null;
  const pred = rest ? null : predictNext(starts, said);
  return {
    cycles: found.map((p, i) => ({ ...p, length: lengths[i], counts: i < lengths.length ? ok[i] : said[i] !== false, paused: paused[i], near: denials.some((l) => Math.abs(diffDays(l.date, p.start)) <= MIN_GAP_DAYS) })),
    lengths,
    said,
    pred,
    rest,
    stale: !pred && !rest && !!starts.length && diffDays(starts[starts.length - 1], today) >= MAX_CYCLE_DAY,
    day(date) {
      if (rest === 'paused') return UNKNOWN;
      const next = starts.findIndex((s) => s > date);
      const i = (next < 0 ? starts.length : next) - 1;
      if (!paused[i]) return phaseOn(date, past, starts, pred);
      const length = lengths[i];
      return { ...UNKNOWN, cycleDay: length ? diffDays(starts[i], date) + 1 : null, length, paused: true };
    },
  };
}

/** Los ciclos que se pidió no contar, o que tocan una pausa, y dónde verlos: el historial enseña los `rows` últimos. */
export function apartText({ cycles, said }: Overview, rows: number): string | null {
  const apart = cycles.flatMap((c, i) => (c.length && said[i] === false ? i : []));
  if (!apart.length) return null;
  const one = apart.length === 1;
  return `${one ? 'Un ciclo queda' : `${apart.length} ciclos quedan`} fuera de estas cuentas. ${one ? 'Lo' : 'Los'} ves en el historial${apart[0] < cycles.length - rows ? ', con «Ver todos»' : ''}.`;
}

/** Días sin regla desde los que se aconseja consultar, sean como sean los ciclos. */
const LONG_WAIT = 90;

/**
 * ¿Lo suyo son ciclos de más de MAX_CYCLE_DAY? Más de la mitad de los últimos que cuentan, con alguno confirmado o
 * cuatro al menos: con menos, pudo faltar una regla. Si pasan de LONG_WAIT, no se dan por habituales.
 */
function longByHabit({ cycles, pred }: Overview): boolean {
  const recent = cycles.filter((c) => c.length && c.counts).slice(-RECENT);
  const long = recent.filter((c) => c.length! > MAX_CYCLE_DAY);
  return !!pred && pred.length < LONG_WAIT && long.length > recent.length / 2 && (recent.length > 3 || long.some((c) => c.said));
}

/**
 * El consejo si la regla no llega: pasado el margen de la predicción o, haya o no predicción, desde MAX_CYCLE_DAY días
 * tras la última anotada. A quien suele tener ciclos más largos, solo lo primero, y siempre desde LONG_WAIT. En pausa, y al volver hasta la próxima regla, nada. Tampoco mientras sigue la regla.
 */
export function lateAdvice(view: Overview, today: string, date = today): string | null {
  const { cycles, rest, pred, day } = view;
  const last = cycles[cycles.length - 1]?.start;
  if (!last || rest || day(today).phase === 'menstrual' || day(date).phase === 'menstrual') return null;
  const late = !!pred && today > pred.to && day(date).late;
  const from = addDays(last, longByHabit(view) ? LONG_WAIT : MAX_CYCLE_DAY);
  return late || (today >= from && date >= from) ? lateNote(diffDays(last, today), late) : null;
}

/** El consejo que se ha visto en esta visita al día. */
export interface Advice {
  text: string;
  last: string; // la última regla anotada entonces
  settled?: boolean; // ya llegó: la frase acaba en el enlace, «cuándo consultar»
}

/**
 * El consejo que se enseña: sale en cuanto hace falta (`now`), pero no se va a media visita, que movería lo de debajo.
 * Si deja de hacer falta por un sangrado nuevo, lo dice sin juzgar; el de LONG_WAIT se queda tal cual.
 */
export function adviceSeen({ cycles }: Overview, now: string | null, seen?: Advice): Advice | undefined {
  const last = cycles[cycles.length - 1]?.start ?? '';
  if (now) return { text: now, last };
  if (!seen || last <= seen.last || seen.text === lateNote(LONG_WAIT, true)) return seen;
  return { text: 'Ya está anotado. Si algo te preocupa, aquí tienes', last: seen.last, settled: true };
}

/** Los ciclos que se pueden confirmar porque, sin ellos, no hay ninguno con que estimar. */
export const unsureCycles = ({ cycles, rest }: Overview): Cycle[] =>
  rest === 'paused' || cycles.some((c) => c.length && c.counts) ? [] : cycles.filter((c) => c.length! > MAX_CYCLE_DAY && c.said === undefined && !c.paused);

/** Qué decir cuando no hay predicción. Nada si se pregunta por un sangrado: hablaría de la próxima regla con esta en duda. */
export function waitText(view: Overview): string {
  const { rest, cycles, stale } = view;
  if (rest === 'paused') return 'Tu diario sigue aquí para lo que quieras anotar.';
  if (rest) return 'Volveré a estimar con tu próxima regla.';
  if (!cycles.length) return 'Anota el sangrado de cada día. Con dos reglas podré estimar la siguiente.';
  const unsure = unsureCycles(view).map((c) => c.length!);
  if (unsure.length) return `${gapText(unsure)} Puedes añadirla o decirme que fue así.`;
  if (view.asking) return '';
  if (stale) return `Hace ${MAX_CYCLE_DAY} días o más de tu última regla anotada. Con la próxima vuelvo a contar.`;
  return cycles.length > 1
    ? 'Aún no hay ningún ciclo que cuente para estimar. Con tu próxima regla lo intento otra vez.'
    : 'Con tu próxima regla sabré cuánto dura tu ciclo y podré estimar fechas.';
}

/** Por qué un ciclo es especial, para que se note en el historial. */
export function cycleTags({ fixed, said, length, counts, paused }: Cycle): string[] {
  const tags = fixed ? ['Inicio corregido por ti'] : [];
  if (!length) return tags;
  if (said !== undefined) tags.push(said ? 'Cuenta: lo elegiste tú' : 'No cuenta: lo elegiste tú');
  else if (!counts) tags.push(paused ? 'No cuenta: en pausa' : 'No cuenta: quizá falta una regla');
  return tags;
}

/** El ciclo cuya regla incluye ese día. */
export const cycleOf = (date: string, { cycles }: Overview) => cycles.find((c, i) => date >= c.start && !(date >= cycles[i + 1]?.start) && date < addDays(c.start, c.days));

export interface Doubt {
  kind: 'short' | 'near' | 'long';
  days: number; // lo que duró el ciclo que terminó ese día, o 0 si no hay anterior
}

/** El ciclo que termina ese día y con qué se compara: los 6 anteriores. */
function endingOn(date: string, view: Overview) {
  const { cycles, rest } = view;
  const i = cycles.findIndex((c) => c.start === date);
  const last = cycles[i - 1];
  if (i < 1 || rest === 'paused' || last.paused) return null;
  const before = cycles.slice(Math.max(0, i - 1 - RECENT), i - 1);
  const lengths = before.filter((c) => c.counts).map((c) => c.length!);
  const typical = lengths.length ? median(lengths) : null;
  // Sin nada con que comparar, solo si por eso no se estima, o si ya se contestó.
  const alone = last.length! > MAX_CYCLE_DAY && (last.said !== undefined || unsureCycles(view).length > 0);
  return { last, before, typical, next: cycles[i], long: (n: number) => (typical === null ? alone : n > 1.5 * typical) };
}

/** El ciclo que termina ese día, si es tan largo que pudo faltar una regla, se haya contestado o no. */
export function longBefore(date: string, view: Overview): Cycle | null {
  const end = endingOn(date, view);
  return end?.long(end.last.length!) ? end.last : null;
}

/**
 * ¿Hay algo que preguntar del inicio de ese día? Solo si deja un ciclo de menos de 21 días en quien no suele tenerlos,
 * si a 2 días o menos hay un «no es una regla», o si el ciclo que termina dura más de 1,5 veces la mediana de los 6
 * anteriores. Contestar, o haber confirmado antes un ciclo así, la calla.
 */
export function doubtOn(date: string, view: Overview): Doubt | null {
  if (view.asking?.start === date) return { kind: 'short', days: view.asking.after };
  const start = view.cycles.find((c) => c.start === date);
  const end = endingOn(date, view);
  const days = end?.last.length ?? 0;
  const near = start?.near && !start.fixed && !start.paused && !view.rest ? ({ kind: 'near', days } as const) : null;
  if (!end) return near;
  const { last, before, typical, next, long } = end;
  if (days < 21) {
    const known = before.some((c, j) => c.length! < 21 && (before[j + 1] ?? last).fixed);
    return next.fixed || known || (typical !== null && typical < 21) ? near : { kind: 'short', days };
  }
  if (near) return near;
  return long(days) && last.said === undefined && !before.some((c) => c.said && long(c.length!)) ? { kind: 'long', days } : null;
}

/** La pregunta del titular, para los días y pantallas en que ese sangrado no está a la vista. */
export const askNote = ({ asking }: Overview) =>
  asking ? { text: `El sangrado del ${shortDate(asking.start)} llegó ${asking.after} días después de tu regla anterior.`, action: '¿Es una regla?' } : null;

/** Lo que se pregunta ese día, si hay alguna duda. */
export function askedOn(date: string, view: Overview): string | undefined {
  const kind = view.day(date).doubt ? 'short' : doubtOn(date, view)?.kind;
  return kind && (kind === 'long' ? '¿Faltó alguna?' : '¿Es una regla?');
}

/** La línea bajo el sangrado. Si el titular ya pregunta, y lo hace en todos esos días, aquí solo se responde. */
export function lineOn(date: string, log: DayLog | undefined, view: Overview): ReturnType<typeof fixNote> {
  if (!view.day(date).doubt) return fixNote(log, view);
  return { ...(date === view.asking!.start ? fixNote(log, view) : askNote(view))!, action: 'Responder' };
}

/** Lo que se dice en el propio día: una duda, o lo que se corrigió. Con el texto del botón que lo abre. */
export function fixNote(log: DayLog | undefined, view: Overview): { text: string; action: string } | null {
  if (!log || !isBleeding(log)) return null;
  const doubt = doubtOn(log.date, view);
  if (doubt?.kind === 'near') return { text: 'Muy cerca hay un sangrado que dijiste que no es una regla.', action: '¿Es una regla?' };
  if (doubt)
    return { text: `Han pasado ${doubt.days} días desde tu regla anterior.`, action: doubt.kind === 'short' ? '¿Es una regla?' : '¿Faltó alguna?' };
  const said = view.cycles.find((c) => c.start === log.date)?.said;
  const last = longBefore(log.date, view)?.said;
  const text = [
    last !== undefined && `El ciclo anterior ${last ? 'cuenta' : 'no cuenta'}: lo elegiste tú.`,
    log.period !== undefined && (log.period ? 'Dijiste que tu regla empezó este día.' : 'Dijiste que este sangrado no es una regla.'),
    said !== undefined && `${said ? 'Pediste contar' : 'Pediste no contar'} este ciclo.`,
  ].filter(Boolean);
  return text.length ? { text: text.join(' '), action: 'Cambiar' } : null;
}
