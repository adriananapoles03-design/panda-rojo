// Cómo está el pandito según lo anotado ese día. Escucha: con dolor o mal ánimo consuela, y nunca está contento.
import type { Mood } from '../components/Pandito';

/** Desde aquí el dolor es alto. Decisión nuestra: ver docs/rigor.md. */
const HIGH_PAIN = 7;

/** Manda el ánimo, luego el dolor alto y, sin ninguno de los dos, la energía. */
export function panditoMood({ mood, pain = 0, energy }: { mood?: number; pain?: number; energy?: number }): Mood {
  if ((mood && mood <= 2) || pain >= HIGH_PAIN) return 'comfort';
  if (mood) return mood >= 4 ? 'happy' : 'calm';
  if (!energy) return 'calm';
  return energy >= 4 ? 'happy' : energy <= 2 ? 'tired' : 'calm';
}
