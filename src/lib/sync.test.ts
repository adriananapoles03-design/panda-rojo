import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDb, saveLog } from '../db';
import { syncOnce, type Remote } from './sync';
import type { DayLog } from './cycle';

/** Servidor de mentira en memoria, para probar la lógica sin red. */
function memoryRemote(): Remote & { store: Map<string, DayLog> } {
  const store = new Map<string, DayLog>();
  return {
    store,
    async push(logs) {
      for (const l of logs) store.set(l.date, l);
    },
    async pull(since) {
      return [...store.values()].filter((l) => l.updatedAt > since);
    },
  };
}

describe('syncOnce', () => {
  it('sube lo guardado sin conexión y vacía la cola', async () => {
    const db = createDb('sync-push');
    const remote = memoryRemote();
    await saveLog({ date: '2026-06-01', flow: 'light', symptoms: [] }, db);
    const r = await syncOnce(db, remote);
    expect(r.pushed).toBe(1);
    expect(remote.store.get('2026-06-01')?.flow).toBe('light');
    expect(await db.outbox.count()).toBe(0);
    await db.delete();
  });

  it('sube «sin anotar» con su marca, y al bajarlo sigue sin anotar', async () => {
    const db = createDb('sync-unset');
    const other = createDb('sync-unset-b');
    const remote = memoryRemote();
    await saveLog({ date: '2026-06-01', pain: 3, symptoms: [] }, db);
    await syncOnce(db, remote);
    expect(remote.store.get('2026-06-01')).toMatchObject({ flow: 'none', flowUnset: true });
    await syncOnce(other, remote);
    expect((await other.logs.get('2026-06-01'))?.flow).toBeUndefined();
    await db.delete();
    await other.delete();
  });

  it('baja cambios de otro dispositivo cuando son más recientes', async () => {
    const db = createDb('sync-pull');
    const remote = memoryRemote();
    remote.store.set('2026-06-02', { date: '2026-06-02', flow: 'heavy', symptoms: [], updatedAt: 1000 });
    const r = await syncOnce(db, remote);
    expect(r.pulled).toBe(1);
    expect((await db.logs.get('2026-06-02'))?.flow).toBe('heavy');
    await db.delete();
  });

  it('no pisa un cambio local más nuevo que el del servidor', async () => {
    const db = createDb('sync-conflict');
    const remote = memoryRemote();
    await saveLog({ date: '2026-06-03', flow: 'medium', symptoms: [] }, db);
    const localUpdated = (await db.logs.get('2026-06-03'))!.updatedAt;
    remote.store.set('2026-06-03', { date: '2026-06-03', flow: 'spotting', symptoms: [], updatedAt: localUpdated - 5 });
    await syncOnce(db, remote);
    expect((await db.logs.get('2026-06-03'))?.flow).toBe('medium');
    await db.delete();
  });

  it('usa el cursor para no volver a bajar lo mismo', async () => {
    const db = createDb('sync-cursor');
    const remote = memoryRemote();
    remote.store.set('2026-06-04', { date: '2026-06-04', flow: 'light', symptoms: [], updatedAt: 500 });
    expect((await syncOnce(db, remote)).pulled).toBe(1);
    expect((await syncOnce(db, remote)).pulled).toBe(0);
    await db.delete();
  });
});
