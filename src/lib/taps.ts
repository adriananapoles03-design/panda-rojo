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

export const isOutside = (box: { left: number; top: number; right: number; bottom: number }, x: number, y: number) =>
  x < box.left || x > box.right || y < box.top || y > box.bottom;
