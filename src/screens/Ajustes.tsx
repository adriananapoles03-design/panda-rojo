import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addSymptom, changePauses, db, hideSymptom, importBackup, loadPauses, restoreSymptom, restoreSymptoms, undoImport, type Imported } from '../db';
import { drafts, importDrafts } from '../borradores';
import { getCare, isProtected, makeCopy, updateCare, type Said } from '../device';
import { avisar, focusOn, retirarAviso } from '../components/Aviso';
import { Hoja, Opciones } from '../components/Hoja';
import { Signo } from '../components/Signo';
import { prime, refresh, useAsync, useConfirm } from '../hooks';
import { parseBackup, type Backup } from '../lib/backup';
import { collected, copyAge, imported, isOwn, leftOut, undoCare, without } from '../lib/care';
import { countCycles, type DayLog } from '../lib/cycle';
import { shortDate, shortRange, todayISO } from '../lib/dates';
import { pendingDrafts } from '../lib/drafts';
import { importedText, importText, mergeCopy, undoneText } from '../lib/merge';
import { activePause, changePause, endPause, FIRST_DAY, REASONS, restorePause, startPause, type Pause, type Reason } from '../lib/pause';
import { isDefaultList, symptomsFor, type Symptom } from '../lib/symptoms';
import { inTurn } from '../lib/turns';

/** `aim`: las veces que se ha pedido, desde Hoy o la guía, pausar las estimaciones o volver a ellas. */
export function Ajustes({ aim, onGuide, onDay }: { aim: number; onGuide: () => void; onDay: (date: string) => void }) {
  const [symptoms, reload] = useAsync('symptoms', () => db.symptoms.orderBy('order').toArray(), [] as Symptom[]);
  const [name, setName] = useState('');
  const [added, setAdded] = useState('');
  const [msg, setMsg] = useState<Said>();
  const out = msg?.days?.[msg.days.length - 1];
  const [safe] = useAsync('protected', isProtected, false);
  // Por confirmar: un síntoma o 'restaurar'.
  const [asking, confirm] = useConfirm();

  // Copia ya leída y validada, a la espera de confirmar.
  const [backup, setBackup] = useState<Backup>();

  const [pauses] = useAsync('pauses', loadPauses, [] as Pause[]);
  const [logs] = useAsync('logs', () => db.logs.toArray(), [] as DayLog[]);
  // Se rehace si otra ventana cambia algo: la hoja siempre dice lo que va a pasar.
  const plan = useMemo(() => backup && mergeCopy({ logs, symptoms, pauses }, backup, Date.now(), isOwn(getCare(), backup)), [backup, logs, symptoms, pauses]);
  const left = leftOut(getCare(), logs, pendingDrafts(drafts, logs, todayISO()));
  const [pauseMsg, setPauseMsg] = useState('');
  const pause = activePause(pauses);
  const first = pauses.reduce((a, p) => (p.to && p.to > a ? p.to : a), FIRST_DAY); // sin pisar una pausa anterior
  const toggle = useRef<HTMLInputElement>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!aim) return;
    toggle.current!.focus({ preventScroll: true });
    toggle.current!.closest('.opt')!.scrollIntoView({ block: 'center' });
    setLit(true);
    const t = setTimeout(() => setLit(false), 2000);
    return () => clearTimeout(t);
  }, [aim]);

  const setPauses = async (change: (all: Pause[]) => Pause[]) => {
    let saved = true;
    try {
      await changePauses(change);
      setPauseMsg('');
    } catch {
      saved = false;
      setPauseMsg('No se pudo guardar. Prueba otra vez.');
    }
    await refresh('pauses').catch(() => undefined);
    return saved;
  };

  const removePause = async (old: Pause) => {
    if (!confirm(old.from) || !(await setPauses((all) => all.filter((p) => p.from !== old.from)))) return;
    avisar({
      text: 'Pausa quitada: esos ciclos vuelven a contar.',
      tag: 'pausa',
      undo: async () => {
        await changePauses((all) => restorePause(all, old));
        await refresh('pauses');
        if (!(await loadPauses()).some((p) => p.from === old.from)) return 'Ya hay otra pausa en esas fechas y la he dejado como está.';
      },
      back: () => toggle.current ?? undefined,
    });
  };

  const add = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    const { result, symptom } = await addSymptom(name);
    retirarAviso('síntoma');
    setName('');
    setAdded(result === 'new' ? '' : `«${symptom.name}» ${result === 'back' ? 'vuelve a estar' : 'ya está'} en tu lista.`);
    reload();
  };

  const remove = async ({ id, name }: Symptom, i: number) => {
    if (!confirm(id)) return;
    const before = await hideSymptom(id);
    setAdded('');
    await reload();
    avisar({
      text: `«${name}» quitado.`,
      tag: 'síntoma',
      undo: before && (async () => {
        await restoreSymptom(before);
        await refresh('symptoms');
      }),
      // El mismo si vuelve; si no, el que ocupa su sitio o el último.
      back: () => {
        const rows = document.querySelectorAll<HTMLElement>('.chip--quit');
        return rows[Math.min(i, rows.length - 1)];
      },
    });
  };

  const readBackup = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      // Si no se puede ni abrir, vale el mismo mensaje que para un archivo ilegible.
      setBackup(parseBackup(await file.text().catch(() => '')));
      setMsg(undefined);
    } catch (err) {
      setMsg({ text: (err as Error).message });
    }
  };

  const importData = async () => {
    if (!backup) return;
    let done: Imported;
    let undoDrafts: ReturnType<typeof importDrafts>;
    try {
      [done, undoDrafts] = await inTurn(async () => {
        const all = await importBackup(backup, db, isOwn(getCare(), backup));
        const undoDrafts = importDrafts(all.before.logs, all.after.logs);
        prime('logs', all.after.logs);
        return [all, undoDrafts] as const;
      });
    } catch {
      return setMsg({ text: 'No se pudo importar. Tus datos siguen como estaban: prueba otra vez.' });
    }
    const { merge, before, after } = done;
    const all = ['symptoms', 'logs', 'pauses'];
    const known = getCare();
    updateCare((care) => collected(imported(care, backup, !before.logs.length, todayISO()), countCycles(after.logs, todayISO())));
    const mine = getCare();
    await Promise.all(all.map((key) => refresh(key, true))).catch(() => undefined);
    // Otra ventana pudo adelantarse y dejar esta copia sin nada que aportar.
    if (!merge.changes) return avisar({ text: importText(merge)[0] });
    avisar({
      text: importedText(merge),
      tag: 'importar',
      stays: 'ajustes',
      undo: async () => {
        const { days, pause } = await inTurn(async () => {
          const old = await db.logs.toArray();
          const undone = await undoImport(done, [...drafts.values()].flatMap((d) => d.symptoms.map((s) => s.id)));
          const now = await db.logs.toArray();
          undoDrafts(old, now);
          prime('logs', now);
          return undone;
        });
        updateCare((care) => undoCare(care, known, mine));
        await Promise.all(all.map((key) => refresh(key, true))).catch(() => undefined);
        return undoneText(days, todayISO(), pause);
      },
      back: () => document.querySelector<HTMLElement>('input[type=file]') ?? undefined,
    });
  };

  const restoreDefaults = async () => {
    if (!confirm('restaurar')) return;
    await restoreSymptoms();
    retirarAviso('síntoma');
    setAdded('');
    await reload();
    focusOn(); // el botón ya no está
  };

  return (
    <section class="screen">
      <header class="screen__head">
        <h1 class="title">Ajustes</h1>
      </header>

      <button class="guia__jump" onClick={onGuide}>
        <strong>Guía y cuándo consultar</strong> Tu ciclo y cómo lo calculo
      </button>

      <div class="card">
        <h2 class="h2">Mis datos</h2>
        <p class="muted small">
          {safe
            ? 'Todo está solo en este dispositivo. El navegador no lo borrará para hacer sitio, pero se pierde si borras sus datos.'
            : 'Todo está solo en este dispositivo, y el navegador podría borrarlo.'}{' '}
          Guarda una copia donde solo tú la veas: va sin cifrar.
        </p>
        <p class="copyage">Última copia: <strong>{copyAge(getCare().last, todayISO())}</strong>{left.length > 0 && `, ${without(left, todayISO())}`}</p>
        <div class="tabs-inline">
          <button class="btn btn--primary" onClick={async () => { const said = await makeCopy(); if (said) setMsg(said); }}>Hacer copia</button>
          <label class="btn">
            Importar copia
            <input type="file" accept="application/json" class="sr" onChange={readBackup} />
          </label>
        </div>
        {plan && (
          <Hoja title="Importar copia" class="importar" held={plan.changes} onClose={() => setBackup(undefined)}>
            {importText(plan).map((text) => <p key={text}>{text}</p>)}
            <form method="dialog" class="tabs-inline">
              {plan.changes ? (
                <>
                  <button class="btn">Cancelar</button>
                  <button class="btn btn--primary" onClick={importData}>Importar</button>
                </>
              ) : (
                <button class="btn">Cerrar</button>
              )}
            </form>
          </Hoja>
        )}
        {msg && (
          <p class="status" role="status">
            {msg.text}
            {out && <> <button class="link link--in" onClick={() => onDay(out)}>Abrir el {shortDate(out)}</button></>}
          </p>
        )}
      </div>

      <div class="card">
        <h2 class="h2">Estimaciones</h2>
        <label class={`opt opt--switch ${lit ? 'is-lit' : ''}`}>
          <span>Ahora no estimar<small>Con anticoncepción hormonal, embarazo o posparto, por ejemplo, las fechas pueden no valer. Tu diario y tu historial siguen igual.</small></span>
          <input
            ref={toggle}
            type="checkbox"
            role="switch"
            checked={!!pause}
            onClick={(e) => {
              const on = e.currentTarget.checked;
              retirarAviso('pausa');
              setPauses((all) => (on ? startPause(all, todayISO()) : endPause(all, todayISO())));
            }}
          />
        </label>
        {pause && (
          <>
            <div class="field field--row field--sub">
              <label for="pause-from">Desde</label>
              <input
                id="pause-from"
                type="date"
                value={pause.from}
                min={first}
                max={todayISO()}
                onChange={(e) => {
                  const from = e.currentTarget.value;
                  if (from >= first && from <= todayISO()) setPauses((all) => changePause(all, { from }, todayISO()));
                }}
                // Una fecha que no vale no se guarda: queda la última buena y se dice cuál sirve.
                onBlur={(e) => {
                  const from = e.currentTarget.value;
                  if (from >= first && from <= todayISO()) return;
                  e.currentTarget.value = pause.from;
                  setPauseMsg(`Esa fecha no vale. Elige una entre el ${shortDate(first, true)} y hoy.`);
                }}
              />
            </div>
            {/* Sigue abierto al elegir: nada se mueve bajo el dedo y las flechas recorren la lista. */}
            <details>
              <summary>{pause.reason ? `Motivo: ${REASONS[pause.reason]}` : 'Añadir un motivo (opcional)'}</summary>
              <Opciones<Reason | undefined>
                legend="¿Cuál es el motivo?"
                value={pause.reason}
                onPick={(reason) => setPauses((all) => changePause(all, { reason }, todayISO()))}
                options={[...Object.entries(REASONS).map(([value, label]) => ({ value: value as Reason, label })), { value: undefined, label: 'Prefiero no decirlo' }]}
              />
              <p class="muted small">El motivo es solo para ti. Se guarda en este dispositivo y va en tu copia, sin cifrar; en el informe no sale.</p>
            </details>
            <p class="muted small">Cuando vuelvas, estimaré desde tu próxima regla. Los ciclos que coincidan con la pausa se ven, pero no cuentan.</p>
          </>
        )}
        {pauses.some((p) => p.to) && (
          <>
            <h3 class="h3">Pausas anteriores</h3>
            <ul class="list">
              {pauses.map((p) => p.to && (
                <li key={p.from}>
                  <span>Del {shortRange(p.from, p.to, true).join(' al ')}{p.reason && ` · ${REASONS[p.reason]}`}</span>
                  <button
                    class={`btn btn--ghost ${asking === p.from ? 'is-asking' : ''}`}
                    aria-label={`${asking === p.from ? 'Confirmar: quitar' : 'Quitar'} la pausa del ${shortDate(p.from, true)}`}
                    onClick={() => removePause(p)}
                  >
                    {asking === p.from ? '¿Quitar?' : 'Quitar'}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {pauseMsg && <p class="status" role="alert">{pauseMsg}</p>}
      </div>

      <div class="card">
        <h2 class="h2">Mis síntomas</h2>
        <p class="muted small">Toca uno para quitarlo de la lista. Sigue en los días en que lo anotaste.</p>
        <div class="chips">
          {symptomsFor(symptoms, []).map((s, i) => (
            <button
              key={s.id}
              class={`chip chip--quit ${asking === s.id ? 'is-asking' : ''}`}
              aria-label={asking === s.id ? `Confirmar: quitar ${s.name} de la lista` : `Quitar ${s.name}`}
              onClick={() => remove(s, i)}
            >
              <span>{s.name}&nbsp;<Signo d="close" /></span>
              {asking === s.id && <b>¿Quitar?</b>}
            </button>
          ))}
        </div>
        <form class="addrow" onSubmit={add}>
          <input
            type="text"
            placeholder="Nuevo síntoma"
            value={name}
            maxLength={40}
            onInput={(e) => {
              setName((e.target as HTMLInputElement).value);
              setAdded('');
            }}
          />
          <button class="btn btn--primary" type="submit">Añadir</button>
        </form>
        {added && <p class="status" role="status">{added}</p>}
        {!isDefaultList(symptoms) && (
          <button class={`btn btn--ghost ${asking === 'restaurar' ? 'is-asking' : ''}`} onClick={restoreDefaults}>
            {asking === 'restaurar' ? 'Se ocultarán los tuyos. ¿Restaurar?' : 'Restaurar lista por defecto'}
          </button>
        )}
      </div>
    </section>
  );
}
