// Cuidado del historial: cuándo se hizo la última copia, cuándo recordarla y cuándo pedir protección al navegador.
import { isISODate } from './backup';
import { addDays, diffDays, toISO } from './dates';

/** Días sin copia a partir de los que se recuerda, y silencio tras «Ahora no». Decisión nuestra. */
const COPY_DAYS = 30;
/** Si se vio y no se tocó, tampoco vuelve al día siguiente. */
const SEEN_DAYS = 7;

export interface Care {
  last?: string; // última copia
  seen?: string; // último día en que se vio el recordatorio
  quiet?: string; // hasta este día no se vuelve a mostrar
  asked?: string; // última vez que se pidió protección al navegador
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
  return care;
}

export function copyAge(last: string | undefined, today: string): string {
  if (!last) return 'nunca';
  const days = diffDays(last, today);
  return days < 1 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
}

/** Día en que se guardó algo por primera vez: anotar fechas antiguas no lo adelanta. */
export const oldestSave = (logs: { updatedAt: number }[]): string | null =>
  logs.length ? toISO(new Date(logs.reduce((a, l) => Math.min(a, l.updatedAt), Infinity))) : null;

/** `since` es el primer guardado, o null si no hay datos. */
export function remindCopy({ last, seen, quiet }: Care, since: string | null, today: string): boolean {
  if (!since || diffDays(last ?? since, today) <= COPY_DAYS) return false;
  return seen === today || !quiet || today >= quiet;
}

export const shown = (care: Care, today: string): Care =>
  care.seen === today ? care : { ...care, seen: today, quiet: addDays(today, SEEN_DAYS) };

export const postponed = (care: Care, today: string): Care => ({ ...care, seen: undefined, quiet: addDays(today, COPY_DAYS) });

export const copied = ({ last, asked }: Care, date: string): Care => ({ last: last && last > date ? last : date, asked });

export const shouldAsk = ({ asked }: Care, today: string) => !asked || diffDays(asked, today) >= COPY_DAYS;
