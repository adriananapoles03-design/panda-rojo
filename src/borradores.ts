// Dónde viven los borradores. Cómo se leen, se mezclan y se comparan está en lib/drafts.ts.
import type { DayLog } from './lib/cycle';
import { mergeDraft, parseDrafts, sameDraft, toDraft, withDraft, type Draft } from './lib/drafts';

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

/** El registro cambió por debajo, de `from` a `to`: el borrador conserva solo lo que ella cambió. */
export function rebaseDraft(date: string, from?: DayLog, to?: DayLog) {
  const draft = drafts.get(date);
  if (!draft) return;
  const next = mergeDraft(toDraft(to), draft, toDraft(from));
  setDraftFor(date, sameDraft(next, toDraft(to)) ? undefined : next);
}
