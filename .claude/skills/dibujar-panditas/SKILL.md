---
name: dibujar-panditas
description: Use when drawing, redesigning or animating a pandito in this repo - new moods, poses, accessories, collection variants, empty states, icons, favicon, or any edit to src/components/Pandito.tsx. También al pedir "un pandito", "panditas", "ilustración" o "SVG lindo" para la app.
---

# Dibujar panditas

Todos los panditas son **el mismo personaje**. Parte siempre de `pandito-base.svg` (en esta carpeta): copia sus trazados y cambia solo lo que pide la pose, la expresión o el accesorio.

## Hoja de personaje

Lienzo `0 0 200 200`, eje de simetría x=100, suelo en y=187. La cabeza ocupa más de la mitad del alto.

| Rasgo | Cómo es |
|---|---|
| Cabeza | Más ancha que alta (148 × 105), sin contorno |
| Orejas | Separadas, punta redondeada, interior crema |
| Marcas | Cejas crema inclinadas, mejillas crema en el borde, lágrima óxido del ojo al hocico |
| Cara | Ojos bajos y separados (x=72 y 128, y=94), hocico pequeño justo debajo, rubor en las mejillas |
| Cuerpo | Barriga marrón, brazos y patas marrón oscuro, almohadillas rosas |
| Cola | Gruesa, anillada, punta oscura, visible en toda pose |

| Color | Uso |
|---|---|
| `#d9562f` | pelaje |
| `#b8452a` | orejas, lágrima |
| `#fff3e4` | marcas claras |
| `#ffd9b8` | anillos |
| `#7a3a28` / `#5c2a1d` | barriga / patas y punta de la cola |
| `#3b1f17` | ojos, nariz, boca |
| `#ff8a7a` | rubor, almohadillas |

Los colores del personaje son fijos en claro y oscuro. No uses `--ink` ni `--cream` en él: cambian con el tema y dejan los ojos blancos.

## Expresiones

Sustituyen al bloque final de la base (ojos y boca). Trazo `#3b1f17`, puntas redondas, 4 en ojos y 3 en boca.

| Ánimo | Ojos | Boca |
|---|---|---|
| calm | los de la base, con dos brillos | `M91 119Q95.5 124 100 119Q104.5 124 109 119` |
| happy | `M62 97Q72 85 82 97M118 97Q128 85 138 97` | `M91 119Q100 136 109 119Z`, relleno `#8f2a18` |
| tired | `M62 94Q72 103 82 94M118 94Q128 103 138 94` | `M95 121Q100 124 105 121` |
| comfort | `M61 93Q72 104 83 93M117 93Q128 104 139 93` | `M89 118Q100 128 111 118` |

El ánimo sale de los ojos y la postura. Un pandito cansado o con dolor se ve arropado y tierno, nunca triste ni enfermo: acompaña a quien lo mira.

**comfort** es el consuelo, para el dolor alto y el mal ánimo: ojos cerrados con calma, sonrisa pequeña y un corazón rosa abrazado al pecho (`poses/consuelo.svg`). Serena y cercana: sin lágrimas, cejas caídas, boca hacia abajo ni «z». El corazón y los brazos van detrás de la cabeza y delante de la bufanda.

Qué expresión toca cada día lo decide `src/lib/mood.ts`. Con `live`, `Pandito` lleva todas dentro y las funde con `opacity`; úsalo solo donde el ánimo cambia a la vista, no en la colección.

Se pueden mezclar: ojos de happy con boca de calm dan un pandito a gusto.

## Caritas de Ánimo

`Carita`, en `Pandito.tsx`: solo la cabeza de la base, con `viewBox="16 16 168 126"`, para leerse a 34 px. Los mismos rasgos con trazo de 6, sin accesorios ni animación. Aquí sí se dibuja cómo se siente ella, también si está mal: el pandito entero, en cambio, la acompaña.

| Nivel | Ojos | Boca |
|---|---|---|
| 1, mal | `M58 98Q74 104 84 89M142 98Q126 104 116 89` | `M93 127Q100 118 107 127` |
| 2, regular | Media luna: `M59 98L83 87A12.5 12.5 0 1 1 59 98ZM141 98L117 87A12.5 12.5 0 1 0 141 98Z`, con un punto blanco en cada una | `M89 125Q100 120 111 125` |
| 3, normal | los de la base | `M90 119Q95 126 100 119Q105 126 110 119` |
| 4, bien | los de la base | `M85 118Q100 135 115 118` |
| 5, muy bien | `M58 98Q72 80 86 98M114 98Q128 80 142 98` | `M84 118Q100 144 116 118Z`, relleno `#8f2a18` |

## Poses y objetos

- **Ejemplos:** `poses/taza.svg`, `poses/bolsa.svg` y `poses/consuelo.svg` (abraza algo) y `poses/dormido.svg` (enroscado, cabeza girada con un `<g transform>`).
- **Orden de capas:** sombra, cola, cuerpo, patas, brazos, objeto, manos, orejas, cabeza, cara.
- **Hueco para un objeto en brazos:** de y=138 a y=175. La cabeza se dibuja encima, así que el objeto va ancho y bajo.
- **Brazos:** trazo curvo `#5c2a1d` de 15 con puntas redondas, por ejemplo `M67 132C53 143 59 157 80 157`. En un abrazo, brazo y mano son una pieza por encima del objeto. Deja pelaje naranja visible entre brazos y patas.
- **Naranja sobre naranja:** separa cabeza, lomo y cola con una sombra plana `#b8452a`.
- **Colores de objetos:** los del personaje más verde `#3b7d6b`, morado `#5a3b8c`, rosa `#ff9fb0` y amarillo `#f6b93b`. Dos por objeto como mucho.

## Técnica

- **Colores planos.** El volumen sale de superponer formas, sin degradados, filtros ni imágenes.
- **Sin `id`.** La colección repite el SVG muchas veces en la página y los `id` chocarían. Para reflejar una forma escribe el trazado simétrico (x → 200 − x).
- **Cola:** un trazado curvo grueso y el mismo encima con `stroke-dasharray` para los anillos.
- **Peso:** hasta 1 KB gzip el pandito base y hasta 1,3 KB con pose u objeto. Un decimal como máximo; agrupa el `fill` en `<g>`.
- **Accesorios:** siguen la curva del cuerpo, se apoyan en él y dejan libres ojos y marcas. Todo cabe en el lienzo.
- **Animación:** solo CSS con `transform` y `opacity`, sutil, y anulada con `prefers-reduced-motion`. Lo que se mueve va en su propio `<g class>`.

## Comprobar

Desde la raíz del repo:

```bash
node .claude/skills/dibujar-panditas/preview.mjs hoja.png boceto.svg .claude/skills/dibujar-panditas/pandito-base.svg
node .claude/skills/dibujar-panditas/preview.mjs hoja.png   # el componente real, con todos sus estados
```

Guarda la hoja en tu carpeta temporal, no en el repo. Abre el PNG, corrige y repite hasta que todo esto se cumpla:

1. Al lado de la base parece el mismo personaje.
2. La silueta negra se lee como panda rojo: orejas separadas y cola (si está enroscado, bastan las orejas y el bulto de la cola).
3. A 58 px se entiende la expresión; a 32 px se distingue la cara.
4. Se ve bien en claro y en oscuro.
5. Nada flota, se corta ni tapa la cara.
6. El peso que imprime el script está dentro del límite.

Al pasarlo a `Pandito.tsx`, conserva `role="img"` y `aria-label`, reutiliza el cuerpo común entre ánimos y borra de `style.css` las clases que queden sin uso.
