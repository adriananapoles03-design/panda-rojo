// Informe para la consulta. Solo existe en papel: en pantalla está oculto. Hechos, sin interpretar.
import { shortDate, shortRange } from '../lib/dates';
import { plural, type Flow } from '../lib/cycle';
import type { Report } from '../lib/report';
import type { Symptom } from '../lib/symptoms';

const FLOW: Record<Flow, string> = { none: 'ninguno', spotting: 'manchado', some: 'sin detallar', light: 'leve', medium: 'medio', heavy: 'abundante' };
const LEVELS = ['leve', 'moderado', 'intenso'];
const day = (iso: string) => shortDate(iso, true);

export function Informe({ report: r, symptoms, notes, paused }: { report: Report; symptoms: Symptom[]; notes: boolean; paused: boolean }) {
  const some = (test: (c: Report['cycles'][number]) => boolean) => r.cycles.some(test);
  const { summary } = r;
  return (
    <article class="report">
      <h1>Informe del ciclo</h1>
      <p><strong>Del {shortRange(r.from, r.to, true).join(' al ')}</strong> · Hecho el {day(r.to)}</p>
      <p>
        Hay algo anotado en {r.days} de {plural(r.span, 'día')}.
        {summary && (
          <>
            {' '}Duración de {summary.n === 1 ? 'un ciclo completo' : `${summary.n} ciclos completos`}: {summary.min === summary.max ? plural(summary.min, 'día') : `de ${summary.min} a ${summary.max} días`}
            {summary.n > 1 && summary.mean !== null && `, media ${summary.mean}`}.
          </>
        )}
        {paused && ' Las estimaciones están en pausa; aquí solo va lo anotado.'}
      </p>

      <h2>Ciclos que empezaron en este periodo</h2>
      {r.cycles.length ? (
        <>
          <table class={`table ${r.cycles.length > 20 ? 'is-long' : ''}`}>
            <thead>
              <tr><th>Inicio</th><th>Duración</th><th>Días de regla</th><th>Días de sangrado abundante</th><th>Peor dolor, de 0 a 10</th><th>Días de sangrado fuera de la regla</th></tr>
            </thead>
            <tbody>
              {r.cycles.map((c) => (
                <tr key={c.start}>
                  <td>{day(c.start)}{c.fixed && ' †'}</td>
                  <td class="nowrap">{c.length ? plural(c.length, 'día') : 'en curso'}{!c.counts && ' ‡'}</td>
                  <td class="nowrap">{c.atLeast && 'al menos '}{c.days}{c.atLeast && ' ¶'}{c.unnoted && ' *'}</td>
                  <td>{c.vague && !c.heavy ? 'sin detallar' : c.heavy}{c.vague && ' §'}</td>
                  <td>{c.pain ?? 'sin anotar'}</td>
                  <td>{c.other}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {some((c) => c.unnoted) && <p class="small">* Con algún día sin anotar entre medias.</p>}
          {some((c) => !!c.atLeast) && <p class="small">¶ No se anotó cuánto duró.</p>}
          {some((c) => c.fixed) && <p class="small">† Inicio indicado a mano.</p>}
          {some((c) => !!c.vague) && <p class="small">§ Hay días de regla anotados sin decir cuánto sangrado hubo.</p>}
          {some((c) => !c.counts) && <p class="small">‡ No entra en la duración ni en la media de arriba.</p>}
        </>
      ) : (
        <p>Ninguno anotado.</p>
      )}

      {r.asking && <p>Desde el {day(r.asking)} hay sangrado sin confirmar si es una regla: lo anotado desde ese día no cuenta en la tabla.</p>}

      {r.other.length + r.edge > 0 && (
        <section>
          <h2>Sangrado fuera de la regla</h2>
          <p>{r.other.length ? r.other.map((o) => `${day(o.date)} (${FLOW[o.flow]})`).join(', ') : 'Ninguno anotado'}.</p>
          {r.edge > 0 && <p class="small">Aparte, {plural(r.edge, 'día')} de manchado justo antes o después de una regla.</p>}
        </section>
      )}

      {r.symptoms.length > 0 && (
        <section>
          <h2>Síntomas</h2>
          <table class="table">
            <thead><tr><th>Síntoma</th><th>Días</th>{LEVELS.map((l) => <th key={l}>{l[0].toUpperCase() + l.slice(1)}</th>)}</tr></thead>
            <tbody>
              {r.symptoms.map((s) => (
                <tr key={s.id}><td>{symptoms.find((x) => x.id === s.id)?.name ?? 'Síntoma quitado'}</td><td>{s.days}</td>{s.levels.map((n, i) => <td key={i}>{n}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {r.medication.length > 0 && (
        <section>
          <h2>Medicación</h2>
          <p>{r.medication.map((m) => `${m.name}: ${plural(m.days, 'día')}`).join(' · ')}.</p>
        </section>
      )}

      {notes && r.notes.length > 0 && (
        <section class="is-long">
          <h2>Notas</h2>
          {r.notes.map((n) => <p key={n.date} class="report__note"><strong>{day(n.date)}.</strong> {n.text}</p>)}
        </section>
      )}

      <p class="small">Datos anotados por la propia persona en Panda Rojo. No es un diagnóstico.</p>
    </article>
  );
}
