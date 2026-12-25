// Qué dice la franja de Guardar: una cosa cada vez, y siempre en el mismo orden.

/** Lo que podría decir. */
export interface Strip {
  dirty: boolean; // hay cambios sin guardar
  notice: boolean; // un aviso, casi siempre con «Deshacer»
  ask: boolean; // una duda nueva que no se ve
  won: boolean; // un pandito nuevo
  done: boolean; // lo que cambió al guardar
  copy: boolean; // la oferta de hacer una copia
}

/** «Deshacer» se pierde si se tapa y de la duda dependen las fechas; el pandito y la copia pueden esperar. */
const ORDER = ['dirty', 'notice', 'ask', 'won', 'done', 'copy'] as const;

export const onStrip = (now: Strip): keyof Strip | 'idle' => ORDER.find((key) => now[key]) ?? 'idle';

/**
 * Tras guardar, si la franja pregunta (`ask`) o le queda por preguntar (`waiting`). `now` y `was` son la duda de ese día
 * después y antes; `hidden`, que su línea no se ve; `busy`, que hay un aviso. La que ya se vio o se dijo no insiste.
 */
export function newDoubt({ now, was, hidden, waiting, busy }: { now?: string; was?: string; hidden: boolean; waiting: boolean; busy: boolean }) {
  const unsaid = !!now && hidden && (now !== was || waiting);
  return { ask: unsaid && !busy, waiting: unsaid && busy };
}
