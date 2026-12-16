/* Las tareas que Dani le pide al atleta en la revisión (14-12-2026).

   `get_tareas_atleta` las lee y `propose_tareas_atleta` propone pedirle nuevas
   o dar por hechas las que ya tiene. Lo que llega al atleta entra siempre como
   propuesta: nada aparece en su Inicio hasta que Dani la aprueba.

   El atleta las ve en «Te lo pedí en la revisión» (Inicio) y las marca él. */
import { createAiProposal, getExercises, getTasksForAthlete } from './datos.js';
import { toResult } from './comunes.js';
import { hoyIsoLocal } from '../../utils/trainingWeek.js';
import { esPedidaPorDani, tareasPedidas } from '../../utils/tareasDelAtleta.js';
import type { TareaPedida, TareasAtletaProposalPayload, TaskItem } from '../../types.js';

export const MAX_TAREAS_POR_PROPUESTA = 8;
export const MAX_TITULO = 90;
export const MAX_DETALLE = 160;
export const MAX_VECES = 14;
/** Cuántas hechas se devuelven: las últimas, para saber qué ha cumplido. */
const HECHAS_QUE_SE_ENSENAN = 15;

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const NOMBRA_AL_ASISTENTE = /\b(IA|inteligencia artificial|asistente)\b/i;

function paraElAsistente(t: TaskItem) {
  return {
    id: t.id, titulo: t.title,
    ...(t.detalle ? { detalle: t.detalle } : {}),
    ...(t.dueDate ? { fecha_tope: t.dueDate } : {}),
    ...(t.veces ? { veces: t.veces, lleva: t.vecesHechas ?? 0 } : {}),
    pedida: t.fechaRevision ?? t.createdAt.slice(0, 10),
    ...(t.origen ? { origen: t.origen } : {}),
    ...(t.exerciseId ? { exercise_id: t.exerciseId } : {}),
    ...(t.status === 'done' ? { hecha_el: t.doneAt?.slice(0, 10) ?? null, marcada_por: t.doneBy ?? null } : {}),
  };
}

export async function getTareasAtleta(email: string): Promise<string> {
  const hoy = hoyIsoLocal();
  const { pendientes, hechas } = tareasPedidas(await getTasksForAthlete(email), hoy);
  return toResult({
    hoy,
    pendientes: pendientes.map(t => ({ ...paraElAsistente(t), ...(t.dueDate && t.dueDate < hoy ? { vencida: true } : {}) })),
    hechas: hechas.slice(0, HECHAS_QUE_SE_ENSENAN).map(paraElAsistente),
    note: 'Solo lo que le pidió Dani (no los avisos automáticos de la app). Las marca el atleta en su Inicio; «marcada_por: coach» es que Dani la dio por hecha. Para pedirle más o dar una por hecha: propose_tareas_atleta.',
  });
}

export interface TareaDeEntrada {
  titulo?: unknown; detalle?: unknown; fecha_tope?: unknown; veces?: unknown; exercise_id?: unknown;
  clip?: { video_id?: unknown; t?: unknown };
}

export interface EntradaDeTareas {
  tareas?: unknown; cerrar?: unknown; fecha_revision?: unknown;
}

/** Valida UNA tarea nueva. Puro: `idsDeEjercicio` y `pendientes` vienen leídos. */
export function validarTarea(
  bruta: TareaDeEntrada, n: number, hoy: string, idsDeEjercicio: ReadonlySet<string>, titulosPendientes: ReadonlySet<string>,
): { tarea: TareaPedida } | { issues: string[] } {
  const issues: string[] = [];
  const titulo = typeof bruta?.titulo === 'string' ? bruta.titulo.replace(/\s+/g, ' ').trim() : '';
  const detalle = typeof bruta?.detalle === 'string' ? bruta.detalle.replace(/\s+/g, ' ').trim() : '';
  const de = `Tarea ${n}${titulo ? ` («${titulo.slice(0, 40)}»)` : ''}`;
  if (!titulo) issues.push(`${de}: falta «titulo».`);
  if (titulo.length > MAX_TITULO) issues.push(`${de}: el título pasa de ${MAX_TITULO} caracteres; lo demás va en «detalle».`);
  if (detalle.length > MAX_DETALLE) issues.push(`${de}: el detalle pasa de ${MAX_DETALLE} caracteres.`);
  if (NOMBRA_AL_ASISTENTE.test(`${titulo} ${detalle}`)) issues.push(`${de}: no puede mencionar al asistente ni a la IA: lo firma Dani.`);
  if (titulo && titulosPendientes.has(normal(titulo))) issues.push(`${de}: ya la tiene pendiente con ese mismo título.`);

  const tarea: TareaPedida = { title: titulo, ...(detalle ? { detalle } : {}) };
  if (bruta?.fecha_tope !== undefined && bruta.fecha_tope !== null && bruta.fecha_tope !== '') {
    const f = String(bruta.fecha_tope);
    if (!ES_FECHA.test(f) || Number.isNaN(Date.parse(f))) issues.push(`${de}: «fecha_tope» va como YYYY-MM-DD.`);
    else if (f < hoy) issues.push(`${de}: la fecha tope (${f}) ya pasó; hoy es ${hoy}.`);
    else tarea.dueDate = f;
  }
  if (bruta?.veces !== undefined && bruta.veces !== null) {
    const v = Number(bruta.veces);
    if (!Number.isInteger(v) || v < 1 || v > MAX_VECES) issues.push(`${de}: «veces» es un entero de 1 a ${MAX_VECES}.`);
    else if (v > 1) tarea.veces = v;
  }
  if (typeof bruta?.exercise_id === 'string' && bruta.exercise_id) {
    if (!idsDeEjercicio.has(bruta.exercise_id)) issues.push(`${de}: no existe el ejercicio «${bruta.exercise_id}» (ids de get_exercise_library).`);
    else tarea.exerciseId = bruta.exercise_id;
  }
  if (bruta?.clip) {
    const videoId = typeof bruta.clip.video_id === 'string' ? bruta.clip.video_id.trim() : '';
    const t = Number(bruta.clip.t);
    if (!videoId || !Number.isFinite(t) || t < 0) issues.push(`${de}: «clip» lleva video_id y t (segundo del vídeo, ≥ 0).`);
    else tarea.clip = { videoId, t: Math.floor(t) };
  }
  return issues.length ? { issues } : { tarea };
}

export async function proposeTareasAtleta(email: string, entrada: EntradaDeTareas, rationale: string, chatId: string): Promise<string> {
  const brutas = Array.isArray(entrada.tareas) ? entrada.tareas as TareaDeEntrada[] : [];
  const aCerrar = Array.isArray(entrada.cerrar) ? [...new Set((entrada.cerrar as unknown[]).filter((x): x is string => typeof x === 'string' && !!x))] : [];
  if (brutas.length === 0 && aCerrar.length === 0) {
    return toResult({ valid: false, issues: ['Falta «tareas» (las nuevas) o «cerrar» (ids de las que das por hechas).'] });
  }
  if (brutas.length > MAX_TAREAS_POR_PROPUESTA) {
    return toResult({ valid: false, issues: [`Son ${brutas.length} tareas: como mucho ${MAX_TAREAS_POR_PROPUESTA} de una vez. Más que eso no se hacen; quédate con las que importan.`] });
  }
  const hoy = hoyIsoLocal();
  const issues: string[] = [];
  let fechaRevision = hoy;
  if (entrada.fecha_revision !== undefined && entrada.fecha_revision !== null && entrada.fecha_revision !== '') {
    const f = String(entrada.fecha_revision);
    if (!ES_FECHA.test(f) || Number.isNaN(Date.parse(f)) || f > hoy) issues.push('«fecha_revision» va como YYYY-MM-DD y no puede ser futura.');
    else fechaRevision = f;
  }

  const suyas = (await getTasksForAthlete(email)).filter(esPedidaPorDani);
  const { pendientes } = tareasPedidas(suyas, hoy);
  const titulosPendientes = new Set(pendientes.map(t => normal(t.title)));
  const idsDeEjercicio = brutas.some(b => typeof b?.exercise_id === 'string' && b.exercise_id)
    ? new Set((await getExercises()).map(e => e.id)) : new Set<string>();

  const nuevas: TareaPedida[] = [];
  const vistos = new Set<string>();
  brutas.forEach((b, i) => {
    const r = validarTarea(b, i + 1, hoy, idsDeEjercicio, titulosPendientes);
    if ('issues' in r) { issues.push(...r.issues); return; }
    const clave = normal(r.tarea.title);
    if (vistos.has(clave)) { issues.push(`Tarea ${i + 1}: repetida en esta misma propuesta.`); return; }
    vistos.add(clave);
    nuevas.push(r.tarea);
  });

  const cerrar: TareasAtletaProposalPayload['cerrar'] = [];
  for (const id of aCerrar) {
    const t = suyas.find(x => x.id === id);
    if (!t) issues.push(`cerrar: no hay ninguna tarea «${id}» de este atleta (ids de get_tareas_atleta).`);
    else if (t.status === 'done') issues.push(`cerrar: «${t.title}» ya está hecha.`);
    else cerrar.push({ taskId: t.id, title: t.title });
  }
  if (issues.length) return toResult({ valid: false, issues, note: 'Corrige esto y vuelve a llamar a propose_tareas_atleta.' });

  const avisos: string[] = [];
  const total = pendientes.length - cerrar.length + nuevas.length;
  if (nuevas.length && total > 5) avisos.push(`Con estas tendría ${total} cosas pendientes a la vez: díselo a Dani por si quiere quitar alguna.`);
  if (nuevas.some(t => !t.dueDate)) avisos.push('Las que no llevan fecha tope no le avisan la mañana del día: solo salen en su Inicio.');

  const cambios = [
    ...nuevas.map(t => `Nueva: ${t.title}${t.veces ? ` (${t.veces} veces)` : ''}${t.dueDate ? ` · para el ${t.dueDate}` : ''}`),
    ...cerrar.map(c => `Pendiente → hecha: ${c.title}`),
  ];
  const partes = [
    nuevas.length ? `${nuevas.length === 1 ? 'Pedirle' : `Pedirle ${nuevas.length} cosas:`} ${nuevas.map(t => `«${t.title}»`).join(', ')}` : '',
    cerrar.length ? `dar por hecha${cerrar.length === 1 ? '' : 's'} ${cerrar.map(c => `«${c.title}»`).join(', ')}` : '',
  ].filter(Boolean).join(' y ');
  const summary = partes.length > 180 ? `${partes.slice(0, 177)}…` : partes.charAt(0).toUpperCase() + partes.slice(1);
  const payload: TareasAtletaProposalPayload = {
    nuevas, cerrar, fechaRevision, origen: nuevas.some(t => t.clip) ? 'clips' : 'asistente',
  };
  const proposal = await createAiProposal({
    athleteId: email, kind: 'tareasAtleta', status: 'proposed', chatId, summary, rationale: rationale || '',
    payload, cambios,
    ...(nuevas.length ? { paraAtleta: nuevas.map(t => (t.detalle ? `${t.title} — ${t.detalle}` : t.title)).join('\n') } : {}),
    createdAt: new Date().toISOString(),
  });
  return toResult({
    proposalCreated: true, proposalId: proposal.id, cambios, ...(avisos.length ? { avisos } : {}),
    note: nuevas.length
      ? 'Propuesta creada. Al aprobarla le salen en su Inicio («Te lo pedí en la revisión») y le llega un aviso; las que llevan fecha tope le avisan además la mañana de ese día. Se puede deshacer.'
      : 'Propuesta creada. Al aprobarla pasan a hechas en su Inicio. Se puede deshacer.',
  });
}
