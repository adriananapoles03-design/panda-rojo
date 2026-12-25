// Importar una copia sin perder nada: de cada día vale lo más reciente, y se puede deshacer. Reglas en docs/decisiones.md, de la 80 a la 86.
import { byDay, plural, reconcile, same, type DayLog } from './cycle';
import { draftToLog, mergeDraft, toDraft } from './drafts';
import { named } from './past';
import { activePause, mergePauses, type Pause } from './pause';
import { mergeSymptoms, type Symptom } from './symptoms';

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
  updated: number; // días en los que la copia es más reciente
  kept: number; // días en los que lo de aquí es más reciente
  fixed: number; // días de aquí en los que cambia lo que se dijo de una regla o un ciclo
  paused: number; // pausas que entran
  pausing: boolean; // las estimaciones pasan a estar en pausa
  listed: boolean; // cambia la lista de síntomas
  changes: boolean;
}

/**
 * Qué cambia al importar. En la duda manda lo de este dispositivo: si empatan, o si no se puede saber cuál es más
 * reciente. Una fecha de cambio imposible, o a más de un día en el futuro, es de un reloj mal puesto: entra si el día falta, pero no
 * gana a nada, ni entonces ni después.
 */
export function mergeCopy(mine: Stored, copy: Stored, now = Date.now()): Merge {
  const here = byDay(mine.logs);
  const theirs = new Map<string, DayLog>();
  for (const log of copy.logs) {
    const l = log.updatedAt >= 0 && log.updatedAt <= now + SKEW ? log : { ...log, updatedAt: 0 };
    if (!(theirs.get(l.date)?.updatedAt! >= l.updatedAt)) theirs.set(l.date, l);
  }
  const newer = (l: DayLog) => !here.has(l.date) || l.updatedAt > here.get(l.date)!.updatedAt;
  const mixed = new Map([...here, ...byDay([...theirs.values()].filter(newer))]);
  const fixes = reconcile([...mixed.values()], [mine.logs, [...theirs.values()]]);
  const all = new Map([...mixed, ...byDay(fixes)]);
  // Un día que ya decía lo mismo no se toca, aunque la copia lo guardara después.
  const equal = (l: DayLog) => same(l, here.get(l.date)) && same(mixed.get(l.date), l);
  const logs = [...all.values()].filter((l) => !equal(l));
  const won = (l: DayLog) => !same(mixed.get(l.date), here.get(l.date));
  const fixed = logs.filter((l) => {
    const old = here.get(l.date);
    return !won(l) && (l.period !== old?.period || l.counts !== old?.counts);
  });

  const symptoms = mergeSymptoms(mine.symptoms, copy.symptoms);
  const pauses = mergePauses(mine.pauses, copy.pauses);
  const paused = pauses.length - mine.pauses.length;
  const listed = !same(symptoms, mine.symptoms);
  const added = logs.filter((l) => !here.has(l.date)).length;
  // Al encajar las respuestas, alguno puede acabar como estaba.
  const updated = logs.filter((l) => here.has(l.date) && won(l) && !same(l, here.get(l.date))).length;
  const changes = added + updated + fixed.length + paused > 0 || listed;
  return {
    logs: changes ? logs : [],
    symptoms, pauses, paused, listed, added, updated, changes,
    kept: [...theirs.values()].filter((l) => l.updatedAt < here.get(l.date)?.updatedAt! && !same(l, here.get(l.date)) && !fixed.some((f) => f.date === l.date)).length,
    fixed: fixed.length,
    pausing: !activePause(mine.pauses) && !!activePause(pauses),
  };
}

/** Lo que va a pasar, dicho antes: solo las frases que hacen falta. */
export function importText({ added, updated, kept, fixed, paused, pausing, listed, changes }: Merge): string[] {
  if (!changes) return [kept ? 'No cambia nada: lo que tienes aquí es igual o más reciente.' : 'No cambia nada: ya tienes aquí todo lo de esta copia.'];
  const say = (n: number, one: string, many: string) => (n === 1 ? one : n ? many : '');
  return [
    say(added, 'Entra 1 día que aquí no está.', `Entran ${added} días que aquí no están.`),
    say(updated, '1 día se actualiza: en la copia es más reciente.', `${updated} días se actualizan: en la copia son más recientes.`),
    say(kept, '1 día se queda como está: lo tuyo es más reciente.', `${kept} días se quedan como están: lo tuyo es más reciente.`),
    fixed ? `Lo que dijiste de tu regla se ajusta en ${plural(fixed, 'día')}, para que encaje con la copia.` : '',
    paused === 1 && pausing ? 'Las estimaciones quedarán en pausa, como en la copia.'
    : say(paused, 'Entra 1 pausa', `Entran ${paused} pausas`) + (pausing ? ', y las estimaciones quedarán en pausa.' : paused ? '.' : ''),
    listed ? 'Tu lista de síntomas se completa con la de la copia.' : '',
  ].filter(Boolean);
}

/** Lo que pasó, dicho después. */
export function importedText({ added, updated, pausing }: Merge): string {
  const days = [
    added && `${plural(added, 'día')} ${added === 1 ? 'nuevo' : 'nuevos'}`,
    updated && `${added ? updated : plural(updated, 'día')} ${updated === 1 ? 'actualizado' : 'actualizados'}`,
  ].filter(Boolean).join(' y ');
  return `Copia importada${days && `: ${days}`}.${pausing ? ' Las estimaciones están en pausa.' : ''}`;
}

/** El sangrado y lo que se dijo de él van juntos: si ella cambió algo, se queda todo lo suyo. */
const bleeding = (l?: DayLog) =>
  l && { flow: l.flow, atLeast: l.atLeast, period: l.period, counts: l.counts, gap: l.gap, instead: l.instead, from: l.from, off: l.off };

/** Un día como estaba en `before`, más lo que ella cambió después de importar, de `after` a `now`. */
function undoDay(before: DayLog | undefined, after: DayLog | undefined, now: DayLog): DayLog | undefined {
  const blood = same(bleeding(now), bleeding(after)) ? bleeding(before) : bleeding(now);
  const log = draftToLog(now.date, { ...mergeDraft(toDraft(before), toDraft(now), toDraft(after)), flow: blood?.flow });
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

/** Las pausas al deshacer: se van las que entraron, salvo las que ella haya tocado. */
export const undoPauses = (now: Pause[], before: Pause[], after: Pause[]): Pause[] => {
  const is = (p: Pause) => (o: Pause) => same(o, p);
  return now.filter((p) => before.some(is(p)) || !after.some(is(p)));
};

/** Lo que no se deshizo porque ella lo cambió después, si hay algo. */
export const undoneText = (kept: string[], today: string): string | undefined =>
  kept.length ? `Deshecho, salvo lo que cambiaste después ${kept.length === 1 ? `el ${named(kept[0], today)}` : `en ${kept.length} días`}.` : undefined;
