// Hoja al pie de la pantalla: un <dialog> nativo, que atrapa el foco, se cierra con Esc o «Atrás» y lo devuelve al salir.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { sheetClosed, sheetOpened } from '../navegacion';
import { focusOn } from './Aviso';

/** El segundo toque de un doble toque no pulsa lo que acaba de aparecer, o lo que había debajo. */
function ignoreDoubleTap() {
  const since = performance.now();
  const stop = (e: MouseEvent) => {
    if (!e.detail || performance.now() - since > 400) return;
    e.preventDefault();
    e.stopPropagation();
  };
  addEventListener('click', stop, { capture: true, once: true });
}

interface Props {
  title: string;
  class?: string;
  onClose: () => void;
  /** Dónde sigue el foco si el botón que la abrió ya no está. */
  back?: string;
  children: ComponentChildren;
}

export function Hoja({ title, class: kind = '', onClose, back, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    ref.current!.showModal();
    ref.current!.querySelector('h2')!.focus();
    ignoreDoubleTap();
    sheetOpened(() => ref.current?.close());
  }, []);
  return (
    <dialog
      ref={ref}
      class={`card hoja ${kind}`}
      aria-labelledby={id}
      onClose={() => {
        ignoreDoubleTap();
        sheetClosed();
        onClose();
        const now = document.activeElement;
        if (now === document.body || ref.current?.contains(now)) focusOn(back ? document.querySelector<HTMLElement>(back) : null);
      }}
    >
      <h2 id={id} class="h2" tabIndex={-1}>{title}</h2>
      {children}
    </dialog>
  );
}

interface Choice<T> {
  value: T;
  label: string;
  hint?: string;
}

/** Una pregunta con respuestas nativas. Tocar la que ya está marcada también cuenta: es confirmarla. */
export function Opciones<T>({ legend, value, options, onPick, disabled }: { legend: string; value: T; options: Choice<T>[]; onPick: (v: T) => void; disabled?: boolean }) {
  const name = useId();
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
