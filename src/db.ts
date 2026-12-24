// Base local en IndexedDB (Dexie). Todo se guarda en el dispositivo.
import Dexie, { type Table } from 'dexie';
import { readLog, writeLog, type Backup, type StoredLog } from './lib/backup';
import { applyFix, bringBack, carryFix, isPeriodDay, settle, type DayLog, type Fix } from './lib/cycle';
import { draftToLog, toDraft } from './lib/drafts';
import { pastPeriod, type Kept } from './lib/past';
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
    await database.logs.bulkPut(settle(await database.logs.toArray()).map(writeLog));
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

/** Borra un día y devuelve lo que había, para poder deshacerlo. */
export const deleteLog = (date: string, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const logs = await database.logs.toArray();
    await putLogs(carryFix(logs, date), database);
    await database.logs.delete(date);
    await database.outbox.delete(date);
    return logs.find((l) => l.date === date);
  });

/**
 * Devuelve un registro borrado tal como estaba, también su hora, y con él la corrección que pasó a otro día. false si
 * ese día ya tiene otro: ese manda. Lo que se haya corregido después tampoco se pisa.
 */
export const restoreLog = (log: DayLog, database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const logs = await database.logs.toArray();
    if (logs.some((l) => l.date === log.date)) return false;
    const changed = bringBack(logs, log);
    await putLogs(changed.filter((l) => l.date !== log.date), database);
    await putLogs(changed.filter((l) => l.date === log.date), database, log.updatedAt);
    return true;
  });

/** Un registro antes y después de añadir una regla pasada. */
export interface Swap {
  before?: DayLog;
  after: DayLog;
}

/** Añade una regla pasada sobre lo que haya guardado en este momento. Si ya no cabe, no guarda nada ni devuelve nada. */
export const addPast = (start: string, days: number, today: string, database: PandaDB = db): Promise<Swap[] | undefined> =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const logs = await database.logs.toArray();
    const { changed, problem } = pastPeriod(logs, start, days, today);
    if (problem) return;
    await putLogs(changed, database);
    // Se relee: al deshacer se compara con lo que quedó guardado de verdad.
    const saved = await database.logs.bulkGet(changed.map((l) => l.date));
    return saved.map((after) => ({ before: logs.find((l) => l.date === after!.date), after: after! }));
  });

/**
 * Devuelve cada día a como estaba. Si ella cambió otra cosa de un día, solo se quita el sangrado que puso la hoja; si lo
 * detalló, o borró un día que ya existía, manda lo suyo, y se dice qué días son.
 */
export const undoPast = (swaps: Swap[], database: PandaDB = db) =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const kept: Kept[] = [];
    const drop = async (date: string) => {
      await database.logs.delete(date);
      await database.outbox.delete(date);
    };
    for (const { before, after } of swaps) {
      const { date } = after;
      const now = await database.logs.get(date);
      if (JSON.stringify(now) === JSON.stringify(after)) {
        if (before) await putLogs([before], database, before.updatedAt);
        else await drop(date);
      } else if (now?.flow === 'some' && !before?.flow) {
        const { flow, atLeast, ...rest } = now;
        const next = draftToLog(date, toDraft(rest)) ? rest : undefined;
        const changed = carryFix(await database.logs.toArray(), date, next);
        await putLogs(changed.map((l) => (l.date === date ? { ...l, atLeast: undefined } : l)), database);
        if (!next) await drop(date);
      } else if ((now || before) && !before?.flow) kept.push({ date, rule: !!now && isPeriodDay(now) });
    }
    return kept;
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
