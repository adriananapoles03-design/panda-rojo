// Qué día se muestra y cuándo pasa al nuevo hoy.
import { addDays, parseISO, toISO } from './dates';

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

/** El mes que se ve. */
export function shownMonth(month: Month, today: string) {
  const now = parseISO(today);
  return month ?? { y: now.getFullYear(), m: now.getMonth() };
}

/** El día al que lleva una flecha del teclado, sin pasar de `until`. Con otra tecla, nada. */
export function arrowDay(from: string, key: string, until?: string): string | undefined {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[key];
  const to = step && addDays(from, step);
  return to && until && to > until ? until : to || undefined;
}

/** Celdas del mes, con lunes como primer día (formato español). */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= days; d++) cells.push(toISO(new Date(year, month, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
