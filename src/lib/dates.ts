// Fechas como cadenas "YYYY-MM-DD" en hora local. Evita problemas de zona horaria.

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Días completos entre a y b (b - a). Usa UTC para no depender del horario de verano. */
export function diffDays(a: string, b: string): number {
  const utc = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

export const isISODate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(parseISO(s)) === s; // el 31 de febrero no existe

const formats: Record<string, Intl.DateTimeFormat> = {};

/** Una fecha en español. Cada formato se crea una vez, que es lo que cuesta, y en UTC: así vale aunque cambie la zona horaria. */
export const formatDate = (iso: string, options: Intl.DateTimeFormatOptions) =>
  (formats[JSON.stringify(options)] ??= new Intl.DateTimeFormat('es', { ...options, timeZone: 'UTC' })).format(new Date(iso));

/** Fecha corta en español: «26 dic», o «26 dic 2026» con el año. */
export const shortDate = (iso: string, year?: boolean) => formatDate(iso, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined });

/** Los dos extremos de un rango, sin repetir en el primero lo que ya dice el segundo: «8» y «14 ene», «29 dic» y «4 ene». */
export function shortRange(from: string, to: string, year?: boolean): [string, string] {
  const start =
    from.slice(0, 7) === to.slice(0, 7) ? formatDate(from, { day: 'numeric' })
    : shortDate(from, year && from.slice(0, 4) !== to.slice(0, 4));
  return [start, shortDate(to, year)];
}

/** El mismo rango para los lectores de pantalla, que no leen bien la raya: «del 8 al 14 de enero». */
export function spokenRange(from: string, to: string): string {
  const day = { day: 'numeric' } as const;
  const long = { ...day, month: 'long' } as const;
  return `del ${formatDate(from, from.slice(0, 7) === to.slice(0, 7) ? day : long)} al ${formatDate(to, long)}`;
}

export const todayISO = (): string => toISO(new Date());
