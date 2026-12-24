// Patrones entre registros. Son asociaciones observadas, no causas. Umbrales y porqués en docs/rigor.md.
import type { DayLog } from './cycle';
import { addDays } from './dates';
import { countMedications, hasMedication } from './medication';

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

const decimal = (n: number) => n.toFixed(1).replace('.', ',');

export interface Insight {
  text: string;
  n: number;
}

const MIN_PAIRS = 30;
const MIN_PAIN_DAYS = 3;

/** Días hacia delante en los que se mira si los registros se parecen. */
const MAX_LAG = 14;

/** Cuánto se parece cada día al de `k` días después (autocorrelación). Solo usa los pares de días que existen. */
function alike(dates: string[], xs: number[], k: number): number {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const byDate = new Map(dates.map((d, i) => [d, xs[i] - m]));
  let sum = 0;
  let pairs = 0;
  for (const [d, x] of byDate) {
    const later = byDate.get(addDays(d, k));
    if (later === undefined) continue;
    sum += x * later;
    pairs++;
  }
  return pairs ? sum / pairs / (xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length) : 0;
}

/** Días que valen de verdad: si los dos registros cambian despacio, muchos días seguidos cuentan como pocos. */
function effectiveDays(dates: string[], xs: number[], ys: number[]): number {
  const n = dates.length;
  let shared = 0;
  for (let k = 1; k <= MAX_LAG; k++) shared += (1 - k / n) * alike(dates, xs, k) * alike(dates, ys, k);
  return n / (1 + 2 * Math.max(0, shared));
}

/**
 * Relación entre horas de sueño y dolor del mismo día. Solo se afirma si es al menos moderada (0,3)
 * y el intervalo de confianza del 95 % de r (Fisher) no incluye el 0. Los días seguidos se parecen,
 * así que valen por menos días de los que son.
 */
export function sleepPainInsight(logs: DayLog[]): Insight | null {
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
  return {
    n,
    text: `${
      clear ? `Los días con más horas de sueño anotaste ${r < 0 ? 'menos' : 'más'} dolor` : 'Sin relación clara entre el sueño y el dolor'
    }. Basado en ${n} días.`,
  };
}

/** Días con un medicamento y su dolor medio. Sin comparar con los demás: se toma porque duele. */
export function medicationFact(logs: DayLog[], medication: string): Insight | null {
  const taken = logs.filter((l) => hasMedication((l.medication ?? []).join(','), medication));
  const pains = taken.flatMap((l) => l.pain ?? []);
  if (pains.length < MIN_PAIN_DAYS) return null;
  const which = pains.length < taken.length ? `en los ${pains.length} con dolor anotado` : 'esos días';
  return {
    n: taken.length,
    text: `Tomaste ${medication} ${taken.length} días; dolor medio ${which}: ${decimal(pains.reduce((a, p) => a + p, 0) / pains.length)}.`,
  };
}

export function allMedications(logs: DayLog[]): string[] {
  return countMedications(logs).map((m) => m.name).sort();
}
