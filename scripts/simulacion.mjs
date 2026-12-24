// Comprueba con datos simulados las reglas de src/lib. Uso: node scripts/simulacion.mjs
// Orienta, no valida: los supuestos están aquí y en docs/rigor.md. Usa el código real de la app.
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
const { periodStarts, predictNext } = await vite.ssrLoadModule('/src/lib/cycle.ts');
const { sleepPainInsight } = await vite.ssrLoadModule('/src/lib/insights.ts');
const { addDays, diffDays } = await vite.ssrLoadModule('/src/lib/dates.ts');

// Azar con semilla: cada ejecución da lo mismo.
let seed = 20261224;
const uniform = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
const logNormal = (m, s) => {
  const v = Math.log(1 + (s / m) ** 2);
  return Math.exp(Math.log(m) - v / 2 + Math.sqrt(v) * normal());
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const pct = (x, n) => `${Math.round((100 * x) / n)} %`;

console.log('Predicción: aciertos dentro del margen, margen medio, error medio y avisos de retraso');
const WOMEN = 4000;
// Media y variación entre mujeres, variación propia, ciclos atípicos y reglas sin anotar.
const SCENARIOS = {
  regular: { mean: 28.7, between: 2.2, within: () => clamp(logNormal(1.8, 0.8), 0.5, 6), odd: 0, missed: 0 },
  'cohorte de Bull': { mean: 29.3, between: 3.4, within: () => clamp(logNormal(2.6, 2.5), 0.5, 12), odd: 0, missed: 0 },
  atípicos: { mean: 28.7, between: 3, within: () => clamp(logNormal(2.6, 2), 0.5, 12), odd: 0.06, missed: 0 },
  'atípicos y olvidos': { mean: 28.7, between: 3, within: () => clamp(logNormal(2.6, 2), 0.5, 12), odd: 0.06, missed: 0.05 },
};
for (const [name, s] of Object.entries(SCENARIOS)) {
  for (const n of [1, 2, 3, 6]) {
    let hits = 0, margin = 0, error = 0, late = 0, wide = 0, none = 0;
    for (let i = 0; i < WOMEN; i++) {
      const mean = s.mean + s.between * normal();
      const sd = s.within();
      const one = () => {
        const odd = uniform() < s.odd ? (uniform() < 0.75 ? 1 : -0.5) * (5 - 9 * Math.log(1 - uniform())) : 0;
        return clamp(Math.round(mean + sd * normal() + odd), 15, 90);
      };
      const starts = ['2024-01-01'];
      for (let c = 0; c < n; c++) starts.push(addDays(starts[c], one() + (uniform() < s.missed ? one() : 0)));
      const p = predictNext(starts);
      const real = addDays(starts[n], one());
      // Solo hay ciclos de más de 45 días: no se da fecha hasta que se confirmen.
      if (!p) { none++; continue; }
      hits += real >= p.from && real <= p.to;
      margin += diffDays(p.expected, p.to);
      error += Math.abs(diffDays(p.expected, real));
      late += diffDays(p.to, real) > 1;
      wide += p.wide;
    }
    const given = WOMEN - none;
    console.log(`  ${name}, ${n} ciclos: ${pct(hits, given)}, ±${(margin / given).toFixed(1)}, ${(error / given).toFixed(1)} días, retraso ${pct(late, given)}, sin afinar ${pct(wide, given)}, sin fecha ${pct(none, WOMEN)}`);
  }
}

console.log('Sangrado fuera de la regla: usuarias con algún inicio equivocado en 6 ciclos');
for (const flow of ['spotting', 'light']) {
  let wrong = 0;
  for (let i = 0; i < 2000; i++) {
    const real = ['2025-01-01'];
    const logs = [];
    const add = (date, flow) => logs.push({ date, flow, symptoms: [], updatedAt: 0 });
    for (let c = 0; c < 7; c++) {
      const length = clamp(Math.round(29.3 + 4.3 * normal()), 18, 60);
      for (let k = 0; k < 5; k++) add(addDays(real[c], k), k < 3 ? 'medium' : 'light');
      // Sangrado fuera de la regla en el 10 % de las fases foliculares y el 7,9 % de las lúteas.
      if (uniform() < 0.1) add(addDays(real[c], 5 + Math.floor(uniform() * (length - 17))), flow);
      if (uniform() < 0.079) add(addDays(real[c], length - 12 + Math.floor(uniform() * 12)), flow);
      if (c < 6) real.push(addDays(real[c], length));
    }
    wrong += periodStarts(logs).join() !== real.join();
  }
  console.log(`  anotado como ${flow === 'light' ? 'leve' : 'manchado'}: ${pct(wrong, 2000)}`);
}

console.log('Sueño y dolor sin relación alguna: veces que se afirma una');
// `like`: parecido de un día al siguiente. `own`: cuánto pesa esa parte lenta frente al azar de cada día.
for (const [name, like, own] of [['días sueltos', 0, 1], ['días parecidos', 0.5, 1], ['días muy parecidos', 0.8, 1], ['temporadas', 0.95, 0.7]]) {
  const out = [30, 60, 120].map((n) => {
    let found = 0;
    for (let i = 0; i < 1000; i++) {
      let a = normal(), b = normal();
      const mix = (x) => own * x + Math.sqrt(1 - own ** 2) * normal();
      const logs = Array.from({ length: n }, (_, d) => {
        a = like * a + Math.sqrt(1 - like ** 2) * normal();
        b = like * b + Math.sqrt(1 - like ** 2) * normal();
        return { date: addDays('2025-01-01', d), flow: 'none', symptoms: [], updatedAt: 0, sleepHours: Math.round((7 + 1.2 * mix(a)) * 2) / 2, pain: clamp(Math.round(4 + 2 * mix(b)), 0, 10) };
      });
      found += !!sleepPainInsight(logs);
    }
    return `${n} días ${pct(found, 1000)}`;
  });
  console.log(`  ${name}: ${out.join(', ')}`);
}
await vite.close();
