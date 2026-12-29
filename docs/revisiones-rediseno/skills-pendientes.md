# Cambios pendientes en las skills (no aplicados)

No se han tocado `~/.claude/skills/coach-enforma` ni `~/.claude/skills/whatsapp-clientes`: otras sesiones las usan y la tool nueva no existe hasta que esta rama esté fusionada. Aplicar cuando la rama esté en `main` y la regla de `preparacionesRevision` desplegada.

## coach-enforma · Protocolo 1 (Revisión de un cliente)

Añadir como último paso:

> **Guardar la preparación.** Al terminar, `tool guardar_preparacion_revision` con `--escribir`:
> - `veredicto`: las frases del veredicto, tal cual se las he dicho a Dani (máx. 3).
> - `lo_que_pide`: lo que pide el atleta, con sus palabras (máx. 4).
> - `no_cuadra`: cada cosa que dice y no coincide con lo que hay en la app (`dice`, `hay`, y `nota` si hace falta decir de dónde sale). Las de entrenos cumplidos y promesas viejas las calcula la app: no repetirlas.
> - `solo_tu`: lo clínico, el dinero y la renovación (`tipo`: clinico, dinero, renovacion u otro). Se listan; no se propone nada sobre ellos.
> - `clip`: el último vídeo (`video_id`, `fecha`, `duracion_seg`) y `le_dijiste`: lo que Dani le dijo en él (máx. 3 frases).
>
> Es lo que Dani ve en Revisiones junto a los números. El atleta no lo ve nunca. Mandar solo una sección no borra las demás.

## whatsapp-clientes · 3. Destilar respuestas

Añadir al final del paso, después de escribir en la bóveda:

> **Subir el resumen operativo.** Para cada cliente destilado, `tool guardar_preparacion_revision` con `--escribir` y solo la sección `whatsapp`:
> - `fecha`: el día del último mensaje leído.
> - `cuenta`: lo que cambia una decisión de esta semana (viajes, horarios, molestias que él cuenta, dónde le cuesta cumplir). Máx. 5 frases.
> - `compromisos`: a qué se comprometió y cómo va (`texto`, `estado`).
> - `videos_sin_ver` y `audios_sin_oir`: cuántos hay sin abrir. Si no se han podido contar, **no mandar el campo** (la app dirá «sin dato»; un cero falso es peor).
>
> **No se sube nunca:** «Quién es», familia, trabajo, salud que no cambie el plan, dinero, ni nada que Dani no diría en voz alta delante del cliente. La ficha de la bóveda sigue siendo el sitio de eso. Los audios no se reproducen para contarlos.

La regla de la skill «las fichas no salen de la bóveda» pasa a ser: «las fichas no salen de la bóveda; a la app solo sube el resumen operativo de arriba».
