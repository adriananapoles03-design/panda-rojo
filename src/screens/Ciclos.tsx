import { db } from '../db';
import { useAsync } from '../hooks';
import { ACCESSORIES, Pandito } from '../components/Pandito';
import { cycleLengths, mean, periodLength, periodStarts, stdDev, type DayLog } from '../lib/cycle';
import { parseISO } from '../lib/dates';
import { allMedications, medicationPainInsight, sleepPainInsight } from '../lib/insights';

const fmt = (iso: string) => parseISO(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export function Ciclos() {
  const [logs] = useAsync(() => db.logs.toArray(), [] as DayLog[]);
  const starts = periodStarts(logs);
  const lengths = cycleLengths(starts);
  const rows = starts.slice(0, -1).map((start, i) => ({
    start,
    cycle: lengths[i],
    days: periodLength(logs, start),
  }));
  const recent = lengths.slice(-12);
  const maxLen = Math.max(35, ...recent);
  const minLen = Math.min(21, ...recent);

  return (
    <section class="screen">
      <header class="screen__head">
        <p class="eyebrow">Ciclos</p>
        <button class="btn btn--ghost no-print" onClick={() => window.print()}>Imprimir informe</button>
      </header>

      <div class="card">
        <div class="stats">
          <div><strong>{lengths.length}</strong><span>ciclos completos</span></div>
          <div><strong>{lengths.length ? Math.round(mean(lengths)) : '–'}</strong><span>días de media</span></div>
          <div>
            <strong>{lengths.length ? `${Math.min(...lengths)}–${Math.max(...lengths)}` : '–'}</strong>
            <span>rango (días)</span>
          </div>
        </div>
        {lengths.length > 1 && (
          <p class="muted small">Variabilidad (desviación estándar): {stdDev(lengths).toFixed(1)} días.</p>
        )}
      </div>

      <div class="card">
        <h2 class="h2">Duración de los últimos ciclos</h2>
        {recent.length === 0 ? (
          <p class="muted">Aún no hay ciclos completos. Hace falta registrar dos inicios de periodo.</p>
        ) : (
          <svg class="bars" viewBox={`0 0 ${recent.length * 28} 140`} preserveAspectRatio="none" role="img"
            aria-label={`Duración de ${recent.length} ciclos`}>
            {recent.map((len, i) => {
              const h = ((len - minLen + 2) / (maxLen - minLen + 2)) * 110;
              return (
                <g key={i}>
                  <rect class={`bar ${len < 21 || len > 35 ? 'bar--off' : ''}`} x={i * 28 + 6} y={120 - h} width="16" height={h} rx="4" />
                  <text x={i * 28 + 14} y="134" text-anchor="middle">{len}</text>
                </g>
              );
            })}
          </svg>
        )}
        {recent.length > 0 && <p class="muted small">Las barras en gris están fuera del rango habitual de 21 a 35 días.</p>}
      </div>

      <div class="card">
        <h2 class="h2">Colección de panditas</h2>
        <p class="muted small">Cada ciclo completo suma un pandito nuevo.</p>
        {lengths.length === 0 ? (
          <p class="muted">Tu primer pandito llega al completar tu primer ciclo.</p>
        ) : (
          <div class="collection">
            {lengths.map((_, i) => (
              <Pandito key={i} mood="happy" size={58} accessory={ACCESSORIES[i % ACCESSORIES.length]}
                label={`Pandito del ciclo ${i + 1}`} />
            ))}
          </div>
        )}
      </div>

      <div class="card">
        <h2 class="h2">Patrones</h2>
        <p class="muted small">Asociaciones observadas en tus registros, no causas. Necesitan datos suficientes para aparecer.</p>
        <ul class="list">
          {[sleepPainInsight(logs), ...allMedications(logs).map((m) => medicationPainInsight(logs, m))]
            .filter((x): x is NonNullable<typeof x> => x !== null)
            .map((ins) => (
              <li key={ins.kind + ins.text}><span>{ins.text}</span></li>
            ))}
        </ul>
        {sleepPainInsight(logs) === null && allMedications(logs).length === 0 && (
          <p class="muted">Todavía no hay suficientes días para mostrar patrones.</p>
        )}
      </div>

      <div class="card">
        <h2 class="h2">Historial</h2>
        {rows.length === 0 ? (
          <p class="muted">Sin ciclos completos todavía.</p>
        ) : (
          <table class="table">
            <thead>
              <tr><th>Inicio</th><th>Ciclo</th><th>Sangrado</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.start}>
                  <td>{fmt(r.start)}</td>
                  <td>{r.cycle} días</td>
                  <td>{r.days} días</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
