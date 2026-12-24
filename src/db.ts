// Base local en IndexedDB (Dexie). Todo se guarda en el dispositivo.
import Dexie, { type Table } from 'dexie';
import { readLog, writeLog, type Backup, type StoredLog } from './lib/backup';
import { applyFix, carryFix, clashes, fixOf, type DayLog, type Fix } from './lib/cycle';
import { mergePauses, readPauses, type Pause } from './lib/pause';
import { addByName, DEFAULT_SYMPTOMS, mergeSymptoms, restoreList, type Symptom } from './lib/symptoms';

/** Días modificados que aún no se han enviado al servidor. */
export interface OutboxItem {
  date: string;
}

export interface Meta {
  key: string;
  value: unknown;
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
    // «Sin anotar» se guarda con una marca (ver StoredLog); al leer, vuelve a ser un hueco.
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

/**
 * Las pausas van en `meta`, que ya existía: así no cambia la versión de la base y la versión publicada, que no las
 * conoce, sigue pudiendo abrirla.
 */
const PAUSES = 'pauses';

export const loadPauses = async (database: PandaDB = db): Promise<Pause[]> => readPauses((await database.meta.get(PAUSES))?.value);

/** Cambia las que haya guardadas en este momento: otra ventana puede haberlas tocado. */
export const changePauses = (change: (pauses: Pause[]) => Pause[], database: PandaDB = db) =>
  database.transaction('rw', database.meta, async () => {
    await database.meta.put({ key: PAUSES, value: change(await loadPauses(database)) });
  });

export const importBackup = (backup: Backup, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.symptoms, database.meta, async () => {
    if (backup.pauses.length) await changePauses((pauses) => mergePauses(pauses, backup.pauses), database);
    await database.logs.bulkPut(backup.logs.map(writeLog));
    await database.symptoms.bulkPut(mergeSymptoms(await database.symptoms.toArray(), backup.symptoms));
  });

/** Escribe unos registros y los deja pendientes de enviar. Va siempre dentro de una transacción. */
async function putLogs(logs: DayLog[], database: PandaDB, updatedAt = Date.now()) {
  await database.logs.bulkPut(logs.map((log) => writeLog({ ...log, updatedAt })));
  await database.outbox.bulkPut(logs.map((log) => ({ date: log.date })));
}

/** Guarda lo anotado. Lo corregido a mano no viene del formulario: se conserva, o pasa a otro día del mismo sangrado. */
export async function saveLog(log: Omit<DayLog, 'updatedAt'>, database: PandaDB = db): Promise<DayLog> {
  const full: DayLog = { ...log, updatedAt: Date.now() };
  await database.transaction('rw', database.logs, database.outbox, async () => {
    await putLogs(carryFix(await database.logs.toArray(), full.date, full), database, full.updatedAt);
  });
  return full;
}

/** Corrige reglas o ciclos sobre lo que haya guardado en este momento, sin tocar nada más. O entra todo, o nada. */
export const correct = (changes: [date: string, change: Fix][], database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    for (const [date, change] of changes) await putLogs(applyFix(await database.logs.toArray(), date, change), database);
  });

/** Un día borrado y, si su corrección pasó a otros, cómo estaban y cómo quedaron. */
export interface Deleted {
  log: DayLog;
  passed: { date: string; was: Fix; now: Fix }[];
}

/** Borra un día y devuelve lo que había, para poder deshacerlo. */
export const deleteLog = (date: string, database: PandaDB = db): Promise<Deleted | undefined> =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const logs = await database.logs.toArray();
    const log = logs.find((l) => l.date === date);
    if (!log) return undefined;
    const changed = carryFix(logs, date);
    await putLogs(changed, database);
    await database.logs.delete(date);
    await database.outbox.delete(date);
    return { log, passed: changed.map((l) => ({ date: l.date, was: fixOf(logs.find((x) => x.date === l.date)!), now: fixOf(l) })) };
  });

/**
 * Devuelve un registro borrado tal como estaba, también su hora, y con él la corrección que pasó a otro día. false si
 * ese día ya tiene otro: ese manda. Lo que se haya corregido después tampoco se pisa.
 */
export const restoreLog = ({ log, passed }: Deleted, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    if (await database.logs.get(log.date)) return false;
    const same = (a: Fix, b: Fix) => a.period === b.period && a.counts === b.counts && `${a.instead}` === `${b.instead}`;
    for (const { date, was, now } of passed) {
      const heir = await database.logs.get(date);
      if (heir && same(fixOf(heir), now)) await putLogs([{ ...heir, ...was }], database);
    }
    const late = log.period && clashes(await database.logs.toArray(), log.date);
    await database.logs.put(writeLog(late ? { ...log, period: undefined, instead: undefined } : log));
    await database.outbox.put({ date: log.date });
    return true;
  });

const MARKED = 'unset-marked';

/** Pone la marca de «sin anotar» a los registros que se guardaron sin ella. Solo hace falta una vez. */
export const markUnset = (database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.meta, async () => {
    if (await database.meta.get(MARKED)) return;
    // Aquí el filtro ve lo guardado de verdad, antes de pasar por readLog.
    await database.logs.filter((l) => !l.flow).modify({ flow: 'none', flowUnset: true } as Partial<StoredLog>);
    await database.meta.put({ key: MARKED, value: 1 });
  });
