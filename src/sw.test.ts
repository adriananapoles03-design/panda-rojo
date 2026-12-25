import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// El service worker de verdad (public/sw.js), con cachés, red y ventanas simuladas.
const source = readFileSync('public/sw.js', 'utf8');
const BASE = 'https://ejemplo.dev/panda-rojo/';
const abs = (url: string | { url: string }) => new URL(typeof url === 'string' ? url : url.url, BASE).href;

type Files = Record<string, string>;
const build = (n: number): Files => ({ './index.html': `usa app-${n}.js`, [`./assets/app-${n}.js`]: `js ${n}`, './favicon.svg': 'pandito' });

/** Un móvil: sus cachés duran entre una versión del service worker y otra. */
function phone() {
  const stores = new Map<string, Map<string, Response>>();
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      return { put: async (url: string, res: Response) => void stores.get(name)!.set(abs(url), res), keys: async () => [...stores.get(name)!.keys()] };
    },
    match: async (url: string | { url: string }, { cacheName }: { cacheName?: string } = {}) => {
      const names = cacheName ? [cacheName] : [...stores.keys()];
      return names.map((n) => stores.get(n)?.get(abs(url))).find(Boolean)?.clone();
    },
  };
  /** Lo que sirve la web. Sin nada, no hay red. */
  const net: { files?: Files } = {};
  const fetch = vi.fn(async (url: string | { url: string }, init?: RequestInit) => {
    if (!net.files) throw new TypeError('sin red');
    const file = Object.entries(net.files).find(([name]) => abs(name) === abs(url).replace(/\/$/, '/index.html'))?.[1];
    const res = new Response(file ?? '404', { status: file ? 200 : 404 });
    if (init?.integrity && init.integrity !== (file ?? '404')) throw new TypeError('no cuadra');
    return res;
  });
  const open = () => ({ url: BASE, navigate: vi.fn((): Promise<unknown> => Promise.resolve(null)) });
  const page = open();
  const pages = [page];

  const worker = (version: string, files: Files) => {
    const on: Record<string, (e: unknown) => void> = {};
    const self = {
      addEventListener: (type: string, fn: (e: unknown) => void) => void (on[type] = fn),
      skipWaiting: vi.fn(async () => undefined),
      clients: { claim: vi.fn(async () => undefined), matchAll: async () => pages },
      location: new URL(BASE + 'sw.js'),
    };
    // La huella de cada archivo es aquí su propio contenido.
    const code = source.replace('__VERSION__', version).replace('__PRECACHE__', () => JSON.stringify(Object.entries(files)));
    new Function('self', 'caches', 'fetch', code)(self, caches, fetch);
    const run = async (type: string, extra = {}) => {
      let work: Promise<unknown> = Promise.resolve();
      on[type]({ ...extra, waitUntil: (p: Promise<unknown>) => void (work = p) });
      await work;
    };
    const ask = async (url: string, mode = 'cors', method = 'GET') => {
      let answer: Promise<Response> | undefined;
      let after: Promise<unknown> | undefined;
      on.fetch({ request: { url: abs(url), mode, method }, respondWith: (p: Promise<Response>) => void (answer = p), waitUntil: (p: Promise<unknown>) => void (after = p) });
      const text = answer && (await answer).text();
      await after; // lo que queda haciendo detrás no puede fallar
      return text;
    };
    return { self, install: () => run('install'), activate: () => run('activate'), message: (data: string, ports: unknown[] = []) => run('message', { data, ports }), ask };
  };
  return { stores, caches, net, fetch, open, page, pages, worker };
}

/** Un móvil con la versión 1 instalada. */
async function installed() {
  const p = phone();
  p.net.files = build(1);
  const one = p.worker('1', build(1));
  await one.install();
  await one.activate();
  return { ...p, one };
}

describe('service worker', () => {
  it('sin red abre la versión instalada, entera', async () => {
    const { net, one } = await installed();
    net.files = undefined;
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
    expect(await one.ask('./?desde=icono', 'navigate')).toBe('usa app-1.js');
    expect(await one.ask('./assets/app-1.js')).toBe('js 1');
  });

  it('una versión nueva en la web no cambia nada de la instalada', async () => {
    const { net, one, stores, fetch } = await installed();
    net.files = build(2);
    const before = fetch.mock.calls.length;
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
    expect(await one.ask('./assets/app-1.js')).toBe('js 1');
    expect(fetch.mock.calls.length).toBe(before);
    expect(stores.size).toBe(1);
  });

  it('nunca contesta con la página cuando lo que falta es otro archivo', async () => {
    const { net, one } = await installed();
    expect(await one.ask('./assets/app-9.js')).toBe('404');
    net.files = undefined;
    await expect(one.ask('./assets/app-9.js')).rejects.toThrow('sin red');
  });

  it('no toca lo que no es suyo', async () => {
    const { one } = await installed();
    expect(await one.ask('https://otra.web/x')).toBeUndefined();
    expect(await one.ask('./', 'navigate', 'POST')).toBeUndefined();
  });

  it('pide cada archivo a la web, sin la caché del navegador y con su huella', async () => {
    const { fetch } = await installed();
    expect(fetch.mock.calls[0]).toEqual(['./index.html', { cache: 'reload', integrity: 'usa app-1.js' }]);
  });

  it.each<[string, Files | undefined]>([
    ['sin red', undefined],
    ['la web sirve el repo sin compilar', { './index.html': 'usa /src/main.tsx', './favicon.svg': 'pandito' }],
    ['index.html sigue siendo el anterior', { ...build(2), './index.html': 'usa app-1.js' }],
    ['falta el JS', { ...build(2), './assets/app-2.js': '' }],
  ])('si %s, la nueva no se instala y sigue la anterior', async (_, files) => {
    const { net, one, stores, worker } = await installed();
    net.files = files;
    await expect(worker('2', build(2)).install()).rejects.toThrow();
    expect([...stores.keys()]).toEqual(['panda-rojo:1']);
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
  });

  it('si no cabe entera, no deja media versión', async () => {
    const { net, stores, worker } = await installed();
    net.files = build(2);
    const two = worker('2', build(2));
    const set = Map.prototype.set;
    const full = vi.spyOn(Map.prototype, 'set').mockImplementation(function (this: Map<unknown, unknown>, k, v) {
      if (String(k).endsWith('app-2.js')) throw new Error('sin sitio');
      return set.call(this, k, v);
    });
    await expect(two.install()).rejects.toThrow('sin sitio');
    full.mockRestore();
    expect([...stores.keys()]).toEqual(['panda-rojo:1']);
  });

  it('la nueva espera a que se cierre la app, sin recargar nada', async () => {
    const { net, worker, page } = await installed();
    net.files = build(2);
    const two = worker('2', build(2));
    await two.install();
    expect(two.self.skipWaiting).not.toHaveBeenCalled();
    await two.activate();
    expect(page.navigate).not.toHaveBeenCalled();
    net.files = undefined;
    expect(await two.ask('./', 'navigate')).toBe('usa app-2.js');
    // Una página de la anterior que aún estuviera cargando encuentra lo suyo.
    expect(await two.ask('./assets/app-1.js')).toBe('js 1');
  });

  it('guarda solo la anterior, y no borra cachés de otras apps', async () => {
    const { net, stores, worker } = await installed();
    stores.set('otra-app', new Map());
    for (const n of [2, 3]) {
      net.files = build(n);
      const next = worker(String(n), build(n));
      await next.install();
      await next.activate();
    }
    expect([...stores.keys()]).toEqual(['otra-app', 'panda-rojo:2', 'panda-rojo:3']);
  });

  it('releva enseguida al service worker antiguo, que podía dejar la app en blanco, y recarga una vez', async () => {
    const { net, stores, worker, page } = phone();
    stores.set('panda-rojo-abc', new Map([[BASE, new Response('usa app-perdida.js')], [abs('./assets/app-0.js'), new Response('js 0')]]));
    net.files = build(1);
    const one = worker('1', build(1));
    await one.install();
    expect(one.self.skipWaiting).toHaveBeenCalled();
    await one.activate();
    expect(page.navigate).toHaveBeenCalledTimes(1);
    net.files = undefined;
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
    expect(await one.ask('./assets/app-0.js')).toBe('js 0');
    // La siguiente ya es una actualización como las demás.
    net.files = build(2);
    const two = worker('2', build(2));
    await two.install();
    expect(two.self.skipWaiting).not.toHaveBeenCalled();
  });

  /** Un móvil con el service worker antiguo y la versión 1 recién instalada. */
  async function relieved() {
    const p = phone();
    p.stores.set('panda-rojo-abc', new Map());
    p.net.files = build(1);
    const one = p.worker('1', build(1));
    await one.install();
    return { ...p, one };
  }

  it('al relevar al antiguo con dos ventanas no recarga ninguna: en la otra puede estar escribiendo', async () => {
    const { one, open, page, pages } = await relieved();
    const other = open();
    pages.push(other);
    await one.activate();
    expect(one.self.clients.claim).toHaveBeenCalled();
    expect(page.navigate).not.toHaveBeenCalled();
    expect(other.navigate).not.toHaveBeenCalled();
  });

  it('se hace cargo de la página antes de recargarla: sin eso, el navegador no le deja', async () => {
    const { one, page } = await relieved();
    let mine = false;
    one.self.clients.claim.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r));
      mine = true;
    });
    const claimed: boolean[] = [];
    page.navigate.mockImplementation(async () => claimed.push(mine));
    await one.activate();
    expect(claimed).toEqual([true]);
  });

  it('se activa sin esperar a la recarga, que a su vez le espera, y aunque falle', async () => {
    const stuck = await relieved();
    stuck.page.navigate.mockReturnValue(new Promise(() => undefined));
    const first = await Promise.race([stuck.one.activate().then(() => 'activo'), new Promise((r) => setTimeout(r, 200, 'parado'))]);
    expect(first).toBe('activo');
    const failing = await relieved();
    const closed = Promise.reject(new Error('cerrada'));
    const caught = vi.spyOn(closed, 'catch');
    failing.page.navigate.mockReturnValue(closed);
    await failing.one.activate();
    expect(caught).toHaveBeenCalled();
  });

  it('se hace cargo de la página también en la primera visita', async () => {
    const { one } = await installed();
    expect(one.self.clients.claim).toHaveBeenCalled();
  });

  it('si relevar al antiguo tarda, no recarga: puede estar anotando', async () => {
    const { net, stores, worker, page } = phone();
    stores.set('panda-rojo-abc', new Map());
    net.files = build(1);
    const one = worker('1', build(1));
    const later = Date.now() + 6000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    await one.install();
    await one.activate();
    clock.mockRestore();
    expect(one.self.skipWaiting).toHaveBeenCalled();
    expect(page.navigate).not.toHaveBeenCalled();
  });

  it.each(['toda', 'en parte'])('si el navegador borra su caché %s, se repone sola en la siguiente visita con red', async (how) => {
    const { net, one, stores } = await installed();
    if (how === 'toda') stores.clear();
    else stores.get('panda-rojo:1')!.delete(abs('./assets/app-1.js'));
    net.files = undefined;
    await one.ask('./', 'navigate').catch(() => undefined);
    net.files = build(1);
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
    net.files = undefined;
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
    expect(await one.ask('./assets/app-1.js')).toBe('js 1');
  });

  it('si al reponerse la web ya tiene otra versión, no guarda nada suyo', async () => {
    const { net, one, stores } = await installed();
    stores.clear();
    net.files = build(2);
    expect(await one.ask('./', 'navigate')).toBe('usa app-2.js');
    expect(await one.ask('./assets/app-2.js')).toBe('js 2');
    expect([...stores.values()].every((files) => !files.size)).toBe(true);
  });

  it('entera, no descarga nada al abrir', async () => {
    const { one, fetch } = await installed();
    fetch.mockClear();
    await one.ask('./', 'navigate');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('si las cachés no contestan, va a la red', async () => {
    const { one, caches } = await installed();
    vi.spyOn(caches, 'match').mockRejectedValue(new Error('caché rota'));
    vi.spyOn(caches, 'open').mockRejectedValue(new Error('caché rota'));
    expect(await one.ask('./', 'navigate')).toBe('usa app-1.js');
    expect(await one.ask('./assets/app-1.js')).toBe('js 1');
  });

  it('«Reintentar» usa ya la que esperaba', async () => {
    const { net, worker } = await installed();
    net.files = build(2);
    const two = worker('2', build(2));
    await two.install();
    await two.message('usar');
    expect(two.self.skipWaiting).toHaveBeenCalled();
  });

  it('«Reintentar» vuelve a descargar una instalada que se estropeó, y contesta siempre', async () => {
    const { net, one, stores } = await installed();
    stores.get('panda-rojo:1')!.delete(abs('./assets/app-1.js'));
    const port = { postMessage: vi.fn() };
    net.files = undefined;
    await one.message('reparar', [port]);
    net.files = build(1);
    await one.message('reparar', [port]);
    expect(port.postMessage).toHaveBeenCalledTimes(2);
    net.files = undefined;
    expect(await one.ask('./assets/app-1.js')).toBe('js 1');
  });
});
