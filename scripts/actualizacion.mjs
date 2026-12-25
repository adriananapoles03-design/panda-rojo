// Comprueba en Chromium que la app abre siempre, también con una actualización a medias.
// Uso: npm run build && CHROME=/ruta/a/chrome node scripts/actualizacion.mjs [carpeta para capturas]
// Sirve builds de verdad en /panda-rojo/, como GitHub Pages: con 600 s de caché HTTP y, a ratos, el repo sin compilar.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const LAST_OLD = 'c3ebe72'; // última versión publicada con el service worker que podía mezclar versiones
const PORT = 4312;
const URL_ = `http://localhost:${PORT}/panda-rojo/`;
const shots = process.argv[2] && resolve(process.argv[2]);
if (shots) mkdirSync(shots, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'panda-rojo-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, cwd = '.') => execFileSync(cmd, args, { cwd, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });

// ── Versiones ──────────────────────────────────────────────────────────────
const extract = (ref, to) => {
  mkdirSync(to);
  writeFileSync(to + '.tar', run('git', ['archive', ref]));
  run('tar', ['-xf', to + '.tar', '-C', to]);
  return to;
};
/** Otra publicación del mismo build: cambia el JS y, con él, su nombre. */
const variant = (from, name, js = '') => {
  const dir = join(tmp, name);
  cpSync(from, dir, { recursive: true });
  const assets = join(dir, 'assets');
  const old = readdirSync(assets).find((f) => f.endsWith('.js'));
  writeFileSync(join(assets, old), `${js};${readFileSync(join(assets, old), 'utf8')}\n// ${name}`);
  renameSync(join(assets, old), join(assets, name + '.js'));
  writeFileSync(join(dir, 'index.html'), readFileSync(join(dir, 'index.html'), 'utf8').replace(old, name + '.js'));
  return dir;
};
const stamped = (dir, source) => {
  cpSync(join(source, 'public/sw.js'), join(dir, 'sw.js'));
  run('node', [join(resolve(source), 'scripts/stamp-sw.mjs'), ...(source === '.' ? [dir] : [])], source === '.' ? '.' : join(dir, '..'));
  return dir;
};
const oldRepo = extract(LAST_OLD, join(tmp, 'repo-antiguo'));
symlinkSync(resolve('node_modules'), join(oldRepo, 'node_modules'));
run('npm', ['run', 'build'], oldRepo);
// El sello antiguo siempre trabaja sobre «dist»: cada variante va en su propia carpeta.
const oldVariant = (name) => {
  const dir = variant(join(oldRepo, 'dist'), name);
  mkdirSync(join(tmp, 'v-' + name));
  renameSync(dir, join(tmp, 'v-' + name, 'dist'));
  return stamped(join(tmp, 'v-' + name, 'dist'), oldRepo);
};
const V = {
  viejaA: oldVariant('viejaA'),
  viejaB: oldVariant('viejaB'),
  A: stamped(variant('dist', 'A'), '.'),
  B: stamped(variant('dist', 'B'), '.'),
  rota: stamped(variant('dist', 'rota', "throw new Error('rota a propósito')"), '.'),
  sinPintar: stamped(variant('dist', 'sinPintar', "{const crear=document.createElementNS;document.createElementNS=function(ns,tag,...x){if(tag==='nav')throw new Error('a propósito');return crear.call(this,ns,tag,...x)}}"), '.'),
  parada: stamped(variant('dist', 'parada', 'IDBFactory.prototype.open=()=>({})'), '.'),
  // Lo que GitHub Pages sirve un par de minutos en cada publicación.
  repoViejo: oldRepo,
  repo: resolve('.'),
};

// ── Servidor ───────────────────────────────────────────────────────────────
const net = { dir: '', down: false, cutJs: false, slowJs: 0, age: 600, noSw: false };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.tsx': 'application/octet-stream' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, URL_).pathname;
  const js = path.endsWith('.js') && !path.endsWith('/sw.js');
  if (js && net.slowJs) await wait(net.slowJs);
  if (net.down || (net.cutJs && js)) return req.socket.destroy();
  const file = path.startsWith('/panda-rojo/') && join(net.dir, path.slice('/panda-rojo/'.length) || 'index.html');
  const found = file && extname(file) && existsSync(file) && !(net.noSw && path.endsWith('/sw.js'));
  res.writeHead(found ? 200 : 404, { 'content-type': found ? (TYPES[extname(file)] ?? 'text/plain') : 'text/html', 'cache-control': `max-age=${net.age}` });
  res.end(found ? readFileSync(file) : '<!doctype html><title>404</title>');
}).listen(PORT);
server.keepAliveTimeout = 1;

// ── Navegador ──────────────────────────────────────────────────────────────
const cached = join(process.env.HOME ?? '', '.cache/ms-playwright');
const chrome =
  process.env.CHROME ??
  (existsSync(cached) ? readdirSync(cached) : []).filter((d) => /^chromium-/.test(d)).sort().reverse().map((d) => join(cached, d, 'chrome-linux64/chrome')).find(existsSync);
if (!chrome) throw new Error('No encuentro Chromium: indica su ruta en CHROME');
const browser = spawn(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + join(tmp, 'perfil'), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, ko) => {
  let text = '';
  browser.stderr.on('data', (d) => {
    const m = (text += d).match(/ws:\/\/\S+/);
    if (m) ok(m[0]);
  });
  setTimeout(() => ko(new Error('Chromium no arranca')), 15000);
});
const ws = new WebSocket(wsUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  pending.get(m.id)?.(m);
  pending.delete(m.id);
};
const send = (method, params = {}, sessionId) =>
  new Promise((ok, ko) => {
    pending.set(++id, (m) => (m.error ? ko(new Error(`${method}: ${m.error.message}`)) : ok(m.result)));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

/** Un móvil recién estrenado, con su propio almacenamiento. */
async function phone() {
  const { browserContextId } = await send('Target.createBrowserContext');
  const open = async (ms = 0) => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    await s('Page.enable');
    await s('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    // Apunta si el mensaje de «no arranca» llegó a verse, aunque fuera un instante.
    await s('Page.addScriptToEvaluateOnNewDocument', {
      source: "window.marca=Math.random();(function mira(){const a=document.getElementById('no-arranca');if(a&&a.getClientRects().length)window.avisado=true;requestAnimationFrame(mira)})()",
    });
    const ev = async (expression) => {
      const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'error en la página');
      return r.result.value;
    };
    const state = () =>
      ev(`(()=>{const shown=e=>!!e&&e.getClientRects().length>0;const js=[...document.scripts].map(s=>s.src).find(Boolean)||'';
        return{app:shown(document.querySelector('#app .tabbar')),aviso:shown(document.getElementById('no-arranca')),avisado:!!window.avisado,js:js.split('/').pop().replace(/\\.js$/,''),marca:window.marca}})()`).catch(() => ({}));
    const until = async (test, ms = 12000) => {
      const end = Date.now() + ms;
      let now;
      do {
        now = await state();
        if (test(now)) return now;
        await wait(100);
      } while (Date.now() < end);
      return now;
    };
    /**
     * Espera a que lo publicado quede preparado detrás. El navegador decide cuándo buscarlo, y en un equipo cargado tarda:
     * con un tiempo fijo, a veces fallaba la prueba y no la app.
     */
    const prepared = async (ms = 15000) => {
      const name = /CACHE = '([^']+)'/.exec(existsSync(join(net.dir, 'sw.js')) ? readFileSync(join(net.dir, 'sw.js'), 'utf8') : '')?.[1];
      if (!name || name.includes('__') || net.down || net.cutJs || net.noSw) return;
      const end = Date.now() + ms;
      const ready = `Promise.all([caches.has('${name}'),navigator.serviceWorker.getRegistration()]).then(([has,r])=>has&&!!r&&!r.installing)`;
      while (!(await ev(ready).catch(() => false)) && Date.now() < end) await wait(100);
    };
    const goTo = () => s('Page.navigate', { url: URL_ });
    await goTo();
    if (ms) await wait(ms);
    return {
      s, ev, state, until, prepared,
      reload: () => s('Page.reload'),
      shot: async (name) => shots && writeFileSync(join(shots, name + '.png'), Buffer.from((await s('Page.captureScreenshot')).data, 'base64')),
      close: async () => {
        await send('Target.closeTarget', { targetId });
        await wait(400);
      },
    };
  };
  /** Abre, espera a que se vea la app, deja `ms` para lo que ocurra detrás y cierra. Si no se dicen, espera también a que quede preparado. */
  const visit = async (ms) => {
    const page = await open();
    const seen = await page.until((x) => x.app);
    await wait(ms ?? 2000);
    if (ms === undefined) await page.prepared();
    await page.close();
    return seen;
  };
  const offline = async () => {
    net.down = true;
    const seen = await visit(100);
    net.down = false;
    return seen;
  };
  return { open, visit, offline, end: () => send('Target.disposeBrowserContext', { browserContextId }) };
}

// ── Casos ──────────────────────────────────────────────────────────────────
let failed = 0;
const check = (name, seen, ok) => {
  if (!ok) failed++;
  console.log(`${ok ? '  bien ' : '  MAL  '} ${name}${ok ? '' : '  ' + JSON.stringify(seen)}`);
};
const opens = (name, seen, js) => check(`${name}: abre${js ? ' ' + js : ''}`, seen, seen.app && !seen.avisado && (!js || seen.js === js));
const serve = (dir, more = {}) => Object.assign(net, { dir, down: false, cutJs: false, slowJs: 0, age: 600, noSw: false }, more);
const scene = async (name, body) => {
  console.log(name);
  const p = await phone();
  try {
    await body(p);
  } catch (err) {
    check('sin errores', String(err), false);
  }
  await p.end();
};
/** Un móvil con la versión A instalada. */
const withA = async (p) => {
  serve(V.A);
  await p.visit();
};
/** Uno con la versión publicada, instalada hace más de 600 s: la caché del navegador ya caducó. */
const withOld = async (p) => {
  serve(V.viejaA, { age: 0 });
  await p.visit();
};

await scene('Control: con el service worker antiguo falla, como en la evaluación', async (p) => {
  await withOld(p);
  serve(V.viejaB, { cutJs: true });
  await p.visit(300);
  const seen = await p.offline();
  check('sin red se queda en blanco', seen, !seen.app);
});

await scene('Actualización normal', async (p) => {
  await withA(p);
  serve(V.B);
  opens('primera apertura, B se prepara detrás', await p.visit(), 'A');
  opens('sin red, la siguiente', await p.offline(), 'B');
  opens('con red', await p.visit(), 'B');
});

await scene('Se corta entre el HTML y el JS', async (p) => {
  await withA(p);
  serve(V.B, { cutJs: true });
  opens('durante el corte', await p.visit(), 'A');
  opens('sin red', await p.offline(), 'A');
  serve(V.B);
  opens('vuelve la red', await p.visit(), 'A');
  opens('sin red, la siguiente', await p.offline(), 'B');
});

await scene('Sesión de 0,9 s', async (p) => {
  await withA(p);
  serve(V.B, { slowJs: 700 });
  const page = await p.open(900);
  opens('a los 0,9 s', await page.state(), 'A');
  await page.close();
  opens('sin red', await p.offline());
  opens('con red', await p.visit());
  opens('sin red otra vez', await p.offline(), 'B');
});

await scene('La web sirve el repo sin compilar', async (p) => {
  await withA(p);
  serve(V.repo);
  opens('mientras dura', await p.visit(), 'A');
  opens('otra vez', await p.visit(), 'A');
  opens('sin red', await p.offline(), 'A');
  serve(V.B);
  await p.visit();
  opens('sin red, ya publicada', await p.offline(), 'B');
});

await scene('Servidor caído', async (p) => {
  await withA(p);
  serve(V.B, { down: true });
  opens('caído', await p.visit(), 'A');
  serve(V.B);
  await p.visit();
  opens('sin red, tras volver', await p.offline(), 'B');
});

await scene('Dos ventanas', async (p) => {
  await withA(p);
  const [one, two] = [await p.open(), await p.open()];
  await Promise.all([one, two].map((w) => w.until((x) => x.app)));
  serve(V.B);
  await one.reload();
  await wait(1000);
  await one.prepared();
  opens('se recarga una con B ya preparada', await one.until((x) => x.app), 'A');
  opens('la otra', await two.state(), 'A');
  await one.close();
  await two.reload();
  await wait(1000);
  opens('la otra, recargada', await two.until((x) => x.app), 'A');
  await two.close();
  opens('sin red, cerradas las dos', await p.offline(), 'B');
});

await scene('Desde la versión publicada, sana', async (p) => {
  await withOld(p);
  const before = await p.open();
  await before.until((x) => x.app);
  await before.ev("document.querySelector('.segs .seg,[role=radio]').click()");
  await wait(300);
  const draft = await before.ev("localStorage.getItem('panda-rojo:borradores')");
  await before.close();
  serve(V.A);
  const page = await p.open();
  await page.until((x) => x.app);
  const seen = await page.until((x) => x.app && x.js === 'A', 20000);
  opens('la primera visita acaba en la nueva', seen, 'A');
  // La nueva le añade de qué partía (`from`); lo escrito es lo mismo.
  const kept = await page.ev("localStorage.getItem('panda-rojo:borradores')");
  check('el borrador sigue', kept, !!draft && draft === JSON.stringify(JSON.parse(kept), (k, v) => (k === 'from' ? undefined : v)));
  await wait(1500);
  check('se recarga una sola vez', seen, (await page.state()).marca === seen.marca);
  await page.close();
  opens('sin red', await p.offline(), 'A');
  serve(V.B);
  opens('la siguiente actualización ya no recarga', await p.visit(), 'A');
  opens('sin red, la siguiente', await p.offline(), 'B');
});

await scene('Desde la versión publicada, con otra ventana en la que está escribiendo', async (p) => {
  await withOld(p);
  const writing = await p.open();
  const before = await writing.until((x) => x.app);
  serve(V.A);
  const page = await p.open();
  await page.until((x) => x.app);
  await page.prepared();
  await wait(3000);
  opens('la otra sigue sin recargarse', await writing.state(), 'viejaA');
  check('es la misma página', before, (await writing.state()).marca === before.marca);
  await writing.reload();
  await wait(500);
  opens('al recargarla', await writing.until((x) => x.app), 'A');
  await writing.close();
  await page.close();
  opens('sin red', await p.offline(), 'A');
});

for (const [what, dirty] of [['un index.html sin su JS', () => serve(V.viejaB, { cutJs: true })], ['el repo sin compilar', () => serve(V.repoViejo)], ['el repo de esta versión', () => serve(V.repo)]]) {
  await scene(`Desde la versión publicada, con la caché contaminada con ${what}`, async (p) => {
    await withOld(p);
    dirty();
    await p.visit(800);
    const broken = await p.offline();
    check('estaba rota', broken, !broken.app);
    serve(V.A);
    const page = await p.open();
    check('se cura sola en la primera visita con red', await page.state(), (await page.until((x) => x.app)).app);
    await page.prepared();
    await wait(2000);
    await page.close();
    opens('sin red', await p.offline(), 'A');
  });
}

await scene('Desde la versión publicada, contaminada y con la red lenta', async (p) => {
  await withOld(p);
  serve(V.repoViejo);
  await p.visit(800);
  serve(V.A, { slowJs: 7000 });
  const page = await p.open(10000);
  await page.close();
  serve(V.A);
  opens('al volver a abrir', await p.visit(), 'A');
  opens('sin red', await p.offline(), 'A');
});

await scene('Primera visita: el JS no llega', async (p) => {
  serve(V.A, { cutJs: true });
  const page = await p.open();
  const seen = await page.until((x) => x.aviso);
  check('sale el mensaje', seen, seen.aviso);
  for (const theme of ['light', 'dark']) {
    await page.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await wait(200);
    await page.shot('no-arranca-' + theme);
  }
  await page.ev("document.querySelector('#no-arranca button').click()");
  await wait(1000);
  check('Reintentar sin que haya cambiado nada vuelve al mensaje', seen, (await page.until((x) => x.aviso)).aviso);
  serve(V.A);
  await page.ev("document.querySelector('#no-arranca button').click()");
  opens('Reintentar', await page.until((x) => x.app), 'A');
  await page.prepared();
  await wait(500);
  await page.close();
  opens('sin red', await p.offline(), 'A');
});

await scene('Una versión que falla al arrancar', async (p) => {
  await withA(p);
  serve(V.rota);
  await p.visit();
  const page = await p.open();
  check('sale el mensaje', await page.state(), (await page.until((x) => x.aviso)).aviso);
  net.down = true;
  await page.ev("document.querySelector('#no-arranca button').click()");
  await wait(1000);
  check('Reintentar sin red vuelve al mensaje', await page.state(), (await page.until((x) => x.aviso)).aviso);
  serve(V.B);
  await page.ev("document.querySelector('#no-arranca button').click()");
  opens('Reintentar trae la arreglada', await page.until((x) => x.app), 'B');
  await page.close();
  opens('sin red', await p.offline(), 'B');
});

for (const [what, now] of [['sin red', () => (net.down = true)], ['con el repo sin compilar publicado', () => serve(V.repo)]]) {
  await scene(`Una versión que falla, con la buena ya esperando y ${what}`, async (p) => {
    await withA(p);
    serve(V.rota);
    await p.visit();
    const page = await p.open();
    await page.until((x) => x.aviso);
    serve(V.B);
    await page.reload();
    await wait(1000);
    await page.prepared();
    const seen = await page.until((x) => x.aviso);
    check('la buena espera', seen, seen.aviso && (await page.ev('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)')));
    now();
    await page.ev("document.querySelector('#no-arranca button').click()");
    opens('Reintentar', await page.until((x) => x.app), 'B');
    await page.close();
    opens('sin red', await p.offline(), 'B');
  });
}

await scene('El navegador borra las cachés', async (p) => {
  const wipe = async () => {
    const page = await p.open();
    await page.until((x) => x.app);
    await page.ev('caches.keys().then(k=>Promise.all(k.map(n=>caches.delete(n))))');
    await page.close();
  };
  serve(V.A, { age: 0 });
  await p.visit();
  await wipe();
  opens('con red', await p.visit(), 'A');
  opens('sin red', await p.offline(), 'A');
  await wipe();
  serve(V.B, { age: 0 });
  opens('con otra versión ya publicada', await p.visit());
  opens('sin red', await p.offline(), 'B');
});

await scene('Falla al pintar, o la base no contesta', async (p) => {
  serve(V.sinPintar);
  const one = await p.open();
  check('sale el mensaje al fallar', await one.state(), (await one.until((x) => x.aviso)).aviso);
  await one.close();
  const other = await phone();
  serve(V.parada);
  const two = await other.open();
  check('sale el mensaje a los diez segundos', await two.state(), (await two.until((x) => x.aviso, 13000)).aviso);
  await two.close();
  await other.end();
});

await scene('A la versión instalada le falta el JS', async (p) => {
  await withA(p);
  net.down = true;
  const page = await p.open();
  await page.until((x) => x.app);
  await page.ev("caches.keys().then(async k=>{const c=await caches.open(k[0]);for(const r of await c.keys())if(r.url.endsWith('.js'))await c.delete(r)})");
  await page.reload();
  await wait(500);
  // La caché HTTP del navegador puede salvarla: solo interesa que no quede en blanco.
  const seen = await page.until((x) => x.app || x.aviso);
  check('abre o sale el mensaje', seen, seen.app || seen.aviso);
  serve(V.A, { noSw: true }); // tampoco si no se puede buscar una nueva
  const { marca } = await page.state();
  await page.ev('void reintentar(document.querySelector("#no-arranca button"))');
  opens('Reintentar', await page.until((x) => x.app && x.marca !== marca, 10000), 'A');
  check('la caché queda reparada', '', await page.ev("caches.match(new URL('assets/A.js',location.href)).then(Boolean)"));
  await page.close();
  opens('sin red', await p.offline(), 'A');
});

await scene('Arranque lento', async (p) => {
  serve(V.A, { slowJs: 4000 });
  const page = await p.open();
  opens('sin que asome el mensaje', await page.until((x) => x.app, 9000), 'A');
  await page.close();
});

console.log(failed ? `${failed} comprobaciones mal` : 'Todo abre.');
browser.kill();
server.close();
await wait(300);
rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
process.exit(failed ? 1 : 0);
