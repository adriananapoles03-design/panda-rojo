// Añadir una regla pasada: el día en que empezó y cuántos duró, sin teclado. Nada viene elegido: no se supone nada.
import { useRef, useState } from 'preact/hooks';
import { addPast, andLogs, undoPast, type Swap } from '../db';
import { rebaseDrafts } from '../borradores';
import { getCare, protect, updateCare } from '../device';
import { arrowKeys, latest, publish, SLOW_TEXT, useSlow } from '../hooks';
import { joined } from '../lib/care';
import { countCycles, countNoted, overview, type DayLog, type Overview } from '../lib/cycle';
import { addDays } from '../lib/dates';
import type { Month } from '../lib/day';
import { addedText, MAX_PAST_DAYS, named, pastPeriod, planText, undoneText } from '../lib/past';
import type { Pause } from '../lib/pause';
import { inTurn } from '../lib/turns';
import { avisar } from './Aviso';
import { Hoja } from './Hoja';
import { Mes } from './Mes';

interface Props {
  logs: DayLog[];
  view: Overview;
  pauses: Pause[];
  today: string;
  /** La salida para quien ahora no tiene regla. */
  onPause?: () => void;
  onClose: () => void;
}

/** Cambia el diario cuando acabe lo anterior, y coloca los borradores antes de pintarlo. */
const changed = <T,>(work: () => Promise<T>) =>
  inTurn(async () => {
    const done = await andLogs(work);
    rebaseDrafts(latest<DayLog[]>('logs') ?? [], done[1]);
    publish('logs', done[1]);
    return done;
  });

/** Duraciones que se ofrecen; el 0 es «No lo sé». */
const LENGTHS = [...Array.from({ length: MAX_PAST_DAYS }, (_, i) => i + 1), 0];

export function ReglaPasada({ logs, view, pauses, today, onPause, onClose }: Props) {
  const [month, setMonth] = useState<Month>(null);
  const [start, setStart] = useState('');
  const [days, setDays] = useState<number>();
  const [error, setError] = useState('');
  const busy = useRef(false);
  const slow = useSlow();
  const flows = new Map(logs.map((l) => [l.date, l.flow]));
  const plan = start && days !== undefined ? pastPeriod(logs, start, days, today, pauses) : undefined;
  const end = start && addDays(start, (days || 1) - 1);

  /** Deshace la regla, salvo lo que ella haya cambiado después. */
  const undo = async (swaps: Swap[], known: number | undefined, mine: number | undefined) => {
    const [kept, now] = await changed(() => undoPast(swaps));
    const left = countCycles(now, today);
    updateCare((care) => (left <= countNoted(view) && care.pandas === mine ? { ...care, pandas: known } : care));
    return undoneText(kept, today);
  };

  const save = async (dialog: HTMLDialogElement) => {
    if (busy.current || !plan || plan.problem) return;
    busy.current = true;
    try {
      const [swaps, now] = await changed(() => addPast(start, days!, today));
      // Otra ventana anotó algo que choca: ya al día, la hoja dice qué.
      if (!swaps) return;
      const next = overview(now, pauses, today);
      const known = getCare().pandas;
      updateCare((care) => joined(care, countNoted(view), countNoted(next)));
      const mine = getCare().pandas;
      protect();
      dialog.close();
      avisar({ text: addedText(view, next, today), tag: 'regla pasada', undo: () => undo(swaps, known, mine) });
    } catch {
      setError('No se pudo guardar. No he cambiado nada: prueba otra vez.');
    } finally {
      busy.current = false;
    }
  };

  return (
    <Hoja title="¿Cuándo empezó tu regla?" class="past" held={!!start || days !== undefined} onClose={onClose}>
      <div class="past__body">
        <Mes
          month={month}
          today={today}
          until={today}
          chosen={start}
          heading="h3"
          day={(iso) => {
            const flow = flows.get(iso);
            const bled = flow && flow !== 'none';
            return {
              class: `${bled ? `flow--${flow}` : ''} ${iso === start ? 'is-start' : start && iso > start && iso <= end && iso <= today ? 'is-in' : ''}`,
              label: bled ? 'con sangrado anotado' : undefined,
            };
          }}
          onMonth={setMonth}
          onPick={(iso) => { setStart(iso); setError(''); }}
        />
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
      </div>
      <div class="past__foot">
        <p class="small past__plan" role="status">
          {error || (slow ? SLOW_TEXT : plan ? planText(plan, start, days!, today) : start ? `Empezó el ${named(start, today)}. ¿Cuántos días duró, más o menos?` : 'Toca el día en que empezó, más o menos.')}
        </p>
        {onPause && !start && (
          <p class="small muted past__out">
            ¿Sin regla ahora?{' '}
            <button class="link" onClick={(e) => { e.currentTarget.closest('dialog')!.close(); onPause(); }}>Ahora no estimar</button>
          </p>
        )}
        <form method="dialog" class="tabs-inline">
          <button class="btn">Cancelar</button>
          <button type="button" class="btn btn--primary" disabled={!plan || !!plan.problem} onClick={(e) => save(e.currentTarget.closest('dialog')!)}>Guardar</button>
        </form>
      </div>
    </Hoja>
  );
}
