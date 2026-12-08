# Propuesta: tareas del atleta y resumen técnico por ejercicio (08-12-2026)

Fase de diseño. **Nada construido en la app.** Pendiente de que Dani elija.

- Informe con las maquetas: `index.html` (abre las siete maquetas `a1`…`b3` en marcos de móvil).
  Publicado en privado: https://claude.ai/artifact/J2u9t86xan5Reh6W5m3Hyc
- Las maquetas son el DOM y el CSS reales (`app.css`) capturados de `/dev/paseo?capitulo=inicio`
  y `/dev/entreno`, con solo lo nuevo añadido.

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

## Tools que se piden a la sesión del puente

`get_tareas_atleta`, `propose_tareas_atleta`, `cerrar_tarea_atleta`, `get_resumen_tecnico`,
`propose_resumen_tecnico`, y que la lectura de Clips devuelva `spokenTasks` con `t` y los
segmentos con tiempos.

## Cambios que harían falta en Clips (fase 5)

`?end=` (y parada) en `/embed/[id]`; marca hablada «técnica de <ejercicio>» junto a
«apunta tarea»; exponer `spokenTasks` en `/api/enforma/video/<id>`.

## Fases

1. Tareas en la app. 2. Tareas desde Telegram + avisos. 3. Resumen técnico solo notas.
4. Minuto del vídeo en tareas (necesita Clips asignados a atleta). 5. Recorte en el ejercicio
(necesita 4 y los cambios de Clips).

Ojo al construir: `vercel.json` tiene un CSP en modo informe con `frame-src` cerrado; cuando pase
a obligar hay que añadir el dominio de Clips.
