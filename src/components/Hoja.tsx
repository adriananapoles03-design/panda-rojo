// Hoja al pie de la pantalla: un <dialog> nativo, que atrapa el foco, se cierra con Esc, con «Atrás» o al tocar fuera y lo devuelve al salir.
import { render, type ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ECHO_MS, echoFilter, isOutside } from '../lib/taps';
import { sheetClosed, sheetOpened } from '../navegacion';
import { focusOn } from './Aviso';

/** Dónde se apoyó el dedo por última vez. */
let last = { x: 0, y: 0 };
addEventListener('pointerdown', (e) => (last = { x: e.clientX, y: e.clientY }), true);

/** Todo lo que lanza un toque: el control de dolor cambia al apoyar el dedo, sin esperar al clic. */
const TAP = ['pointerdown', 'pointerup', 'touchstart', 'mousedown', 'click'] as const;

/** El segundo toque de un doble toque no pulsa lo que acaba de aparecer, o lo que había debajo. */
function ignoreDoubleTap() {
  const filter = echoFilter({ ...last, at: performance.now() });
  const stop = (e: MouseEvent | TouchEvent) => {
    const { clientX: x, clientY: y } = 'touches' in e ? e.touches[0] : e;
    const verdict = filter({ type: e.type, x, y, at: performance.now(), detail: e.detail, slider: (e.target as Element).matches('[type=range]') });
    if (verdict === 'pass') return;
    if (verdict === 'cancel') e.preventDefault();
    e.stopPropagation();
  };
  for (const type of TAP) addEventListener(type, stop, { capture: true, passive: false });
  setTimeout(() => TAP.forEach((type) => removeEventListener(type, stop, true)), ECHO_MS * 3); // con margen para levantar el dedo
}

interface Props {
  title: string;
  class?: string;
  onClose: () => void;
  /** Dónde sigue el foco si el botón que la abrió ya no está. */
  back?: string;
  /** Hay algo elegido sin guardar: tocar fuera no la cierra. */
  held?: boolean;
  children: ComponentChildren;
}

/** ¿El toque cayó en el fondo? El navegador se lo da a la hoja, igual que los de su relleno. */
const onBackdrop = (e: MouseEvent & { currentTarget: HTMLElement }) =>
  e.target === e.currentTarget && isOutside(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY);

/**
 * Se pinta aparte, al final de la página: al cerrarla, quien la abrió la da por cerrada en el momento, y lo que queda es solo
 * su imagen, que se va sola. Por eso se puede abrir otra a la vez, o cambiar de pantalla, sin esperar.
 */
export function Hoja({ title, class: kind = '', onClose, back, held, children }: Props) {
  const [host] = useState(() => document.createElement('div'));
  const pressed = useRef(false);
  const id = useId();
  useLayoutEffect(() =>
    render(
      <dialog
        class={`card hoja ${kind}`}
        aria-labelledby={id}
        // Un arrastre que empieza dentro y acaba fuera no cierra.
        onPointerDown={(e) => (pressed.current = onBackdrop(e))}
        onClick={(e) => pressed.current && onBackdrop(e) && !held && e.currentTarget.close()}
        onClose={(e) => {
          const dialog = e.currentTarget;
          ignoreDoubleTap();
          sheetClosed();
          onClose();
          const now = document.activeElement;
          if (now === document.body || dialog.contains(now)) focusOn(back ? document.querySelector<HTMLElement>(back) : null);
          dialog.inert = true;
        }}
      >
        <h2 id={id} class="h2" tabIndex={-1}>{title}</h2>
        {children}
      </dialog>,
      host,
    ),
  );
  useLayoutEffect(() => {
    document.body.append(host);
    const dialog = host.querySelector('dialog')!;
    dialog.showModal();
    dialog.querySelector('h2')!.focus();
    ignoreDoubleTap();
    sheetOpened(() => dialog.close());
    return () => {
      dialog.close();
      // Sin animación, porque el navegador no sabe o se pidió menos movimiento, no hay nada que esperar.
      Promise.allSettled(dialog.getAnimations().map((a) => a.finished)).then(() => {
        render(null, host);
        host.remove();
      });
    };
  }, []);
  return null;
}

interface Choice<T> {
  value: T;
  label: string;
  hint?: string;
}

/** Una pregunta con respuestas nativas. Tocar la que ya está marcada también cuenta: es confirmarla. */
export function Opciones<T>({ legend, value, options, onPick, disabled }: { legend: string; value: T; options: Choice<T>[]; onPick: (v: T) => void; disabled?: boolean }) {
  const name = legend + useId(); // cada hoja numera los suyos desde el principio
  return (
    <fieldset class="opts" disabled={disabled}>
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.label} class="opt">
          <input type="radio" name={name} checked={o.value === value} onClick={() => onPick(o.value)} />
          <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}
