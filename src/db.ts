// Base local en IndexedDB (Dexie). Todo se guarda en el dispositivo.
import Dexie, { type Table } from 'dexie';
import { readLog, writeLog, type Backup, type StoredLog } from './lib/backup';
import { applyFix, bringBack, carryFix, isPeriodDay, same, type DayLog, type Fix } from './lib/cycle';
import { draftToLog, rebaseOn, toDraft, type Draft } from './lib/drafts';
import { mergeCopy, undoLogs, undoPauses, undoSymptoms, type Merge } from './lib/merge';
import { pastPeriod, type Kept } from './lib/past';
import { readPauses, type Pause } from './lib/pause';
import { addByName, DEFAULT_SYMPTOMS, nameKey, restoreList, type Symptom } from './lib/symptoms';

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

// Si un intento de abrirla falla, Dexie no vuelve a probar: así, lo siguiente que se lea o se guarde prueba otra vez.
db.on('close', () => setTimeout(() => db.hasFailed() && db.close({ disableAutoOpen: false })));

/** Carga los síntomas por defecto la primera vez. Los ocultos cuentan: quitarlos todos es una elección. */
export async function seedSymptoms(database: PandaDB = db): Promise<void> {
  if ((await database.symptoms.count()) === 0) {
    await database.symptoms.bulkAdd(DEFAULT_SYMPTOMS);
  }
}

/** Deja de ofrecer un síntoma, y los que se llamen igual, sin borrarlos. Devuelve cómo estaba, para poder deshacerlo. */
export const hideSymptom = (id: string, database: PandaDB = db) =>
  database.transaction('rw', database.symptoms, async () => {
    const before = await database.symptoms.get(id);
    if (before) await database.symptoms.filter((s) => nameKey(s.name) === nameKey(before.name)).modify({ hidden: true });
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

/** Todo lo que puede tocar una importación, tal como está guardado. */
async function snapshot(database: PandaDB) {
  const [logs, symptoms, pauses, outbox] = await Promise.all([database.logs.toArray(), database.symptoms.toArray(), database.meta.get(PAUSES), database.outbox.toArray()]);
  return { logs, symptoms, pauses, outbox };
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>;

/** Lo que hizo una importación, para contarlo y para deshacerlo. */
export interface Imported {
  merge: Merge;
  before: Snapshot;
  after: Snapshot;
}

/** Mezcla una copia con lo que haya guardado en este momento (ver `mergeCopy`). O entra todo, o nada. */
export const importBackup = (backup: Backup, database: PandaDB = db, own = false): Promise<Imported> =>
  database.transaction('rw', database.logs, database.symptoms, database.meta, database.outbox, async () => {
    const before = await snapshot(database);
    const merge = mergeCopy({ ...before, pauses: readPauses(before.pauses?.value) }, backup, Date.now(), own);
    await database.logs.bulkPut(merge.logs.map(writeLog));
    if (merge.listed) await database.symptoms.bulkPut(merge.symptoms);
    if (merge.paused) await database.meta.put({ key: PAUSES, value: merge.pauses });
    return { merge, before, after: await snapshot(database) };
  });

/**
 * Deja la base como estaba antes de importar, salvo lo que ella haya cambiado después. Devuelve en qué días, y
 * si en una pausa, se respetó algo. `drafted`: síntomas de los borradores, que no pueden perder su nombre.
 */
export const undoImport = ({ before, after }: Imported, drafted: string[], database: PandaDB = db): Promise<{ days: string[]; pause: boolean }> =>
  database.transaction('rw', database.logs, database.symptoms, database.meta, database.outbox, async () => {
    const now = await snapshot(database);
    const { logs, kept } = undoLogs(before.logs, after.logs, now.logs);
    const back = logs.filter((l) => before.logs.includes(l));
    const gone = now.logs.filter((l) => !logs.some((n) => n.date === l.date)).map((l) => l.date);
    await database.logs.bulkDelete(gone);
    await database.logs.bulkPut(back.map(writeLog));
    // Lo que ya estaba pendiente de enviar lo sigue estando; lo demás de esos días, no.
    await database.outbox.bulkDelete([...gone, ...back.map((l) => l.date)].filter((d) => !before.outbox.some((o) => o.date === d)));
    await putLogs(logs.filter((l) => !before.logs.includes(l) && !now.logs.includes(l)), database);

    const symptoms = undoSymptoms(before.symptoms, after.symptoms, now.symptoms, [...drafted, ...logs.flatMap((l) => l.symptoms.map((s) => s.id))]);
    await database.symptoms.bulkDelete(now.symptoms.filter((s) => !symptoms.some((k) => k.id === s.id)).map((s) => s.id));
    await database.symptoms.bulkPut(symptoms);

    if (same(before.pauses, after.pauses)) return { days: kept, pause: false };
    const was = readPauses(before.pauses?.value);
    const { pauses, kept: pause } = undoPauses(readPauses(now.pauses?.value), was, readPauses(after.pauses?.value));
    if (!same(pauses, was)) await changePauses(() => pauses, database);
    else if (before.pauses) await database.meta.put(before.pauses);
    else await database.meta.delete(PAUSES);
    return { days: kept, pause };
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

/**
 * Guarda un borrador que partía de `from`. Si el día cambió sin que esta ventana lo supiera, solo entra lo que ella cambió,
 * como cuando otra ventana avisa. Si así no queda nada anotado, el día se borra, y se devuelve en `gone` para poder deshacerlo.
 */
export const saveDraft = (date: string, draft: Draft, from: Draft[], database: PandaDB = db): Promise<{ log?: DayLog; gone?: DayLog }> =>
  database.transaction('rw', database.logs, database.outbox, async () => {
    const log = draftToLog(date, rebaseOn(draft, from, toDraft(await database.logs.get(date))));
    return log ? { log: await saveLog(log, database) } : { gone: await deleteLog(date, database) };
  });

/** Hace un cambio en el diario y devuelve también cómo queda, leído a la vez: no hace falta otra lectura, que podría fallar. */
export const andLogs = <T>(change: () => Promise<T>, database: PandaDB = db): Promise<[T, DayLog[]]> =>
  database.transaction('rw', database.logs, database.outbox, async () => [await change(), await database.logs.toArray()]);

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
