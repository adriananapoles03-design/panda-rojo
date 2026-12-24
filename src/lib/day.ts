// Qué día se muestra y cuándo pasa al nuevo hoy.
import { parseISO } from './dates';

export interface DayView {
  today: string;
  date: string; // el día en pantalla
  follows: boolean; // se abrió como «hoy», no se eligió a mano
}

export const showDay = (date: string, today: string): DayView => ({ today, date, follows: date === today });

/** Revisa el día al volver a la app (returning) o mientras está abierta. */
export function checkDay(view: DayView, today: string, { returning, editing }: { returning: boolean; editing: boolean }): DayView {
  if (!returning && today === view.today) return view;
  return view.follows && (returning || !editing) ? showDay(today, today) : { ...view, today };
}

/** Mes del calendario; null es el actual, que avanza solo al cambiar de mes. */
export type Month = { y: number; m: number } | null;

export function moveMonth(month: Month, delta: number, today: string): Month {
  const now = parseISO(today);
  const d = month ? new Date(month.y, month.m + delta, 1) : new Date(now.getFullYear(), now.getMonth() + delta, 1);
  const y = d.getFullYear();
  const m = d.getMonth();
  return y === now.getFullYear() && m === now.getMonth() ? null : { y, m };
}
