import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { insist } from './lib/insist';

const cache = new Map<string, unknown>();
const loaders = new Map<string, () => Promise<unknown>>();
const views = new Map<string, Set<(value: unknown) => void>>();

/** Pone unos datos en pantalla. Antes de pintar, los deja listos para que nada aparezca vacío y luego salte. */
export function prime(key: string, value: unknown) {
  cache.set(key, value);
  views.get(key)?.forEach((show) => show(value));
}

/** Las demás ventanas abiertas de la app: cuando una cambia unos datos, las otras los vuelven a leer. */
const others = 'BroadcastChannel' in globalThis ? new BroadcastChannel('panda-rojo') : undefined;
/** Datos cuyos borradores ya dejó colocados la otra ventana: aquí solo se recargan. */
const placed = new Set<string>();
others?.addEventListener('message', ({ data }) => {
  if (data.placed) placed.add(data.placed);
  else void reload(data, placed.delete(data));
});

const remote = new Map<string, (old: unknown, now: unknown) => void>();

/** Qué hacer, antes de pintarlos, al volver a leer unos datos: otra ventana pudo cambiarlos. */
export function onRemote<T>(key: string, change: (old: T, now: T) => void) {
  remote.set(key, change as (old: unknown, now: unknown) => void);
}

/** Vuelve a cargar unos datos tras cambiarlos y actualiza la pantalla que los muestra, sea la que sea. `done`: los borradores ya están colocados. */
export function refresh(key: string, done = false): Promise<void> {
  // En un mensaje aparte: una ventana con la versión anterior no lo entiende, pero sigue recargando.
  if (done) others?.postMessage({ placed: key });
  others?.postMessage(key);
  return reload(key, done);
}

/** Lo mismo, solo en esta ventana. Si no se puede leer, se queda lo último leído y se prueba otra vez al volver a la app. */
export async function reload(key: string, done = false): Promise<void> {
  const load = loaders.get(key);
  if (!load) return;
  let value: unknown;
  try {
    value = await insist(load);
  } catch {
    return document.addEventListener('visibilitychange', () => void reload(key), { once: true });
  }
  if (!done && cache.has(key)) remote.get(key)?.(cache.get(key), value);
  prime(key, value);
}

/** Carga datos asíncronos partiendo de lo último que se vio, y permite recargarlos tras guardar. */
export function useAsync<T>(key: string, load: () => Promise<T>, initial: T): [T, () => Promise<void>] {
  const [value, setValue] = useState<T>(() => (cache.has(key) ? (cache.get(key) as T) : initial));
  useEffect(() => {
    const show = (v: unknown) => setValue(() => v as T);
    loaders.set(key, load);
    if (!views.has(key)) views.set(key, new Set());
    views.get(key)!.add(show);
    reload(key);
    return () => void views.get(key)!.delete(show);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [value, () => refresh(key)];
}

/** Acciones que piden un segundo toque. La pregunta se retira al tocar fuera o a los 8 s. */
export function useConfirm(): [string, (id: string) => boolean] {
  const [asking, setAsking] = useState('');
  useEffect(() => {
    if (!asking) return;
    const forget = () => setAsking('');
    const outside = (e: Event) => !(e.target as Element).closest('.is-asking') && forget();
    const t = setTimeout(forget, 8000);
    document.addEventListener('pointerdown', outside);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', outside);
    };
  }, [asking]);
  /** true si es el segundo toque; si no, pregunta. */
  const confirm = (id: string) => {
    setAsking(asking === id ? '' : id);
    return asking === id;
  };
  return [asking, confirm];
}

/** Flechas en un grupo de opciones: mueven el foco y la selección, como en un control nativo. */
export function arrowKeys(e: KeyboardEvent) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=radio]')];
  const next = all[(all.indexOf(e.target as HTMLElement) + step + all.length) % all.length];
  next.focus();
  next.click();
}

/**
 * Al cambiar de día, los `parts` de la página entran por el lado hacia el que se va, como los meses. El día ya está puesto
 * y responde: solo se mueve su imagen. Si se cambia otra vez a mitad, sigue con la opacidad que llevara, sin parpadear.
 */
export function useSlide(page: { current: HTMLElement | null }, date: string, parts: string) {
  const shown = useRef(date);
  const moving = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    if (date === shown.current) return;
    const x = date > shown.current ? 16 : -16;
    shown.current = date;
    const half = moving.current.find((a) => a.playState === 'running')?.effect as KeyframeEffect | undefined;
    const opacity = half ? getComputedStyle(half.target!).opacity : 0;
    moving.current.forEach((a) => a.cancel());
    moving.current = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? []
      : [...page.current!.querySelectorAll(parts)].map((el) =>
          el.animate({ opacity: [opacity, 1], transform: [`translateX(${x}px)`, 'none'] }, { duration: 180, easing: 'ease-out' }),
        );
  }, [date]);
}

/** true si el navegador tiene conexión. La app funciona igual sin ella. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
