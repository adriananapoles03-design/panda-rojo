// Medicación de un día: un texto con nombres separados por comas. Sin dosis ni recomendaciones.
import type { DayLog } from './cycle';
import { addDays } from './dates';
import { nameKey, tidy } from './symptoms';

/** Nombres de un texto, sin huecos ni repetidos. */
export function splitMedication(text: string): string[] {
  const names = text.split(',').map(tidy).filter(Boolean);
  return names.filter((n, i) => names.findIndex((m) => nameKey(m) === nameKey(n)) === i);
}

export const hasMedication = (text: string, name: string) => splitMedication(text).some((m) => nameKey(m) === nameKey(name));

/** Un toque la añade al texto; otro la quita. */
export const toggleMedication = (text: string, name: string) =>
  (hasMedication(text, name)
    ? splitMedication(text).filter((m) => nameKey(m) !== nameKey(name))
    : [...splitMedication(text), name]
  ).join(', ');

/** Todas las anotadas, una vez cada una, con los días que se tomó y el nombre como se escribió la última vez. */
export function countMedications(logs: DayLog[]): { name: string; days: number; last: string }[] {
  const found = new Map<string, { name: string; days: number; last: string }>();
  for (const { date, medication = [] } of [...logs].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const name of splitMedication(medication.join(','))) {
      found.set(nameKey(name), { name, days: (found.get(nameKey(name))?.days ?? 0) + 1, last: date });
    }
  }
  return [...found.values()];
}

/** Las más usadas de los últimos 90 días, para anotarlas con un toque. */
export const recentMedications = (logs: DayLog[], today: string, limit = 4): string[] =>
  countMedications(logs.filter((l) => l.date <= today && l.date > addDays(today, -90)))
    .sort((a, b) => b.days - a.days || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0))
    .slice(0, limit)
    .map((m) => m.name);
