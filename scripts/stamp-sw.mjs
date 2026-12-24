// Tras el build: rellena dist/sw.js con la lista exacta de archivos y una versión de caché.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = 'dist';
const out = ['./'];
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
const version = Date.now().toString(36);
const file = join(dir, 'sw.js');
const src = readFileSync(file, 'utf8')
  .replace("const CACHE = 'panda-rojo-__VERSION__';", `const CACHE = 'panda-rojo-${version}';`)
  .replace('const SHELL = __PRECACHE__;', `const SHELL = ${JSON.stringify(out)};`);
writeFileSync(file, src);
console.log(`sw.js: ${out.length} archivos en caché, versión ${version}`);
