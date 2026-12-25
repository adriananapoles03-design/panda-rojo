// Informe para la consulta: solo hechos anotados, sin interpretar. Los ciclos salen de `overview`, como en la app.
import { cycleOf, hasUnnoted, isBleeding, mean, meanLength, untilToday, vagueDays, type DayLog, type Flow, type Overview, type SymptomEntry } from './cycle';
import { addDays, diffDays, parseISO, toISO } from './dates';
import { countMedications } from './medication';
import { keyIn, nameIn, type Symptom } from './symptoms';

export interface ReportCycle {
  start: string;
  length?: number; // sin valor, en curso
  days: number;
  atLeast?: boolean; // no se sabe cuánto duró
  heavy: number;
  vague?: number; // días de regla sin detallar, si los hay: no se sabe si alguno fue abundante
  pain?: number;
  other: number;
  counts: boolean;
  fixed: boolean;
  unnoted: boolean;
}

export interface Report {
  from: string;
  to: string;
  days: number; // días con algo anotado
  span: number;
  cycles: ReportCycle[]; // los que empiezan en el periodo
  summary: { n: number; mean: number | null; min: number; max: number } | null;
  other: { date: string; flow: Flow }[]; // sangrado o manchado fuera de la regla
  asking?: string; // inicio de un sangrado que aún no se sabe si es una regla: ni en `cycles` ni en `other`
  edge: number; // días de manchado pegados a una regla, que no son un sangrado entre reglas
  symptoms: { name: string; days: number; levels: number[] }[];
  medication: { name: string; days: number }[];
  notes: { date: string; text: string }[];
}

/** El mismo día `n` meses antes, o el último de ese mes si no existe. */
export function monthsBefore(date: string, n: number): string {
  const d = parseISO(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return toISO(d);
}

/** Los últimos `months` meses, o todo si no se dice. */
export function buildReport(all: DayLog[], view: Overview, today: string, months?: number, list: Symptom[] = []): Report {
  const past = untilToday(all, today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const from = months ? monthsBefore(today, months) : (past[0]?.date ?? today);
  const logs = past.filter((l) => l.date >= from);
  const flows = new Map(past.map((l) => [l.date, l.flow]));
  const edges = new Set<string>();
  const { asking } = view;
  for (const { start, days } of asking ? [...view.cycles, asking] : view.cycles) {
    for (let d = addDays(start, days); flows.get(d) === 'spotting'; d = addDays(d, 1)) edges.add(d);
    for (let d = addDays(start, -1); flows.get(d) === 'spotting'; d = addDays(d, -1)) edges.add(d);
  }
  const other = past.filter((l) => isBleeding(l) && !cycleOf(l.date, view) && !edges.has(l.date) && !(asking && l.date >= asking.start && l.date < addDays(asking.start, asking.days)));

  const cycles = view.cycles
    .filter((c) => c.start >= from)
    .map(({ start, length, days, atLeast, counts, fixed }) => {
      // Lo anotado desde un sangrado en duda no se sabe de qué ciclo es: no suma en ninguna fila.
      const end = length ? addDays(start, length) : asking?.start;
      const own = <T extends { date: string }>(xs: T[]) => xs.filter((l) => l.date >= start && (!end || l.date < end));
      const pains = own(past).flatMap((l) => l.pain ?? []);
      return {
        start,
        length,
        days,
        atLeast,
        heavy: own(past).filter((l) => l.flow === 'heavy').length,
        vague: vagueDays(past, { start, days }) || undefined,
        pain: pains.length ? Math.max(...pains) : undefined,
        other: own(other).length,
        counts,
        fixed: !!fixed,
        unnoted: hasUnnoted(past, start),
      };
    });
  const used = cycles.flatMap((c) => (c.length && c.counts ? c.length : []));

  // El mismo nombre es el mismo síntoma, aunque se creara en dos móviles: cada día cuenta una vez, con lo más intenso.
  const key = keyIn(list);
  const symptoms = new Map<string, { id: string; levels: number[] }>();
  for (const l of logs) {
    const worst = new Map<string, SymptomEntry>();
    for (const s of l.symptoms) if (!(worst.get(key(s.id))?.severity! >= s.severity)) worst.set(key(s.id), s);
    for (const [k, { id, severity }] of worst) {
      const found = symptoms.get(k) ?? { id, levels: [0, 0, 0] };
      found.levels[severity - 1]++;
      symptoms.set(k, found);
    }
  }

  return {
    from,
    to: today,
    days: logs.length,
    span: diffDays(from, today) + 1,
    cycles,
    summary: used.length
      ? {
          n: used.length,
          // Si la app aún no se fía de una media, el informe tampoco la da.
          mean: meanLength(view.lengths, view.said) === null ? null : Math.round(mean(used)),
          min: Math.min(...used),
          max: Math.max(...used),
        }
      : null,
    other: other.filter((l) => l.date >= from).map((l) => ({ date: l.date, flow: l.flow! })),
    asking: asking?.start,
    edge: [...edges].filter((d) => d >= from).length,
    symptoms: [...symptoms.values()].map(({ id, levels }) => ({ name: nameIn(list, id), days: levels[0] + levels[1] + levels[2], levels })).sort((a, b) => b.days - a.days),
    medication: countMedications(logs).map(({ name, days }) => ({ name, days })).sort((a, b) => b.days - a.days),
    notes: logs.flatMap((l) => (l.notes ? { date: l.date, text: l.notes } : [])),
  };
}
