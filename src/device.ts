// Lo que depende del navegador: protección del historial y salida de la copia. Las reglas están en lib/care.ts.
import { db } from './db';
import { refresh } from './hooks';
import { makeBackup } from './lib/backup';
import { copied, parseCare, shouldAsk, type Care } from './lib/care';
import { todayISO } from './lib/dates';

const CARE_KEY = 'panda-rojo:cuidado';

function readCare(): Care {
  try {
    return parseCare(localStorage.getItem(CARE_KEY));
  } catch {
    return {};
  }
}

let care = readCare();

export const getCare = () => care;

export function setCare(next: Care) {
  care = next;
  try {
    localStorage.setItem(CARE_KEY, JSON.stringify(care));
  } catch {
    // Sin almacenamiento, vale mientras la app esté abierta.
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
  if (!shouldAsk(care, today)) return;
  setCare({ ...care, asked: today });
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
      // El sistema no admite este archivo: se descarga.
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

/** Hace la copia y devuelve lo que hay que decir. */
export async function makeCopy(): Promise<string> {
  try {
    const backup = makeBackup(await db.logs.toArray(), await db.symptoms.toArray());
    const today = todayISO();
    const file = new File([JSON.stringify(backup, null, 2)], `panda-rojo-${today}.json`, { type: 'application/json' });
    if (!(await send(file))) return 'No se ha hecho ninguna copia. Puedes hacerla cuando quieras.';
    setCare(copied(care, today));
    return 'Copia hecha. Guárdala donde solo tú la veas.';
  } catch {
    return 'No se pudo hacer la copia. Tus datos siguen aquí: prueba otra vez.';
  }
}
