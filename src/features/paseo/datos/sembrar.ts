import type { QueryClient } from '@tanstack/react-query';
import type {
  BodyweightLog, CardioAssignment, CardioSession, CoachDayNote, MensajeCoach, NutritionProgram, OnboardingData,
  QuestionnaireResponse, StepLog, WeeklyChallenge,
} from '../../../types';
import { addDays, getWeekStart } from '../../../utils/trainingWeek';
import { isoWeekKey } from '../../../utils/challengeOptions';
import { ventanaCardio, ventanaPasos } from '../../../utils/ventanaHistorial';
import { bodyweightForAthleteKey, pesoPrimeroKey, pesoUltimoKey } from '../../../hooks/useAthleteWeight';
import { claveMensajesAtleta, DIAS_LO_ULTIMO } from '../../../components/home/LoUltimoDeDani';
import { EMAIL, HOY, LUNES, UID, dia } from './atleta';
import { ASIGNACIONES, EJERCICIOS, REGISTROS, SESIONES } from './entreno';
import { CONFIG_DIETA, DIETA, HISTORIAL, REGISTRO_HOY } from './nutricion';
import { CATALOGO, HOY_DIA, MENU, RECETARIO, RECETAS } from './comida';
import { accesoGlobalKey, reglasDeRecetaKey } from '../../../hooks/useReglasDeReceta';
import { bodyMeasurementsForAthleteKey } from '../../../hooks/useBodyMeasurements';
import { todayStr, viernesDelCiclo } from '../../../utils/questionnaireSchedule';
import { desdeDeLaSemana } from '../../../utils/cuestionarioAuto';
import { DEFAULT_LEVEL_LADDER } from '../../../data/defaultLevelLadder';
import { ASIGNACIONES_Q, CUESTIONARIOS, MEDIDAS, RESPUESTAS } from './revision';
import { PERFIL } from './atleta';

/* ═══════════════════════════════════════════════════════════════════════════
   Siembra la caché del paseo con el atleta de ejemplo.

   Cada clave de aquí es una consulta que alguna pantalla del paseo hace al
   montarse. Tienen que estar TODAS: una que falte se queda esperando (el paseo
   corta la red de las consultas mientras dura, ver PaseoPorLaApp.tsx) y esa
   parte de la pantalla sale en esqueleto. El banco de pruebas `/dev/paseo`
   avisa en consola de cualquier consulta que no encuentre su dato.

   `SIEMPRE_FRESCO`: algunas consultas de la app piden refrescarse al volver a
   primer plano (utils/refrescoDelAtleta.ts) y eso gana a los valores por
   defecto de la caché. Con la fecha de actualización en el futuro no caducan.
   ═══════════════════════════════════════════════════════════════════════════ */

const SIEMPRE_FRESCO = { updatedAt: Date.now() + 365 * 24 * 60 * 60 * 1000 };
const DOMINGO = addDays(LUNES, 6);

const PESOS: BodyweightLog[] = Array.from({ length: 13 }, (_, i) => ({
  id: `pz_bw_${i}`, athleteId: EMAIL, date: dia(-(12 - i) * 3),
  weight: Math.round((84.2 - i * 0.32 + (i % 3 === 1 ? 0.3 : 0)) * 10) / 10, kind: 'daily' as const,
  createdAt: `${dia(-(12 - i) * 3)}T07:30:00.000Z`,
}));

const PROGRAMA: NutritionProgram = {
  athleteId: EMAIL, startDate: dia(-21),
  phases: [{ id: 'pz_fase', name: 'Definición', weeks: 10, dietId: DIETA.id, targetWeight: 78, objetivo: 'deficit', phaseType: 'deficit' }],
  // La fase ya está vista: si no, el Diario abre con el aviso de «tu plan cambió».
  lastSeenPhaseId: 'pz_fase',
} as unknown as NutritionProgram;

const ONBOARDING = {
  athleteId: EMAIL, completedAt: `${dia(-40)}T10:00:00.000Z`,
  allergies: [], dislikedFoods: [], likedFoods: [], meals: [],
  goalFreeText: 'Verme definido este verano y dejar de cansarme subiendo escaleras.',
  consentimientoIA: { aceptado: true, fecha: `${dia(-40)}T10:00:00.000Z`, version: 1 },
} as unknown as OnboardingData;

const RETO: WeeklyChallenge = {
  id: `${EMAIL}_${isoWeekKey(HOY)}`, athleteId: EMAIL, isoWeek: isoWeekKey(HOY),
  weekStart: LUNES, weekEnd: DOMINGO, kind: 'pasos_media',
  title: '9.000 pasos de media', description: 'Tu media de pasos de esta semana, por encima de 9.000.',
  origin: 'auto', metric: { unit: 'pasos', target: 9000 },
  status: 'activo', progressValue: 7400, createdAt: `${LUNES}T06:00:00.000Z`, evaluadoEn: HOY,
} as WeeklyChallenge;

const MENSAJES: MensajeCoach[] = [{
  id: 'pz_msg', athleteId: EMAIL, tipo: 'cambio', autor: 'coach', estado: 'aprobado', fecha: HOY,
  creadoEn: `${HOY}T08:00:00.000Z`, firmadoEn: `${HOY}T08:00:00.000Z`,
  texto: 'Esta semana subo una serie en jalón y te bajo 100 kcal los días que no entrenas.',
  porque: 'Llevas dos semanas clavando el peso y el dorsal responde bien.',
}];

const NOTA: CoachDayNote = {
  id: `${EMAIL}_${HOY}`, athleteId: EMAIL, date: HOY, createdAt: `${HOY}T08:00:00.000Z`,
  text: 'Hoy ve a por el top set de press con calma: calienta bien.',
};

const CARDIO: CardioAssignment[] = [{
  id: 'pz_cardio', athleteId: EMAIL, type: 'zona2', targetDurationSec: 1800, targetZone: 'z2',
  timesPerWeek: 3, active: true, createdAt: `${dia(-30)}T10:00:00.000Z`,
} as CardioAssignment];

const SESIONES_CARDIO: CardioSession[] = [{
  id: 'pz_cs', athleteId: EMAIL, assignmentId: 'pz_cardio', type: 'zona2', date: LUNES,
  startedAt: `${LUNES}T07:00:00.000Z`, durationSec: 1800, avgHR: 128, maxHR: 141,
  timeInZoneSec: { z1: 120, z2: 1560, z3: 120, z4: 0, z5: 0 }, samples: [], sampleIntervalSec: 5,
} as unknown as CardioSession];

const PASOS_HOY: StepLog = { id: 'pz_pasos', athleteId: EMAIL, date: HOY, steps: 6240, source: 'manual', createdAt: `${HOY}T12:00:00.000Z` };

const GIMNASIO = {
  gimnasio: {
    atletaId: EMAIL, maquinas: [], maquinasPropias: [], entrenoFuera: true,
    progresoCatalogo: { revisadas: 0, total: 0, categoriaActual: null, completado: true, pendienteRecordatorio: false, versionCatalogo: '' },
  },
  catalogo: [], pendientes: [],
};

/** Las consultas de Inicio, Rutinas y la sesión. */
export function sembrarBase(qc: QueryClient): void {
  const fijo = (clave: readonly unknown[], dato: unknown) => qc.setQueryData(clave, dato, SIEMPRE_FRESCO);
  const idsDeSesion = Array.from(new Set(ASIGNACIONES.map(a => a.workoutId)));
  const sesionesEnOrden = idsDeSesion.map(id => SESIONES.find(s => s.id === id));

  // Entreno. Las asignaciones se piden con el UID en unas pantallas y con el
  // correo en otras (migración del 24-08): las dos claves.
  for (const clave of [UID, EMAIL]) {
    fijo(['workoutAssignments', clave], ASIGNACIONES);
    fijo(['workoutAssignmentsForAthlete', clave], ASIGNACIONES);
  }
  fijo(['workoutsByIds', idsDeSesion], sesionesEnOrden);
  fijo(['exercises'], EJERCICIOS);
  fijo(['workoutLogs', EMAIL], REGISTROS);
  fijo(['exerciseNotesForAthlete', EMAIL], []);
  fijo(['mesocycles', EMAIL], []);
  fijo(['gimnasio', EMAIL], GIMNASIO);
  fijo(['sesionesFuera', EMAIL, getWeekStart(HOY)], { id: `${EMAIL}_${getWeekStart(HOY)}`, athleteId: EMAIL, semana: getWeekStart(HOY), platos: [], sesionesFuera: [] });
  fijo(['cardioAssignments', EMAIL], CARDIO);
  fijo(['cardioSessions', EMAIL, ventanaCardio()], SESIONES_CARDIO);

  // Inicio.
  fijo(['responsesForAthlete', EMAIL], [] as QuestionnaireResponse[]);
  fijo(['coachDayNote', EMAIL, HOY], NOTA);
  fijo(['onboarding', EMAIL], ONBOARDING);
  fijo(['weeklyChallenge', EMAIL, isoWeekKey(HOY)], RETO);
  fijo(['weeklyChallengesForAthlete', EMAIL], []);
  fijo(claveMensajesAtleta(EMAIL, addDays(HOY, -(DIAS_LO_ULTIMO - 1))), MENSAJES);
  fijo(['tasksForAthlete', EMAIL], []);
  fijo(['assignmentsForAthlete', EMAIL], []);
  fijo(['photoAssignmentsForAthlete', EMAIL], []);
  fijo(['progressPhotos', EMAIL], []);
  fijo(['sentReportsForAthlete', EMAIL], []);
  fijo(['athleteNutritionConfig', EMAIL], { athleteId: EMAIL, enabledModes: ['OMNIVORO'], stepGoal: 9000 });
  fijo(['stepsForDate', EMAIL, HOY], PASOS_HOY);
  fijo(['stepsForAthlete', EMAIL, ventanaPasos()], [PASOS_HOY]);

  // Peso.
  fijo(['bodyweightDesde', EMAIL, addDays(HOY, -120)], PESOS);
  fijo(bodyweightForAthleteKey(EMAIL), PESOS);
  fijo(pesoPrimeroKey(EMAIL), PESOS[0]);
  fijo(pesoUltimoKey(EMAIL), PESOS[PESOS.length - 1]);

  // Nutrición (lo que Inicio enseña de ella).
  fijo(['dietsForAthlete', EMAIL], [DIETA]);
  fijo(['athleteDietConfig', EMAIL], CONFIG_DIETA);
  fijo(['nutritionProgram', EMAIL], PROGRAMA);
  fijo(['dietCompletionLog', EMAIL, HOY], REGISTRO_HOY);
  for (const registro of HISTORIAL) fijo(['dietCompletionLog', EMAIL, registro.date], registro);
}

/** Las consultas de Nutrición: el diario, las recetas y el menú de la semana. */
export function sembrarNutricion(qc: QueryClient): void {
  const fijo = (clave: readonly unknown[], dato: unknown) => qc.setQueryData(clave, dato, SIEMPRE_FRESCO);
  fijo(['foodItems'], []);
  fijo(['alimentosPersonales', EMAIL], []);
  fijo(['catalogoAlimentos'], CATALOGO);
  fijo(['offIndice'], []);
  fijo(['recipes', UID], []);   // las suyas propias; el recetario llega por `usarRecetarioDeEjemplo`
  fijo(['recipeFavorites', EMAIL], { athleteId: EMAIL, recipeIds: [RECETAS[1].id] });
  fijo(reglasDeRecetaKey(EMAIL), { athleteId: EMAIL, reglas: [], recomendadas: RECETAS.slice(0, 3).map(r => r.id) });
  fijo(accesoGlobalKey, null);
  for (const r of RECETARIO) fijo(['receta', r.id], r);
  for (const franja of [1, 2, 3, 4, 5]) fijo(['recetasDeFranja', franja], RECETARIO.filter(r => r.intakeTypes?.includes(franja)));
  // Los días que vienen, sin apuntar todavía.
  for (let n = 1; n <= 8; n++) fijo(['dietCompletionLog', EMAIL, addDays(HOY, n)], null);
  fijo(['dietCompletionLogs', EMAIL, 'desde', addDays(HOY, -30)], HISTORIAL);
  fijo(['dietCompletionLogsForAthlete', EMAIL], [REGISTRO_HOY, ...HISTORIAL]);
  // Mi Menú: el de la semana, con el desayuno de hoy ya hecho.
  fijo(['publishedMenu', EMAIL], MENU);
  fijo(['menuCompletionLog', EMAIL, HOY], { id: `${EMAIL}_${HOY}`, athleteId: EMAIL, date: HOY, menuId: MENU.id, doneMealKeys: [`${HOY_DIA}_${HOY_DIA}_m1`] });
}

/** Las consultas de la Revisión y del resto de pestañas de Perfil. */
export function sembrarPerfil(qc: QueryClient): void {
  const fijo = (clave: readonly unknown[], dato: unknown) => qc.setQueryData(clave, dato, SIEMPRE_FRESCO);
  fijo(['assignmentsForAthlete', EMAIL], ASIGNACIONES_Q);
  fijo(['responsesForAthlete', EMAIL], RESPUESTAS);
  for (const q of CUESTIONARIOS) fijo(['questionnaireById', q.id], q);
  fijo(['revisionProgreso', EMAIL, viernesDelCiclo(todayStr(), PERFIL.diaRevision)], null);
  fijo(bodyMeasurementsForAthleteKey(EMAIL), MEDIDAS);
  fijo(['stepsForAthlete', EMAIL, desdeDeLaSemana(todayStr())], [1, 2, 3, 4, 5].map(n => ({ id: `pz_st_${n}`, athleteId: EMAIL, date: addDays(HOY, -n), steps: 8000 + n * 300, source: 'manual', createdAt: '' })));
  // Road map: los niveles ya alcanzados, para que no «celebre» ninguno al entrar.
  fijo(['roadmap', EMAIL], {
    athleteId: EMAIL, items: [],
    levelLadder: { ...DEFAULT_LEVEL_LADDER, achievedLevelIds: Object.fromEntries(DEFAULT_LEVEL_LADDER.levels.slice(0, 2).map(l => [l.id, addDays(HOY, -10)])) },
  });
}

/** Todo lo que el paseo necesita, de una vez. */
export function sembrar(qc: QueryClient): void {
  sembrarBase(qc);
  sembrarNutricion(qc);
  sembrarPerfil(qc);
}
