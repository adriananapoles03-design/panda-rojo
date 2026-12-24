import { render } from 'preact';
import { App } from './app';
import { db, seedSymptoms } from './db';
import { isProtected } from './device';
import { prime } from './hooks';
import './style.css';

async function preload() {
  await seedSymptoms();
  const [logs, symptoms, safe] = await Promise.all([db.logs.toArray(), db.symptoms.orderBy('order').toArray(), isProtected()]);
  prime('logs', logs);
  prime('symptoms', symptoms);
  prime('protected', safe);
}

preload()
  .catch(() => undefined)
  .then(() => render(<App />, document.getElementById('app')!));

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}
