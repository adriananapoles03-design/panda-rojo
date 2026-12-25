import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { addPast, addSymptom, changePauses, correct, createDb, db, deleteLog, hideSymptom, importBackup, loadPauses, restoreLog, restoreSymptom, markUnset, restoreSymptoms, saveDraft, saveLog, seedSymptoms, undoImport, undoPast } from './db';
import { makeBackup, parseBackup } from './lib/backup';
import { overview, type DayLog } from './lib/cycle';
import { toDraft } from './lib/drafts';
import { changePause, endPause, startPause } from './lib/pause';
import { DEFAULT_SYMPTOMS, symptomsFor } from './lib/symptoms';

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

  it('guardar un borrador no pisa lo que otra ventana guardó sin que esta lo supiera', async () => {
    const database = createDb('test-draft');
    const from = toDraft(await saveLog({ date: '2026-05-01', flow: 'light', pain: 2, symptoms: [] }, database));
    // Sin cambios por debajo, entra tal cual, también lo que quitó.
    expect((await saveDraft('2026-05-01', { ...from, pain: undefined, mood: 3 }, [from], database)).log).toMatchObject({ flow: 'light', pain: undefined, mood: 3 });
    // Esta seguía viendo lo de antes.
    await saveDraft('2026-05-01', { ...from, energy: 4 }, [from], database);
    const back = await database.logs.get('2026-05-01');
    expect(back).toMatchObject({ flow: 'light', mood: 3, energy: 4 });
    expect(back!.pain).toBeUndefined();
    await database.delete();
  });

  it('un día vaciado se borra; si guarda algo que ella no ha visto, solo se quita lo que veía', async () => {
    const database = createDb('test-draft-empty');
    const from = toDraft(await saveLog({ date: '2026-05-01', pain: 2, symptoms: [] }, database));
    await saveLog({ date: '2026-05-01', pain: 2, symptoms: [], notes: 'nueva' }, database);
    expect((await saveDraft('2026-05-01', toDraft(undefined), [from], database)).log).toMatchObject({ pain: undefined, notes: 'nueva' });
    const now = await database.logs.get('2026-05-01');
    expect(await saveDraft('2026-05-01', toDraft(undefined), [toDraft(now)], database)).toEqual({ gone: now });
    expect(await database.logs.count()).toBe(0);
    expect(await database.outbox.count()).toBe(0);
    await database.delete();
  });

  it('si al unir no queda nada, el día se borra y se puede recuperar', async () => {
    const database = createDb('test-draft-nothing');
    const from = toDraft(await saveLog({ date: '2026-05-01', pain: 2, mood: 3, symptoms: [] }, database));
    const other = await saveLog({ date: '2026-05-01', mood: 3, symptoms: [] }, database); // otra ventana quitó el dolor
    // Ella quita el ánimo, y no ha tocado el dolor que aún ve.
    const { gone } = await saveDraft('2026-05-01', { ...from, mood: undefined }, [from], database);
    expect(gone).toMatchObject({ mood: 3, updatedAt: other.updatedAt });
    expect(await database.logs.count()).toBe(0);
    expect(await restoreLog(gone!, database)).toBe(true);
    await database.delete();
  });

  it('si la base no se pudo abrir, el siguiente intento vuelve a probar', async () => {
    const broken = vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new DOMException('no', 'InvalidStateError'); });
    await expect(db.logs.toArray()).rejects.toThrow();
    broken.mockRestore();
    await new Promise((ok) => setTimeout(ok, 10));
    expect(await db.logs.toArray()).toEqual([]);
    await db.delete();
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
    expect(symptomsFor(all, []).map((s) => s.name)).toContain('Migraña');
    expect(all).toHaveLength(9);
    expect(symptomsFor(all, [symptom.id]).map((s) => s.name)).toContain('Migraña');
    await database.delete();
  });

  it('borrar un día y deshacerlo devuelve el registro exacto', async () => {
    const database = createDb('test-delete');
    await saveLog({ date: '2026-05-01', pain: 0, symptoms: [{ id: 's-1', severity: 2 }], medication: ['Té'], notes: 'x' }, database);
    const before = await database.logs.toArray();
    expect(before[0].flow).toBeUndefined();
    const gone = await deleteLog('2026-05-01', database);
    expect(await database.logs.count()).toBe(0);
    expect(await database.outbox.count()).toBe(0);
    await restoreLog(gone!, database);
    expect(await database.logs.toArray()).toEqual(before);
    expect(await database.outbox.count()).toBe(1);
    expect(await deleteLog('2020-01-01', database)).toBeUndefined();
    await database.delete();
  });

  it('deshacer que se quitó un síntoma lo deja como estaba', async () => {
    const database = createDb('test-undo-symptom');
    await seedSymptoms(database);
    const before = await database.symptoms.toArray();
    const removed = await hideSymptom('s-2', database);
    expect((await database.symptoms.get('s-2'))?.hidden).toBe(true);
    await restoreSymptom(removed!, database);
    expect(await database.symptoms.toArray()).toEqual(before);
    await database.delete();
  });

  it('una copia nueva que pasó por la versión publicada recupera lo que estaba sin anotar', async () => {
    const database = createDb('test-flag');
    // Así lo deja en la base la versión publicada al importarla.
    await database.logs.put({ date: '2026-05-01', flow: 'none', flowUnset: true, symptoms: [], updatedAt: 1 } as never);
    expect((await database.logs.toArray())[0].flow).toBeUndefined();
    await database.delete();
  });

  it('deshacer no pisa lo que se guardó o importó después de borrar', async () => {
    const database = createDb('test-undo-late');
    const old = await saveLog({ date: '2026-05-01', flow: 'medium', symptoms: [], notes: 'viejo' }, database);
    const newer = { date: '2026-05-01', flow: 'light' as const, symptoms: [], notes: 'nuevo' };

    await deleteLog(old.date, database);
    await saveLog(newer, database);
    expect(await restoreLog(old, database)).toBe(false);
    expect((await database.logs.get(old.date))?.notes).toBe('nuevo');

    await deleteLog(old.date, database);
    await importBackup(makeBackup([{ ...newer, notes: 'importado', updatedAt: 1 }], []), database);
    expect(await restoreLog(old, database)).toBe(false);
    expect((await database.logs.get(old.date))?.notes).toBe('importado');

    await deleteLog(old.date, database);
    expect(await restoreLog(old, database)).toBe(true);
    expect(await database.logs.get(old.date)).toEqual(old);
    await database.delete();
  });

  /** Lo que hay de verdad en la base, sin el filtro de lectura: así lo ve la versión publicada. */
  const raw = async (database: ReturnType<typeof createDb>) => {
    const out: unknown[] = [];
    await database.logs.toCollection().filter((l) => !!out.push({ ...l })).count();
    return out;
  };
  const unset = { date: '2026-05-01', pain: 3, symptoms: [], updatedAt: 1 };
  const marked = { ...unset, flow: 'none', flowUnset: true };

  it('lo que está sin anotar se guarda como la copia: la versión publicada tomaría un hueco por sangrado', async () => {
    const database = createDb('test-raw');
    const { updatedAt, ...log } = unset;
    const saved = await saveLog(log, database);
    expect(saved.flow).toBeUndefined();
    expect(await raw(database)).toEqual([{ ...marked, updatedAt: saved.updatedAt }]);
    await deleteLog(unset.date, database);
    await restoreLog(unset, database);
    expect(await raw(database)).toEqual([marked]);
    await deleteLog(unset.date, database);
    await importBackup({ ...makeBackup([], []), logs: [unset] }, database);
    expect(await raw(database)).toEqual([marked]);
    expect(await database.logs.toArray()).toEqual([unset]);
    expect(updatedAt).toBe(1);
    await database.delete();
  });

  it('marca los registros que se guardaron sin sangrado y no toca los demás', async () => {
    const database = createDb('test-mark');
    const none = { ...unset, date: '2026-05-02', flow: 'none' as const };
    await database.logs.bulkPut([unset, none]);
    await markUnset(database);
    expect(await raw(database)).toEqual([marked, none]);
    await database.delete();
  });

  it('corregir solo toca la corrección, aunque otra ventana guarde el día a la vez, y guardar no la borra', async () => {
    const database = createDb('test-fix');
    const day = { date: '2026-05-01', flow: 'light' as const, symptoms: [] };
    await saveLog(day, database);
    await Promise.all([correct([[day.date, { period: false }]], database), saveLog({ ...day, pain: 4 }, database)]);
    expect(await database.logs.get(day.date)).toMatchObject({ flow: 'light', pain: 4, period: false });
    await saveLog({ ...day, notes: 'algo' }, database);
    expect(await database.logs.get(day.date)).toMatchObject({ notes: 'algo', period: false });
    // Sin sangrado ya no hay nada que corregir.
    await saveLog({ ...day, flow: 'none' }, database);
    expect((await database.logs.get(day.date))?.period).toBeUndefined();
    await correct([['2020-01-01', { period: true }]], database);
    expect(await database.logs.count()).toBe(1);
    await database.delete();
  });

  it('borrar y deshacer conserva la corrección', async () => {
    const database = createDb('test-fix-undo');
    await saveLog({ date: '2026-05-01', flow: 'light', symptoms: [] }, database);
    await correct([['2026-05-01', { period: false }]], database);
    const gone = await deleteLog('2026-05-01', database);
    await restoreLog(gone!, database);
    expect((await database.logs.get('2026-05-01'))?.period).toBe(false);
    await database.delete();
  });

  const three = ['2026-05-01', '2026-05-02', '2026-05-03'];
  const denied = async (database: ReturnType<typeof createDb>) => (await database.logs.toArray()).filter((l) => l.period === false).map((l) => l.date);

  it('al borrar el día corregido, la respuesta pasa al siguiente; deshacer revierte las dos cosas', async () => {
    const database = createDb('test-carry');
    for (const date of three) await saveLog({ date, flow: 'light', symptoms: [] }, database);
    await correct([['2026-05-01', { period: false }]], database);
    const gone = await deleteLog('2026-05-01', database);
    expect(await denied(database)).toEqual(['2026-05-02']);
    // Lo anotado después en ese día sigue.
    await saveLog({ date: '2026-05-02', flow: 'heavy', symptoms: [], notes: 'nuevo' }, database);
    expect(await restoreLog(gone!, database)).toBe(true);
    expect(await denied(database)).toEqual(['2026-05-01']);
    expect(await database.logs.get('2026-05-02')).toMatchObject({ flow: 'heavy', notes: 'nuevo' });

    await saveLog({ date: '2026-05-01', flow: 'none', symptoms: [] }, database);
    expect(await denied(database)).toEqual(['2026-05-02']);
    await database.delete();
  });

  it('deshacer no pisa una respuesta más nueva', async () => {
    const database = createDb('test-carry-late');
    for (const date of three) await saveLog({ date, flow: 'light', symptoms: [] }, database);
    await correct([['2026-05-01', { period: false }]], database);
    const gone = await deleteLog('2026-05-01', database);
    await correct([['2026-05-02', { period: true }]], database);
    await restoreLog(gone!, database);
    expect((await database.logs.get('2026-05-02'))?.period).toBe(true);
    // Una regla elegida después, a menos de 10 días, manda sobre la que se devuelve.
    await correct([['2026-05-01', { period: true }]], database);
    const old = await deleteLog('2026-05-01', database);
    await correct([['2026-05-03', { period: true }]], database);
    await restoreLog(old!, database);
    expect((await database.logs.toArray()).filter((l) => l.period).map((l) => l.date)).toEqual(['2026-05-03']);
    await database.delete();
  });

  it('deshacer no deja la respuesta repetida aunque pasara a un tercer día', async () => {
    const database = createDb('test-carry-far');
    for (const date of three) await saveLog({ date, flow: 'light', symptoms: [] }, database);
    await correct([['2026-05-01', { period: false }]], database);
    const gone = await deleteLog('2026-05-01', database);
    await saveLog({ date: '2026-05-02', flow: 'none', symptoms: [] }, database);
    expect(await denied(database)).toEqual(['2026-05-03']);
    await restoreLog(gone!, database);
    expect(await denied(database)).toEqual(['2026-05-01']);
    await database.delete();
  });

  it('importar no deja dos reglas elegidas a menos de 10 días', async () => {
    const database = createDb('test-import-near');
    for (const date of three) await saveLog({ date, flow: 'light', symptoms: [] }, database);
    await correct([['2026-05-03', { period: true }]], database);
    const old = { date: '2026-04-29', flow: 'light' as const, symptoms: [], updatedAt: 1, period: true };
    await importBackup(makeBackup([old], []), database);
    const logs = await database.logs.toArray();
    expect(logs.filter((l) => l.period).map((l) => l.date)).toEqual(['2026-05-03']);
    expect(logs.find((l) => l.period)?.instead).toEqual(['2026-04-29']);
    await database.delete();
  });

  it('varias correcciones entran juntas o no entra ninguna', async () => {
    const database = createDb('test-together');
    for (const date of three) await saveLog({ date, flow: 'light', symptoms: [] }, database);
    const bad = (() => 0) as never; // no se puede guardar
    await expect(correct([['2026-05-01', { counts: false }], ['2026-05-02', { counts: bad }]], database)).rejects.toThrow();
    expect((await database.logs.toArray()).some((l) => l.counts !== undefined)).toBe(false);
    await database.delete();
  });

  it('las pausas se guardan junto a los demás datos, sin cambiar la versión de la base', async () => {
    const database = createDb('test-pauses');
    expect(await loadPauses(database)).toEqual([]);
    await Promise.all([changePauses((p) => startPause(p, '2026-05-01'), database), changePauses((p) => startPause(p, '2026-05-02'), database)]);
    expect(await loadPauses(database)).toEqual([{ from: '2026-05-01' }]);
    expect(database.verno).toBe(2); // la versión publicada abre la misma base
    await importBackup(makeBackup([], [], [{ from: '2026-04-01', to: '2026-04-09' }, { from: '2026-05-01', to: '2026-05-09' }]), database);
    expect(await loadPauses(database)).toEqual([{ from: '2026-04-01', to: '2026-04-09' }, { from: '2026-05-01' }]);
    await database.delete();
  });
});

describe('añadir una regla pasada', () => {
  const TODAY = '2026-05-30';
  const all = async (database: ReturnType<typeof createDb>) => (await database.logs.toArray()).map(({ date, flow }) => [date, flow]);

  it('se guarda como la entiende la versión publicada y queda pendiente de enviar', async () => {
    const database = createDb('test-past');
    await addPast('2026-05-01', 2, TODAY, database);
    const raw: unknown[] = [];
    await database.logs.toCollection().filter((l) => !!raw.push({ ...l })).count();
    expect(raw).toMatchObject([{ date: '2026-05-01', flow: 'light', flowSome: true }, { date: '2026-05-02', flow: 'light', flowSome: true }]);
    expect(await all(database)).toEqual([['2026-05-01', 'some'], ['2026-05-02', 'some']]);
    expect(await database.outbox.count()).toBe(2);
    await database.delete();
  });

  it('deshacer devuelve exactamente lo que había', async () => {
    const database = createDb('test-past-undo');
    await saveLog({ date: '2026-05-02', pain: 6, symptoms: [], notes: 'x' }, database);
    await saveLog({ date: '2026-05-03', flow: 'none', symptoms: [] }, database);
    const before = await database.logs.toArray();
    const swaps = await addPast('2026-05-01', 4, TODAY, database);
    expect(await all(database)).toEqual([['2026-05-01', 'some'], ['2026-05-02', 'some'], ['2026-05-03', 'none'], ['2026-05-04', 'some']]);
    expect((await database.logs.get('2026-05-02'))).toMatchObject({ pain: 6, notes: 'x' });
    expect(await undoPast(swaps!, database)).toEqual([]);
    expect(await database.logs.toArray()).toEqual(before);
    expect(await database.outbox.count()).toBe(2);
    await database.delete();
  });

  it('deshacer no pisa lo que cambió después, tampoco si ese día se borró', async () => {
    const database = createDb('test-past-late');
    await saveLog({ date: '2026-05-03', pain: 2, symptoms: [] }, database);
    const swaps = await addPast('2026-05-01', 4, TODAY, database);
    await saveLog({ date: '2026-05-02', flow: 'heavy', symptoms: [] }, database);
    await deleteLog('2026-05-03', database);
    await deleteLog('2026-05-04', database);
    expect(await undoPast(swaps!, database)).toEqual([{ date: '2026-05-02', rule: true }, { date: '2026-05-03', rule: false }]);
    expect(await all(database)).toEqual([['2026-05-02', 'heavy']]);
    await database.delete();
  });

  it('si solo cambió otra cosa de un día, deshacer quita el sangrado y deja lo demás', async () => {
    const database = createDb('test-past-note');
    await saveLog({ date: '2026-05-03', pain: 2, symptoms: [] }, database);
    const swaps = await addPast('2026-05-01', 4, TODAY, database);
    const save = async (date: string, extra: object) => saveLog({ ...(await database.logs.get(date))!, ...extra }, database);
    await save('2026-05-01', { notes: 'cansada' });
    await save('2026-05-02', {}); // guardado otra vez, igual
    await save('2026-05-03', { pain: 7 });
    expect(await undoPast(swaps!, database)).toEqual([]);
    const left = await database.logs.toArray();
    expect(left.map(({ date, flow, pain, notes }) => ({ date, flow, pain, notes }))).toEqual([
      { date: '2026-05-01', flow: undefined, pain: undefined, notes: 'cansada' },
      { date: '2026-05-03', flow: undefined, pain: 7, notes: undefined },
    ]);
    expect(overview(left, [], TODAY).cycles).toEqual([]);
    await database.delete();
  });

  it('una corrección hecha después pasa al día que sigue siendo de regla', async () => {
    const database = createDb('test-past-carry');
    const swaps = await addPast('2026-05-01', 2, TODAY, database);
    await correct([['2026-05-01', { counts: false }]], database);
    await saveLog({ date: '2026-05-02', flow: 'heavy', symptoms: [] }, database);
    expect(await undoPast(swaps!, database)).toEqual([{ date: '2026-05-02', rule: true }]);
    expect(await database.logs.toArray()).toMatchObject([{ date: '2026-05-02', flow: 'heavy', counts: false }]);
    await database.delete();
  });

  it('si parte un ciclo confirmado, deshacer devuelve también la confirmación', async () => {
    const database = createDb('test-past-split');
    for (const date of ['2026-01-05', '2026-05-20']) await saveLog({ date, flow: 'medium', symptoms: [] }, database);
    await correct([['2026-01-05', { counts: true }]], database);
    const said = async () => overview(await database.logs.toArray(), [], TODAY).cycles.map((c) => c.said);
    const swaps = await addPast('2026-03-10', 3, TODAY, database);
    expect(await said()).toEqual([undefined, undefined, undefined]);
    expect(await undoPast(swaps!, database)).toEqual([]);
    expect(await said()).toEqual([true, undefined]);
    await database.delete();
  });

  it('si parte uno que no contaba por si faltaba esa regla, vuelve a contar, y deshacer lo deja como estaba', async () => {
    const database = createDb('test-past-gap');
    for (const date of ['2026-01-05', '2026-03-02']) await saveLog({ date, flow: 'medium', symptoms: [] }, database);
    await correct([['2026-01-05', { counts: false, gap: true }]], database);
    const cycles = async () => overview(await database.logs.toArray(), [], TODAY).cycles.map((c) => [c.length, c.counts]);
    expect((await cycles())[0]).toEqual([56, false]);
    const swaps = await addPast('2026-02-02', 3, TODAY, database);
    expect((await cycles()).slice(0, 2)).toEqual([[28, true], [28, true]]);
    expect(await undoPast(swaps!, database)).toEqual([]);
    expect(await database.logs.get('2026-01-05')).toMatchObject({ counts: false, gap: true });
    await database.delete();
  });

  it('borrar la única regla de en medio y deshacer deja igual lo que se dijo del ciclo anterior', async () => {
    for (const said of [{ counts: true }, { counts: false, gap: true }]) {
      const database = createDb(`test-undo-${said.counts}`);
      for (const date of ['2026-01-05', '2026-03-06', '2026-04-03']) await saveLog({ date, flow: 'medium', symptoms: [] }, database);
      await correct([['2026-01-05', said]], database);
      const seen = async () => ({ logs: (await database.logs.toArray()).map(({ updatedAt, ...l }) => l), cycles: overview(await database.logs.toArray(), [], TODAY).cycles });
      const before = await seen();
      expect(before.cycles[0]).toMatchObject({ length: 60, said: said.counts });
      expect(await restoreLog((await deleteLog('2026-03-06', database))!, database)).toBe(true);
      expect(await seen()).toEqual(before);
      await database.delete();
    }
  });

  it('si entretanto otra ventana anotó algo que choca, no guarda nada', async () => {
    const database = createDb('test-past-clash');
    await saveLog({ date: '2026-05-08', flow: 'light', symptoms: [] }, database);
    expect(await addPast('2026-05-01', 3, TODAY, database)).toBeUndefined();
    expect(await database.logs.count()).toBe(1);
    await database.delete();
  });
});

describe('importar y deshacer', () => {
  // Pasa por el archivo, como en la app.
  const through = (...all: Parameters<typeof makeBackup>) => parseBackup(JSON.stringify(makeBackup(...all)));
  const copyOf = (logs: DayLog[]) => through(logs, [...DEFAULT_SYMPTOMS, { id: 'c-9', name: 'Mareo', order: 8 }], [{ from: '2026-01-01', to: '2026-02-01' }]);
  const old = { date: '2026-05-01', flow: 'some' as const, symptoms: [], updatedAt: 1 };
  const dump = async (database: ReturnType<typeof createDb>) => Promise.all(database.tables.map((t) => t.toArray()));
  const filled = async (name: string) => {
    const database = createDb(name);
    await seedSymptoms(database);
    await saveLog({ date: '2026-05-01', pain: 3, symptoms: [] }, database);
    await database.logs.put({ date: '2026-05-02', flow: 'light', period: true, symptoms: [], updatedAt: 5 });
    return database;
  };

  it('lo más nuevo de aquí se queda, entra lo que falta y deshacer deja la base exactamente igual', async () => {
    const database = await filled('test-import-undo');
    const before = await dump(database);
    const done = await importBackup(copyOf([old, { ...old, date: '2026-05-02', updatedAt: 9 }, { ...old, date: '2026-05-04', period: true, updatedAt: 9 }]), database);
    expect(done.merge).toMatchObject({ added: 1, completed: 1, replaced: 1, kept: 0, paused: 1 });
    expect(await database.logs.get('2026-05-01')).toMatchObject({ pain: 3, flow: 'some' });
    expect(await database.logs.count()).toBe(3);
    expect(await loadPauses(database)).toHaveLength(1);
    expect(await database.symptoms.count()).toBe(9);
    expect(await undoImport(done, [], database)).toEqual({ days: [], pause: false });
    expect(await dump(database)).toEqual(before);
    await database.delete();
  });

  it('si algo falla a medias, al importar o al deshacer, todo sigue como estaba', async () => {
    const database = await filled('test-import-fail');
    const before = await dump(database);
    const copy = copyOf([{ ...old, date: '2026-05-07' }]);
    const bad = { ...copy, symptoms: [...copy.symptoms, { id: 'c-10', name: (() => 0) as never, order: 9 }] };
    await expect(importBackup(bad, database)).rejects.toThrow();
    expect(await dump(database)).toEqual(before);
    const done = await importBackup(copy, database);
    const after = await dump(database);
    const broken = { ...done, before: { ...done.before, pauses: { key: 'pauses', value: () => 0 } } };
    await expect(undoImport(broken, [], database)).rejects.toThrow();
    expect(await dump(database)).toEqual(after);
    await database.delete();
  });

  it('deshacer respeta lo que cambió después: un día, una pausa y un síntoma ya usado', async () => {
    const database = await filled('test-import-late');
    const done = await importBackup(copyOf([{ ...old, date: '2026-05-07' }, { ...old, date: '2026-05-08' }]), database);
    await saveLog({ ...(await database.logs.get('2026-05-07'))!, symptoms: [{ id: 'c-9', severity: 1 }] }, database);
    await saveLog({ date: '2026-05-20', pain: 1, symptoms: [] }, database);
    await changePauses((p) => startPause(p, '2026-05-21'), database);
    expect(await undoImport(done, [], database)).toEqual({ days: ['2026-05-07'], pause: false });
    expect((await database.logs.toArray()).map((l) => [l.date, l.flow])).toEqual([['2026-05-01', undefined], ['2026-05-02', 'light'], ['2026-05-07', undefined], ['2026-05-20', undefined]]);
    expect(await loadPauses(database)).toEqual([{ from: '2026-05-21' }]);
    expect(await database.symptoms.get('c-9')).toMatchObject({ name: 'Mareo', hidden: true });
    expect((await database.outbox.toArray()).map((o) => o.date)).toEqual(['2026-05-01', '2026-05-07', '2026-05-20']);
    await database.delete();
  });

  it('deshacer quita la pausa que trajo la copia aunque ella la terminara, y la base queda igual', async () => {
    const database = await filled('test-import-pause');
    const before = await dump(database);
    const copy = makeBackup([], [], [{ from: '2026-03-01' }]);
    const done = await importBackup(copy, database);
    await changePauses((p) => endPause(p, '2026-05-30'), database);
    expect(await undoImport(done, [], database)).toEqual({ days: [], pause: false });
    expect(await dump(database)).toEqual(before);
    const again = await importBackup(copy, database);
    await changePauses((p) => changePause(p, { reason: 'embarazo' }, '2026-05-30'), database);
    expect(await undoImport(again, [], database)).toEqual({ days: [], pause: true });
    expect(await loadPauses(database)).toEqual([{ from: '2026-03-01', reason: 'embarazo' }]);
    await database.delete();
  });

  it('un día de los dos sitios se completa, la copia pasa por el archivo y deshacer deja la base exactamente igual', async () => {
    const database = await filled('test-import-fill');
    await database.logs.put({ date: '2026-05-03', flow: 'heavy', notes: 'nota importante', medication: ['hierro'], symptoms: [{ id: 's-1', severity: 3 }], updatedAt: 5 });
    const before = await dump(database);
    const copy = copyOf([{ date: '2026-05-01', flow: 'some', atLeast: true, symptoms: [], updatedAt: 1 }, { date: '2026-05-03', pain: 4, notes: 'otra', symptoms: [], updatedAt: 9 }]);
    const done = await importBackup(copy, database);
    expect(done.merge).toMatchObject({ completed: 2, replaced: 0, kept: 0 });
    expect(await database.logs.get('2026-05-01')).toMatchObject({ flow: 'some', atLeast: true, pain: 3 });
    expect(await database.logs.get('2026-05-03')).toMatchObject({ flow: 'heavy', pain: 4, notes: 'otra\nnota importante', medication: ['hierro'], symptoms: [{ id: 's-1', severity: 3 }], updatedAt: 9 });
    const now = await dump(database);
    expect((await importBackup(copy, database)).merge.changes).toBe(false);
    expect(await dump(database)).toEqual(now);
    expect(await undoImport(done, [], database)).toEqual({ days: [], pause: false });
    expect(await dump(database)).toEqual(before);
    await database.delete();
  });

  it('quitar un síntoma repetido en la lista los quita todos', async () => {
    const database = createDb('test-twins');
    await database.symptoms.bulkAdd([{ id: 'c-1', name: 'Migraña', order: 0 }, { id: 'c-2', name: 'migrana', order: 1 }, { id: 'c-3', name: 'Mareo', order: 2 }]);
    const before = await hideSymptom('c-1', database);
    expect(symptomsFor(await database.symptoms.toArray(), []).map((s) => s.name)).toEqual(['Mareo']);
    await restoreSymptom(before!, database);
    expect(symptomsFor(await database.symptoms.toArray(), []).map((s) => s.name)).toEqual(['Migraña', 'Mareo']);
    await database.delete();
  });

  it('una copia que no cambia nada no escribe nada', async () => {
    const database = await filled('test-import-same');
    const before = await dump(database);
    const done = await importBackup(through(await database.logs.toArray(), await database.symptoms.toArray()), database);
    expect(done.merge.changes).toBe(false);
    expect(await dump(database)).toEqual(before);
    await database.delete();
  });
});
