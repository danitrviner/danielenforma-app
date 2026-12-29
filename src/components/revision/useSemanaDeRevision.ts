import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type {
  UserProfile, WorkoutLog, Exercise, Mesocycle, BodyweightLog,
  WeightCheckIn, Questionnaire, QuestionnaireResponse, WorkoutAssignment,
} from '../../types';
import { getVolumeLandmarks } from '../../db/coachSettings';
import {
  getDietCompletionLogsForAthlete, getDietsForAthlete,
  getNutritionProgram, getWorkouts, getStepsForAthlete, getAthleteNutritionConfig, getAssignmentsForAthlete,
} from '../../dbService';
import { buildRevisionCoach, type PeriodoRevision, pesoVsSemanaPasada } from '../../utils/revisionCoach';
import { computeActivePhase } from '../../utils/fasesNutricion';
import { construirComidaDeLaSemana } from '../../utils/comidaDeLaSemana';
import { addDays } from '../../utils/trainingWeek';
import { mesoDelObjetivo } from '../../utils/progresoDelObjetivo';
import { vistazoDeLaSemana, loQueMeContaste } from '../../utils/revisionDeLaSemana';

/* ═══════════════════════════════════════════════════════════════════════════
   Los cálculos de la semana que se revisa (29-12-2026).

   Salieron de `ClientRevisionPanel` sin cambiar una línea, para que la ficha
   de Revisiones (menú del coach) enseñe los mismos números que Cliente ›
   Revisión con UNA sola cuenta. Si se duplicaran, el día que una de las dos
   cambiase un criterio, Dani vería dos cifras distintas para la misma semana.

   Las consultas llevan las mismas claves que el Hub y que los bloques de la
   Revisión: con la caché caliente no hay lecturas nuevas.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Entrada {
  athlete: UserProfile;
  logs: WorkoutLog[];
  exercises: Exercise[];
  mesocycles: Mesocycle[];
  bodyweightLogs: BodyweightLog[];
  checkins: WeightCheckIn[];
  questionnaires: Questionnaire[];
  responses: QuestionnaireResponse[];
  assignments: WorkoutAssignment[];
  periodo: PeriodoRevision;
  hoy: string;
}

export function useSemanaDeRevision({
  athlete, logs, exercises, mesocycles, bodyweightLogs, checkins, questionnaires, responses, assignments, periodo, hoy,
}: Entrada) {
  // Clave compartida con MesocycleManager y el panel del asistente: un documento, y
  // casi siempre ya en caché.
  const { data: landmarks } = useQuery({
    queryKey: ['coachVolumeLandmarks'],
    queryFn: getVolumeLandmarks,
  });

  // Rutinas: clave compartida con el Hub (ya en caché). Dan el nombre de cada
  // sesión, lo programado para la semana que viene y el semáforo del bloque.
  const { data: workouts = [] } = useQuery({ queryKey: ['workouts'], queryFn: getWorkouts });
  const nombreDeSesion = useMemo(() => {
    const porId = new Map(workouts.map(w => [w.id, w.name]));
    return (id: string) => porId.get(id);
  }, [workouts]);

  const revision = useMemo(
    () => buildRevisionCoach({
      logs, exercises, mesocycles, periodo, landmarks, hoy, responses, questionnaires, checkins, nombreDeSesion,
    }),
    [logs, exercises, mesocycles, periodo, landmarks, hoy, responses, questionnaires, checkins, nombreDeSesion],
  );

  const { ventana, informe } = revision;
  const peso = useMemo(
    () => pesoVsSemanaPasada(bodyweightLogs, ventana.desde, ventana.hasta),
    [bodyweightLogs, ventana.desde, ventana.hasta],
  );

  // Fase de nutrición vigente — mismo motor que BloqueNutricionHabitos, aparte
  // porque la cabecera se pinta antes de llegar a ese bloque y necesita saber
  // ya si el atleta está en volumen o en definición para dar contexto al vídeo.
  const { data: programaNutricion } = useQuery({
    queryKey: ['nutritionProgram', athlete.email],
    queryFn: () => getNutritionProgram(athlete.email),
  });
  const faseActiva = useMemo(
    () => (programaNutricion && programaNutricion.phases.length > 0
      ? computeActivePhase(programaNutricion, ventana.hasta)
      : null),
    [programaNutricion, ventana.hasta],
  );

  // ── Lo que ha comido ───────────────────────────────────────────────────────
  // Acotado a la ventana desde la propia consulta (`desde`), no leído entero y
  // filtrado aquí: los registros de dieta son un documento por día, así que un
  // atleta de un año son 365 lecturas para enseñar siete. La clave lleva el
  // `desde` para no pisar la caché de las pantallas que sí piden el historial
  // completo (Análisis nutricional, la periodización).
  // Desde lo que llegue antes: la ventana elegida o la semana anterior a la
  // de la revisión (la comparación fija de «Tu semana de un vistazo»).
  const desdeComida = useMemo(() => {
    const antes = addDays(ventana.hasta, -13);
    return antes < ventana.desde ? antes : ventana.desde;
  }, [ventana.desde, ventana.hasta]);
  const { data: registrosDeComida = [] } = useQuery({
    queryKey: ['dietCompletionLogsForAthlete', athlete.email, desdeComida],
    queryFn: () => getDietCompletionLogsForAthlete(athlete.email, desdeComida),
  });
  // Solo hacen falta para los días anteriores a 09-2026, que no congelaron sus
  // comidas en el propio registro. Clave compartida con el resto del Hub.
  const { data: dietas = [] } = useQuery({
    queryKey: ['dietsForAthlete', athlete.email],
    queryFn: () => getDietsForAthlete(athlete.email),
  });
  const comida = useMemo(
    () => construirComidaDeLaSemana({
      logs: registrosDeComida, diets: dietas, desde: ventana.desde, hasta: ventana.hasta,
    }),
    [registrosDeComida, dietas, ventana.desde, ventana.hasta],
  );

  // ── La semana de la revisión (18-11-2026) ──────────────────────────────────
  // Consultas que el Hub o los bloques de la Revisión ya hacen con la misma
  // clave: pasos y su objetivo (Adherencia), cuestionarios asignados
  // (Revisiones). Ninguna lectura nueva cuando la caché está caliente.
  const { data: pasos = [] } = useQuery({
    queryKey: ['stepsForAthlete', athlete.email],
    queryFn: () => getStepsForAthlete(athlete.email),
  });
  const { data: configNutricion } = useQuery({
    queryKey: ['athleteNutritionConfig', athlete.email],
    queryFn: () => getAthleteNutritionConfig(athlete.email).catch(() => null),
  });
  const { data: asignacionesCuestionario = [] } = useQuery({
    queryKey: ['assignmentsForAthlete', athlete.email],
    queryFn: () => getAssignmentsForAthlete(athlete.email),
  });

  const mesoDeLaSemana = useMemo(() => mesoDelObjetivo(mesocycles, ventana.hasta), [mesocycles, ventana.hasta]);
  const vistazo = useMemo(
    () => vistazoDeLaSemana({
      hasta: ventana.hasta, logs, assignments, meso: mesoDeLaSemana,
      registros: registrosDeComida, dietas, pasos, objetivoPasos: configNutricion?.stepGoal ?? null,
      pesos: bodyweightLogs, programa: programaNutricion,
    }),
    [ventana.hasta, logs, assignments, mesoDeLaSemana, registrosDeComida, dietas, pasos, configNutricion, bodyweightLogs, programaNutricion],
  );
  const contado = useMemo(
    () => loQueMeContaste({
      hasta: ventana.hasta, responses, questionnaires, asignaciones: asignacionesCuestionario,
      checkins, logs, nombreDeSesion,
    }),
    [ventana.hasta, responses, questionnaires, asignacionesCuestionario, checkins, logs, nombreDeSesion],
  );

  return {
    landmarks, workouts, nombreDeSesion, revision, ventana, informe, peso,
    programaNutricion, faseActiva, registrosDeComida, dietas, comida,
    asignacionesCuestionario, vistazo, contado,
  };
}
