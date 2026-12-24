// Dónde viven los borradores. Cómo se leen, se mezclan y se comparan está en lib/drafts.ts.
import { onRemote } from './hooks';
import type { DayLog } from './lib/cycle';
import { parseDrafts, rebase, withDraft, type Draft } from './lib/drafts';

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

export function setDraftFor(date: string, draft?: Draft) {
  if (draft) drafts.set(date, draft);
  else drafts.delete(date);
  try {
    // Se relee antes: otra copia abierta de la app puede tener los suyos.
    const text = withDraft(localStorage.getItem(DRAFTS_KEY), date, draft);
    if (text) localStorage.setItem(DRAFTS_KEY, text);
    else localStorage.removeItem(DRAFTS_KEY);
  } catch {
    // Sin almacenamiento, el borrador sigue vivo mientras la app esté abierta.
  }
}

/** Días que se están guardando: hasta terminar no se sabe con qué comparar su borrador. */
export const saving: string[] = [];

/** Los registros cambiaron por debajo, aquí o en otra ventana: cada borrador conserva solo lo que ella cambió. */
export function rebaseDrafts(old: DayLog[], now: DayLog[]) {
  const on = (logs: DayLog[], date: string) => logs.find((l) => l.date === date);
  for (const [date, draft] of [...drafts]) {
    const next = saving.includes(date) ? draft : rebase(draft, on(old, date), on(now, date));
    if (next !== draft) setDraftFor(date, next);
  }
}

onRemote('logs', rebaseDrafts);
