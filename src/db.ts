// Base local en IndexedDB (Dexie). Todo se guarda en el dispositivo.
import Dexie, { type Table } from 'dexie';
import { readLog, type Backup } from './lib/backup';
import type { DayLog } from './lib/cycle';
import { addByName, DEFAULT_SYMPTOMS, mergeSymptoms, restoreList, type Symptom } from './lib/symptoms';

/** Días modificados que aún no se han enviado al servidor. */
export interface OutboxItem {
  date: string;
}

export interface Meta {
  key: string;
  value: number;
}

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
    // Una copia nueva importada con la versión anterior deja aquí la marca de «sin anotar».
    this.logs.hook('reading', (log) => log && readLog(log));
  }
}

export function createDb(name?: string): PandaDB {
  return new PandaDB(name);
}

export const db = createDb();

/** Carga los síntomas por defecto la primera vez. Los ocultos cuentan: quitarlos todos es una elección. */
export async function seedSymptoms(database: PandaDB = db): Promise<void> {
  if ((await database.symptoms.count()) === 0) {
    await database.symptoms.bulkAdd(DEFAULT_SYMPTOMS);
  }
}

/** Deja de ofrecer un síntoma, sin borrarlo. Devuelve cómo estaba, para poder deshacerlo. */
export const hideSymptom = (id: string, database: PandaDB = db) =>
  database.transaction('rw', database.symptoms, async () => {
    const before = await database.symptoms.get(id);
    await database.symptoms.update(id, { hidden: true });
    return before;
  });

export const restoreSymptom = (symptom: Symptom, database: PandaDB = db) => database.symptoms.put(symptom);

export const addSymptom = (name: string, database: PandaDB = db) =>
  database.transaction('rw', database.symptoms, async () => {
    const added = addByName(await database.symptoms.toArray(), name, `c-${Date.now()}`);
    await database.symptoms.put(added.symptom);
    return added;
  });

export const restoreSymptoms = (database: PandaDB = db) =>
  database.transaction('rw', database.symptoms, async () => {
    await database.symptoms.bulkPut(restoreList(await database.symptoms.toArray()));
  });

export const importBackup = (backup: Backup, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.symptoms, async () => {
    await database.logs.bulkPut(backup.logs);
    await database.symptoms.bulkPut(mergeSymptoms(await database.symptoms.toArray(), backup.symptoms));
  });

export async function saveLog(log: Omit<DayLog, 'updatedAt'>, database: PandaDB = db): Promise<DayLog> {
  const full: DayLog = { ...log, updatedAt: Date.now() };
  await database.transaction('rw', database.logs, database.outbox, async () => {
    await database.logs.put(full);
    await database.outbox.put({ date: full.date });
  });
  return full;
}

/** Borra un día y devuelve lo que había, para poder deshacerlo. */
export const deleteLog = (date: string, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const before = await database.logs.get(date);
    await database.logs.delete(date);
    await database.outbox.delete(date);
    return before;
  });

/** Devuelve un registro borrado tal como estaba, también su hora. */
export const restoreLog = (log: DayLog, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    await database.logs.put(log);
    await database.outbox.put({ date: log.date });
  });
