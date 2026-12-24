import { useEffect, useRef, useState } from 'preact/hooks';
import { addSymptom, changePauses, db, hideSymptom, importBackup, loadPauses, restoreSymptom, restoreSymptoms } from '../db';
import { getCare, isProtected, makeCopy, updateCare } from '../device';
import { avisar, retirarAviso } from '../components/Aviso';
import { Opciones } from '../components/Hoja';
import { refresh, useAsync, useConfirm } from '../hooks';
import { parseBackup, type Backup } from '../lib/backup';
import { collected, copyAge, imported } from '../lib/care';
import { countCycles } from '../lib/cycle';
import { shortDate, todayISO } from '../lib/dates';
import { activePause, changePause, endPause, FIRST_DAY, REASONS, restorePause, startPause, type Pause, type Reason } from '../lib/pause';
import { symptomsFor, type Symptom } from '../lib/symptoms';

/** `aim`: se llega desde Hoy para pausar las estimaciones o volver a ellas. */
export function Ajustes({ aim, onGuide }: { aim: boolean; onGuide: () => void }) {
  const [symptoms, reload] = useAsync('symptoms', () => db.symptoms.orderBy('order').toArray(), [] as Symptom[]);
  const [name, setName] = useState('');
  const [added, setAdded] = useState('');
  const [msg, setMsg] = useState('');
  const [safe] = useAsync('protected', isProtected, false);
  // Por confirmar: un síntoma o 'restaurar'.
  const [asking, confirm] = useConfirm();

  // Copia ya leída y validada, a la espera de confirmar.
  const [backup, setBackup] = useState<Backup>();
  const dialog = useRef<HTMLDialogElement>(null);

  const [pauses] = useAsync('pauses', loadPauses, [] as Pause[]);
  const [pauseMsg, setPauseMsg] = useState('');
  const pause = activePause(pauses);
  const first = pauses.reduce((a, p) => (p.to && p.to > a ? p.to : a), FIRST_DAY); // sin pisar una pausa anterior
  const toggle = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (aim) toggle.current?.focus();
  }, []);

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
        const rows = document.querySelectorAll<HTMLElement>('.list--symptoms .btn');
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
      setMsg('');
      dialog.current?.showModal();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const importData = async () => {
    if (!backup) return;
    try {
      const wasEmpty = (await db.logs.count()) === 0;
      await importBackup(backup);
      avisar(); // deshacer algo de antes ya no viene a cuento
      const count = countCycles(await db.logs.toArray().catch(() => []), todayISO());
      updateCare((care) => collected(imported(care, backup, wasEmpty, todayISO()), count));
      await Promise.all(['symptoms', 'logs', 'pauses'].map(refresh));
      setMsg(`Importados ${backup.logs.length} días.${activePause(await loadPauses()) ? ' Las estimaciones están en pausa.' : ''}`);
    } catch {
      setMsg('No se pudo importar. Tus datos siguen como estaban: prueba otra vez.');
    }
  };

  const restoreDefaults = async () => {
    if (!confirm('restaurar')) return;
    await restoreSymptoms();
    retirarAviso('síntoma');
    setAdded('');
    reload();
  };

  return (
    <section class="screen">
      <header class="screen__head">
        <h1 class="title">Ajustes</h1>
      </header>

      <div class="card">
        <h2 class="h2">Estimaciones</h2>
        <label class="opt opt--switch">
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
            <div class="field field--row">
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
            <Opciones<Reason | undefined>
              legend="Motivo (opcional)"
              value={pause.reason}
              onPick={(reason) => setPauses((all) => changePause(all, { reason }, todayISO()))}
              options={[...Object.entries(REASONS).map(([value, label]) => ({ value: value as Reason, label })), { value: undefined, label: 'Prefiero no decirlo' }]}
            />
            <p class="muted small">El motivo es solo para ti. Se guarda en este dispositivo y va en tu copia, sin cifrar; en el informe no sale.</p>
            <p class="muted small">Cuando vuelvas, estimaré desde tu próxima regla. Los ciclos que coincidan con la pausa se ven, pero no cuentan.</p>
          </>
        )}
        {pauses.some((p) => p.to) && (
          <>
            <h3 class="h3">Pausas anteriores</h3>
            <ul class="list">
              {pauses.map((p) => p.to && (
                <li key={p.from}>
                  <span>Del {shortDate(p.from, true)} al {shortDate(p.to, true)}{p.reason && ` · ${REASONS[p.reason]}`}</span>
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
        <button class="btn btn--ghost" onClick={onGuide}>Guía y cuándo consultar</button>
      </div>

      <div class="card">
        <h2 class="h2">Mis síntomas</h2>
        <p class="muted small">Si quitas uno, sigue en los días en que lo anotaste.</p>
        <ul class="list list--symptoms">
          {symptomsFor(symptoms, []).map((s, i) => (
            <li key={s.id}>
              <span>{s.name}</span>
              <button
                class={`btn btn--ghost ${asking === s.id ? 'is-asking' : ''}`}
                aria-label={asking === s.id ? `Confirmar: quitar ${s.name} de la lista` : `Quitar ${s.name}`}
                onClick={() => remove(s, i)}
              >
                {asking === s.id ? '¿Quitar?' : 'Quitar'}
              </button>
            </li>
          ))}
        </ul>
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
        <button class={`btn btn--ghost ${asking === 'restaurar' ? 'is-asking' : ''}`} onClick={restoreDefaults}>
          {asking === 'restaurar' ? 'Se ocultarán los tuyos. ¿Restaurar?' : 'Restaurar lista por defecto'}
        </button>
      </div>

      <div class="card">
        <h2 class="h2">Mis datos</h2>
        <p class="muted small">
          {safe
            ? 'Todo se guarda solo en este dispositivo. El navegador ha aceptado no borrarlo para hacer sitio, pero se perdería al borrar sus datos o perder el móvil.'
            : 'Todo se guarda solo en este dispositivo, y el navegador podría borrarlo si se queda sin sitio. Una copia guardada fuera lo evita.'}
        </p>
        <p class="copyage">Última copia: <strong>{copyAge(getCare().last, todayISO())}</strong></p>
        <p class="muted small">La copia lleva datos de salud sin cifrar: guárdala donde solo tú la veas.</p>
        <div class="tabs-inline">
          <button class="btn btn--primary" onClick={async () => { const said = await makeCopy(); if (said) setMsg(said); }}>Exportar copia</button>
          <label class="btn">
            Importar copia
            <input type="file" accept="application/json" class="sr" onChange={readBackup} />
          </label>
        </div>
        <dialog ref={dialog} class="card" aria-labelledby="importar">
          <p id="importar">
            ¿Importar {backup?.logs.length} días y {backup?.symptoms.length} síntomas? Los días con la misma fecha se sustituyen.
            {activePause(backup?.pauses ?? []) && ' La copia trae las estimaciones en pausa.'}
          </p>
          <form method="dialog" class="tabs-inline">
            <button class="btn">Cancelar</button>
            <button class="btn btn--primary" onClick={importData}>Importar</button>
          </form>
        </dialog>
        {msg && <p class="status" role="status">{msg}</p>}
      </div>
    </section>
  );
}
