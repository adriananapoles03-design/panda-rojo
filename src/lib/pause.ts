// «Ahora no estimar»: pausas de las estimaciones, con inicio y fin. El diario y el historial siguen igual.
import { isISODate } from './dates';

export const REASONS = {
  anticoncepción: 'Anticoncepción hormonal',
  embarazo: 'Embarazo',
  posparto: 'Posparto o lactancia',
  perimenopausia: 'Perimenopausia',
  otro: 'Otro motivo',
};
export type Reason = keyof typeof REASONS;

export interface Pause {
  from: string;
  to?: string; // día en que se volvió a estimar, ya fuera de la pausa; sin valor, sigue activa
  reason?: Reason; // dato delicado: solo si se quiso decir
}

/** Antes de esta fecha, una fecha a medio escribir. */
export const FIRST_DAY = '2000-01-01';

export function validPause(x: unknown): x is Pause {
  const p = x as Pause;
  return (
    !!p &&
    isISODate(p.from) &&
    (p.to === undefined || (isISODate(p.to) && p.to > p.from)) &&
    (p.reason === undefined || Object.keys(REASONS).includes(p.reason))
  );
}

export const readPauses = (value: unknown): Pause[] => (Array.isArray(value) ? value.filter(validPause) : []);

const byDate = (pauses: Pause[]) => [...pauses].sort((a, b) => (a.from < b.from ? -1 : 1));

export const activePause = (pauses: Pause[]) => pauses.find((p) => !p.to);

/** ¿Alguna pausa comparte algún día con el tramo que va de `start` a `next`, sin incluirlo? Sin `next`, sigue abierto. */
export const touches = (pauses: Pause[], start: string, next?: string) =>
  pauses.some((p) => (!p.to || start < p.to) && (!next || p.from < next));

/** Volver a activarla el día en que se quitó continúa la misma. */
export function startPause(pauses: Pause[], today: string): Pause[] {
  if (activePause(pauses)) return pauses;
  const same = pauses.find((p) => p.to === today);
  if (!same) return byDate([...pauses, { from: today }]);
  const { to, ...open } = same;
  return pauses.map((p) => (p === same ? open : p));
}

/** Quitarla el mismo día en que empezó no deja nada. */
export const endPause = (pauses: Pause[], today: string): Pause[] =>
  pauses.flatMap((p) => (p.to ? p : p.from < today ? { ...p, to: today } : []));

/** Cambia la pausa activa. Un inicio futuro, imposible o encima de otra pausa se ignora. */
export function changePause(pauses: Pause[], change: { from?: string; reason?: Reason }, today: string): Pause[] {
  const { from } = change;
  if (from !== undefined && (!isISODate(from) || from < FIRST_DAY || from > today || pauses.some((p) => p.to && p.to > from))) return pauses;
  return pauses.map((p) => {
    if (p.to) return p;
    const { reason, ...rest } = { ...p, ...change };
    return reason ? { ...rest, reason } : rest;
  });
}

/** Devuelve una pausa quitada, salvo que ya haya otra en esas fechas: esa manda. */
export const restorePause = (pauses: Pause[], old: Pause): Pause[] =>
  touches(pauses, old.from, old.to) ? pauses : byDate([...pauses, old]);

/**
 * Suma las de una copia. Si coinciden en fechas manda la de este dispositivo; si es la misma y una de las dos ya
 * terminó, vale la terminada: importar una copia vieja no vuelve a pausar nada.
 */
export function mergePauses(local: Pause[], incoming: Pause[]): Pause[] {
  const ended = local.map((p) => (p.to ? p : (incoming.find((q) => q.from === p.from && q.to) ?? p)));
  return incoming.reduce(restorePause, ended);
}
