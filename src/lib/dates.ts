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

export const todayISO = (): string => toISO(new Date());
