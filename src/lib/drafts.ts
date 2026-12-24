// Borradores: cambios de un día que aún no se han guardado.
import { FLOWS, inRange, isISODate, validSymptomEntry } from './backup';
import type { DayLog, Flow, SymptomEntry } from './cycle';
import { splitMedication } from './medication';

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

export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

export const stringifyDrafts = (drafts: Map<string, Draft>) => JSON.stringify(Object.fromEntries(drafts));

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
      flow: FLOWS.includes(d.flow) ? d.flow : undefined,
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
