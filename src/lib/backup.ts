// Copia de seguridad: validación estricta antes de importar nada.
import type { DayLog, Fix, Flow, Severity, SymptomEntry } from './cycle';
import { addDays, isISODate, todayISO } from './dates';
import { validPause, type Pause } from './pause';
import type { Symptom } from './symptoms';

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'Panda Rojo';
  version: number;
  exportedAt: string;
  logs: DayLog[];
  symptoms: Symptom[];
  pauses: Pause[]; // no viene en copias anteriores; la versión publicada antes de existir lo ignora
}

export const FLOWS: Flow[] = ['none', 'spotting', 'light', 'medium', 'heavy'];

/**
 * En la base y en la copia, un sangrado sin anotar va como 'none' con esta marca. La versión publicada antes de
 * existir «sin anotar» toma un hueco por sangrado y rechaza su copia, pero ignora los campos que no conoce.
 * Por lo mismo, una regla sin detallar ('some') va como 'light' con la suya: allí se lee como un día de regla.
 */
export type StoredLog = DayLog & { flowUnset?: boolean; flowSome?: boolean };

export const writeLog = (log: DayLog): StoredLog =>
  log.flow === 'some' ? { ...log, flow: 'light', flowSome: true } : log.flow ? log : { ...log, flow: 'none', flowUnset: true };

/** Deja el registro como lo entiende la app: con su marca, sin anotar o sin detallar. */
export function readLog(log: StoredLog): DayLog {
  if (!log.flowUnset && !log.flowSome) return log;
  const { flowUnset, flowSome, flow, ...rest } = log;
  if (flowSome) return { ...rest, flow: flow === 'light' ? 'some' : flow };
  return flow && flow !== 'none' ? { ...rest, flow } : rest;
}

export const inRange = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max;

const optionalBoolean = (v: unknown) => v === undefined || typeof v === 'boolean';

export function validSymptomEntry(x: unknown): x is SymptomEntry {
  const e = x as SymptomEntry;
  return !!e && typeof e.id === 'string' && [1, 2, 3].includes(e.severity as Severity);
}

const optionalDate = (v: unknown) => v === undefined || isISODate(v);

const validFix = ({ period, counts, gap, instead, from }: Fix) =>
  optionalBoolean(period) &&
  optionalBoolean(counts) &&
  optionalBoolean(gap) &&
  (instead === undefined || (Array.isArray(instead) && instead.every(isISODate))) &&
  (from === undefined || (!!from && typeof from === 'object' && optionalDate(from.period) && optionalDate(from.counts)));

function validLog(x: unknown): x is DayLog {
  const l = x as DayLog;
  return (
    !!l &&
    isISODate(l.date) &&
    (l.flow === undefined || FLOWS.includes(l.flow)) &&
    (l.pain === undefined || inRange(l.pain, 0, 10)) &&
    (l.energy === undefined || inRange(l.energy, 1, 5)) &&
    (l.mood === undefined || inRange(l.mood, 1, 5)) &&
    (l.sleepHours === undefined || inRange(l.sleepHours, 0, 24)) &&
    Array.isArray(l.symptoms) &&
    l.symptoms.every(validSymptomEntry) &&
    (l.medication === undefined || (Array.isArray(l.medication) && l.medication.every((m) => typeof m === 'string'))) &&
    (l.notes === undefined || typeof l.notes === 'string') &&
    optionalBoolean(l.atLeast) &&
    validFix(l) &&
    (l.off === undefined || (!!l.off && typeof l.off === 'object' && validFix(l.off))) &&
    (l.whole === undefined || (!!l.whole && typeof l.whole === 'object' && isISODate(l.whole.next) && validFix(l.whole))) &&
    typeof l.updatedAt === 'number'
  );
}

function validSymptom(x: unknown): x is Symptom {
  const s = x as Symptom;
  return (
    !!s &&
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    s.name.length <= 40 &&
    typeof s.order === 'number' &&
    optionalBoolean(s.hidden)
  );
}

const DAMAGED = 'Esta copia está dañada y no he importado nada. Prueba con otra.';

/** Devuelve la copia validada o lanza un error que dice qué hacer. Nunca importa a medias. */
export function parseBackup(text: string, today = todayISO()): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('No pude leer este archivo. Elige una copia exportada desde Panda Rojo.');
  }
  const b = data as Backup;
  if (!b || b.app !== 'Panda Rojo') throw new Error('Este archivo no es una copia de Panda Rojo.');
  if (b.version > BACKUP_VERSION) throw new Error('Esta copia es de una versión más nueva. Actualiza Panda Rojo: ábrela con conexión, ciérrala y prueba otra vez.');
  const pauses = b.pauses ?? [];
  const ok =
    b.version === BACKUP_VERSION &&
    Array.isArray(b.logs) &&
    Array.isArray(b.symptoms) &&
    b.logs.every(validLog) &&
    b.symptoms.every(validSymptom) &&
    Array.isArray(pauses) &&
    pauses.every(validPause) &&
    pauses.filter((p) => !p.to).length < 2;
  if (!ok) throw new Error(DAMAGED);
  // Un día de más es otro huso horario; más, un reloj mal puesto.
  if (pauses.some((p) => p.from > addDays(today, 1) || (p.to ?? '') > addDays(today, 1)))
    throw new Error('Esta copia trae una pausa con una fecha que aún no ha llegado y no he importado nada. Mira si la fecha de este dispositivo es la de hoy y prueba otra vez, o elige otra copia.');
  return { ...b, logs: b.logs.map(readLog), pauses };
}

export function makeBackup(logs: DayLog[], symptoms: Symptom[], pauses: Pause[] = [], now = new Date()): Backup {
  return { app: 'Panda Rojo', version: BACKUP_VERSION, exportedAt: now.toISOString(), logs: logs.map(writeLog), symptoms, pauses };
}
