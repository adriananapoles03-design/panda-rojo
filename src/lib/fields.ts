// Reglas de los campos del día que se tocan en vez de escribirse.

/** Tocar la opción ya elegida la quita. */
export const toggle = (value: number | undefined, picked: number) => (value === picked ? undefined : picked);

/** Horas escritas a mano, con coma o punto. Vacío es undefined; null, que no vale y hay que ignorarlo. */
export function parseSleep(text: string): number | null | undefined {
  const clean = text.trim();
  if (!clean) return undefined;
  if (!/^\d{1,2}([.,]\d{0,2})?$/.test(clean)) return null;
  const hours = Number(clean.replace(',', '.'));
  return hours <= 24 ? hours : null;
}

export const showSleep = (hours: number | undefined) => (hours === undefined ? '' : String(hours).replace('.', ','));

/** Media hora más o menos. Vacío, empieza en 8. */
export function stepSleep(hours: number | undefined, dir: 1 | -1): number {
  if (hours === undefined) return 8;
  const halves = hours * 2;
  const next = (dir > 0 ? Math.floor(halves) + 1 : Math.ceil(halves) - 1) / 2;
  return Math.min(24, Math.max(0, next));
}
