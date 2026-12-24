// Reglas de los campos del día que se tocan en vez de escribirse.
import { median, type DayLog } from './cycle';
import { addDays } from './dates';

/** Tocar la opción ya elegida la quita. */
export const toggle = <T>(value: T | undefined, picked: T) => (value === picked ? undefined : picked);

/** Horas escritas a mano, con coma o punto. Vacío es undefined; null, que no vale y hay que ignorarlo. */
export function parseSleep(text: string): number | null | undefined {
  const clean = text.trim();
  if (!clean) return undefined;
  if (!/^\d{1,2}([.,]\d{0,2})?$/.test(clean)) return null;
  const hours = Number(clean.replace(',', '.'));
  return hours <= 24 ? hours : null;
}

export const showSleep = (hours: number | undefined) => (hours === undefined ? '' : String(hours).replace('.', ','));

/** Lo que suele dormir: la mediana de las noches anotadas en los últimos 30 días, a medias horas. Sin ninguna, 8. */
export function usualSleep(logs: DayLog[], today: string): number {
  const nights = logs.flatMap((l) => (l.date <= today && l.date > addDays(today, -30) ? (l.sleepHours ?? []) : []));
  return nights.length ? Math.round(median(nights) * 2) / 2 : 8;
}

/** Media hora más o menos. Vacío, empieza en `usual`. */
export function stepSleep(hours: number | undefined, dir: 1 | -1, usual = 8): number {
  if (hours === undefined) return usual;
  const halves = hours * 2;
  const next = (dir > 0 ? Math.floor(halves) + 1 : Math.ceil(halves) - 1) / 2;
  return Math.min(24, Math.max(0, next));
}
