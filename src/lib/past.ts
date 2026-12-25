// Añadir de una vez una regla pasada. Solo completa lo que falta: lo ya anotado nunca cambia. Reglas en docs/rigor.md.
import { carryFix, isPeriodDay, MAX_CYCLE_DAY, MIN_CYCLE_DAYS, periods, unsureCycles, untilToday, type DayLog, type Overview, type Period } from './cycle';
import { addDays, diffDays, isISODate, shortDate, shortRange } from './dates';
import { touches, type Pause } from './pause';

/** Lo más que se puede añadir de una vez. Una regla más larga se completa día a día. */
export const MAX_PAST_DAYS = 10;

export interface PastPeriod {
  changed: DayLog[]; // los registros que hay que escribir
  kept: string[]; // días que ya decían algo del sangrado: se quedan como están
  left: string[]; // días que quedarían fuera de la regla: no se anotan
  result?: Period; // cómo queda la regla
  far?: { start: string; days: number }; // la regla de al lado, si queda tan lejos que pudo haber otra en medio
  problem?: string; // por qué no se puede; entonces no cambia nada
}

const no = (problem: string): PastPeriod => ({ changed: [], kept: [], left: [], problem });

/** La fecha, con el año si no es el de hoy. */
export const named = (date: string, today: string) => shortDate(date, date.slice(0, 4) !== today.slice(0, 4));

/**
 * Qué cambia al añadir una regla de `days` días desde `start`; con 0, no se sabe cuánto duró y solo se anota el primero.
 * Los días sin sangrado anotado quedan como «regla, sin detallar».
 */
export function pastPeriod(logs: DayLog[], start: string, days: number, today: string, pauses: Pause[] = [], left: string[] = []): PastPeriod {
  if (!isISODate(start) || start > today) return no('Ese día aún no ha llegado.');
  if (!Number.isInteger(days) || days < 0 || days > MAX_PAST_DAYS) return no(`Puedo añadir de 1 a ${MAX_PAST_DAYS} días de una vez.`);
  const range = Array.from({ length: days || 1 }, (_, i) => addDays(start, i)).filter((d) => d <= today);
  const inside = (d: string) => d >= start && d <= range[range.length - 1];
  const kept: string[] = [];
  const filled: string[] = [];
  let now = logs;
  for (const date of range) {
    if (left.includes(date)) continue;
    const old = now.find((l) => l.date === date);
    if (old?.flow) {
      kept.push(date);
      continue;
    }
    filled.push(date);
    // Si empezó hoy no falta ningún dato: aún sigue.
    const changes = carryFix(now, date, { symptoms: [], ...old, date, flow: 'some', updatedAt: 0, ...(!days && start < today && { atLeast: true }) });
    now = [...now.filter((l) => !changes.some((c) => c.date === l.date)), ...changes];
  }

  // Se comprueba con la misma cuenta de siempre: la nueva abre ciclo donde toca y ninguna de las que había se pierde.
  const before = periods(untilToday(logs, today));
  const after = periods(untilToday(now, today));
  const other = before.find(
    (p) => !inside(p.start) && (Math.abs(diffDays(p.start, start)) < MIN_CYCLE_DAYS || !after.some((a) => a.start === p.start)),
  );
  if (other) return no(`Ya hay una regla que empezó el ${named(other.start, today)}, muy cerca. Si es la misma, incluye ese día; si no, mírala en el calendario.`);
  if (!filled.length && !left.length) return no('Esos días ya tienen el sangrado anotado.');
  const first = range.find((d) => now.some((l) => l.date === d && isPeriodDay(l)));
  const i = after.findIndex((p) => p.start === first);
  if (i < 0 || !filled.length) return no('No encaja con lo que ya dijiste de un sangrado de esos días. Míralo en el calendario.');
  const result = after[i];
  // Un día que no sería de esa regla no se anota: se vuelve a contar sin él.
  const out = filled.filter((d) => d < result.start || d >= addDays(result.start, result.days));
  if (out.length) return pastPeriod(logs, start, days, today, pauses, [...left, ...out]);

  // Si una pausa toca el hueco, ya se sabe por qué es tan largo.
  const far = [after[i + 1], after[i - 1]]
    .flatMap((p) => (p ? { start: p.start, days: Math.abs(diffDays(p.start, first!)) } : []))
    .find((p) => p.days > MAX_CYCLE_DAY && !touches(pauses, ...([p.start, first!].sort() as [string, string])));
  return { changed: now.filter((l) => !logs.includes(l)), kept, left, result, far };
}

/** Lo que se va a guardar, dicho antes. */
export function planText({ problem, kept, left, result, far }: PastPeriod, start: string, days: number, today: string): string {
  if (problem) return problem;
  const name = (date: string) => named(date, today);
  const range = (from: string, to: string) => `del ${shortRange(from, to, from.slice(0, 4) !== today.slice(0, 4)).join(' al ')}`;
  const wanted = addDays(start, (days || 1) - 1);
  const last = wanted < today ? wanted : today;
  const end = addDays(result!.start, result!.days - 1);
  return [
    days ? `Anotaré ${start === last ? `el ${name(start)}` : range(start, last)} como regla, sin detallar cuánto.`
    : `Anotaré solo el primer día, el ${name(start)}. Con eso ya puedo contar.`,
    wanted > today && 'Los días que faltan, cuando lleguen.',
    kept.length === 1 && `El ${name(kept[0])} ya tenía el sangrado anotado y se queda como está.`,
    kept.length > 1 && `${kept.length} días ya tenían el sangrado anotado y se quedan como están.`,
    left.length > 0 && (left.length === 1 ? `El ${name(left[0])} quedaría fuera de esa regla y no lo anoto.` : `${left.length} días quedarían fuera de esa regla y no los anoto.`),
    (result!.start !== start || end !== last) && `Tu regla quedará ${result!.start === end ? `en el ${name(end)}` : range(result!.start, end)}.`,
    far && `Entre esta y la del ${name(far.start)} pasan ${far.days} días: si hubo otra en medio, añádela también.`,
  ].filter(Boolean).join(' ');
}

/** Un día que cambió después de añadir la regla, y si sigue siendo de regla. */
export interface Kept {
  date: string;
  rule: boolean;
}

/** Lo que no se deshizo porque ella lo cambió después, si hay algo. */
export function undoneText(kept: Kept[], today: string): string | undefined {
  const rule = kept.filter((k) => k.rule);
  if (rule.length) return `${rule.length === 1 ? `El ${named(rule[0].date, today)} lo cambiaste` : `Cambiaste ${rule.length} días`} después, así que esa regla sigue.`;
  if (kept.length === 1) return `El ${named(kept[0].date, today)} cambió después y lo he dejado como está.`;
  return kept.length ? `${kept.length} días cambiaron después y los he dejado como están.` : undefined;
}

/** Lo que ya se sabe después de guardarla. Lo que falta lo dice la pantalla. */
export function addedText(before: Overview, after: Overview, today: string): string {
  const n = after.lengths.length;
  const day = after.day(today).cycleDay;
  if (after.rest === 'paused') return 'Regla anotada en tu historial.';
  const next =
    !before.pred && after.pred && today <= after.pred.to ? 'Ya puedo estimar la próxima.'
    : n > before.lengths.length && !unsureCycles(after).length ? `Ya tienes ${n === 1 ? 'un ciclo completo' : `${n} ciclos completos`}.`
    : after.asking ? '' // el titular pregunta: aquí tampoco se dice el día
    : day ? `Hoy es el día ${day} del ciclo.`
    : 'Con la próxima empiezo a contar.';
  return `Regla anotada. ${next}`.trim();
}
