// Aviso breve con «Deshacer» si se puede. Uno solo para toda la app: sobrevive al cambiar de pestaña.
// En Hoy va dentro de la franja de Guardar; en las demás pantallas flota al pie y se puede cerrar.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SLOW_TEXT, useSlow } from '../hooks';
import { Signo } from './Signo';

interface Notice {
  text: string;
  /** Si no pudo deshacerse del todo, devuelve lo que hay que decir. */
  undo?: () => Promise<string | void>;
  /** Si el botón no deshace, lo que dice. */
  label?: string;
  /** Dónde sigue el foco cuando el aviso se va; si no, en el título. */
  back?: () => HTMLElement | undefined;
  /** Para retirarlo si lo que se podía deshacer ya no viene a cuento. */
  tag?: string;
  /** Pestaña en la que no caduca: el tiempo empieza al salir de ella. */
  stays?: string;
}

const LASTS = 8000;
/** Con teclado o lector, mientras el foco siga en «Deshacer». */
const LASTS_HELD = 30_000;

let current: Notice | undefined;
let shownAt = 0;
let since = 0; // desde cuándo corre el tiempo
let paused = false; // en Hoy, con cambios sin guardar, o en la pestaña de `stays`
let timer: number | undefined;
let fresh = false; // aún no ha recibido el foco
const views = new Set<() => void>();

// Un toque da un clic con `detail` 1 o más; el teclado y muchos lectores de pantalla, 0.
let byHand = true;
addEventListener('click', (e) => (byHand = e.detail > 0), true);

const undoButton = () => document.querySelector<HTMLElement>('.aviso__undo');

/** Lleva el foco a un control o, si ya no está, al título de la pantalla. */
export function focusOn(el?: HTMLElement | null) {
  if (!el) {
    el = document.querySelector('h1');
    if (el) el.tabIndex = -1;
  }
  el?.focus({ preventScroll: true });
}

function expire() {
  const button = undoButton();
  const focused = !!button && document.activeElement === button;
  const now = performance.now();
  if (current?.undo && paused) since = now; // mientras tanto no caduca
  const lasts = !current?.undo ? LASTS / 2 : focused && !byHand ? LASTS_HELD : LASTS;
  if (now - since < lasts) timer = window.setTimeout(expire, 500);
  else close(focused);
}

function close(refocus: boolean) {
  const back = current?.back;
  avisar();
  if (refocus) focusOn(back?.());
}

export function avisar(notice?: Notice) {
  current = notice;
  shownAt = since = performance.now();
  fresh = !!notice?.undo;
  clearTimeout(timer);
  if (notice) timer = window.setTimeout(expire, 500);
  views.forEach((paint) => paint());
}

export const retirarAviso = (tag: string) => current?.tag === tag && avisar();

/** Retira ese aviso en concreto, no el que lo haya sustituido. */
export const zanjar = (notice: Notice) => current === notice && avisar();

/** Lo que solo informa se va en cuanto se sigue con otra cosa; «Deshacer» se queda. */
export const retirarTexto = () => current && !current.undo && avisar();

/** El aviso que hay ahora mismo. */
export function useAviso(): Notice | undefined {
  const [, paint] = useState({});
  useEffect(() => {
    const repaint = () => paint({});
    views.add(repaint);
    return () => void views.delete(repaint);
  }, []);
  return current;
}

/**
 * `day`, en la franja de Hoy. `busy`, si allí también están Descartar y Guardar: solo queda sitio para «Deshacer»,
 * que entonces no caduca. El de otra cosa se lee unos segundos si aún no se había visto, y su botón espera a que se
 * guarde o se descarte. `children` ocupa el hueco de «Deshacer» mientras hay cambios y nada que deshacer.
 * `tab`, la pestaña si no es Hoy.
 */
export function Aviso({ day, busy, tab, children }: { day?: string; busy?: boolean; tab?: string; children?: ComponentChildren }) {
  const inline = !!day;
  const shown = useAviso();
  // Fuera de Hoy no hay franja: si algo tarda en guardarse, se dice aquí, y el aviso que hubiera vuelve al terminar.
  const slow = useSlow() && !inline;
  const latest = slow ? { text: SLOW_TEXT } : shown;
  const waits = !!busy && !!latest?.undo && !latest.tag?.endsWith(day!);
  const notice = waits ? undefined : latest;
  const stays = !!tab && notice?.stays === tab;
  const [told, setTold] = useState<Notice>();
  useEffect(() => {
    const t = setTimeout(() => setTold(latest), waits ? LASTS / 2 : 0);
    return () => clearTimeout(t);
  }, [latest, waits]);
  useEffect(() => {
    paused = !!busy || stays;
    return () => void (paused = false);
  }, [busy, stays]);
  useEffect(() => {
    if (!fresh) return;
    fresh = false;
    // El control que se tocó suele desaparecer: el foco pasa a «Deshacer».
    undoButton()?.focus({ preventScroll: true });
  }, [notice]);

  const undo = async () => {
    // El segundo toque de un doble toque en Guardar o Borrar no deshace lo que acaba de pasar.
    if (!notice?.undo || performance.now() - shownAt < 400) return;
    // Responde ya, aunque la base tarde. El foco espera en el título a donde siga la tarea.
    avisar();
    focusOn();
    try {
      const said = await notice.undo();
      if (said) avisar({ text: said });
      if ([document.body, document.querySelector('h1')].includes(document.activeElement as HTMLElement)) focusOn(notice.back?.());
    } catch {
      avisar({ ...notice, text: 'No se pudo deshacer. Prueba otra vez.' });
    }
  };

  return (
    <div class={`aviso ${inline ? 'aviso--inline' : ''} ${notice?.undo ? 'has-undo' : ''} ${stays ? 'is-staying' : ''} ${notice ? '' : 'is-empty'}`}>
      {/* Siempre presente: así los lectores anuncian lo que llegue. */}
      <div role="status" class={(waits ? told !== latest : notice && !(busy && notice.undo)) ? 'aviso__text' : 'sr'}>{latest?.text}</div>
      {busy && !notice?.undo && <span class="savebar__face"><span class="sr">Sin guardar</span>{children}</span>}
      {/* Al apoyar el dedo el tiempo vuelve a empezar: no caduca antes de levantarlo. */}
      {notice?.undo && (
        <button class="btn btn--ghost aviso__undo" aria-label={busy ? `${notice.label ?? 'Deshacer'}. ${notice.text}` : undefined} onPointerDown={() => (since = performance.now())} onClick={undo}>{notice.label ?? 'Deshacer'}</button>
      )}
      {notice && !inline && !slow && <button class="btn btn--ghost aviso__close" aria-label="Cerrar aviso" onClick={() => close(true)}><Signo d="close" /></button>}
    </div>
  );
}
