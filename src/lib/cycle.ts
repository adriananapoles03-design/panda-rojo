// Lógica del ciclo. Funciones puras: sin DOM, sin base de datos, fáciles de probar.
import { addDays, diffDays } from './dates';

export type Flow = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type Severity = 1 | 2 | 3;

export interface SymptomEntry {
  id: string;
  severity: Severity;
}

export interface DayLog {
  date: string; // YYYY-MM-DD, clave primaria: un registro por día
  flow: Flow;
  pain?: number; // 0 a 10
  energy?: number; // 1 a 5
  mood?: number; // 1 a 5
  sleepHours?: number;
  symptoms: SymptomEntry[];
  medication?: string[]; // nombres de medicamentos tomados ese día
  notes?: string;
  updatedAt: number; // marca de tiempo local, para sincronizar después
}

/** Un ciclo empieza con sangrado tras al menos dos días sin sangrado. */
export const MIN_GAP_DAYS = 2;
/** Supuesto de la fase lútea. Fase de la app, no un dato clínico. */
export const LUTEAL_DAYS = 14;

export function isBleeding(log: DayLog | undefined): boolean {
  return !!log && log.flow !== 'none';
}

/** Registros hasta hoy. Los futuros no han ocurrido: no cuentan para periodos, fases ni predicciones. */
export const untilToday = (logs: DayLog[], today: string): DayLog[] => logs.filter((l) => l.date <= today);

/** Fechas de inicio de cada periodo, ordenadas. */
export function periodStarts(logs: DayLog[]): string[] {
  const bleeding = logs.filter(isBleeding).map((l) => l.date).sort();
  const set = new Set(bleeding);
  const starts: string[] = [];
  for (const d of bleeding) {
    let quietDays = 0;
    for (let i = 1; i <= MIN_GAP_DAYS; i++) {
      if (!set.has(addDays(d, -i))) quietDays++;
    }
    if (quietDays === MIN_GAP_DAYS) starts.push(d);
  }
  return starts;
}

/** Días seguidos de sangrado desde una fecha de inicio. */
export function periodLength(logs: DayLog[], start: string): number {
  const set = new Set(logs.filter(isBleeding).map((l) => l.date));
  let n = 0;
  while (set.has(addDays(start, n))) n++;
  return n;
}

/** Duraciones de ciclo en días entre inicios consecutivos. */
export function cycleLengths(starts: string[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    out.push(diffDays(starts[i - 1], starts[i]));
  }
  return out;
}

export function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Desviación estándar muestral. Con menos de dos valores devuelve 0. */
export function stdDev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

/** Cuánto varían los ciclos, con palabras. Hacen falta al menos dos. */
export function variationText(lengths: number[]): string | null {
  if (lengths.length < 2) return null;
  const days = Math.round(stdDev(lengths));
  if (days === 0) return 'Tus ciclos duran casi siempre lo mismo.';
  return `Tus ciclos suelen variar ${days === 1 ? 'alrededor de un día' : `unos ${days} días`}.`;
}

export type Confidence = 'baja' | 'media' | 'alta';

export interface Prediction {
  lastStart: string;
  from: string; // inicio más temprano esperado
  expected: string; // inicio esperado
  to: string; // inicio más tardío esperado
  meanLength: number;
  sd: number;
  cyclesUsed: number;
  confidence: Confidence;
}

/** Usa los últimos 6 ciclos. Necesita al menos 2 inicios (1 ciclo). */
export function predictNext(starts: string[]): Prediction | null {
  if (starts.length < 2) return null;
  const lengths = cycleLengths(starts).slice(-6);
  const m = mean(lengths);
  const sd = stdDev(lengths);
  const n = lengths.length;
  // Con pocos datos, el margen es amplio: ±3 días. Con más datos, ±1,5 desviaciones, con mínimo de ±1 día.
  const pad = n >= 3 ? Math.max(1, Math.round(1.5 * sd)) : 3;
  const lastStart = starts[starts.length - 1];
  const expectedOffset = Math.round(m);
  const confidence: Confidence = n >= 6 && sd <= 2 ? 'alta' : n >= 3 && sd <= 4 ? 'media' : 'baja';
  return {
    lastStart,
    from: addDays(lastStart, expectedOffset - pad),
    expected: addDays(lastStart, expectedOffset),
    to: addDays(lastStart, expectedOffset + pad),
    meanLength: m,
    sd,
    cyclesUsed: n,
    confidence,
  };
}

export type CyclePhase = 'menstrual' | 'folicular' | 'ovulatoria' | 'lútea' | 'sin estimar';

export interface DayPhase {
  phase: CyclePhase;
  cycleDay: number | null; // día 1 = primer día de sangrado
  fertile: boolean;
  ovulationDay: string | null; // fecha estimada de ovulación del ciclo actual
  late: boolean; // ya pasó el inicio estimado y no hay sangrado nuevo registrado
}

/** Fase estimada de un día, según el último inicio y la duración media. */
export function phaseFor(date: string, pred: Prediction | null, lastPeriodLen: number): DayPhase {
  if (!pred) return { phase: 'sin estimar', cycleDay: null, fertile: false, ovulationDay: null, late: false };
  const k = diffDays(pred.lastStart, date); // días desde el inicio, 0 = primer día
  if (k < 0) return { phase: 'sin estimar', cycleDay: null, fertile: false, ovulationDay: null, late: false };
  const cycleLen = Math.round(pred.meanLength);
  // Ovulación en el día (ciclo - 14) contando desde 1, es decir, k = ciclo - 15.
  const ovOffset = cycleLen - LUTEAL_DAYS - 1;
  const ovulationDay = addDays(pred.lastStart, ovOffset);
  const fertile = k >= ovOffset - 5 && k <= ovOffset + 1;
  const cycleDay = k + 1;
  let phase: CyclePhase;
  if (k < lastPeriodLen) phase = 'menstrual';
  else if (k < ovOffset - 1) phase = 'folicular';
  else if (k <= ovOffset + 1) phase = 'ovulatoria';
  else if (k < cycleLen + 5) phase = 'lútea';
  else phase = 'sin estimar';
  const late = k > cycleLen && k < cycleLen + 30;
  return { phase, cycleDay, fertile, ovulationDay, late };
}
