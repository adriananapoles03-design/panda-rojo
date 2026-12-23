import { useState } from 'preact/hooks';
import { Hoy } from './screens/Hoy';
import { Calendario } from './screens/Calendario';
import { Ajustes } from './screens/Ajustes';
import { Ciclos } from './screens/Ciclos';
import { useOnline } from './hooks';
import { todayISO } from './lib/dates';

type Tab = 'hoy' | 'calendario' | 'ciclos' | 'ajustes';

export function App() {
  const [tab, setTab] = useState<Tab>('hoy');
  const [date, setDate] = useState(todayISO());
  const online = useOnline();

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
        {tab === 'hoy' && <Hoy date={date} onDate={setDate} />}
        {tab === 'calendario' && <Calendario onPick={openDay} />}
        {tab === 'ciclos' && <Ciclos />}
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
          <button key={key} class={tab === key ? 'is-active' : ''} aria-current={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
