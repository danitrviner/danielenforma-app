/* El ejecutor del NAVEGADOR: traduce las operaciones de `aplicarPropuesta` a
   las funciones de `dbService` de siempre, con todo lo que ellas arrastran y
   que una escritura cruda perdería: espejo local, sello de versión de los
   catálogos (`workouts`), historial de cambios del coach (`cambiosAtleta`),
   modo local si Firestore no responde.

   Si una operación falla a mitad, lo que ya se escribió está vivo y el atleta
   lo ve. Por eso el error dice cuántas se hicieron y recuerda que volver a
   aprobar no duplica: cada propuesta recalcula qué falta desde el estado real
   (sesiones por `dayIndex`, asignaciones por `workoutId_date`). */

import {
  createDiet, updateDiet, createMesocycle, updateMesocycle, createWorkoutStrict, updateWorkout,
  createWorkoutAssignmentStrict, updateWorkoutAssignment, saveRoadmap, saveNutritionProgram, createTask, updateTask, saveExerciseNote,
  updateUserProfile, saveAthleteNutritionConfig, saveAthleteDietConfig, assignQuestionnaire, assignPhotoCheckIn,
  createCardioAssignment, saveWeeklyChallenge, createMesocycleTemplate, submitCoachFeedback, createExercise,
} from '../dbService.js';
import { saveDossierJudgement } from '../db/dossier.js';
import { guardarRespuestaCoach } from '../db/questionnaires.js';
import { crearMensajeCoach } from '../db/mensajesCoach.js';
import { createRecipe, updateRecipe, guardarEdicionDeReceta, getAccesoGlobalARecetas, getAccesoGlobalARecetasEstricto, saveAccesoGlobalARecetas, saveReglasDeReceta } from '../db/recipes.js';
import { aplicarCambioDePaquete } from '../utils/paquetesDeRecetas.js';
import { crearAlimentoPersonal } from '../db/nutrition.js';
import { createCrmPago, updateCrmPago, createCrmServicioConPago, updateCrmServicio, updateCrmContacto, createCrmContacto } from '../db/crm.js';
import type { SnapshotDocumento } from '../types.js';
import { fotoDeCreacion, resolverReferencias, type Operacion } from './aplicarPropuesta.js';

export interface ResultadoEjecucion {
  /** Ids reales de lo creado, por `ref`. */
  refs: Record<string, string>;
  /** Snapshot de lo creado (`datos: null`): deshacer = borrar. */
  creados: SnapshotDocumento[];
}

export class ErrorDeEjecucion extends Error {
  constructor(
    readonly hechas: number,
    readonly total: number,
    readonly operacion: Operacion,
    readonly causa: unknown,
  ) {
    super(describir(hechas, total, operacion));
    this.name = 'ErrorDeEjecucion';
  }
}

const QUE: Record<Operacion['tipo'], string> = {
  crearDieta: 'crear la dieta', actualizarDieta: 'actualizar la dieta',
  crearMesociclo: 'crear el mesociclo', actualizarMesociclo: 'actualizar el mesociclo',
  crearRutina: 'guardar la sesión', actualizarRutina: 'reescribir la sesión',
  crearAsignacion: 'asignar el entreno', actualizarAsignacion: 'anotar el día',
  guardarRoadmap: 'guardar el road map', guardarPrograma: 'guardar la periodización', crearTarea: 'crear la tarea', actualizarTarea: 'actualizar la tarea', guardarNotaEjercicio: 'guardar el resumen técnico',
  guardarJuicioFicha: 'guardar la ficha', actualizarPerfil: 'actualizar el perfil',
  guardarConfigNutricion: 'guardar los pasos', guardarConfigDieta: 'guardar el calendario de dietas',
  asignarCuestionario: 'asignar el cuestionario', asignarFotos: 'asignar las fotos', crearCardio: 'asignar el cardio',
  guardarReto: 'guardar el reto', crearPlantillaMesociclo: 'guardar la plantilla', feedbackCheckin: 'enviar el feedback',
  responderRevision: 'enviar la respuesta a la revisión', enviarMensaje: 'enviar el mensaje al atleta',
  crearReceta: 'crear la receta', crearEjercicio: 'crear el ejercicio', actualizarReceta: 'guardar la receta', editarRecetario: 'guardar la edición del recetario',
  favoritasDelCoach: 'guardar tus favoritas', cambiarPaquete: 'guardar el paquete de recetas', guardarAlimentoPersonal: 'guardar el alimento', guardarIngestas: 'guardar las opciones de sus comidas',
  crearPagoCrm: 'registrar el pago', actualizarPagoCrm: 'actualizar el pago', crearServicioCrm: 'crear el servicio',
  actualizarServicioCrm: 'actualizar el servicio', actualizarContactoCrm: 'actualizar el contacto', crearContactoCrm: 'crear el contacto',
};

function describir(hechas: number, total: number, op: Operacion): string {
  const detalle = op.tipo === 'crearRutina' && op.rutina.dayIndex !== undefined ? ` (día ${op.rutina.dayIndex + 1})`
    : op.tipo === 'crearAsignacion' ? ` (${op.asignacion.date})` : '';
  const ya = hechas > 0
    ? ` Se guardaron ${hechas} de ${total}: vuelve a aprobarla para terminar (no duplica lo que ya está).`
    : ' No se guardó nada.';
  return `Falló al ${QUE[op.tipo]}${detalle}.${ya}`;
}

export async function ejecutarEnCliente(operaciones: Operacion[]): Promise<ResultadoEjecucion> {
  const refs: Record<string, string> = {};
  const creados: SnapshotDocumento[] = [];
  for (const [i, bruta] of operaciones.entries()) {
    const op = resolverReferencias(bruta, refs);
    try {
      switch (op.tipo) {
        case 'crearDieta': { const d = await createDiet(op.dieta); refs[op.ref] = d.id; creados.push(fotoDeCreacion(op, d.id)); break; }
        case 'actualizarDieta': await updateDiet(op.id, op.cambios); break;
        case 'crearMesociclo': { const m = await createMesocycle(op.mesociclo); refs[op.ref] = m.id; creados.push(fotoDeCreacion(op, m.id)); break; }
        case 'actualizarMesociclo': await updateMesocycle(op.id, op.cambios); break;
        case 'crearRutina': { const w = await createWorkoutStrict(op.rutina); refs[op.ref] = w.id; creados.push(fotoDeCreacion(op, w.id)); break; }
        case 'actualizarRutina': await updateWorkout(op.id, op.cambios); break;
        case 'crearAsignacion': { const a = await createWorkoutAssignmentStrict(op.asignacion); creados.push(fotoDeCreacion(op, a.id)); break; }
        case 'actualizarAsignacion': await updateWorkoutAssignment(op.id, op.cambios); break;
        case 'guardarRoadmap': await saveRoadmap(op.roadmap); break;
        case 'guardarPrograma': await saveNutritionProgram(op.programa); break;
        case 'crearTarea': { const t = await createTask(op.tarea); creados.push(fotoDeCreacion(op, t.id)); break; }
        case 'actualizarTarea': await updateTask(op.id, op.cambios); break;
        case 'guardarNotaEjercicio': await saveExerciseNote(op.nota); break;
        case 'guardarJuicioFicha': await saveDossierJudgement(op.athleteId, op.patch); break;
        case 'actualizarPerfil': await updateUserProfile(op.userId, op.cambios); break;
        case 'guardarConfigNutricion': await saveAthleteNutritionConfig(op.config); break;
        case 'guardarConfigDieta': await saveAthleteDietConfig(op.config); break;
        case 'asignarCuestionario': { const q = await assignQuestionnaire(op.asignacion); creados.push(fotoDeCreacion(op, q.id)); break; }
        case 'asignarFotos': { const f = await assignPhotoCheckIn(op.asignacion); creados.push(fotoDeCreacion(op, f.id)); break; }
        case 'crearCardio': { const c = await createCardioAssignment(op.asignacion); creados.push(fotoDeCreacion(op, c.id)); break; }
        case 'guardarReto': await saveWeeklyChallenge(op.reto); creados.push(fotoDeCreacion(op, op.reto.id)); break;
        case 'crearPlantillaMesociclo': { const t = await createMesocycleTemplate(op.plantilla); refs[op.ref] = t.id; creados.push(fotoDeCreacion(op, t.id)); break; }
        case 'feedbackCheckin': await submitCoachFeedback(op.checkInId, op.feedback); break;
        case 'responderRevision': await guardarRespuestaCoach(op.responseId, op.respuesta); break;
        case 'enviarMensaje': { const m = await crearMensajeCoach(op.mensaje); creados.push(fotoDeCreacion(op, m.id)); break; }
        case 'crearReceta': { const r = await createRecipe(op.receta); refs[op.ref] = r.id; creados.push(fotoDeCreacion(op, r.id)); break; }
        case 'crearEjercicio': { const e = await createExercise(op.ejercicio); refs[op.ref] = e.id; creados.push(fotoDeCreacion(op, e.id)); break; }
        case 'actualizarReceta': await updateRecipe(op.id, op.cambios); break;
        case 'editarRecetario': await guardarEdicionDeReceta(op.id, op.edicion); break;
        case 'favoritasDelCoach': await saveAccesoGlobalARecetas({ ...(await getAccesoGlobalARecetas()), favoritas: op.favoritas }); break;
        // Lectura estricta: si falla, NO se guarda (con la lista vacía se borrarían los demás paquetes).
        case 'cambiarPaquete': await saveAccesoGlobalARecetas({ paquetes: aplicarCambioDePaquete((await getAccesoGlobalARecetasEstricto()).paquetes ?? [], op.cambio) }); break;
        case 'guardarAlimentoPersonal': await crearAlimentoPersonal(op.email, op.alimento); break;
        case 'guardarIngestas': await saveReglasDeReceta({ athleteId: op.email, ingestas: op.ingestas as never }); break;
        case 'crearPagoCrm': { const pago = await createCrmPago(op.pago as never); creados.push(fotoDeCreacion(op, pago.id)); break; }
        case 'actualizarPagoCrm': await updateCrmPago(op.id, op.cambios); break;
        case 'crearServicioCrm': { const { servicio } = await createCrmServicioConPago(op.servicio as never, { generarPago: false }); refs[op.ref] = servicio.id; creados.push(fotoDeCreacion(op, servicio.id)); break; }
        case 'actualizarServicioCrm': await updateCrmServicio(op.id, op.cambios); break;
        case 'actualizarContactoCrm': await updateCrmContacto(op.id, op.cambios); break;
        case 'crearContactoCrm': { const c = await createCrmContacto(op.contacto as never); refs[op.ref] = c.id; creados.push(fotoDeCreacion(op, c.id)); break; }
      }
    } catch (err) {
      throw new ErrorDeEjecucion(i, operaciones.length, op, err);
    }
  }
  return { refs, creados };
}
