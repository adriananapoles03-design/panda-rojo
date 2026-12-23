import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { drafts, Hoy } from './screens/Hoy';
import { Calendario } from './screens/Calendario';
import { Ajustes } from './screens/Ajustes';
import { Ciclos } from './screens/Ciclos';
import { useOnline } from './hooks';
import { todayISO } from './lib/dates';
import { checkDay, showDay, type Month } from './lib/day';

const TEXT_FIELD = 'textarea, input:not([type=range])';

type Tab = 'hoy' | 'calendario' | 'ciclos' | 'ajustes';

export function App() {
  const [tab, setTab] = useState<Tab>('hoy');
  const [view, setView] = useState(() => showDay(todayISO(), todayISO()));
  const { date, today } = view;
  const setDate = (d: string) => setView(showDay(d, todayISO()));
  // El calendario recuerda el mes al volver de un día.
  const [month, setMonth] = useState<Month>(null);
  const online = useOnline();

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
        {!online && <span class="pill pill--offline">Sin conexión: todo sigue aquí</span>}
      </header>

      <main class="main">
        {tab === 'hoy' && <Hoy date={date} today={today} onDate={setDate} />}
        {tab === 'calendario' && <Calendario month={month} onMonth={setMonth} today={today} onPick={openDay} />}
        {tab === 'ciclos' && <Ciclos today={today} />}
        {tab === 'ajustes' && <Ajustes />}
      </main>

      <nav class="tabbar" aria-label="Principal">
        {(
          [
            ['hoy', 'Hoy'],
            ['calendario', 'Calendario'],
            ['ciclos', 'Ciclos'],
            ['ajustes', 'Ajustes'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button key={key} class={tab === key ? 'is-active' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
