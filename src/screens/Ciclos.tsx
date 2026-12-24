import { db } from '../db';
import { useAsync } from '../hooks';
import { ACCESSORIES, Pandito } from '../components/Pandito';
import { counted, cycleLengths, isUsual, meanLength, missedText, periodLength, periodStarts, plural, untilToday, variationText, type DayLog } from '../lib/cycle';
import { parseISO } from '../lib/dates';
import { allMedications, medicationFact, sleepPainInsight } from '../lib/insights';

const fmt = (iso: string) => parseISO(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export function Ciclos({ today }: { today: string }) {
  const [all] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);
  const logs = untilToday(all, today);
  const starts = periodStarts(logs);
  const lengths = cycleLengths(starts);
  const rows = starts.slice(0, -1).map((start, i) => ({
    start,
    cycle: lengths[i],
    days: periodLength(logs, start),
  })).reverse();
  // Un ciclo con una regla sin anotar se ve, pero no mueve las cuentas.
  const used = counted(lengths);
  const average = meanLength(lengths);
  const variation = average === null ? null : variationText(used);
  const missed = missedText(lengths);
  const recent = lengths.slice(-12);
  const maxLen = Math.max(35, ...recent);
  const slot = 300 / Math.max(recent.length, 4);
  const barW = Math.min(28, slot * 0.6);

  const insights = [sleepPainInsight(logs), ...allMedications(logs).map((m) => medicationFact(logs, m))].filter(
    (x) => x !== null,
  );

  return (
    <section class="screen">
      <header class="screen__head">
        <h1 class="title">Ciclos</h1>
        {lengths.length > 0 && (
          <button class="btn btn--ghost no-print" onClick={() => window.print()}>Imprimir informe</button>
        )}
      </header>

      {lengths.length === 0 && (
        <div class="card empty">
          <Pandito size={132} />
          <h2 class="h2">Tu primer pandito está en camino</h2>
          <p class="muted">
            {starts.length
              ? 'Ya tienes un periodo anotado. Cuando empiece el siguiente, aquí verás tu ciclo, su duración y tu primer pandito.'
              : 'Anota tus periodos en Hoy. Al completar un ciclo, aquí verás su duración, tu historial y tu primer pandito.'}
          </p>
        </div>
      )}

      {lengths.length > 0 && (
        <>
          <div class="card">
            <div class="stats">
              <div><strong>{lengths.length}</strong><span>{lengths.length === 1 ? 'ciclo completo' : 'ciclos completos'}</span></div>
              <div><strong>{average === null ? '–' : Math.round(average)}</strong><span>días de media</span></div>
              <div>
                <strong>{Math.min(...used)}–{Math.max(...used)}</strong>
                <span>rango (días)</span>
              </div>
            </div>
            {variation && <p class="muted small">{variation}</p>}
            {missed && <p class="muted small">{missed}</p>}
          </div>

          <div class="card">
            <h2 class="h2">Duración de los últimos ciclos</h2>
            <svg class="bars" viewBox={`0 0 ${slot * recent.length} 140`} role="img"
              aria-label={`Duración de ${recent.length} ciclos`}>
              {recent.map((len, i) => {
                const h = (len / maxLen) * 110;
                return (
                  <g key={i}>
                    <rect class={`bar ${isUsual(len) ? '' : 'bar--off'}`} x={(i + 0.5) * slot - barW / 2} y={118 - h} width={barW} height={h} rx="4" />
                    <text x={(i + 0.5) * slot} y="136" text-anchor="middle">{len}</text>
                  </g>
                );
              })}
            </svg>
            {!recent.every(isUsual) && <p class="muted small">Las barras punteadas se salen de 21 a 35 días, lo habitual en adultas.</p>}
          </div>

          <div class="card">
            <h2 class="h2">Colección de panditas</h2>
            <p class="muted small">Cada ciclo completo suma un pandito a tu colección.</p>
            <div class="collection">
              {lengths.map((_, i) => (
                <Pandito key={i} mood="happy" size={58} accessory={ACCESSORIES[i % ACCESSORIES.length]}
                  label={`Pandito del ciclo ${i + 1}`} />
              ))}
            </div>
          </div>
        </>
      )}

      {insights.length > 0 && (
        <div class="card">
          <h2 class="h2">Patrones</h2>
          <p class="muted small">Salen de lo que anotas. Dos cosas pueden coincidir sin que una cause la otra.</p>
          <ul class="list">
            {insights.map((ins) => (
              <li key={ins.text}><span>{ins.text}</span></li>
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <div class="card">
          <h2 class="h2">Historial</h2>
          <table class="table">
            <thead>
              <tr><th>Inicio</th><th>Ciclo</th><th>Regla</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.start}>
                  <td>{fmt(r.start)}</td>
                  <td>{plural(r.cycle, 'día')}</td>
                  <td>{plural(r.days, 'día')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
