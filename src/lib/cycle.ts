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

/** Duración habitual de un ciclo, en días. */
export const isUsual = (length: number) => length >= 21 && length <= 35;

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

/**
 * Días de menstruación: del inicio al último sangrado, contando los huecos de un solo día.
 * La cortan los mismos días sin sangrado con los que periodStarts abre otro ciclo.
 */
export function periodLength(logs: DayLog[], start: string): number {
  const set = new Set(logs.filter(isBleeding).map((l) => l.date));
  let n = 0;
  for (let i = 0; i < n + MIN_GAP_DAYS; i++) if (set.has(addDays(start, i))) n = i + 1;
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

/** «1 día», «5 días». */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
  length?: number; // duración real, solo si el ciclo ya terminó
}

const UNKNOWN: DayPhase = { phase: 'sin estimar', cycleDay: null, fertile: false, ovulationDay: null, late: false };

/** Días desde el inicio (0 = primer día) hasta la ovulación estimada: el día (ciclo - 14), contando desde 1. */
const ovulationOffset = (cycleLen: number) => cycleLen - LUTEAL_DAYS - 1;

/** Fase tras la menstruación, a `k` días del inicio. */
function phaseAt(k: number, cycleLen: number): CyclePhase {
  // Fuera de lo habitual, contar 14 días hacia atrás no es de fiar: mejor no decir fase.
  if (!isUsual(cycleLen)) return 'sin estimar';
  const ov = ovulationOffset(cycleLen);
  return k < ov - 1 ? 'folicular' : k <= ov + 1 ? 'ovulatoria' : 'lútea';
}

/** Fase estimada de un día del ciclo actual, según el último inicio y la duración media. */
export function phaseFor(date: string, pred: Prediction | null, lastPeriodLen: number): DayPhase {
  if (!pred) return UNKNOWN;
  const k = diffDays(pred.lastStart, date); // días desde el inicio, 0 = primer día
  if (k < 0) return UNKNOWN;
  const cycleLen = Math.round(pred.meanLength);
  const ovOffset = ovulationOffset(cycleLen);
  const usual = isUsual(cycleLen);
  const ovulationDay = usual ? addDays(pred.lastStart, ovOffset) : null;
  const fertile = usual && k >= ovOffset - 5 && k <= ovOffset + 1;
  const cycleDay = k + 1;
  let phase: CyclePhase;
  if (k < lastPeriodLen) phase = 'menstrual';
  else if (k < cycleLen + 5) phase = phaseAt(k, cycleLen);
  else phase = 'sin estimar';
  const late = k > cycleLen && k < cycleLen + 30;
  return { phase, cycleDay, fertile, ovulationDay, late };
}

/**
 * Fase de cualquier día según su ciclo: el del inicio más reciente que no es posterior.
 * Los ciclos terminados usan lo que duraron de verdad, sin retraso ni ventana fértil, que ya no orientan.
 */
export function phaseOn(date: string, logs: DayLog[], starts: string[], pred: Prediction | null): DayPhase {
  const i = starts.findIndex((s) => s > date);
  if (i < 0) return phaseFor(date, pred, pred ? periodLength(logs, pred.lastStart) : 0);
  if (i === 0) return UNKNOWN;
  const length = diffDays(starts[i - 1], starts[i]);
  const k = diffDays(starts[i - 1], date);
  const phase = k < periodLength(logs, starts[i - 1]) ? 'menstrual' : phaseAt(k, length);
  return { ...UNKNOWN, phase, cycleDay: k + 1, length };
}

/** Lo que conviene explicar de un día pasado, si hay algo. */
export function pastNote({ phase, cycleDay, length }: DayPhase): string | null {
  if (!cycleDay) return 'Es anterior a tu primer periodo anotado.';
  if (!length) return null;
  return `Este ciclo duró ${length} días.${phase === 'sin estimar' ? ' Fuera de 21 a 35 prefiero no estimar la ovulación.' : ''}`;
}
