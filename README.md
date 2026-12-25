# Panda Rojo

Registro riguroso del ciclo menstrual, offline first. PWA con Preact, TypeScript, Vite y Dexie.

## Demo

Cuando GitHub Pages esté activo: https://adriananapoles03-design.github.io/panda-rojo/

Se publica sola con cada `push` a `main` (ver `.github/workflows/pages.yml`).

## Comandos

- `npm run dev`: desarrollo local.
- `npm test`: pruebas de la lógica del ciclo, patrones, copia de seguridad, base local y sincronización.
- `npm run build`: comprueba tipos, construye y genera `dist/sw.js` con la lista de archivos para uso sin conexión.
- `node scripts/actualizacion.mjs`: tras el build, comprueba en Chromium que la app abre siempre, también con una actualización a medias.
- `node scripts/simulacion.mjs`: prueba las estimaciones con datos simulados.
- `npx vite preview`: sirve el build para probarlo como PWA.

## Estado

- Fase 0: PWA instalable y uso sin conexión (verificado en Chromium con red cortada).
- Fase 1: pantalla Hoy con pandito, síntomas configurables, calendario, predicciones con margen y fase estimada.
- Fase 2: historial de ciclos, gráfico de duraciones, copia de seguridad exportar/importar con validación, informe imprimible.
- Fase 3: colección de panditas (un pandito por ciclo completo, con accesorios).
- Fase 4: capa de sincronización offline (cola de pendientes, cursor, gana el cambio más reciente) probada con un servidor en memoria. Decisión: sin servidor por ahora. La app queda solo en el dispositivo, con copias exportables. Conectar un backend real queda para cuando lo decidas.
- Cuidado de los datos: todo se puede descartar, borrar y deshacer; la app pide al navegador que no borre el historial y recuerda la copia con suavidad.
- Fase 5: patrones (sueño y dolor, si hay una relación clara), registro de medicación e informe para la consulta en A4, con el periodo que se elija.
- Buen comienzo: una regla pasada se añade de una vez, con su inicio y sus días, sin inventar la intensidad ni pisar lo anotado. En Hoy, flechas para ir de un día a otro.
- Guía y contexto: «Ahora no estimar» para cuando las fechas no valen, corregir una regla o un ciclo, y una guía sin conexión con sus fuentes. No la ha revisado un profesional sanitario.

## Principios

- Los datos viven en el dispositivo (IndexedDB). Sin analíticas ni terceros.
- Las predicciones son estimaciones con margen, no diagnósticos, y no sirven para evitar un embarazo.
- Cada cálculo tiene su porqué, sus referencias y sus límites en [`docs/rigor.md`](docs/rigor.md).
- Los patrones son asociaciones observadas, no causas.

## Licencia

MIT. Ver `LICENSE`.
