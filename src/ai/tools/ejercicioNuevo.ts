/* Un ejercicio nuevo en el catálogo del coach (20-12-2026, «NO PUEDO» de
   Malena). Lo mismo que el botón «Nuevo ejercicio» de la Biblioteca: el
   ejercicio es del coach (isCustom) y lo puede usar en cualquier rutina. Sale
   como propuesta: no existe hasta que Dani la aprueba. */
import { coachActual, createAiProposal, getExercises } from './datos.js';
import { toResult } from './comunes.js';
import { MUSCLE_LABELS, MUSCLE_ORDER } from '../../types.js';
import type { Exercise, MuscleGroup } from '../../types.js';

export interface EjercicioPropuesto {
  nombre?: unknown; grupo?: unknown; secundarios?: unknown; tipo?: unknown; material?: unknown;
  instrucciones?: unknown; video_url?: unknown; curva?: unknown; peso_corporal?: unknown; unilateral?: unknown;
}

const TIPOS: Exercise['type'][] = ['fuerza', 'cardio', 'estiramiento', 'pliometría'];
const CURVAS = ['estiramiento', 'acortamiento', 'campana'] as const;
const esGrupo = (x: unknown): x is MuscleGroup => typeof x === 'string' && (MUSCLE_ORDER as string[]).includes(x);
const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export async function proposeEjercicio(input: EjercicioPropuesto, rationale: string, chatId: string): Promise<string> {
  const issues: string[] = [];
  const nombre = typeof input.nombre === 'string' ? input.nombre.trim().replace(/\s+/g, ' ') : '';
  if (nombre.length < 3) issues.push('Falta «nombre» (como lo verá el atleta: «Press inclinado en máquina convergente»).');
  const tipo = (typeof input.tipo === 'string' ? input.tipo : 'fuerza') as Exercise['type'];
  if (!TIPOS.includes(tipo)) issues.push(`«tipo» debe ser uno de: ${TIPOS.join(', ')}.`);
  if (tipo === 'fuerza' && !esGrupo(input.grupo)) issues.push(`Un ejercicio de fuerza necesita «grupo», uno de: ${MUSCLE_ORDER.join(', ')}.`);
  else if (input.grupo !== undefined && !esGrupo(input.grupo)) issues.push(`«grupo» debe ser uno de: ${MUSCLE_ORDER.join(', ')}.`);
  const secundarios = Array.isArray(input.secundarios) ? input.secundarios : [];
  const malos = secundarios.filter(g => !esGrupo(g));
  if (malos.length) issues.push(`«secundarios» con grupos que no existen: ${malos.join(', ')}.`);
  const curva = typeof input.curva === 'string' ? input.curva : undefined;
  if (curva && !(CURVAS as readonly string[]).includes(curva)) issues.push(`«curva» debe ser una de: ${CURVAS.join(', ')}.`);
  const video = typeof input.video_url === 'string' ? input.video_url.trim() : '';
  if (video && !/^https:\/\//.test(video)) issues.push('«video_url» debe empezar por https://');
  if (issues.length) return toResult({ valid: false, issues });

  const catalogo = await getExercises();
  const clave = normal(nombre);
  const igual = catalogo.find(e => normal(e.name) === clave);
  if (igual) return toResult({ proposalCreated: false, yaExiste: true, ejercicio: { id: igual.id, nombre: igual.name, grupo: igual.muscleGroup ?? igual.primaryFocus }, note: 'Ya hay un ejercicio con ese nombre: úsalo con su id.' });
  const palabras = clave.split(' ').filter(w => w.length > 3);
  const parecidos = catalogo
    .filter(e => palabras.length > 0 && palabras.every(w => normal(e.name).includes(w)))
    .slice(0, 8).map(e => `${e.name} (${e.id})`);

  const grupo = esGrupo(input.grupo) ? input.grupo : undefined;
  const material = Array.isArray(input.material) ? input.material.filter((m): m is string => typeof m === 'string' && m.trim() !== '').map(m => m.trim()) : [];
  const instrucciones = typeof input.instrucciones === 'string' ? input.instrucciones.trim() : '';
  const coach = coachActual();
  const ejercicio: Omit<Exercise, 'id'> = {
    ownerId: coach.uid, name: nombre, isCustom: true, type: tipo,
    primaryFocus: grupo ? MUSCLE_LABELS[grupo] : tipo,
    ...(grupo ? { muscleGroup: grupo } : {}),
    ...(secundarios.length ? { secondaryMuscleGroups: [...new Set(secundarios as MuscleGroup[])].filter(g => g !== grupo) } : {}),
    ...(material.length ? { equipment: material } : {}),
    ...(instrucciones ? { instructions: instrucciones } : {}),
    ...(video ? { videoUrl: video } : {}),
    ...(curva ? { strengthCurve: curva as Exercise['strengthCurve'] } : {}),
    ...(input.peso_corporal === true ? { pesoCorporal: true } : {}),
    ...(input.unilateral === true ? { lateralidad: 'uni' as const } : input.unilateral === false ? { lateralidad: 'bi' as const } : {}),
  };
  const cambios = [
    `Ejercicio nuevo en tu Biblioteca: «${nombre}» · ${tipo}${grupo ? ` · ${MUSCLE_LABELS[grupo]}` : ''}`,
    ...(ejercicio.secondaryMuscleGroups?.length ? [`Secundarios: ${ejercicio.secondaryMuscleGroups.map(g => MUSCLE_LABELS[g]).join(', ')}`] : []),
    ...(material.length ? [`Material: ${material.join(', ')}`] : []),
    ...(instrucciones ? [`Instrucciones: ${instrucciones}`] : []),
    ...(video ? [`Vídeo: ${video}`] : []),
  ];
  const proposal = await createAiProposal({
    athleteId: coach.email, kind: 'ejercicio', status: 'proposed', chatId, summary: `Ejercicio nuevo: ${nombre}`,
    rationale: rationale || '', payload: { ejercicio }, cambios, createdAt: new Date().toISOString(),
  });
  return toResult({
    proposalCreated: true, proposalId: proposal.id, cambios,
    ...(parecidos.length ? { parecidosEnElCatalogo: parecidos, aviso: 'Hay ejercicios con nombre parecido: comprueba que no sea uno de estos antes de aprobar.' } : {}),
    note: 'Propuesta creada: el ejercicio no existe hasta que Dani la apruebe. Después ya se puede poner en rutinas o como cambio de ejercicio (propose_week_plan con sustituto).',
  });
}
