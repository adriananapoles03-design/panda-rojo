import { render } from 'preact';
import { App } from './app';
import { db, loadPauses, markUnset, seedSymptoms } from './db';
import { isProtected } from './device';
import { prime } from './hooks';
import './style.css';

async function preload() {
  await seedSymptoms();
  const [logs, symptoms, pauses, safe] = await Promise.all([db.logs.toArray(), db.symptoms.orderBy('order').toArray(), loadPauses(), isProtected()]);
  prime('logs', logs);
  prime('symptoms', symptoms);
  prime('pauses', pauses);
  prime('protected', safe);
}

preload()
  .catch(() => undefined)
  .then(() => {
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
