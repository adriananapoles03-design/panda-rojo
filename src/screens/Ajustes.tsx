import { useRef, useState } from 'preact/hooks';
import { addSymptom, db, hideSymptom, importBackup, restoreSymptom, restoreSymptoms } from '../db';
import { getCare, isProtected, makeCopy, updateCare } from '../device';
import { avisar, retirarAviso } from '../components/Aviso';
import { refresh, useAsync, useConfirm } from '../hooks';
import { parseBackup, type Backup } from '../lib/backup';
import { copyAge, imported } from '../lib/care';
import { todayISO } from '../lib/dates';
import { symptomsFor, type Symptom } from '../lib/symptoms';

export function Ajustes() {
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
        const rows = document.querySelectorAll<HTMLElement>('.list .btn');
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
      updateCare((care) => imported(care, backup, wasEmpty, todayISO()));
      reload();
      setMsg(`Importados ${backup.logs.length} días.`);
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
        <h2 class="h2">Mis síntomas</h2>
        <p class="muted small">Si quitas uno, sigue en los días en que lo anotaste.</p>
        <ul class="list">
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
