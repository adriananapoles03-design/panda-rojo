// Lo que cambia el diario va de uno en uno, en el orden en que ella lo pidió: cada cosa parte de lo que dejó la anterior.

/** A partir de aquí ya no es un instante: se dice que está tardando. En ms. */
export const SLOW = 5000;

let last: Promise<unknown> = Promise.resolve();
let late = 0; // cuántos llevan esperando más de eso
const watching = new Set<() => void>();

export const isSlow = () => late > 0;

/** Avisa cuando algo empieza a tardar demasiado y cuando deja de hacerlo. Devuelve cómo dejar de mirar. */
export function onSlow(look: () => void): () => void {
  watching.add(look);
  return () => void watching.delete(look);
}

function count(by: number) {
  late += by;
  watching.forEach((look) => look());
}

/** Hace `work` cuando acabe todo lo anterior, haya salido bien o mal. */
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    count(1);
  }, SLOW);
  const mine = last.then(work).finally(() => {
    clearTimeout(timer);
    if (slow) count(-1);
  });
  last = mine.catch(() => undefined);
  return mine;
}
