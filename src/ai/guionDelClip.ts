/* El guion para sacar de un clip de revisión lo que Dani dijo (15-12-2026).

   No es una tarea del chat de la app (`TAREAS`): solo la usa el puente
   (`scripts/asistente.ts guion clip <email>`), porque los vídeos de Clips se
   leen desde el Mac de Dani. El asistente lee la transcripción con sus
   minutos y lo reparte en cuatro sitios; nada llega al atleta sin aprobar. */

export const ID_GUION_DEL_CLIP = 'clip';

export function guionDelClip(nombre: string, email: string, videoId?: string): string {
  const leer = videoId
    ? `Lee el vídeo con \`clips video ${videoId} --tiempos\`.`
    : `Busca su último vídeo con \`clips ${email}\` (si no sale ninguno, \`clips recientes\`: puede estar sin asignar; pregúntale a Dani cuál es antes de seguir) y léelo con \`clips video <id> --tiempos\`.`;
  return [
    `TAREA: sacar del clip de revisión de ${nombre} (${email}) lo que Dani dijo, y dejarlo en su sitio.`,
    leer,
    `Antes de proponer nada llama a get_notas_revision y a get_resumen_tecnico: te dicen qué tenía ya pedido, qué había prometido Dani, qué quería tratar en este clip y qué ejercicios entrena ahora (con su id).`,
    ``,
    `Reparte SOLO lo que Dani dice en el vídeo, con sus palabras. No añadas nada de tu cosecha. Cada cosa va a un sitio:`,
    `1. **Algo que tiene que hacer el atleta** («mándame un vídeo de lado», «pésate tres días») → UNA sola llamada a propose_tareas_atleta con todas, cada una con \`clip: { video_id, t }\` (t = segundo en que empieza a decirlo). Las que Dani marcó con «apunta tarea» vienen ya listadas arriba del vídeo: van seguro.`,
    `2. **Algo que Dani promete cambiar** («te cambio la sentadilla por prensa», «te subo los hidratos») → add_nota_revision con tipo «promesa» y su clip. No lo cambies tú: es su pendiente.`,
    `3. **Algo que Dani quiere mirar o preguntar la próxima vez** → add_nota_revision con tipo «proximo» y su clip.`,
    `4. **Correcciones técnicas de un ejercicio** (Dani dice el ejercicio en alto al cambiar: «ahora sentadilla») → una llamada a propose_resumen_tecnico por ejercicio, con sus correcciones en imperativo, lo más importante primero, y \`clip: { video_id, start, end }\` = el tramo en que habla de ese ejercicio. Empareja el nombre dicho con los «ejercicios_de_ahora»; si no casa con ninguno, no lo adivines: díselo a Dani.`,
    ``,
    `Después, de lo que había en «para_el_proximo_clip»: lo que Dani SÍ ha tratado en este vídeo, ciérralo con cerrar_nota_revision. Lo que no ha tratado se queda abierto.`,
    ``,
    `Los minutos son aproximados (trozos de unos 20 s): usa el inicio del trozo, sin afinar más.`,
    `Lo que no se oiga claro o pueda ser de otro atleta, no lo metas: apúntalo al final como duda.`,
    ``,
    `Entrega a Dani, en corto: qué has dejado por aprobar (tareas y correcciones por ejercicio), qué notas has apuntado, qué has cerrado y qué dudas quedan.`,
  ].join('\n');
}
