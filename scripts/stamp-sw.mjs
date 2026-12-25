// Tras el build: rellena sw.js con la lista exacta de archivos, la huella de cada uno y una versión de caché.
// Uso: node scripts/stamp-sw.mjs [carpeta]
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const out = [];
const walk = (d) => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name !== 'sw.js') out.push('./' + relative(dir, p).split('\\').join('/'));
  }
};
walk(dir);
// El minificador puede perder en silencio reglas que no conoce: sin esta, el fondo de las hojas se iría de golpe.
const css = out.filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(dir, f), 'utf8')).join('');
if (!/dialog::backdrop\{[^}]*transition:[^}]*allow-discrete/.test(css)) throw new Error('El CSS del build ha perdido la salida de dialog::backdrop');
// Lo que pide index.html tiene que estar en la lista, o la app no abriría sin conexión.
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const asked = [...html.matchAll(/<(?:script|link|img)\b[^>]*?\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
const lost = asked.filter((f) => !out.includes(f));
if (lost.length || !asked.some((f) => f.endsWith('.js'))) throw new Error(`index.html pide archivos que no están en el build: ${lost.join(', ') || 'ningún JS'}`);
const version = Date.now().toString(36);
const files = out.map((f) => [f, 'sha256-' + createHash('sha256').update(readFileSync(join(dir, f))).digest('base64')]);
const file = join(dir, 'sw.js');
const src = readFileSync(file, 'utf8')
  .replace("const CACHE = 'panda-rojo:__VERSION__';", `const CACHE = 'panda-rojo:${version}';`)
  .replace('const FILES = __PRECACHE__;', `const FILES = ${JSON.stringify(files)};`);
if (/__(VERSION|PRECACHE)__/.test(src)) throw new Error('sw.js ha quedado sin rellenar');
writeFileSync(file, src);
console.log(`sw.js: ${out.length} archivos en caché, versión ${version}`);
