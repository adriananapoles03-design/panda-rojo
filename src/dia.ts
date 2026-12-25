// Lo que ella hace con un día: escribir, descartar, guardar, borrar y deshacer. La pantalla responde al momento; la base va
// detrás, en el mismo orden. Hoy solo lo muestra.
import { bases, latestDraft, queue, rebaseDrafts, setDraftFor } from './borradores';
import { andLogs, deleteLog, restoreLog, saveDraft } from './db';
import { latest, prime, publish, reload } from './hooks';
import type { DayLog } from './lib/cycle';
import { mergeDraft, rebaseOn, sameDraft, toDraft, type Draft } from './lib/drafts';
import { inTurn } from './lib/turns';

const EMPTY = toDraft(undefined);
const logsNow = () => latest<DayLog[]>('logs') ?? [];
const on = (logs: DayLog[], date: string) => toDraft(logs.find((l) => l.date === date));

/** Lo último que mandó guardar de un día, si aún no ha terminado. */
export const inQueue = (date: string): Draft | undefined => queue.filter((q) => q.date === date).pop()?.sent;

/** El día sin contar lo que falta por guardar: lo que hay, o lo que habrá en cuanto termine lo pedido. */
const settled = (date: string) => inQueue(date) ?? on(logsNow(), date);

/** Pone el borrador de un día, o lo quita si no cambia nada. Con algo pedido, aquí o en otra ventana, se queda: aún no se sabe qué habrá. */
const keep = (date: string, draft: Draft, day: Draft, from?: Draft[]) =>
  setDraftFor(date, queue.some((q) => q.date === date) || (from && from.length > 1) || !sameDraft(draft, day) ? draft : undefined, from);

/**
 * De qué parte lo que ella haga ahora. Sin borrador, de lo que tiene a la vista (`shown`): si otra ventana ya guardó o descartó
 * lo que aquí aún se ve, no se toma por un cambio suyo.
 */
const start = (date: string, shown: Draft): Draft[] => (latestDraft(date) ? (bases.get(date) ?? [on(logsNow(), date)]) : [shown]);

/** Cambia un campo de lo que se ve y devuelve cómo queda el día. */
export function write<K extends keyof Draft>(date: string, shown: Draft, key: K, value: Draft[K]): Draft {
  const next = { ...(latestDraft(date) ?? shown), [key]: value };
  const from = start(date, shown);
  // Con lo que partía, y no con lo que se ve: esta ventana puede no haber leído lo último.
  keep(date, next, from[0], from);
  return next;
}

/** Descarta lo escrito. Devuelve cómo queda el día y cómo recuperarlo sin perder lo anotado después. */
export function discard(date: string, shown: Draft): [Draft, () => void] {
  const was = settled(date);
  keep(date, was, was);
  return [
    was,
    () => {
      const day = settled(date);
      const back = rebaseOn(shown, [was], day);
      keep(date, mergeDraft(back, latestDraft(date) ?? day, day), day, bases.get(date) ?? [on(logsNow(), date)]);
      prime('logs', [...logsNow()]);
    },
  ];
}

interface Change<T> {
  /** Cómo queda el registro si sale bien. */
  sent: Draft;
  /** Lo que se veía al pedirlo, si no es lo mismo. */
  shown?: Draft;
  /** Lo que se ve desde ya, si lleva además algo sin guardar. */
  now?: Draft;
  make: (from: Draft[]) => Promise<T>;
  /** Si no se puede, cómo queda lo que haya escrito hasta entonces. */
  back?: (left: Draft) => Draft;
  /** Justo antes de pintarlo. */
  ready?: () => void;
}

/**
 * Cambia un día cuando acabe lo que pidió antes. Lo que se guarda es lo que se ve ahora, aunque mientras espera cambie de
 * día o de pestaña. Hasta entonces va en el borrador: si se cierra la app, no se pierde.
 */
function change<T>(date: string, { sent, shown = sent, now = sent, make, back, ready }: Change<T>): Promise<[T, DayLog[]]> {
  const mine = { date, sent, from: start(date, shown) };
  queue.push(mine);
  // Lo que escriba a partir de aquí cambia respecto a esto, llegue a guardarse o no.
  setDraftFor(date, now, [...mine.from, sent]);
  return inTurn(async () => {
    let done: [T, DayLog[]];
    /** Quita de una lista de partida lo que se acaba de resolver: si llegó, también lo anterior. */
    const without = (from: Draft[], arrived: boolean) => {
      const at = from.findIndex((f, i) => i > 0 && sameDraft(f, sent));
      return at < 0 ? from : arrived ? from.slice(at) : from.filter((_, i) => i !== at);
    };
    const others = () => queue.filter((q) => q.date === date);
    try {
      done = await andLogs(() => make(mine.from));
    } catch (err) {
      queue.splice(queue.indexOf(mine), 1);
      others().forEach((q) => (q.from = without(q.from, false)));
      const left = latestDraft(date);
      // Lo que devuelve `back` parte de lo que había al pedirlo, aunque otra ventana haya recolocado el borrador entretanto.
      if (left && back) keep(date, back(left), on(logsNow(), date), [...mine.from, ...others().map((q) => q.sent)]);
      else if (left) keep(date, left, on(logsNow(), date), without(bases.get(date) ?? [on(logsNow(), date)], false));
      prime('logs', [...logsNow()]);
      void reload('logs');
      throw err;
    }
    queue.splice(queue.indexOf(mine), 1);
    // Ya se sabe que llegó: lo pedido y lo escrito después parten de aquí.
    others().forEach((q) => (q.from = without(q.from, true)));
    const day = on(done[1], date);
    const left = latestDraft(date);
    const from = without(bases.get(date) ?? [sent], true);
    if (left) keep(date, rebaseOn(left, from, day), day, [day, ...from.slice(1).filter((f) => others().length > 0 || !sameDraft(f, day))]);
    ready?.();
    publish('logs', done[1]);
    return done;
  });
}

export const saveDay = (date: string, sent: Draft, ready?: () => void) => change(date, { sent, make: (from) => saveDraft(date, sent, from), ready });

/** Borra el día, que se ve vacío desde ya. Si no se puede, vuelve lo que se veía (`shown`) con lo anotado después. */
export const removeDay = (date: string, shown: Draft, ready?: () => void) =>
  change(date, { sent: EMPTY, shown, make: () => deleteLog(date), back: (left) => rebaseOn(left, [EMPTY], shown), ready });

/**
 * Devuelve un día borrado, con los cambios sin guardar que tuviera y lo anotado después. Se ve desde ya. false si ya tiene
 * otro registro: ese manda.
 */
export function restoreDay(log: DayLog, unsaved?: Draft): Promise<boolean> {
  const { date } = log;
  const sent = toDraft(log);
  const shown = latestDraft(date) ?? on(logsNow(), date);
  const now = mergeDraft(unsaved ?? sent, shown, EMPTY);
  let taken = false;
  const make = async () => {
    taken = !(await restoreLog(log));
    if (taken) throw new Error('Ese día ya tiene otro registro');
  };
  const turn = change(date, { sent, shown, now, make, back: (left) => rebaseOn(left, [now], shown) });
  prime('logs', [...logsNow()]);
  return turn.then(
    () => true,
    (err) => {
      if (taken) return false;
      throw err;
    },
  );
}

/** Cambia el diario entero (una regla pasada, una corrección) cuando acabe lo anterior, y coloca los borradores antes de pintarlo. */
export const changeLogs = <T>(make: () => Promise<T>): Promise<[T, DayLog[]]> =>
  inTurn(async () => {
    const done = await andLogs(make);
    rebaseDrafts(logsNow(), done[1]);
    publish('logs', done[1]);
    return done;
  });
