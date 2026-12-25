// Qué pandito se gana con cada ciclo completo.
import type { Accessory, Mood } from '../components/Pandito';
import type { Care } from './care';
import { doubtOn, type Overview } from './cycle';

export const ACCESSORIES: Accessory[] = ['flor', 'bufanda', 'gorro'];

/** Los colores de los objetos: el de siempre de cada accesorio, en el mismo orden, y uno más. */
export const PINK = '#ff9fb0';
export const GOLD = '#f6b93b';
const TINTS = [PINK, '#3b7d6b', '#5a3b8c', GOLD];

/** El color de un accesorio: el suyo y, en cada vuelta, el siguiente. */
export const tint = (a: Accessory, turn = 0) => TINTS[(ACCESSORIES.indexOf(a) + turn) % 4];

export interface Outfit {
  mood: Mood;
  wears: Accessory[];
  turn: number; // la vuelta, que decide los colores
  back: string; // color del fondo, que se pinta muy suave
  milestone?: boolean;
}

/**
 * Del ciclo `n`, desde 1. Los accesorios se turnan y cada 6 ciclos hay un conjunto. En cada vuelta cambian de color, con un
 * fondo que nunca es el suyo. Sale solo de `n`: el mismo ciclo da siempre el mismo.
 */
export function outfit(n: number): Outfit {
  if (n % 6 === 0) {
    const turn = n / 6 - 1;
    return { mood: 'happy', wears: ['bufanda', n % 12 ? 'flor' : 'gorro'], turn, back: TINTS[(turn + 3) % 4], milestone: true };
  }
  const turn = Math.floor((n - 1) / 3);
  const kind = (n - 1) % 3;
  return { mood: turn % 2 ? 'calm' : 'happy', wears: [ACCESSORIES[kind]], turn, back: TINTS[(kind + turn + 1 + (Math.floor(turn / 4) % 3)) % 4] };
}

/**
 * Los panditos que quedan por conocidos tras guardar un día, y el que toca enseñar. `before` son los ciclos que había y
 * `known`, los que ya se conocían. Con la franja ocupada (`busy`), o si la app duda de que sea una regla, sigue pendiente
 * para otro guardado. Si el ciclo que empieza o el que termina toca una pausa no se celebra nunca: un sangrado puede ser
 * entonces una mala noticia.
 */
export function award(before: number, view: Overview, date: string, known: number, busy = false): { known: number; won?: number } {
  const { cycles, rest, asking, lengths: { length: n } } = view;
  if (n <= known || asking) return { known };
  // Si no hay ninguno nuevo, es uno que quedó pendiente: el del último inicio.
  const i = n > before ? cycles.findIndex((c) => c.start === date) : cycles.length - 1;
  if (i < 0 || rest === 'paused' || cycles[i].paused || cycles[i - 1]?.paused) return { known: n };
  const doubt = doubtOn(cycles[i].start, view);
  return busy || (doubt && doubt.kind !== 'long') ? { known } : { known: n, won: n };
}

/** Lo mismo al abrir Hoy: el que quedó pendiente otro día, si no hay nada más importante que decir (`busy`). */
export function awaited(view: Overview, { pandas, waits }: Care, today: string, busy = false) {
  const n = view.lengths.length;
  const known = pandas ?? n;
  return busy || waits === today ? { known } : award(n, view, '', known);
}

/** Si quedaron varios por enseñar, se dice una sola vez. */
export const newPandas = (n: number) => (n > 1 ? `¡${n} panditos nuevos!` : '¡Un pandito nuevo!');
