// Adónde lleva «Atrás»: Hoy al fondo, una pestaña o un día suelto encima y, sobre el calendario, el día que se abrió en él.
// Cada entrada del historial guarda su sitio entero: así vale también tras recargar.
import { isISODate } from './dates';
import type { Month } from './day';

const NAMES = ['hoy', 'calendario', 'ciclos', 'ajustes'] as const;
export type Tab = (typeof NAMES)[number];

export interface Place {
  n: number; // entradas de la app que hay debajo
  tab: Tab;
  date?: string; // un día elegido; sin valor, hoy
  month?: Month;
  y?: number; // por dónde iba la página al salir
  sheet?: boolean; // hay una hoja abierta encima
  day?: string; // cuándo se estuvo aquí por última vez
}

export const HOME: Place = { n: 0, tab: 'hoy' };

export function readPlace(state: unknown): Place {
  const p = state as Place | null;
  return p && Number.isInteger(p.n) && p.n >= 0 && NAMES.includes(p.tab) && (p.date === undefined || isISODate(p.date)) ? p : HOME;
}

/**
 * Dónde se abre la app y cuántas entradas sobran encima: al recargar, donde estaba y sin la hoja. Si aquello fue otro día,
 * en Hoy; un borrador de entonces sigue en el aviso de la cabecera.
 */
export function reopen(state: unknown, today: string): { place: Place; extra: number } {
  const place = readPlace(state);
  return place.day === today ? { place, extra: place.sheet ? 1 : 0 } : { place: HOME, extra: place.n };
}

export const toTab = (tab: Tab, month?: Month): Place => (tab === 'hoy' ? HOME : { n: 1, tab, ...(month !== undefined && { month }) });

/** El día anterior o el siguiente, con las flechas: a la misma altura, sin apilar. En un hoy abierto desde el calendario se sigue sobre él. */
export const stepDay = (from: Place, date: string, today: string): Place => (date === today && from.n > 1 ? { n: from.n, tab: 'hoy' } : toDay(from, date, today));

export function toDay(from: Place, date: string, today: string): Place {
  const inCalendar = from.tab === 'calendario';
  if (date === today) return inCalendar ? { n: from.n + 1, tab: 'hoy' } : HOME;
  return { n: inCalendar ? from.n + 1 : Math.max(1, from.n), tab: 'hoy', date };
}
