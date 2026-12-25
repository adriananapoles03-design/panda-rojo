import { useLayoutEffect, useRef } from 'preact/hooks';
import { db, loadPauses } from '../db';
import { useAsync } from '../hooks';
import { drafts } from '../borradores';
import { Espera } from '../components/Espera';
import { Fechas } from '../components/Fechas';
import { Mes } from '../components/Mes';
import { FLOWS } from './Hoy';
import { dueUntil, isBleeding, markedDates, nextAway, overview, waitText, wideText, type DayLog } from '../lib/cycle';
import { monthGrid, shownMonth, type Month } from '../lib/day';
import { hasOther, pendingDrafts } from '../lib/drafts';
import type { Pause } from '../lib/pause';

interface Props {
  month: Month;
  onMonth: (m: Month) => void;
  today: string;
  onPick: (date: string) => void;
  onCycles: () => void;
}

export function Calendario({ month, onMonth, today, onPick, onCycles }: Props) {
  const [logs] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);
  const [pauses] = useAsync('pauses', loadPauses, [] as Pause[]);

  const view = overview(logs, pauses, today);
  const { pred } = view;
  const dates = markedDates(view, today);
  const next = nextAway(view, month, today);
  // Al ir a ese mes, el enlace desaparece: el foco pasa al primer día previsto.
  const page = useRef<HTMLElement>(null);
  const going = useRef(false);
  useLayoutEffect(() => {
    if (going.current) page.current!.querySelector<HTMLElement>('.cell--pred')?.focus();
    going.current = false;
  }, [month]);
  const unsaved = pendingDrafts(drafts, logs, today);
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const { y, m } = shownMonth(month, today);
  const days = monthGrid(y, m).map((iso) => {
    if (!iso) return null;
    const log = byDate.get(iso);
    return {
      iso,
      log,
      flow: log?.flow !== 'none' ? log?.flow : undefined,
      other: hasOther(log),
      draft: unsaved.includes(iso),
      inPred: dates && iso >= dates.from && iso <= dates.to,
      fixed: isBleeding(log) && log!.period !== undefined,
      info: view.day(iso),
    };
  });
  type Day = NonNullable<(typeof days)[number]>;
  /** La leyenda solo explica lo que se ve este mes. */
  const shows = (test: (d: Day) => unknown) => days.some((d) => d && test(d));

  const cell = (date: string) => {
    const { log, flow, other, draft, inPred, fixed, info } = days.find((d) => d?.iso === date)!;
    return {
      class: [flow && `flow--${flow}`, inPred && 'cell--pred', info.fertile && 'cell--fertile'].filter(Boolean).join(' '),
      label: [
        flow && `sangrado ${FLOWS.find((f) => f.value === flow)?.label.toLowerCase() ?? 'de regla, sin detallar'}${info.outside ? ', fuera de la regla' : ''}`,
        flow && info.doubt && 'sin saber si es una regla',
        fixed && (log!.period ? 'corregido: aquí empieza la regla' : 'corregido: no es una regla'),
        log?.flow === 'none' && 'sin sangrado',
        other && log!.symptoms.length > 0 && 'con síntomas',
        other && (log!.notes?.trim() ? 'con una nota' : !log!.symptoms.length && 'algo anotado'),
        other && !log!.flow && 'sangrado sin anotar',
        draft && 'cambios sin guardar',
        inPred && 'regla prevista',
        info.fertile && 'ventana fértil estimada',
      ]
        .filter(Boolean)
        .join(', '),
      children: (
        <>
          {draft && <span class="cell__draft" />}
          {fixed && <span class="cell__fixed" />}
          {log?.flow === 'none' && <span class="cell__none" />}
          {other && <span class="cell__dots" />}
        </>
      ),
    };
  };

  return (
    <section ref={page} class="screen">
      <header class="screen__head">
        <h1 class="title">Calendario</h1>
      </header>

      <div class="card card--cal">
        <Mes month={month} today={today} day={cell} onMonth={onMonth} onPick={onPick} />
        <ul class="legend">
          {shows((d) => d.flow === 'some') && <li><i class="sw flow--some" /> Regla, sin detallar</li>}
          {shows((d) => d.flow && d.flow !== 'some') && (
            <li>
              <span class="sw-flow">{FLOWS.slice(1).map((f) => <i key={f.value} class={`sw flow--${f.value}`} />)}</span>
              Sangrado, de menos a más
            </li>
          )}
          {shows((d) => d.inPred) && <li><i class="sw sw--pred" /> Regla prevista</li>}
          {shows((d) => d.info.fertile) && <li><i class="sw sw--fertile" /> Ventana fértil estimada</li>}
          {shows((d) => d.other) && <li><i class="sw sw--mark"><b class="cell__dots" /></i> Algo anotado</li>}
          {shows((d) => d.log?.flow === 'none') && <li><i class="sw sw--mark"><b class="cell__none" /></i> Sin sangrado</li>}
          {shows((d) => d.fixed) && <li><i class="sw sw--mark"><b class="cell__fixed" /></i> Corregido por ti</li>}
          {shows((d) => d.draft) && <li><i class="sw sw--mark"><b class="cell__draft" /></i> Cambios sin guardar</li>}
        </ul>
        {shows((d) => d.info.fertile) && (
          <p class="warn">La ventana fértil es una estimación por calendario: no sirve para evitar un embarazo.</p>
        )}
        {next && (
          <button class="link next" onClick={() => { going.current = true; onMonth(next.month); }}>
            {next.due ? <>Puede llegar estos días, {next.due}</> : <>Próxima regla: <strong><Fechas from={next.from} to={next.to} /></strong></>}
          </button>
        )}
        {dueUntil(dates, today) && shows((d) => d.inPred) && <p class="muted small">Puede llegar estos días, {dueUntil(dates, today)}.</p>}
        {(view.rest || (!pred && view.cycles.length > 0)) && waitText(view) && (
          <p class="muted small">{view.rest === 'paused' && 'Sin estimaciones por ahora. '}<Espera view={view} onCycles={onCycles} /></p>
        )}
        {!view.cycles.length && <p class="muted small">Toca cualquier día pasado para anotarlo.</p>}
        {pred && !dates && (
          <p class="muted small">
            {today > pred.to
              ? 'La regla no llegó en las fechas que esperaba. Cuando la anotes, volveré a marcar la próxima.'
              : `${wideText(pred, today)} Por eso no marco ningún día.`}
          </p>
        )}
      </div>
    </section>
  );
}
