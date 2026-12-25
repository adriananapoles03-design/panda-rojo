import 'fake-indexeddb/auto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import type { DayLog } from './lib/cycle';
import { draftToLog, sameDraft, toDraft, type Draft } from './lib/drafts';

const DAY = '2026-05-01';
const OTHER = '2026-05-02';
const KEY = 'panda-rojo:borradores';
const day = (extra: Partial<Draft>): Draft => ({ ...toDraft(undefined), ...extra });
const rest = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));

/** Lo que comparten las ventanas, y cómo se porta la base. */
const store = new Map<string, string>();
const world = { ports: [] as ((data: unknown) => void)[][], storage: [] as ((e: { key: string }) => void)[], slow: () => 0, failRead: false, failWrite: false };
let paint: (logs: DayLog[]) => void;
type Window_ = Awaited<ReturnType<typeof open>>;
let first: Window_ | undefined;

/** Una ventana con Hoy abierto: lo que se ve sale de donde sale en la pantalla. */
async function open(date = DAY) {
  vi.resetModules();
  const win = { date, draft: day({}), logs: [] as DayLog[] };
  paint = (logs) => app.look(logs);
  const [drafts, database, hooks, dia, turns] = [await import('./borradores'), await import('./db'), await import('./hooks'), await import('./dia'), await import('./lib/turns')];
  const { db } = database;
  const inside = () => !!Dexie.currentTransaction;
  // Lenta o rota solo desde fuera: dentro de una transacción ya está en marcha.
  const transaction = db.transaction.bind(db) as (...a: unknown[]) => Promise<unknown>;
  db.transaction = (async (...a: unknown[]) => {
    if (inside()) return transaction(...a);
    await rest(world.slow());
    if (world.failWrite) throw new Error('no se pudo escribir');
    return transaction(...a);
  }) as never;
  const app = Object.assign(win, {
    look(logs: DayLog[]) {
      win.logs = logs;
      win.draft = drafts.drafts.get(win.date) ?? toDraft(logs.find((l) => l.date === win.date));
    },
    go(to: string) {
      win.date = to;
      app.look(win.logs);
    },
    set: <K extends keyof Draft>(key: K, value: Draft[K]) => void (win.draft = dia.write(win.date, win.draft, key, value)),
    save: () => dia.saveDay(win.date, drafts.latestDraft(win.date) ?? win.draft),
    remove() {
      const gone = dia.removeDay(win.date, win.draft);
      win.draft = day({});
      return gone;
    },
    discard() {
      const [was, back] = dia.discard(win.date, win.draft);
      win.draft = was;
      return back;
    },
    dirty: () => !sameDraft(win.draft, dia.inQueue(win.date) ?? toDraft(win.logs.find((l) => l.date === win.date))),
    idle: () => turns.inTurn(async () => undefined),
    drafts, db, dia, hooks, turns,
  });
  const logs = await db.logs.toArray();
  hooks.prime('logs', logs);
  drafts.rebaseDrafts(logs, logs, true);
  app.look(logs);
  hooks.useAsync('logs', async () => {
    if (world.failRead) throw new Error('no se pudo leer');
    return db.logs.toArray();
  }, []);
  first ??= app;
  return app;
}

const saved = async (win: Window_, date = DAY) => win.db.logs.get(date);
const put = async (extra: Partial<Draft>, date = DAY) => {
  const { createDb, saveLog } = await import('./db');
  const db = createDb();
  await saveLog(draftToLog(date, day(extra))!, db);
  db.close();
};

// Cada ventana pinta lo suyo: el pintor se fija al abrirla.
vi.mock('preact/hooks', () => ({ useState: (f: () => unknown) => { const mine = paint; return [f(), (v: () => DayLog[]) => mine(v())]; }, useEffect: (f: () => void) => f() }));
vi.mock('./lib/insist', async (real) => ({ insist: async (read: () => Promise<unknown>) => (await real<typeof import('./lib/insist')>()).insist(read, [1, 2, 3]) }));

beforeEach(async () => {
  store.clear();
  Object.assign(world, { ports: [], storage: [], slow: () => 0, failRead: false, failWrite: false });
  vi.stubGlobal('document', { addEventListener: () => undefined });
  vi.stubGlobal('addEventListener', (_: string, f: (e: { key: string }) => void) => world.storage.push(f));
  const tell = () => { for (const f of world.storage) setTimeout(() => f({ key: KEY })); };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (store.get(k) !== v) (store.set(k, v), tell()); },
    removeItem: (k: string) => { if (store.delete(k)) tell(); },
  });
  vi.stubGlobal('BroadcastChannel', class {
    mine: ((data: unknown) => void)[] = [];
    constructor() { world.ports.push(this.mine); }
    addEventListener(_: string, f: (e: { data: unknown }) => void) { this.mine.push((data) => f({ data })); }
    postMessage(data: unknown) { for (const p of world.ports) if (p !== this.mine) p.forEach((f) => setTimeout(() => f(data))); }
  });
  const { createDb } = await import('./db');
  const db = createDb();
  await db.logs.clear();
  await db.outbox.clear();
  db.close();
});
afterAll(() => vi.unstubAllGlobals());

describe('guardados que se solapan', () => {
  it('volver a como estaba antes de que acabe el primero también se guarda', async () => {
    await put({ pain: 8, notes: 'nota' });
    const win = await open();
    world.slow = () => 20;
    win.set('pain', 3);
    const one = win.save();
    win.set('pain', 8);
    expect(win.dirty()).toBe(true);
    const two = win.save();
    expect(win.dirty()).toBe(false); // responde al toque
    await Promise.all([one, two]);
    expect(await saved(win)).toMatchObject({ pain: 8, notes: 'nota' });
    expect(win.draft).toMatchObject({ pain: 8 });
    expect(store.size).toBe(0);
  });

  it('si el primero falla, el segundo lleva lo de los dos', async () => {
    await put({ pain: 8 });
    const win = await open();
    win.set('pain', 3);
    world.failWrite = true;
    const one = win.save().catch(() => 'mal');
    win.set('mood', 2);
    const two = win.save();
    await one.then((r) => { expect(r).toBe('mal'); });
    world.failWrite = false;
    await two.catch(() => undefined);
    await win.save();
    expect(await saved(win)).toMatchObject({ pain: 3, mood: 2 });
  });

  it('un guardado que falla deja lo escrito como estaba, pendiente', async () => {
    await put({ pain: 8 });
    const win = await open();
    win.set('pain', 3);
    world.failWrite = true;
    await expect(win.save()).rejects.toThrow();
    expect(win.dirty()).toBe(true);
    expect((await open()).draft).toMatchObject({ pain: 3 });
  });

  it('guarda lo que veía al pulsar, aunque se vaya a otro día y siga allí', async () => {
    const win = await open();
    world.slow = () => 20;
    win.set('pain', 3);
    const one = win.save();
    win.set('mood', 1);
    const two = win.save();
    win.go(OTHER);
    win.set('pain', 9);
    const three = win.save();
    await Promise.all([one, two, three]);
    expect(await saved(win)).toMatchObject({ pain: 3, mood: 1 });
    expect(await saved(win, OTHER)).toMatchObject({ pain: 9 });
    expect((await saved(win, OTHER))!.mood).toBeUndefined();
  });

  it('borrar y deshacer van detrás de lo que pidió antes', async () => {
    await put({ pain: 8, notes: 'nota' });
    const win = await open();
    world.slow = () => 10;
    win.set('pain', 3);
    void win.save();
    const [log] = await win.remove();
    expect(log).toMatchObject({ pain: 3, notes: 'nota' });
    expect(await saved(win)).toBeUndefined();
    const back = win.dia.restoreDay(log!);
    win.set('mood', 4); // escribe sin esperar
    const last = win.save();
    expect(await back).toBe(true);
    await last;
    expect(await saved(win)).toMatchObject({ pain: 3, notes: 'nota', mood: 4 });
    expect(store.size).toBe(0);
  });

  it('lo escrito mientras se borra se queda, y lo borrado no vuelve', async () => {
    await put({ pain: 8, notes: 'nota' });
    const win = await open();
    win.set('energy', 2);
    const gone = win.remove();
    win.set('mood', 4);
    await gone;
    expect(win.draft).toEqual(day({ mood: 4 }));
    await win.save();
    expect(draftToLog(DAY, toDraft(await saved(win)))).toEqual(draftToLog(DAY, day({ mood: 4 })));
  });

  /** Lo que queda en el móvil si la app se cierra justo ahora, llegue o no lo que estaba en marcha. */
  const closed = async (arrives: boolean, work: () => Promise<unknown>) => {
    world.failWrite = !arrives;
    const going = work().catch(() => undefined);
    const text = store.get(KEY);
    await going;
    world.failWrite = false;
    if (text) store.set(KEY, text);
    else store.delete(KEY);
    return open();
  };

  it('un borrado a medias se recuerda al cerrar, llegara o no', async () => {
    for (const arrives of [true, false]) {
      store.clear();
      await put({ pain: 8, notes: 'nota' });
      const win = await open();
      const again = await closed(arrives, () => win.remove());
      expect(again.draft).toEqual(day({}));
      expect(again.dirty()).toBe(!arrives);
    }
  });

  it('deshacer un borrado se ve al momento y, si la app se cierra a medias, el día no se pierde', async () => {
    for (const arrives of [true, false]) {
      store.clear();
      await put({ pain: 8, notes: 'nota' });
      const win = await open();
      win.set('energy', 2);
      const unsaved = win.draft;
      const [log] = await win.remove();
      win.set('mood', 4);
      const again = await closed(arrives, () => {
        const back = win.dia.restoreDay(log!, unsaved);
        expect(win.draft).toEqual(day({ pain: 8, notes: 'nota', energy: 2, mood: 4 }));
        return back;
      });
      expect(again.draft).toEqual(day({ pain: 8, notes: 'nota', energy: 2, mood: 4 }));
      expect(again.dirty()).toBe(true);
      await again.save();
      expect(toDraft(await saved(again))).toMatchObject({ pain: 8, notes: 'nota', energy: 2, mood: 4 });
    }
  });

  it('si no se puede deshacer, queda lo que se veía con lo anotado después', async () => {
    await put({ pain: 8, notes: 'nota' });
    const win = await open();
    const [log] = await win.remove();
    win.set('mood', 4);
    world.failWrite = true;
    const back = win.dia.restoreDay(log!).catch(() => 'mal');
    win.set('energy', 2);
    expect(await back).toBe('mal');
    expect(win.draft).toEqual(day({ mood: 4, energy: 2 }));
    world.failWrite = false;
    expect(await win.dia.restoreDay(log!)).toBe(true);
    expect(win.draft).toEqual(day({ pain: 8, notes: 'nota', mood: 4, energy: 2 }));
  });

  it('si el día ya tiene otro registro, ese manda y lo borrado no deja rastro', async () => {
    await put({ pain: 8, notes: 'nota' });
    const win = await open();
    const [log] = await win.remove();
    await put({ pain: 1, sleepHours: 7 }); // otra ventana
    const other = await open();
    world.slow = () => 30;
    const back = win.dia.restoreDay(log!);
    world.slow = () => 0;
    other.drafts.rebaseDrafts(other.logs, other.logs); // y recoloca el borrador mientras tanto
    expect(await back).toBe(false);
    await win.hooks.reload('logs');
    expect(win.draft).toMatchObject({ pain: 1, sleepHours: 7, notes: '' });
    expect(win.dirty()).toBe(false);
    expect(store.size).toBe(0);
  });

  it('un borrado que falla devuelve lo que se veía, con lo anotado después', async () => {
    await put({ pain: 8, notes: 'nota' });
    const win = await open();
    win.set('energy', 2);
    world.failWrite = true;
    const gone = win.remove().catch(() => 'mal');
    expect(win.draft).toEqual(day({}));
    win.set('mood', 4);
    expect(await gone).toBe('mal');
    expect(win.draft).toMatchObject({ pain: 8, notes: 'nota', energy: 2, mood: 4 });
    expect(await saved(win)).toMatchObject({ pain: 8, notes: 'nota' });
  });

  it('descartar con uno en marcha vuelve a lo que se está guardando, y se puede deshacer', async () => {
    await put({ pain: 8 });
    const win = await open();
    world.slow = () => 10;
    win.set('pain', 3);
    const one = win.save();
    win.set('pain', 8);
    const back = win.discard();
    expect(win.draft.pain).toBe(3);
    await one;
    expect(await saved(win)).toMatchObject({ pain: 3 });
    back();
    expect(win.draft.pain).toBe(8);
    expect(win.dirty()).toBe(true);
    await win.save();
    expect(await saved(win)).toMatchObject({ pain: 8 });
  });

  it('si la app se cierra a medias, al abrirla sigue lo último que veía, llegara o no lo mandado', async () => {
    for (const arrives of [true, false]) {
      store.clear();
      await put({ pain: 8, energy: 1 });
      const win = await open();
      world.failWrite = !arrives;
      win.set('pain', 3);
      win.set('energy', 5);
      const one = win.save().catch(() => undefined);
      win.set('pain', 8);
      const text = store.get(KEY)!; // lo que hay en el móvil al cerrarse
      await one;
      await win.idle();
      world.failWrite = false;
      store.set(KEY, text);
      const again = await open();
      expect(again.draft).toMatchObject({ pain: 8, energy: 5 });
      expect(again.dirty()).toBe(true);
    }
  });

  it('al guardar lo que quedó de un cierre a medias, no sobra ningún borrador', async () => {
    await put({ pain: 8 });
    const win = await open();
    world.failWrite = true;
    win.set('pain', 3);
    const one = win.save().catch(() => undefined);
    const text = store.get(KEY)!;
    await one;
    await win.idle();
    world.failWrite = false;
    store.set(KEY, text);
    const again = await open();
    await again.save();
    expect(await saved(again)).toMatchObject({ pain: 3 });
    expect(store.size).toBe(0);
  });

  it('un cambio del diario entero recoloca lo que hay sin guardar', async () => {
    await put({ pain: 2 });
    const win = await open();
    win.set('mood', 4);
    await win.dia.changeLogs(async () => win.db.logs.put({ ...(await saved(win))!, flow: 'light' }));
    expect(win.draft).toMatchObject({ pain: 2, mood: 4, flow: 'light' });
    await win.save();
    expect(await saved(win)).toMatchObject({ pain: 2, mood: 4, flow: 'light' });
  });
});

describe('historias al azar', () => {
  /** Números al azar que se pueden repetir. */
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const VALUES = {
    pain: [undefined, 0, 3, 8],
    mood: [undefined, 1, 5],
    flow: [undefined, 'none', 'light', 'heavy'],
    notes: ['', 'uno', 'uno\ndos', 'tres'],
    medication: ['', 'A', 'A, B'],
    sleepHours: [undefined, 6, 7.5],
  } as const;
  type Key = keyof typeof VALUES;
  const KEYS = Object.keys(VALUES) as Key[];

  /**
   * El modelo: en cada día, lo que se ve (`seen`) y lo que habrá guardado (`kept`) cuando acabe todo, sin saber nada de colas
   * ni de lecturas. `windows`: con dos, cada una cambia un campo; al pasar a la otra ya acabó lo pedido, pero quizá no ha podido leerlo.
   */
  async function story(seed: number, windows: 1 | 2, trouble: boolean) {
    const r = random(seed);
    const pick = <T,>(all: readonly T[]) => all[Math.floor(r() * all.length)];
    const start = day({ pain: 8, mood: 1, notes: 'uno', medication: 'A' });
    await put(start);
    const wins = [await open()];
    if (windows === 2) wins.push(await open());
    world.slow = () => (r() < 0.5 ? 0 : r() * 12);
    const model = new Map([[DAY, { seen: start, kept: start }], [OTHER, { seen: day({}), kept: day({}) }]]);
    const trace: string[] = [];
    const jobs: Promise<unknown>[] = [];
    let undo: { date: string; back: () => unknown; seen: Draft } | undefined;
    let w = 0;
    for (let i = 0; i < 30; i++) {
      if (windows === 2 && r() < 0.4) {
        await wins[w].idle();
        await rest(15);
        w = 1 - w;
      }
      const win = wins[w];
      const at = model.get(win.date)!;
      const what = r();
      if (trouble) world.failRead = r() < 0.4;
      if (what < 0.5) {
        // Con dos, siempre un valor nuevo: volver al que ve una ventana que no pudo leer no es un cambio suyo, y ahí manda la otra.
        const key = windows === 1 ? pick(KEYS) : (['pain', 'sleepHours'] as const)[w];
        const value = windows === 1 ? pick<unknown>(VALUES[key]) : (i + w) % 11;
        trace.push(`${w} ${win.date} ${key}=${JSON.stringify(value)}`);
        win.set(key, value as never);
        at.seen = { ...at.seen, [key]: value };
        if (undo?.date === win.date) undo = undefined;
      } else if (what < 0.8) {
        if (windows === 2 && !win.dirty()) continue; // Guardar no sale
        trace.push(`${w} ${win.date} guardar`);
        jobs.push(win.save());
        at.kept = at.seen;
        undo = undefined;
      } else if (windows === 1 && what < 0.86) {
        trace.push('descartar');
        undo = { date: win.date, back: win.discard(), seen: at.seen };
        at.seen = at.kept;
      } else if (windows === 1 && what < 0.9) {
        trace.push('borrar');
        const unsaved = win.dirty() ? win.draft : undefined;
        const gone = win.remove();
        jobs.push(gone);
        const was = at.kept;
        if (draftToLog(win.date, was)) {
          const { date } = win;
          undo = { date, seen: at.seen, back: () => { jobs.push(gone.then(([log]) => win.dia.restoreDay(log!, unsaved))); model.get(date)!.kept = was; return gone; } };
        }
        at.seen = at.kept = day({});
      } else if (undo && undo.date === win.date) {
        trace.push('deshacer');
        await undo.back(); // y se ve ya, sin esperar a que el día vuelva
        if (windows === 1) win.look(win.logs);
        at.seen = undo.seen;
        undo = undefined;
      } else if (windows === 1) {
        win.go(win.date === DAY ? OTHER : DAY);
        trace.push('ir a ' + win.date);
      }
      if (r() < 0.4) await rest(r() * 10);
      if (windows === 1) expect(win.draft, `${seed}: ${trace.join(' | ')}`).toEqual(model.get(win.date)!.seen);
    }
    await Promise.all(jobs);
    world.failRead = false;
    for (let k = 0; k < 2; k++) for (const win of wins) {
      await win.idle();
      await win.hooks.reload('logs'); // al volver a la app se lee otra vez
      await rest(15);
      if (windows === 2 && win.dirty()) await win.save();
    }
    for (const [date, { seen, kept }] of model) {
      const want = draftToLog(date, windows === 2 ? seen : kept);
      const got = toDraft(await saved(wins[0], date));
      expect(draftToLog(date, got), `${seed} ${date}: ${trace.join(' | ')}`).toEqual(want);
      if (windows === 1) {
        const left = wins[0].drafts.drafts.get(date) ?? got;
        expect(left, `${seed} pendiente ${date}: ${trace.join(' | ')}`).toEqual(seen);
      }
    }
  }

  const reset = async () => {
    store.clear();
    world.ports.length = world.storage.length = 0;
    await first!.db.logs.clear();
  };
  it('una ventana: queda lo último que mandó guardar, y a la vista lo último que escribió', async () => {
    for (let seed = 1; seed <= 40; seed++) {
      if (first) await reset();
      await story(seed, 1, seed % 2 === 0);
    }
  }, 120_000);

  it('dos ventanas, cada una con su campo: no se pierde nada de ninguna', async () => {
    for (let seed = 1; seed <= 20; seed++) {
      if (first) await reset();
      await story(seed, 2, seed % 2 === 0);
    }
  }, 120_000);
});
