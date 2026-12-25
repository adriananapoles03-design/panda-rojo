// Corregir una regla o un ciclo. Se abre igual desde el día y desde el historial, y se aplica al tocar.
import { useState } from 'preact/hooks';
import { andLogs, correct } from '../db';
import { updateCare } from '../device';
import { publish, refresh, SLOW_TEXT, useSlow } from '../hooks';
import { recounted } from '../lib/care';
import { countCycles, countNoted, cycleOf, doubtOn, isBleeding, longBefore, MIN_CYCLE_DAYS, plural, type DayLog, type Fix, type Overview } from '../lib/cycle';
import { diffDays, shortDate, todayISO } from '../lib/dates';
import { inTurn } from '../lib/turns';
import { Hoja, Opciones } from './Hoja';

interface Props {
  date: string;
  logs: DayLog[];
  view: Overview;
  back?: string;
  onClose: () => void;
}

export function Corregir({ date, logs, view, back, onClose }: Props) {
  const [error, setError] = useState('');
  const slow = useSlow();
  const log = logs.find((l) => l.date === date);
  const cycle = view.cycles.find((c) => c.start === date);
  const inside = !cycle && cycleOf(date, view);
  const before = [...view.cycles].reverse().find((c) => c.start < date);

  // Lo que se ofrece se decide al abrir: así nada se mueve bajo el dedo al contestar.
  const [first] = useState(() => ({
    doubt: doubtOn(date, view),
    long: longBefore(date, view),
    inside: inside ? inside.start : undefined,
    replaces: !cycle && before && diffDays(before.start, date) < MIN_CYCLE_DAYS ? before.start : undefined,
    length: cycle?.length,
  }));
  const last = first.long ? view.cycles.find((c) => c.start === first.long!.start) : undefined;
  const part = first.inside ?? (inside ? inside.start : undefined);
  const changed = log?.period !== undefined || cycle?.said !== undefined || last?.said !== undefined;

  // Puede haberse quitado en otra ventana con la hoja abierta.
  const dry = !isBleeding(log);

  const fix = async (...changes: [string, Fix][]) => {
    try {
      const [, all] = await inTurn(() => andLogs(() => correct(changes)));
      updateCare((care) => recounted(care, countNoted(view), countCycles(all, todayISO())));
      publish('logs', all);
      setError('');
    } catch {
      setError('No se pudo corregir. Todo sigue como estaba: prueba otra vez.');
      void refresh('logs');
    }
  };

  return (
    <Hoja title={`Sangrado del ${shortDate(date, true)}`} back={back} onClose={onClose}>
      {dry && <p class="status" role="status">Este día ya no tiene sangrado anotado, así que no hay nada que corregir.</p>}
      {!dry && first.doubt?.kind === 'near' && (
        <p class="muted small">A uno o dos días hay un sangrado que dijiste que no es una regla. ¿Este sí lo es? Tú lo sabes mejor.</p>
      )}
      {!dry && first.doubt?.kind === 'short' && (
        <p class="muted small">Empezó {first.doubt.days} días después de tu regla anterior. Puede ser otra regla o un sangrado suelto: tú lo sabes mejor.</p>
      )}
      {last && (
        <Opciones
          legend={`El ciclo anterior duró ${last.length ?? first.long!.length} días. ¿Faltó anotar alguna regla?`}
          disabled={dry}
          value={last.counts}
          onPick={(counts) => fix([last.start, { counts, gap: !counts }])}
          options={[
            { value: false, label: 'Puede que sí: no cuentes ese ciclo', hint: 'Si recuerdas cuándo fue, añádela en Ciclos, con «Añadir una regla pasada».' },
            { value: true, label: 'No, duró eso: cuéntalo' },
          ]}
        />
      )}
      <Opciones
        legend="¿Qué es este sangrado?"
        disabled={dry}
        // Mientras no se sepa, nada sale elegido.
        value={view.asking?.start === date ? '' : cycle ? 'start' : inside ? 'part' : 'no'}
        onPick={(v) => fix([date, { period: v === 'part' ? undefined : v === 'start' }])}
        options={[
          ...(part ? [{ value: 'part', label: `Sigue la regla del ${shortDate(part)}` }] : []),
          { value: 'start', label: part ? 'Mi regla empezó este día' : 'Es mi regla', hint: first.replaces && `La del ${shortDate(first.replaces)} dejará de contar.` },
          { value: 'no', label: 'No es una regla', hint: 'Sigue anotado, pero no cuenta como regla.' },
        ]}
      />
      {first.length && (
        <Opciones
          legend={`Este ciclo duró ${plural(cycle?.length ?? first.length, 'día')}. ¿Lo cuento para la media y las fechas?`}
          disabled={dry || !cycle}
          value={cycle?.counts}
          onPick={(counts) => fix([date, { counts }])}
          options={[{ value: true, label: 'Sí, cuéntalo' }, { value: false, label: 'No contar este ciclo' }]}
        />
      )}
      {error ? <p class="status" role="alert">{error}</p> : slow && <p class="status" role="status">{SLOW_TEXT}</p>}
      <form method="dialog" class="tabs-inline">
        <button
          type="button"
          class="btn"
          disabled={dry || !changed}
          onClick={(e) => {
            // Se apaga al terminar: el foco sigue dentro de la hoja.
            e.currentTarget.closest('dialog')!.querySelector('h2')!.focus({ preventScroll: true });
            fix([date, { period: undefined, counts: undefined }], ...(last ? [[last.start, { counts: undefined }] as [string, Fix]] : []));
          }}
        >
          Restablecer
        </button>
        <button class="btn btn--primary">Listo</button>
      </form>
    </Hoja>
  );
}
