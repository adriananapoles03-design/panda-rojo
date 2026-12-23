// Patrones entre registros. Son asociaciones observadas, no causas.
import type { DayLog } from './cycle';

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

const decimal = (n: number, digits: number) => n.toFixed(digits).replace('.', ',');

export interface Insight {
  kind: 'sueño-dolor' | 'medicación-dolor';
  text: string;
  n: number;
}

const MIN_PAIRS = 10;
const MIN_GROUP = 3;

/** Relación entre horas de sueño y dolor del mismo día. */
export function sleepPainInsight(logs: DayLog[]): Insight | null {
  const pairs = logs.filter((l) => l.sleepHours !== undefined && l.pain !== undefined);
  if (pairs.length < MIN_PAIRS) return null;
  const r = pearson(pairs.map((l) => l.sleepHours!), pairs.map((l) => l.pain!));
  if (r === null) return null;
  const strength = Math.abs(r) < 0.6 ? 'moderada' : 'fuerte';
  const dir = r < 0 ? 'menos dolor con más horas de sueño' : 'más dolor con más horas de sueño';
  return {
    kind: 'sueño-dolor',
    n: pairs.length,
    text:
      Math.abs(r) < 0.3
        ? `Sin relación clara entre el sueño y el dolor (r = ${decimal(r, 2)}). Basado en ${pairs.length} días.`
        : `Relación ${strength} (r = ${decimal(r, 2)}): ${dir}. Basado en ${pairs.length} días.`,
  };
}

/** Dolor medio en días con y sin un medicamento registrado. */
export function medicationPainInsight(logs: DayLog[], medication: string): Insight | null {
  const withPain = logs.filter((l) => l.pain !== undefined);
  const yes = withPain.filter((l) => l.medication?.includes(medication));
  const no = withPain.filter((l) => !l.medication?.includes(medication));
  if (yes.length < MIN_GROUP || no.length < MIN_GROUP) return null;
  const avg = (xs: DayLog[]) => xs.reduce((a, l) => a + l.pain!, 0) / xs.length;
  const a = avg(yes);
  const b = avg(no);
  return {
    kind: 'medicación-dolor',
    n: yes.length + no.length,
    text: `${medication}: dolor medio ${decimal(a, 1)} los días que lo tomaste y ${decimal(b, 1)} los que no (${yes.length} y ${no.length} días).`,
  };
}

export function allMedications(logs: DayLog[]): string[] {
  return [...new Set(logs.flatMap((l) => l.medication ?? []))].sort();
}
