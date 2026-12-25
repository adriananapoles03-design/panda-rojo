// Borradores: cambios de un día que aún no se han guardado.
import { FLOWS, inRange, validSymptomEntry } from './backup';
import type { DayLog, Flow, SymptomEntry } from './cycle';
import { isISODate } from './dates';
import { hasMedication, splitMedication } from './medication';

export interface Draft {
  flow?: Flow; // sin valor: sin anotar
  pain?: number;
  energy?: number;
  mood?: number;
  sleepHours?: number;
  symptoms: SymptomEntry[];
  medication: string;
  notes: string;
}

/** El orden de los campos es siempre el mismo: sameDraft depende de ello. */
export function toDraft(log: DayLog | undefined): Draft {
  return {
    flow: log?.flow,
    pain: log?.pain,
    energy: log?.energy,
    mood: log?.mood,
    sleepHours: log?.sleepHours,
    symptoms: log?.symptoms ?? [],
    medication: (log?.medication ?? []).join(', '),
    notes: log?.notes ?? '',
  };
}

/** El registro que sale de un borrador, o nada si no hay nada anotado. */
export function draftToLog(date: string, { medication, notes, ...rest }: Draft): Omit<DayLog, 'updatedAt'> | null {
  const taken = splitMedication(medication);
  const log = { date, ...rest, medication: taken.length ? taken : undefined, notes: notes.trim() || undefined };
  return sameDraft(toDraft(log as DayLog), toDraft(undefined)) ? null : log;
}

/** ¿Hay algo que el calendario no diría con el sangrado? Síntomas, una nota, o lo que sea en un día sin sangrado anotado. */
export const hasOther = (log?: DayLog): boolean => !!log && (log.symptoms.length > 0 || !!log.notes?.trim() || (!log.flow && !!draftToLog(log.date, toDraft(log))));

/** Dos notas en una, sin perder ni repetir nada, también si ya se unieron antes o en otro orden. */
export function joinNotes(base: string, after: string): string {
  if (!after.trim() || base.includes(after.trim())) return base;
  if (after.includes(base.trim())) return after;
  const lines = base.split('\n').map((l) => l.trim());
  const fresh = after.split('\n').filter((l) => !l.trim() || !lines.includes(l.trim())).join('\n');
  return fresh.trim() ? `${base}\n${fresh}` : base;
}

/**
 * Lo recuperado al deshacer (`base`) más lo que cambió desde entonces, de `from` a `after`. Lo nuevo gana en su
 * campo; síntomas, medicación y nota se suman para no perder nada de lo escrito.
 */
export function mergeDraft(base: Draft, after: Draft, from: Draft): Draft {
  const pick = <K extends keyof Draft>(key: K) => (after[key] === from[key] ? base[key] : after[key]);
  const severity = (d: Draft, id: string) => d.symptoms.find((s) => s.id === id)?.severity;
  const touched = (id: string) => severity(after, id) !== severity(from, id);
  const ids = [...new Set([...base.symptoms, ...after.symptoms].map((s) => s.id))];
  const gone = splitMedication(from.medication).filter((m) => !hasMedication(after.medication, m));
  const added = splitMedication(after.medication).filter((m) => !hasMedication(from.medication, m));
  const notes = after.notes === from.notes || !after.notes.trim() || base.notes === from.notes ? pick('notes') : joinNotes(base.notes, after.notes);
  return {
    flow: pick('flow'),
    pain: pick('pain'),
    energy: pick('energy'),
    mood: pick('mood'),
    sleepHours: pick('sleepHours'),
    symptoms: ids.flatMap((id) => {
      const level = severity(touched(id) ? after : base, id);
      return level ? { id, severity: level } : [];
    }),
    medication: gone.length || added.length
      ? splitMedication([...splitMedication(base.medication).filter((m) => !hasMedication(gone.join(), m)), ...added].join()).join(', ')
      : base.medication,
    notes,
  };
}

export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

/** El borrador cuando el registro cambia por debajo, de `from` a `to`: conserva solo lo que ella cambió. Nada, si ya no cambia nada. */
export function rebase(draft: Draft, from?: DayLog, to?: DayLog): Draft | undefined {
  if (sameDraft(toDraft(from), toDraft(to))) return draft;
  const next = mergeDraft(toDraft(to), draft, toDraft(from));
  return sameDraft(next, toDraft(to)) ? undefined : next;
}

/**
 * El borrador de un día al deshacer una importación: el que había (`saved`), más lo que ella escribió después. `left` es
 * lo que quedó de él al importar, y `draft`, el de ahora; el registro pasó por `brought`, `now` y, ya deshecho, `to`.
 */
export function undoDraft(saved: Draft, left: Draft | undefined, draft: Draft | undefined, brought?: DayLog, now?: DayLog, to?: DayLog): Draft | undefined {
  if (left && !draft) return; // lo guardó o lo descartó
  const next = mergeDraft(saved, draft ?? toDraft(now), left ?? toDraft(brought));
  return sameDraft(next, toDraft(to)) ? undefined : next;
}

/** «Sin detallar» lleva la misma marca que en la base: la versión publicada no perdería el sangrado. */
export const stringifyDrafts = (drafts: Map<string, Draft>) =>
  JSON.stringify(Object.fromEntries([...drafts].map(([date, d]) => [date, d.flow === 'some' ? { ...d, flow: 'light', flowSome: true } : d])));

/** Lee los borradores guardados. De los datos dañados conserva lo que se entiende. */
export function parseDrafts(text: string | null): Map<string, Draft> {
  const drafts = new Map<string, Draft>();
  let data: unknown;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    return drafts;
  }
  for (const [date, d] of Object.entries(data ?? {})) {
    if (!isISODate(date) || !d) continue;
    const scale = (v: unknown, min: number, max: number) => (inRange(v, min, max) ? (v as number) : undefined);
    drafts.set(date, {
      flow: d.flowSome && d.flow === 'light' ? 'some' : FLOWS.includes(d.flow) ? d.flow : undefined,
      pain: scale(d.pain, 0, 10),
      energy: scale(d.energy, 1, 5),
      mood: scale(d.mood, 1, 5),
      // Se escribe a mano: se conserva tal cual, aunque esté a medias.
      sleepHours: typeof d.sleepHours === 'number' ? d.sleepHours : undefined,
      symptoms: Array.isArray(d.symptoms) ? d.symptoms.filter(validSymptomEntry) : [],
      medication: typeof d.medication === 'string' ? d.medication : '',
      notes: typeof d.notes === 'string' ? d.notes : '',
    });
  }
  return drafts;
}

/** Texto que hay que almacenar tras cambiar o quitar un solo día; null si no queda ninguno. */
export function withDraft(text: string | null, date: string, draft?: Draft): string | null {
  const drafts = parseDrafts(text);
  if (draft) drafts.set(date, draft);
  else drafts.delete(date);
  return drafts.size ? stringifyDrafts(drafts) : null;
}

/** Lo que sigue sin guardar de `now` después de guardar `sent` como `log`. */
export const keepDraft = (now: Draft | undefined, sent: Draft, log: DayLog | undefined): Draft | undefined =>
  now && now !== sent && !sameDraft(now, toDraft(log)) ? now : undefined;

/** Días con cambios sin guardar que se pueden abrir, del más antiguo al más reciente. */
export function pendingDrafts(drafts: Map<string, Draft>, logs: DayLog[], today: string): string[] {
  return [...drafts.keys()]
    .filter((date) => {
      const log = logs.find((l) => l.date === date);
      return (log || date <= today) && !sameDraft(drafts.get(date)!, toDraft(log));
    })
    .sort();
}
