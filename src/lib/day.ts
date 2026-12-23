// Qué día se muestra y cuándo pasa al nuevo hoy.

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
