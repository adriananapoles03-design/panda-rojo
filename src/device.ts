// Lo que depende del navegador: protección del historial y salida de la copia. Las reglas están en lib/care.ts.
import { drafts } from './borradores';
import { db, loadPauses } from './db';
import { refresh } from './hooks';
import { makeBackup } from './lib/backup';
import { copied, copyText, parseCare, shouldAsk, wrote, type Care } from './lib/care';
import { todayISO } from './lib/dates';
import { pendingDrafts } from './lib/drafts';

const CARE_KEY = 'panda-rojo:cuidado';

/** Sin almacenamiento, lo que se sabe vale mientras la app esté abierta. */
let memory: Care = {};

/** Se lee cada vez: otra copia abierta de la app puede haberlo cambiado. */
export function getCare(): Care {
  try {
    return parseCare(localStorage.getItem(CARE_KEY));
  } catch {
    return memory;
  }
}

/** Cambia lo que haya guardado en este momento, no lo que se leyó antes. */
export function updateCare(change: (care: Care) => Care) {
  const before = getCare();
  memory = change(before);
  if (memory === before) return;
  try {
    localStorage.setItem(CARE_KEY, JSON.stringify(memory));
  } catch {
    // Queda en memoria.
  }
}

/** ¿Ha aceptado el navegador no borrar los datos para hacer sitio? */
export const isProtected = async (): Promise<boolean> => {
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
};

/** Pide protección sin esperar la respuesta ni quejarse si la deniega: Ajustes dice cómo está. */
export async function protect() {
  const today = todayISO();
  if (!shouldAsk(getCare(), today)) return;
  updateCare((care) => ({ ...care, asked: today }));
  try {
    await navigator.storage.persist();
    await refresh('protected');
  } catch {
    // Este navegador no lo ofrece.
  }
}

/** Comparte el archivo si se puede; si no, lo descarga. false si se cerró el menú de compartir. */
async function send(file: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return false;
      // El sistema no admite este archivo, o sigue con otro que no contesta: se descarga.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

/** Hay navegadores en los que compartir no contesta nunca: pasado este tiempo, otro toque empieza de nuevo. */
const STUCK = 3000;
let copying = 0; // cuándo empezó la que está en marcha

/** Lo que hay que decir tras una copia y los días que no van dentro por estar sin guardar. */
export interface Said {
  text: string;
  days?: string[];
}

/** Hace la copia y devuelve lo que hay que decir; nada si ya hay otra en marcha. */
export async function makeCopy(): Promise<Said | undefined> {
  if (copying && performance.now() - copying < STUCK) return;
  const mine = (copying = performance.now());
  const say = (text: string, days?: string[]) => (copying === mine ? { text, days } : undefined); // una abandonada ya no opina
  try {
    const at = Date.now();
    const today = todayISO();
    const logs = await db.logs.toArray();
    // Lo que se está escribiendo no va en la copia: se dice, pero no se guarda por ella.
    const days = pendingDrafts(drafts, logs, today);
    const backup = makeBackup(logs, await db.symptoms.toArray(), await loadPauses(), new Date(at));
    const file = new File([JSON.stringify(backup, null, 2)], `panda-rojo-${today}.json`, { type: 'application/json' });
    if (!(await send(file))) return say('No se ha hecho ninguna copia. Puedes hacerla cuando quieras.');
    updateCare((care) => wrote(copied(care, today, today, days.length ? { at, days } : undefined), backup.exportedAt));
    return say(copyText(days, today), days);
  } catch {
    return say('No se pudo hacer la copia. Tus datos siguen aquí: prueba otra vez.');
  } finally {
    if (copying === mine) copying = 0;
  }
}
