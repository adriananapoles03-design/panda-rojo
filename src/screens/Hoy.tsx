import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { db, saveLog } from '../db';
import { arrowKeys, useAsync } from '../hooks';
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
import { parseISO, todayISO } from '../lib/dates';
import { keepDraft, parseDrafts, pendingDrafts, sameDraft, toDraft, withDraft, type Draft } from '../lib/drafts';
import { parseSleep, showSleep, stepSleep, toggle } from '../lib/fields';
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
  const [status, setStatus] = useState<'idle' | 'saved' | 'leaving' | 'error'>('idle');
  const timer = useRef<number | undefined>(undefined);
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
  const dirty = !sameDraft(draft, toDraft(current));

  const pending = pendingDrafts(drafts, logs, today).filter((d) => d !== date);
  const last = pending[pending.length - 1];

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    const next = { ...(drafts.get(date) ?? draft), [key]: value };
    setDraftFor(date, !saving.includes(date) && sameDraft(next, toDraft(current)) ? undefined : next);
    setDraft(next);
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

  const save = async () => {
    const medication = draft.medication
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    clearTimeout(timer.current);
    // Si algo cambia mientras se guarda, ese cambio sigue pendiente.
    const settle = (log?: DayLog) => setDraftFor(date, keepDraft(drafts.get(date), draft, log));
    saving.push(date);
    try {
      const log = await saveLog({
        date,
        flow: draft.flow,
        pain: draft.pain,
        energy: draft.energy,
        mood: draft.mood,
        sleepHours: draft.sleepHours,
        symptoms: draft.symptoms,
        medication: medication.length ? medication : undefined,
        notes: draft.notes.trim() || undefined,
      });
      settle(log);
      await reloadLogs().catch(() => undefined);
      settle(log);
    } catch {
      setStatus('error');
      return;
    } finally {
      saving.splice(saving.indexOf(date), 1);
    }
    if (drafts.has(date)) return setStatus('idle');
    setStatus('saved');
    navigator.vibrate?.(12);
    timer.current = window.setTimeout(() => {
      // Al final de la página la barra ya está en su sitio: no hace falta retirarla.
      const atEnd = innerHeight + scrollY > document.documentElement.scrollHeight - 80;
      if (atEnd) return setStatus('idle');
      setStatus('leaving');
      timer.current = window.setTimeout(() => setStatus('idle'), 200);
    }, 1800);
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
            <h2 class="h2">Sangrado</h2>
            <div class="segmented" role="radiogroup" aria-label="Sangrado" onKeyDown={arrowKeys}>
              {FLOWS.map((f) => (
                <button
                  key={f.value}
                  class={`seg ${draft.flow === f.value ? `is-on flow--${f.value}` : ''}`}
                  role="radio"
                  aria-checked={draft.flow === f.value}
                  tabIndex={draft.flow === f.value ? 0 : -1}
                  onClick={() => setField('flow', f.value)}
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
            <label class="field">
              <span>Medicación (separada por comas)</span>
              <input
                type="text"
                value={draft.medication}
                placeholder="ibuprofeno, paracetamol"
                maxLength={120}
                onInput={(e) => setField('medication', (e.target as HTMLInputElement).value)}
              />
            </label>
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

          <div class={`savebar ${dirty || status !== 'idle' ? 'is-floating' : ''} ${status === 'leaving' ? 'is-leaving' : ''}`}>
            {status === 'error' && <p class="savebar__error" role="alert">No se pudo guardar. Tus cambios siguen aquí: prueba otra vez.</p>}
            {status === 'saved' || status === 'leaving' ? (
              <div class="btn savebar__done" role="status">
                <Pandito mood="happy" size={38} label="" />
                Guardado
              </div>
            ) : (
              <button class="btn btn--primary" onClick={save}>Guardar día</button>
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
