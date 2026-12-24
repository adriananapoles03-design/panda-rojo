// Añadir de una vez una regla pasada. Solo completa lo que falta: lo ya anotado nunca cambia. Reglas en docs/rigor.md.
import { carryFix, isPeriodDay, MAX_CYCLE_DAY, MIN_CYCLE_DAYS, periods, untilToday, type DayLog, type Overview, type Period } from './cycle';
import { addDays, diffDays, isISODate, shortDate } from './dates';

/** Lo más que se puede añadir de una vez. Una regla más larga se completa día a día. */
export const MAX_PAST_DAYS = 10;

export interface PastPeriod {
  changed: DayLog[]; // los registros que hay que escribir
  kept: string[]; // días que ya decían algo del sangrado: se quedan como están
  result?: Period; // cómo queda la regla
  far?: { start: string; days: number }; // la regla de al lado, si queda tan lejos que pudo haber otra en medio
  problem?: string; // por qué no se puede; entonces no cambia nada
}

const no = (problem: string): PastPeriod => ({ changed: [], kept: [], problem });

/** Qué cambia al añadir una regla de `days` días desde `start`. Los días sin sangrado anotado quedan como «regla, sin detallar». */
export function pastPeriod(logs: DayLog[], start: string, days: number, today: string): PastPeriod {
  if (!isISODate(start) || start > today) return no('Ese día aún no ha llegado.');
  if (!Number.isInteger(days) || days < 1 || days > MAX_PAST_DAYS) return no(`Puedo añadir de 1 a ${MAX_PAST_DAYS} días de una vez.`);
  const range = Array.from({ length: days }, (_, i) => addDays(start, i)).filter((d) => d <= today);
  const inside = (d: string) => d >= start && d <= range[range.length - 1];
  const kept: string[] = [];
  let now = logs;
  for (const date of range) {
    const old = now.find((l) => l.date === date);
    if (old?.flow) {
      kept.push(date);
      continue;
    }
    const changes = carryFix(now, date, { symptoms: [], ...old, date, flow: 'some', updatedAt: 0 });
    now = [...now.filter((l) => !changes.some((c) => c.date === l.date)), ...changes];
  }

  // Se comprueba con la misma cuenta de siempre: la nueva abre ciclo donde toca y ninguna de las que había se pierde.
  const before = periods(untilToday(logs, today));
  const after = periods(untilToday(now, today));
  const other = before.find(
    (p) => !inside(p.start) && (Math.abs(diffDays(p.start, start)) < MIN_CYCLE_DAYS || !after.some((a) => a.start === p.start)),
  );
  if (other) return no(`Ya hay una regla que empezó el ${shortDate(other.start)}, muy cerca. Si es la misma, incluye ese día; si no, mírala en el calendario.`);
  if (kept.length === range.length) return no('Esos días ya tienen el sangrado anotado.');
  const first = range.find((d) => now.some((l) => l.date === d && isPeriodDay(l)));
  const i = after.findIndex((p) => p.start === first);
  if (i < 0) return no('No encaja con lo que ya dijiste de un sangrado de esos días. Míralo en el calendario.');

  const far = [after[i + 1], after[i - 1]].flatMap((p) => (p ? { start: p.start, days: Math.abs(diffDays(p.start, first!)) } : [])).find((p) => p.days > MAX_CYCLE_DAY);
  return { changed: now.filter((l) => !logs.includes(l)), kept, result: after[i], far };
}

/** Lo que se va a guardar, dicho antes. Con `days` 0, no recuerda cuánto duró y solo se anota el primero. */
export function planText({ problem, kept, result, far }: PastPeriod, start: string, days: number, today: string): string {
  if (problem) return problem;
  const wanted = addDays(start, Math.max(days, 1) - 1);
  const last = wanted < today ? wanted : today;
  const end = addDays(result!.start, result!.days - 1);
  return [
    days ? `Anotaré ${start === last ? `el ${shortDate(start)}` : `del ${shortDate(start)} al ${shortDate(last)}`} como regla, sin detallar cuánto.`
    : `Anotaré solo el primer día, el ${shortDate(start)}. Con eso ya puedo contar.`,
    wanted > today && 'Los días que faltan, cuando lleguen.',
    kept.length === 1 && `El ${shortDate(kept[0])} ya tenía el sangrado anotado y se queda como está.`,
    kept.length > 1 && `${kept.length} días ya tenían el sangrado anotado y se quedan como están.`,
    (result!.start !== start || end !== last) && `Tu regla quedará ${result!.start === end ? `en el ${shortDate(end)}` : `del ${shortDate(result!.start)} al ${shortDate(end)}`}.`,
    far && `Entre esta y la del ${shortDate(far.start)} pasan ${far.days} días: si hubo otra en medio, añádela también.`,
  ].filter(Boolean).join(' ');
}

/** Lo que ya se sabe después de guardarla. Lo que falta lo dice la pantalla. */
export function addedText(before: Overview, after: Overview, today: string): string {
  const n = after.lengths.length;
  const day = after.day(today).cycleDay;
  if (after.rest === 'paused') return 'Regla anotada en tu historial.';
  return `Regla anotada. ${
    !before.pred && after.pred && today <= after.pred.to ? 'Ya puedo estimar la próxima.'
    : n > before.lengths.length ? `Ya tienes ${n === 1 ? 'un ciclo completo' : `${n} ciclos completos`}.`
    : day ? `Hoy es el día ${day} del ciclo.`
    : 'Con la próxima empiezo a contar.'
  }`;
}
