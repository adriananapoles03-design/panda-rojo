// Cuidado del historial: cuándo se hizo la última copia, cuándo recordarla y cuándo pedir protección al navegador.
import { addDays, diffDays, isISODate, toISO } from './dates';
import { plural } from './cycle';
import { named } from './past';

/** Días sin copia a partir de los que se recuerda, y silencio tras «Ahora no». Decisión nuestra. */
const COPY_DAYS = 30;
/** Con menos días guardados hay poco que perder. */
const MIN_LOGS = 7;
/** Si se vio y no se tocó, tampoco vuelve al día siguiente. */
const SEEN_DAYS = 7;
/** Las copias propias que se recuerdan: dos años, a una al mes. Decisión nuestra. */
const MADE = 24;

export interface Care {
  last?: string; // última copia
  left?: { at: number; days: string[] }; // lo que esa copia no lleva por estar sin guardar, y cuándo se hizo
  made?: string[]; // cuándo se hicieron aquí las últimas copias, tal como lo dice cada archivo: así se reconocen al importarlas
  seen?: string; // último día en que se vio el recordatorio
  quiet?: string; // hasta este día no se vuelve a mostrar
  asked?: string; // última vez que se pidió protección al navegador
  pandas?: number; // los panditos que ya se conocen: si hay más, queda uno por enseñar
  waits?: string; // día en que quedó un pandito por enseñar
  forgot?: boolean; // no recuerda su última regla: no se le vuelve a preguntar
}

export function parseCare(text: string | null): Care {
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    // Dañado o ausente: como la primera vez.
  }
  const care: Care = {};
  for (const key of ['last', 'seen', 'quiet', 'asked', 'waits'] as const) {
    const value = data?.[key];
    if (isISODate(value)) care[key] = value;
  }
  const pandas = data?.pandas;
  if (Number.isInteger(pandas) && (pandas as number) >= 0) care.pandas = pandas as number;
  const left = data?.left as Care['left'] | null;
  if (typeof left?.at === 'number' && Array.isArray(left.days) && left.days.every(isISODate)) care.left = left;
  const made = data?.made;
  if (Array.isArray(made) && made.every((m) => typeof m === 'string')) care.made = made;
  if (data?.forgot === true) care.forgot = true;
  return care;
}

/** La primera vez, los que haya se dan por conocidos: actualizar la app no anuncia nada. */
export const met = (care: Care, n: number): Care => (care.pandas === undefined ? { ...care, pandas: n } : care);

/** Ya se conocen `n` panditos. Nunca baja: borrar una regla y volver a anotarla no gana otro. */
export const collected = (care: Care, n: number): Care => (n > (care.pandas ?? 0) ? { ...care, pandas: n } : care);

/** Queda un pandito por enseñar: se anuncia al guardar o al abrir otro día. */
export const waiting = (care: Care, today: string): Care => ({ ...care, waits: today });

/** Una corrección deja `after` ciclos donde había `before`. Baja si toca, para que la regla de verdad se anuncie. */
export const recounted = (care: Care, before: number, after: number): Care =>
  after === before ? care : { ...care, pandas: after < before ? Math.min(care.pandas ?? after, after) : after };

/** Una regla añadida del pasado deja `after` ciclos donde había `before`. Sus panditos se ven en Ciclos, sin anunciarse; el que ya esperaba, sigue. */
export const joined = (care: Care, before: number, after: number): Care => {
  const known = care.pandas ?? before;
  return { ...care, pandas: known < before ? known + after - before : Math.max(known, after) };
};

export function copyAge(last: string | undefined, today: string): string {
  if (!last) return 'nunca';
  const days = diffDays(last, today);
  return days < 1 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
}

/** Día en que se guardó algo por primera vez: anotar fechas antiguas no lo adelanta. */
export const oldestSave = (logs: { updatedAt: number }[]): string | null =>
  logs.length ? toISO(new Date(logs.reduce((a, l) => Math.min(a, l.updatedAt), Infinity))) : null;

/** Días que la última copia no lleva porque estaban sin guardar: siguen así o se guardaron después. */
export const leftOut = ({ left }: Care, logs: { date: string; updatedAt: number }[], pending: string[]): string[] =>
  left?.days.filter((d) => pending.includes(d) || logs.some((l) => l.date === d && l.updatedAt > left.at)) ?? [];

/** «sin los cambios del 25 dic», con el más reciente, y cuántos más. */
export const without = (days: string[], today: string): string =>
  `sin los cambios del ${named(days[days.length - 1], today)}${days.length > 1 ? ` y ${plural(days.length - 1, 'día')} más` : ''}`;

/** Lo que se dice al hacer una copia. Sigue siendo verdad aunque después se guarde lo que faltaba. */
export const copyText = (days: string[], today: string): string =>
  days.length ? `Copia hecha, ${without(days, today)}, que estaban sin guardar.` : 'Copia hecha. Guárdala donde solo tú la veas.';

export function remindCopy({ last, seen, quiet }: Care, logs: { updatedAt: number }[], today: string): boolean {
  if (logs.length < MIN_LOGS || diffDays(last ?? oldestSave(logs)!, today) <= COPY_DAYS) return false;
  return seen === today || !quiet || today >= quiet;
}

/** En la franja, tras guardar: solo si hoy no se ha visto ya, ahí o en la tarjeta del final. */
export const offerCopy = (care: Care, logs: { updatedAt: number }[], today: string): boolean => care.seen !== today && remindCopy(care, logs, today);

export const shown = (care: Care, today: string): Care =>
  care.seen === today ? care : { ...care, seen: today, quiet: addDays(today, SEEN_DAYS) };

export const postponed = (care: Care, today: string): Care => ({ ...care, seen: undefined, quiet: addDays(today, COPY_DAYS) });

/** Hay una copia de `date`, sin lo de `left`. Ni retrocede ni pasa de hoy, aunque algún reloj fuera mal. */
export function copied({ last, made, asked, pandas, waits, forgot }: Care, date: string, today: string, left?: Care['left']): Care {
  const newest = last && last > date ? last : date;
  return { last: newest < today ? newest : today, ...(left && { left }), ...(made && { made }), asked, ...(pandas !== undefined && { pandas }), ...(waits && { waits }), ...(forgot && { forgot }) };
}

/** Apunta una copia hecha aquí, por el `exportedAt` que lleva. */
export const wrote = (care: Care, exportedAt: string): Care => ({ ...care, made: [...(care.made ?? []), exportedAt].slice(-MADE) });

export const isOwn = ({ made }: Care, copy: { exportedAt: string }) => !!made?.includes(copy.exportedAt);

/** Importar solo cuenta como tener copia si trae datos y el dispositivo estaba vacío: entonces todo está en ella. */
export function imported(care: Care, copy: { exportedAt: string; logs: unknown[] }, wasEmpty: boolean, today: string): Care {
  const made = new Date(copy.exportedAt);
  return wasEmpty && copy.logs.length && !Number.isNaN(+made) ? copied(care, toISO(made), today) : care;
}

export const shouldAsk = ({ asked }: Care, today: string) => !asked || diffDays(asked, today) >= COPY_DAYS;

/** Al deshacer una importación, vuelve lo que tocó, de `before` a `after`, si no ha cambiado desde entonces. */
export function undoCare(now: Care, before: Care, after: Care): Care {
  const care: Record<string, unknown> = { ...now };
  for (const key of Object.keys({ ...before, ...after }) as (keyof Care)[]) {
    if (now[key] !== after[key]) continue;
    if (before[key] === undefined) delete care[key];
    else care[key] = before[key];
  }
  return care;
}
