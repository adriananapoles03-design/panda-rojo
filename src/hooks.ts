import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

const cache = new Map<string, unknown>();

/** Deja datos listos antes de pintar, para que nada aparezca vacío y luego salte. */
export function prime(key: string, value: unknown) {
  cache.set(key, value);
}

/** Carga datos asíncronos partiendo de lo último que se vio, y permite recargarlos tras guardar. */
export function useAsync<T>(key: string, load: () => Promise<T>, initial: T): [T, () => Promise<void>] {
  const [value, setValue] = useState<T>(() => (cache.has(key) ? (cache.get(key) as T) : initial));
  const alive = useRef(true);
  const reload = useCallback(async () => {
    const v = await load();
    cache.set(key, v);
    if (alive.current) setValue(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);
  return [value, reload];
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
