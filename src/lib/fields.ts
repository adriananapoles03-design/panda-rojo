// Reglas de los campos del día que se tocan en vez de escribirse.

/** Tocar la opción ya elegida la quita. */
export const toggle = (value: number | undefined, picked: number) => (value === picked ? undefined : picked);

export const clampSleep = (hours: number) => Math.min(24, Math.max(0, hours));

/** Media hora más o menos. Vacío, empieza en 8. */
export function stepSleep(hours: number | undefined, dir: 1 | -1): number {
  if (hours === undefined) return 8;
  const halves = hours * 2;
  return clampSleep((dir > 0 ? Math.floor(halves) + 1 : Math.ceil(halves) - 1) / 2);
}
