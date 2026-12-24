// «Atrás» del móvil y del navegador, con la History API. Adónde lleva cada paso está en lib/nav.ts.
import { HOME, readPlace, type Place } from './lib/nav';

/** Pinta un sitio, a la altura `y`. `aim`, si además hay que llevar el foco a algo de él. */
type Show = (place: Place, y: number, aim: boolean) => void;
let show: Show = () => undefined;

/** La hoja abierta, si la hay: cómo se cierra y qué entrada tiene debajo. */
let sheet: { close: () => void; under: number } | undefined;

/** Retroceso pedido por la app: llega un poco después, y hasta entonces lo demás espera su turno. */
let landed: (() => void) | undefined;
let timer: number | undefined;
const waiting: (() => void)[] = [];

const here = () => readPlace(history.state);
const run = (job: () => void) => void (landed ? waiting.push(job) : job());

function land() {
  const then = landed!;
  landed = undefined;
  clearTimeout(timer);
  then();
  while (!landed && waiting.length) waiting.shift()!();
}

function back(steps: number, then: () => void = () => undefined) {
  landed = then;
  timer = window.setTimeout(land, 1000); // si no llegara, la app no se queda esperando
  history.go(-steps);
}

const showHere = () => show(here(), here().y ?? 0, false);

addEventListener('popstate', () => {
  if (landed) return land();
  const { n, sheet: closed } = here();
  // «Adelante» hacia una hoja que ya se cerró: no se queda en una entrada donde «Atrás» no haría nada.
  if (closed) return back(1, showHere);
  const open = sheet;
  sheet = undefined;
  open?.close();
  if (open?.under !== n) showHere();
});

/** Empieza donde se quedó la página al recargar, sin la hoja que hubiera encima. */
export function start(): Place {
  history.scrollRestoration = 'manual';
  const place = here();
  if (place === HOME) history.replaceState(HOME, '');
  if (place.sheet) back(1);
  return place;
}

export const onPlace = (paint: Show) => void (show = paint);

/** Va a un sitio: lo apila, sustituye al actual o retrocede hasta él, según su profundidad. */
export const goTo = (pick: (from: Place) => Place, aim = false) =>
  run(() => {
    const from = here();
    const next = pick(from);
    const settle = () => history.replaceState(next, '');
    if (next.n > from.n) {
      history.replaceState({ ...from, y: scrollY }, '');
      history.pushState(next, '');
    } else if (next.n === from.n) settle();
    else back(from.n - next.n, settle);
    show(next, 0, aim);
  });

/** Apunta algo en la entrada actual, por si se recarga o se vuelve a ella. */
export const remember = (change: Partial<Place>) => run(() => history.replaceState({ ...here(), ...change }, ''));

export const sheetOpened = (close: () => void) =>
  run(() => {
    const from = here();
    sheet = { close, under: from.n };
    history.pushState({ ...from, n: from.n + 1, sheet: true }, '');
  });

/** Se cerró por su botón o con Esc: su entrada sobra. Si se cerró con «Atrás», ya no está. */
export const sheetClosed = () =>
  run(() => {
    sheet = undefined;
    if (here().sheet) back(1);
  });
