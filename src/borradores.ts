// Dónde viven los borradores. Cómo se leen, se mezclan y se comparan está en lib/drafts.ts.
import { onRemote, reload } from './hooks';
import { same, type DayLog } from './lib/cycle';
import { parseDrafts, rebase, sameDraft, undoDraft, withDraft, type Draft } from './lib/drafts';

const DRAFTS_KEY = 'panda-rojo:borradores';

function readDrafts() {
  try {
    return parseDrafts(localStorage.getItem(DRAFTS_KEY));
  } catch {
    return parseDrafts(null);
  }
}

/** Cambios sin guardar por día: sobreviven al cambiar de pestaña o de fecha y al cerrar la app. */
export const drafts = readDrafts();

let stored = true; // lo último escrito aquí llegó al almacenamiento

/** Se pone al día con lo que hayan escrito, guardado o descartado otras ventanas. Dice si cambió algo. */
function syncDrafts(): boolean {
  if (!stored) return false;
  let changed = false;
  let now = drafts;
  try {
    now = parseDrafts(localStorage.getItem(DRAFTS_KEY));
  } catch {
    // Sin almacenamiento no hay nada que compartir.
  }
  for (const date of new Set([...drafts.keys(), ...now.keys()])) {
    const [mine, theirs] = [drafts.get(date), now.get(date)];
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
addEventListener('storage', (e) => (e.key === DRAFTS_KEY || e.key === null) && syncDrafts() && void reload('logs').catch(() => undefined));

export function setDraftFor(date: string, draft?: Draft) {
  if (draft) drafts.set(date, draft);
  else drafts.delete(date);
  try {
    // Se relee antes: otra copia abierta de la app puede tener los suyos.
    const text = withDraft(localStorage.getItem(DRAFTS_KEY), date, draft);
    if (text) localStorage.setItem(DRAFTS_KEY, text);
    else localStorage.removeItem(DRAFTS_KEY);
    stored = true;
  } catch {
    stored = false;
    // Sin almacenamiento, el borrador sigue vivo mientras la app esté abierta.
  }
}

/** Días que se están guardando: hasta terminar no se sabe con qué comparar su borrador. */
export const saving: string[] = [];

/** Los registros cambiaron por debajo, aquí o en otra ventana: cada borrador conserva solo lo que ella cambió. */
export function rebaseDrafts(old: DayLog[], now: DayLog[]) {
  syncDrafts();
  const on = (logs: DayLog[], date: string) => logs.find((l) => l.date === date);
  for (const [date, draft] of [...drafts]) {
    const next = saving.includes(date) ? draft : rebase(draft, on(old, date), on(now, date));
    if (next !== draft) setDraftFor(date, next);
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
    for (const [date, draft] of back) setDraftFor(date, draft);
  };
}

onRemote('logs', rebaseDrafts);
