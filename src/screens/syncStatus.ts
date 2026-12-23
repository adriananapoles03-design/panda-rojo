import { db } from '../db';
import { useAsync } from '../hooks';

/** Estado visible de la sincronización: cuántos días esperan para subir. */
export function useOnlineStatusText(): string {
  const [pending] = useAsync(() => db.outbox.count(), 0);
  if (pending === 0) return 'Todo está guardado en este dispositivo y no hay cambios pendientes.';
  return `${pending} día(s) pendientes de subir. Se enviarán cuando haya un servidor configurado.`;
}
