/* Resumen técnico por ejercicio (15-12-2026): las correcciones de Dani a un
   atleta en un ejercicio. El atleta las lee al entrenar, así que entran como
   PROPUESTA (`resumenTecnico`): nada le sale hasta que Dani la aprueba. */
import { createAiProposal, getExerciseNotesForAthlete, getExercises, getWorkoutAssignments, getWorkouts } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { hoyIsoLocal } from '../../utils/trainingWeek.js';
import { ejerciciosEnCurso, type EjercicioEnCurso } from '../../utils/ejerciciosEnCurso.js';
import { limpiarClave, MAX_CLAVES, resumenDeNota } from '../../utils/resumenTecnico.js';
import type { ResumenTecnicoProposalPayload } from '../../types.js';

const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Los ejercicios de sus rutinas en curso. */
async function ejerciciosDeAhora(email: string, hoy: string): Promise<EjercicioEnCurso[]> {
  const perfil = await findProfile(email);
  if (!perfil) return [];
  const [asignaciones, rutinas, ejercicios] = await Promise.all([getWorkoutAssignments({ uid: perfil.userId, email: perfil.email }), getWorkouts(), getExercises()]);
  return ejerciciosEnCurso(asignaciones, rutinas, ejercicios, hoy);
}

export async function getResumenTecnico(email: string): Promise<string> {
  const hoy = hoyIsoLocal();
  const [notas, ejercicios, enCurso] = await Promise.all([getExerciseNotesForAthlete(email), getExercises(), ejerciciosDeAhora(email, hoy)]);
  const deAhora = new Set(enCurso.map(e => e.exerciseId));
  const nombre = new Map(ejercicios.map(e => [e.id, e.name]));
  const conResumen = notas.flatMap(n => {
    const r = resumenDeNota(n);
    if (!r && !n.observation?.trim()) return [];
    return [{
      exercise_id: n.exerciseId, ejercicio: nombre.get(n.exerciseId) ?? n.exerciseId,
      ...(r ? { claves: r.claves.map(c => c.texto), revision: n.fechaRevision ?? null } : { nota_antigua: n.observation }),
      ...(deAhora.has(n.exerciseId) ? {} : { ya_no_lo_entrena: true }),
    }];
  });
  return toResult({
    hoy,
    resumenes: conResumen,
    ejercicios_de_ahora: enCurso.map(e => ({ exercise_id: e.exerciseId, ejercicio: e.nombre, dia: e.dia })),
    note: 'Las correcciones técnicas que el atleta ve bajo cada ejercicio al entrenar (3 y «ver todas»). «ejercicios_de_ahora» son los de sus rutinas de estas semanas: usa esos ids. Para dejarle o cambiar correcciones: propose_resumen_tecnico (sustituye las del ejercicio).',
  });
}

export interface EntradaDeResumen {
  exercise_id?: unknown; claves?: unknown; fecha_revision?: unknown;
  clip?: { video_id?: unknown; start?: unknown; end?: unknown };
}

export async function proposeResumenTecnico(email: string, entrada: EntradaDeResumen, rationale: string, chatId: string): Promise<string> {
  const issues: string[] = [];
  const hoy = hoyIsoLocal();
  const exerciseId = typeof entrada.exercise_id === 'string' ? entrada.exercise_id.trim() : '';
  const ejercicio = exerciseId ? (await getExercises()).find(e => e.id === exerciseId) : undefined;
  if (!exerciseId) issues.push('Falta «exercise_id».');
  else if (!ejercicio) issues.push(`No existe el ejercicio «${exerciseId}» (ids de get_resumen_tecnico o get_exercise_library).`);

  if (!Array.isArray(entrada.claves)) issues.push('Falta «claves»: la lista de correcciones (vacía para quitar el resumen).');
  const brutas = Array.isArray(entrada.claves) ? entrada.claves as unknown[] : [];
  if (brutas.length > MAX_CLAVES) issues.push(`Son ${brutas.length} correcciones: como mucho ${MAX_CLAVES}. Quédate con las que cambian el gesto.`);
  const claves: string[] = [];
  const vistas = new Set<string>();
  brutas.forEach((b, i) => {
    const r = limpiarClave(b);
    if ('error' in r) { issues.push(`Corrección ${i + 1}: ${r.error}.`); return; }
    const k = r.texto.toLowerCase();
    if (vistas.has(k)) { issues.push(`Corrección ${i + 1}: repetida.`); return; }
    vistas.add(k); claves.push(r.texto);
  });

  let fechaRevision = hoy;
  if (entrada.fecha_revision !== undefined && entrada.fecha_revision !== null && entrada.fecha_revision !== '') {
    const f = String(entrada.fecha_revision);
    if (!ES_FECHA.test(f) || Number.isNaN(Date.parse(f)) || f > hoy) issues.push('«fecha_revision» va como YYYY-MM-DD y no puede ser futura.');
    else fechaRevision = f;
  }
  let clip: ResumenTecnicoProposalPayload['clip'];
  if (entrada.clip) {
    const videoId = typeof entrada.clip.video_id === 'string' ? entrada.clip.video_id.trim() : '';
    const start = Number(entrada.clip.start), end = Number(entrada.clip.end);
    if (!videoId || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) issues.push('«clip» lleva video_id, start y end (segundos del vídeo, end mayor que start).');
    else clip = { videoId, start: Math.floor(start), end: Math.ceil(end) };
  }
  if (issues.length || !ejercicio) return toResult({ valid: false, issues, note: 'Corrige esto y vuelve a llamar a propose_resumen_tecnico.' });

  const actual = (await getExerciseNotesForAthlete(email)).find(n => n.exerciseId === exerciseId);
  const antes = resumenDeNota(actual)?.claves.map(c => c.texto) ?? [];
  if (claves.length === 0 && !actual) return toResult({ valid: false, issues: [`${ejercicio.name} no tiene resumen técnico que quitar.`] });
  if (claves.length > 0 && claves.join('|') === antes.join('|')) return toResult({ valid: false, issues: ['Son las mismas correcciones que ya tiene: no hay nada que cambiar.'] });

  const avisos: string[] = [];
  if (claves.length > 0 && !(await ejerciciosDeAhora(email, hoy)).some(e => e.exerciseId === exerciseId)) {
    avisos.push(`${ejercicio.name} no está en sus rutinas de estas semanas: no lo verá hasta que le toque. Díselo a Dani por si era otro ejercicio.`);
  }
  if (antes.length > 0 && claves.length > 0) avisos.push(`Sustituye las ${antes.length} que tenía; si alguna sigue valiendo, tiene que ir otra vez en la lista.`);

  const cambios = claves.length
    ? [...antes.filter(a => !claves.includes(a)).map(a => `Quita: ${a}`), ...claves.filter(c => !antes.includes(c)).map(c => `Nueva: ${c}`)]
    : antes.map(a => `Quita: ${a}`);
  const summary = claves.length
    ? `${ejercicio.name}: ${claves.length === 1 ? 'una corrección técnica' : `${claves.length} correcciones técnicas`}`
    : `${ejercicio.name}: quitar el resumen técnico`;
  const payload: ResumenTecnicoProposalPayload = { exerciseId, exerciseName: ejercicio.name, claves, fechaRevision, ...(clip && claves.length ? { clip } : {}) };
  const proposal = await createAiProposal({
    athleteId: email, kind: 'resumenTecnico', status: 'proposed', chatId, summary, rationale: rationale || '',
    payload, cambios, baseEntityId: exerciseId,
    ...(claves.length ? { paraAtleta: claves.join('\n') } : {}),
    createdAt: new Date().toISOString(),
  });
  return toResult({
    proposalCreated: true, proposalId: proposal.id, cambios, ...(avisos.length ? { avisos } : {}),
    note: claves.length
      ? 'Propuesta creada. Al aprobarla las ve bajo la cabecera de ese ejercicio al entrenar (las 3 primeras y «ver todas») y le llega un aviso. Se puede deshacer.'
      : 'Propuesta creada. Al aprobarla deja de ver correcciones en ese ejercicio. Se puede deshacer.',
  });
}
