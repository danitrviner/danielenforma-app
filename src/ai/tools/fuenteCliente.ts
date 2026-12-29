/* La fuente de datos de las tools en la APP: `dbService` tal cual, más la
   sesión del coach. Es lo único de src/ai/tools que toca el SDK de cliente. */
import { createAiProposal, createCoachClientTask, createNotaRevision, getExerciseNotesForAthlete, getNotasRevision, updateNotaRevision, getPreparacionRevision, savePreparacionRevision, getAiProposalsForAthlete, getAlimentosPersonales, getAllUserProfiles, getApprovedAiProposals, getAssignmentsForAthlete, getAthleteDietConfig, getAthleteNutritionConfig, getBodyMeasurementsForAthlete, getBodyweightForAthlete, getCardioAssignmentsForAthlete, getCardioSessionsForAthlete, getCheckIns, getCoachClientTasks, getDietCompletionLogsForAthlete, getDietsForAthlete, getExercises, getFoodItems, getKnowledgeNotes, getMesocycles, getNutritionProgram, getOnboarding, getOnboardingTemplate, getPhotoAssignmentsForAthlete, getProgressPhotos, getQuestionnairesByCoach, getRecipes, getResponsesForAthlete, getRoadmap, getStepsForAthlete, getTasksForAthlete, getUserProfileByEmail, getWeeklyChallenge, getWeeklyChallengesForAthlete, getWorkoutAssignments, getWorkoutAssignmentsByMesocycleIds, getWorkoutLogs, getWorkouts, isLocalBypassActive, saveCoachReport, updateAiProposal } from '../../dbService.js';
import { getCdgCatalogoJson } from '../../db/cdg.js';
import { cargarIndiceRecetas, getAccesoGlobalARecetas, getAccesoGlobalARecetasEstricto, getLimpiezaRecetario, getRecipeById, getReglasDeReceta } from '../../db/recipes.js';
import { getCatalogoAlimentos, getWeeklyMenusForAthlete } from '../../db/nutrition.js';
import { getCrmContactos, getCrmPagos, getCrmServicios } from '../../db/crm.js';
import { appendDossierFacts, getDossier } from '../../db/dossier.js';
import { getRepartosGuardados } from '../../db/repartos.js';
import { getVolumeLandmarks } from '../../db/coachSettings.js';
import { auth } from '../../firebase.js';
import type { FuenteDeDatos } from './datos.js';

export const fuenteCliente: FuenteDeDatos = {
  appendDossierFacts, createAiProposal, createCoachClientTask, createNotaRevision, getExerciseNotesForAthlete, getNotasRevision, updateNotaRevision, getPreparacionRevision, savePreparacionRevision, getAiProposalsForAthlete, getAlimentosPersonales, getAllUserProfiles, getApprovedAiProposals, getAssignmentsForAthlete, getAthleteDietConfig, getAthleteNutritionConfig, getBodyMeasurementsForAthlete, getBodyweightForAthlete, getCardioAssignmentsForAthlete, getCardioSessionsForAthlete, getCheckIns, getCoachClientTasks, getDietCompletionLogsForAthlete, getDietsForAthlete, getDossier, getExercises, getFoodItems, getKnowledgeNotes, getMesocycles, getNutritionProgram, getOnboarding, getOnboardingTemplate, getPhotoAssignmentsForAthlete, getProgressPhotos, getQuestionnairesByCoach, getRepartosGuardados, getResponsesForAthlete, getRoadmap, getStepsForAthlete, getTasksForAthlete, getUserProfileByEmail, getVolumeLandmarks, getWeeklyChallenge, getWeeklyChallengesForAthlete, getWorkoutAssignments, getWorkoutAssignmentsByMesocycleIds, getWorkoutLogs, getWorkouts, isLocalBypassActive, saveCoachReport, updateAiProposal, getCdgCatalogoJson,
  getRecetasDeAtleta: ownerUid => getRecipes({ ownerId: ownerUid }),
  getRecetario: () => cargarIndiceRecetas(),
  getRecetaPorId: id => getRecipeById(id),
  getCatalogoAlimentos, getLimpiezaRecetario, getReglasDeReceta, getCrmContactos, getCrmPagos, getCrmServicios, getWeeklyMenusForAthlete,
  getFavoritasDelCoach: async () => (await getAccesoGlobalARecetas()).favoritas ?? [],
  getPaquetesDeRecetas: async () => (await getAccesoGlobalARecetasEstricto()).paquetes ?? [],
  coachActual: () => ({ uid: auth.currentUser?.uid ?? '', email: auth.currentUser?.email ?? '' }),
};
