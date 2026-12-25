// Dónde viven los borradores. Cómo se leen, se mezclan y se comparan está en lib/drafts.ts.
import { db } from './db';
import { onRemote, reload } from './hooks';
import { same, type DayLog } from './lib/cycle';
import { parseBases, parseDrafts, rebaseOn, sameDraft, toDraft, undoDraft, withDraft, type Draft } from './lib/drafts';

const DRAFTS_KEY = 'panda-rojo:borradores';

function read() {
  try {
    return localStorage.getItem(DRAFTS_KEY);
  } catch {
    return null;
  }
}

/** Cambios sin guardar por día: sobreviven al cambiar de pestaña o de fecha y al cerrar la app. */
export const drafts = parseDrafts(read());

/** De qué partía cada borrador (ver `rebaseOn`): así se sabe qué cambió ella, aunque el día cambie o no se hubiera podido leer. */
export const bases = parseBases(read());

let stored = true; // lo último escrito aquí llegó al almacenamiento

/** Se pone al día con lo que hayan escrito, guardado o descartado otras ventanas. Dice si cambió algo. */
function syncDrafts(): boolean {
  if (!stored) return false;
  let changed = false;
  let now = drafts;
  let from = bases;
  try {
    const text = localStorage.getItem(DRAFTS_KEY);
    now = parseDrafts(text);
    from = parseBases(text);
  } catch {
    // Sin almacenamiento no hay nada que compartir.
  }
  for (const date of new Set([...drafts.keys(), ...now.keys()])) {
    const [mine, theirs, base] = [drafts.get(date), now.get(date), from.get(date)];
    if (base) bases.set(date, base);
    else bases.delete(date);
    if (mine === theirs || (mine && theirs && sameDraft(mine, theirs))) continue;
    if (theirs) drafts.set(date, theirs);
    else drafts.delete(date);
    changed = true;
  }
  return changed;
}

/** El borrador de un día, también si lo último lo escribió otra ventana. */
export function latestDraft(date: string): Draft | undefined {
  syncDrafts();
  return drafts.get(date);
}

// Otra ventana escribió: lo que se ve aquí se pone al día, y así ninguna escribe encima de lo que no ha visto.
addEventListener('storage', (e) => (e.key === DRAFTS_KEY || e.key === null) && syncDrafts() && void reload('logs'));

/** `from`: de qué parte el borrador; si no se dice, de lo mismo que antes. */
export function setDraftFor(date: string, draft?: Draft, from?: Draft[]) {
  if (draft) drafts.set(date, draft);
  else drafts.delete(date);
  if (!draft) bases.delete(date);
  else if (from) bases.set(date, from);
  try {
    // Se relee antes: otra copia abierta de la app puede tener los suyos.
    const text = withDraft(localStorage.getItem(DRAFTS_KEY), date, draft, bases.get(date));
    if (text) localStorage.setItem(DRAFTS_KEY, text);
    else localStorage.removeItem(DRAFTS_KEY);
    stored = true;
  } catch {
    stored = false;
    // Sin almacenamiento, el borrador sigue vivo mientras la app esté abierta.
  }
}

/** Lo que ha mandado hacer con un día y aún no ha terminado: lo que se veía al pedirlo (`sent`) y de qué partía. */
export interface Asked {
  date: string;
  sent: Draft;
  from: Draft[];
}

/** En el orden en que lo pidió. Hasta que terminen no se sabe con qué comparar el borrador de ese día. */
export const queue: Asked[] = [];

/**
 * Los registros cambiaron por debajo, aquí o en otra ventana: cada borrador conserva solo lo que ella cambió. `opening`: se
 * acaba de abrir la app, así que no queda nada a medio guardar.
 */
export function rebaseDrafts(old: DayLog[], now: DayLog[], opening = false) {
  syncDrafts();
  const on = (logs: DayLog[], date: string) => toDraft(logs.find((l) => l.date === date));
  for (const [date, draft] of [...drafts]) {
    if (queue.some((q) => q.date === date)) continue;
    const to = on(now, date);
    const from = bases.get(date);
    // El día sigue como lo dejó o como lo mandó guardar, quizá desde otra ventana que aún está en ello.
    if (from?.some((f) => sameDraft(f, to)) && !(opening && sameDraft(draft, to))) continue;
    // Los de versiones anteriores no dicen de qué partían: vale lo que se veía.
    const next = rebaseOn(draft, from ?? [on(old, date)], to);
    setDraftFor(date, sameDraft(next, to) ? undefined : next, [to]);
  }
}

/** Los borradores al importar. Devuelve cómo ponerlos al deshacer, cuando los registros pasan de `now` a `to`: vuelven los de antes, con lo escrito después. */
export function importDrafts(before: DayLog[], after: DayLog[]) {
  syncDrafts();
  const saved = new Map(drafts);
  rebaseDrafts(before, after);
  const left = new Map(drafts);
  const on = (logs: DayLog[], date: string) => logs.find((l) => l.date === date);
  return (now: DayLog[], to: DayLog[]) => {
    syncDrafts();
    const back = [...saved]
      .filter(([date]) => !same(on(before, date), on(after, date)))
      .map(([date, draft]) => [date, undoDraft(draft, left.get(date), drafts.get(date), on(after, date), on(now, date), on(to, date))] as const);
    rebaseDrafts(now, to);
    for (const [date, draft] of back) setDraftFor(date, draft, [toDraft(on(to, date))]);
  };
}

// Se colocan con el diario quieto: con una lectura ya vieja se quitaría algo que otra ventana acaba de dejar bien.
onRemote<DayLog[]>('logs', (old) =>
  db.transaction('r', db.logs, async () => rebaseDrafts(old, await db.logs.toArray())).catch(() => undefined),
);
