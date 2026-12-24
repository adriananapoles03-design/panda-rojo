// Cuidado del historial: cuándo se hizo la última copia, cuándo recordarla y cuándo pedir protección al navegador.
import { addDays, diffDays, isISODate, toISO } from './dates';

/** Días sin copia a partir de los que se recuerda, y silencio tras «Ahora no». Decisión nuestra. */
const COPY_DAYS = 30;
/** Con menos días guardados hay poco que perder. */
const MIN_LOGS = 7;
/** Si se vio y no se tocó, tampoco vuelve al día siguiente. */
const SEEN_DAYS = 7;

export interface Care {
  last?: string; // última copia
  seen?: string; // último día en que se vio el recordatorio
  quiet?: string; // hasta este día no se vuelve a mostrar
  asked?: string; // última vez que se pidió protección al navegador
  pandas?: number; // los panditas que ya se conocen: solo se enseña uno al ganarlo la primera vez
}

export function parseCare(text: string | null): Care {
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    // Dañado o ausente: como la primera vez.
  }
  const care: Care = {};
  for (const key of ['last', 'seen', 'quiet', 'asked'] as const) {
    const value = data?.[key];
    if (isISODate(value)) care[key] = value;
  }
  const pandas = data?.pandas;
  if (Number.isInteger(pandas) && (pandas as number) > 0) care.pandas = pandas as number;
  return care;
}

/** Ya se conocen `n` panditas. Nunca baja: borrar una regla y volver a anotarla no gana otro. */
export const collected = (care: Care, n: number): Care => (n > (care.pandas ?? 0) ? { ...care, pandas: n } : care);

export function copyAge(last: string | undefined, today: string): string {
  if (!last) return 'nunca';
  const days = diffDays(last, today);
  return days < 1 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
}

/** Día en que se guardó algo por primera vez: anotar fechas antiguas no lo adelanta. */
export const oldestSave = (logs: { updatedAt: number }[]): string | null =>
  logs.length ? toISO(new Date(logs.reduce((a, l) => Math.min(a, l.updatedAt), Infinity))) : null;

export function remindCopy({ last, seen, quiet }: Care, logs: { updatedAt: number }[], today: string): boolean {
  if (logs.length < MIN_LOGS || diffDays(last ?? oldestSave(logs)!, today) <= COPY_DAYS) return false;
  return seen === today || !quiet || today >= quiet;
}

export const shown = (care: Care, today: string): Care =>
  care.seen === today ? care : { ...care, seen: today, quiet: addDays(today, SEEN_DAYS) };

export const postponed = (care: Care, today: string): Care => ({ ...care, seen: undefined, quiet: addDays(today, COPY_DAYS) });

/** Hay una copia de `date`. Ni retrocede ni pasa de hoy, aunque algún reloj fuera mal. */
export function copied({ last, asked, pandas }: Care, date: string, today: string): Care {
  const newest = last && last > date ? last : date;
  return { last: newest < today ? newest : today, asked, ...(pandas && { pandas }) };
}

/** Importar solo cuenta como tener copia si trae datos y el dispositivo estaba vacío: entonces todo está en ella. */
export function imported(care: Care, copy: { exportedAt: string; logs: unknown[] }, wasEmpty: boolean, today: string): Care {
  const made = new Date(copy.exportedAt);
  return wasEmpty && copy.logs.length && !Number.isNaN(+made) ? copied(care, toISO(made), today) : care;
}

export const shouldAsk = ({ asked }: Care, today: string) => !asked || diffDays(asked, today) >= COPY_DAYS;
