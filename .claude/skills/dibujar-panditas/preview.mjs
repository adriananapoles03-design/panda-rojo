// Hoja de contacto de panditas: claro/oscuro, tamaños reales y silueta.
// Uso (desde la raíz del repo):
//   node .claude/skills/dibujar-panditas/preview.mjs salida.png                  → componente real, todos los estados
//   node .claude/skills/dibujar-panditas/preview.mjs salida.png a.svg b.svg      → bocetos sueltos (usan las clases de style.css)
// Necesita Chrome/Chromium; si no lo encuentra, indícalo con CHROME=/ruta/al/binario.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const [out, ...files] = process.argv.slice(2);
if (!out) {
  console.error('Uso: preview.mjs salida.png [boceto.svg ...]');
  process.exit(1);
}

function findChrome() {
  const found = [
    process.env.CHROME,
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ];
  const cache = join(homedir(), '.cache/ms-playwright');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      found.push(join(cache, dir, 'chrome-linux64/chrome'), join(cache, dir, 'chrome-linux/chrome'));
    }
  }
  const chrome = found.find((p) => p && existsSync(p));
  if (!chrome) throw new Error('No encuentro Chrome. Usa CHROME=/ruta/al/binario');
  return chrome;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** VNode de Preact a texto. Basta para componentes sin hooks, como Pandito. */
function html(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (Array.isArray(node)) return node.map(html).join('');
  if (typeof node !== 'object') return esc(node);
  const { children, ...props } = node.props ?? {};
  if (typeof node.type === 'function') return html(node.type(node.props));
  const attrs = Object.entries(props)
    .filter(([, v]) => v != null && v !== false && typeof v !== 'function')
    .map(([k, v]) => ` ${k}="${esc(typeof v === 'object' ? Object.entries(v).map((e) => e.join(':')).join(';') : v)}"`)
    .join('');
  return `<${node.type}${attrs}>${html(children)}</${node.type}>`;
}

async function fromComponent() {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  try {
    const { Pandito, ACCESSORIES } = await server.ssrLoadModule('/src/components/Pandito.tsx');
    const list = ['calm', 'happy', 'tired', 'comfort'].map((mood) => [mood, { mood }]);
    for (const accessory of ACCESSORIES) list.push([accessory, { mood: 'happy', accessory }]);
    return list.map(([name, props]) => [name, html(Pandito(props))]);
  } finally {
    await server.close();
  }
}

const items = files.length ? files.map((f) => [basename(f, '.svg'), readFileSync(f, 'utf8')]) : await fromComponent();
const css = readFileSync('src/style.css', 'utf8');
const dark = css.match(/prefers-color-scheme: dark\)\s*{\s*:root\s*{([^}]*)}/)?.[1] ?? '';
const light = css.match(/:root\s*{([^}]*)}/)?.[1] ?? '';

const sized = (svg, px) =>
  svg.replace(/<svg([^>]*)>/, (_, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${px}" height="${px}">`);
const row = (theme) =>
  `<section class="${theme}">${items
    .map(([name, svg]) => `<figure>${sized(svg, 220)}<div>${sized(svg, 58)}${sized(svg, 32)}<span class="sil">${sized(svg, 58)}</span></div><figcaption>${esc(name)}</figcaption></figure>`)
    .join('')}</section>`;

const page = `<!doctype html><meta charset="utf-8"><style>${css}
.L{${light}}.D{${dark}}
*{animation:none!important;transition:none!important}
body{width:${items.length * 260}px}
section{display:flex;background:var(--bg);color:var(--ink)}
figure{width:260px;margin:0;padding:20px 0 12px;text-align:center}
figure div{display:flex;gap:14px;justify-content:center;align-items:end;margin-top:10px}
.sil{filter:brightness(0)}.D .sil{filter:brightness(0) invert(1)}
figcaption{font:13px system-ui;margin-top:6px}</style>${row('L')}${row('L D')}`;

const tmp = mkdtempSync(join(tmpdir(), 'panditas-'));
try {
  const file = join(tmp, 'hoja.html');
  writeFileSync(file, page);
  execFileSync(findChrome(), [
    '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1.5',
    `--user-data-dir=${join(tmp, 'perfil')}`, `--window-size=${items.length * 260},720`,
    `--screenshot=${resolve(out)}`, `file://${file}`,
  ], { stdio: 'ignore', timeout: 60000 });
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
for (const [name, svg] of items) console.log(`${name}: ${svg.length} B, ${gzipSync(svg).length} B gzip`);
console.log(resolve(out));
