// Aviso breve al pie, con «Deshacer» si se puede. Uno solo para toda la app: sobrevive al cambiar de pestaña.
import { useEffect, useRef, useState } from 'preact/hooks';

interface Notice {
  text: string;
  undo?: () => unknown;
  /** Dónde sigue el foco cuando el aviso se va; si no, en el título. */
  back?: () => HTMLElement | undefined;
  /** Para retirarlo si lo que se podía deshacer ya no viene a cuento. */
  tag?: string;
}

let current: Notice | undefined;
let show: (notice?: Notice) => void = () => {};

export function avisar(notice?: Notice) {
  current = notice;
  show(notice);
}

export const retirarAviso = (tag: string) => current?.tag === tag && avisar();

function focusOn(el?: HTMLElement | null) {
  if (!el) {
    el = document.querySelector('h1');
    if (el) el.tabIndex = -1;
  }
  el?.focus({ preventScroll: true });
}

export function Aviso() {
  const [notice, setNotice] = useState<Notice>();
  const button = useRef<HTMLButtonElement>(null);
  show = setNotice;

  useEffect(() => {
    if (!notice) return;
    // El control que se tocó suele desaparecer: el foco pasa a «Deshacer».
    button.current?.focus({ preventScroll: true });
    const close = () => {
      // Quien va con teclado sigue teniéndolo delante.
      if (button.current?.matches(':focus-visible')) return void (t = setTimeout(close, 2000));
      const held = document.activeElement === button.current;
      avisar();
      if (held) focusOn(notice.back?.());
    };
    let t = setTimeout(close, notice.undo ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const undo = async () => {
    if (!notice) return;
    try {
      await notice.undo?.();
      avisar();
      focusOn(notice.back?.());
    } catch {
      avisar({ ...notice, text: 'No se pudo deshacer. Prueba otra vez.' });
    }
  };

  return (
    <div class="aviso" role="status">
      {notice && (
        <p>
          {notice.text}
          {notice.undo && <button ref={button} class="link" onClick={undo}>Deshacer</button>}
        </p>
      )}
    </div>
  );
}
