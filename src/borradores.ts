// Dónde viven los borradores. Cómo se leen, se mezclan y se comparan está en lib/drafts.ts.
import { onRemote, reload } from './hooks';
import { same, type DayLog } from './lib/cycle';
import { parseDrafts, rebaseOn, sameDraft, toDraft, undoDraft, withDraft, type Draft } from './lib/drafts';

const DRAFTS_KEY = 'panda-rojo:borradores';

function readDrafts(part?: 'from') {
  try {
    return parseDrafts(localStorage.getItem(DRAFTS_KEY), part);
  } catch {
    return parseDrafts(null);
  }
}

/** Cambios sin guardar por día: sobreviven al cambiar de pestaña o de fecha y al cerrar la app. */
export const drafts = readDrafts();

/** Cómo estaba cada día al empezar su borrador: así se sabe qué cambió ella, aunque el día cambie o no se hubiera podido leer. */
export const bases = readDrafts('from');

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
    from = parseDrafts(text, 'from');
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

/** `from`: el día del que parte el borrador; si no se dice, el mismo que antes. */
export function setDraftFor(date: string, draft?: Draft, from?: Draft) {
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

/** Días que se están guardando: hasta terminar no se sabe con qué comparar su borrador. */
export const saving: string[] = [];

/** Los registros cambiaron por debajo, aquí o en otra ventana: cada borrador conserva solo lo que ella cambió. */
export function rebaseDrafts(old: DayLog[], now: DayLog[]) {
  syncDrafts();
  const on = (logs: DayLog[], date: string) => logs.find((l) => l.date === date);
  for (const [date, draft] of [...drafts]) {
    if (saving.includes(date)) continue;
    const to = toDraft(on(now, date));
    // Los de versiones anteriores no dicen de qué partían: vale lo que se veía.
    const next = rebaseOn(draft, bases.get(date) ?? toDraft(on(old, date)), to);
    if (next !== draft || !bases.has(date)) setDraftFor(date, next, to);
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
    for (const [date, draft] of back) setDraftFor(date, draft, toDraft(on(to, date)));
  };
}

onRemote('logs', rebaseDrafts);
