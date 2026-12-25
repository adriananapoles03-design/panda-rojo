// Importar una copia sin perder nada: de cada día vale lo más reciente, completado con lo que le falte, y se puede deshacer.
// Reglas en docs/decisiones.md, de la 80 a la 86 y la 100.
import { byDay, carryFix, isBleeding, plain, plural, reconcile, same, type DayLog } from './cycle';
import { draftToLog, joinNotes, mergeDraft, toDraft } from './drafts';
import { hasMedication, splitMedication } from './medication';
import { named } from './past';
import { activePause, mergePauses, type Pause } from './pause';
import { keyIn, mergeSymptoms, nameKey, type Symptom } from './symptoms';

/** Lo que pueden diferir dos relojes sin que uno esté mal puesto, con cualquier huso horario. Decisión nuestra. */
const SKEW = 86_400_000;

export interface Stored {
  logs: DayLog[];
  symptoms: Symptom[];
  pauses: Pause[];
}

export interface Merge extends Stored {
  logs: DayLog[]; // solo los registros que hay que escribir
  added: number; // días que aquí no están
  updated: number; // días de aquí que cambian: los completados y los sustituidos
  completed: number; // solo ganan algo que les faltaba
  replaced: number; // la copia es más reciente y cambia algo que aquí se había anotado
  lost: string[]; // qué se sustituye, con palabras
  kept: number; // días que no cambian porque lo de aquí es más reciente
  doubted: number; // días de la copia guardados en el futuro, según el reloj de este móvil
  fixed: number; // días de aquí en los que cambia lo que se dijo de una regla o un ciclo
  paused: number; // pausas que entran
  clashing: number; // pausas de la copia que no entran
  pausing: boolean; // las estimaciones pasan a estar en pausa
  listed: boolean; // cambia la lista de síntomas
  changes: boolean;
  own: boolean; // la copia se hizo en este dispositivo
  complete: boolean; // aquí ya está, igual, todo lo de la copia
  tied: boolean; // algo distinto se queda fuera sin que lo de aquí sea más reciente
}

type Key = (id: string) => string;

/** Lo que `log` no trae y `other` sí, menos el sangrado. «Ninguno» y 0 son datos; «sin anotar», no. */
function fill(log: DayLog, other: DayLog | undefined, key: Key): DayLog {
  if (!other) return log;
  const has = log.symptoms.map((s) => key(s.id));
  const medication = splitMedication((other.medication ?? []).join()).filter((m) => !hasMedication((log.medication ?? []).join(), m));
  return {
    ...log,
    pain: log.pain ?? other.pain,
    energy: log.energy ?? other.energy,
    mood: log.mood ?? other.mood,
    sleepHours: log.sleepHours ?? other.sleepHours,
    symptoms: [...log.symptoms, ...other.symptoms.filter((s) => !has.includes(key(s.id)))],
    medication: medication.length ? [...(log.medication ?? []), ...medication] : log.medication,
    notes: joinNotes(log.notes ?? '', other.notes ?? '') || undefined,
  };
}

/** La intensidad de cada síntoma, por su nombre: si estaba dos veces, la mayor. */
function levels(log: DayLog, key: Key) {
  const found = new Map<string, number>();
  for (const s of log.symptoms) found.set(key(s.id), Math.max(s.severity, found.get(key(s.id)) ?? 0));
  return found;
}

/** Un día sin el orden en que se anotó ni cómo se escribió cada nombre. */
const gist = (log: DayLog, key: Key) => plain({
  ...log,
  symptoms: [...levels(log, key)].map(String).sort(),
  medication: splitMedication((log.medication ?? []).join()).map(nameKey).sort(),
  notes: (log.notes ?? '').split('\n').map((l) => l.trim()).filter(Boolean).sort(),
});

/** Lo que ella ve de un día. */
const shown = (log: DayLog): DayLog => ({ ...log, instead: undefined, from: undefined, off: undefined });

const FIELDS = { flow: 'el sangrado', pain: 'el dolor', energy: 'la energía', mood: 'el ánimo', sleepHours: 'el sueño' } as const;
const LEVEL = 'la intensidad de algún síntoma';
const ANSWER = 'lo que dijiste de tu regla';
const ANSWERS = ['period', 'counts', 'gap'] as const;
const WORDS = [...Object.values(FIELDS), LEVEL, ANSWER];

/** Lo que `was` decía y `now` dice de otra manera. Lo que se suma no se pierde. */
function lostIn(was: DayLog, now: DayLog, key: Key): string[] {
  const level = levels(now, key);
  const lost: string[] = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter((k) => was[k] !== undefined && was[k] !== now[k]).map((k) => FIELDS[k]);
  if ([...levels(was, key)].some(([id, n]) => level.get(id) !== n)) lost.push(LEVEL);
  if (ANSWERS.some((k) => was[k] !== undefined && was[k] !== (now[k] ?? now.off?.[k]))) lost.push(ANSWER);
  return lost;
}

/**
 * Qué cambia al importar. En la duda manda lo de este dispositivo: si empatan, o si no se puede saber cuál es más
 * reciente. Una fecha de cambio imposible, o a más de un día en el futuro, es de un reloj mal puesto: entra si el día falta, pero no
 * gana a nada, ni entonces ni después. Gane quien gane, lo que no trae se toma del otro: así no se pierde nada escrito.
 * Si la copia se hizo aquí (`own`), un día guardado después no se toca: lo que le falte es que ella lo quitó.
 */
export function mergeCopy(mine: Stored, copy: Stored & { exportedAt?: string }, now = Date.now(), own = false): Merge {
  const here = byDay(mine.logs);
  const theirs = new Map<string, DayLog>();
  const future = (l: DayLog) => l.updatedAt > now + SKEW;
  const early = new Set(copy.logs.filter(future).map((l) => l.date));
  for (const log of copy.logs) {
    const l = log.updatedAt >= 0 && !future(log) ? log : { ...log, updatedAt: 0 };
    if (!(theirs.get(l.date)?.updatedAt! >= l.updatedAt)) theirs.set(l.date, l);
  }
  const since = own ? Date.parse(copy.exportedAt!) : NaN;
  const later = (date: string) => here.get(date)?.updatedAt! >= since;
  const open = new Map([...theirs].filter(([date]) => !later(date)));
  const newer = (l: DayLog) => !here.has(l.date) || l.updatedAt > here.get(l.date)!.updatedAt;
  const key = keyIn([...copy.symptoms, ...mine.symptoms]);
  const gists = new WeakMap<DayLog, string>(); // con años de datos, cada día se compara varias veces
  const said = (l: DayLog) => gists.get(l) ?? (gists.set(l, gist(l, key)), gists.get(l)!);
  const equal = (a: DayLog, b?: DayLog) => a === b || (!!b && said(a) === said(b));
  const alike = (a: DayLog, b?: DayLog) => !!b && equal(shown(a), shown(b));
  const winners = new Map([...here, ...byDay([...open.values()].filter(newer))]);
  const rivals = new Map([...winners].map(([date, l]) => [date, (l === here.get(date) ? open : here).get(date)] as const).filter(([date, l]) => l && !same(l, winners.get(date))));

  // El sangrado que falta vuelve como si se anotara otra vez, con lo que se dijo de él; lo que se apagó después manda.
  const mixed = new Map(winners);
  const chosen = new Map(winners);
  for (const [date, log] of winners) {
    const from = !log.flow && rivals.get(date);
    if (!from || !from.flow) continue;
    const { flow, atLeast, period, counts, gap, instead, from: origin } = from;
    if (!isBleeding(from)) mixed.set(date, { ...log, flow, atLeast: undefined });
    else {
      const said = period ?? counts;
      const old = { ...mixed.get(date)!, off: log.off ?? (said === undefined ? undefined : { period, counts, gap, instead, from: origin }) };
      mixed.set(date, old);
      for (const l of carryFix([...mixed.values()], date, { ...old, flow, atLeast })) mixed.set(l.date, l);
    }
    chosen.set(date, mixed.get(date)!);
  }
  const fixes = reconcile([...mixed.values()], [mine.logs, [...open.values()]]);
  const full = (l: DayLog) => fill(l, rivals.get(l.date), key);
  const best = new Map([...chosen].map(([date, l]) => [date, full(l)]));
  const logs = [...new Map([...mixed, ...byDay(fixes)]).values()].map((l) => (l === chosen.get(l.date) ? best.get(l.date)! : full(l))).filter((l) => {
    // Un día que ya decía lo mismo no se toca, aunque la copia lo guardara después.
    return !equal(l, here.get(l.date)) || !equal(best.get(l.date)!, l);
  });
  const old = logs.filter((l) => here.has(l.date));
  // Lo que ella ve cambiar en cada día. Una respuesta que cambia solo para encajar va aparte: no es que la copia sea más reciente.
  const seen = old.map((l) => {
    const [was, taken] = [here.get(l.date)!, best.get(l.date)!];
    const lost = lostIn(was, l, key).filter((w) => w !== ANSWER || lostIn(was, taken, key).includes(w));
    const settled = ANSWERS.some((k) => l[k] !== was[k] && l[k] !== taken[k]);
    const told = ANSWERS.some((k) => was[k] === undefined && l[k] !== undefined && l[k] === taken[k]);
    const bare = { ...l, period: was.period, counts: was.counts, gap: was.gap };
    return { lost, settled, changed: lost.length > 0 || (!equal(taken, was) && (told || !alike(bare, was))) };
  });
  const lost = seen.map((d) => d.lost).filter((all) => all.length);
  const updated = seen.filter((d) => d.changed).length;
  const fixed = seen.filter((d) => d.settled).length;

  const symptoms = mergeSymptoms(mine.symptoms, copy.symptoms);
  const pauses = mergePauses(mine.pauses, copy.pauses);
  const paused = pauses.length - mine.pauses.length;
  const listed = !same(symptoms, mine.symptoms);
  const added = logs.length - old.length;
  // Lo de la copia que no está también aquí.
  const other = [...theirs.values()].filter((l) => {
    const was = here.get(l.date);
    if (was && same(l, was)) return false;
    return !was || !alike(fill(was, l, key), was) || lostIn(l, was, key).length > 0;
  });
  const doubted = other.filter((l) => !l.updatedAt && early.has(l.date));
  const clashing = copy.pauses.filter((p) => !pauses.some((o) => same(o, p))).length;
  const known = (s: Symptom) => mine.symptoms.some((m) => (m.id === s.id || nameKey(m.name) === nameKey(s.name)) && !m.hidden === !s.hidden);
  const changes = added + updated + fixed + paused > 0 || listed;
  const kept = other.filter((l) => (later(l.date) || l.updatedAt < here.get(l.date)?.updatedAt!) && !doubted.includes(l) && !old.some((o) => o.date === l.date)).length;
  const rest = clashing > 0 || !copy.symptoms.every(known);
  return {
    logs: changes ? logs : [],
    symptoms, pauses, paused, clashing, listed, added, updated, fixed, kept, changes, own,
    completed: updated - lost.length,
    replaced: lost.length,
    lost: [...WORDS].filter((w) => lost.flat().includes(w)),
    doubted: doubted.length,
    pausing: !activePause(mine.pauses) && !!activePause(pauses),
    complete: !other.length && !rest,
    tied: other.length > kept || rest,
  };
}

/** Lo que va a pasar, dicho antes: solo las frases que hacen falta. */
export function importText({ added, completed, replaced, lost, kept, doubted, fixed, paused, clashing, pausing, listed, changes, own, complete, tied }: Merge): string[] {
  const say = (n: number, one: string, many: string) => (n === 1 ? one : n ? many : '');
  const nothing = complete ? 'ya tienes aquí todo lo de esta copia' : tied ? 'se queda lo que tienes aquí' : 'lo que tienes aquí es igual o más reciente';
  const rest = [
    say(clashing, 'Una pausa de la copia no entra: coincide con la que tienes aquí.', `${clashing} pausas de la copia no entran: coinciden con lo que tienes aquí.`),
    say(doubted, '1 día de la copia parece guardado', `${doubted} días de la copia parecen guardados`) + (doubted ? ' en el futuro: mira si este móvil tiene bien la fecha.' : ''),
  ];
  const stay = own ? say(kept, '1 día se queda como está: cambió después de hacer esta copia. Si quieres el de la copia, borra antes ese día.', `${kept} días se quedan como están: cambiaron después de hacer esta copia. Si quieres alguno de la copia, borra antes ese día.`)
    : say(kept, '1 día se queda como está: lo tuyo es más reciente.', `${kept} días se quedan como están: lo tuyo es más reciente.`);
  if (!changes) return [...(own && kept ? ['No cambia nada.', stay] : [`No cambia nada: ${nothing}.`]), ...rest].filter(Boolean);
  return [
    own ? say(added, 'Vuelve 1 día que ya no está aquí.', `Vuelven ${added} días que ya no están aquí.`)
    : say(added, 'Entra 1 día que aquí no está.', `Entran ${added} días que aquí no están.`),
    say(completed, '1 día se completa con lo que le faltaba', `${completed} días se completan con lo que les faltaba`) + (completed ? ', también si lo habías quitado.' : ''),
    replaced ? `En ${plural(replaced, 'día')} la copia es más reciente y sustituye algo tuyo: ${[lost.slice(0, -1).join(', '), ...lost.slice(-1)].filter(Boolean).join(' y ')}. Lo demás se queda.` : '',
    stay,
    fixed ? `Lo que dijiste de tu regla se ajusta en ${plural(fixed, 'día')}, para que encaje con la copia.` : '',
    paused === 1 && pausing ? 'Las estimaciones quedarán en pausa, como en la copia.'
    : say(paused, 'Entra 1 pausa', `Entran ${paused} pausas`) + (pausing ? ', y las estimaciones quedarán en pausa.' : paused ? '.' : ''),
    listed ? 'Tu lista de síntomas se completa con la de la copia.' : '',
    ...rest,
  ].filter(Boolean);
}

/** Lo que pasó, dicho después. */
export function importedText({ added, updated, pausing }: Merge): string {
  const days = [
    added && `${plural(added, 'día')} ${added === 1 ? 'nuevo' : 'nuevos'}`,
    updated && `${added ? updated : plural(updated, 'día')} ${updated === 1 ? 'actualizado' : 'actualizados'}`,
  ].filter(Boolean).join(' y ');
  return `Copia importada${days && `: ${days}`}.${pausing ? ' Las estimaciones han quedado en pausa.' : ''}`;
}

/** El sangrado y lo que se dijo de él van juntos: si ella cambió algo, se queda todo lo suyo. */
const bleeding = (l?: DayLog) =>
  l && { flow: l.flow, atLeast: l.atLeast, period: l.period, counts: l.counts, gap: l.gap, instead: l.instead, from: l.from, off: l.off };

/** Un día como estaba en `before`, más lo que ella cambió después de importar, de `after` a `now`. */
function undoDay(before: DayLog | undefined, after: DayLog | undefined, now: DayLog): DayLog | undefined {
  const blood = same(bleeding(now), bleeding(after)) ? bleeding(before) : bleeding(now);
  const next = mergeDraft(toDraft(before), toDraft(now), toDraft(after));
  const log = draftToLog(now.date, { ...next, flow: blood?.flow });
  return log ? { ...log, ...blood, updatedAt: now.updatedAt } : undefined;
}

/** Los registros al deshacer: los de antes de importar, salvo lo que ella cambió después. `kept`: en qué días. */
export function undoLogs(before: DayLog[], after: DayLog[], now: DayLog[]): { logs: DayLog[]; kept: string[] } {
  const [old, left, out] = [byDay(before), byDay(after), byDay(now)];
  const kept: string[] = [];
  for (const [date, brought] of left) {
    const was = old.get(date);
    const log = out.get(date);
    if (same(was, brought) && was?.updatedAt === brought.updatedAt) continue;
    const next = same(log, brought) ? was : log && undoDay(was, brought, log);
    if (same(next, was)) {
      if (was) out.set(date, was);
      else out.delete(date);
      continue;
    }
    kept.push(date);
    if (next) out.set(date, next);
    else out.delete(date);
  }
  for (const log of reconcile([...out.values()], [before, now])) out.set(log.date, log);
  return { logs: [...out.values()], kept };
}

/** La lista al deshacer. Uno que trajo la copia y ya se usa (`used`) no se borra: perdería su nombre. */
export const undoSymptoms = (before: Symptom[], after: Symptom[], now: Symptom[], used: string[]): Symptom[] =>
  now.flatMap((s) => {
    const was = before.find((b) => b.id === s.id);
    if (same(s, was) || !same(s, after.find((a) => a.id === s.id))) return s;
    return was ?? (used.includes(s.id) ? { ...s, hidden: true } : []);
  });

/**
 * Las pausas al deshacer: se van las que entraron, también si ella solo las terminó. `kept`: si alguna se queda porque
 * le cambió otra cosa; al cambiarle el inicio, la que entró abierta ya no aparece.
 */
export function undoPauses(now: Pause[], before: Pause[], after: Pause[]): { pauses: Pause[]; kept: boolean } {
  const own = (p: Pause) => before.some((b) => same(b, p));
  const brought = after.filter((p) => !own(p));
  const pauses = now.filter((p) => own(p) || !brought.some((b) => same(b, p) || (!b.to && same(b, { ...p, to: undefined }))));
  const moved = brought.some((b) => !b.to && !now.some((p) => p.from === b.from));
  return { pauses, kept: pauses.some((p) => !own(p) && (brought.some((b) => b.from === p.from) || (moved && !after.some((a) => a.from === p.from)))) };
}

/** Lo que no se deshizo porque ella lo cambió después, si hay algo. */
export function undoneText(days: string[], today: string, pause = false): string | undefined {
  const where = [days.length === 1 ? `el ${named(days[0], today)}` : days.length ? `en ${days.length} días` : '', pause && 'en la pausa'].filter(Boolean);
  return where.length ? `Deshecho, salvo lo que cambiaste después ${where.join(' y ')}.` : undefined;
}
