# Rigor: de dónde sale cada cálculo

Cada regla que la app usa para calcular o afirmar algo, su valor, su porqué y sus límites. **Quien cambie un cálculo de `src/lib` actualiza este archivo en el mismo commit.**

Los números [n] remiten a las referencias del final. «Decisión nuestra» quiere decir que ninguna fuente fija ese valor. «Simulado» quiere decir calculado con datos inventados y supuestos declarados: orienta, no valida.

## Ciclos (`src/lib/cycle.ts`)

| Regla | Valor | Por qué | Respaldo |
|---|---|---|---|
| Qué abre ciclo (`isPeriodDay`) | Sangrado leve, medio o abundante, o una regla sin detallar. El manchado se guarda y se ve, pero no abre ni alarga la menstruación, y cuenta como día sin regla: en la guía, «no cuenta como inicio de la regla». | El día 1 es el primero de la regla [5]. Hay sangrado fuera de ella en el 10 % de las fases foliculares y el 7,9 % de las lúteas [13]; otra cohorte lo vio en el 2,8 % de los ciclos [14]. | Otra app exige sangrado mayor que un manchado [15]. |
| Días que separan dos menstruaciones (`MIN_GAP_DAYS`) | 2 | Un solo día de pausa no la corta [15]. | No encontramos una guía clínica que fije el número. |
| Ciclo mínimo (`MIN_CYCLE_DAYS`) | 10 días desde el inicio anterior: se abre otro desde el día 11 | Un estudio grande descarta los ciclos de menos de 10 días [17]. | Convención de estudio, no límite clínico. |
| Sangrado que vuelve tras 2 días o más sin regla (`REJOIN_DAYS`) | Hasta el día 7, es la misma menstruación. Del 8 al 10, ni abre ciclo ni la alarga, y tampoco los días que le sigan: se ve en el calendario y Hoy dice «Sangrado fuera de la regla». | Sumarlo todo alargaría reglas de 4 o 5 días hasta 9 o 10; abrir ciclo daría ciclos imposibles. | **El corte en 7 es decisión nuestra.** La definición de [15] cortaría la regla en cuanto hay dos días seguidos sin sangrado. |
| Duración de la menstruación (`periodLength`) | Del inicio al último sangrado que le pertenece, contando los huecos. Si sangra sin parar, o con días secos sueltos, es la misma. | Es la misma cuenta en fase, tabla y calendario: todo sale de `periods`. | **Decisión nuestra.** |
| Sangrado sin anotar (`flow` sin valor) | No es «Ninguno», y se guarda, se copia y se ve aparte. En las cuentas vale como un día sin registro: ni abre ciclo ni lo alarga. Si cae dentro de una regla, el historial lo marca con un asterisco (`hasUnnoted`). | Que no se anote no quiere decir que no hubiera. | **Decisión nuestra.** Antes «Ninguno» venía elegido: en los días guardados entonces, y en los borradores que quedaran a medias, no se puede saber si fue una respuesta, así que se respetan. En la base y en la copia va como «Ninguno» con una marca (`flowUnset`): la versión anterior lee «Ninguno» y no un sangrado. |
| Regla sin detallar (`flow: 'some'`) | Hubo regla y no se dijo cuánta. Cuenta como regla para inicio, duración, fase y predicción, y nunca como sangrado leve ni abundante: el informe dice «sin detallar». Al tocar una intensidad deja de serlo. | Nadie recuerda cuánto sangró cada día hace un mes: elegirlo por ella sería inventar un dato que puede acabar en una consulta. | **Decisión nuestra.** En la base y en la copia va como «Leve» con una marca (`flowSome`): la versión anterior la lee como un día de regla. |
| Regla de duración desconocida (`atLeast`) | Con «No lo sé» se anota el primer día con una marca. Mientras no se anote nada del siguiente, dura «al menos 1 día», también en el informe, y del día 2 al 7 no se nombra ninguna fase. Al completarla, o al decir que al día siguiente no hubo sangrado, la duración ya se sabe. | «1 día de regla» sería un dato que nadie ha dicho, y «fase folicular» al día siguiente, una suposición. Las reglas suelen durar de 2 a 7 días [5]. | **Decisión nuestra.** La versión anterior ignora la marca y dice «1 día». |
| Días sin nada dicho tras el último sangrado (`phaseOn`, `open`) | Hasta el día 7 del ciclo, si desde el último sangrado de la regla no se ha anotado nada del sangrado hasta ese día, no se nombra fase: el titular es «Día 2 del ciclo» y, si es hoy, debajo va «Anota si sigue tu regla». Una nota o un dolor sin sangrado no cambian nada. Con «Ninguno» o «Manchado», o desde el día 8, la fase de siempre. Vale igual para los días pasados y los ciclos terminados. No cambian inicios, duraciones, fechas, ventana fértil ni retraso. | Que no se haya anotado no quiere decir que terminara: «Fase folicular» en plena regla sería una suposición. Las reglas suelen durar de 2 a 7 días [5]. | El corte en 7 es **decisión nuestra**, el mismo de `REJOIN_DAYS`. |
| Añadir una regla pasada (`src/lib/past.ts`) | De 1 a 10 días desde el inicio, sin pasar de hoy. Solo completa los días con el sangrado sin anotar; un sangrado, un manchado o un «Ninguno» se quedan como están, y se avisa antes de guardar. No se admite si hay otra regla a menos de 10 días, si alguna que ya estaba dejaría de contar o si contradice un «no es una regla». Un día que quedaría fuera de esa regla no se anota, y se avisa. Con «No lo sé» se anota solo el primer día. Deshacer lo devuelve todo; si después se cambió otra cosa de un día, solo quita el sangrado que puso la hoja, y si se detalló, se respeta y se dice (`undoPast`). | Vale la misma cuenta que para el resto (`periods`): se comprueba con ella, antes y después. | Los 10 días de una vez son **decisión nuestra**; las reglas suelen durar de 2 a 7 [5][9]. Una más larga se completa día a día. |
| Hueco largo al añadir una regla | Si hasta la regla de al lado pasan más de 45 días (`MAX_CYCLE_DAY`), se dice, por si hubo otra en medio. No se impide. Si una pausa toca ese hueco, no se dice nada. | Con una regla sin anotar, el ciclo saldría el doble de largo y movería las fechas [16]. | **Decisión nuestra.** |
| Corregir una regla (`period`, `applyFix`) | «Es mi regla» abre ciclo ese día, también con un manchado o en los días 8 a 10. Si había un inicio a menos de 10 días, ocupa su lugar. «No es una regla» deja fuera ese sangrado, los días que le siguen y lo que vuelva antes del día 11. Si se elige otra regla a menos de 10 días, vale la última; al quitarla vuelve la anterior (`instead`). Al importar una copia, si quedaran dos, o dos respuestas sobre si cuenta el mismo ciclo, vale la del día modificado más tarde (`reconcile`). Lo anotado no cambia y se puede volver atrás. Un día sin sangrado no se corrige. | La app no distingue una regla de otro sangrado; ella sí. | **Decisión nuestra.** |
| Si cambia el sangrado del día corregido (`carryFix`) | La respuesta es de todo ese sangrado, no de un día. Si el día pasa a manchado, a «Ninguno», a sin anotar o se borra, pasa al siguiente día del mismo sangrado (2 días o menos de distancia). Lo mismo con «Es mi regla», y «No contar» pasa al nuevo inicio. El día guarda apagada su respuesta (`off`) y la recupera si vuelve a sangrar, salvo que entretanto se haya contestado otra cosa. **Nunca pasa hacia atrás a un día que no la tenía:** ese día abre ciclo si le toca, y se pregunta. Una respuesta que se cambia o se retira desde cualquier día de esa regla deja de estar guardada en los demás. Deshacer un borrado devuelve la respuesta y la quita de los días a los que pasó (`from`). | Si no, el día siguiente abriría un ciclo que ella ya descartó. Y vaciar un día por error y volver a anotarlo no debe borrar una regla del historial. | **Decisión nuestra.** Un manchado que «no es una regla» no dice nada del sangrado que empiece al día siguiente: puede ser la regla. |
| No contar un ciclo, o contarlo (`counts`) | Se decide ciclo a ciclo y manda sobre la app: uno que se quita no entra en la media, el rango ni la predicción; uno largo que se confirma sí, y ya no se sospecha un olvido. Sigue en el historial, con su etiqueta. | Un ciclo raro con una causa conocida no debe mover las fechas, y uno largo de verdad no debe perderse. Si se mueve el inicio, el nuevo lo hereda. Si un ciclo confirmado se parte con otra regla en medio, el trozo no hereda el «cuenta»: se confirmó otra duración. Lo mismo si se quitó al contestar «¿Faltó anotar alguna regla?» (`gap`): añadida la que faltaba, el trozo vuelve a contar. En los dos casos la respuesta se borra: si ese sangrado se quita después, hay que volver a contestar. Un «No contar este ciclo» por otra razón se queda, y también los contestados antes de existir esta marca: no dicen por qué. | **Decisión nuestra.** |
| Cuándo se pregunta (`doubtOn`) | En el día de inicio, si deja un ciclo de menos de 21 días en quien no suele tenerlos, si a 2 días o menos hay un «no es una regla», o si el ciclo que termina dura más de 1,5 veces la mediana de los 6 anteriores o, sin ninguno que cuente, más de 45 días. Calla al contestar o si ya se confirmó uno así. Lo contestado se ve en ese mismo día y se puede cambiar. | Hay sangrado fuera de la regla en el 10 % de las fases foliculares y el 7,9 % de las lúteas [13], y las reglas sin anotar inflan los ciclos [16]. | Los 21 días, de [3][5]. El 1,5 y no insistir son **decisión nuestra**. |
| Sangrado que llega muy pronto, mientras no se sepa (`overview`, `asking`) | Si en el día de inicio se pregunta porque deja un ciclo de menos de 21 días, y hay 1 o 2 días de sangrado anotados (`DOUBT_DAYS`), hasta el día 7 desde ese inicio (`REJOIN_DAYS`) el titular de esos días es «¿Es una regla?» y todo lo demás sigue como antes de él: ciclos, medias, predicción, ventana fértil, colección e informe, que lo menciona aparte. Con el tercer día de sangrado, al contestar o desde el día 8 sin contestar, abre ciclo o deja de abrirlo como siempre. Tampoco se duda en el titular si empieza en las fechas previstas o después, salvo que el margen sea tan amplio que no orienta: es la regla que se esperaba. Como el margen es de 3 días o más a cada lado, la duda siempre acaba antes que esas fechas: nunca se dice que la regla no llegó, ni se aconseja una prueba, con ese sangrado en duda. No se pregunta en el titular si algún día es «regla, sin detallar» (ella ya dijo que lo es), en pausa ni al volver de ella. Nada de lo guardado cambia. | La app no puede mover las fechas por un sangrado que ella misma pone en duda. Hay sangrado fuera de la regla en el 10 % de las fases foliculares y el 7,9 % de las lúteas [13]; las reglas suelen durar de 2 a 7 días [5], así que con el tercero es más probable que lo sea. | Los 2 días y esperar hasta el 7 son **decisión nuestra**. En 40.000 historias al azar (6 de cada 10 con ciclos de 20 a 24 días), las que no cumplen esto dan lo mismo que antes. |
| Ciclo habitual (`isUsual`) | 21 a 35 días, «lo habitual en adultas», nunca «normal» | ACOG y NHS [3][5]. FIGO usa 24 a 38 [1]. | Las fuentes discrepan. |
| Pandito nuevo (`award`) | Al guardar el día que empieza una regla y completa un ciclo, una vez. Si la app pregunta si es una regla, o la franja está ocupada con un aviso, queda pendiente para otro guardado. Nunca, si el ciclo que empieza o el que termina toca una pausa, siga o haya terminado. | No hay que celebrar lo que la app pone en duda, ni un sangrado tras un embarazo. Los de reglas añadidas del pasado están en Ciclos, sin anunciarse (`joined`). | **Decisión nuestra.** |

## Predicción (`predictNext`)

| Regla | Valor | Por qué | Respaldo |
|---|---|---|---|
| Centro | Mediana de los últimos 6 ciclos | Media y mediana predicen igual en 186.106 usuarias [16]; la mediana aguanta mejor un ciclo atípico. | Mirar 6 es **decisión nuestra**. |
| Margen | `s = √((3·3² + (n−1)·sd²) / (n+2))` y `margen = 1,5 · s · √(1 + 1/n)`, redondeado. Con ciclos idénticos baja hasta ±3, nunca menos | Mezcla la variación propia con ±3 días de partida que pesan como 3 ciclos. `√(1 + 1/n)` añade la duda sobre el propio centro. | **Decisión nuestra**, comprobada con simulación. |
| Regla quizá sin anotar (`likelyMissed`) | Más de 1,5 veces la mediana de los 6 ciclos de su época. No entra en la media, el rango ni la predicción; sigue en el historial, y Ciclos lo dice. | Las reglas sin anotar inflan los ciclos [16]. | El 1,5 es **decisión nuestra**. |
| Solo ciclos de más de 45 días (`usable`, `unsureCycles`) | Con uno, dos o tres ciclos que contarían, todos de más de 45 días (`MAX_CYCLE_DAY`) y sin confirmar, no se predice ni se da media. Se dice que quizá falte una regla en medio, y en Ciclos «Contar este ciclo» los confirma: con uno basta para que cuenten todos. Con alguno de 45 o menos, o desde cuatro, vale lo de siempre. | Dos reglas con meses en medio daban una fecha a meses vista. Las reglas sin anotar inflan los ciclos [16], y sin otros más cortos no hay con qué compararlos. Cuatro seguidos así ya parecen lo suyo. | El 45, por [2][4]; pedir confirmación y el corte en cuatro son **decisión nuestra**. En 6.000 historias al azar, las que no cumplen esto dan lo mismo que antes. |
| Dos o tres ciclos muy distintos (`meanLength`) | Si uno dura más de 1,5 veces otro, no se da media y Ciclos dice que quizá falta una regla. No se quita ninguno. | Con 28 y 56 días no hay forma de saber cuál es el habitual, y «42 de media» no describe a nadie. | **Decisión nuestra.** |
| Ciclos casi iguales (`lookAlike`) | Si entre el más corto y el más largo de los 12 últimos hay 3 días o menos, y todos están entre 21 y 35, Ciclos no enseña el gráfico y el resumen añade entre cuántos días han durado esos 12, si todos cuentan para las estimaciones y no es ya el rango de todos. | Serían barras iguales. Si alguno se sale de lo habitual, el gráfico sale, porque lo señala. | **Decisión nuestra**: solo decide qué se enseña, no dice que sean regulares. |
| Resumen de Ciclos (`summary`) | La media, y una frase con el más corto, el más largo y la desviación estándar en días enteros («suelen variar unos 4»), solo de los ciclos que cuentan. La variación se calla con dos ciclos, si entre el más corto y el más largo hay 3 días o menos, o si redondea a 0. Con uno solo no se habla de media. Sin media de fiar (`meanLength`), no hay cifra. | Con dos ciclos o casi iguales, el rango ya lo dice todo, y «suelen» sería demasiado. | **Decisión nuestra**: describe lo anotado y no dice que sean regulares. |
| «Aún no puedo afinar» (`WIDE_PAD`) | Más de 7 días a cada lado: sin marcas en el calendario, sin fase tras la menstruación y sin ventana fértil | Un margen de más de dos semanas no orienta, y señalar una ovulación sería falsa precisión. | **Decisión nuestra.** |
| En qué se basa | «Según tus últimos N ciclos», sin «confianza». Si se pidió no contar alguno o hubo una pausa, «Según N ciclos, sin los que no cuentan»: se miran los 6 últimos que sí cuentan. | Los tres niveles de confianza acertaban casi igual (simulado): lo que cambia es la anchura del margen. | **Decisión nuestra.** |
| Retraso (`late`) | Solo pasado el final del margen y sin límite. Desde ahí no se estima fase: el titular es «Aún no ha llegado», con el día del ciclo debajo hasta el 45 (`MAX_CYCLE_DAY`). | El 72 % de 330 usuarias vio alguna vez llegar la regla más tarde de lo previsto, y algunas cuentan ansiedad [18]. En el 62,4 % de 1.051 mujeres los ciclos variaron una semana o más [12]. El texto no promete que una prueba sea fiable ya: el negativo lo es menos, y el NHS aconseja repetirla en unos días y consultar si la regla no llega [6]. | El momento de avisar y dejar de contar en 45 son **decisión nuestra**: «Día 201 del ciclo» no ayuda, y es fácil que falte una regla por anotar. |
| Mucho tiempo sin regla (`lateAdvice`) | Desde 45 días tras la última regla anotada (`MAX_CYCLE_DAY`) sale el mismo consejo que con retraso, haya o no predicción: también con una sola regla, con un ciclo sin confirmar o si se confirmó uno muy largo. En pausa, al volver hasta la próxima regla y mientras sigue la regla, no. Si deja de hacer falta con el día abierto, por un sangrado nuevo (`adviceSeen`), pasa a «Ya está anotado. Si algo te preocupa, aquí tienes cuándo consultar.», con el enlace a ese apartado de la guía; el de 90 días se queda tal cual hasta la próxima visita. **Quien suele tener ciclos más largos** (`longByHabit`) no lo ve hasta que pasa su propio margen, o hasta los 90 días: más de la mitad de sus últimos 6 ciclos que cuentan pasan de 45 días, con alguno confirmado o con cuatro al menos, y su duración típica no llega a 90. | Que falte una regla no puede depender de que la app sepa estimar. Un sangrado tras un retraso no siempre es una regla: por eso no se dice que ya esté todo bien, ni se celebra: el pandito nuevo espera a que la tarjeta no esté. Los ciclos de más de 45 días se salen de lo esperable también en los primeros años [2][4], y el NHS aconseja hacerse una prueba, repetirla en unos días y consultar si la regla no llega [6]. | El 45 y la excepción son **decisión nuestra**. Con uno largo suelto, o con pocos y sin confirmar, el consejo sale igual: pudo faltar una regla por anotar. |
| Retraso largo (`lateNote`) | Desde 90 días tras el último inicio (`LONG_WAIT`) se sugiere consultar, sean como sean los ciclos | A esas alturas «es frecuente que varíe» ya no sería prudente. | 90 días [7]. Otras fuentes dan otros plazos: 3 faltas seguidas [6], 3 a 6 meses [3], más de 180 días [1]. |

## Ahora no estimar (`src/lib/pause.ts`, `overview`)

| Regla | Valor | Por qué | Respaldo |
|---|---|---|---|
| Qué oculta | Fases, día del ciclo, ventana fértil, predicción, retraso y dudas, en todas las pantallas y en todos los días. El diario, el historial y la media siguen. | Con la píldora combinada hay sangrados que parecen una regla y otros métodos la cambian o la quitan [8]; la lactancia y la perimenopausia alteran la ovulación [7] y en la perimenopausia los ciclos varían y se saltan [26]. | Ocultarlo todo es **decisión nuestra**. |
| Al volver | No se estima hasta la próxima regla. Los ciclos que comparten algún día con la pausa se ven, pero no entran en las cuentas ni se les nombra fase, salvo que se pida contarlos. Los de antes de la pausa sí cuentan. | Mezclarlos daría fechas basadas en ciclos que no eran los suyos. | **Decisión nuestra.** No hemos buscado cuánto tardan los ciclos en volver a parecerse a los de antes: las primeras fechas pueden fallar más. |
| Fechas | Se guarda desde qué día y hasta cuál; el inicio se puede adelantar. Encender y apagar el mismo día no deja nada, y volver a encender el día en que se quitó continúa la misma. | Un toque sin querer no debe dejar fuera un ciclo. | **Decisión nuestra.** |
| Motivo | Opcional. Se guarda en el dispositivo y va en la copia, y la app lo dice. No cambia ningún cálculo ni sale en el informe. | Es un dato delicado. | **Decisión nuestra.** |
| Copia | Al importar se suman las pausas. Si dos coinciden en fechas manda siempre la del dispositivo. Una copia con una pausa en una fecha imposible o futura no se importa, y se dice qué hacer; se admite un día de más por el huso horario. | Una copia vieja no debe volver a pausar nada, ni terminar una pausa que se retomó después. La hoja dice cuáles no entran. | **Decisión nuestra.** |

## Fases y ventana fértil (`phaseAt`, `phaseFor`)

| Regla | Valor | Por qué | Respaldo |
|---|---|---|---|
| Fase lútea (`LUTEAL_DAYS`) | 13 días | Media de 12,4 días, entre 7 y 17, en más de 600.000 ciclos [9]; 11,7 en otra cohorte [13]. | 13 es **decisión nuestra**: entre esas medias y los 14 de costumbre. |
| Ventana fértil | De 5 días antes a 1 después de la ovulación estimada | Los días fértiles son los 5 previos y el de la ovulación [10]. | El día de más es margen nuestro. |
| Advertencia | Siempre que se muestra la ventana, junto a la etiqueta en Hoy y bajo la leyenda en el calendario: es una estimación por calendario y no sirve para evitar un embarazo. | Las apps acertaron el día como mucho el 21 % de las veces [11]. La ventana es difícil de prever incluso con ciclos regulares [10]. | |
| Fase «ovulatoria» | El día estimado y uno a cada lado | Hace falta un nombre para esos días. | **Decisión nuestra**: no hay límites universales. |
| «Estimada» | En todas las fases menos la menstrual | La menstruación se anota; lo demás se deduce. Con ciclos regulares puede no haber ovulación [1]. | |
| Sin predicción (`phaseOn`, `MAX_CYCLE_DAY`) | Con un inicio anotado se dice «Fase menstrual» durante la regla y el día del ciclo, hasta el 45. Desde el 46, ni día ni fase, salvo que siga la regla. Con predicción, el límite solo vale en un retraso. | El día 1 es el primero de la regla [5]: contar desde él no es estimar. Los ciclos de hasta 45 días entran en lo esperable en los primeros años [2][4]; más allá, y sin otro ciclo con que comparar, es fácil que falte una regla por anotar. | Cortar en 45 es **decisión nuestra**. En pausa, y al volver hasta la próxima regla, no se dice. |
| Fuera de 21 a 35 días | Solo se nombra la menstruación | Contar hacia atrás deja de ser prudente. | **Decisión nuestra.** |

## Patrones (`src/lib/insights.ts`)

| Regla | Valor | Por qué | Respaldo |
|---|---|---|---|
| Sueño y dolor: datos mínimos | 30 días con los dos | Con 10 días y el umbral de antes, el 39 % de los datos al azar daba una relación (simulado). | **Decisión nuestra.** |
| Sueño y dolor: cuándo se afirma | El intervalo del 95 % de r (Fisher) no incluye el 0 y \|r\| ≥ 0,3. Sin «fuerte» ni «moderada». | Una relación mínima, aunque sea estable, no ayuda a nadie. Casi todos los estudios sobre sueño y regla son transversales [22]. Si no hay una relación clara, no se dice nada: que no la haya no ayuda a decidir. | El 0,3 es **decisión nuestra**. |
| Días seguidos | Valen por menos: `n / (1 + 2·Σ (1 − k/n)·aₖ·bₖ)`, con `k` de 1 a 14 días y `aₖ`, `bₖ` el parecido de cada registro consigo mismo `k` días después | Los datos diarios de una persona se parecen de un día a otro [23]. | Que hay que corregirlo, [23]. La fórmula es estadística general y **no hemos abierto una fuente que la respalde**; está comprobada con simulación. |
| Medicación | No sale en Patrones. Los días con cada una están en el informe. | El dolor medio de los días en que se toma no orienta, y compararlo con los demás haría parecer que empeora el dolor: se toma porque duele. Los antiinflamatorios alivian más que el placebo [21]. Los nombres que solo cambian en mayúsculas, acentos o espacios son el mismo. | **Decisión nuestra.** |

## Informe para la consulta (`src/lib/report.ts`)

| Regla | Valor | Por qué | Respaldo |
|---|---|---|---|
| Qué lleva | Por ciclo: inicio, duración, días de regla, días de sangrado abundante, peor dolor y días de sangrado fuera de la regla. Además, síntomas por intensidad y días con cada medicamento. Los síntomas que se llaman igual son uno: cada día cuenta una vez, con la intensidad mayor. Sin fases, patrones ni conclusiones. | ACOG aconseja llevar anotadas fechas, duración y tipo de sangrado [3]. | El resto de la lista es **decisión nuestra**. |
| Periodo | 3, 6 o 12 meses, o todo. Entran los ciclos que empiezan en él, enteros. | | **Decisión nuestra.** |
| Duración y media | Solo de los ciclos del periodo que cuentan en la app. Puede no coincidir con la de Ciclos, que mira todo el historial. | | **Decisión nuestra.** |
| Manchado pegado a la regla | El de justo antes o después va aparte, no como sangrado fuera de la regla. | Contarlo parecería un sangrado entre reglas en casi cada ciclo. | **Decisión nuestra.** |

## Guía (`src/screens/Guia.tsx`)

Los textos salen de la auditoría de diciembre de 2026 y de este archivo; si difieren, manda este. La guía dice cuándo se revisaron las fuentes y que no la ha revisado un profesional sanitario.

| Qué dice | Respaldo |
|---|---|
| Fases: la regla dura entre 2 y 7 días; la folicular es la que más cambia; la lútea, unos 12 días, entre 7 y 17 | [5][9] |
| Los ciclos varían una semana o más a lo largo del año | [12][13] |
| Ventana fértil: no sirve para evitar un embarazo. Si se busca y las reglas son irregulares, puede ayudar tener relaciones cada 2 o 3 días durante todo el ciclo | [10][11]; [6], que lo dice de las reglas irregulares: "It can help" |
| Prueba de embarazo: ya, y repetirla en unos días si sale negativa y la regla no llega | [6], igual que `lateNote` |
| Emergencia: varias a la vez de dolor de vientre brusco e intenso, mucho mareo o desmayo, náuseas y palidez (posible embarazo fuera del útero) | [28], que pide "a combination of". El dolor en la punta del hombro no está en esta lista, sino en la de llamar al médico o al 111: por eso va en «cuanto antes». |
| Emergencia: cualquiera de confusión o habla rara, piel o labios azulados, grises, pálidos o a manchas, erupción que no se borra con un vaso, dificultad para respirar o piel que se pela en zonas grandes (posible shock tóxico); quitarse el tampón o la copa y decirlo | [29], que dice "any of these symptoms" |
| El 112, y fuera de la Unión Europea el número de emergencias del país | [30]. Las fuentes de salud son británicas y dicen 999. |
| Cuanto antes: fiebre, escalofríos con dolor muscular, vómitos y diarrea o erupción con tampón o copa | [29], en su aviso urgente (no de emergencia): "any of these symptoms". **La fuente de EE. UU. es más estricta** [7]: con cualquier síntoma, quitarse el tampón o la copa y "call 911 or go to the hospital right away". Seguimos al NHS, que separa los dos niveles; que lo revise quien lea los textos. |
| Cuanto antes: sangrado con mareo o pulso acelerado; falta con sangrado raro y dolor de vientre o en la punta del hombro; dolor muy fuerte que no cede | [4]; [6][28], también sin prueba positiva; [6][27] |
| Pedir cita por sangrado abundante, dolor, sangrado entre reglas o tras las relaciones, o tras la menopausia | [6]; dolor, [6][27]. Entre reglas: "It's not usually serious, but always get it checked" |
| Pedir cita sin regla 3 meses, o sin la primera a los 15 años | [4][7] |
| Pedir cita con ciclos de menos de 21 días o más de 35 (45 en los primeros años) | [2][3][4] |

Los umbrales discrepan. Compresa empapada: cada hora según ACOG [3], cada 1 o 2 según el NHS [6]. Sin regla: 90 días [7], 3 faltas [6], 3 a 6 meses [3] o más de 180 días [1]. La guía usa el más prudente.

## Lo que se anota

| Dato | Escala | Respaldo |
|---|---|---|
| Dolor | 0 a 10, «el peor de hoy» | Válida para el dolor de regla [19][20]. |
| Sangrado | 4 niveles, «Ninguno», regla sin detallar o sin anotar, como diario | No se deducen mililitros: hasta las cartas pictóricas fallan bastante [24]. |
| Horas de sueño (`usualSleep`) | 0 a 24. Vacío, el primer toque en − o + pone la mediana de las noches anotadas en los últimos 30 días, a medias horas; sin ninguna, 8. Nada se anota hasta que se toca. | **Decisión nuestra**: es un punto de partida, no un consejo. |
| Síntomas, ánimo y energía | 1 a 3 y 1 a 5 | **Decisión nuestra.** No se suman ni se puntúan. |
| Expresión del pandito (`src/lib/mood.ts`) | Ánimo 1 o 2, o dolor de 7 o más: consuelo. Ánimo 3, tranquilo; 4 o 5, contento. Sin ánimo, la energía. | **Decisión nuestra**, también el 7. No valora la salud: solo acompaña. |

## Comprobar con simulación

`node scripts/simulacion.mjs` usa el código real de la app. Resultados con 4.000 mujeres simuladas por escenario:

| Escenario | Ciclos | Aciertos | Margen medio | Error medio | Aviso de retraso | «No puedo afinar» |
|---|---|---|---|---|---|---|
| Regular | 1 | 97 % | ±6,0 días | 2,1 días | 1 % | 0 % |
| Regular | 2 | 97 % | ±5,2 días | 1,8 días | 1 % | 1 % |
| Regular | 3 | 96 % | ±4,4 días | 1,7 días | 1 % | 1 % |
| Regular | 6 | 96 % | ±3,8 días | 1,6 días | 1 % | 1 % |
| Cohorte de Bull | 1 | 89 % | ±6,0 días | 2,8 días | 4 % | 0 % |
| Cohorte de Bull | 2 | 92 % | ±5,5 días | 2,5 días | 3 % | 7 % |
| Cohorte de Bull | 3 | 90 % | ±4,9 días | 2,5 días | 4 % | 6 % |
| Cohorte de Bull | 6 | 92 % | ±4,4 días | 2,3 días | 3 % | 8 % |
| Atípicos | 1 | 84 % | ±6,0 días | 3,7 días | 7 % | 0 % |
| Atípicos | 2 | 87 % | ±6,0 días | 3,5 días | 5 % | 12 % |
| Atípicos | 3 | 86 % | ±5,3 días | 3,1 días | 7 % | 11 % |
| Atípicos | 6 | 88 % | ±5,0 días | 3,0 días | 6 % | 13 % |
| Atípicos y olvidos | 1 | 83 % | ±6,0 días | 3,7 días | 8 % | 0 % |
| Atípicos y olvidos | 2 | 87 % | ±7,2 días | 4,6 días | 5 % | 20 % |
| Atípicos y olvidos | 3 | 86 % | ±5,6 días | 3,5 días | 6 % | 11 % |
| Atípicos y olvidos | 6 | 87 % | ±5,0 días | 3,0 días | 6 % | 11 % |

- **Sin fecha:** con un solo ciclo, de más de 45 días, no se estima hasta que se confirma. Pasa en el 1 % de la cohorte de Bull, el 2 % de los atípicos y el 6 % de atípicos y olvidos; esos casos no entran en las demás columnas. Con dos ciclos o más, menos del 1 %.
- **Sangrado fuera de la regla:** con las tasas de [13], si se anota como manchado no estropea ningún inicio (antes, al 68 % de las usuarias en 6 ciclos). Si se anota como leve, al 60 %: de ahí que el nivel «Manchado» importe.
- **Sueño y dolor sin relación alguna:** se afirma una entre el 0 % y el 7 % de las veces con 30, 60 y 120 días (1.000 repeticiones por caso). El peor caso son 60 días muy parecidos entre sí. El intervalo del 95 % apunta a un 5 %, pero **no lo garantiza**.
- **Supuestos:** ciclos normales con media de 28,7 a 29,3 días; 2,2 a 3,4 días de variación entre mujeres y 1,8 a 2,6 de variación propia de media. El 6 % de ciclos atípicos y el 5 % de reglas sin anotar los elegimos nosotros.
- **Coste de quitar los ciclos largos:** el margen baja y se pierden unos pocos aciertos, porque a veces el ciclo largo era real.
- **Mediana y margen:** `√(1 + 1/n)` es el factor de la media; el de la mediana es algo mayor. Con 6 ciclos la diferencia no llega al 4 % y casi siempre se pierde al redondear.

## Límites

- **No es un anticonceptivo ni un diagnóstico.**
- **Adolescencia:** hasta 3 años tras la primera regla, los ciclos de hasta 45 días entran en lo esperable [2][4]. La app no pregunta la edad y usa 21 a 35.
- **Anticoncepción hormonal, embarazo, posparto, lactancia y perimenopausia:** las estimaciones pueden no valer. La app no lo detecta: hay que elegir «Ahora no estimar».
- **La versión publicada antes de existir las correcciones y las pausas** abre la misma base y la misma copia, pero no las aplica: vuelve a estimar. Si allí se guarda un día corregido, pierde su corrección. **Las copias hechas en esa versión no llevan pausas**, y tampoco las correcciones que se hayan perdido allí: al importarlas aquí, las pausas de este dispositivo siguen, y un día importado solo sustituye lo que ya decía el de aquí, con su corrección, si se guardó más tarde; lo que uno de los dos no trae se toma del otro.
- **Un «no contar» cambiado en esa versión** puede conservar la marca `gap` de una respuesta anterior: si allí se pide contar el ciclo y luego no contarlo por otra razón, aquí parece que fue por una regla que faltaba, y al partirlo vuelve a contar. No se puede distinguir; se cambia en Ciclos tocando su fecha.
- **Una regla sin detallar que se guarda de nuevo en la versión publicada** pasa a ser «Leve»: allí no existe la marca. Los demás días la conservan.
- **Una regla recordada puede tener el inicio mal** por varios días, y con pocos ciclos eso mueve la estimación. El margen de partida (±6) absorbe parte; se corrige en Ciclos.
- **Un sangrado a mitad de ciclo anotado como leve** abre ciclo desde el día 11: la app no puede distinguirlo de una regla. Si deja un ciclo de menos de 21 días lo pregunta, y con 1 o 2 días de sangrado no mueve nada hasta saberlo o hasta que pasa una semana. Se puede corregir siempre.
- **Si la regla de verdad llega en los días 8 a 10** de un sangrado anterior, queda fuera y ese ciclo sale más largo. La siguiente vuelve a contar tras dos días sin sangrar. Se arregla con «Es mi regla».
- **Con pocos ciclos, un olvido puede pasar inadvertido.** Con 28 y 56 días se avisa y se pregunta, pero no se corrige solo. Si se olvida una de cada dos reglas (28, 56, 28, 56), la media sale 42 y no se avisa.
- **Una regla de verdad muy larga** entre ciclos (más de 1,5 veces la mediana) se trata como un posible olvido hasta que se confirma.
- **Repetir la pregunta cada día** aumenta las falsas relaciones entre sueño y dolor por encima de lo simulado, que mira una sola vez.
- **Las cohortes grandes son de usuarias de apps**, a menudo jóvenes y de países ricos.
- **Los textos sobre salud** debería leerlos una ginecóloga o matrona.

## Referencias

Los números son los de la auditoría de diciembre de 2026; faltan los que no usa ninguna regla. TC = texto completo abierto, leídos los pasajes relevantes. R = solo resumen. W = página web oficial.

- **[1]** Munro et al., FIGO. *The FIGO Ovulatory Disorders Classification System*. 2022. [10.1093/humrep/deac180](https://doi.org/10.1093/humrep/deac180). TC. "the normal frequency of menses is 24–38 days"
- **[2]** Teede et al. *2023 International Evidence-based Guideline… PCOS*. 2023. [10.1210/clinem/dgad463](https://doi.org/10.1210/clinem/dgad463). TC. "1 to <3 years post menarche: <21 or >45 days"; después, "<21 or >35". Es recomendación de consenso.
- **[3]** ACOG. [Abnormal Uterine Bleeding](https://www.acog.org/womens-health/faqs/abnormal-uterine-bleeding) y [Heavy Menstrual Bleeding](https://www.acog.org/womens-health/faqs/heavy-menstrual-bleeding). W. "typically between 21 and 35 days"
- **[4]** ACOG. [Your First Period](https://www.acog.org/womens-health/faqs/your-first-period). W. "cycles that are 21 to 45 days are also normal"
- **[5]** NHS. [Periods](https://www.nhs.uk/conditions/periods/) y [Fertility in the menstrual cycle](https://www.nhs.uk/conditions/periods/fertility-in-the-menstrual-cycle/). 2023 (revisión vencida en enero de 2026). W. "The first day of a woman's period is day 1"
- **[6]** NHS. W: [Heavy periods](https://www.nhs.uk/conditions/heavy-periods/) (2024), [Period pain](https://www.nhs.uk/symptoms/period-pain/) (2026), [Missed or late periods](https://www.nhs.uk/symptoms/missed-or-late-periods/) (2026), [Irregular periods](https://www.nhs.uk/conditions/irregular-periods/) (2026), [Bleeding between periods](https://www.nhs.uk/symptoms/vaginal-bleeding-between-periods-or-after-sex/), [Post-menopausal bleeding](https://www.nhs.uk/symptoms/post-menopausal-bleeding/), [Pregnancy test](https://www.nhs.uk/pregnancy/trying-for-a-baby/doing-a-pregnancy-test/). El consejo de "every 2 or 3 days" está en Irregular periods.
- **[7]** Office on Women's Health (EE. UU.). [Your menstrual cycle](https://womenshealth.gov/menstrual-cycle/your-menstrual-cycle). W. "if you don't have a period for 90 days… talk to your doctor". Sobre el shock tóxico: "call 911 or go to the hospital right away"
- **[8]** NHS. [Irregular periods](https://www.nhs.uk/conditions/irregular-periods/) y [Menopause symptoms](https://www.nhs.uk/conditions/menopause/symptoms/). W. "The combined pill causes monthly bleeds like a period"
- **[9]** Bull et al. *Real-world menstrual cycle characteristics of more than 600,000 menstrual cycles*. 2019. [10.1038/s41746-019-0152-7](https://doi.org/10.1038/s41746-019-0152-7). TC. "mean luteal phase length was 12.4 days (95% CI: 7–17)". Usuarias de una app comercial; solo ciclos con ovulación detectada.
- **[10]** Wilcox, Dunson, Baird. *The timing of the "fertile window"*. BMJ 2000. [10.1136/bmj.321.7271.1259](https://doi.org/10.1136/bmj.321.7271.1259). TC. 213 mujeres, 696 ciclos. "can be highly unpredictable, even if their cycles are usually regular"
- **[11]** Johnson, Marriott, Zinaman. *Can apps and calendar methods predict ovulation with accuracy?* 2018. [10.1080/03007995.2018.1475348](https://doi.org/10.1080/03007995.2018.1475348). R. 949 mujeres. "no better than 21% by the apps"
- **[12]** Malliou-Becher et al. *Variations in ovulation time and menstrual cycle characteristics*. 2026. [10.1093/humrep/deag057](https://doi.org/10.1093/humrep/deag057). R. 1.051 mujeres. "In 62.4% of women, cycle lengths varied by 1 week or more"
- **[13]** Najmabadi et al. *Menstrual bleeding, cycle length, and follicular and luteal phase lengths*. 2020. [10.1111/ppe.12644](https://doi.org/10.1111/ppe.12644). TC. 581 mujeres, 3.324 ciclos; ovulación estimada por moco cervical.
- **[14]** Dasharathy et al. *Menstrual bleeding patterns among regularly menstruating women*. 2012. [10.1093/aje/kwr356](https://doi.org/10.1093/aje/kwr356). TC. "13 episodes of midcycle bleeding (2.8% of cycles)"
- **[15]** Li et al. *Characterizing physiological and symptomatic variation in menstrual cycles*. 2020. [10.1038/s41746-020-0269-8](https://doi.org/10.1038/s41746-020-0269-8). TC. "unbroken by no more than 1 day on which only spotting or no bleeding occurred"
- **[16]** Li et al. *A predictive model for next cycle start date*. 2021. [10.1093/jamia/ocab182](https://doi.org/10.1093/jamia/ocab182). TC.
- **[17]** Mortimer et al. *Variability of menstrual cycles by age, PCOS…* (Apple Women's Health Study). 2026. [10.1016/j.ajog.2025.11.031](https://doi.org/10.1016/j.ajog.2025.11.031). TC. "Cycles <10/>90 days were excluded"
- **[18]** Broad, Biswakarma, Harper. *A survey of women's experiences of using period tracker applications*. 2022. [10.1177/17455057221095246](https://doi.org/10.1177/17455057221095246). TC. Encuesta de 330 mujeres.
- **[19]** de Arruda et al. *Numerical rating scale for dysmenorrhea-related pain*. 2022. [10.1080/09513590.2022.2099831](https://doi.org/10.1080/09513590.2022.2099831). R.
- **[20]** Larroy. *Comparing visual-analog and numeric scales for assessing menstrual pain*. 2002. [10.1080/08964280209596043](https://doi.org/10.1080/08964280209596043). R.
- **[21]** Marjoribanks et al., Cochrane. *NSAIDs for dysmenorrhoea*. 2015. [10.1002/14651858.CD001751.pub3](https://doi.org/10.1002/14651858.CD001751.pub3). R. 80 ensayos.
- **[22]** Jeon, Baek. *Menstrual disturbances and its association with sleep disturbances: a systematic review*. 2023. [10.1186/s12905-023-02629-0](https://doi.org/10.1186/s12905-023-02629-0). TC.
- **[23]** Tang, Landes. *Some t-tests for N-of-1 trials with serial correlation*. 2020. [10.1371/journal.pone.0228077](https://doi.org/10.1371/journal.pone.0228077). TC. "N-of-1 data exhibit serial correlation"
- **[24]** Magnay et al. *Pictorial methods to assess heavy menstrual bleeding*. 2020. [10.1186/s12905-020-0887-y](https://doi.org/10.1186/s12905-020-0887-y). TC abierto; las cifras son del resumen.
- **[26]** Harlow et al. *Stages of Reproductive Aging Workshop + 10*. 2012. [10.3109/13697137.2011.650656](https://doi.org/10.3109/13697137.2011.650656). TC.
- **[27]** NICE NG73. [Endometriosis: recomendaciones](https://www.nice.org.uk/guidance/ng73/chapter/Recommendations). W. "period-related pain (dysmenorrhoea) affecting daily activities and quality of life"
- **[28]** NHS. [Ectopic pregnancy](https://www.nhs.uk/conditions/ectopic-pregnancy/). 2022. W. "a combination of: a sharp, sudden and intense pain in your tummy; feeling very dizzy or fainting; feeling sick; looking very pale"
- **[29]** NHS. [Toxic shock syndrome](https://www.nhs.uk/conditions/toxic-shock-syndrome/). 2023. W. "a rare but life-threatening condition". Los avisos citados son los de adultos.
- **[30]** Comisión Europea. [112](https://digital-strategy.ec.europa.eu/en/policies/112). W. "available everywhere in the EU, free of charge"
