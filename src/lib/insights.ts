// Patrones entre registros. Son asociaciones observadas, no causas. Umbrales y porqués en docs/rigor.md.
import type { DayLog } from './cycle';
import { diffDays } from './dates';

export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3 || n !== ys.length) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

const MIN_PAIRS = 30;

/** Días hacia delante en los que se mira si los registros se parecen. */
const MAX_LAG = 14;

/** Lo que cada día se aparta de la media, por número de día. */
function offMean(days: number[], xs: number[]): Map<number, number> {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return new Map(days.map((d, i) => [d, xs[i] - m]));
}

/** Cuánto se parece cada día al de `k` días después (autocorrelación). Solo usa los pares de días que existen. */
function alike(byDay: Map<number, number>, k: number): number {
  let sum = 0;
  let pairs = 0;
  let squares = 0;
  for (const [d, x] of byDay) {
    squares += x * x;
    const later = byDay.get(d + k);
    if (later === undefined) continue;
    sum += x * later;
    pairs++;
  }
  return pairs ? sum / pairs / (squares / byDay.size) : 0;
}

/** Días que valen de verdad: si los dos registros cambian despacio, muchos días seguidos cuentan como pocos. */
function effectiveDays(dates: string[], xs: number[], ys: number[]): number {
  const n = dates.length;
  const days = dates.map((d) => diffDays(dates[0], d));
  const [a, b] = [offMean(days, xs), offMean(days, ys)];
  let shared = 0;
  for (let k = 1; k <= MAX_LAG; k++) shared += (1 - k / n) * alike(a, k) * alike(b, k);
  return n / (1 + 2 * Math.max(0, shared));
}

/**
 * Relación entre horas de sueño y dolor del mismo día, o nada si no hay una clara: solo si es al menos moderada (0,3)
 * y el intervalo de confianza del 95 % de r (Fisher) no incluye el 0. Los días seguidos se parecen,
 * así que valen por menos días de los que son.
 */
export function sleepPainInsight(logs: DayLog[]): string | null {
  const pairs = logs.filter((l) => l.sleepHours !== undefined && l.pain !== undefined);
  const n = pairs.length;
  if (n < MIN_PAIRS) return null;
  const dates = pairs.map((l) => l.date);
  const sleep = pairs.map((l) => l.sleepHours!);
  const pain = pairs.map((l) => l.pain!);
  const r = pearson(sleep, pain);
  if (r === null) return null;
  const effective = effectiveDays(dates, sleep, pain);
  const clear = Math.abs(r) >= 0.3 && effective > 3 && Math.abs(Math.atanh(r)) > 1.96 / Math.sqrt(effective - 3);
  return clear ? `Los días con más horas de sueño anotaste ${r < 0 ? 'menos' : 'más'} dolor. Basado en ${n} días.` : null;
}
