import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { drafts, Hoy } from './screens/Hoy';
import { Calendario } from './screens/Calendario';
import { Ajustes } from './screens/Ajustes';
import { Ciclos } from './screens/Ciclos';
import { Guia } from './screens/Guia';
import { Aviso } from './components/Aviso';
import { useOnline } from './hooks';
import { todayISO } from './lib/dates';
import { checkDay, showDay, type Month } from './lib/day';

const TEXT_FIELD = 'textarea, input:not([type=range])';

type Tab = 'hoy' | 'calendario' | 'ciclos' | 'ajustes';

// Iconos propios de 24px, todos con el mismo trazo.
const TABS: [Tab, string, string][] = [
  ['hoy', 'Hoy', 'M5.5 9.5C2.5 5 4 3 8.5 5.5Q12 4.5 15.5 5.5C20 3 21.5 5 18.5 9.5C22 15 18 19.5 12 19.5S2 15 5.5 9.5ZM8.8 12v.6M15.2 12v.6M11 15.5h2'],
  ['calendario', 'Calendario', 'M6.5 5.5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2ZM4.5 10h15M8.5 3.5v4M15.5 3.5v4'],
  ['ciclos', 'Ciclos', 'M19.5 12A7.5 7.5 0 1 1 17 6.4L19.5 8.6M19.5 4.5v4.1h-4.1'],
  ['ajustes', 'Ajustes', 'M4 8h8M17 8h3M4 16h3M12 16h8M12 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M7 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0'],
];

export function App() {
  const [tab, setTab] = useState<Tab>('hoy');
  const [view, setView] = useState(() => showDay(todayISO(), todayISO()));
  const { date, today } = view;
  const setDate = (d: string) => setView(showDay(d, todayISO()));
  // El calendario recuerda el mes al volver de un día.
  const [month, setMonth] = useState<Month>(null);
  const online = useOnline();
  const [guide, setGuide] = useState(false);
  const openGuide = () => setGuide(true);
  // Se llega a Ajustes desde «Ahora no estimar», o a Ciclos desde «Ver»: el foco va a ese control o a la colección.
  const [aim, setAim] = useState(false);

  // El día puede cambiar con la app abierta o en segundo plano.
  useEffect(() => {
    const check = (returning: boolean) => {
      if (document.hidden) return;
      setView((v) =>
        checkDay(v, todayISO(), { returning, editing: drafts.has(v.date) || !!document.activeElement?.matches(TEXT_FIELD) }),
      );
    };
    const back = () => check(true);
    const clock = setInterval(() => check(false), 30_000);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    return () => {
      clearInterval(clock);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
    };
  }, []);

  // Cada pestaña o día empieza arriba; tocar la activa vuelve al inicio.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    // Lo que se escribía era de otro día: el teclado no debe seguir en este.
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.matches(TEXT_FIELD)) field.blur();
  }, [tab, date]);
  const go = (next: Tab) => {
    setAim(false);
    if (next === 'hoy') setDate(todayISO());
    if (next === tab) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (tab === 'calendario') setMonth(null);
    }
    setTab(next);
  };

  const openDay = (d: string) => {
    setDate(d);
    setTab('hoy');
  };

  return (
    <div class="app">
      <header class="topbar">
        <strong class="brand">Panda Rojo</strong>
        <div id="pending" />
        {!online && <span class="pill pill--offline">Sin conexión: todo sigue aquí</span>}
      </header>

      <main class="main">
        {tab === 'hoy' && <Hoy date={date} today={today} onDate={setDate} onGuide={openGuide} onPause={() => { go('ajustes'); setAim(true); }} onCollection={() => { go('ciclos'); setAim(true); }} />}
        {tab === 'calendario' && <Calendario month={month} onMonth={setMonth} today={today} onPick={openDay} />}
        {tab === 'ciclos' && <Ciclos today={today} aim={aim} />}
        {tab === 'ajustes' && <Ajustes aim={aim} onGuide={openGuide} />}
      </main>

      {tab !== 'hoy' && <Aviso />}
      {guide && <Guia onClose={() => setGuide(false)} />}

      <nav class="tabbar" aria-label="Principal">
        {TABS.map(([key, label, icon]) => (
          <button key={key} class={tab === key ? 'is-active' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
