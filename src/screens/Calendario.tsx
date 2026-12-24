import { db } from '../db';
import { useAsync } from '../hooks';
import { FLOWS } from './Hoy';
import { counted, cycleLengths, mean, periodStarts, phaseOn, predictNext, untilToday, type DayLog } from '../lib/cycle';
import { parseISO, toISO } from '../lib/dates';
import { moveMonth, type Month } from '../lib/day';

interface Props {
  month: Month;
  onMonth: (m: Month) => void;
  today: string;
  onPick: (date: string) => void;
}

/** Celdas del mes, con lunes como primer día (formato español). */
function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= days; d++) cells.push(toISO(new Date(year, month, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function Calendario({ month, onMonth, today, onPick }: Props) {
  const now = parseISO(today);
  const cursor = month ?? { y: now.getFullYear(), m: now.getMonth() };
  const [logs] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);

  const past = untilToday(logs, today);
  const starts = periodStarts(past);
  const pred = predictNext(starts);
  // Caducada o demasiado amplia, marcarla llenaría el mes sin orientar.
  const dates = pred && !pred.wide && today <= pred.to ? pred : null;
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const cells = monthGrid(cursor.y, cursor.m);
  const title = new Date(cursor.y, cursor.m, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' });

  const move = (delta: number) => onMonth(moveMonth(month, delta, today));

  // Las mismas cuentas que en Ciclos: todos los ciclos completos.
  const lengths = cycleLengths(starts);

  return (
    <section class="screen">
      <header class="screen__head">
        <h1 class="title">Calendario</h1>
      </header>

      <div class="card card--cal">
        <div class="cal-nav">
          <button class="btn btn--ghost" aria-label="Mes anterior" onClick={() => move(-1)}>‹</button>
          <h2 class="h2 cap">{title}</h2>
          <button class="btn btn--ghost" aria-label="Mes siguiente" onClick={() => move(1)}>›</button>
        </div>
        <div class="grid" key={title}>
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => (
            <span class="wk" key={w}>{w}</span>
          ))}
          {cells.map((iso, i) => {
            if (!iso) return <span class="cell cell--empty" key={`e${i}`} />;
            const log = byDate.get(iso);
            const flow = log && log.flow !== 'none' ? log.flow : '';
            const inPred = dates && iso >= dates.from && iso <= dates.to;
            const info = phaseOn(iso, past, starts, pred);
            const classes = [
              'cell',
              flow && `flow--${flow}`,
              inPred && 'cell--pred',
              info.fertile && 'cell--fertile',
              iso === today && 'cell--today',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={iso}
                class={classes}
                onClick={() => onPick(iso)}
                aria-current={iso === today ? 'date' : undefined}
                aria-label={[
                  parseISO(iso).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }),
                  flow && `sangrado ${FLOWS.find((f) => f.value === flow)?.label.toLowerCase()}`,
                  log?.symptoms.length ? 'con síntomas' : log && !flow && 'anotado, sin sangrado ni síntomas',
                  inPred && 'predicción de periodo',
                  info.fertile && 'ventana fértil estimada',
                ]
                  .filter(Boolean)
                  .join(', ')}
              >
                {parseISO(iso).getDate()}
                {log && (log.symptoms.length > 0 ? <span class="cell__dot" /> : !flow && <span class="cell__log" />)}
              </button>
            );
          })}
        </div>
        <ul class="legend">
          <li>
            <span class="sw-flow">{FLOWS.slice(1).map((f) => <i key={f.value} class={`sw flow--${f.value}`} />)}</span>
            Sangrado, de menos a más
          </li>
          <li><i class="sw sw--pred" /> Predicción</li>
          <li><i class="sw sw--fertile" /> Ventana fértil estimada</li>
          <li><i class="sw sw--dot" /> Síntomas</li>
          <li><i class="sw sw--log"><b class="cell__log" /></i> Solo anotado</li>
        </ul>
        <p class="warn">La ventana fértil es una estimación por calendario: no sirve para evitar un embarazo.</p>
        {pred?.wide && <p class="muted small">Tus ciclos varían mucho; aún no puedo afinar, así que no marco la próxima menstruación.</p>}
      </div>

      <div class="card">
        <h2 class="h2">Resumen</h2>
        <p class="muted">
          Ciclos completos: <strong>{lengths.length}</strong> · Duración media:{' '}
          <strong>{lengths.length ? `${Math.round(mean(counted(lengths)))} días` : 'sin datos'}</strong>
        </p>
        <p class="muted small">
          Son estimaciones, no diagnósticos.
        </p>
      </div>
    </section>
  );
}
