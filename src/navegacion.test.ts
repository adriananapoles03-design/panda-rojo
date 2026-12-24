// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOME, toDay, toTab, type Place } from './lib/nav';
import { goTo, onPlace, settled, sheetClosed, sheetOpened, start } from './navegacion';

const at = () => history.state as Place;
const rest = (ms = 60) => new Promise((ok) => setTimeout(ok, ms));
const show = vi.fn();
const shown = () => show.mock.calls.map(([p]) => p.tab);
const tab = (name: Place['tab']) => goTo(() => toTab(name));
const openDay = () => goTo((from) => toDay(from, '2026-11-03', '2026-12-24'));

/** Una hoja como las de la app: al cerrarse avisa, sea por su botón o con «Atrás». */
function openSheet() {
  let open = true;
  const close = vi.fn(() => {
    if (open) setTimeout(sheetClosed); // el evento `close` llega después
    open = false;
  });
  sheetOpened(close);
  return close;
}

beforeEach(async () => {
  start();
  tab('hoy');
  await rest();
  onPlace(show);
  show.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('cola de pasos', () => {
  it('lo que se toca durante un retroceso espera y se aplica en orden', async () => {
    tab('calendario');
    openDay();
    expect(at().n).toBe(2);
    tab('hoy'); // retrocede dos: aún no ha llegado
    tab('ciclos');
    tab('ajustes');
    expect(at().n).toBe(2);
    await rest();
    expect(at()).toMatchObject({ n: 1, tab: 'ajustes' });
    expect(shown()).toEqual(['calendario', 'hoy', 'hoy', 'ciclos', 'ajustes']);
    history.back();
    await rest();
    expect(at()).toMatchObject(HOME);
  });

  it('si el retroceso no llega nunca, la app sigue al segundo', () => {
    tab('ajustes');
    vi.useFakeTimers();
    vi.spyOn(history, 'go').mockImplementation(() => undefined);
    tab('hoy');
    tab('ciclos');
    vi.advanceTimersByTime(900);
    expect(shown()).toEqual(['ajustes', 'hoy']);
    vi.advanceTimersByTime(200);
    expect(shown()).toEqual(['ajustes', 'hoy', 'ciclos']);
    expect(at()).toMatchObject({ n: 1, tab: 'ciclos' });
  });
});

describe('hojas', () => {
  it('cerrada por su botón, su entrada se va y la pantalla no se repinta', async () => {
    tab('ciclos');
    show.mockClear();
    const close = openSheet();
    expect(at()).toMatchObject({ n: 2, sheet: true });
    close();
    await rest();
    expect(at()).toMatchObject({ n: 1, tab: 'ciclos' });
    expect(at().sheet).toBeUndefined();
    expect(show).not.toHaveBeenCalled();
  });

  it('«Atrás» la cierra y no retrocede otra vez', async () => {
    tab('ciclos');
    show.mockClear();
    const close = openSheet();
    history.back();
    await rest();
    expect(close).toHaveBeenCalledTimes(1);
    expect(at()).toMatchObject({ n: 1, tab: 'ciclos' });
    expect(show).not.toHaveBeenCalled();
  });

  it('«Adelante» hacia una hoja cerrada no se queda en ella', async () => {
    openSheet()();
    await rest();
    history.forward();
    await rest(120);
    expect(at()).toMatchObject({ n: 0, tab: 'hoy' });
    expect(at().sheet).toBeUndefined();
  });

  it('cerrarla e ir a otro sitio a la vez no deja su entrada', async () => {
    tab('calendario');
    openDay();
    openSheet()();
    tab('ajustes');
    await rest(120);
    expect(at()).toMatchObject({ n: 1, tab: 'ajustes' });
  });

  it('lo que debe esperar, como imprimir, ocurre con su entrada ya retirada', async () => {
    tab('ciclos');
    openSheet();
    const seen: Place[] = [];
    sheetClosed();
    settled(() => seen.push(at()));
    expect(seen).toEqual([]);
    await rest();
    expect(seen).toMatchObject([{ n: 1, tab: 'ciclos' }]);
    settled(() => seen.push(at())); // sin nada pendiente, al momento
    expect(seen).toHaveLength(2);
  });
});

describe('recargar', () => {
  it('el mismo día sigue en el mismo sitio, sin la hoja', async () => {
    tab('calendario');
    openDay();
    sheetOpened(() => undefined);
    expect(start()).toMatchObject({ tab: 'hoy', date: '2026-11-03' });
    await rest();
    expect(at()).toMatchObject({ n: 2, date: '2026-11-03' });
    expect(at().sheet).toBeUndefined();
  });

  it('otro día abre en Hoy, con nada debajo', async () => {
    tab('calendario');
    openDay();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 864e5 });
    expect(start()).toEqual(HOME);
    await rest();
    expect(at()).toMatchObject(HOME);
    expect(at().date).toBeUndefined();
  });
});
