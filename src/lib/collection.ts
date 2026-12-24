// Qué pandito se gana con cada ciclo completo.
import type { Accessory, Mood } from '../components/Pandito';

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
