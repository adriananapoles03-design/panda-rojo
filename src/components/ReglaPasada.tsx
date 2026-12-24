// Añadir una regla pasada: el día en que empezó y cuántos duró, sin teclado. Nada viene elegido: no se supone nada.
import { useRef, useState } from 'preact/hooks';
import { addPast, db, undoPast, type Swap } from '../db';
import { rebaseDraft } from '../borradores';
import { getCare, protect, updateCare } from '../device';
import { arrowKeys, refresh } from '../hooks';
import { joined } from '../lib/care';
import { countCycles, overview, type DayLog, type Overview } from '../lib/cycle';
import { addDays, parseISO, shortDate } from '../lib/dates';
import { monthGrid, moveMonth, type Month } from '../lib/day';
import { addedText, MAX_PAST_DAYS, pastPeriod, planText } from '../lib/past';
import type { Pause } from '../lib/pause';
import { avisar } from './Aviso';
import { Hoja } from './Hoja';

interface Props {
  logs: DayLog[];
  view: Overview;
  pauses: Pause[];
  today: string;
  /** La salida para quien ahora no tiene regla. */
  onPause?: () => void;
  onClose: () => void;
}

/** Duraciones que se ofrecen; el 0 es «No lo sé». */
const LENGTHS = [...Array.from({ length: MAX_PAST_DAYS }, (_, i) => i + 1), 0];

export function ReglaPasada({ logs, view, pauses, today, onPause, onClose }: Props) {
  const [month, setMonth] = useState<Month>(null);
  const [start, setStart] = useState('');
  const [days, setDays] = useState<number>();
  const [error, setError] = useState('');
  const busy = useRef(false);
  const now = parseISO(today);
  const { y, m } = month ?? { y: now.getFullYear(), m: now.getMonth() };
  const flows = new Map(logs.map((l) => [l.date, l.flow]));
  const plan = start && days !== undefined ? pastPeriod(logs, start, days || 1, today) : undefined;
  const end = start && addDays(start, (days || 1) - 1);

  /** Deshace la regla entera, salvo los días que hayan cambiado después. */
  const undo = async (swaps: Swap[], known: number | undefined, mine: number | undefined) => {
    const kept = await undoPast(swaps);
    for (const { before, after } of swaps) if (!kept.includes(after.date)) rebaseDraft(after.date, after, before);
    const left = countCycles(await db.logs.toArray(), today);
    updateCare((care) => (left <= view.lengths.length && care.pandas === mine ? { ...care, pandas: known } : care));
    await refresh('logs');
    if (kept.length) return `${kept.length === 1 ? `El ${shortDate(kept[0])} cambió después y lo` : `${kept.length} días cambiaron después y los`} he dejado como ${kept.length === 1 ? 'está' : 'están'}.`;
  };

  const save = async (dialog: HTMLDialogElement) => {
    if (busy.current || !plan || plan.problem) return;
    busy.current = true;
    try {
      const swaps = await addPast(start, days || 1, today);
      // Otra ventana anotó algo que choca: al ponerse al día, la hoja dice qué.
      if (!swaps) return await refresh('logs');
      for (const { before, after } of swaps) rebaseDraft(after.date, before, after);
      const next = overview(await db.logs.toArray(), pauses, today);
      const known = getCare().pandas;
      updateCare((care) => joined(care, view.lengths.length, next.lengths.length));
      const mine = getCare().pandas;
      protect();
      await refresh('logs');
      dialog.close();
      avisar({ text: addedText(view, next, today), tag: 'regla pasada', undo: () => undo(swaps, known, mine) });
    } catch {
      setError('No se pudo guardar. No he cambiado nada: prueba otra vez.');
    } finally {
      busy.current = false;
    }
  };

  return (
    <Hoja title="¿Cuándo empezó tu regla?" class="past" onClose={onClose}>
      <div class="past__body">
        <div class="cal-nav">
          <button class="btn btn--ghost" aria-label="Mes anterior" onClick={() => setMonth(moveMonth(month, -1, today))}>‹</button>
          <h3 class="h2 cap" aria-live="polite">{new Date(y, m, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' })}</h3>
          <button class="btn btn--ghost" aria-label="Mes siguiente" disabled={!month} onClick={() => setMonth(moveMonth(month, 1, today))}>›</button>
        </div>
        <div class="grid">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => <span class="wk" key={w}>{w}</span>)}
          {monthGrid(y, m).map((iso, i) => {
            if (!iso) return <span class="cell cell--empty" key={`e${i}`} />;
            const flow = flows.get(iso);
            const bled = flow && flow !== 'none';
            return (
              <button
                key={iso}
                class={`cell ${bled ? `flow--${flow}` : ''} ${iso === today ? 'cell--today' : ''} ${iso === start ? 'is-start' : start && iso > start && iso <= end && iso <= today ? 'is-in' : ''}`}
                disabled={iso > today}
                aria-pressed={iso === start}
                aria-label={`${parseISO(iso).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}${bled ? ', con sangrado anotado' : ''}`}
                onClick={() => { setStart(iso); setError(''); }}
              >
                {parseISO(iso).getDate()}
              </button>
            );
          })}
        </div>
        <p id="past-days" class="past__label">¿Cuántos días duró?</p>
        <div class="scale" role="radiogroup" aria-labelledby="past-days" onKeyDown={arrowKeys}>
          {LENGTHS.map((n) => (
            <button
              key={n}
              class={`dot ${days === n ? 'is-on' : ''}`}
              role="radio"
              aria-checked={days === n}
              tabIndex={n === (days ?? 1) ? 0 : -1}
              onClick={() => { setDays(n); setError(''); }}
            >
              {n || 'No lo sé'}
            </button>
          ))}
        </div>
        {onPause && (
          <p class="muted small">
            ¿No tienes regla ahora, o prefieres no decirlo? No pasa nada.{' '}
            <button class="link" onClick={(e) => { e.currentTarget.closest('dialog')!.close(); onPause(); }}>Ahora no estimar</button>
          </p>
        )}
      </div>
      <p class="small past__plan" role="status">
        {error || (plan ? planText(plan, start, days!, today) : start ? `Empezó el ${shortDate(start)}. ¿Cuántos días duró, más o menos?` : 'Toca el primer día. Si no es exacto, no pasa nada.')}
      </p>
      <form method="dialog" class="tabs-inline">
        <button class="btn">Cancelar</button>
        <button type="button" class="btn btn--primary" disabled={!plan || !!plan.problem} onClick={(e) => save(e.currentTarget.closest('dialog')!)}>Guardar</button>
      </form>
    </Hoja>
  );
}
