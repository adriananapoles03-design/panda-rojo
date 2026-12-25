import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toDraft, type Draft } from './lib/drafts';
import type { DayLog } from './lib/cycle';

const KEY = 'panda-rojo:borradores';
const DAY = '2026-05-01';
const draft = (extra: Partial<Draft>): Draft => ({ ...toDraft(undefined), ...extra });
const log = (extra: Partial<DayLog>): DayLog => ({ date: DAY, symptoms: [], updatedAt: 1, ...extra });

/** Una ventana recién abierta, con lo que haya en el almacenamiento, que comparte con las demás. */
async function open() {
  vi.resetModules();
  return import('./borradores');
}

describe('borradores entre ventanas', () => {
  let store: Map<string, string>;
  /** Lo que escribe otra ventana. */
  const elsewhere = (drafts: Record<string, Draft>) => store.set(KEY, JSON.stringify(drafts));
  const stored = () => JSON.parse(store.get(KEY) ?? '{}');

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('BroadcastChannel', class { addEventListener() {} });
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
  });

  it('al cambiar un registro, parte de lo que otra ventana dejó escrito', async () => {
    elsewhere({ [DAY]: draft({ notes: 'me duele' }) });
    const mine = await open();
    elsewhere({ [DAY]: draft({ notes: 'me duele mucho', pain: 7 }) });
    mine.rebaseDrafts([], [log({ flow: 'some' })]);
    expect(mine.drafts.get(DAY)).toMatchObject({ flow: 'some', notes: 'me duele mucho', pain: 7 });
    expect(stored()[DAY]).toMatchObject({ notes: 'me duele mucho', pain: 7 });
  });

  it('también con un borrador que esta ventana no conocía', async () => {
    const mine = await open();
    elsewhere({ [DAY]: draft({ notes: 'cansada' }) });
    mine.rebaseDrafts([], [log({ flow: 'some' })]);
    expect(stored()[DAY]).toMatchObject({ flow: 'light', flowSome: true, notes: 'cansada' });
  });

  it('cambiar un campo no borra lo que otra ventana escribió en los demás', async () => {
    const mine = await open();
    mine.setDraftFor(DAY, draft({ pain: 3 }));
    elsewhere({ [DAY]: draft({ pain: 3, notes: 'escrito fuera' }) });
    mine.setDraftFor(DAY, { ...mine.latestDraft(DAY)!, pain: 4 });
    expect(stored()[DAY]).toMatchObject({ pain: 4, notes: 'escrito fuera' });
  });

  it('lo que otra ventana guardó o descartó deja de estar pendiente; sin cambios, es el mismo objeto', async () => {
    const mine = await open();
    const own = draft({ pain: 3 });
    mine.setDraftFor(DAY, own);
    expect(mine.latestDraft(DAY)).toBe(own);
    store.clear();
    expect(mine.latestDraft(DAY)).toBeUndefined();
  });

  it('si no se pudo guardar, lo escrito aquí no se pierde', async () => {
    const mine = await open();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('lleno'); }, removeItem: () => undefined });
    mine.setDraftFor(DAY, draft({ notes: 'aquí' }));
    expect(mine.latestDraft(DAY)?.notes).toBe('aquí');
  });

  const full = log({ flow: 'heavy', pain: 8, energy: 1, symptoms: [{ id: 's-1', severity: 3 }], medication: ['Naproxeno'], notes: 'Nota importante' });

  it('el que nació sin haber leído el día se une a lo guardado al abrir, sin perder nada', async () => {
    const blind = await open();
    blind.setDraftFor(DAY, draft({ mood: 2, notes: 'Cansada' }), [toDraft(undefined)]);
    const mine = await open();
    mine.rebaseDrafts([full], [full]);
    expect(mine.drafts.get(DAY)).toEqual({ ...toDraft(full), mood: 2, notes: 'Nota importante\nCansada' });
    // Y al abrir otra vez, ya parte de ahí.
    const text = store.get(KEY);
    (await open()).rebaseDrafts([full], [full]);
    expect(store.get(KEY)).toBe(text);
  });

  it('lo que quitó a propósito sigue quitado al abrir de nuevo', async () => {
    const own = draft({ flow: 'light' });
    (await open()).setDraftFor(DAY, own, [toDraft(full)]);
    const mine = await open();
    mine.rebaseDrafts([full], [full]);
    expect(mine.drafts.get(DAY)).toEqual(own);
  });

  it('uno de una versión anterior, que no dice de dónde partía, se queda como está', async () => {
    elsewhere({ [DAY]: draft({ flow: 'light' }) });
    const mine = await open();
    mine.rebaseDrafts([full], [full]);
    expect(mine.drafts.get(DAY)).toEqual(draft({ flow: 'light' }));
    // Desde ahora sí se sabe.
    expect(mine.bases.get(DAY)).toEqual([toDraft(full)]);
  });

  it('si el día cambió con la app cerrada, conserva solo lo que ella cambió', async () => {
    (await open()).setDraftFor(DAY, draft({ pain: 2, energy: 4 }), [draft({ pain: 2 })]);
    const mine = await open();
    const now = log({ pain: 6, notes: 'de otra ventana' });
    mine.rebaseDrafts([now], [now]);
    expect(mine.drafts.get(DAY)).toEqual(draft({ pain: 6, energy: 4, notes: 'de otra ventana' }));
  });

  it('importar y deshacer devuelve el borrador, aunque la copia trajera lo mismo que ella iba a guardar', async () => {
    const mine = await open();
    const own = { ...toDraft(log({ pain: 2 })), pain: 5 };
    mine.setDraftFor(DAY, own);
    const [before, after] = [[log({ pain: 2 })], [log({ pain: 5, updatedAt: 2 })]];
    const undo = mine.importDrafts(before, after);
    expect(mine.drafts.has(DAY)).toBe(false);
    undo(after, before);
    expect(mine.drafts.get(DAY)).toEqual(own);
    expect(stored()[DAY]).toMatchObject({ pain: 5 });
  });

  it('al importar y deshacer, la otra ventana recarga sin recolocar los borradores, que ya lo están', async () => {
    const ports: ((e: { data: unknown }) => void)[][] = [];
    vi.stubGlobal('BroadcastChannel', class {
      mine: (typeof ports)[number] = [];
      constructor() { ports.push(this.mine); }
      addEventListener(_: string, f: (typeof ports)[number][number]) { this.mine.push(f); }
      postMessage(data: unknown) { for (const p of ports) if (p !== this.mine) p.forEach((f) => f({ data })); }
    });
    vi.doMock('preact/hooks', () => ({ useState: (f: () => unknown) => [f(), () => undefined], useEffect: (f: () => void) => f() }));
    try {
      let saved = [log({ pain: 2 })];
      const window = async () => {
        const drafts = await open();
        const hooks = await import('./hooks');
        hooks.useAsync('logs', async () => saved, []);
        await hooks.reload('logs');
        return { ...drafts, ...hooks };
      };
      const [mine, other] = [await window(), await window()];
      const own = { ...toDraft(saved[0]), pain: 5 };
      mine.setDraftFor(DAY, own);
      const [before, after] = [saved, [log({ pain: 5, updatedAt: 2 })]];
      const undo = mine.importDrafts(before, after);
      const change = async (logs: DayLog[]) => {
        saved = logs;
        await mine.refresh('logs', true);
        await new Promise((ok) => setTimeout(ok));
      };
      await change(after);
      undo(after, before);
      await change(before);
      expect(stored()[DAY]).toMatchObject({ pain: 5 });
      expect(other.latestDraft(DAY)).toEqual(own);
    } finally {
      vi.doUnmock('preact/hooks');
    }
  });
});
