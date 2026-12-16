# Propuesta: tareas del atleta, resumen técnico por ejercicio y notas de revisión (08-12-2026)

Fase de diseño. **Nada construido en la app.**

**Elegido por Dani (14-12-2026): A1, B2 y N1.** Recorte: enlazar el tramo. Aviso la mañana del día: sí.
Marca hablada: Dani dice el ejercicio en alto. **Fase 1 (tareas en la app) con OK de Dani el 14-12-2026**;
las demás fases esperan su OK.

**Transcripción: en el Mac local (Dani, 14-12-2026).** Nada de API de pago para transcribir ni para
resumir el clip. Consecuencias: el minuto sigue siendo aproximado (trozos de ~20 s; el tramo empieza
5 s antes y Dani lo ajusta al confirmar); las notas y propuestas las saca el asistente leyendo esa
transcripción por el puente, no el resumen automático de Clips; y solo se procesan clips cuando el
Mac está encendido. Esto es trabajo de la sesión de Clips, no de la app.

- Informe con las maquetas: `index.html` (abre las maquetas `a1`…`b3` en marcos de móvil y `n1`…`n3` en marcos de escritorio).
  Publicado en privado: https://claude.ai/artifact/J2u9t86xan5Reh6W5m3Hyc
- Las maquetas son el DOM y el CSS reales (`app.css`) capturados de `/dev/paseo?capitulo=inicio`
  `/dev/entreno` y `/dev/revision-coach` (las N), con solo lo nuevo añadido.

## Estado de la construcción

- **Fase 1 (tareas en la app):** PR 105. Corregido el 14-12: «lo pedido» NO incluye lo que genera el
  plan con `createdBy: 'coach'` (revisiones, cuestionarios y fotos del bloque, días señalados con
  `linkTab`); eso sigue en «Tareas pendientes».
- **Fase 2 (tareas desde el asistente + avisos), OK de Dani el 14-12:** rama `claude/tareas-fase2`,
  montada sobre el PR 98 del puente (lo necesita: registro de tools y aviso al aprobar).
  - Tools: `get_tareas_atleta` y `propose_tareas_atleta` (`tareas` nuevas y `cerrar` = dar por
    hechas; propuesta `tareasAtleta`). No hay `cerrar_tarea_atleta` aparte: va dentro de la segunda.
    Retirar una tarea mal pedida = deshacer la propuesta.
  - Avisos (`tarea_revision`): al aprobar (puente y botón de la app), al crearla a mano en la ficha,
    y la mañana del día que vence (`api/recordatorio-tareas.ts`, cron 07:00 UTC, un aviso por atleta).
  - Sin desplegar: el cron nuevo, la regla de `tasks` de la fase 1 y el enrutado de `puente.sh`.

- **Fase 3 (notas de revisión), OK de Dani el 15-12:** rama `claude/tareas-fase3`, sobre la fase 2.
  - Colección `notasRevision` (solo coach) y tarjeta «Notas de revisión» en Cliente › Revisión,
    debajo de «Lo que pide decisión»: «Por aprobar» (propuestas `tareasAtleta` y `mensajeAtleta`
    pendientes de ese atleta), «Le pedí» (sus tareas, solo lectura), «Prometí cambiar» y «Para el
    próximo clip» (se marcan y se apuntan a mano). Lo cerrado sigue a la vista 14 días.
  - Tools: `get_notas_revision`, `add_nota_revision` y `cerrar_nota_revision`. Escriben directas
    (el atleta no las ve), como `add_coach_task`.
  - Sin desplegar: la regla de `notasRevision`. Hasta entonces la tarjeta no puede guardar.
  - Fuera de esta fase: pasar una nota a clave del resumen técnico (fase 4) y que se apunten solas
    al grabar el clip (fase 5).

- **Fase 4 (resumen técnico, solo notas), OK de Dani el 15-12:** rama `claude/tareas-fase4`, sobre la fase 3.
  - `exerciseNotes` gana `claves {id, texto, fecha}[]` y `fechaRevision` (opcionales); `observation`
    se sigue escribiendo con las claves unidas para los binarios viejos. Sin colección ni regla nueva.
  - Franja «Resumen técnico» bajo la cabecera del ejercicio (B2): 3 y «Ver todas (N)». Una nota
    vieja de texto libre sigue saliendo al pie; con claves, no se repite.
  - Tools: `get_resumen_tecnico` (lo que tiene + ejercicios de sus rutinas de estas semanas) y
    `propose_resumen_tecnico` (propuesta `resumenTecnico`; sustituye las del ejercicio; hasta 12
    claves de 90 caracteres; lista vacía = quitar). Al aprobar avisa al atleta. Se deshace.
  - Sale también en «Por aprobar» de Notas de revisión.
  - Fuera de esta fase: el recorte del vídeo (fase 6), editar las claves a mano en la app, pasar
    una nota de revisión a clave con un botón, y el historial de resúmenes anteriores (hoy solo
    queda la foto de «deshacer» de la propuesta).

- **Fase 5 (del clip a su sitio), OK de Dani el 15-12:** rama `claude/tareas-fase5`, sobre la fase 4.
  Solo el lado de En Forma; lo de Clips (asignar vídeo a atleta, bloques por ejercicio) es de su sesión.
  - Puente: `clips video <id> --tiempos` (la transcripción trozo a trozo con su minuto y segundo) y
    `guion clip <email> [idDelVídeo]` (el protocolo: cada cosa dicha va a `propose_tareas_atleta`,
    `add_nota_revision`, `propose_resumen_tecnico` o `cerrar_nota_revision`).
  - `propose_resumen_tecnico` acepta `clip {video_id, start, end}`; se guarda en la nota y aún no
    se enseña (fase 6).
  - Para Clips: `GET /api/atletas-activos?ejercicios=<email>` (mismo secreto) →
    `{ ejercicios: [{ exerciseId, nombre, dia }], total }`: los de sus rutinas de ±14 días. Va en la
    función que ya existía, no en `/api/clips/ejercicios`, por el tope de 12 funciones.
  - Sigue siendo el asistente quien lo dispara cuando Dani se lo pide: nada corre solo al subir un vídeo.

- **Fase 6 (el recorte en el ejercicio), OK de Dani el 15-12:** rama `claude/tareas-fase6`, sobre la fase 5.
  - En la franja, botón «Te lo explico en 48 s» (maqueta B2) cuando la nota guarda `clip`. Abre el
    reproductor de Clips ahí mismo (`/embed/<id>?t=<start>&end=<end>`); no se carga hasta pulsar.
    Debajo, el rango («9:30 – 10:18»).
  - La dirección de Clips va en `VITE_CLIPS_URL` (por defecto la de producción). El CSP en modo
    informe ya deja pasar ese marco.
  - **Falta en Clips:** que `/embed/[id]` pare en `end`. Probado el 15-12: arranca en `t`, pero
    sigue de largo. Y el vídeo tiene que ser público: uno privado sale como «Este vídeo es privado».

## Correcciones por ejercicio desde el clip (Dani, 14-12-2026)

Dani dirá en alto el ejercicio al cambiar («ahora sentadilla»). Eso sustituye a la marca «técnica de…».

- **En Forma → Clips:** ruta nueva tipo `GET /api/clips/ejercicios?email=` (mismo secreto que
  `atletas-activos`) con los ejercicios ACTUALES del atleta: `{ exerciseId, nombre, dia }` de sus
  rutinas en curso. Sin datos de salud; solo nombres de ejercicio.
- **En Clips:** al asignar el vídeo a un atleta se carga esa lista. La transcripción (Mac local) se
  parte en bloques por ejercicio: `{ exerciseId, start, end, correcciones[] }`. El nombre dicho se
  empareja contra la lista cerrada (y la lista sirve de vocabulario al transcribir). Dani confirma
  o cambia el ejercicio de cada bloque con un desplegable; lo que no casa queda «sin asignar».
- **De vuelta a En Forma:** cada bloque confirmado entra como `propose_resumen_tecnico` de ese
  ejercicio: sus correcciones como `claves` y `clip { videoId, start, end }` = el tramo del bloque.
  Con esto el recorte ya no necesita detección aparte.
- **Cambio al modelo:** `claves` deja de tener tope de 5; se guardan todas las del bloque con su
  fecha y B2 enseña 3 con «ver todas» (decidido por Dani, 14-12-2026). Una revisión nueva del mismo ejercicio sustituye a la anterior
  (la anterior queda en el historial de notas de revisión).

## Qué hay hoy (comprobado en el código)

- `tasks` existe (`src/db/tasks.ts`, `TaskItem`). El coach crea desde `TaskManagerPanel`. El atleta
  las ve en `PendingTasksPanel` (9.ª tarjeta de Inicio) pero **no puede marcarlas**: la fila solo
  navega. Ningún código del atleta llama a `updateTask`. Las reglas sí le dejan editar y borrar
  cualquier campo de las suyas.
- `exerciseNotes` existe y `PieDeEjercicio` pinta «Nota de tu entrenador para ti», pero
  **nadie llama a `saveExerciseNote`**: no hay editor ni tool. Está vacía.
- Push: `notifications` + `api/avisar.ts` suena para cualquier aviso creado por el coach.
  `api/latido-diario.ts` corre a las 02:00 UTC: no sirve para un recordatorio de mañana.
- Clips (`~/clips`): `spokenTasks {id,text,t}` (t en segundos, inicio del segmento, ±20 s con la
  transcripción de Apple); `GET /api/enforma/tareas?email=`; `/embed/[id]` acepta solo `?t=`
  (sin `end`, sin `postMessage`, sin cabeceras que impidan el iframe); exportar mp4 lo hace el
  Mac de Dani con ffmpeg, un recorte por vídeo. No hay tramos por ejercicio ni marca hablada de
  ejercicio. No escribe en el Firestore de En Forma.
- El puente ya lee Clips: `scripts/asistente.ts clips <email>`.

## Recomendación

- **A1**: tarjeta propia «Te lo pedí en la revisión», la primera del Inicio, con casillas y botón
  del minuto. Sitio fijo: hoja «Lo que te he pedido» + Perfil › Revisión.
- **B2**: franja «Resumen técnico» siempre visible bajo la cabecera del ejercicio (máx. 3 claves)
  con el recorte a un toque.
- **N1**: tarjeta propia «Notas de revisión» en Cliente › Revisión, debajo de «Lo que pide decisión»
  (no sale al presentar): franja «Por aprobar» y tres columnas (Le pedí · Prometí cambiar · Para el
  próximo clip). N2 = un bloque más dentro de «Lo que pide decisión»; N3 = panel lateral como guion.
- **Recorte**: enlazar el tramo (`/embed/<id>?t=&end=`), no exportar clips.

## Datos

`tasks` (campos opcionales nuevos): `detalle`, `origen: 'clips'|'asistente'|'coach'`,
`fechaRevision`, `clip {videoId, t}`, `exerciseId`, `veces`, `vecesHechas`, `doneAt`,
`doneBy: 'atleta'|'coach'`.

`exerciseNotes`: `claves {id, texto, fecha}[]` (máx. 5, ≤ 90 caracteres),
`clip {videoId, start, end, fecha}`. Se sigue escribiendo `observation` (claves unidas) para los
binarios viejos.

Reglas: en `tasks`, `create`/`delete` solo coach; el atleta solo `update` con
`affectedKeys().hasOnly(['status','doneAt','doneBy','vecesHechas'])`. `exerciseNotes` sin cambios.
Sin índices nuevos.

## Notas de revisión (añadido a petición de Dani, briefing 05 del bot)

- «Le pedí» NO se guarda aparte: son las `tasks` del atleta (parte A) vistas desde el coach.
- «Prometí cambiar» y «Para el próximo clip»: colección nueva `notasRevision`, solo coach
  (`allow read, write: if isCoach()`): `athleteId` (email), `tipo: 'promesa'|'proximo'`, `texto`,
  `fecha`, `origen: 'clips'|'asistente'|'coach'`, `clip? {videoId, t}`, `exerciseId?`,
  `estado: 'abierta'|'hecha'|'descartada'`, `cerradaEn?`. Consulta por `athleteId` y orden en cliente.
- Lo que llega al atleta (tareas, mensajes) entra siempre como propuesta; lo privado se apunta directo.
- Una nota con `exerciseId` se puede pasar a clave del resumen técnico (parte B).
- «Próximo clip» se cierra al grabar el siguiente; lo no tratado sigue abierto.

## Tools que se piden a la sesión del puente

`get_tareas_atleta`, `propose_tareas_atleta`, `cerrar_tarea_atleta`, `get_resumen_tecnico`,
`propose_resumen_tecnico`, `get_notas_revision` (las tres listas de un atleta, abiertas por defecto),
`add_nota_revision` (nota privada «promesa» o «próximo»; sin aprobación porque el atleta no la ve),
`cerrar_nota_revision`, y que la lectura de Clips devuelva `spokenTasks` con `t` y los
segmentos con tiempos.

## Cambios que harían falta en Clips (fase 6)

`?end=` (y parada) en `/embed/[id]`; marca hablada «técnica de <ejercicio>» junto a
«apunta tarea»; exponer `spokenTasks` en `/api/enforma/video/<id>`.

## Fases

1. Tareas en la app. 2. Tareas desde Telegram + avisos. 3. Notas de revisión (a mano y por
Telegram). 4. Resumen técnico solo notas. 5. Del clip, solo: notas y propuestas con su minuto
(necesita Clips asignados a atleta). 6. Recorte en el ejercicio (necesita 5 y los cambios de Clips).

Ojo al construir: `vercel.json` tiene un CSP en modo informe con `frame-src` cerrado; cuando pase
a obligar hay que añadir el dominio de Clips.
