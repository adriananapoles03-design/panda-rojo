import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addSymptom, createDb, hideSymptom, importBackup, restoreSymptoms, saveLog, seedSymptoms } from './db';
import { makeBackup } from './lib/backup';
import { symptomsFor } from './lib/symptoms';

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

  it('no vuelve a sembrar si todos están ocultos', async () => {
    const database = createDb('test-hidden');
    await seedSymptoms(database);
    for (const s of await database.symptoms.toArray()) await hideSymptom(s.id, database);
    await seedSymptoms(database);
    const all = await database.symptoms.toArray();
    expect(all).toHaveLength(8);
    expect(symptomsFor(all, [])).toEqual([]);
    await database.delete();
  });

  it('quitar, volver a añadir y restaurar no pierden ningún síntoma', async () => {
    const database = createDb('test-add');
    await seedSymptoms(database);
    // Dos toques seguidos en «Añadir» no duplican.
    const twice = await Promise.all([addSymptom('Migraña', database), addSymptom('migraña', database)]);
    expect(twice.map((r) => r.result)).toEqual(['new', 'same']);
    const { id } = twice[0].symptom;
    await hideSymptom(id, database);
    expect((await addSymptom('MIGRAÑA', database)).symptom).toMatchObject({ id, hidden: false });
    await restoreSymptoms(database);
    expect(await database.symptoms.count()).toBe(9);
    expect(await database.symptoms.get(id)).toMatchObject({ name: 'Migraña', hidden: true });
    await database.delete();
  });

  it('importar una copia no deja sin nombre los síntomas de este dispositivo', async () => {
    const database = createDb('test-import');
    await seedSymptoms(database);
    const { symptom } = await addSymptom('Migraña', database);
    await saveLog({ date: '2026-05-01', flow: 'none', symptoms: [{ id: symptom.id, severity: 1 }] }, database);
    const log = { date: '2026-04-01', flow: 'light' as const, symptoms: [], updatedAt: 1 };
    await importBackup(makeBackup([log], [{ id: 's-1', name: 'Cólicos', order: 0 }]), database);
    const all = await database.symptoms.toArray();
    expect(await database.logs.count()).toBe(2);
    expect(symptomsFor(all, []).map((s) => s.name)).toEqual(['Cólicos']);
    expect(symptomsFor(all, [symptom.id]).map((s) => s.name)).toContain('Migraña');
    await database.delete();
  });
});
