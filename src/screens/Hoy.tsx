import { render } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { db, deleteLog, loadPauses, restoreLog, saveDraft } from '../db';
import { bases, drafts, latestDraft, saving, setDraftFor } from '../borradores';
import { getCare, makeCopy, protect, updateCare, type Said } from '../device';
import { arrowKeys, prime, refresh, useAsync, useConfirm, useSlide } from '../hooks';
import { whenSeen } from '../visto';
import { avisar, Aviso, retirarAviso, retirarTexto, useAviso } from '../components/Aviso';
import { Corregir } from '../components/Corregir';
import { Espera } from '../components/Espera';
import { Fechas } from '../components/Fechas';
import { Carita, FEELINGS, Pandito } from '../components/Pandito';
import { ReglaPasada } from '../components/ReglaPasada';
import type { Part } from './Guia';
import {
  adviceSeen,
  askedOn,
  basisText,
  countCycles,
  countNoted,
  cycleOf,
  dayDetail,
  dayTitle,
  dueUntil,
  isBleeding,
  lateAdvice,
  lineOn,
  overview,
  pastNote,
  savedText,
  waitText,
  wideText,
  type Advice,
  type DayLog,
  type DayPhase,
  type Flow,
  type SymptomEntry,
} from '../lib/cycle';
import { collected, copyAge, met, offerCopy, postponed, remindCopy, shown, waiting } from '../lib/care';
import { award, awaited, newPandas, outfit } from '../lib/collection';
import { addDays, formatDate, shortDate, shortRange, todayISO } from '../lib/dates';
import { draftToLog, keepDraft, mergeDraft, pendingDrafts, rebase, sameDraft, toDraft, type Draft } from '../lib/drafts';
import { parseSleep, showSleep, stepSleep, toggle, usualSleep } from '../lib/fields';
import { hasMedication, joinTyped, recentMedications, splitTyped, toggleMedication, type Typed } from '../lib/medication';
import { panditoMood } from '../lib/mood';
import type { Pause } from '../lib/pause';
import { zeroEdge } from '../lib/slider';
import { newDoubt, onStrip } from '../lib/strip';
import { knowsTaps, symptomsFor, type Symptom } from '../lib/symptoms';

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

/** Lo que tarda en salir la duda que tapaba un aviso, en ms: «Responder» no aparece de golpe donde estaba «Deshacer». */
const BREATH = 1000;

const SEVERITY = ['leve', 'moderado', 'intenso'];

/** La energía con palabras, de 1 a 5. */
const ENERGIES = ['muy baja', 'baja', 'media', 'alta', 'muy alta'];

interface Props {
  date: string;
  today: string;
  onDate: (d: string) => void;
  onStep: (d: string) => void;
  onGuide: (at: Part) => void;
  onPause: () => void;
  onCollection: () => void;
  onCycles: () => void;
}

export function Hoy({ date, today, onDate, onStep, onGuide, onPause, onCollection, onCycles }: Props) {
  const [logs, reloadLogs] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);
  const [pauses] = useAsync('pauses', loadPauses, [] as Pause[]);
  const [symptoms] = useAsync('symptoms', () => db.symptoms.orderBy('order').toArray(), [] as Symptom[]);
  // Tras guardar: cómo estaba el día, para decir qué cambió; si ha nacido una duda que no se ve, y el número del
  // pandito nuevo si toca enseñarlo, con cuántos son. `opened`: se enseña al abrir, sin haber guardado nada.
  const [done, setDone] = useState<{ was: DayPhase; ask?: boolean; won?: number; news?: number; opened?: boolean }>();
  // El día con una duda que aún no se ha podido decir, porque la franja estaba ocupada.
  const unsaid = useRef('');
  // Después, si toca, la franja ofrece hacer una copia.
  const [offering, setOffering] = useState(false);
  const [error, setError] = useState('');
  const notice = useAviso();
  const noticed = useRef(notice);
  noticed.current = notice;
  const timer = useRef<number | undefined>(undefined);
  const bar = useRef<HTMLDivElement>(null);
  const [asking, confirm] = useConfirm();
  const removing = useRef(false);
  // Lo tecleado en las horas de sueño hasta salir del campo: «7,» vale 7, pero aún se está escribiendo.
  const [typed, setTyped] = useState<string>();
  // Mientras se escribe la medicación, el campo no se vacía aunque lo escrito ya sea una de las píldoras.
  const [typedMeds, setTypedMeds] = useState<Typed>();
  const painBefore = useRef<number | undefined>(undefined);

  const current = logs.find((l) => l.date === date);
  const [draft, setDraft] = useState<Draft>(() => drafts.get(date) ?? toDraft(current));
  useLayoutEffect(() => {
    setDraft(drafts.get(date) ?? toDraft(current));
    // Se rehace solo al cambiar de día o al recargar los registros.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, logs]);
  const page = useRef<HTMLElement>(null);
  // Las flechas y la franja, que se están tocando, no se mueven.
  useSlide(page, date, ':scope > .card, :scope > .foot, .day');
  /** Dónde estaba cada tarjeta justo antes de guardar. */
  const before = useRef<Map<HTMLElement, DOMRect> | undefined>(undefined);
  const blocks = () => [...(page.current?.querySelectorAll<HTMLElement>(':scope > .card:not(.remind), :scope > .foot') ?? [])];
  const measure = () => {
    before.current = new Map(blocks().map((b) => [b, b.getBoundingClientRect()]));
  };
  // Cada visita a un día empieza con su alto justo.
  useLayoutEffect(() => {
    before.current = undefined;
    for (const b of blocks()) b.style.minHeight = '';
  }, [date]);
  // Al guardar, nada se mueve bajo el dedo: lo que mengua guarda su alto hasta la próxima visita, y lo que crece por
  // encima de lo que se ve se compensa. La primera tarjeta no cuenta: lo que se toca empieza en el sangrado.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = undefined;
    if (!was) return;
    const all = blocks();
    for (const b of all) if (was.has(b)) b.style.minHeight = `${was.get(b)!.height}px`;
    const first = all.slice(1).find((b) => (was.get(b)?.top ?? -1) >= 0);
    if (first) scrollBy(0, first.getBoundingClientRect().top - was.get(first)!.top);
    // Lo que aun así se ha movido no recibe toques un momento: iban a lo que había antes en ese sitio.
    const moved = all.filter((b) => was.has(b) && Math.abs(b.getBoundingClientRect().top - was.get(b)!.top) > 1);
    for (const b of moved) b.style.pointerEvents = 'none';
    setTimeout(() => moved.forEach((b) => (b.style.pointerEvents = '')), 350);
  }, [logs]);
  /** La franja deja de hablar de lo que se guardó. */
  const hush = () => {
    clearTimeout(timer.current);
    setDone(undefined);
    setOffering(false);
  };
  useEffect(() => hush, [date]);

  const view = overview(logs, pauses, today);
  const { pred } = view;
  const info = view.day(date);
  // En un día pasado la próxima regla no viene a cuento.
  const note = date < today && (pred || info.length) ? pastNote(info) : undefined;
  const future = date > today;
  const [adding, setAdding] = useState(false);
  // Solo mientras no haya ninguna regla, y una vez: «No me acuerdo» también es una respuesta.
  const ask = date === today && !view.cycles.length && view.rest !== 'paused' && !getCare().forgot;
  const [fixing, setFixing] = useState(''); // el día de la hoja abierta: no cambia aunque pase la medianoche
  // Si el titular pregunta, se contesta en cualquiera de esos días, también en los que no sangró.
  const fix = future ? null : lineOn(date, current, view);
  const asked = askedOn(date, view);
  // La estimación caducó: también al mirar un día futuro.
  const late = pred && info.late && today > pred.to;
  const due = dueUntil(pred, today, date);
  const detail = dayDetail(info, !!late);
  // Si no, ese renglón pregunta por el sangrado de hoy: al anotarlo, nada cambia de alto.
  const asks = info.open && date === today;
  // En qué se basa la fecha ya lleva a la explicación: no hace falta otra fila.
  const explained = pred && !pred.wide && !late && note === undefined;
  // Lo que más se consulta es la fecha; con retraso, en plena regla, si quizá sigue o quizá empezó, o si no se puede afinar, manda el titular.
  const dateFirst = explained && info.phase !== 'menstrual' && !info.open && !info.doubt;
  const adviceText = lateAdvice(view, today, date);
  const pausing = date === today && (adviceText || view.rest === 'paused');
  const painLabel = `Peor dolor ${date === today ? 'de hoy' : 'del día'}`;
  const mood = panditoMood(draft);
  const count = countNoted(view);
  useEffect(() => updateCare((care) => met(care, count)), []);
  // Si ese ciclo o esa duda ya no están, porque se corrigió o se borró en otra ventana, la franja vuelve a su estado normal.
  const lost = !!done && ((done.won ?? 0) > count || (!!done.ask && !asked));
  const won = done?.won && !lost ? outfit(done.won) : undefined;
  // Hasta que no se ve, sigue pendiente: si la app se cierra con la pantalla apagada, sale en otro guardado.
  const prize = won && done?.won;
  useEffect(() => {
    if (prize) return whenSeen(today, () => updateCare((care) => collected(care, prize)));
  }, [prize, today]);
  // Un aviso toma la franja: lo que hubiera antes no vuelve, y «Ver» no aparece donde estaba «Deshacer».
  useEffect(() => {
    if (lost || notice) hush();
  }, [lost, notice]);
  const openFix = () => {
    hush();
    unsaid.current = '';
    setFixing(info.doubt ? view.asking!.start : date);
  };
  const sleepText = typed !== undefined && parseSleep(typed) === draft.sleepHours ? typed : showSleep(draft.sleepHours);
  // También los ya guardados: uno quitado de la lista no desaparece de golpe al desmarcarlo.
  const chips = symptomsFor(symptoms, [...new Set([...(current?.symptoms ?? []), ...draft.symptoms].map((s) => s.id))]);
  // Las dos cosas se deciden al abrir: al guardar, nada cambia de sitio.
  const usual = useMemo(() => recentMedications(logs, today), [date]);
  const meds = typedMeds && joinTyped(typedMeds) === draft.medication ? typedMeds : splitTyped(draft.medication, usual);
  const [taps] = useState(() => !knowsTaps(logs));
  const picked = draft.flow === 'some' ? undefined : draft.flow;
  const dirty = !sameDraft(draft, toDraft(current));

  const pending = pendingDrafts(drafts, logs, today).filter((d) => d !== date);
  const last = pending[pending.length - 1];

  // Va en la cabecera, junto al nombre de la app: siempre a la vista al abrir y sin bajar el sangrado.
  useLayoutEffect(() => {
    render(
      last && (
        <p class="pending">
          Sin guardar:{' '}
          <button class="link" aria-label={`Abrir el ${shortDate(last)}, sin guardar`} onClick={() => onDate(last)}>
            {shortDate(last)}{pending.length > 1 && ` y ${pending.length - 1} más`}
          </button>
        </p>
      ),
      document.getElementById('pending')!,
    );
  });
  useLayoutEffect(() => () => render(null, document.getElementById('pending')!), []);

  // Al ver la duda bajo el sangrado, la franja la suelta: se contesta en un solo sitio.
  useEffect(() => {
    const line = asked && page.current?.querySelector('.fix');
    if (!line) return;
    const seen = new IntersectionObserver(
      (all) => {
        if (!all.pop()!.isIntersecting) return;
        unsaid.current = '';
        if (!done?.ask) return;
        if (bar.current?.contains(document.activeElement)) focusBar();
        hush();
      },
      { threshold: 0.5, rootMargin: `0px 0px -${covered()}px` },
    );
    seen.observe(line);
    return () => seen.disconnect();
  }, [asked, done?.ask, date]);

  /** Dice la duda que quedó sin decir, si aún no se ha visto. */
  const sayDoubt = () => {
    if (unsaid.current !== date) return;
    unsaid.current = '';
    setDone({ was: info, ask: true });
  };
  // La que tapaba un aviso se dice cuando la franja se queda libre.
  useEffect(() => {
    if (notice || dirty || done || unsaid.current !== date) return;
    const t = setTimeout(() => {
      setOffering(false);
      sayDoubt();
    }, BREATH);
    return () => clearTimeout(t);
  }, [notice, dirty, done, date]);

  // Un pandito que quedó pendiente se anuncia al abrir otro día, si no hay nada más importante que decir.
  useEffect(() => {
    if (date !== today) return;
    const care = getCare();
    const { known, won } = awaited(view, care, today, !!(told || asked || notice || pendingDrafts(drafts, logs, today).length));
    if (won) setDone({ was: info, won, news: won - care.pandas!, opened: true });
    else updateCare((now) => collected(now, known));
  }, [date, today]);

  // Con el pandito de la tarjeta a la vista, el que hay junto a Guardar diría lo mismo dos veces.
  useEffect(() => {
    const seen = new IntersectionObserver((all) => page.current?.classList.toggle('sees-hero', all.pop()!.isIntersecting), { threshold: 0.5 });
    seen.observe(page.current!.querySelector('.hero .pandito')!);
    return () => seen.disconnect();
  }, []);

  /** Cuando el control tocado desaparece, el foco sigue en la franja. */
  const focusBar = () => bar.current?.focus({ preventScroll: true });

  const lastCopy = getCare().last ? `Tu última copia es de ${copyAge(getCare().last, today)}` : 'Aún no tienes ninguna copia';
  const [, repaint] = useState({});
  /** Lo que tapan la franja y las pestañas, en px. */
  const covered = () => Math.ceil(innerHeight - bar.current!.getBoundingClientRect().top);
  // Va al final: solo cuenta como visto si se llega hasta él y no lo tapan la franja ni las pestañas.
  const [copyMsg, setCopyMsg] = useState<Said>();
  const out = copyMsg?.days?.filter((d) => d !== date).pop();
  const reminder = useRef<HTMLDivElement>(null);
  const remind = date === today && (!!copyMsg || remindCopy(getCare(), logs, today));
  useEffect(() => {
    if (!remind || !reminder.current || !bar.current) return;
    let stop: (() => void) | undefined;
    const seen = new IntersectionObserver(
      ([e]) => {
        stop?.();
        stop = e.isIntersecting ? whenSeen(today, () => updateCare((care) => shown(care, today))) : undefined;
      },
      { threshold: 0.5, rootMargin: `0px 0px -${covered()}px` },
    );
    seen.observe(reminder.current);
    return () => {
      seen.disconnect();
      stop?.();
    };
  }, [remind, today]);
  // Quien solo anota el sangrado no baja hasta él: también se ofrece en la franja, después de decir «Guardado» y si no
  // hay nada más que decir allí.
  const shows = onStrip({ dirty, notice: !!notice, ask: !!done?.ask && !lost, won: !!won, done: !!done && !lost, copy: offering && remind && !copyMsg });
  const offer = shows === 'copy';
  useEffect(() => {
    if (offer) return whenSeen(today, () => updateCare((care) => shown(care, today)));
  }, [offer, today]);

  /** Con algo de otro día sin guardar, el aviso lleva a él. */
  const sayCopy = ({ text, days }: Said) => {
    const day = days?.filter((d) => d !== date).pop();
    avisar({ text, ...(day && { tag: `copia ${day}`, label: 'Ver día', undo: async () => onDate(day) }) });
    if (!day) focusBar();
  };
  useEffect(() => void retirarAviso(`copia ${date}`), [date]);

  /** El dedo se apoyó en un botón y, al levantarlo, hay otro en su sitio: ese toque no cuenta. */
  const pressed = useRef<Element | null>(null);
  const buttonOf = (e: Event) => (e.target as Element).closest('button');

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    const next = { ...(latestDraft(date) ?? draft), [key]: value };
    setDraftFor(date, !saving.includes(date) && sameDraft(next, toDraft(current)) ? undefined : next, bases.get(date) ?? toDraft(current));
    setDraft(next);
    retirarTexto();
    hush();
    setError('');
  };

  const step = (dir: 1 | -1) => setField('sleepHours', stepSleep(draft.sleepHours, dir, usualSleep(logs, today)));

  const cycleSymptom = (id: string) => {
    const found = draft.symptoms.find((s) => s.id === id);
    let next: SymptomEntry[];
    if (!found) next = [...draft.symptoms, { id, severity: 1 }];
    else if (found.severity < 3)
      next = draft.symptoms.map((s) => (s.id === id ? { ...s, severity: (s.severity + 1) as 1 | 2 | 3 } : s));
    else next = draft.symptoms.filter((s) => s.id !== id);
    setField('symptoms', next);
  };

  /** Recupera un borrador sin perder lo anotado desde entonces, que partía de `from`. */
  const recover = (saved: Draft, from: Draft, log?: DayLog) => {
    const merged = mergeDraft(saved, latestDraft(date) ?? from, from);
    setDraftFor(date, sameDraft(merged, toDraft(log)) ? undefined : merged, toDraft(log));
    return refresh('logs');
  };

  const discard = () => {
    setDraftFor(date);
    setDraft(toDraft(current));
    setTyped(undefined);
    hush();
    setError('');
    // Lo borrado importa más que lo anotado después: su aviso sigue, con el tiempo a cero.
    if (notice?.undo && notice.tag === `borrado ${date}`) return avisar({ ...notice });
    avisar({ text: `Cambios del ${shortDate(date)} descartados.`, tag: `cambios ${date}`, undo: () => recover(draft, toDraft(current), current) });
  };

  /** Borra el día. Deshacer devuelve el registro exacto, los cambios sin guardar que tuviera y lo anotado después. */
  const remove = async (text: string, unsaved?: Draft, from?: Draft) => {
    if (removing.current) return;
    removing.current = true;
    let before: DayLog | undefined;
    try {
      before = await deleteLog(date, db, from);
    } catch {
      return setError('No se pudo borrar. Todo sigue como estaba.');
    } finally {
      removing.current = false;
    }
    // Otra copia abierta de la app ya lo había borrado, o le había añadido algo: basta con ponerse al día.
    if (!before) return refresh('logs');
    const log = before;
    setDraftFor(date);
    hush();
    setTyped(undefined);
    measure();
    await refresh('logs');
    // Quitar un día puede partir un ciclo en dos: eso no gana otro pandito.
    const now = countCycles(await db.logs.toArray().catch(() => {
      // Borrado sí está: lo último leído ya no vale para este día.
      const left = logs.filter((l) => l.date !== date);
      prime('logs', left);
      return left;
    }), today);
    if (now > count) updateCare((care) => collected(care, now));
    avisar({
      text,
      tag: `borrado ${date}`,
      undo: async () => {
        if (await restoreLog(log)) return recover(unsaved ?? toDraft(log), toDraft(undefined), log);
        await refresh('logs');
        return `El ${shortDate(date)} ya tiene algo nuevo guardado y lo he dejado como está.`;
      },
    });
  };

  const save = async () => {
    // Juntos: otra ventana pudo cambiar los dos sin que aquí se haya pintado aún.
    const sent = latestDraft(date) ?? draft;
    const from = bases.get(date) ?? toDraft(current);
    const next = draftToLog(date, sent);
    hush();
    if (!next) {
      if (current) return remove(`El ${shortDate(date)} quedó vacío y lo he quitado.`, undefined, from);
      setDraftFor(date);
      setDraft(toDraft(undefined));
      focusBar();
      return avisar({ text: 'Aún no hay nada que guardar.' });
    }
    // Si algo cambia mientras se guarda, ese cambio sigue pendiente.
    const settle = (log?: DayLog) => {
      const left = keepDraft(latestDraft(date), sent, log);
      setDraftFor(date, left && rebase(left, { ...next, updatedAt: 0 }, log), toDraft(log));
    };
    const held = !!bar.current?.contains(document.activeElement);
    const known = getCare().pandas ?? count;
    let after = view;
    let copyDue = false;
    saving.push(date);
    try {
      const log = await saveDraft(date, sent, from);
      settle(log);
      measure();
      await reloadLogs();
      const all = await db.logs.toArray().catch(() => undefined);
      if (all) {
        after = overview(all, pauses, today);
        copyDue = offerCopy(getCare(), all, today);
      } else if (log) {
        // Guardado está: que no se vea lo de antes.
        prime('logs', [...logs.filter((l) => l.date !== date), { ...current, ...log }].sort((a, b) => (a.date < b.date ? -1 : 1)));
      }
      settle(log);
    } catch {
      return setError('No se pudo guardar. Tus cambios siguen aquí: prueba otra vez.');
    } finally {
      saving.splice(saving.indexOf(date), 1);
    }
    // Guardado lo nuevo, deshacer lo de antes ya no viene a cuento.
    retirarAviso(`borrado ${date}`);
    retirarAviso(`cambios ${date}`);
    // El de la copia ya se leyó: no puede tapar «Guardado».
    const read = !!notice?.tag?.startsWith('copia ');
    if (read) retirarAviso(notice!.tag!);
    const busy = !!notice && !read;
    setError('');
    protect();
    if (drafts.has(date)) return setDone(undefined);
    // Guardar ya ha desaparecido: si tenía el foco, sigue en la barra, salvo que ya esté en otra parte.
    if (held && (document.activeElement === document.body || bar.current?.contains(document.activeElement))) focusBar();
    // Pudo irse a otra pestaña o a otro día sin esperar: entonces aquí no hay nada que decir.
    const here = !!bar.current && seen.current.date === date;
    const line = page.current?.querySelector('.fix')?.getBoundingClientRect();
    const middle = line ? (line.top + line.bottom) / 2 : -1;
    const hidden = here && (middle < 0 || middle > innerHeight - covered());
    const doubt = newDoubt({ now: askedOn(date, after), was: asked, hidden, waiting: unsaid.current === date, busy });
    // El pandito nuevo espera también si está la tarjeta del consejo.
    const advised = adviceSeen(after, lateAdvice(after, today, date), told);
    const { known: met, won } = award(count, after, date, known, !here || busy || doubt.ask || !!advised);
    if (!won) updateCare((care) => (countNoted(after) > met ? waiting(collected(care, met), today) : collected(care, met)));
    if (!here) return;
    unsaid.current = doubt.waiting ? date : '';
    setDone({ was: info, ask: doubt.ask, won, news: won && won - known });
    navigator.vibrate?.(12);
    // Lo que lleva un botón no se va solo: nada cambia bajo el dedo.
    if (won || doubt.ask) return;
    timer.current = window.setTimeout(() => {
      setDone(undefined);
      setOffering(copyDue && !unsaid.current);
      if (!noticed.current) sayDoubt();
    }, savedText(info, after.day(date)) === 'Guardado' ? 1800 : 4000);
  };

  // Va tras el sangrado, que es lo que más se toca, o tras la tarjeta si ese día no se anota.
  /** Lo que quedó dicho se ve al cerrar la hoja, aunque la franja lo tapara. */
  const showFix = () =>
    page.current?.querySelector('.fix')?.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });

  // Sale en cuanto hace falta, pero no se va hasta la próxima visita al día: movería todo lo de debajo.
  const seen = useRef<{ date: string; advice?: Advice }>({ date });
  seen.current = { date, advice: adviceSeen(view, adviceText, seen.current.date === date ? seen.current.advice : undefined) };
  const told = seen.current.advice;
  const advice = told && (
    <div class={`card advice ${told.settled ? 'is-settled' : ''}`}>
      {told.settled ? (
        <p>{told.text} <button class="link link--in" onClick={() => onGuide('visit')}>cuándo consultar.</button></p>
      ) : (
        <>
          <p>{told.text}</p>
          <button class="link" onClick={() => onGuide('visit')}>Cuándo consultar</button>
        </>
      )}
    </div>
  );

  const inWords = (options: Intl.DateTimeFormatOptions) => formatDate(date, options);

  return (
    <section ref={page} class="screen">
      <header class="screen__head">
        <div class="day">
          <p class="cap">
            <span aria-hidden="true">{inWords({ weekday: 'long' })}</span>
            {date !== today && <button class="link" onClick={() => onDate(todayISO())}>Ir a hoy</button>}
          </p>
          <h1 class="title" aria-live="polite"><span class="sr">{inWords({ weekday: 'long' })}, </span>{inWords({ day: 'numeric', month: 'long' })}</h1>
        </div>
        <div class="steps">
          <button class="step" aria-label="Día anterior" onClick={() => onStep(addDays(date, -1))}>‹</button>
          {/* En hoy se apaga sin perder el foco: hacia delante no hay nada que anotar. */}
          <button class="step" aria-label="Día siguiente" aria-disabled={date >= today} onClick={() => date < today && onStep(addDays(date, 1))}>›</button>
        </div>
      </header>

      <div class={`card hero ${dateFirst ? 'hero--date' : ''}`}>
        <Pandito mood={mood} size={128} live />
        <div class="hero__text">
          <p class="phase">{view.rest === 'paused' ? 'Sin estimaciones por ahora' : ask ? '¿Recuerdas tu última regla?' : view.cycles.length ? dayTitle(info, !!late) : 'Empezamos cuando quieras'}</p>
          {(detail || info.outside || asks) && (
            <p class="muted">
              {asks && '¿Sigue hoy tu regla?'}
              {detail}
              {detail && info.outside && <br />}
              {info.outside && 'Sangrado fuera de la regla'}
            </p>
          )}
          {late ? (
            <p class="hero__late">
              La esperaba entre el {shortRange(pred.from, pred.to).join(' y el ')}.
            </p>
          ) : note !== undefined ? (
            note && <p class="muted">{note}</p>
          ) : pred?.wide ? (
            <p class="muted">{wideText(pred, today, date)}</p>
          ) : pred ? (
            <p class="muted">
              {due ? 'Puede llegar estos días' : 'Próxima regla'}
              <strong>{due ?? <Fechas from={pred.from} to={pred.to} />}</strong>
              <button class="link hero__why" aria-label={`${basisText(pred)}. ¿Cómo lo calculo?`} onClick={() => onGuide('why')}>{basisText(pred)}</button>
            </p>
          ) : (ask || waitText(view)) && (
            <p class="muted">{ask ? 'Con el día en que empezó ya puedo contar tu ciclo.' : <Espera view={view} onCycles={onCycles} />}</p>
          )}
        </div>
        {info.fertile && (
          <div class="hero__row">
            <p class="pill pill--fertile">Ventana fértil estimada</p>
            <p class="warn">Es una estimación por calendario: no sirve para evitar un embarazo.</p>
          </div>
        )}
        {ask ? (
          <div class="hero__row hero__ask">
            <button class="btn btn--primary" onClick={() => { hush(); setAdding(true); }}>Anotarla</button>
            <button
              class="btn btn--ghost"
              onClick={() => {
                updateCare((care) => ({ ...care, forgot: true }));
                avisar({ text: 'Sin problema. Si te acuerdas, puedes añadirla en Ciclos.' });
                focusBar();
              }}
            >
              No me acuerdo
            </button>
          </div>
        ) : ((view.rest !== 'paused' && !explained) || pausing) && (
          <div class="hero__row hero__links">
            {view.rest !== 'paused' && !explained && <button class="link" onClick={() => onGuide('why')}>¿Cómo lo calculo?</button>}
            {pausing && (
              <button class="link" onClick={onPause}>{adviceText ? 'Ahora no estimar' : 'Cambiar en Ajustes'}</button>
            )}
          </div>
        )}
      </div>

      {future && (
        <p class="card muted">
          {current
            ? 'Este día aún no ha llegado, así que no cuenta para las estimaciones. Si quieres, corrige lo que anotaste.'
            : 'Este día aún no ha llegado. Cuando llegue, aquí podrás anotar cómo te sientes.'}
        </p>
      )}
      {future && !current && advice}

      {(!future || current) && (
        <>
          <div class="card">
            <h2 class="h2">Sangrado{/* Al elegir se oculta sin quitarse: con la letra grande ocupa un renglón, y los botones subirían bajo el dedo. */}<span class={`unset ${picked ? 'unset--off' : ''}`}> · {draft.flow !== 'some' ? 'sin anotar' : info.outside ? 'sin detallar' : 'regla, sin detallar'}</span></h2>
            <div class="segmented" role="radiogroup" aria-label="Sangrado" onKeyDown={arrowKeys}>
              {FLOWS.map((f) => (
                <button
                  key={f.value}
                  class={`seg ${draft.flow === f.value ? `is-on flow--${f.value}` : ''}`}
                  data-label={f.label}
                  role="radio"
                  aria-checked={draft.flow === f.value}
                  tabIndex={f.value === (picked ?? 'none') ? 0 : -1}
                  // Al quitar lo elegido, una regla sin detallar vuelve a estarlo: sigue siendo una regla.
                  onClick={() => setField('flow', toggle(draft.flow, f.value) ?? (current?.flow === 'some' ? 'some' : undefined))}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {fix && (
              <p class="fix">
                <span>{fix.text}</span>
                <button class="link" aria-label={fix.action === 'Responder' ? `Responder: ${asked}` : undefined} onClick={openFix}>{fix.action}</button>
              </p>
            )}
          </div>

          {advice}

          <div class="card">
            <div class="field">
              <span class="field__head">
                <span>Peor dolor<span class="unset"> · {draft.pain === undefined ? 'sin anotar' : <><strong>{draft.pain}</strong>/10</>}</span></span>
                {draft.pain !== undefined && (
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
                <button class="step" aria-label="Media hora menos" onClick={() => step(-1)}>−</button>
                <input
                  id="sleep"
                  class="num"
                  type="text"
                  inputMode="decimal"
                  autocomplete="off"
                  value={sleepText}
                  placeholder="–"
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
                <button class="step" aria-label="Media hora más" onClick={() => step(1)}>+</button>
              </div>
            </div>
          </div>

          <div class="card">
            <h2 class="h2">Síntomas</h2>
            {(taps || !chips.length) && (
              <p class="muted small">
                {chips.length
                  ? 'Un toque es leve; dos, moderado; tres, intenso. Con otro más se quita.'
                  : 'Tu lista está vacía. Puedes añadir síntomas en Ajustes.'}
              </p>
            )}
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
                    {entry && (
                      <span class="sev" aria-hidden="true">
                        {[1, 2, 3].map((n) => (
                          <i key={n} class={n <= entry.severity ? 'is-on' : ''} />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div class="card">
            <div class="field">
              <label for="medication">Medicación{!usual.length && <span class="unset"> (separada por comas)</span>}</label>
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
                value={meds.text}
                placeholder={usual.length ? 'Escribe otra' : 'Escribe el nombre'}
                maxLength={120}
                onInput={(e) => {
                  const next = { ...meds, text: e.currentTarget.value };
                  setTypedMeds(next);
                  setField('medication', joinTyped(next));
                }}
                onBlur={() => setTypedMeds(undefined)}
              />
            </div>
            <label class="field">
              <span>Nota</span>
              <textarea
                rows={3}
                value={draft.notes}
                placeholder={`Algo que quieras recordar de ${date === today ? 'hoy' : 'este día'}`}
                onInput={(e) => setField('notes', (e.target as HTMLTextAreaElement).value)}
              />
            </label>
          </div>

          {remind && (
            <div ref={reminder} class="card remind">
              <p role="status">
                {copyMsg?.text ?? `${lastCopy}. El archivo lleva datos de salud sin cifrar.`}
                {out && <> <button class="link link--in" onClick={() => onDate(out)}>Abrir el {shortDate(out)}</button></>}
              </p>
              {!copyMsg && (
                <div class="remind__row">
                  <button class="btn btn--ghost" onClick={() => { updateCare((care) => postponed(care, today)); repaint({}); focusBar(); }}>Ahora no</button>
                  <button class="btn" onClick={async () => { const said = await makeCopy(); if (said) { setCopyMsg(said); focusBar(); } }}>Hacer copia</button>
                </div>
              )}
            </div>
          )}

          <div class="foot">
            {!future && !fix && isBleeding(current) && (
              <button class="btn btn--ghost delete" onClick={openFix}>
                {cycleOf(date, view) ? 'Corregir esta regla' : '¿Es tu regla?'}
              </button>
            )}
            {current && (
              <button
                class={`btn btn--ghost delete delete--day ${asking === date ? 'is-asking' : ''}`}
                onClick={() => confirm(date) && remove(`Borrado el ${shortDate(date)}.`, dirty ? draft : undefined)}
              >
                {asking === date ? '¿Borrar todo lo de este día?' : 'Borrar este día'}
              </button>
            )}
          </div>

          <div
            ref={bar}
            class="savebar"
            tabIndex={-1}
            onPointerDownCapture={(e) => (pressed.current = buttonOf(e))}
            onClickCapture={(e) => e.detail > 0 && buttonOf(e) !== pressed.current && e.stopPropagation()}
          >
            {error && <p class="savebar__error" role="alert">{error}</p>}
            <div class="savebar__row">
              {/* La tarjeta ya no se ve al llegar a Ánimo: aquí se ve reaccionar al pandito. Mientras se vea, este se esconde. */}
              <Aviso day={date} busy={dirty}><Pandito mood={mood} size={36} label="" live /></Aviso>
              {dirty && (
                <>
                  <button key="discard" class="btn" onClick={discard}>Descartar</button>
                  <button key="save" class="btn btn--primary" onClick={save}>Guardar</button>
                </>
              )}
              {shows === 'ask' && (
                <>
                  <button key="ask" class="btn btn--ghost savebar__ask" aria-label={`Responder: ${asked}`} onClick={openFix}>Responder</button>
                  <div class="savebar__won" role="status">
                    <Pandito mood={mood} size={38} label="" />
                    <span>Guardado<strong>{asked}</strong></span>
                  </div>
                </>
              )}
              {won && shows === 'won' && (
                <>
                  <button key="won" class="btn btn--ghost" aria-label={done!.news! > 1 ? 'Ver tus panditos nuevos' : 'Ver tu pandito nuevo'} onClick={onCollection}>Ver</button>
                  <div class="savebar__won" role="status">
                    <Pandito mood={mood === 'comfort' ? mood : won.mood} accessory={won.wears} turn={won.turn} size={40} label="" />
                    <span><strong>{newPandas(done!.news!)}</strong>{done!.opened ? `Ya ${done!.news! > 1 ? 'están' : 'está'} en Ciclos` : `Guardado${info.cycleDay ? ` · Día ${info.cycleDay}` : ''}`}</span>
                  </div>
                </>
              )}
              {offer && (
                <>
                  <button
                    key="copy"
                    class="btn btn--ghost savebar__copy"
                    onClick={async () => { const said = await makeCopy(); if (said) sayCopy(said); }}
                  >
                    Hacer copia
                  </button>
                  <span class="savebar__note" role="status">{lastCopy}.</span>
                </>
              )}
            </div>
            {shows === 'done' && (
              <div class="savebar__done" role="status">
                <Pandito mood={mood} size={38} label="" />
                {savedText(done!.was, info)}
              </div>
            )}
            {shows === 'idle' && <p class="savebar__idle">{current ? 'Todo guardado.' : 'Anota solo lo que quieras.'}</p>}
          </div>
        </>
      )}
      {future && !current && <Aviso />}
      {adding && <ReglaPasada logs={logs} view={view} pauses={pauses} today={today} onPause={onPause} onClose={() => setAdding(false)} />}
      {fixing && <Corregir key={fixing} date={fixing} logs={logs} view={view} back=".fix .link" onClose={() => { setFixing(''); showFix(); }} />}
    </section>
  );
}

/** Escala de 1 a 5, con números o con caritas para el ánimo. Lo elegido se dice con palabras junto al rótulo. */
function Scale({ label, value, faces, onPick }: { label: string; value?: number; faces?: boolean; onPick: (v: number) => void }) {
  const words = faces ? FEELINGS : ENERGIES;
  return (
    <div class="field">
      <span>{label}{value && <span class="unset"> · {words[value - 1]}</span>}</span>
      <div class="scale" role="radiogroup" aria-label={label} onKeyDown={arrowKeys}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            class={`dot ${faces ? 'dot--face' : ''} ${value === n ? 'is-on' : ''}`}
            role="radio"
            aria-checked={value === n}
            tabIndex={n === (value ?? 1) ? 0 : -1}
            aria-label={`${label}: ${faces ? '' : `${n} de 5, `}${words[n - 1]}`}
            onClick={() => onPick(n)}
          >
            {faces ? <Carita level={n} /> : n}
          </button>
        ))}
      </div>
      {/* Explican la escala antes de tocarla; después lo dice el rótulo. Su hueco se queda. */}
      {!faces && <div class={`ends ${value ? 'unset--off' : ''}`} aria-hidden="true"><span>Baja</span><span>Alta</span></div>}
    </div>
  );
}
