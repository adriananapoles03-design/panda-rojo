// Copia de seguridad: validación estricta antes de importar nada.
import type { DayLog, Flow, Severity, SymptomEntry } from './cycle';
import type { Symptom } from './symptoms';

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'Panda Rojo';
  version: number;
  exportedAt: string;
  logs: DayLog[];
  symptoms: Symptom[];
}

export const FLOWS: Flow[] = ['none', 'spotting', 'light', 'medium', 'heavy'];
export const isISODate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const inRange = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max;

export function validSymptomEntry(x: unknown): x is SymptomEntry {
  const e = x as SymptomEntry;
  return !!e && typeof e.id === 'string' && [1, 2, 3].includes(e.severity as Severity);
}

function validLog(x: unknown): x is DayLog {
  const l = x as DayLog;
  return (
    !!l &&
    isISODate(l.date) &&
    FLOWS.includes(l.flow) &&
    (l.pain === undefined || inRange(l.pain, 0, 10)) &&
    (l.energy === undefined || inRange(l.energy, 1, 5)) &&
    (l.mood === undefined || inRange(l.mood, 1, 5)) &&
    (l.sleepHours === undefined || inRange(l.sleepHours, 0, 24)) &&
    Array.isArray(l.symptoms) &&
    l.symptoms.every(validSymptomEntry) &&
    (l.medication === undefined || (Array.isArray(l.medication) && l.medication.every((m) => typeof m === 'string'))) &&
    (l.notes === undefined || typeof l.notes === 'string') &&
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
    (s.hidden === undefined || typeof s.hidden === 'boolean')
  );
}

/** Devuelve la copia validada o lanza un error con el motivo. Nunca importa a medias. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('No pude leer este archivo. Elige una copia exportada desde Panda Rojo.');
  }
  const b = data as Backup;
  if (!b || b.app !== 'Panda Rojo') throw new Error('Este archivo no es una copia de Panda Rojo.');
  if (b.version !== BACKUP_VERSION) throw new Error(`Versión de copia no compatible: ${b.version}.`);
  if (!Array.isArray(b.logs) || !Array.isArray(b.symptoms)) throw new Error('Faltan registros o síntomas.');
  const badLog = b.logs.findIndex((l) => !validLog(l));
  if (badLog !== -1) throw new Error(`Registro ${badLog + 1} con datos no válidos.`);
  const badSym = b.symptoms.findIndex((s) => !validSymptom(s));
  if (badSym !== -1) throw new Error(`Síntoma ${badSym + 1} con datos no válidos.`);
  return b;
}

export function makeBackup(logs: DayLog[], symptoms: Symptom[], now = new Date()): Backup {
  return { app: 'Panda Rojo', version: BACKUP_VERSION, exportedAt: now.toISOString(), logs, symptoms };
}
