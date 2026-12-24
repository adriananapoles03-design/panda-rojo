// Qué pandito se gana con cada ciclo completo.
import type { Accessory, Mood } from '../components/Pandito';
import { doubtOn, type Overview } from './cycle';

export const ACCESSORIES: Accessory[] = ['flor', 'bufanda', 'gorro'];

export interface Outfit {
  mood: Mood;
  wears: Accessory[];
  milestone?: boolean;
}

/** Del ciclo `n`, desde 1. Los accesorios se turnan y cada 6 ciclos hay un conjunto. */
export function outfit(n: number): Outfit {
  if (n % 6 === 0) return { mood: 'happy', wears: ['bufanda', n % 12 ? 'flor' : 'gorro'], milestone: true };
  return { mood: Math.floor((n - 1) / 3) % 2 ? 'calm' : 'happy', wears: [ACCESSORIES[(n - 1) % 3]] };
}

/**
 * El pandito que se gana al guardar un día, si ese día empieza una regla y con ella hay más de los `known` que ya se
 * conocían. Calla si la app duda de que sea una regla, y en pausa: un sangrado puede ser entonces una mala noticia.
 */
export function earned(view: Overview, date: string, known: number): number | undefined {
  const n = view.lengths.length;
  if (n <= known || view.rest === 'paused' || !view.cycles.some((c) => c.start === date)) return;
  const doubt = doubtOn(date, view);
  return !doubt || doubt.kind === 'long' ? n : undefined;
}
