/** Hasta dónde llega el 0 en un control de 0 a 10, en px desde su borde: medio tirador y medio paso. */
export const zeroEdge = (width: number, thumb: number) => thumb / 2 + (width - thumb) / 20;
