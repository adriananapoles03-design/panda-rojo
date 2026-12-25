import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { andLogs, correct, db, loadPauses } from '../db';
import { publish, useAsync } from '../hooks';
import { avisar } from '../components/Aviso';
import { Corregir } from '../components/Corregir';
import { Hoja, Opciones } from '../components/Hoja';
import { Informe } from '../components/Informe';
import { Pandito } from '../components/Pandito';
import { ReglaPasada } from '../components/ReglaPasada';
import { alikeText, apartText, askNote, CHARTED, counted, cycleTags, doubtOn, hasUnnoted, isBleeding, isUsual, lookAlike, meanLength, missedText, overview, plural, unsureCycles, untilToday, vagueDays, variationText, waitText, type DayLog } from '../lib/cycle';
import { outfit } from '../lib/collection';
import { inTurn } from '../lib/turns';
import { shortDate } from '../lib/dates';
import { sleepPainInsight } from '../lib/insights';
import type { Pause } from '../lib/pause';
import { buildReport } from '../lib/report';
import type { Symptom } from '../lib/symptoms';
import { settled } from '../navegacion';

/** Panditas y filas del historial a la vista antes de «Ver todos». */
const FEW = 10;
const ROWS = 6;

/**
 * Despliega una lista larga. Al plegarla, el botón sube con ella: la página lo sigue. Al desplegarla con teclado o lector, el
 * foco pasa a lo primero que no se veía (`next`): si no, habría que volver atrás desde el final.
 */
function VerTodos({ total, open, next, onToggle }: { total: number; open: boolean; next: string; onToggle: () => void }) {
  return (
    <button
      class="btn btn--ghost"
      aria-expanded={open}
      onClick={(e) => {
        const button = e.currentTarget;
        onToggle();
        const byKey = !e.detail;
        requestAnimationFrame(() => {
          if (open) button.scrollIntoView({ block: 'center' });
          else if (byKey) document.querySelector<HTMLElement>(next)?.focus();
        });
      }}
    >
      {open ? 'Ver menos' : `Ver todos (${total})`}
    </button>
  );
}

/** `aim`: se llega desde Hoy para ver el pandito recién ganado. */
export function Ciclos({ today, aim }: { today: string; aim: boolean }) {
  const [all] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);
  const [pauses] = useAsync('pauses', loadPauses, [] as Pause[]);
  const [symptoms] = useAsync('symptoms', () => db.symptoms.orderBy('order').toArray(), [] as Symptom[]);
  // El recién llegado se presenta una vez: un salto y un marco. Con movimiento reducido, solo el marco.
  const [fresh] = useState(aim);
  const [lit, setLit] = useState(false);
  const isNew = `${fresh ? 'is-new' : ''} ${lit ? 'is-lit' : ''}`;
  useEffect(() => {
    if (!aim) return;
    const arrived = document.querySelector<HTMLElement>('.is-new');
    arrived?.scrollIntoView({ block: 'center' });
    arrived?.focus({ preventScroll: true });
    setLit(true);
    const t = setTimeout(() => setLit(false), 2000);
    return () => clearTimeout(t);
  }, []);
  const [everyone, setEveryone] = useState(false);
  const [allRows, setAllRows] = useState(false);
  const [fixing, setFixing] = useState('');
  const [adding, setAdding] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [months, setMonths] = useState(6);
  // Las notas se piden cada vez: al cancelar, o tras imprimir, no quedan listas para salir en otra impresión.
  const [notes, setNotes] = useState(false);
  const sent = useRef(false);
  const print = () => {
    addEventListener('afterprint', () => setNotes(false), { once: true });
    window.print();
  };
  // Con años de datos son las cuentas más largas de la app: abrir una hoja no las repite.
  const logs = useMemo(() => untilToday(all, today), [all, today]);
  const view = useMemo(() => overview(all, pauses, today), [all, pauses, today]);
  const report = useMemo(() => buildReport(all, view, today, months, symptoms), [view, months, symptoms]);
  const pattern = useMemo(() => sleepPainInsight(logs), [logs]);
  const { lengths, said } = view;
  const rows = view.cycles.slice(allRows ? 0 : -ROWS).map((c) => ({ ...c, unnoted: hasUnnoted(logs, c.start), vague: vagueDays(logs, c), tags: cycleTags(c), doubt: ['short', 'near'].includes(doubtOn(c.start, view)?.kind ?? '') })).reverse();
  const ask = askNote(view);
  const dropped = logs.filter((l) => l.period === false && isBleeding(l));
  // Un ciclo con una regla sin anotar, o que se pidió no contar, se ve, pero no mueve las cuentas.
  const used = counted(lengths, said);
  const average = meanLength(lengths, said);
  const variation = average === null ? null : variationText(used);
  const missed = missedText(lengths, said, view.rest === 'paused');
  const apart = apartText(view, ROWS);
  const recent = lengths.slice(-CHARTED);
  const outside = view.cycles.slice(0, lengths.length).slice(-CHARTED).map((c) => !c.counts);
  // Una sola frase: lo que duran los últimos dice más que lo que varían todos.
  const alike = alikeText(lengths, said);
  const maxLen = Math.max(35, ...recent);
  // El lienzo mide siempre lo mismo: con pocos ciclos, las barras van en el centro.
  const slot = 300 / Math.max(recent.length, 4);
  const barW = Math.min(28, slot * 0.6);

  const unsure = unsureCycles(view).map((c) => c.start);
  const one = unsure.length === 1;
  const count = (counts?: boolean) => inTurn(() => andLogs(() => correct(unsure.map((start) => [start, { counts }])))).then(([, logs]) => publish('logs', logs));
  // Las dos respuestas, juntas: faltaba una o fue así.
  const confirm = (
    <div class="tabs-inline">
      <button class="btn" onClick={() => setAdding(true)}>{one ? 'Añadir la regla' : 'Añadir una regla'}</button>
      <button
        class="btn"
        onClick={() =>
          count(true).then(
            () => avisar({ text: one ? 'Ese ciclo ya cuenta.' : 'Esos ciclos ya cuentan.', undo: () => count() }),
            () => avisar({ text: 'No se pudo guardar. Prueba otra vez.' }),
          )
        }
      >
        {one ? 'Contar este ciclo' : 'Contar estos ciclos'}
      </button>
    </div>
  );

  return (
    <section class="screen has-report">
      <header class="screen__head">
        <h1 class="title">Ciclos</h1>
        {logs.length > 0 && <button class="btn btn--ghost" onClick={() => { sent.current = false; setNotes(false); setPrinting(true); }}>Informe para la consulta</button>}
      </header>

      {view.rest && (
        <p class="card muted small">{view.rest === 'paused' ? 'Las estimaciones están en pausa. Tu historial sigue aquí, tal como lo anotaste.' : waitText(view)}</p>
      )}

      {lengths.length === 0 && (
        <div class="card empty">
          <Pandito size={132} />
          <h2 class="h2">Tu primer pandito está en camino</h2>
          <p class="muted">
            {rows.length
              ? 'Ya tienes una regla anotada. Cuando empiece la siguiente, aquí verás tu ciclo, su duración y tu primer pandito.'
              : 'Anota tus reglas en Hoy. Al completar un ciclo, aquí verás su duración, tu historial y tu primer pandito.'}
          </p>
          {!rows.length && <button class="btn btn--ghost" onClick={() => setAdding(true)}>Añadir una regla pasada</button>}
        </div>
      )}

      {lengths.length === 1 && (
        <div class={`card empty ${isNew}`} tabIndex={-1}>
          <Pandito mood={outfit(1).mood} size={132} accessory={outfit(1).wears} label="Pandito del ciclo 1" />
          <h2 class="h2">{one ? '¿Falta una regla en medio?' : `Tu primer ciclo duró ${plural(lengths[0], 'día')}`}</h2>
          <p class="muted">{one ? missed : 'Y con él llegó tu primer pandito. Cada ciclo completo suma otro.'}</p>
          {one && confirm}
          {apart && <p class="muted small">Este ciclo no cuenta para las estimaciones. Lo ves en el historial.</p>}
        </div>
      )}

      {lengths.length > 1 && (
        <>
          <div class="card">
            <div class="stats">
              <div><strong>{lengths.length}</strong><span>ciclos completos</span></div>
              <div><strong>{average === null ? '–' : Math.round(average)}</strong><span>días de media</span></div>
              <div>
                <strong>{used.length ? [...new Set([Math.min(...used), Math.max(...used)])].join(' a ') : '–'}</strong>
                <span>{Math.min(...used) < Math.max(...used) ? 'del más corto al más largo' : 'días cada uno'}</span>
              </div>
            </div>
            {(alike ?? variation) && <p class={`muted small ${missed || apart ? '' : 'alone'}`}>{alike ?? variation}</p>}
            {missed && <p class="muted small">{missed}</p>}
            {unsure.length > 0 && confirm}
            {apart && <p class="muted small">{apart}</p>}
          </div>

          {!lookAlike(recent) && (
            <div class="card">
              <h2 class="h2">Duración de los últimos ciclos</h2>
              <svg class="bars" viewBox={`${(slot * recent.length - 300) / 2} 0 300 140`} role="img"
                aria-label={`Duración de ${recent.length} ciclos`}>
                {recent.map((len, i) => {
                  const h = (len / maxLen) * 110;
                  return (
                    <g key={i}>
                      <rect class={`bar ${isUsual(len) ? '' : 'bar--off'} ${outside[i] ? 'bar--out' : ''}`} x={(i + 0.5) * slot - barW / 2} y={118 - h} width={barW} height={h} rx="4" />
                      <text x={(i + 0.5) * slot} y="136" text-anchor="middle" text-decoration={outside[i] ? 'line-through' : undefined}>{len}</text>
                    </g>
                  );
                })}
              </svg>
              {!recent.every(isUsual) && <p class="muted small">Las barras punteadas se salen de 21 a 35 días, lo habitual en adultas.</p>}
              {outside.includes(true) && <p class="muted small">Las tenues, con el número tachado, no cuentan para la media ni las fechas.</p>}
            </div>
          )}
        </>
      )}

      {rows.length > 0 && (
        <div class="card">
          {/* Arriba, para que siga a mano con el historial desplegado. */}
          <header class="card__head">
            <h2 id="historial" class="h2" tabIndex={-1}>Historial</h2>
            <button class="link" onClick={() => setAdding(true)}>Añadir una regla pasada</button>
          </header>
          <p class="muted small">Toca una fecha si hay algo que corregir.</p>
          {/* Aún no es una fila: no cuenta hasta que se sepa. */}
          {ask && (
            <p class="fix">
              <span>{ask.text}</span>
              <button class="link" onClick={() => setFixing(view.asking!.start)}>{ask.action}</button>
            </p>
          )}
          <table class="table table--fix">
            <thead>
              <tr><th>Inicio</th><th>Ciclo</th><th>Regla</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.start}>
                  <td>
                    <button class="link" aria-label={`Corregir la regla del ${shortDate(r.start, true)}`} onClick={() => setFixing(r.start)}>{shortDate(r.start, true)}</button>
                    {r.tags.map((t) => <small key={t}>{t}</small>)}
                    {r.vague > 0 && <small>{r.vague === r.days ? 'Regla sin detallar' : 'Con días sin detallar'}</small>}
                    {r.doubt && <small>¿Es una regla?</small>}
                  </td>
                  <td>{r.length ? plural(r.length, 'día') : 'en curso'}</td>
                  <td>{r.atLeast && 'al menos '}<span class="nowrap">{plural(r.days, 'día')}{r.unnoted && '*'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.some((r) => r.unnoted) && (
            <p class="muted small">* Entre medias hay algún día con el sangrado sin anotar, que no es lo mismo que «Ninguno».</p>
          )}
          {view.cycles.length > ROWS && <VerTodos total={view.cycles.length} open={allRows} next={`.table--fix tbody tr:nth-child(${ROWS + 1}) .link`} onToggle={() => setAllRows(!allRows)} />}
        </div>
      )}

      {dropped.length > 0 && (
        <div class="card">
          <h2 class="h2">No son reglas</h2>
          <p class="muted small">Me dijiste que estos sangrados no lo son. Siguen anotados.</p>
          <ul class="list">
            {dropped.map((l) => (
              <li key={l.date}>
                <span>{shortDate(l.date, true)}</span>
                <button class="btn btn--ghost" aria-label={`Cambiar el sangrado del ${shortDate(l.date, true)}`} onClick={() => setFixing(l.date)}>Cambiar</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {lengths.length > 1 && (
        <div class="card">
          <h2 class="h2">Colección de panditas</h2>
          <p class="muted small">Cada ciclo completo suma un pandito, y cada seis estrena conjunto.</p>
          <div class="collection">
            {lengths.map((_, i) => {
              const n = lengths.length - i;
              const { mood, wears, turn, back, milestone } = outfit(n);
              return (
                (everyone || i < FEW) && (
                  <span key={n} class={`${milestone ? 'is-milestone' : ''} ${i ? '' : isNew}`} style={{ background: `${back}33` }} tabIndex={i === FEW || (fresh && !i) ? -1 : undefined}>
                    <Pandito mood={mood} size={58} accessory={wears} turn={turn} label={`Pandito del ciclo ${n}${milestone ? ', especial' : ''}`} />
                  </span>
                )
              );
            })}
          </div>
          {lengths.length > FEW && <VerTodos total={lengths.length} open={everyone} next={`.collection > :nth-child(${FEW + 1})`} onToggle={() => setEveryone(!everyone)} />}
        </div>
      )}

      {pattern && (
        <div class="card">
          <h2 class="h2">Patrones</h2>
          <p class="plain">{pattern}</p>
          <p class="muted small">Que coincidan no significa que una cosa cause la otra.</p>
        </div>
      )}

      {adding && <ReglaPasada logs={all} view={view} pauses={pauses} today={today} onClose={() => setAdding(false)} />}
      {fixing && <Corregir key={fixing} date={fixing} logs={all} view={view} back="#historial" onClose={() => setFixing('')} />}
      {printing && (
        <Hoja title="Informe para la consulta" held={notes} onClose={() => { setPrinting(false); if (sent.current) settled(print); else setNotes(false); }}>
          <p class="muted small">Fechas, sangrado, dolor, síntomas y medicación, tal como los anotaste. Sin colección ni patrones.</p>
          <Opciones
            legend="¿De cuánto tiempo?"
            value={months}
            onPick={setMonths}
            options={[{ value: 3, label: '3 meses' }, { value: 6, label: '6 meses' }, { value: 12, label: '12 meses' }, { value: 0, label: 'Todo' }]}
          />
          <label class="opt">
            <input type="checkbox" checked={notes} onClick={(e) => setNotes(e.currentTarget.checked)} />
            <span>Incluir mis notas<small>Son personales: solo salen si lo marcas.</small></span>
          </label>
          <form method="dialog" class="tabs-inline">
            <button class="btn">Cancelar</button>
            <button type="button" class="btn btn--primary" onClick={(e) => { sent.current = true; e.currentTarget.closest('dialog')!.close(); }}>Imprimir o PDF</button>
          </form>
        </Hoja>
      )}
      <Informe report={report} notes={notes} paused={view.rest === 'paused'} />
    </section>
  );
}
