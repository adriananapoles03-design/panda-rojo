# Decisiones

Lo importante que se decidió sin consultarlo en el momento, con su porqué, para poder revisarlo o deshacerlo. Lo más nuevo va al final de cada ciclo.

## Ciclo 1 · 24 de diciembre de 2026

Parte de una evaluación de diseño de 31/40. Tres PR: el pandito te escucha, más sencilla y buen comienzo.

1. **Forma de trabajar.** Cada PR lo hace un agente y lo revisa otro. Los tres entran en `main` con un solo merge y después se evalúa de nuevo.
2. **Cuándo parar.** Se repite mientras la evaluación encuentre fallos graves o importantes que sean reales. Si solo quedan detalles, se para: seguir cambiando por cambiar empeora la app.
3. **Sin funciones grandes nuevas.** Solo se mejora lo que hay.
4. **Guardar sigue siendo un botón.** Guardar solo, sin botón, sería un cambio grande y arriesgado con datos de salud, y el botón funciona bien.
5. **El pandito acompaña, no dramatiza.** Con dolor alto o mal ánimo muestra consuelo, nunca tristeza ni alegría.
6. **Una regla pasada no lleva intensidad inventada.** Se guarda como «regla, sin detallar».
7. **La medicación, el motivo de la pausa y las notas** siguen sin salir del dispositivo salvo que se pida.
8. **Con dolor alto y buen ánimo, el pandito consuela.** El ánimo manda, pero nunca se le ve contento con un dolor de 7 o más. Con ánimo «normal» está tranquilo, sea cual sea la energía.
9. **Sin predicción, el día del ciclo se cuenta hasta el 45.** Después es más probable que falte una regla por anotar que un ciclo tan largo.
10. **El pandito nuevo no se celebra si el ciclo que empieza o el que termina toca una pausa**, aunque ya haya acabado: tras un embarazo, un sangrado puede ser una mala noticia. Está igualmente en Ciclos. Si solo hay duda de que sea una regla, espera a que se resuelva.
11. **Cada pandito se enseña una vez en cada dispositivo.** Se apunta cuántos se conocen junto a los avisos de copia, fuera del diario y de la copia. Borrar y deshacer no bajan esa cuenta; corregir sí, para que la regla de verdad anuncie el suyo. Uno pendiente, por una duda o por un aviso en la franja, sale en el siguiente guardado.
12. **Con retraso, el titular es «Aún no ha llegado».** El día del ciclo va debajo y se deja de contar en el 45, como sin predicción.
13. **La copia se ofrece en la franja al guardar, no al abrir.** Sale cuando se retira «Guardado», una vez al día y solo si ese día no se ha visto ya la tarjeta del final.
14. **«Atrás» tiene como mucho tres pasos:** Hoy, pestaña, día y hoja. Pasar de una pestaña a otra no apila. Al recargar se sigue en el mismo sitio, sin la hoja que hubiera abierta: lo corregido ya estaba aplicado y lo anotado está en su borrador.
15. **«Patrones» ya no habla de la medicación.** «Dolor medio esos días» no ayudaba a decidir. Los días con cada medicamento siguen en el informe.
16. **Los síntomas de Ajustes son píldoras, no una lista plegada.** Plegarla ocupaba menos, pero quitar uno pedía un toque más.
17. **Se da por sabido cómo se marcan los síntomas tras 3 días con alguno moderado o intenso.** Sale del propio diario, así que no se guarda nada nuevo. Quien solo marca leve sigue viendo la explicación.
18. **Círculos y casillas dibujados con CSS.** Siguen siendo controles nativos; `accent-color` solo cambia los marcados y en oscuro los demás salían grises.
19. **Ánimo «flojo» es solo otra palabra:** el valor guardado no cambia.
20. **Solo cuenta como visto lo que se pudo ver.** Con la pantalla apagada, la oferta de copia, su tarjeta y el pandito nuevo siguen pendientes hasta volver a la app. Si se cierra antes, salen en otro guardado.
21. **Al recargar otro día, la app abre en Hoy.** Matiza la 14: seguir en el día de ayer invitaba a anotar en la fecha equivocada. El borrador de ese día se conserva y se anuncia en la cabecera.
22. **El informe se imprime cuando el historial ya ha retrocedido.** Son milisegundos, así que el toque sigue valiendo para los navegadores que lo exigen. Si el retroceso no llega, se imprime al segundo.
23. **El motivo de la pausa va plegado.** Cambiarlo pide un toque más, pero es opcional y se usa muy de vez en cuando.
24. **«Regla, sin detallar» se guarda como «Leve» con una marca** (`flowSome`), igual que «sin anotar». La versión publicada la lee como un día de regla; si allí se vuelve a guardar ese día, se queda en «Leve». Los borradores llevan la misma marca.
25. **La pregunta por la última regla va en la tarjeta del pandito, no en una pantalla de bienvenida.** No añade nada que cerrar ni baja el sangrado. Sale solo en hoy, sin reglas y sin pausa.
26. **«No me acuerdo» se apunta junto a los avisos de copia**, fuera del diario y de la copia: es de este dispositivo. En otro se vuelve a preguntar una vez.
27. **Un calendario y del 1 al 10, sin nada elegido.** Un «5 días» ya puesto sería una respuesta que ella no ha dado. «No lo sé» anota solo el primer día, que es lo que mueve las cuentas (ver la 37).
28. **Diez días como mucho de una vez.** Una regla más larga existe, pero es rara: se completa a mano y así un toque de más no llena medio mes.
29. **Si la regla nueva se cruza con otra, solo vale si es la misma**, es decir, si el inicio que había cae dentro. En lo demás no se guarda nada y se dice con cuál choca.
30. **«Ninguno» se respeta aunque caiga el primer día.** Entonces la regla empieza al siguiente, y se avisa antes de guardar. Ella puede cambiar ese día.
31. **Un hueco de más de 45 días hasta la regla de al lado se avisa, no se impide.** Puede ser real: un embarazo, un método hormonal o ciclos largos.
32. **Las reglas añadidas del pasado no anuncian su pandito**, y tampoco hacen que se pierda uno que estuviera pendiente. Deshacer devuelve la cuenta.
33. **Deshacer va día a día.** Los que cambiaron después se quedan, y se dice cuáles; los demás vuelven a estar exactamente como estaban.
34. **Las flechas no pasan de hoy.** A un día futuro se sigue llegando desde el calendario. Si el día se abrió allí, «Atrás» vuelve al calendario aunque se llegue a hoy con las flechas.
35. **La cabecera de Hoy va en dos líneas**, con el día de la semana en pequeño, para que quepan las flechas a 360 px sin bajar el sangrado.
36. **La salida «Ahora no estimar» va dentro de la hoja, no en Hoy.** Es para pocas y en la tarjeta serían tres opciones a la vez.
37. **«No lo sé» no es «1 día».** El primer día lleva una marca (`atLeast`) y se dice «al menos 1 día» hasta que se anote algo del siguiente. Mientras, del día 2 al 7 no se nombra fase. La versión publicada ignora la marca y dice «1 día».
38. **Solo con ciclos de más de 45 días no se dan fechas hasta que ella los confirma.** Vale para uno, dos o tres. Desde cuatro, o con alguno más corto, sigue como estaba: cuatro seguidos ya parecen lo suyo. Confirmar uno basta.
39. **Deshacer quita solo lo que puso la hoja.** Matiza la 33: si de un día cambió la nota o el dolor, se va el sangrado y se queda lo demás. Si lo detalló, ese día manda y el aviso dice que la regla sigue.
40. **Un día que quedaría fuera de la regla no se anota,** y se avisa antes de guardar: sería un sangrado suelto que ella no ha dicho.
41. **Con cambios sin guardar, el aviso de otra cosa se lee cuatro segundos en la franja.** Su «Deshacer» sigue esperando: no cabe junto a Descartar y Guardar.
42. **Si otra ventana guarda un día, el borrador de esta parte de lo nuevo** y conserva solo lo que ella cambió aquí.
43. **El consejo no depende de la predicción.** Desde 45 días tras la última regla anotada se ve siempre, salvo en pausa. A quien tiene ciclos más largos le saldrá en cada uno: es preferible a callar cuando de verdad falta.
44. **Las ventanas comparten los borradores al momento.** Lo que se escribe en una aparece en la otra, y antes de escribir se relee: la última no borra lo que no ha visto. Completa la 42.
45. **Confirmar un ciclo vale para ese ciclo.** Si luego se añade una regla en medio, el trozo vuelve a preguntarse. Deshacer devuelve la confirmación. «No contar» sí se mantiene.

## Ciclo 2 · 24 de diciembre de 2026

La evaluación siguiente da 32/40, sin fallos graves y con uno importante: en plena regla el titular decía «Fase folicular» hasta anotar el sangrado del día. Tres PR cortos: el titular no se equivoca, hojas que se van bien y Ciclos más corta.

46. **La noche no se toca más por ahora.** La evaluación duda de si «Abundante» en salmón pálido parece menos que «Medio». Depende de quien la usa: que lo diga ella antes de cambiarlo.
47. **El rebote se queda en botones y pandito, y sale de las hojas.** En piezas grandes distrae.
48. **«Regla» es la palabra de la app.** Sustituye a «periodo» y «menstruación» en las pantallas; la guía puede usar «menstruación» para explicar.
49. **Sin saber si la regla sigue, no se nombra fase.** Hasta el día 7, si desde el último sangrado no se ha dicho nada del sangrado, el titular es «Día 2 del ciclo» y debajo, solo hoy, «¿Sigue hoy tu regla?». Amplía la 37 a todas las reglas. Con «No lo sé» sigue como estaba.
50. **El sueño vacío empieza en lo que ella suele dormir:** la mediana de las noches anotadas en los últimos 30 días, u 8 si no hay ninguna. Una sola noche ya vale: siempre orienta más que un número fijo.
51. **El consejo de los 45 días espera a quien suele tener ciclos más largos.** Matiza la 43: si más de la mitad de sus últimos ciclos pasan de 45 días, y alguno está confirmado o son cuatro al menos, sale cuando pasa el margen de su fecha y no antes. Uno largo suelto no basta, y uno de 90 días o más tampoco: ahí es mejor avisar de más. El de 90 días sale siempre.
52. **Añadir la regla que faltaba devuelve el ciclo a las cuentas.** Completa la 45: solo si se quitó al contestar «¿Faltó anotar alguna regla?», que desde ahora guarda ese motivo (`gap`, un campo opcional que la versión publicada ignora). Los que se quitaron antes no dicen por qué y se quedan sin contar: se cambian en Ciclos tocando su fecha.
53. **En la tarjeta manda la fecha esperada, salvo cuando lo importante es otra cosa.** Con retraso, durante la regla, si quizá sigue y en días pasados sigue mandando el titular.
54. **Al guardar se conserva la posición, no el espacio justo.** Puede quedar un hueco en una tarjeta hasta la próxima visita: es preferible a que el formulario suba bajo el dedo. El consejo del retraso no desaparece ni aparece al guardar; si ya no hace falta, lo dice.
55. **Un sangrado en medio borra lo que se dijo del ciclo entero.** Si luego se quita, hay que volver a contestar. Se probó a guardar la respuesta para devolverla y complicaba lo más delicado, corregir y deshacer, por un caso raro.
56. **El consejo sale en cuanto hace falta.** Corrige la 54: solo se retrasa que desaparezca. Aunque empuje lo de debajo, callar un consejo de salud hasta la próxima visita es peor. Lo que se mueve no recibe toques durante 350 ms, para no anotar otra cosa.
57. **Tras un sangrado nuevo, el consejo no dice que ya no haga falta.** Dice «Has anotado sangrado. Si algo te preocupa, coméntalo en una consulta», con un pandito de consuelo que llena su hueco. Desde 90 días se queda el consejo original hasta la próxima visita.
58. **Con un margen que no orienta, la fecha no manda.** Matiza la 53: sería dar por firme lo que la misma tarjeta dice que no se puede afinar.
59. **La duda bajo el sangrado sigue bajando lo que tiene debajo.** Reservarle sitio dejaría un hueco casi todos los días, y en la franja o en el título no cabe con la letra grande.
60. **La hoja se da por cerrada al tocar, no al acabar la animación.** Historial, foco y datos van como antes; lo que se ve irse es solo su imagen. Por eso se puede abrir otra enseguida: la nueva entra mientras la anterior termina de irse.
61. **Tocar fuera no cierra si se perdería algo:** en «Añadir una regla pasada», con un día o una duración elegidos; en el informe, con las notas marcadas (el periodo se recuerda, así que no cuenta), y al importar una copia, siempre, porque habría que volver a buscar el archivo. «Cancelar», Escape y «Atrás» siguen cerrando.
62. **Un doble toque es dos toques en el mismo sitio** (44px, 400 ms). Antes se ignoraba cualquier toque en ese tiempo, y tocar otra cosa mientras la hoja se iba no hacía nada. A cambio, ahora se para el toque entero, no solo el clic: el control de dolor cambia al apoyar el dedo y podía anotar un dato sin querer. Deslizar justo después de cerrar sigue moviendo la página, salvo si se empieza sobre ese control.
63. **La hoja se va hasta salir de la pantalla, no se funde en su sitio.** Fundirse casi sin moverse mezclaba sus textos con los de detrás.
64. **El build falla si el CSS pierde la salida del fondo.** El minificador la quitaba en silencio, y solo se notaba mirando la app ya construida.
65. **El historial de Ciclos va antes que la colección, con 6 filas y «Ver todos».** «Añadir una regla pasada» pasa de debajo de la tabla a la línea de su título: desplegado, el final queda a decenas de filas. Al salir de la pestaña vuelve a plegarse.
66. **El gráfico no sale cuando los últimos ciclos duran casi lo mismo:** 3 días o menos entre el más corto y el más largo, que en las barras son menos de una décima parte del alto. Si alguno se sale de 21 a 35 días, sale siempre, porque es el que lo dice.
67. **Una sola frase bajo el resumen.** Sin gráfico, dice entre cuántos días duran los últimos; si eso es ya el rango de arriba, o si alguno de los últimos no cuenta en él, se queda en cuánto varían.
68. **Una sola marca, «Algo anotado», en el calendario.** Sustituye a la de síntomas y a la raya de «sangrado sin anotar», casi igual al punto de «Ninguno». Sale si hay síntomas, o si ese día se anotó cualquier cosa sin decir nada del sangrado: un día con solo dolor, ánimo, sueño o una nota no puede parecer vacío. Con el sangrado anotado, lo demás no se marca, porque ya se ve que hay registro. Los lectores de pantalla sí distinguen: «con síntomas», «algo anotado», «sangrado sin anotar».
69. **«El peor dolor de hoy» pasa a «Peor dolor».** El día ya está en la cabecera. Así, en 320 px, el valor y «Quitar» caben en la misma línea y nada baja al anotarlo; los lectores de pantalla siguen oyendo «de hoy» o «del día».
70. **Las menstruaciones se agrupan una vez por lista de registros** y se recuerdan mientras esa lista exista. Con 5 años de datos, cada día del calendario y cada fila del historial repetían la cuenta entera. El resultado no cambia, y nada se guarda en el dispositivo.

## Cierre · 24 de diciembre de 2026

La quinta evaluación da 32/40, sin fallos graves ni importantes. Se cumple la decisión 2: después de este PR se para. Lo siguiente que más enseñará es verla usar en su móvil.

71. **Un último PR con lo que quedaba, sin otra vuelta de evaluación.** Las notas se han estabilizado (31, 32, 32): seguir sin que la use una persona sería cambiar por cambiar.
72. **Un sangrado que llega muy pronto se pregunta antes de contar.** Con 1 o 2 días anotados, el titular es «¿Es una regla?» y fechas, ciclos, medias, colección e informe siguen como antes de él. Al tercer día de sangrado, al contestar o desde el día 8 sin contestar, todo va como siempre. Si llega en las fechas previstas o después, también, salvo con un margen muy amplio: con ciclos de 21 a 24 días la regla puede venir antes del día 22, y dudar de ella acababa diciendo que no había llegado. Nada de lo guardado cambia.
73. **Mientras se pregunta, ese sangrado no es una fila del historial.** Va en una línea encima, con la misma pregunta, y el informe lo menciona aparte: no es una regla ni un sangrado fuera de ella. En la hoja no sale nada elegido, porque la app no lo sabe.
74. **«Regla, sin detallar» no se pregunta en el titular:** ya la anotó ella como regla. La duda sigue bajo el sangrado, como hasta ahora.
75. **El titular es el día del ciclo siempre que se sabe, también en plena regla y sin previsión.** Una sola norma en vez de dos: la fase va debajo. Matiza la 53: la fecha esperada sigue siendo lo más grande, y con retraso o una pregunta mandan ellos.
76. **«Según tus últimos N ciclos» es el camino a la explicación.** «¿Cómo lo calculo?» queda solo cuando esa frase no está: retraso, margen muy amplio, días pasados o sin previsión.
77. **El pandito de la franja está quieto.** Solo cambia de expresión: algo que se mueve sin parar junto a Guardar distrae.
78. **Una nota siempre marca su día.** Corrige la 68: con «Ninguno» también, porque si no no hay forma de encontrarla. Dolor, ánimo y sueño siguen sin marca si el sangrado está anotado.
79. **El ciclo que no cuenta va tenue y con el número tachado.** La opacidad sola no bastaba, y las rayas ya dicen otra cosa: fuera de 21 a 35 días.

## Ciclo 3 · 25 de diciembre de 2026

La sexta evaluación, ya con el cierre publicado, da 32/40 sin fallos graves ni importantes según quien evalúa. Uno se sube a importante al comprobarlo en el código: importar una copia vieja sustituye días anotados después y no se puede deshacer. Corrige la 71: hay otro ciclo, con tres PR: importar sin perder nada, la llegada de la regla y el ritmo de Hoy y Calendario.

80. **Al importar gana lo más reciente de cada día.** Una copia sirve para recuperar lo que falta, no para volver atrás sin querer. Se mira cuándo se guardó cada registro (`updatedAt`); si empatan o dicen lo mismo, no cambia nada. Antes de importar se dice cuántos días entran, cuántos se actualizan y cuántos se quedan como están, y se puede deshacer. Si no cambia nada, la hoja lo dice sin prometer de más: que ya está todo, que lo de aquí es igual o más reciente o, si algo distinto se queda fuera por otra razón, solo que se queda lo de aquí. Entonces solo ofrece «Cerrar», y tocar fuera también la cierra, lo que matiza la 61.
81. **En la duda manda lo de este dispositivo.** Una fecha de guardado imposible, o a más de un día en el futuro, es de un reloj mal puesto. Si viene en la copia, el día entra solo si aquí falta, y entra como el más antiguo: ni gana ahora ni ganará a otra copia. Si la tiene un registro de aquí, se queda, porque no se sabe si es más nuevo y pisarlo sería peor; borrar ese día antes de importar deja entrar el de la copia. Una copia sin esa fecha está dañada, como hasta ahora: ninguna versión la ha hecho así. Si la copia parece del futuro, quizá el reloj atrasado es el de este móvil: la hoja dice cuántos días son, entren o no, y pide mirar la fecha.
82. **Un día borrado después de hacer la copia vuelve al importarla,** y se cuenta entre los que entran. No queda constancia de lo borrado, y guardarla solo para esto sería recordar lo que ella quiso quitar.
83. **Las respuestas sobre reglas y ciclos se ajustan al mezclar.** Si dos chocan, vale la del registro más reciente; una repetida vuelve a su día, como al deshacer un borrado; lo que se dijo de un ciclo que ahora queda partido deja de valer. Si por eso cambia un día de aquí, la hoja lo dice. Lo que ya convivía en uno de los dos sitios no se toca. Una respuesta que había pasado a un día que llega más nuevo sin ella se repone, salvo que de ese ciclo ya se dijera otra cosa. Se probó a quitar esta regla y se conserva, porque sin ella se perdían respuestas suyas: cambiaba lo que ella ve en 2 de 16.975 mezclas al azar, y en 21 de 5.000 con diarios mucho más corregidos.
84. **Las pausas y los síntomas no dicen cuándo se cambiaron, así que manda lo de aquí.** Una pausa que se retomó ya no la termina una copia vieja; a cambio, si se terminó en otro móvil, aquí hay que terminarla a mano. La hoja dice qué pausas de la copia no entran. De los síntomas entra lo que falta, y solo se toma la lista entera de la copia si la de aquí es la de fábrica sin tocar, como en un móvil nuevo. Uno que en la copia estaba oculto y aquí se ve sigue visible: no se sabe cuál de las dos cosas es más reciente, y ocultarlo es un toque. Si justo se había restaurado la de fábrica, la copia puede volver a ocultar alguno: la hoja avisa de que la lista cambia y se puede deshacer.
85. **Deshacer una importación va dato a dato,** como la 39: vuelve todo, también los avisos de copia y la cuenta de panditos, menos lo que ella cambió después. El sangrado y lo que se dijo de él van juntos. Una pausa que trajo la copia se va aunque ella la terminara después, porque sin la copia no existiría; si le cambió el motivo o el inicio, o la retomó, se queda y se dice. «Deshacer» no caduca mientras siga en Ajustes, donde se comprueba el resultado: los 8 s empiezan al salir. Un síntoma que trajo la copia y ya se usó no se borra, se oculta, para no perder su nombre.
86. **Los borradores se recuerdan antes de importar.** Si la copia trae lo mismo que ella iba a guardar, el borrador sobra; al deshacer, vuelve. Los coloca la ventana que importa; las demás solo recargan, porque hacerlo dos veces perdía el que había vuelto.
87. **La duda nueva que no se ve se dice en la franja.** Matiza la 59: la línea sigue bajo el sangrado, pero si al guardar queda fuera de la vista, la franja dice «Guardado» y «¿Es una regla?» o «¿Faltó alguna?», en dos renglones para que quepa a 320 px, y «Responder» abre la hoja. No caduca, como todo lo que lleva un botón. Se dice una vez: se va al ver la línea o al anotar otra cosa, y no insiste.
88. **En la franja, una cosa cada vez:** «Deshacer», la duda, el pandito nuevo, lo que cambió y la copia. Deshacer es lo único que se pierde si se tapa; de la duda dependen las fechas; el pandito y la copia pueden esperar. Si «Deshacer» tapa la duda, sale en el siguiente guardado, salvo que ya se haya visto. «Responder» nunca aparece donde estaba «Deshacer».
89. **Cuando la regla llega tras un retraso, una sola voz.** Corrige la 57: «Ya está anotado. Si algo te preocupa, aquí tienes cuándo consultar», con el enlace en la misma frase. Puede ser alivio o tristeza, y la app no lo sabe. Mientras esté la tarjeta del consejo, también la de 90 días, el pandito nuevo queda pendiente; sale al guardar cuando ya no está. Quien solo guarda una vez por ciclo puede no verlo anunciado, pero está en Ciclos.
90. **Un pandito por función.** La tarjeta del consejo pierde el suyo: ya acompaña el de arriba. A cambio, con el alto que conserva (54) queda algo de hueco hasta la próxima visita. El de la franja lleva siempre la cara de la tarjeta, también al confirmar, en vez de sonreír por su cuenta, y con cambios sin guardar se esconde mientras el otro se ve. El pandito nuevo conserva la suya, porque es otro personaje.
91. **El titular pregunta y la línea responde.** Con «¿Es una regla?» en el titular, bajo el sangrado solo pone «Responder». El titular no es un botón: así se contesta junto al dato y en un solo sitio. Si el titular dice otra cosa, la pregunta sigue en la línea.
