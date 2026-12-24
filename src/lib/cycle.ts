// Lógica del ciclo. Funciones puras: sin DOM, sin base de datos, fáciles de probar.
// Cada regla, su porqué y su referencia están en docs/rigor.md: si cambias un cálculo, actualízalo.
import { addDays, diffDays } from './dates';

export type Flow = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type Severity = 1 | 2 | 3;

export interface SymptomEntry {
  id: string;
  severity: Severity;
}

export interface DayLog {
  date: string; // YYYY-MM-DD, clave primaria: un registro por día
  flow?: Flow; // sin valor: sin anotar, que no es lo mismo que «ninguno»
  pain?: number; // 0 a 10
  energy?: number; // 1 a 5
  mood?: number; // 1 a 5
  sleepHours?: number;
  symptoms: SymptomEntry[];
  medication?: string[]; // nombres de medicamentos tomados ese día
  notes?: string;
  updatedAt: number; // marca de tiempo local, para sincronizar después
}

/** Días sin regla que separan dos menstruaciones. */
export const MIN_GAP_DAYS = 2;
/** Un ciclo no puede ser más corto: lo que sangra antes no abre otro. */
export const MIN_CYCLE_DAYS = 10;
/** Días desde el inicio en los que un sangrado que vuelve aún es la misma menstruación. */
export const REJOIN_DAYS = 7;
/** Días tras la ovulación. Es una media: en cada cuerpo y cada ciclo cambia. */
export const LUTEAL_DAYS = 13;
/** Con más margen que este a cada lado, la estimación no orienta. */
export const WIDE_PAD = 7;

/** Lo habitual en adultas, en días. */
export const isUsual = (length: number) => length >= 21 && length <= 35;

/** Sangrado de regla. El manchado se guarda y se ve, pero no abre ni alarga la menstruación. */
export const isPeriodDay = (log: DayLog) => log.flow === 'light' || log.flow === 'medium' || log.flow === 'heavy';

/** Registros hasta hoy. Los futuros no han ocurrido: no cuentan para periodos, fases ni predicciones. */
export const untilToday = (logs: DayLog[], today: string): DayLog[] => logs.filter((l) => l.date <= today);

export interface Period {
  start: string;
  days: number; // del inicio al último sangrado, contando los huecos
}

/**
 * Menstruaciones, ordenadas. Es la única regla que las agrupa: de aquí salen fases, tabla, calendario y predicción.
 * Un sangrado que sigue, o que vuelve tras un solo día seco, continúa lo anterior. Tras MIN_GAP_DAYS sin regla:
 * hasta el día 7 es la misma menstruación; del 8 al 10 queda fuera, con los días que le sigan; desde el 11 abre ciclo.
 */
export function periods(logs: DayLog[]): Period[] {
  const out: Period[] = [];
  let before = ''; // último día con sangrado de regla, dentro o fuera
  let outside = false;
  for (const date of logs.filter(isPeriodDay).map((l) => l.date).sort()) {
    const last = out[out.length - 1];
    const k = last ? diffDays(last.start, date) : 0;
    const apart = !last || diffDays(before, date) > MIN_GAP_DAYS;
    before = date;
    if (apart && (!last || k >= MIN_CYCLE_DAYS)) {
      out.push({ start: date, days: 1 });
      outside = false;
      continue;
    }
    if (apart) outside = k >= REJOIN_DAYS;
    if (!outside) last.days = k + 1;
  }
  return out;
}

/** Hay sangrado de regla ese día, pero no es de ninguna menstruación. */
export const isOutside = (date: string, logs: DayLog[]): boolean =>
  logs.some((l) => l.date === date && isPeriodDay(l)) &&
  !periods(logs).some((p) => date >= p.start && date < addDays(p.start, p.days));

export const periodStarts = (logs: DayLog[]): string[] => periods(logs).map((p) => p.start);

/** Días de la menstruación que empieza en `start`. */
export const periodLength = (logs: DayLog[], start: string): number =>
  periods(logs).find((p) => p.start === start)?.days ?? 0;

/** ¿Hay algún día sin sangrado anotado, ni siquiera «ninguno», dentro de la menstruación que empieza en `start`? */
export function hasUnnoted(logs: DayLog[], start: string): boolean {
  const noted = new Set(logs.filter((l) => l.flow).map((l) => l.date));
  return Array.from({ length: periodLength(logs, start) }, (_, i) => addDays(start, i)).some((d) => !noted.has(d));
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

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const half = s.length >> 1;
  return s.length % 2 ? s[half] : (s[half - 1] + s[half]) / 2;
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

/** Ciclos recientes que miran la predicción y la búsqueda de reglas sin anotar. */
const RECENT = 6;

/**
 * Qué ciclos parecen dos, por una regla sin anotar: más de 1,5 veces la mediana de los 6 desde ese, o de los últimos 6.
 * Se comparan con los de su época para que un cambio que se mantiene no parezca un olvido.
 */
export function likelyMissed(lengths: number[]): boolean[] {
  const last = Math.max(0, lengths.length - RECENT);
  return lengths.map((length, i) => {
    const from = Math.min(i, last);
    return length > 1.5 * median(lengths.slice(from, from + RECENT));
  });
}

/** Los ciclos que entran en las cuentas. */
export function counted(lengths: number[]): number[] {
  const missed = likelyMissed(lengths);
  return lengths.filter((_, i) => !missed[i]);
}

/** Con dos o tres ciclos y uno de más de 1,5 veces otro, no se sabe cuál es el habitual. */
const tooFewToTell = (used: number[]) => used.length < 4 && Math.max(...used) > 1.5 * Math.min(...used);

/** Media de los ciclos que cuentan, o nada si aún no sería de fiar. */
export function meanLength(lengths: number[]): number | null {
  const used = counted(lengths);
  return used.length && !tooFewToTell(used) ? mean(used) : null;
}

const list = (xs: number[]) => `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;

/** Avisa de los ciclos que quedan fuera de las cuentas, o de que son pocos y muy distintos. */
export function missedText(lengths: number[]): string | null {
  const missed = likelyMissed(lengths);
  const long = lengths.filter((_, i) => missed[i]);
  if (!long.length) {
    return tooFewToTell(lengths)
      ? `Tus ciclos de ${list(lengths)} días son muy distintos: quizá faltó anotar una regla. Con alguno más podré darte una media.`
      : null;
  }
  const one = long.length === 1;
  const which = one ? `Un ciclo de ${long[0]} días dura` : `Los ciclos de ${list(long)} días duran`;
  return `${which} mucho más que los de alrededor: quizá faltó anotar ${one ? 'una' : 'alguna'} regla. ${
    one ? 'Sigue en tu historial, pero no cuenta' : 'Siguen en tu historial, pero no cuentan'
  } para la media, el rango ni las estimaciones.`;
}

export interface Prediction {
  lastStart: string;
  from: string; // inicio más temprano esperado
  expected: string; // inicio esperado
  to: string; // inicio más tardío esperado
  length: number; // duración típica, en días enteros
  cyclesUsed: number;
  recent: number; // ciclos recientes mirados, con los que quedan fuera de la cuenta
  wide: boolean; // el margen es tan amplio que no orienta
}

/** Usa los últimos 6 ciclos. Necesita al menos 2 inicios (1 ciclo). */
export function predictNext(starts: string[]): Prediction | null {
  if (starts.length < 2) return null;
  const recent = cycleLengths(starts).slice(-RECENT);
  const used = counted(recent);
  const n = used.length;
  const length = Math.round(median(used));
  // Mezcla lo que varían tus ciclos con ±3 días de partida, que pesan como 3 ciclos y ceden según anotas.
  const s = Math.sqrt((3 * 3 ** 2 + (n - 1) * stdDev(used) ** 2) / (n + 2));
  const pad = Math.round(1.5 * s * Math.sqrt(1 + 1 / n));
  const lastStart = starts[starts.length - 1];
  return {
    lastStart,
    from: addDays(lastStart, length - pad),
    expected: addDays(lastStart, length),
    to: addDays(lastStart, length + pad),
    length,
    cyclesUsed: n,
    recent: recent.length,
    wide: pad > WIDE_PAD,
  };
}

/** En qué se basa la estimación, con palabras. */
export function basisText({ cyclesUsed, recent }: Prediction): string {
  if (cyclesUsed < recent) return `Según ${cyclesUsed} de tus últimos ${recent} ciclos`;
  return recent === 1 ? 'Según tu último ciclo' : `Según tus últimos ${recent} ciclos`;
}

/** Qué decir cuando la regla no llega dentro del margen. Pasados 90 días ya no toca restarle importancia. */
export const lateNote = (pred: Prediction, date: string) =>
  diffDays(pred.lastStart, date) < 90
    ? 'Es frecuente que varíe. Si podría haber embarazo, puedes hacerte una prueba ya. Si sale negativa y la regla no llega, repítela en unos días y, si sigue sin llegar, consúltalo.'
    : 'Han pasado 90 días o más desde la última regla anotada: conviene comentarlo en una consulta, salvo que estés embarazada o dando el pecho. Si podría haber embarazo, puedes hacerte una prueba ya. Si sale negativa, consúltalo igualmente.';

export type CyclePhase = 'menstrual' | 'folicular' | 'ovulatoria' | 'lútea' | 'sin estimar';

export interface DayPhase {
  phase: CyclePhase;
  cycleDay: number | null; // día 1 = primer día de sangrado
  fertile: boolean;
  ovulationDay: string | null; // fecha estimada de ovulación del ciclo actual
  late: boolean; // pasó todo el margen y no hay otra regla anotada
  outside: boolean; // hay sangrado que no es de la menstruación
  length?: number; // duración real, solo si el ciclo ya terminó
}

const UNKNOWN: DayPhase = { phase: 'sin estimar', cycleDay: null, fertile: false, ovulationDay: null, late: false, outside: false };

/** La menstruación se anota; las demás fases se deducen del calendario, y así se dice. */
export const phaseName = (phase: CyclePhase) =>
  `Fase ${phase}${phase === 'menstrual' || phase === 'sin estimar' ? '' : ' estimada'}`;

/** Días desde el inicio (0 = primer día) hasta la ovulación estimada: el día (ciclo - 13), contando desde 1. */
const ovulationOffset = (cycleLen: number) => cycleLen - LUTEAL_DAYS - 1;

/** Fase tras la menstruación, a `k` días del inicio. */
function phaseAt(k: number, cycleLen: number): CyclePhase {
  // Fuera de lo habitual, contar días hacia atrás no es de fiar: mejor no decir fase.
  if (!isUsual(cycleLen)) return 'sin estimar';
  const ov = ovulationOffset(cycleLen);
  return k < ov - 1 ? 'folicular' : k <= ov + 1 ? 'ovulatoria' : 'lútea';
}

/** Fase estimada de un día del ciclo actual, según el último inicio y la duración típica. */
export function phaseFor(date: string, pred: Prediction | null, lastPeriodLen: number): DayPhase {
  if (!pred) return UNKNOWN;
  const k = diffDays(pred.lastStart, date); // días desde el inicio, 0 = primer día
  if (k < 0) return UNKNOWN;
  const cycleDay = k + 1;
  const menstrual = k < lastPeriodLen;
  const late = !menstrual && date > pred.to;
  // Con ciclos muy variables, señalar una ovulación sería falsa precisión.
  const usual = isUsual(pred.length) && !pred.wide;
  const ovOffset = ovulationOffset(pred.length);
  return {
    phase: menstrual ? 'menstrual' : late || !usual ? 'sin estimar' : phaseAt(k, pred.length),
    cycleDay,
    fertile: usual && k >= ovOffset - 5 && k <= ovOffset + 1,
    ovulationDay: usual ? addDays(pred.lastStart, ovOffset) : null,
    late,
    outside: false,
  };
}

/**
 * Fase de cualquier día según su ciclo: el del inicio más reciente que no es posterior.
 * Los ciclos terminados usan lo que duraron de verdad, sin retraso ni ventana fértil, que ya no orientan.
 */
export function phaseOn(date: string, logs: DayLog[], starts: string[], pred: Prediction | null): DayPhase {
  const outside = isOutside(date, logs);
  const i = starts.findIndex((s) => s > date);
  if (i < 0) return { ...phaseFor(date, pred, pred ? periodLength(logs, pred.lastStart) : 0), outside };
  if (i === 0) return UNKNOWN;
  const length = diffDays(starts[i - 1], starts[i]);
  const k = diffDays(starts[i - 1], date);
  const phase = k < periodLength(logs, starts[i - 1]) ? 'menstrual' : phaseAt(k, length);
  return { ...UNKNOWN, phase, cycleDay: k + 1, length, outside };
}

/** Lo que conviene explicar de un día pasado, si hay algo. */
export function pastNote({ phase, cycleDay, length }: DayPhase): string | null {
  if (!cycleDay) return 'Es anterior a tu primer periodo anotado.';
  if (!length) return null;
  return `Este ciclo duró ${length} días.${phase === 'sin estimar' ? ' Fuera de 21 a 35 prefiero no estimar la ovulación.' : ''}`;
}
