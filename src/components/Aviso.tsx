// Aviso breve con «Deshacer» si se puede. Uno solo para toda la app: sobrevive al cambiar de pestaña.
// En Hoy va dentro de la franja de Guardar; en las demás pantallas flota al pie y se puede cerrar.
import { useEffect, useState } from 'preact/hooks';

interface Notice {
  text: string;
  /** Si no pudo deshacerse del todo, devuelve lo que hay que decir. */
  undo?: () => Promise<string | void>;
  /** Dónde sigue el foco cuando el aviso se va; si no, en el título. */
  back?: () => HTMLElement | undefined;
  /** Para retirarlo si lo que se podía deshacer ya no viene a cuento. */
  tag?: string;
}

const LASTS = 8000;
/** Con teclado o lector, mientras el foco siga en «Deshacer». */
const LASTS_HELD = 30_000;

let current: Notice | undefined;
let since = 0;
let timer: number | undefined;
let fresh = false; // aún no ha recibido el foco
const views = new Set<() => void>();

// Un toque da un clic con `detail` 1 o más; el teclado y muchos lectores de pantalla, 0.
let byHand = true;
addEventListener('click', (e) => (byHand = e.detail > 0), true);

const undoButton = () => document.querySelector<HTMLElement>('.aviso__undo');

function focusOn(el?: HTMLElement | null) {
  if (!el) {
    el = document.querySelector('h1');
    if (el) el.tabIndex = -1;
  }
  el?.focus({ preventScroll: true });
}

function expire() {
  const button = undoButton();
  const held = !!button && document.activeElement === button;
  if (held && !byHand && Date.now() - since < LASTS_HELD) return void (timer = window.setTimeout(expire, 1000));
  close(held);
}

function close(refocus: boolean) {
  const back = current?.back;
  avisar();
  if (refocus) focusOn(back?.());
}

export function avisar(notice?: Notice) {
  current = notice;
  since = Date.now();
  fresh = !!notice?.undo;
  clearTimeout(timer);
  if (notice) timer = window.setTimeout(expire, notice.undo ? LASTS : LASTS / 2);
  views.forEach((paint) => paint());
}

export const retirarAviso = (tag: string) => current?.tag === tag && avisar();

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

/** `inline`, en la franja. `busy`, si allí también están Descartar y Guardar: solo queda sitio para «Deshacer». */
export function Aviso({ inline, busy }: { inline?: boolean; busy?: boolean }) {
  const notice = useAviso();
  useEffect(() => {
    if (!fresh) return;
    fresh = false;
    // El control que se tocó suele desaparecer: el foco pasa a «Deshacer».
    undoButton()?.focus({ preventScroll: true });
  }, [notice]);

  const undo = async () => {
    // El segundo toque de un doble toque en Guardar o Borrar no deshace lo que acaba de pasar.
    if (!notice?.undo || Date.now() - since < 400) return;
    try {
      const said = await notice.undo();
      avisar(said ? { text: said } : undefined);
      focusOn(notice.back?.());
    } catch {
      avisar({ ...notice, text: 'No se pudo deshacer. Prueba otra vez.' });
    }
  };

  return (
    <div class={`aviso ${inline ? 'aviso--inline' : ''} ${busy ? 'is-busy' : ''} ${notice ? '' : 'is-empty'}`}>
      {/* Siempre presente: así los lectores anuncian lo que llegue. */}
      <div role="status" class={notice && !(busy && notice.undo) ? 'aviso__text' : 'sr'}>{notice?.text}</div>
      {notice?.undo && (
        <button class="btn btn--ghost aviso__undo" aria-label={busy ? `Deshacer. ${notice.text}` : undefined} onClick={undo}>Deshacer</button>
      )}
      {notice && !inline && <button class="btn btn--ghost aviso__close" aria-label="Cerrar aviso" onClick={() => close(true)}>×</button>}
    </div>
  );
}
