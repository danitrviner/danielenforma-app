/* Notas de revisión (15-12-2026): lo que Dani se apunta de una revisión y el
   atleta NO ve. Por eso no piden aprobación: se escriben directas, como
   `add_coach_task`. Lo que sí llega al atleta (tareas, mensajes) sigue yendo
   por propuesta (`propose_tareas_atleta`, `propose_mensaje_atleta`). */
import { createNotaRevision, getExercises, getNotasRevision, getTasksForAthlete, updateNotaRevision } from './datos.js';
import { toResult } from './comunes.js';
import { hoyIsoLocal } from '../../utils/trainingWeek.js';
import { columnasDeNotas, estadoDeTarea, limpiarTextoDeNota, nombreDeLista } from '../../utils/notasDeRevision.js';
import type { NotaRevision, TipoNotaRevision } from '../../types.js';

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS: readonly TipoNotaRevision[] = ['promesa', 'proximo'];

function paraElAsistente(n: NotaRevision) {
  return {
    id: n.id, texto: n.texto, fecha: n.fecha, origen: n.origen,
    ...(n.exerciseId ? { exercise_id: n.exerciseId } : {}),
    ...(n.clip ? { clip: { video_id: n.clip.videoId, t: n.clip.t } } : {}),
    ...(n.estado !== 'abierta' ? { estado: n.estado, cerrada_el: n.cerradaEn?.slice(0, 10) ?? null } : {}),
  };
}

export async function getNotasDeRevision(email: string): Promise<string> {
  const hoy = hoyIsoLocal();
  const [notas, tareas] = await Promise.all([getNotasRevision(email), getTasksForAthlete(email)]);
  const c = columnasDeNotas(notas, tareas, hoy);
  return toResult({
    hoy,
    le_pedi: c.pedi.map(t => ({ id: t.id, titulo: t.title, estado: estadoDeTarea(t).texto })),
    prometi_cambiar: c.promesas.map(paraElAsistente),
    para_el_proximo_clip: c.proximo.map(paraElAsistente),
    note: '«le_pedi» son sus tareas (las marca él; se gestionan con propose_tareas_atleta). Las otras dos listas son privadas de Dani: add_nota_revision para apuntar, cerrar_nota_revision para cerrar. Lo cerrado sale 14 días y luego desaparece.',
  });
}

export interface EntradaDeNota {
  tipo?: unknown; texto?: unknown; fecha?: unknown; exercise_id?: unknown; clip?: { video_id?: unknown; t?: unknown };
}

export async function addNotaRevision(email: string, entrada: EntradaDeNota): Promise<string> {
  const issues: string[] = [];
  const tipo = TIPOS.find(t => t === entrada.tipo);
  if (!tipo) issues.push('«tipo» es «promesa» (algo que Dani prometió cambiar) o «proximo» (algo para tratar en el próximo clip).');
  const limpio = limpiarTextoDeNota(entrada.texto);
  if ('error' in limpio) issues.push(limpio.error);

  const hoy = hoyIsoLocal();
  let fecha = hoy;
  if (entrada.fecha !== undefined && entrada.fecha !== null && entrada.fecha !== '') {
    const f = String(entrada.fecha);
    if (!ES_FECHA.test(f) || Number.isNaN(Date.parse(f)) || f > hoy) issues.push('«fecha» va como YYYY-MM-DD y no puede ser futura.');
    else fecha = f;
  }
  let exerciseId: string | undefined;
  if (typeof entrada.exercise_id === 'string' && entrada.exercise_id) {
    if (!(await getExercises()).some(e => e.id === entrada.exercise_id)) issues.push(`No existe el ejercicio «${entrada.exercise_id}» (ids de get_exercise_library).`);
    else exerciseId = entrada.exercise_id;
  }
  let clip: NotaRevision['clip'];
  if (entrada.clip) {
    const videoId = typeof entrada.clip.video_id === 'string' ? entrada.clip.video_id.trim() : '';
    const t = Number(entrada.clip.t);
    if (!videoId || !Number.isFinite(t) || t < 0) issues.push('«clip» lleva video_id y t (segundo del vídeo, ≥ 0).');
    else clip = { videoId, t: Math.floor(t) };
  }
  if (issues.length || !tipo || 'error' in limpio) return toResult({ creada: false, issues });

  const repetida = (await getNotasRevision(email)).find(n => n.tipo === tipo && n.estado === 'abierta' && normal(n.texto) === normal(limpio.texto));
  if (repetida) return toResult({ creada: false, note: `Ya está apuntada y abierta («${repetida.texto}»): no se duplica.` });

  const nota = await createNotaRevision({
    athleteId: email, tipo, texto: limpio.texto, fecha, origen: clip ? 'clips' : 'asistente', estado: 'abierta',
    createdAt: new Date().toISOString(),
    ...(exerciseId ? { exerciseId } : {}), ...(clip ? { clip } : {}),
  });
  return toResult({ creada: true, notaId: nota.id, lista: nombreDeLista(tipo), note: 'Apuntada en Cliente › Revisión › Notas de revisión. Solo la ve Dani.' });
}

export async function cerrarNotaRevision(email: string, notaId: string, descartar: boolean): Promise<string> {
  const nota = (await getNotasRevision(email)).find(n => n.id === notaId);
  if (!nota) return toResult({ ok: false, error: `No hay ninguna nota «${notaId}» de este atleta (ids de get_notas_revision).` });
  if (nota.estado !== 'abierta') return toResult({ ok: false, error: `«${nota.texto}» ya estaba ${nota.estado}.` });
  await updateNotaRevision(notaId, { estado: descartar ? 'descartada' : 'hecha', cerradaEn: new Date().toISOString() });
  return toResult({ ok: true, note: descartar ? `Descartada: «${nota.texto}». Deja de salir.` : `Hecha: «${nota.texto}». Sigue a la vista 14 días.` });
}
