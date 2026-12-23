import { useEffect, useRef, useState } from 'preact/hooks';
import { addSymptom, db, hideSymptom, importBackup, restoreSymptoms } from '../db';
import { useAsync } from '../hooks';
import { makeBackup, parseBackup, type Backup } from '../lib/backup';
import { symptomsFor, type Symptom } from '../lib/symptoms';

export function Ajustes() {
  const [symptoms, reload] = useAsync('symptoms', () => db.symptoms.orderBy('order').toArray(), [] as Symptom[]);
  const [name, setName] = useState('');
  const [added, setAdded] = useState('');
  const [msg, setMsg] = useState('');
  // Acción pendiente de confirmar: un síntoma o 'restaurar'. Se olvida sola a los 3 s.
  const [asking, setAsking] = useState('');
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => setAsking(''), 3000);
    return () => clearTimeout(t);
  }, [asking]);

  // Copia ya leída y validada, a la espera de confirmar.
  const [backup, setBackup] = useState<Backup>();
  const dialog = useRef<HTMLDialogElement>(null);

  const add = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    const { result, symptom } = await addSymptom(name);
    setName('');
    setAdded(result === 'new' ? '' : `«${symptom.name}» ${result === 'back' ? 'vuelve a estar' : 'ya está'} en tu lista.`);
    reload();
  };

  const remove = async (id: string) => {
    if (asking !== id) return setAsking(id);
    setAsking('');
    await hideSymptom(id);
    setAdded('');
    reload();
  };

  const exportData = async () => {
    const backup = makeBackup(await db.logs.toArray(), await db.symptoms.toArray());
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panda-rojo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Copia exportada. Guárdala en un lugar seguro.');
  };

  const readBackup = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      setBackup(parseBackup(await file.text()));
      setMsg('');
      dialog.current?.showModal();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo leer la copia.');
    }
  };

  const importData = async () => {
    if (!backup) return;
    try {
      await importBackup(backup);
      reload();
      setMsg(`Importados ${backup.logs.length} días.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo importar.');
    }
  };

  const restoreDefaults = async () => {
    if (asking !== 'restaurar') return setAsking('restaurar');
    setAsking('');
    await restoreSymptoms();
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
          {symptomsFor(symptoms, []).map((s) => (
            <li key={s.id}>
              <span>{s.name}</span>
              <button
                class={`btn btn--ghost ${asking === s.id ? 'is-asking' : ''}`}
                aria-label={asking === s.id ? `Confirmar: quitar ${s.name} de la lista` : `Quitar ${s.name}`}
                onClick={() => remove(s.id)}
              >
                {asking === s.id ? '¿Quitar de la lista?' : 'Quitar'}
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
        <p class="muted small">Todo se guarda en este dispositivo. Exporta una copia cuando quieras y guárdala fuera del teléfono.</p>
        <div class="tabs-inline">
          <button class="btn btn--primary" onClick={exportData}>Exportar copia</button>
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
