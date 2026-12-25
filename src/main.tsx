import { render } from 'preact';
import { App } from './app';
import { rebaseDrafts } from './borradores';
import { db, loadPauses, markUnset, seedSymptoms } from './db';
import { isProtected } from './device';
import { prime } from './hooks';
import { insist } from './lib/insist';
import './style.css';

async function preload() {
  await seedSymptoms().catch(() => undefined); // es escribir: si solo falla eso, se puede abrir
  const [logs, symptoms, pauses, safe] = await Promise.all([db.logs.toArray(), db.symptoms.orderBy('order').toArray(), loadPauses(), isProtected()]);
  prime('logs', logs);
  prime('symptoms', symptoms);
  prime('pauses', pauses);
  prime('protected', safe);
  // Un borrador escrito sin poder leer su día, o antes de que cambiara, se une a lo guardado.
  rebaseDrafts(logs, logs, true);
}

// Sin leer el diario no se pinta nada: vacía, parecería que se ha perdido. El fallo llega a index.html, que enseña su
// mensaje, igual que si la base no contesta. Conectarse no ayuda aquí: mientras se lee, dice otra cosa.
const hint = document.querySelector('#no-arranca p + p')!;
const online = hint.textContent;
hint.textContent = 'No consigo leer tu diario. Cierra la app del todo, también si está en otra ventana, y vuelve a abrirla.';

insist(preload).then(() => {
  hint.textContent = online;
  const root = document.getElementById('app')!;
  try {
    render(<App />, root);
  } catch (err) {
    root.textContent = ''; // vacía, para que salga el mensaje de index.html
    throw err;
  }
  markUnset().catch(() => undefined);
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}
