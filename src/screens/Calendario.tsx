import { useRef } from 'preact/hooks';
import { db, loadPauses } from '../db';
import { useAsync } from '../hooks';
import { drafts, FLOWS } from './Hoy';
import { dueUntil, isBleeding, overview, waitText, type DayLog } from '../lib/cycle';
import { parseISO, toISO } from '../lib/dates';
import { moveMonth, type Month } from '../lib/day';
import { pendingDrafts } from '../lib/drafts';
import type { Pause } from '../lib/pause';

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
  const [pauses] = useAsync('pauses', loadPauses, [] as Pause[]);

  const view = overview(logs, pauses, today);
  const { pred } = view;
  // Caducada o demasiado amplia, marcarla llenaría el mes sin orientar.
  const dates = pred && !pred.wide && today <= pred.to ? pred : null;
  const unsaved = pendingDrafts(drafts, logs, today);
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const cells = monthGrid(cursor.y, cursor.m);
  const title = new Date(cursor.y, cursor.m, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' });

  // El mes nuevo entra por el lado hacia el que se va; al abrir el calendario, por ninguno.
  const at = cursor.y * 12 + cursor.m;
  const shown = useRef({ at, dir: 0 });
  if (shown.current.at !== at) shown.current = { at, dir: Math.sign(at - shown.current.at) };
  const { dir } = shown.current;

  const move = (delta: number) => onMonth(moveMonth(month, delta, today));

  const days = cells.map((iso) => {
    if (!iso) return null;
    const log = byDate.get(iso);
    return {
      iso,
      log,
      flow: log?.flow !== 'none' ? log?.flow : undefined,
      draft: unsaved.includes(iso),
      inPred: dates && iso >= dates.from && iso <= dates.to,
      fixed: isBleeding(log) && log!.period !== undefined,
      info: view.day(iso),
    };
  });
  type Day = NonNullable<(typeof days)[number]>;
  /** La leyenda solo explica lo que se ve este mes. */
  const shows = (test: (d: Day) => unknown) => days.some((d) => d && test(d));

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
        <div class="grid" key={title} style={dir ? `--x:${dir * 16}px;--y:0` : undefined}>
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => (
            <span class="wk" key={w}>{w}</span>
          ))}
          {days.map((day, i) => {
            if (!day) return <span class="cell cell--empty" key={`e${i}`} />;
            const { iso, log, flow, draft, inPred, fixed, info } = day;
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
                  flow && `sangrado ${FLOWS.find((f) => f.value === flow)?.label.toLowerCase()}${info.outside ? ', fuera de la regla' : ''}`,
                  fixed && (log!.period ? 'corregido: aquí empieza la regla' : 'corregido: no es una regla'),
                  log && !flow && (log.flow ? 'sin sangrado' : 'sangrado sin anotar'),
                  log?.symptoms.length && 'con síntomas',
                  draft && 'cambios sin guardar',
                  inPred && 'predicción de periodo',
                  info.fertile && 'ventana fértil estimada',
                ]
                  .filter(Boolean)
                  .join(', ')}
              >
                {parseISO(iso).getDate()}
                {draft && <span class="cell__draft" />}
                {fixed && <span class="cell__fixed" />}
                {log && !flow && <span class={log.flow ? 'cell__none' : 'cell__unset'} />}
                {log && log.symptoms.length > 0 && <span class="cell__dot" />}
              </button>
            );
          })}
        </div>
        <ul class="legend">
          {shows((d) => d.flow) && (
            <li>
              <span class="sw-flow">{FLOWS.slice(1).map((f) => <i key={f.value} class={`sw flow--${f.value}`} />)}</span>
              Sangrado, de menos a más
            </li>
          )}
          {shows((d) => d.inPred) && <li><i class="sw sw--pred" /> Predicción</li>}
          {shows((d) => d.info.fertile) && <li><i class="sw sw--fertile" /> Ventana fértil estimada</li>}
          {shows((d) => d.log?.symptoms.length) && <li><i class="sw sw--dot" /> Síntomas</li>}
          {shows((d) => d.log?.flow === 'none') && <li><i class="sw sw--mark"><b class="cell__none" /></i> Sin sangrado</li>}
          {shows((d) => d.log && !d.log.flow) && <li><i class="sw sw--mark"><b class="cell__unset" /></i> Sangrado sin anotar</li>}
          {shows((d) => d.fixed) && <li><i class="sw sw--mark"><b class="cell__fixed" /></i> Corregido por ti</li>}
          {shows((d) => d.draft) && <li><i class="sw sw--mark"><b class="cell__draft" /></i> Cambios sin guardar</li>}
        </ul>
        {shows((d) => d.info.fertile) && (
          <p class="warn">La ventana fértil es una estimación por calendario: no sirve para evitar un embarazo.</p>
        )}
        {dueUntil(dates, today) && shows((d) => d.inPred) && <p class="muted small">Puede llegar estos días, {dueUntil(dates, today)}.</p>}
        {(view.rest || (!pred && view.cycles.length > 0)) && (
          <p class="muted small">{view.rest === 'paused' ? `Sin estimaciones por ahora. ${waitText(view)}` : waitText(view)}</p>
        )}
        {pred && !dates && (
          <p class="muted small">
            {today > pred.to
              ? 'La regla no llegó en las fechas que esperaba. Cuando la anotes, volveré a marcar la próxima.'
              : 'Tus ciclos varían mucho; aún no puedo afinar, así que no marco la próxima menstruación.'}
          </p>
        )}
      </div>
    </section>
  );
}
