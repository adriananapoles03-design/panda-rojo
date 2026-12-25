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

const linesOf = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

/** El texto sin las líneas de `drop` ni los huecos que las preceden. */
function omit(text: string, drop: (line: string) => boolean): string {
  const all = text.split('\n');
  return all.filter((_, i) => {
    const line = all.slice(i).find((l) => l.trim());
    return !line || !drop(line.trim());
  }).join('\n');
}

/** Si `line` es `part` o sigue donde acaba, sin partir una palabra ni un número: «mal» no está en «Día normal». */
const goesOn = (line: string, part: string) => line.startsWith(part) && !/^\S?[\p{L}\p{N}\p{M}]/u.test(line.slice(part.length));

/** Dos notas en una, línea a línea, sin perder ni repetir nada, también si ya se unieron antes o en otro orden. */
export function joinNotes(base: string, after: string): string {
  const [had, news] = [linesOf(base), linesOf(after)];
  const inside = (line: string, all: string[]) => all.some((l) => goesOn(l, line));
  if (news.every((l) => inside(l, had))) return base;
  if (had.every((l) => inside(l, news))) return after;
  // La que sigue donde acababa otra ocupa su sitio.
  const grown: string[] = [];
  const kept = base.split('\n').flatMap((l) => {
    const longer = l.trim() && news.find((n) => goesOn(n, l.trim()) && !inside(n, had));
    if (!longer) return l;
    return grown.includes(longer) ? [] : (grown.push(longer), longer);
  });
  const fresh = omit(after, (l) => grown.includes(l) || inside(l, had));
  return [...kept, ...(fresh.trim() ? [fresh] : [])].join('\n');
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
  // De la nota, cada línea es un dato: la que quitó o cambió no vuelve, y solo se suma lo que añadió.
  const [was, is] = [linesOf(from.notes), linesOf(after.notes)];
  const notes = after.notes === from.notes || !is.length || base.notes === from.notes
    ? pick('notes')
    : joinNotes(omit(base.notes, (l) => was.includes(l) && !is.includes(l)), omit(after.notes, (l) => was.includes(l)));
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
  const next = rebaseOn(draft, [toDraft(from)], toDraft(to));
  return sameDraft(next, toDraft(to)) ? undefined : next;
}

/**
 * Lo mismo, sabiendo solo de qué partía. `from` son el día tal como estaba y, detrás, lo que mandó guardar desde entonces
 * sin saber aún si llegó: así cuenta como suyo lo que cambió respecto a cualquiera, también si vuelve a como estaba.
 */
export const rebaseOn = (draft: Draft, from: Draft[], to: Draft): Draft =>
  from.length === 1 && sameDraft(from[0], to) ? draft : from.reduce((day, base) => mergeDraft(day, draft, base), to);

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
const stored = (d: Draft) => (d.flow === 'some' ? { ...d, flow: 'light', flowSome: true } : d);

/** `bases`: de qué partía cada borrador (ver `rebaseOn`). Va en `from`, que la versión publicada no lee. */
export const stringifyDrafts = (drafts: Map<string, Draft>, bases = new Map<string, Draft[]>()) =>
  JSON.stringify(Object.fromEntries([...drafts].map(([date, d]) => [date, { ...stored(d), from: bases.get(date)?.map(stored) }])));

/** De los datos dañados conserva lo que se entiende. */
function readDraft(d: any): Draft {
  const scale = (v: unknown, min: number, max: number) => (inRange(v, min, max) ? (v as number) : undefined);
  return {
    flow: d.flowSome && d.flow === 'light' ? 'some' : FLOWS.includes(d.flow) ? d.flow : undefined,
    pain: scale(d.pain, 0, 10),
    energy: scale(d.energy, 1, 5),
    mood: scale(d.mood, 1, 5),
    // Se escribe a mano: se conserva tal cual, aunque esté a medias.
    sleepHours: typeof d.sleepHours === 'number' ? d.sleepHours : undefined,
    symptoms: Array.isArray(d.symptoms) ? d.symptoms.filter(validSymptomEntry) : [],
    medication: typeof d.medication === 'string' ? d.medication : '',
    notes: typeof d.notes === 'string' ? d.notes : '',
  };
}

function readEntries<T>(text: string | null, read: (entry: any) => T | undefined): Map<string, T> {
  const all = new Map<string, T>();
  let data: unknown;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    return all;
  }
  for (const [date, entry] of Object.entries(data ?? {})) {
    const value = isISODate(date) && entry ? read(entry) : undefined;
    if (value) all.set(date, value);
  }
  return all;
}

/** Lee los borradores guardados. */
export const parseDrafts = (text: string | null) => readEntries(text, readDraft);

/** De qué partían, los que lo dicen. */
export const parseBases = (text: string | null) =>
  readEntries(text, ({ from }) => (Array.isArray(from) && from.length && from.every(Boolean) ? from.map(readDraft) : undefined));

/** Texto que hay que almacenar tras cambiar o quitar un solo día; null si no queda ninguno. Sin `from`, parte de lo mismo que antes. */
export function withDraft(text: string | null, date: string, draft?: Draft, from?: Draft[]): string | null {
  const drafts = parseDrafts(text);
  const bases = parseBases(text);
  if (from) bases.set(date, from);
  if (draft) drafts.set(date, draft);
  else drafts.delete(date);
  return drafts.size ? stringifyDrafts(drafts, bases) : null;
}

/** Días con cambios sin guardar que se pueden abrir, del más antiguo al más reciente. */
export function pendingDrafts(drafts: Map<string, Draft>, logs: DayLog[], today: string): string[] {
  return [...drafts.keys()]
    .filter((date) => {
      const log = logs.find((l) => l.date === date);
      return (log || date <= today) && !sameDraft(drafts.get(date)!, toDraft(log));
    })
    .sort();
}
