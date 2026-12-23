import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDb, saveLog, seedSymptoms } from './db';

describe('base local', () => {
  it('guarda un registro y lo recupera por fecha', async () => {
    const database = createDb('test-save');
    await saveLog({ date: '2026-05-01', flow: 'light', symptoms: [{ id: 's-1', severity: 2 }] }, database);
    const back = await database.logs.get('2026-05-01');
    expect(back?.flow).toBe('light');
    expect(back?.symptoms).toEqual([{ id: 's-1', severity: 2 }]);
    expect(back?.updatedAt).toBeGreaterThan(0);
    await database.delete();
  });

  it('siembra los síntomas por defecto solo una vez', async () => {
    const database = createDb('test-seed');
    await seedSymptoms(database);
    await seedSymptoms(database);
    expect(await database.symptoms.count()).toBe(8);
    await database.delete();
  });
});
