// Un mes en celdas, igual en Calendario y al añadir una regla pasada. Con teclado, Tab entra y sale; dentro, las flechas.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { formatDate, parseISO } from '../lib/dates';
import { arrowDay, monthGrid, moveMonth, shownMonth, type Month } from '../lib/day';
import { Signo } from './Signo';

interface Cell {
  class?: string;
  label?: string; // lo que se dice tras la fecha
  children?: ComponentChildren;
}

interface Props {
  month: Month;
  today: string;
  /** Último día que se puede elegir. */
  until?: string;
  /** El día elegido, si aquí se elige uno. */
  chosen?: string;
  heading?: 'h2' | 'h3';
  day: (iso: string) => Cell;
  onMonth: (m: Month) => void;
  onPick: (iso: string) => void;
}

export function Mes({ month, today, until, chosen, heading: Heading = 'h2', day, onMonth, onPick }: Props) {
  const { y, m } = shownMonth(month, today);
  const cells = monthGrid(y, m);
  const title = new Date(y, m, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' });
  const move = (delta: number) => onMonth(moveMonth(month, delta, today));

  // El mes nuevo entra por el lado hacia el que se va; al abrir, por ninguno.
  const at = y * 12 + m;
  const shown = useRef({ at, dir: 0 });
  if (shown.current.at !== at) shown.current = { at, dir: Math.sign(at - shown.current.at) };
  const { dir } = shown.current;

  const [focused, setFocused] = useState('');
  const going = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const stop = [focused, chosen, today].find((d) => d && cells.includes(d)) ?? cells.find(Boolean);
  useLayoutEffect(() => {
    const cell = going.current && grid.current!.querySelector<HTMLElement>(`[data-day="${focused}"]`);
    if (!cell) return;
    going.current = false;
    cell.focus();
  }, [focused, at]);
  const onKeyDown = (e: KeyboardEvent) => {
    const from = (e.target as HTMLElement).dataset.day;
    const next = from && arrowDay(from, e.key, until);
    if (!next) return;
    e.preventDefault();
    if (next === from) return;
    going.current = true;
    setFocused(next);
    if (!cells.includes(next)) move(next > from ? 1 : -1);
  };

  return (
    <>
      <div class="cal-nav">
        <button type="button" class="btn btn--ghost" aria-label="Mes anterior" onClick={() => move(-1)}><Signo d="prev" /></button>
        <Heading class="h2 cap" aria-live="polite">{title}</Heading>
        <button type="button" class="btn btn--ghost" aria-label="Mes siguiente" disabled={!!until && !month} onClick={() => move(1)}><Signo d="next" /></button>
      </div>
      <div
        ref={grid}
        class="grid"
        key={title}
        role="group"
        aria-label={title}
        style={dir ? `--x:${dir * 16}px;--y:0` : undefined}
        onKeyDown={onKeyDown}
        onFocusCapture={(e) => setFocused((e.target as HTMLElement).dataset.day ?? '')}
      >
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => <span class="wk" key={w}>{w}</span>)}
        {cells.map((iso, i) => {
          if (!iso) return <span class="cell cell--empty" key={`e${i}`} />;
          const { class: kind = '', label, children } = day(iso);
          return (
            <button
              key={iso}
              type="button"
              data-day={iso}
              class={`cell ${kind} ${iso === today ? 'cell--today' : ''}`}
              tabIndex={iso === stop ? 0 : -1}
              disabled={!!until && iso > until}
              aria-current={iso === today ? 'date' : undefined}
              aria-pressed={chosen === undefined ? undefined : iso === chosen}
              aria-label={`${formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}${label ? `, ${label}` : ''}`}
              onClick={() => onPick(iso)}
            >
              {parseISO(iso).getDate()}
              {children}
            </button>
          );
        })}
      </div>
    </>
  );
}
