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
}

export const HOME: Place = { n: 0, tab: 'hoy' };

export function readPlace(state: unknown): Place {
  const p = state as Place | null;
  return p && Number.isInteger(p.n) && p.n >= 0 && NAMES.includes(p.tab) && (p.date === undefined || isISODate(p.date)) ? p : HOME;
}

export const toTab = (tab: Tab, month?: Month): Place => (tab === 'hoy' ? HOME : { n: 1, tab, ...(month !== undefined && { month }) });

export function toDay(from: Place, date: string, today: string): Place {
  const inCalendar = from.tab === 'calendario';
  if (date === today) return inCalendar ? { n: from.n + 1, tab: 'hoy' } : HOME;
  return { n: inCalendar ? from.n + 1 : Math.max(1, from.n), tab: 'hoy', date };
}
