import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { db, deleteLog, restoreLog, saveLog } from '../db';
import { getCare, makeCopy, protect, setCare } from '../device';
import { arrowKeys, refresh, useAsync, useConfirm } from '../hooks';
import { avisar, retirarAviso } from '../components/Aviso';
import { Carita, FEELINGS, Pandito, type Mood } from '../components/Pandito';
import {
  basisText,
  lateNote,
  pastNote,
  periodStarts,
  phaseName,
  phaseOn,
  predictNext,
  untilToday,
  type DayLog,
  type Flow,
  type SymptomEntry,
} from '../lib/cycle';
import { copyAge, oldestSave, postponed, remindCopy, shown } from '../lib/care';
import { parseISO, todayISO } from '../lib/dates';
import { draftToLog, keepDraft, parseDrafts, pendingDrafts, sameDraft, toDraft, withDraft, type Draft } from '../lib/drafts';
import { parseSleep, showSleep, stepSleep, toggle } from '../lib/fields';
import { hasMedication, recentMedications, toggleMedication } from '../lib/medication';
import { zeroEdge } from '../lib/slider';
import { symptomsFor, type Symptom } from '../lib/symptoms';

export const FLOWS: { value: Flow; label: string }[] = [
  { value: 'none', label: 'Ninguno' },
  { value: 'spotting', label: 'Manchado' },
  { value: 'light', label: 'Leve' },
  { value: 'medium', label: 'Medio' },
  { value: 'heavy', label: 'Abundante' },
];

/** Ancho del tirador del dolor, en px, y teclas que anotan un 0 cuando aún no hay nada. */
const THUMB = 28;
const ZERO_KEYS = ['Home', 'ArrowLeft', 'ArrowDown', 'PageDown', 'Enter', ' '];

const SEVERITY = ['leve', 'moderado', 'intenso'];

const DRAFTS_KEY = 'panda-rojo:borradores';

function readDrafts() {
  try {
    return parseDrafts(localStorage.getItem(DRAFTS_KEY));
  } catch {
    return parseDrafts(null);
  }
}

/** Cambios sin guardar por día: sobreviven al cambiar de pestaña o de fecha y al cerrar la app. */
export const drafts = readDrafts();

function setDraftFor(date: string, draft?: Draft) {
  if (draft) drafts.set(date, draft);
  else drafts.delete(date);
  try {
    // Se relee antes: otra copia abierta de la app puede tener los suyos.
    const text = withDraft(localStorage.getItem(DRAFTS_KEY), date, draft);
    if (text) localStorage.setItem(DRAFTS_KEY, text);
    else localStorage.removeItem(DRAFTS_KEY);
  } catch {
    // Sin almacenamiento, el borrador sigue vivo mientras la app esté abierta.
  }
}

/** Días que se están guardando: hasta terminar no se sabe con qué comparar su borrador. */
const saving: string[] = [];

export function moodFromEnergy(energy?: number): Mood {
  if (energy === undefined) return 'calm';
  if (energy >= 4) return 'happy';
  if (energy <= 2) return 'tired';
  return 'calm';
}

/** Texto corto de fecha en español, por ejemplo "26 dic". */
export const shortDate = (iso: string) =>
  parseISO(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });

interface Props {
  date: string;
  today: string;
  onDate: (d: string) => void;
}

export function Hoy({ date, today, onDate }: Props) {
  const [logs, reloadLogs] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);
  const [symptoms] = useAsync('symptoms', () => db.symptoms.orderBy('order').toArray(), [] as Symptom[]);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const timer = useRef<number | undefined>(undefined);
  const bar = useRef<HTMLDivElement>(null);
  const [asking, confirm] = useConfirm();
  // Lo tecleado en las horas de sueño hasta salir del campo: «7,» vale 7, pero aún se está escribiendo.
  const [typed, setTyped] = useState<string>();
  const painBefore = useRef<number | undefined>(undefined);

  const current = logs.find((l) => l.date === date);
  const [draft, setDraft] = useState<Draft>(() => drafts.get(date) ?? toDraft(current));
  useLayoutEffect(() => {
    setDraft(drafts.get(date) ?? toDraft(current));
    // Se rehace solo al cambiar de día o al recargar los registros.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, logs]);
  useEffect(() => {
    setStatus('idle');
    return () => clearTimeout(timer.current);
  }, [date]);

  const past = untilToday(logs, today);
  const starts = periodStarts(past);
  const pred = predictNext(starts);
  const info = phaseOn(date, past, starts, pred);
  // En un día pasado la próxima menstruación no viene a cuento.
  const note = pred && date < today ? pastNote(info) : undefined;
  const future = date > today;
  // La estimación caducó: también al mirar un día futuro.
  const late = pred && info.late && today > pred.to;
  const painLabel = `El peor dolor ${date === today ? 'de hoy' : 'del día'}`;
  const mood = moodFromEnergy(draft.energy);
  const sleepText = typed !== undefined && parseSleep(typed) === draft.sleepHours ? typed : showSleep(draft.sleepHours);
  // También los ya guardados: uno quitado de la lista no desaparece de golpe al desmarcarlo.
  const chips = symptomsFor(symptoms, [...new Set([...(current?.symptoms ?? []), ...draft.symptoms].map((s) => s.id))]);
  const usual = recentMedications(logs, today);
  const dirty = !sameDraft(draft, toDraft(current));

  const pending = pendingDrafts(drafts, logs, today).filter((d) => d !== date);
  const last = pending[pending.length - 1];

  // Recordatorio de copia: se decide al pintar para que nada salte después.
  const [, repaint] = useState({});
  const remind = date === today && remindCopy(getCare(), oldestSave(logs), today);
  useEffect(() => {
    if (remind) setCare(shown(getCare(), today));
  }, [remind, today]);

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    const next = { ...(drafts.get(date) ?? draft), [key]: value };
    setDraftFor(date, !saving.includes(date) && sameDraft(next, toDraft(current)) ? undefined : next);
    setDraft(next);
    retirarAviso(`cambios ${date}`); // deshacer pisaría lo nuevo
    clearTimeout(timer.current);
    setStatus('idle');
  };

  const cycleSymptom = (id: string) => {
    const found = draft.symptoms.find((s) => s.id === id);
    let next: SymptomEntry[];
    if (!found) next = [...draft.symptoms, { id, severity: 1 }];
    else if (found.severity < 3)
      next = draft.symptoms.map((s) => (s.id === id ? { ...s, severity: (s.severity + 1) as 1 | 2 | 3 } : s));
    else next = draft.symptoms.filter((s) => s.id !== id);
    setField('symptoms', next);
  };

  const discard = () => {
    setDraftFor(date);
    setDraft(toDraft(current));
    setTyped(undefined);
    setStatus('idle');
    avisar({
      text: 'Cambios descartados.',
      tag: `cambios ${date}`,
      undo: () => {
        setDraftFor(date, draft);
        return refresh('logs');
      },
    });
  };

  /** Borra el día. Deshacer devuelve el registro exacto y, si los había, los cambios sin guardar. */
  const remove = async (text: string, unsaved?: Draft) => {
    let before: DayLog | undefined;
    try {
      before = await deleteLog(date);
    } catch {
      return avisar({ text: 'No se pudo borrar. Todo sigue como estaba.' });
    }
    setDraftFor(date);
    setTyped(undefined);
    await refresh('logs');
    avisar({
      text,
      tag: `borrado ${date}`,
      undo: async () => {
        if (before) await restoreLog(before);
        if (unsaved && !drafts.has(date)) setDraftFor(date, unsaved);
        await refresh('logs');
      },
    });
  };

  const save = async () => {
    const next = draftToLog(date, draft);
    clearTimeout(timer.current);
    if (!next) {
      if (current) return remove(`El ${shortDate(date)} quedó sin nada anotado y lo he quitado.`);
      setDraftFor(date);
      setDraft(toDraft(undefined));
      return avisar({ text: 'Aún no hay nada que guardar.', tag: `cambios ${date}` });
    }
    // Si algo cambia mientras se guarda, ese cambio sigue pendiente.
    const settle = (log?: DayLog) => setDraftFor(date, keepDraft(drafts.get(date), draft, log));
    saving.push(date);
    try {
      const log = await saveLog(next);
      settle(log);
      await reloadLogs().catch(() => undefined);
      settle(log);
    } catch {
      setStatus('error');
      return;
    } finally {
      saving.splice(saving.indexOf(date), 1);
    }
    retirarAviso(`borrado ${date}`);
    protect();
    if (drafts.has(date)) return setStatus('idle');
    // Guardar desaparece: el foco se queda en la barra.
    if (bar.current?.contains(document.activeElement)) bar.current.focus({ preventScroll: true });
    setStatus('saved');
    navigator.vibrate?.(12);
    timer.current = window.setTimeout(() => setStatus('idle'), 1800);
  };

  const dateTitle = parseISO(date).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section class="screen">
      <header class="screen__head">
        <h1 class="title">{dateTitle}</h1>
        {date !== today && (
          <button class="link" onClick={() => onDate(todayISO())}>Ir a hoy</button>
        )}
      </header>

      {last && (
        <p class="pending">
          Dejaste el {shortDate(last)}{pending.length > 1 && ` y ${pending.length - 1} más`} sin guardar
          <button class="link" aria-label={`Abrir el ${shortDate(last)}`} onClick={() => onDate(last)}>Abrir</button>
        </p>
      )}

      <div class="card hero">
        <Pandito mood={mood} size={128} />
        <div class="hero__text">
          <p class="phase">{phaseName(info.phase)}</p>
          {info.cycleDay && <p class="muted">Día {info.cycleDay} del ciclo</p>}
          {info.outside && <p class="muted">Sangrado fuera de la regla</p>}
          {info.fertile && (
            <>
              <p class="pill pill--fertile">Ventana fértil estimada</p>
              <p class="warn">Es una estimación por calendario: no sirve para evitar un embarazo.</p>
            </>
          )}
          {late ? null : note !== undefined ? (
            note && <p class="muted">{note}</p>
          ) : pred ? (
            <p class="muted">
              Próxima menstruación
              <br />
              <strong class="nowrap">{shortDate(pred.from)} – {shortDate(pred.to)}</strong>
              <br />
              {pred.wide ? 'Tus ciclos varían mucho; aún no puedo afinar.' : basisText(pred)}
            </p>
          ) : (
            <p class="muted">
              {starts.length
                ? 'Primer periodo anotado. Con el siguiente podré estimar fechas.'
                : 'Anota el sangrado de cada día. Con dos periodos podré estimar el siguiente.'}
            </p>
          )}
        </div>
        {late && (
          <p class="hero__late">
            <strong>
              La esperaba entre el {pred.from.slice(0, 7) === pred.to.slice(0, 7) ? parseISO(pred.from).getDate() : shortDate(pred.from)} y el{' '}
              {shortDate(pred.to)}.
            </strong>
            {lateNote(pred, today)}
          </p>
        )}
      </div>

      {remind && (
        <div class="card remind">
          <p>
            {getCare().last
              ? `Tu última copia es de ${copyAge(getCare().last, today)}.`
              : 'Aún no tienes ninguna copia de lo que anotas.'}{' '}
            Si algún día cambias o pierdes el móvil, con ella lo recuperas. Lleva datos de salud sin cifrar.
          </p>
          <div class="remind__row">
            <button class="btn btn--ghost" onClick={() => { setCare(postponed(getCare(), today)); repaint({}); }}>Ahora no</button>
            <button class="btn" onClick={async () => { avisar({ text: await makeCopy() }); repaint({}); }}>Hacer copia</button>
          </div>
        </div>
      )}

      {future && (
        <p class="card muted">
          {current
            ? 'Este día aún no ha llegado, así que no cuenta para las estimaciones. Si quieres, corrige lo que anotaste.'
            : 'Este día aún no ha llegado. Cuando llegue, aquí podrás anotar cómo te sientes.'}
        </p>
      )}

      {(!future || current) && (
        <>
          <div class="card">
            <h2 class="h2">Sangrado{!draft.flow && <span class="unset"> · sin anotar</span>}</h2>
            <div class="segmented" role="radiogroup" aria-label="Sangrado" onKeyDown={arrowKeys}>
              {FLOWS.map((f) => (
                <button
                  key={f.value}
                  class={`seg ${draft.flow === f.value ? `is-on flow--${f.value}` : ''}`}
                  role="radio"
                  aria-checked={draft.flow === f.value}
                  tabIndex={f.value === (draft.flow ?? 'none') ? 0 : -1}
                  onClick={() => setField('flow', toggle(draft.flow, f.value))}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div class="card">
            <div class="field">
              <span class="field__head">
                {draft.pain === undefined ? `${painLabel} · sin anotar` : (
                  <>
                    <span>{painLabel}: <strong>{draft.pain}</strong>/10</span>
                    <button
                      class="link"
                      aria-label="Quitar el dolor anotado"
                      onClick={(e) => {
                        // El botón desaparece: el foco pasa al control.
                        e.currentTarget.closest('.field')?.querySelector('input')?.focus();
                        setField('pain', undefined);
                      }}
                    >
                      Quitar
                    </button>
                  </>
                )}
              </span>
              <input
                type="range"
                class={draft.pain === undefined ? 'is-unset' : ''}
                aria-label={painLabel}
                aria-valuetext={draft.pain === undefined ? 'sin anotar' : `${draft.pain} de 10`}
                min="0"
                max="10"
                value={draft.pain ?? 0}
                style={`--v:${(draft.pain ?? 0) * 10}%`}
                // Si el gesto acaba siendo un desplazamiento de la página, el dolor no cambia.
                onPointerDown={() => (painBefore.current = draft.pain)}
                onPointerCancel={() => setField('pain', painBefore.current)}
                // Sin anotar, el control ya está en el 0: tocarlo ahí no lanza onInput.
                onPointerUp={(e) => {
                  const { left, width } = e.currentTarget.getBoundingClientRect();
                  if (draft.pain === undefined && e.clientX - left <= zeroEdge(width, THUMB))
                    setField('pain', Number(e.currentTarget.value));
                }}
                onKeyDown={(e) => {
                  if (e.key === ' ') e.preventDefault(); // no desplaza la página
                  if (draft.pain === undefined && ZERO_KEYS.includes(e.key)) setField('pain', 0);
                }}
                onInput={(e) => setField('pain', Number((e.target as HTMLInputElement).value))}
              />
            </div>
            <Scale label="Energía" value={draft.energy} onPick={(v) => setField('energy', toggle(draft.energy, v))} />
            <Scale label="Ánimo" faces value={draft.mood} onPick={(v) => setField('mood', toggle(draft.mood, v))} />
            <div class="field field--row">
              <label for="sleep">Horas de sueño</label>
              <div class="steps">
                <button class="step" aria-label="Media hora menos" onClick={() => setField('sleepHours', stepSleep(draft.sleepHours, -1))}>−</button>
                <input
                  id="sleep"
                  class="num"
                  type="text"
                  inputMode="decimal"
                  autocomplete="off"
                  value={sleepText}
                  onInput={(e) => {
                    const text = e.currentTarget.value;
                    const hours = parseSleep(text);
                    // Lo que no vale se ignora: queda lo último válido.
                    if (hours === null) return void (e.currentTarget.value = sleepText);
                    setTyped(text);
                    setField('sleepHours', hours);
                  }}
                  onBlur={() => setTyped(undefined)}
                />
                <button class="step" aria-label="Media hora más" onClick={() => setField('sleepHours', stepSleep(draft.sleepHours, 1))}>+</button>
              </div>
            </div>
          </div>

          <div class="card">
            <h2 class="h2">Síntomas</h2>
            <p class="muted small">
              {chips.length
                ? 'Un toque es leve; dos, moderado; tres, intenso. Con otro más se quita.'
                : 'Tu lista está vacía. Puedes añadir síntomas en Ajustes.'}
            </p>
            <div class="chips">
              {chips.map((s) => {
                const entry = draft.symptoms.find((x) => x.id === s.id);
                return (
                  <button
                    key={s.id}
                    class={`chip ${entry ? 'is-on' : ''}`}
                    onClick={() => cycleSymptom(s.id)}
                    aria-pressed={!!entry}
                    aria-label={`${s.name}${entry ? `, ${SEVERITY[entry.severity - 1]}` : ''}`}
                  >
                    {s.name}
                    <span class="sev" aria-hidden="true">
                      {[1, 2, 3].map((n) => (
                        <i key={n} class={entry && n <= entry.severity ? 'is-on' : ''} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div class="card">
            <div class="field">
              <label for="medication">Medicación (separada por comas)</label>
              {usual.length > 0 && (
                <div class="chips" role="group" aria-label="Las que más usas">
                  {usual.map((m) => {
                    const on = hasMedication(draft.medication, m);
                    return (
                      <button key={m} class={`chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => setField('medication', toggleMedication(draft.medication, m))}>
                        {m}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                id="medication"
                type="text"
                value={draft.medication}
                placeholder={usual.length ? 'Escribe otra' : 'Escribe el nombre'}
                maxLength={120}
                onInput={(e) => setField('medication', (e.target as HTMLInputElement).value)}
              />
            </div>
            <label class="field">
              <span>Nota</span>
              <textarea
                rows={3}
                value={draft.notes}
                placeholder="Algo que quieras recordar de hoy"
                onInput={(e) => setField('notes', (e.target as HTMLTextAreaElement).value)}
              />
            </label>
          </div>

          {current && (
            <button
              class={`btn btn--ghost delete ${asking === date ? 'is-asking' : ''}`}
              onClick={() => confirm(date) && remove(`Borrado el ${shortDate(date)}.`, dirty ? draft : undefined)}
            >
              {asking === date ? '¿Borrar todo lo de este día?' : 'Borrar este día'}
            </button>
          )}

          <div ref={bar} class="savebar" tabIndex={-1}>
            {status === 'error' && <p class="savebar__error" role="alert">No se pudo guardar. Tus cambios siguen aquí: prueba otra vez.</p>}
            {status === 'saved' ? (
              <div class="savebar__done" role="status">
                <Pandito mood="happy" size={38} label="" />
                Guardado
              </div>
            ) : dirty ? (
              <div class="savebar__row">
                <button class="btn" onClick={discard}>Descartar</button>
                <button class="btn btn--primary" onClick={save}>Guardar</button>
              </div>
            ) : (
              <p class="savebar__idle">{current ? 'Todo guardado.' : 'Anota solo lo que quieras.'}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Escala de 1 a 5: con números, o con caritas y palabras para el ánimo. */
function Scale({ label, value, faces, onPick }: { label: string; value?: number; faces?: boolean; onPick: (v: number) => void }) {
  return (
    <div class="field">
      <span>{label}{faces && value && ` · ${FEELINGS[value - 1]}`}</span>
      <div class="scale" role="radiogroup" aria-label={label} onKeyDown={arrowKeys}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            class={`dot ${faces ? 'dot--face' : ''} ${value === n ? 'is-on' : ''}`}
            role="radio"
            aria-checked={value === n}
            tabIndex={n === (value ?? 1) ? 0 : -1}
            aria-label={`${label}: ${faces ? FEELINGS[n - 1] : `${n} de 5`}`}
            onClick={() => onPick(n)}
          >
            {faces ? <Carita level={n} /> : n}
          </button>
        ))}
      </div>
      {!faces && <div class="ends" aria-hidden="true"><span>Baja</span><span>Alta</span></div>}
    </div>
  );
}
