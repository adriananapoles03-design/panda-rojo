// Base local en IndexedDB (Dexie). Todo se guarda en el dispositivo.
import Dexie, { type Table } from 'dexie';
import type { DayLog } from './lib/cycle';

/** Días modificados que aún no se han enviado al servidor. */
export interface OutboxItem {
  date: string;
}

export interface Meta {
  key: string;
  value: number;
}

export interface Symptom {
  id: string;
  name: string;
  order: number;
}

export const DEFAULT_SYMPTOMS: Symptom[] = [
  'Cólicos',
  'Dolor de cabeza',
  'Hinchazón',
  'Acné',
  'Sensibilidad en los pechos',
  'Antojos',
  'Cansancio',
  'Insomnio',
].map((name, i) => ({ id: `s-${i + 1}`, name, order: i }));

export class PandaDB extends Dexie {
  logs!: Table<DayLog, string>;
  symptoms!: Table<Symptom, string>;
  outbox!: Table<OutboxItem, string>;
  meta!: Table<Meta, string>;

  constructor(name = 'panda-rojo') {
    super(name);
    this.version(1).stores({
      logs: 'date, updatedAt',
      symptoms: 'id, order',
    });
    this.version(2).stores({
      logs: 'date, updatedAt',
      symptoms: 'id, order',
      outbox: 'date',
      meta: 'key',
    });
  }
}

export function createDb(name?: string): PandaDB {
  return new PandaDB(name);
}

export const db = createDb();

/** Carga los síntomas por defecto la primera vez. */
export async function seedSymptoms(database: PandaDB = db): Promise<void> {
  if ((await database.symptoms.count()) === 0) {
    await database.symptoms.bulkAdd(DEFAULT_SYMPTOMS);
  }
}

export async function saveLog(log: Omit<DayLog, 'updatedAt'>, database: PandaDB = db): Promise<DayLog> {
  const full: DayLog = { ...log, updatedAt: Date.now() };
  await database.transaction('rw', database.logs, database.outbox, async () => {
    await database.logs.put(full);
    await database.outbox.put({ date: full.date });
  });
  return full;
}
