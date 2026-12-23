import { render } from 'preact';
import { App } from './app';
import { seedSymptoms } from './db';
import './style.css';

seedSymptoms().finally(() => {
  render(<App />, document.getElementById('app')!);
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
