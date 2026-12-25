---
name: Panda Rojo
description: Un registro del ciclo cálido, ligero y sin culpa, acompañado por un pandito.
colors:
  rust: "#b8452a"
  accent: "#a83c22"
  ink: "#3b1f17"
  muted: "#7a5a4f"
  bg: "#fff8f2"
  card: "#ffffff"
  line: "#f0dccd"
  edge: "#ab8876"
  soft: "#fde3d6"
  fertile: "#4f9a62"
  fertile-soft: "#e2f1e4"
  flow-1: "#f5c6b5"
  flow-2: "#e98f74"
  flow-3: "#bd4327"
  flow-4: "#6b1b10"
  on: "#ffffff"
  dark-rust: "#f4926c"
  dark-accent: "#faa685"
  dark-ink: "#f6eee8"
  dark-muted: "#aeb4c6"
  dark-bg: "#0d1122"
  dark-card: "#191e31"
  dark-field: "#262c44"
  dark-line: "#373e58"
  dark-edge: "#727a9b"
  dark-soft: "#2b355d"
  dark-fertile: "#85decd"
  dark-fertile-soft: "#1f3f48"
  dark-on: "#291007"
  dark-flow-1: "#763a3b"
  dark-flow-2: "#ad4541"
  dark-flow-3: "#e85f4b"
  dark-flow-4: "#ff9f86"
typography:
  stat: # solo la media de Ciclos
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-1px"
  title:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.2px"
  phase:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.125rem" # 1rem si la tarjeta da la fecha de la próxima regla, que toma este tamaño
    fontWeight: 650
    lineHeight: "1.375rem"
  heading:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  caption:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  cell: "10px"
  control: "12px"
  button: "14px"
  card: "18px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.rust}"
    textColor: "{colors.on}"
    rounded: "{rounded.button}"
    padding: "11px 16px"
  button-primary-dark:
    backgroundColor: "{colors.dark-rust}"
    textColor: "{colors.dark-on}"
    rounded: "{rounded.button}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "{spacing.lg}"
  card-dark:
    backgroundColor: "{colors.dark-card}"
    textColor: "{colors.dark-ink}"
    rounded: "{rounded.card}"
  control-dark:
    backgroundColor: "{colors.dark-field}"
    textColor: "{colors.dark-ink}"
    rounded: "{rounded.control}"
---

# Sistema de diseño: Panda Rojo

> Borrador extraído del código. Falta que lo valide la dueña de la app.
> Los valores viven en `src/style.css`; si cambian allí, cambian aquí.

## Overview

Un rincón tranquilo donde apuntar cómo ha ido el día. El pandito acompaña; la interfaz se aparta. Se usa con una mano, a menudo en la cama, con dolor o con sueño, así que todo es grande, cálido y perdona errores.

- El pandito es lo más vivo de la pantalla. Nada compite con él.
- Un solo color de acción: óxido de día, coral de noche.
- Calidez sin infantilizar y sin estética clínica.

## Colors

**De día** es crema y papel con óxido. **De noche** es «Noche de luna»: azul noche, complementario del naranja del pandito, que resalta sin brillo alrededor.

- **rust:** acción principal y selección. **accent:** el mismo tono, legible como texto.
- **soft:** pestaña activa, etiquetas elegidas y fondo del pandito.
- **fertile:** solo la ventana fértil, en Hoy y en el calendario. **fertile-soft:** su fondo, con texto `ink`.
- **edge:** borde de los campos de texto y de la pista del dolor, y tirador sin anotar. Da 3:1 o más: 3,2 con la tarjeta y 3,1 con el campo de día; 3,9 y 3,3 de noche. Solo ahí: botones, píldoras y tarjetas siguen con `line`, para que la pantalla no se endurezca.
- **on:** texto sobre rust; blanco de día, oscuro de noche.

**Regla de la luz.** En oscuro, lo que está más cerca es más claro: fondo, tarjeta, control. Un botón nunca es más oscuro que su tarjeta.

**Regla del sangrado.** Más abundante, más llamativo. De día se oscurece y de noche se ilumina. Una sola escala, `flow-1` a `flow-4`, para botones, calendario y leyenda en los dos temas. Entre niveles vecinos hay 1,5:1 o más. El texto encima es `ink` en 1 y 2, y `on` en 3 y 4. El elegido lleva un borde `ink` de 2px, uno de ellos por dentro, para que «Medio» no se confunda con Guardar. Cada botón reserva el ancho de su negrita: al elegir, nada se recoloca, tampoco con la letra grande. «Ninguno» elegido es neutro (`line` con borde `muted`), no una alerta. Una regla sin detallar no es ningún escalón: va a rayas de `flow-1` y `flow-2`, con texto `ink`, y con palabras.

**Regla del pandito.** Sus colores son fijos y no cambian con el tema.

## Typography

Solo la fuente del sistema: carga al instante y se siente nativa. La jerarquía sale del peso y de cinco tamaños, en rem para que sigan la letra que se elija en el navegador: 0,75, 0,875, 1, 1,125 y 1,3125 (12, 14, 16, 18 y 21px con la letra de fábrica); no se añaden intermedios. Solo la media de Ciclos es mayor, 2,5rem: es el dato de esa pantalla. Las alturas con texto son mínimas o van en rem, y aguantan la letra al 200 %. Dos textos tienen tope para no pisarse: los de la barra inferior y los números del gráfico. En Hoy todos los rótulos son iguales, de tarjeta o de campo: 16px, negrita y `ink`; lo que dice cómo está ese dato va detrás, a 14px y en `muted` («Ánimo · bien»). Los campos de texto nunca bajan de 16px, para que el iPhone no haga zoom.

## Layout

Una columna de 520px como máximo. 12px entre tarjetas y 16px dentro; 18px entre los grupos de una tarjeta de Hoy y 4 de cada rótulo a su control, para que se vea qué es de quién. Por debajo de 380px de ancho se aprietan los huecos y el pandito baja de 128 a 96px, para que en 360 por 640 el sangrado se vea entero al abrir, también con ventana fértil o retraso. Zonas táctiles de 44px o más. La navegación y Guardar quedan al alcance del pulgar. El alto de la barra inferior es `--bar` y el de la de guardar, `--strip`: de ellos salen el espacio reservado al final de la página, la posición de los avisos y el margen al enfocar un campo. El calendario reduce relleno y huecos para que cada día ronde los 44px.

## Elevation & Depth

De día, una sombra suave y cálida bajo las tarjetas. De noche no hay sombras: la profundidad es el escalón de luz entre superficies. Solo flotan los avisos, y en Hoy ni eso: van en la franja de Guardar.

El informe impreso sale siempre en claro, sobre blanco y sin avisos, también con el tema oscuro. En papel sustituye a la pantalla: A4, sin panditas, filas enteras y tablas cortas sin partir; las de más de 20 filas siguen en otra página y repiten la cabecera.

## Shapes

Todo redondeado, y más cuanto más grande: celda 10px, control 12px, botón 14px, tarjeta 18px. Las píldoras que se tocan redondean 22px, media altura: con un nombre largo en varias líneas, el borde no pisa el texto. Bordes de 1px. El trazo discontinuo significa «estimado» o «fuera de lo habitual».

## Components

- **Botones:** se hunden al instante (escala 0,94; el principal 0,97) y vuelven con un rebote de 280ms.
- **Selectores y escalas:** la opción elegida se rellena de color. En Energía y Ánimo, tocarla otra vez la quita.
- **El pandito escucha:** en Hoy manda el ánimo, luego el dolor de 7 o más y, sin ellos, la energía. Con dolor alto o mal ánimo consuela, abrazado a un corazón: nunca está triste ni contento. El de la franja lleva siempre la misma cara que el de la tarjeta, también al confirmar, y con cambios sin guardar se esconde mientras el de la tarjeta se ve: no hay dos escuchando a la vez. Las expresiones se funden en 250 ms; con movimiento reducido, el cambio es inmediato.
- **Ánimo:** cinco caritas del pandito, sin animación y con el trazo más grueso para leerse a 34px. La elegida crece, gana un fondo suave y un borde de 2px, y se nombra junto al título.
- **Energía:** del 1 al 5, y junto al título se dice con palabras, como Ánimo: muy baja, baja, media, alta o muy alta. «Baja» y «Alta» están siempre bajo los extremos: nada se mueve al elegir y no queda un hueco.
- **Energía, Ánimo, síntomas y medicación elegidos:** fondo `soft` y borde `rust` de 2px. El óxido lleno queda para el sangrado y la acción principal.
- **Quitar y borrar:** en tono discreto; solo destacan al pedir confirmación, en el mismo botón. La pregunta dura hasta tocar fuera o 8 s.
- **Aviso:** breve, con «Deshacer» si se puede; uno a la vez. En Hoy va dentro de la franja de Guardar y no tapa nada; con cambios sin guardar queda solo el botón, junto a «Descartar» y «Guardar», y no caduca hasta usar uno de los tres. Si es de otro día, espera a que se guarde o se descarte, porque ahí no cabe decir qué deshace. Descartar lo anotado después de un borrado no retira su «Deshacer». En las demás pantallas flota al pie, en `soft`, y se puede cerrar. Dura 8 s (4 si no hay nada que deshacer; el de importar una copia no caduca mientras se siga en Ajustes, y ahí ocupa su sitio al final de la página para no tapar el último control) y sobrevive al cambiar de pestaña. El foco pasa a «Deshacer» y luego a donde sigue la tarea; con teclado o lector espera hasta 30 s mientras se está en él. Deshacer nunca pisa algo más nuevo: conserva lo anotado después y, si el día ya se guardó de nuevo, lo deja y lo dice.
- **Confirmar:** lo que cambia muchos datos pregunta en un `<dialog>` al pie de la pantalla, con «Cancelar» a la izquierda.
- **Hoja:** corregir, añadir una regla pasada, elegir el informe y la guía son un `<dialog>` al pie; la guía ocupa toda la pantalla. El foco entra por el título y vuelve a donde se abrió o, si ya no está, a lo que lo sustituye. Al cerrar la de corregir, lo que quedó dicho se desplaza a la vista si lo tapaba la franja, sin animar con movimiento reducido. Entra en 240 ms, subiendo 24px mientras aparece (`--out`), y se va en 180: baja opaca hasta salir de la pantalla y solo se funde en los últimos 50, para que sus textos no se mezclen con los de detrás. Sin rebote y desde donde esté si se interrumpe. El velo es marrón cálido de día y azul noche de noche, y se aclara a la vez; el de la guía, que ocupa toda la pantalla, no se oscurece. Con movimiento reducido, o si el navegador no sabe animar la salida, el cambio es inmediato. Está cerrada desde el toque: lo que se va es solo su imagen y no recibe nada. Tocar el fondo la cierra, salvo que haya algo elegido sin guardar; un arrastre que empieza dentro, no. El segundo toque de un doble toque, en el mismo sitio, no cuenta ni al abrir ni al cerrar. Lo que se ofrece se decide al abrir: al contestar, nada cambia de sitio.
- **Atrás:** el del móvil cierra la hoja o la guía, vuelve del día al calendario en su mes y de cualquier pestaña a Hoy; desde Hoy, sale. Nunca hay más de tres pasos por debajo, y las pestañas no se apilan. Al volver, la página sigue donde se dejó; al ir hacia delante, empieza arriba. Al recargar sigue en el mismo sitio si es el mismo día; si es otro, abre en Hoy, y un borrador de entonces se anuncia en la cabecera.
- **Respuestas (`opt`):** controles nativos con la fila entera de 44px como zona táctil, dibujados con `field`, borde `muted` y, al marcarlos, `rust`: el color de los nativos sin marcar no se puede elegir. Se aplican al tocar, sin «Guardar». El interruptor mide 52 por 32px y su bolita es toda borde, para que se vea con los colores forzados del sistema (`forced-colors`).
- **Barra inferior:** iconos propios de 24px, trazo de 1,8 y puntas redondas, sobre el texto de 12px.
- **Flechas y signos:** «‹ ›», «×», «−» y «+» son ese mismo trazo (`Signo.tsx`), nunca caracteres, que cambian con la letra de cada móvil. Son decoración: el nombre lo pone el botón.
- **Síntomas:** píldoras; al elegir una, tres puntos bajo el nombre marcan la intensidad. Sin elegir no hay puntos. Caben en el relleno, así que ni la píldora ni el nombre se mueven. La frase que explica los toques deja de salir tras 3 días con algo moderado o intenso. En Ajustes son las mismas píldoras con «×»: un toque pregunta dentro de la píldora, sin cambiar su tamaño, y otro quita. «Restaurar lista por defecto» solo sale si la lista cambió. Quitar uno lo oculta: deja de ofrecerse, pero se ve y se puede cambiar en los días que lo tienen. Si su nombre se perdió con una versión anterior, es «Síntoma quitado».
- **Guardar:** una franja fija de 52px sobre la barra inferior, con su hueco siempre reservado. Sin cambios dice cómo está el día; con cambios lleva «Descartar» y «Guardar», y al guardar el pandito confirma. Si ese día cambió algo importante, lo dice: «Guardado · Día 1 del ciclo», «Ya no es el día 1» o «Fuera de la regla», durante 4 s. Si nace una duda y su línea queda fuera de la vista, dice «Guardado» y «¿Es una regla?» o «¿Faltó alguna?», con «Responder» en el hueco izquierdo, que abre la hoja. No caduca: se va al ver la línea, al anotar otra cosa o al salir de Hoy, y no vuelve. **Una cosa cada vez, en este orden:** «Deshacer», la duda, el pandito nuevo, lo que cambió y la copia. La duda que tapa un aviso sale cuando la franja queda libre, si no se ha visto antes; el pandito espera a otro guardado o a otro día. Tiene tres huecos iguales y cada cosa va siempre en el suyo: a la izquierda «Deshacer» o algo que no se toca (con cambios, el pandito a 36px con la expresión del momento, quieto; «Sin guardar» queda para los lectores de pantalla), en medio «Descartar» y a la derecha «Guardar». Un toque solo cuenta si el dedo se apoyó en ese mismo botón. No crece al aparecer los botones: así nada se mueve bajo el dedo y quien toca varias veces seguidas no pulsa Guardar sin querer. Por eso no baja de lo que mide un botón, y su letra tiene tope. Solo crece para explicar algo que no cabe, como un error, y siempre hacia arriba.
- **Mientras guarda:** la pantalla responde al toque y la base va detrás. Guardar desaparece y la franja solo dice «Un momento…» si pasan 0,4 s. A los 5 s sale encima, en `soft`, «Está tardando en guardarse. Tus cambios siguen aquí: si no avanza, cierra la app y vuelve a abrirla», y se quita solo al terminar. «Tus cambios siguen aquí» solo se dice de lo pedido en ese día, que va en su borrador. «Deshacer» también responde al toque: el aviso se va y el día vuelve a verse. En una hoja abierta ocupa su línea de estado, y en las demás pantallas, un aviso sin botones.
- **Borrar este día:** al final, solo en días guardados. Guardar un día vaciado también lo borra. Si otra ventana le había añadido algo que aquí no se veía, eso se queda y la franja lo dice: «Este día tenía algo que aún no habías visto, y por eso sigue aquí». Las dos cosas se pueden deshacer.
- **Primera pregunta:** en Hoy, mientras no haya ninguna regla, la tarjeta del pandito pregunta «¿Recuerdas tu última regla?», con «Anotarla» y «No me acuerdo». Es la única vez que hay un botón óxido en la tarjeta. «No me acuerdo» es una respuesta: no se vuelve a preguntar, y se dice dónde añadirla si se acuerda. En pausa no se pregunta. Sin ninguna regla, el titular es «Empezamos cuando quieras», no una fase.
- **Añadir una regla pasada:** una hoja de alto fijo, con el mes y del 1 al 10, o «No lo sé», sin teclado y sin nada elegido. El día elegido lleva borde `ink` de 2px, para que no se confunda con un sangrado «Medio». Los días miden 44px o más también a 320px de ancho, donde la hoja llega de borde a borde; desde 360px, el mes deja margen a los lados. Un mes de cuatro o cinco semanas ocupa lo mismo que uno de seis, con los días algo más altos: al cambiar de mes, ni la hoja, ni las duraciones ni el pie se mueven. En pantallas bajas no se estiran. El pie se queda a la vista; si falta alto, por letra grande o pantalla baja, la hoja se desplaza entera. Allí dice qué va a anotar, qué días se quedan como están y por qué no se puede, si no se puede. En Ciclos se abre con «Añadir una regla pasada», junto al título del historial y en tono discreto: ahí sigue a mano aunque esté desplegado. Desde Hoy, el pie ofrece «Ahora no estimar» hasta que se elige un día. Después, el aviso dice lo que ya se sabe («Hoy es el día 12 del ciclo») y la pantalla, lo que falta. Sus panditos salen en Ciclos sin anunciarse.
- **Duración desconocida:** «al menos 1 día» en el historial y en el informe, nunca «1 día».
- **¿Falta una regla en medio?** Si solo hay ciclos de más de 45 días, Hoy y el calendario lo dicen en vez de dar fechas, con «Ir a Ciclos» en la misma frase, y Ciclos ofrece juntas las dos respuestas: «Añadir la regla» y «Contar este ciclo», esta con «Deshacer». Con un solo ciclo, el pandito está tranquilo y mide 96px: una duda no se celebra, y así las respuestas suben.
- **Regla sin detallar:** Hoy dice «Sangrado · regla, sin detallar», sin ninguna intensidad marcada; tocar una la detalla, y quitarla antes de guardar la deja como estaba. Se nombra también en el calendario, en su leyenda, en el historial y en el informe.
- **Sangrado sin anotar:** un día nuevo no trae nada elegido y lo dice con palabras. «Ninguno» es un dato; «sin anotar», no. Tocar la opción elegida la quita.
- **Medicación:** hasta 4 píldoras con las más usadas en 90 días, sin dosis ni consejos. El campo enseña solo lo demás; mientras se escribe, no se vacía aunque coincida con una píldora. «(separada por comas)» solo sale si no hay píldoras.
- **Importar copia:** la hoja dice antes, con números y en frases sueltas, qué días entran, cuáles se completan con lo que les faltaba («también si lo habías quitado»), en cuáles se sustituye algo suyo y qué («el sangrado y el dolor»), y cuáles se quedan como están; solo las que hagan falta. Si la copia se hizo en este dispositivo, los días «vuelven», y los guardados después se quedan como están. Si una pausa no entra, o la copia parece del futuro, también lo dice. Si no cambia nada, lo dice y solo ofrece «Cerrar». Después, un aviso con «Deshacer».
- **Copia:** Ajustes dice si el navegador protege los datos y cuándo fue la última copia. Si había cambios sin guardar, se dice al hacerla en cualquiera de los tres sitios, con el día y un enlace a él («Ver día» en la franja, en el hueco de «Deshacer»), y «Última copia» lo recuerda hasta la siguiente. Tras 30 días sin copia, y con 7 días guardados o más, Hoy lo recuerda con una tarjeta compacta después del formulario, sin color de aviso. También lo ofrece en la franja, nunca al abrir: después de guardar, cuando «Guardado · …» se retira, si no hay «Deshacer» ni pandito nuevo y si ese día no se ha visto ya. Va en el hueco izquierdo, nunca donde van «Descartar» o «Guardar». La tarjeta solo cuenta como vista si asoma por encima de la franja, y la línea, al mostrarse; con la pantalla apagada o la app en segundo plano no cuenta ninguna hasta que se ve. El aviso vuelve a la semana si no se toca y a los 30 días con «Ahora no». Estos plazos son decisión nuestra.
- **Ajustes:** en este orden, la guía con entrada propia, Mis datos, Estimaciones y Mis síntomas.
- **Ahora no estimar:** en Ajustes. La guía lo enlaza, y Hoy, al pie de la tarjeta, solo con retraso o en pausa, para cambiarlo. Los enlaces del pie van en una línea, a 14px y con 44px de zona táctil que se apoyan en el relleno, para que el sangrado no baje. Llevan al interruptor, que queda a la vista, con el foco y un marco `accent` durante 2 s, pero no lo cambian. En pausa no se ofrece «¿Cómo lo calculo?». En pausa, Hoy dice «Sin estimaciones por ahora» y ninguna pantalla nombra fase, día del ciclo, ventana, fecha ni retraso. Al volver: «Volveré a estimar con tu próxima regla». El motivo es opcional y va plegado en una línea, «Añadir un motivo (opcional)» o «Motivo: …»; dentro, «Prefiero no decirlo» ya está elegido. No se pliega solo al elegir.
- **Corregir:** la duda va en una línea bajo el sangrado de ese día, solo si la hay, y en el mismo sitio queda dicho lo corregido, con «Cambiar». También se ve allí, y se cambia, lo contestado sobre el ciclo anterior. Si el sangrado de ese día se quita en otra ventana, la hoja lo dice y se apaga. Sin duda, el botón va al final, junto a «Borrar este día». En Ciclos se toca la fecha del historial, y los sangrados que no son reglas tienen su lista. Pregunta, no acusa: «tú lo sabes mejor».
- **¿Es una regla?** Si un sangrado llega muy pronto, antes de las fechas previstas, y solo hay 1 o 2 días anotados, el titular de esos días lo pregunta en vez de decir «Día 1 del ciclo», y la fecha esperada sigue siendo la de antes. El titular pregunta y la línea bajo el sangrado solo ofrece «Responder», también al día siguiente: un solo sitio para contestar. Cuando el titular dice otra cosa, pregunta la línea. Se responde también en Ciclos, sobre el historial; en la hoja no sale nada elegido. Ninguna pantalla lo cuenta como regla hasta que se sabe.
- **Guía:** un pandito de 64px sentado en la primera tarjeta, junto al título, sin ocupar sitio propio. Letra de 16px, párrafos cortos y un salto a «Cuándo consultar» arriba del todo. Tres niveles, en este orden: urgencias, en un recuadro con borde `accent`; cuanto antes, y pedir cita. Nunca en rojo de alarma. «Cerrar guía» siempre queda al alcance del pulgar. «Según tus últimos N ciclos» y «¿Cómo lo calculo?» la abren en «Por qué es una estimación», con el foco en ese título; desde Ajustes, por el principio.
- **Informe para la consulta:** se elige el periodo antes de imprimir. El botón dice «Imprimir o PDF», en una línea aunque ocupe más que «Cancelar». Un síntoma con el mismo nombre es una sola fila. Las notas solo salen si se marcan, y se marcan cada vez: al cancelar o tras imprimir vuelven a quedar fuera; el motivo de la pausa, nunca.
- **Colección:** el último pandito va primero y es el único que se mueve. Se ven 10, de cinco en cinco, y «Ver todos». Los accesorios se turnan, cada tres ciclos cambia la expresión y cada seis hay un conjunto con borde `accent`. En cada vuelta cambian el color del accesorio y el del fondo, siempre distintos entre sí, con los cuatro colores de los objetos: rosa, verde, morado y amarillo; el fondo, al 20 % sobre la tarjeta. Salen del número del ciclo: el mismo ciclo da siempre el mismo pandito. Con un solo ciclo, el pandito ganado va arriba, con «Tu primer ciclo duró 28 días», en lugar de cifras, gráfico y colección.
- **Pandito nuevo:** al guardar la regla que completa un ciclo, la franja lo enseña una sola vez, que cuenta cuando la pantalla se ve, con su accesorio y «Ver», que lleva a él en Ciclos: allí queda a la vista, da un salto y lleva un marco `accent` durante 2 s; con movimiento reducido, solo el marco. «Ver» va en el hueco izquierdo, nunca donde van «Descartar» o «Guardar», y no caduca: se va al anotar otra cosa, con un aviso o al salir de Hoy. No sale al importar, corregir, deshacer o actualizar la app, ni si alguno de los dos ciclos toca una pausa. Si la app duda de que sea una regla, en la franja había un aviso o una duda, o está la tarjeta del consejo, espera a otro guardado o a que se abra Hoy otro día, sin consejo, duda, borradores ni aviso; entonces dice «Ya está en Ciclos» en vez de «Guardado» y, si son varios, cuántos: «Ver» nunca aparece donde estaba «Deshacer». Al abrir «Corregir» se retira.
- **Ciclos, de arriba abajo:** resumen, gráfico, historial, sangrados que no son reglas, colección y patrones. Cada dato se dice una vez.
- **Resumen:** la media en grande y una sola frase, «Tus 7 ciclos han durado entre 26 y 38 días y suelen variar unos 4». Con 3 días o menos de diferencia basta el rango; si todos duran lo mismo, lo dice sin repetir el número. Sin una media de fiar no hay cifra: el título es «¿Falta una regla en medio?» o «Aún sin media».
- **Historial:** cada fila es un botón entero, de borde a borde de la tarjeta y 44px o más, con la fecha en `ink` y una flecha tenue al final; al tocarla se tiñe de `soft`, sin hundirse. El óxido queda para las acciones. Se ven 6 filas y «Ver todos». Al corregir una regla se vuelve a la misma altura, y sigue desplegado si lo estaba. Al plegar, la página sigue al botón; al desplegar con teclado, el foco va a la primera fila nueva, también en la colección. Si un ciclo que no cuenta no está entre las 6, el resumen dice que se ve con «Ver todos».
- **Gráfico de ciclos:** los 12 últimos. Punteada, fuera de 21 a 35 días; tenue y con el número tachado, un ciclo que no cuenta. Son cosas distintas y se explican debajo, cada una solo si la hay. El lienzo mide siempre lo mismo; con dos o tres ciclos, las barras van centradas y no crecen. No sale si entre el más corto y el más largo hay 3 días o menos y todos están entre 21 y 35: serían barras iguales. Entonces, si el rango de todos es mayor, el resumen acaba en «los últimos 12, entre 27 y 29» en vez de cuánto varían, salvo que alguno de ellos no cuente.
- **Dolor sin anotar:** tirador hueco y neutro, y lo dice con palabras. El foco de teclado rodea el tirador, nunca todo el control. La pista es `line` con un borde `edge`: rellena de `edge` parecería un dolor ya anotado. Un 0 es un dato; «sin anotar», no.
- **Sueño sin anotar:** el campo enseña «–». El primer toque en − o + pone lo que suele dormir (la mediana de sus últimas noches, u 8) y los siguientes suben o bajan media hora.
- **Mes:** la misma cuadrícula en Calendario y en la hoja (`Mes.tsx`), con el nombre centrado también en dos líneas. Con teclado, Tab entra y sale, y las flechas mueven un día o una semana, también al mes de al lado.
- **Calendario:** cada marca tiene su forma y su sitio, para distinguirse sin el color. La esquina superior derecha habla del sangrado: un punto muy tenue (2:1 de día y 2,5:1 de noche) es «Ninguno», porque con uso diario sale en casi todas las celdas y manda la regla; un rombo lleno, corregido a mano; vacía, sin anotar. El aro hueco de la izquierda son cambios sin guardar. Los tres puntos de abajo son «Algo anotado»: síntomas, una nota, o cualquier otra cosa en un día sin sangrado anotado, para que nunca parezca vacío. Hoy lleva un marco de tinta de 2px, separado del relleno por una línea `card`: se ve igual con cualquier sangrado, de día y de noche. Si la próxima regla no asoma en el mes que se ve, una línea al pie la dice, «Próxima regla: 8 – 14 ene», y lleva a ese mes, con el foco en el primer día previsto.
- **Cabecera del día:** el día de la semana en pequeño, con «Ir a hoy» al lado, y la fecha debajo en una línea. A la derecha, siempre en el mismo sitio, las flechas de día anterior y siguiente, de 44px. En hoy la de siguiente se apaga: hacia delante no hay nada que anotar. No apilan pasos de «Atrás». Al cambiar de día, las tarjetas y la fecha entran 16px por el lado hacia el que se va, en 180 ms; las flechas y la franja no se mueven. El día nuevo ya responde, y con toques seguidos la opacidad sigue desde donde esté. Con movimiento reducido, nada.
- **Rangos de fechas:** «8 – 14 ene», con el mes una sola vez si es el mismo, también en frases («entre el 8 y el 14 ene»). Los lectores de pantalla oyen «del 8 al 14 de enero» en vez de la raya.
- **Sin conexión:** una píldora en la cabecera, sin cambiar su alto. Si hay un borrador de otro día, deja el sitio a ese aviso.
- **Borradores de otros días:** «Sin guardar: 19 dic y 2 más» en la cabecera, junto al nombre de la app: se ve al abrir y no baja el sangrado. La fecha es el enlace. Si no cabe, salta de línea.
- **Días pasados:** la fase sale del ciclo de ese día y, si ya terminó, de lo que duró de verdad. En vez de la próxima regla, la tarjeta cuenta cuánto duró ese ciclo. Fuera de 21 a 35 días solo se nombra la menstruación, también en el ciclo actual si esa es su duración típica: estimar la ovulación sería falsa precisión.
- **Días de menstruación:** del inicio al último sangrado leve o mayor, con sus huecos. Lo que vuelve en los días 8 a 10 conserva su color, pero no es de la regla: Hoy dice «Sangrado fuera de la regla», en `muted`, sin alarma. El manchado se ve en su color, pero no abre ciclo ni la alarga. Hoy, calendario y Ciclos usan la misma cuenta.
- **Titular:** el día del ciclo, «Día 13 del ciclo», y debajo, en `muted`, la fase si se nombra. Es lo que se entiende medio dormida. Solo cede el sitio a algo más urgente: una pregunta o un retraso.
- **Fases:** todas llevan «estimada» menos la menstrual, que es lo único anotado. Hasta el día 7, si desde el último sangrado no se ha dicho nada del sangrado, no se nombra ninguna: bajo «Día 2 del ciclo» va, solo hoy, «Anota si sigue tu regla», en el renglón que luego dice la fase: sin interrogación, para que no parezca que se responde ahí.
- **La fecha manda:** cuando la tarjeta da la próxima regla, la fecha va a 18px y el titular a 16px. Con retraso, durante la regla, si quizá sigue, con un margen tan amplio que no orienta y en días pasados, al revés: manda el titular. Los dos renglones miden lo mismo con cualquiera de los dos tamaños.
- **Al guardar, nada se mueve bajo el dedo:** en Hoy, una tarjeta que mengua conserva su alto hasta la próxima visita al día, y si algo crece por encima de lo primero que se ve, la página se desplaza lo mismo. Las píldoras de medicación se deciden al abrir el día, y el consejo no se va hasta la próxima visita: tras un sangrado nuevo, su sitio lo ocupa una frase que no juzga, con el enlace a la guía y sin otro pandito: acompaña el de la tarjeta. Va centrada y sin marco, para que el alto que sobra sea una pausa y no una tarjeta vacía; si no cabe entera, el texto sube para que no lo tape la franja (desde 90 días, sigue el consejo). Si empieza a hacer falta, en cambio, sale al momento. Solo una duda o una corrección nueva, bajo el sangrado, baja lo que tiene debajo si el sangrado está a la vista. Lo que se haya movido, por eso o por un consejo que sale, no recibe toques durante 350 ms: iban a lo que había antes en ese sitio.
- **Próxima regla:** el rango y «Según tus últimos N ciclos», sin niveles de confianza. Esa frase, subrayada y en `accent`, abre la explicación; «¿Cómo lo calculo?» solo sale cuando no está. Dentro de esas fechas, «Puede llegar estos días» y «hasta el N», también en el calendario; al mirar otro día, el rango de siempre. Si el margen pasa de 7 días a cada lado, primero lo dice y después da las fechas, sin negrita: «Tus ciclos varían mucho; aún no puedo afinar. Podría llegar entre el 29 dic y el 22 ene». El calendario dice lo mismo y no marca nada. Sin ningún ciclo con que estimar, Hoy y el calendario dicen qué falta: «Con tu próxima regla sabré cuánto dura tu ciclo y podré estimar fechas». Mientras el titular pregunta «¿Es una regla?», esa frase no sale. Pasado el día 45, dejan de contar días y lo dicen sin culpar.
- **Retraso:** solo al pasar el final del margen. El titular es «Aún no ha llegado», con «Día 40 del ciclo» debajo hasta el 45. «La esperaba entre el…» sustituye a la predicción, en su sitio y en seminegrita. El consejo va en su propia tarjeta, justo después del sangrado, y sale también desde 45 días tras la última regla anotada aunque no haya predicción (con ciclos más largos por costumbre, cuando pasa su margen), con «Ahora no estimar» arriba y «Cuándo consultar» al pie, que abre la guía en ese apartado. Nunca en rojo. El calendario deja de marcarla y lo explica en una línea.
- **Ventana fértil:** solo en el ciclo actual, en Hoy y en el calendario. En ciclos terminados ya no orienta ninguna decisión, llenaría de verde los meses pasados y parecería un dato comprobado. Siempre que se ve, justo bajo la etiqueta o bajo la leyenda va, a 14px y en `ink`, que es una estimación por calendario y no sirve para evitar un embarazo.
- **Días futuros:** la estimación y una frase amable, sin formulario.
- **Ciclo quizá sin anotar:** se ve en barras e historial; una frase amable dice que queda fuera de las cuentas. Con dos o tres ciclos muy distintos no se quita ninguno: en vez de la media va un guion.
- **Leyenda del calendario:** solo lo que se ve ese mes. «Regla prevista» ya dice que es una estimación: no se repite debajo.
- **Cambiar de mes:** el nuevo entra 16px desde el lado hacia el que se va.
- **Si no arranca:** en vez de una pantalla en blanco, la cabeza del pandito, «Ahora mismo no puedo abrirme», que lo anotado sigue en el móvil y «Reintentar». Vive en `index.html`, con sus colores copiados de los tokens, porque sale cuando el CSS y el JS pueden no estar: si cambia uno de esos tokens, cambia allí también. No asoma en un arranque normal ni en uno lento. Sale también si no se puede leer el diario, después de probar otra vez en silencio unos dos segundos; entonces no habla de internet, que no ayuda: «No consigo leer tu diario. Cierra la app del todo, también si está en otra ventana, y vuelve a abrirla». Con la app ya abierta no sale: se queda lo último leído, sin avisar, y solo habla lo que no se pueda guardar.
- **Palabras de salud:** 21 a 35 días es «lo habitual en adultas», nunca «normal». Los patrones solo salen si hay una relación clara, sin causas ni «fuerte».
- **Vacíos:** un pandito y una frase amable, nunca tarjetas huecas. El calendario sin reglas dice «Toca cualquier día pasado para anotarlo».

## Do's and Don'ts

### Do:
- **Do** comprobar cada cambio en claro y en oscuro, con contraste de 4,5:1 en el texto.
- **Do** usar los tokens de `style.css` en lugar de colores sueltos.
- **Do** acompañar el color con texto, forma o posición.

### Don't:
- **Don't** añadir fuentes web, librerías de iconos ni imágenes de mapa de bits. Única excepción: `apple-touch-icon.png`, porque iOS no admite SVG.
- **Don't** usar rojo de alarma ni textos que culpen.
- **Don't** usar brillos, degradados en texto ni cristal esmerilado.
