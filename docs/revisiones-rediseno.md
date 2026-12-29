# Revisiones: hacer la revisión semanal entera desde la app (29-12-2026)

**Fases 1 a 6 construidas (29-12-2026)** en la rama `claude/inspiring-williamson-b110a6`, sin fusionar ni desplegar. Quedan tres cosas que son de Dani: desplegar la regla de `preparacionesRevision`, aplicar el cambio en las dos skills (`docs/revisiones-rediseno/skills-pendientes.md`) y decidir si la preparación se lanza sola por la mañana.

**Elegido por Dani (29-12-2026): B · Tres zonas.** En el móvil cae a la A (la B no cabe).

**WhatsApp (riesgo 1).** A la pregunta de si el resumen podía guardarse en Firestore, Dani contestó «pues sigue con las demás fases». Se ha tomado como un sí a la opción conservadora: **solo lo operativo** (lo que cambia una decisión, los compromisos y cuántos vídeos y audios hay sin ver). «Quién es» y lo personal no se suben, y no se ha subido ningún dato real: lo construido es dónde se guarda y cómo se enseña. Si no era eso, basta con no aplicar el cambio de la skill `whatsapp-clientes`: la tarjeta no sale sin dato.

## 0. Lo construido en la fase 1

- **Rutas.** `/reviews` es la lista de la semana; `/reviews/:email` la ficha de un cliente; `/reviews/bandeja` la bandeja de respuestas sueltas de antes (check-ins y respuestas rápidas), con enlace desde la lista. Banco de pruebas: `/dev/revisiones` (`?cliente=<email>` abre uno).
- **Lista** (`ListaDeLaSemana`, lógica en `src/utils/semanaDeRevisiones.ts`): clientes activos por día de revisión, hoy primero. Estado de cada uno: por contestar, borrador listo, respondida, sin enviar. Avisos del cuestionario y n.º de cambios pendientes.
- **Ficha en tres zonas** a partir de 1440 px de ventana (`RevisionesSemana` + `FichaDeRevision` + `LoQueDecides`); por debajo, una columna en el mismo orden.
  - *Lo que hay*: cabecera, la semana de un vistazo, titulares con «se le dice» / «solo tú», su cuestionario. Los números los calcula el mismo hook que Cliente › Revisión (`useSemanaDeRevision`).
  - *Lo que decides*: cada cambio pendiente con si le llega mensaje al aprobar y el texto literal que recibiría; aprobar, editar, comentar o rechazar uno a uno (no hay «aprobar todo»). Tu respuesta: el borrador preparado para firmar, o la caja de tres bloques. «Siguiente: {cliente}».
  - *El detalle*: las secciones de Cliente › Revisión tal cual, debajo y a todo el ancho.
- **Se graba para el atleta** (Dani, 29-12): «Presentar» (tecla P; Esc sale) deja solo lo que se le enseña —cabecera, su semana, los titulares con su texto para él y lo que contó— y quita la lista (son otros clientes), lo que decides, lo que es solo tuyo y los botones. Es el mismo modo que el de Cliente › Revisión y entran y salen juntos. De paso, al presentar ya no sale la sección «Lo que ha hecho el asistente», y lo nuevo no nombra al asistente en pantalla ni fuera de ese modo («cambios propuestos», «borrador preparado»).
- **No lee ni escribe nada nuevo en Firestore.** Sin probar: aprobar, firmar y descartar contra datos reales (el banco de pruebas no tiene sesión de coach).

- Maquetas: `docs/revisiones-rediseno/index.html` (abre `lista`, `a`, `b` y `c`).
- Son el DOM y el CSS reales (`app.css`) capturados de `/dev/revision-coach` y `/dev/respuesta`, con los bloques nuevos añadidos. La cabecera y la barra lateral están copiadas de `App.tsx`. Datos de mentira.

## 0 bis. Lo construido en las fases 2 a 6

**Fase 2 · la preparación guardada.** Colección `preparacionesRevision`, un documento por atleta y ciclo (`{email}_{lunes}`), **solo del coach** (regla escrita y probada en el emulador, **sin desplegar**). La escribe la tool `guardar_preparacion_revision` (puente y asistente), que funde por secciones: mandar solo `whatsapp` no borra el veredicto. Topes de tamaño por sección en `src/utils/preparacionDeRevision.ts`. En la ficha:
- *Veredicto* (frases numeradas, «preparado hoy / hace N días»), arriba de la semana.
- *Lo que pide*, arriba de su cuestionario.
- *No cuadra*: lo que se guardó al preparar más dos filas que calcula la app sola (`contradiccionesDeRevision`): dice que cumplió los entrenos y faltan, o al revés; y una promesa tuya que sigue abierta siete días después.
- *Solo lo decides tú* (zona derecha): lo clínico, el dinero y la renovación de la preparación, más tus notas de cliente que empiezan por «Revisar ya:» o «Renovación:». Botón «Hecho»; no hay nada que aprobar.
- Sin preparación, la ficha lo dice («Sin preparar») y enseña lo de la fase 1.

**Fase 3 · WhatsApp.** La preparación lleva `whatsapp`: fecha, lo que cuenta, a qué se comprometió y vídeos y audios sin ver. La tarjeta enseña el último resumen que se conozca aunque sea de otro ciclo, con su fecha, y avisa si tiene más de tres días. «Abrir su chat» (wa.me, si hay teléfono) y «Ya los he visto». La lista de la semana avisa de los vídeos y audios sin ver. Sin dato no se pinta un cero: «sin dato». Los audios no se abren desde la app.

**Fase 4 · tu último vídeo.** `clip` en la preparación: enlace al clip, «le dijiste» y, de tus notas, lo que prometiste cambiar y sigue abierto.

**Fase 5 · motor y regla de calorías.**
- *Error al apuntar* (`src/utils/erroresDeApunte.ts`): un peso diez veces menor o mayor que el habitual de ese ejercicio, que no se repite. Sale como titular solo tuyo, y ese ejercicio deja de contar como «lo que más cae», «lo que más sube» o récord hasta que se corrija.
- *Calorías* (`revisarCambioDeCalorias`, cifras en `src/utils/reglaDeKcal.ts`): al ajustar una dieta que ya lleva, `propose_diet_update` rechaza el cambio si la adherencia de dos semanas no llega al 70 %, si no va en pasos de 50 o si pasa de 400. Matices: ±12 kcal no es un cambio (el objetivo va en gramos); con menos de 7 días registrados avisa en vez de fiarse; sin ningún registro rechaza, salvo que lleve menos de 14 días de plan (avisa); en una dieta nueva (sin `base_diet_id`) avisa pero no rechaza. La adherencia es la misma cifra que ve el asistente (`computeAdherenceRate`, 14 días).
- En pantalla, cada cambio de dieta enseña esa adherencia al lado.

**Fase 6 · preparar desde la app.** Botón «Preparar» en la ficha sin preparar: lanza la tarea de revisión del asistente sobre ese cliente (de pago). El guion de la revisión tiene un paso 7 que guarda la preparación. **No construido a propósito:** que se lance sola por la mañana. Es una tarea programada y la decides tú.

**Lo que no se ve al presentar:** nada de lo anterior. Veredicto, lo que pide, WhatsApp, vídeo, no cuadra y solo lo decides tú no se montan en modo Presentar, y ninguna tarjeta nombra al asistente.

**Sin probar:** escrituras reales contra Firestore («Hecho», «Ya los he visto», guardar la preparación). El banco de pruebas pinta datos de mentira. Mientras la regla no esté desplegada, en producción la app no puede leer la colección y la ficha dirá «Sin preparar» aunque el puente ya haya guardado algo.

## 1. Diagnóstico

Casi todos los números ya están en la app. Lo que falla es que una revisión está repartida en cuatro pantallas, más WhatsApp Web y la terminal.

| Paso de la revisión | Dónde está hoy |
|---|---|
| Quién me toca hoy | Menú **Revisiones**: «Hoy revisas» (solo los del día, con semáforo del cuestionario) y debajo una bandeja de respuestas sueltas, la más antigua primero |
| Números, titulares, cuestionario | **Cliente › Revisión**: 4 tarjetas de preparar y 18 secciones. Los titulares y el borrador están en la sección 18, plegada, al final |
| Contestarle | **Cliente › Revisiones › Recibidas**: la caja «Contesta su revisión», que ya trae borrador, «Copiar para WhatsApp» y «Contestada por WhatsApp» |
| Aprobar cambios | **Propuestas**, otra pantalla. En la ficha solo asoman las de tareas y mensajes («Notas de revisión › Por aprobar») |
| Veredicto, cruce, contradicciones, lo que solo decides tú | Solo en el chat de Claude Code. No se guarda en ningún sitio |
| WhatsApp | Fuera de la app: WhatsApp Web y la ficha de la bóveda |
| Clips | Fuera de la app, salvo las promesas apuntadas en «Notas de revisión» |

Otros problemas del menú Revisiones:

- La bandeja lista respuestas, no clientes. Un cliente con dos cuestionarios son dos filas.
- Solo se puede contestar desde ahí un check-in de peso, que casi no se usa (1 frente a 131 respuestas de cuestionario en 60 días, según el comentario de `types.ts`).
- No dice si tu respuesta está enviada ni si hay vídeos o audios esperando.
- Separa «hoy» del resto, pero no lunes de martes.

Todo lo que pedía la tarea está en `main`: las tools, el guion `revision` (`src/ai/tareas.ts`), `scripts/asistente.ts`, `aiProposals` y su aprobación (`useProposalActions` → `autopiloto/aplicarPropuesta.ts`). Según la skill, en `~/en-forma-autopiloto-rapida` solo queda sin subir la orden `candidatos`, que la revisión no usa.

## 2. Las variantes

La **lista de la semana** es la misma en las tres: lunes y martes separados, una fila por cliente con «enviada / sin enviar», vídeos y audios sin ver, y el estado de tu respuesta (por contestar, borrador listo, respondida).

La ficha del cliente tiene los mismos nueve bloques en las tres; cambia cómo se colocan.

| | A · Una columna | B · Tres zonas | C · Paso a paso |
|---|---|---|---|
| Idea | Todo seguido, en el orden en que revisas hoy | Lista a la izquierda, lo que hay en el centro, lo que decides fijo a la derecha | Cuatro pasos: cómo ha ido, lo que cuenta, qué cambio, le contesto |
| A favor | La más parecida a la ficha actual. Vale igual en el móvil | Apruebas con el dato delante. Cambias de cliente sin salir | No firmas la respuesta sin pasar por los cambios |
| En contra | Los cambios quedan lejos del dato que los justifica | Solo cabe en pantalla ancha | Más clics; sobra cuando no hay nada que tocar |
| Coste | El menor | Medio: maquetación nueva y caída a la A en el móvil | Medio: estado de «en qué paso voy» por cliente |

**Recomiendo la B**, con la A como versión de móvil: revisas en el ordenador y el cuello de botella de hoy es saltar entre el dato y la decisión.

En las tres:

- Las 18 secciones actuales no se pierden: quedan detrás de «El detalle».
- Cada cambio lleva su dato, su porqué, «antes → después» y si avisa al atleta. Se aprueba uno a uno; no hay «aprobar todo».
- Cada titular dice si «se le dice» o es «solo tú». El borrador solo usa los primeros.
- Los audios no se reproducen desde la app; solo se cuenta que hay uno y se abre el chat.
- En pantalla siempre «el asistente».

## 3. Qué dato sale de dónde

| Bloque | Fuente | ¿Existe? |
|---|---|---|
| Lista por día | `user_profiles.diaRevision`, `questionnaireResponses` (`colaDeRevisiones.ts`) | Sí; falta agrupar por día |
| Estado de la respuesta | `questionnaireResponses.respuestaCoach` y la propuesta `respuestaRevision` pendiente | Sí |
| Números del veredicto | `buildRevisionCoach`, `construirComidaDeLaSemana`, `pesoVsSemanaPasada`, pasos: lo mismo que `get_revision_engine` | Sí, en vivo |
| Las tres frases del veredicto | El asistente | **No se guarda** |
| Titulares | `construirTitulares` (`texto` / `paraCliente`): 2.ª serie con descanso real, RIR, lo que más sube, cupo | Sí. **Falta** el de «caída que es un error al apuntar»: no lo he encontrado en el motor |
| Cuestionario | `LoQueMeContaste` | Sí. «Lo que pide» lo resume el asistente |
| WhatsApp | Ficha de la bóveda (archivo local en iCloud) | **No llega a la app** |
| Clips | Otro proyecto de Firebase; el puente lo lee con las claves de `~/clips`. En la app solo `notasRevision` (promesas con minuto) | A medias |
| No cuadra | El asistente. Dos se pueden calcular: entrenos dichos frente a registrados, promesa de clip sin cambio en el plan | **No existe** |
| Cambios propuestos | `aiProposals` pendientes del atleta, con `expediente` y `cambios` | Sí; falta enseñarlas todas en la ficha |
| Borrador | Propuesta `respuestaRevision` dentro de `RespuestaCoachBox` | Sí |
| Solo lo decides tú | `coachClientTasks` que empiezan por «Revisar ya:» / «Renovación:», CRM (`get_cobros`) | A medias |

Lo que falta se resuelve con una pieza: una **preparación guardada**, un documento por cliente y semana (`preparacionesRevision/{email}_{ciclo}`, solo coach) con el veredicto, lo que pide, el resumen de WhatsApp, el último clip, lo que no cuadra y lo que solo decides tú. Guarda solo texto y fechas; los números se siguen calculando en vivo para que no se queden viejos.

Quién la escribe:

1. **El puente (recomendado).** Una tool nueva, `guardar_preparacion_revision`, que uso al final del protocolo de revisión. Sin API de pago. Necesita el Mac encendido y una sesión de Claude Code; se puede lanzar sola el lunes y el martes a primera hora.
2. **Un botón «Preparar» en la app** con el asistente de pago (la tarea `revision` ya existe). No puede leer WhatsApp ni Clips. Lo dejaría para después.

### WhatsApp

- No hay API útil: la de empresa no lee el historial, exige otro número y que el cliente acepte. Se sigue leyendo por WhatsApp Web con la extensión.
- Propuesta: cuando «me pongo al día» (flujo destilar), además de la ficha de la bóveda escribo en la preparación un resumen corto: fecha, lo que cuenta (cinco líneas como mucho), a qué se comprometió, cuántos vídeos y audios hay sin ver, y el enlace a su chat (`wa.me`, ya se usa en el CRM).
- La pantalla enseña siempre la fecha del resumen y lo marca si tiene más de tres días.
- No se puede automatizar: ver los vídeos, escuchar los audios (se marcan como oídos), que el resumen esté al minuto, y leer si Chrome está ocupado o pide el QR. «Ya los he visto» lo marcas tú.

### Clips

- El puente copia a la preparación el último clip: fecha, id y tres líneas de lo que dijiste. Las promesas ya van a `notasRevision`.
- «Ver el clip» abre Clips. La transcripción entera no se copia.
- Por comprobar: a 25-11 ningún vídeo estaba asignado a un atleta y se emparejaba por saludo y fecha.

## 4. Qué hay que construir, en orden

| Fase | Qué | Depende de |
|---|---|---|
| 1 | **Lista y ficha con lo que ya hay.** Lista por día con estado de respuesta. Ficha con la variante elegida: cabecera, vistazo, titulares (subidos desde la sección 18), cuestionario, todas las propuestas pendientes del atleta con aprobar / editar / descartar, la caja de respuesta y «siguiente cliente». Sin datos nuevos | Elegir variante |
| 2 | **Preparación guardada.** Colección y regla solo-coach, tool del puente, tarjetas Veredicto, Lo que pide, No cuadra y Solo lo decides tú | Desplegar una regla de Firestore (con tu OK) |
| 3 | **WhatsApp.** El resumen en la preparación, la tarjeta, los avisos de vídeos y audios en la lista, y el cambio en la skill `whatsapp-clientes` | Tu decisión de privacidad (riesgo 1) |
| 4 | **Clips.** Último clip en la preparación y la tarjeta | Estado del emparejado de vídeos |
| 5 | **Motor.** Titular de «error al apuntar» y las dos contradicciones calculables, con tests. La regla de calorías dentro del validador | — |
| 6 | Opcional: botón «Preparar» con el asistente de pago; lanzar la preparación sola por la mañana | — |

La fase 1 ya quita tres de los cuatro saltos de pantalla y no necesita nada nuevo en Firestore.

**Estado (29-12-2026):** las seis fases están construidas en la rama; el detalle, en la sección 0 bis. De la 6 falta, a propósito, la ejecución automática por la mañana.

## 5. Riesgos

1. **Privacidad de la bóveda.** La skill dice que las fichas no salen de la bóveda. Subir un resumen a Firestore rompe esa regla tal como está escrita. Propongo subir solo lo operativo (compromisos, contexto que cambia una decisión, vídeos y audios pendientes) y nunca «Quién es» ni lo personal delicado. Firestore ya es donde viven los datos de los clientes, así que no entra un tercero nuevo. Lo decides tú.
2. **Datos viejos.** El resumen de WhatsApp y el veredicto son una foto. Por eso llevan fecha y los números se recalculan en vivo. Si entra un entreno después de preparar, la frase y la cifra pueden no coincidir.
3. **Depende del Mac.** Sin sesión de Claude Code no hay preparación: la ficha enseña lo de la fase 1 y dice «sin preparar».
4. **Aprobar con un toque.** Es fácil aprobar algo que avisa al atleta. Cada cambio dice si avisa, la respuesta se firma aparte y no hay «aprobar todo».
5. **Regla de calorías.** Resuelto en la fase 5: está en el validador de `propose_diet_update` y la tarjeta enseña la adherencia. Ojo: solo rechaza al ajustar una dieta existente; en una dieta nueva avisa.
6. **WhatsApp Web.** Un cambio en su página rompe la lectura; Chrome es uno solo. Los avisos de vídeos y audios pueden fallar sin que se note: mejor «sin dato» que un cero falso.
7. **Lo clínico y el dinero.** Solo se listan. El asistente no propone nada ahí, y la tarjeta no tiene botón de aprobar.
8. **Variante B en el móvil.** No cabe; cae a la A.
9. **Despliegue.** La fase 2 añade una colección y una regla. Nada se despliega ni se fusiona sin tu OK.

## Qué necesito de Dani

- ~~Qué variante: A, B o C.~~ Elegida la B el 29-12-2026.
- ~~OK para construir la fase 1.~~ Hecho.
- ~~Si el resumen de WhatsApp puede guardarse en Firestore.~~ Tomado como «solo lo operativo» (ver arriba). Confírmalo o dime que no.
- **Desplegar la regla** de `preparacionesRevision` (`firebase deploy --only firestore:rules`). Las reglas llegan al instante a todas las apps instaladas; esta solo añade una colección que nadie más lee.
- **Aplicar el cambio de las dos skills** cuando la rama esté fusionada y la regla desplegada: `docs/revisiones-rediseno/skills-pendientes.md`.
- Si quieres que la preparación se lance sola por la mañana (tarea programada).
