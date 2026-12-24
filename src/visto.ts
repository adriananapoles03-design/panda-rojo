// Lo que se da por visto tiene que haberse visto: con la pantalla apagada o la app detrás de otra, espera.
import { todayISO } from './lib/dates';

/** Llama a `then` en cuanto la página se vea, si sigue siendo `day`. Devuelve cómo dejar de esperar. */
export function whenSeen(day: string, then: () => void): () => void {
  const stop = () => document.removeEventListener('visibilitychange', check);
  const check = () => {
    if (document.hidden) return;
    stop();
    if (todayISO() === day) then();
  };
  document.addEventListener('visibilitychange', check);
  check();
  return stop;
}
