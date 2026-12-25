// Service worker de Panda Rojo: la app funciona sin conexión y se abre siempre desde una versión descargada entera.
// La nueva se prepara aparte y espera a que se cierre la app: nunca se mezclan dos. Si algo falla, sigue la que había.
// La versión y la lista de archivos, con la huella de cada uno, las rellena scripts/stamp-sw.mjs tras el build.
const CACHE = 'panda-rojo:__VERSION__';
const FILES = __PRECACHE__;

const born = Date.now();
let rescue = false; // releva al service worker antiguo, que podía mezclar versiones y dejar la app en blanco

/** Descarga la versión y solo la guarda si está todo y cada archivo es el del build. */
async function download() {
  // 'reload' se salta la caché del navegador, y con la huella no se cuela un archivo de otra publicación.
  const all = await Promise.all(FILES.map(([url, integrity]) => fetch(url, { cache: 'reload', integrity })));
  if (!all.every((res) => res.ok && !res.redirected)) throw new Error('Versión incompleta');
  const cache = await caches.open(CACHE);
  await Promise.all(all.map((res, i) => cache.put(FILES[i][0], res)));
}

/** El navegador puede borrar cachés. Si a esta versión le falta algo y la web aún la sirve, se repone; si ya hay otra, llegará como todas. */
async function restore() {
  const have = await (await caches.open(CACHE)).keys();
  if (have.length < FILES.length) await download();
}

async function install() {
  const names = await caches.keys();
  try {
    await download();
  } catch (err) {
    await caches.delete(CACHE);
    throw err;
  }
  // Las cachés del antiguo se llaman «panda-rojo-…». Con él no se espera: su página puede estar en blanco.
  rescue = names.some((k) => k.startsWith('panda-rojo-')) && !names.some((k) => k.startsWith('panda-rojo:') && k !== CACHE);
  if (rescue) await self.skipWaiting();
}

async function activate() {
  // La anterior se conserva hasta la próxima: una página suya a medio cargar aún encuentra su JS.
  const old = (await caches.keys()).filter((k) => /^panda-rojo[:-]/.test(k) && k !== CACHE);
  await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
  await self.clients.claim();
  // Desde aquí no se sabe si la página del antiguo está en blanco ni cuánto lleva abierta. Se recarga solo si es la única, y enseguida:
  // buscar versión nueva suele empezar al abrirla. Con más ventanas, o más tarde, podría estar escribiendo.
  if (!rescue || Date.now() - born > 5000) return;
  const pages = await self.clients.matchAll({ type: 'window' });
  // Sin esperar a que acabe: la página nueva espera a su vez a que termine esta activación.
  if (pages.length === 1) pages[0].navigate(pages[0].url).catch(() => undefined);
}

async function serve(req) {
  // Una caché que falla cuenta como vacía: se va a la red.
  const find = (url, cacheName) => caches.match(url, { cacheName, ignoreVary: true }).catch(() => undefined);
  return (await find(req, CACHE)) ?? (await (req.mode === 'navigate' ? find('./index.html', CACHE) : find(req))) ?? fetch(req);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const answer = serve(req);
  event.respondWith(answer);
  if (req.mode === 'navigate') event.waitUntil(answer.then(restore).catch(() => undefined));
});

// «Reintentar», en index.html, cuando la app no arranca.
self.addEventListener('message', (event) => {
  if (event.data === 'usar') event.waitUntil(self.skipWaiting());
  if (event.data === 'reparar')
    event.waitUntil(
      download()
        .catch(() => undefined)
        .then(() => event.ports[0].postMessage('')),
    );
});
