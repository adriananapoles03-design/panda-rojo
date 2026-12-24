// Toques: cuáles cuentan al abrir y cerrar una hoja.

/** Dos toques seguidos en menos de este tiempo, en ms, y a menos de esta distancia, en px, son un doble toque. */
export const ECHO_MS = 400;
const ECHO_PX = 44;

interface Tap {
  x: number;
  y: number;
  at: number;
}

/** El segundo toque de un doble toque. Uno en otra parte es a propósito, aunque llegue enseguida. */
export const isEcho = (first: Tap, next: Tap) => next.at - first.at <= ECHO_MS && Math.hypot(next.x - first.x, next.y - first.y) <= ECHO_PX;

/**
 * Qué hacer con cada evento que llega tras el primer toque: dejarlo pasar, que nadie lo reciba o anularlo también para el
 * navegador. Lo que empieza como segundo toque lo es hasta que se levanta el dedo.
 */
export function echoFilter(first: Tap) {
  let echo = false;
  return (e: Tap & { type: string; detail: number; slider: boolean }): 'pass' | 'stop' | 'cancel' => {
    if (e.type === 'pointerdown') echo = isEcho(first, e);
    // Un clic sin `detail` es del teclado o de un lector de pantalla.
    if (!echo || (e.type === 'click' && !e.detail)) return 'pass';
    // Anular `touchstart` impediría deslizar la página. Solo hace falta en un control que cambia al apoyar el dedo.
    return e.type === 'touchstart' && !e.slider ? 'stop' : 'cancel';
  };
}

export const isOutside = (box: { left: number; top: number; right: number; bottom: number }, x: number, y: number) =>
  x < box.left || x > box.right || y < box.top || y > box.bottom;
