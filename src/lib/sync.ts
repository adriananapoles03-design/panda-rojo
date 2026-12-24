// Sincronización offline first. Subir lo pendiente, bajar lo nuevo, y gana el cambio más reciente.
// El servidor concreto se enchufa como un Remote; aquí no hay red ni cuentas.
import type { PandaDB } from '../db';
import { writeLog } from './backup';
import type { DayLog } from './cycle';

export interface Remote {
  /** Guarda los días enviados. Debe ser idempotente por fecha. */
  push(logs: DayLog[]): Promise<void>;
  /** Devuelve los días con updatedAt mayor que `since`. */
  pull(since: number): Promise<DayLog[]>;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
}

const CURSOR_KEY = 'pulled-until';

export async function getCursor(database: PandaDB): Promise<number> {
  return ((await database.meta.get(CURSOR_KEY))?.value as number) ?? 0;
}

export async function syncOnce(database: PandaDB, remote: Remote): Promise<SyncResult> {
  // 1) Subir lo pendiente con su estado actual.
  const pending = await database.outbox.toArray();
  const toPush: DayLog[] = [];
  for (const item of pending) {
    const log = await database.logs.get(item.date);
    if (log) toPush.push(writeLog(log));
  }
  if (toPush.length) await remote.push(toPush);
  if (pending.length) {
    await database.outbox.bulkDelete(pending.map((p) => p.date));
  }

  // 2) Bajar lo nuevo del servidor y aplicar "gana el más reciente".
  const since = await getCursor(database);
  const incoming = await remote.pull(since);
  let pulled = 0;
  let newest = since;
  for (const remoteLog of incoming) {
    newest = Math.max(newest, remoteLog.updatedAt);
    const local = await database.logs.get(remoteLog.date);
    if (!local || remoteLog.updatedAt > local.updatedAt) {
      await database.logs.put(writeLog(remoteLog));
      pulled++;
    }
  }
  await database.meta.put({ key: CURSOR_KEY, value: newest });
  return { pushed: toPush.length, pulled };
}
