# Panda Rojo

PWA offline para registrar el ciclo menstrual. Preact + TypeScript + Vite + Dexie. Interfaz, comentarios y commits en español.

## Comandos

- `npm run dev` · `npm test` · `npm run build` (tipos, build y service worker)
- Antes de dar algo por terminado: `npm test && npm run build`.
- Cada push a `main` publica en GitHub Pages: trabaja en una rama.

## Ligera ante todo

- Tope de build: **100 KB gzip en total, entre JS y CSS**. No es un objetivo: cada KB se justifica. Compara el tamaño que imprime el build antes y después.
- Sin dependencias de ejecución nuevas: primero la plataforma (CSS, SVG, APIs web). Si una parece imprescindible, pregunta antes e indica cuánto pesa.
- Sin fuentes web, imágenes de mapa de bits (salvo `apple-touch-icon.png`, que iOS exige) ni librerías de iconos o animación.

## Los panditas son el alma de la app

Para dibujar o tocar cualquier pandito usa el skill `dibujar-panditas`.

## Diseño

Colores, tipografía, formas y sus reglas están en `DESIGN.md`. Léelo antes de tocar la interfaz y actualízalo si cambias un token.

## Interacción premium

- Toda acción responde al instante: estado `:active` visible y la interfaz no espera a la base de datos.
- Animaciones de 150 a 300 ms, solo con `transform` y `opacity`, y respetando `prefers-reduced-motion`.
- Zonas táctiles de 44 px como mínimo; se usa con una mano, a veces con dolor o cansancio: pocos toques y nada que se pierda.
- Sin saltos de diseño al cargar. Cuida los estados vacíos, el modo oscuro y el foco de teclado.
- Textos cálidos y breves, sin culpa ni alarmismo.

## Reglas del producto

- Los datos de salud no salen del dispositivo: sin analíticas, terceros ni peticiones externas.
- Todo lo que las pantallas dicen del ciclo sale de `overview` (`src/lib/cycle.ts`), con lo corregido y las pausas ya aplicadas: no lo recalcules aparte.
- La versión publicada debe poder abrir la misma base y la misma copia: campos nuevos opcionales, sin cambiar los que ya hay.
- Los textos de la guía salen de `docs/rigor.md`. Los enlaces externos se abren aparte (`noopener noreferrer`) y nunca se piden solos.
- Las predicciones son estimaciones con margen y los patrones son asociaciones; nunca diagnósticos.
- Cada cálculo, umbral y afirmación sobre salud está en `docs/rigor.md` con su referencia o como decisión nuestra. Si cambias uno, actualiza ese archivo en el mismo commit.
- La lógica vive en `src/lib`, pura y con tests. Las pantallas solo la muestran.
- Al cambiar tablas o índices en `src/db.ts`, añade una `version(n)` nueva; no edites las publicadas.
