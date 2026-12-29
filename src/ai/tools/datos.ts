/* La FUENTE DE DATOS de las tools (28-10-2026).

   Hasta aquí lectores y propuestas importaban `dbService` directamente: el SDK
   de cliente de Firebase, con su espejo en localStorage y su modo local. Eso
   las ataba al navegador y a la sesión de Dani. El autopiloto necesita las
   mismas tools en una función de Vercel con el SDK de administración.

   Aquí no hay Firebase: solo la interfaz de lo que una tool puede leer y
   escribir, y un registro. Quien arranca decide la fuente:
     · la app: `usarFuenteDeDatos(fuenteCliente)` (tools/fuenteCliente.ts),
       que la puerta `src/ai/tools.ts` registra al importarse;
     · el servidor: `usarFuenteDeDatos(fuenteAdmin(db))` (api/_lib/fuenteAdmin.ts).
   Las funciones exportadas abajo tienen el mismo nombre y tipo que las de
   `dbService`, así que lectores y propuestas solo cambiaron el `from`. Los
   tipos se toman de la implementación de cliente con `import type * as`,
   que se borra al compilar: el servidor no carga `dbService`. */

import type * as DB from '../../dbService.js';
import type * as Dossier from '../../db/dossier.js';
import type * as Repartos from '../../db/repartos.js';
import type * as Ajustes from '../../db/coachSettings.js';
import type { Recipe, WeeklyMenu } from '../../types.js';
import type { AlimentoCatalogo } from '../../utils/catalogoAlimentos.js';
import type { LimpiezaRecetario } from '../../utils/recetarioVigente.js';
import type { PaqueteDeRecetas } from '../../utils/seleccionDeRecetas.js';
import type { CrmContacto, CrmPago, CrmServicio } from '../../features/crm/types.js';

import type { ReglasDeReceta } from '../../utils/reglasDeReceta.js';
export interface FuenteDeDatos {
  appendDossierFacts: typeof Dossier.appendDossierFacts;
  createAiProposal: typeof DB.createAiProposal;
  createCoachClientTask: typeof DB.createCoachClientTask;
  getAiProposalsForAthlete: typeof DB.getAiProposalsForAthlete;
  updateAiProposal: typeof DB.updateAiProposal;
  /** El catálogo CDG compacto (JSON en un string) o null si no está subido. Solo coach. */
  getCdgCatalogoJson(): Promise<string | null>;
  getAlimentosPersonales: typeof DB.getAlimentosPersonales;
  getAllUserProfiles: typeof DB.getAllUserProfiles;
  getApprovedAiProposals: typeof DB.getApprovedAiProposals;
  getAssignmentsForAthlete: typeof DB.getAssignmentsForAthlete;
  getAthleteDietConfig: typeof DB.getAthleteDietConfig;
  getAthleteNutritionConfig: typeof DB.getAthleteNutritionConfig;
  getBodyMeasurementsForAthlete: typeof DB.getBodyMeasurementsForAthlete;
  getBodyweightForAthlete: typeof DB.getBodyweightForAthlete;
  getCardioAssignmentsForAthlete: typeof DB.getCardioAssignmentsForAthlete;
  getCardioSessionsForAthlete: typeof DB.getCardioSessionsForAthlete;
  getCheckIns: typeof DB.getCheckIns;
  getCoachClientTasks: typeof DB.getCoachClientTasks;
  getNotasRevision: typeof DB.getNotasRevision;
  getExerciseNotesForAthlete: typeof DB.getExerciseNotesForAthlete;
  createNotaRevision: typeof DB.createNotaRevision;
  updateNotaRevision: typeof DB.updateNotaRevision;
  getPreparacionRevision: typeof DB.getPreparacionRevision;
  savePreparacionRevision: typeof DB.savePreparacionRevision;
  getDietCompletionLogsForAthlete: typeof DB.getDietCompletionLogsForAthlete;
  getDietsForAthlete: typeof DB.getDietsForAthlete;
  getDossier: typeof Dossier.getDossier;
  getExercises: typeof DB.getExercises;
  getFoodItems: typeof DB.getFoodItems;
  getKnowledgeNotes: typeof DB.getKnowledgeNotes;
  getMesocycles: typeof DB.getMesocycles;
  getNutritionProgram: typeof DB.getNutritionProgram;
  getOnboarding: typeof DB.getOnboarding;
  getOnboardingTemplate: typeof DB.getOnboardingTemplate;
  getPhotoAssignmentsForAthlete: typeof DB.getPhotoAssignmentsForAthlete;
  getProgressPhotos: typeof DB.getProgressPhotos;
  getQuestionnairesByCoach: typeof DB.getQuestionnairesByCoach;
  /** Las recetas que el atleta se ha creado él (`recipes.ownerId` = su UID). No el recetario común. */
  getRecetasDeAtleta(ownerUid: string): Promise<Recipe[]>;
  getRepartosGuardados: typeof Repartos.getRepartosGuardados;
  getResponsesForAthlete: typeof DB.getResponsesForAthlete;
  getRoadmap: typeof DB.getRoadmap;
  getStepsForAthlete: typeof DB.getStepsForAthlete;
  getTasksForAthlete: typeof DB.getTasksForAthlete;
  getUserProfileByEmail: typeof DB.getUserProfileByEmail;
  getVolumeLandmarks: typeof Ajustes.getVolumeLandmarks;
  getWeeklyChallenge: typeof DB.getWeeklyChallenge;
  getWeeklyChallengesForAthlete: typeof DB.getWeeklyChallengesForAthlete;
  getWorkoutAssignments: typeof DB.getWorkoutAssignments;
  getWorkoutAssignmentsByMesocycleIds: typeof DB.getWorkoutAssignmentsByMesocycleIds;
  getWorkoutLogs: typeof DB.getWorkoutLogs;
  getWorkouts: typeof DB.getWorkouts;
  isLocalBypassActive: typeof DB.isLocalBypassActive;
  saveCoachReport: typeof DB.saveCoachReport;
  /** El recetario común tal y como lo ve la app: el índice sin las retiradas y con lo que el coach ha puesto encima. */
  getRecetario(): Promise<Recipe[]>;
  /** Una receta entera (pasos y cantidades), venga de donde venga. */
  getRecetaPorId(id: string): Promise<Recipe | null>;
  /** El catálogo de alimentos por 100 g del que salen los macros de las recetas. */
  getCatalogoAlimentos(): Promise<AlimentoCatalogo[]>;
  /** Favoritas del coach (`recipeAccess/global`): el generador las adelanta. */
  getFavoritasDelCoach(): Promise<string[]>;
  /** Los paquetes de recetas guardados (`recipeAccess/global.paquetes`), sin resolver. */
  getPaquetesDeRecetas(): Promise<PaqueteDeRecetas[]>;
  /** Lo que el coach ha puesto encima del recetario (`recipeAccess/limpieza`). */
  getLimpiezaRecetario(): Promise<LimpiezaRecetario>;
  /** Las reglas de recetas del atleta (`athleteRecipeRules/{email}`), con sus ingestas a medida. */
  getReglasDeReceta(email: string): Promise<ReglasDeReceta>;
  // CRM: cobros y servicios. Son registros del coach, sin pasarela de pago.
  getCrmContactos(): Promise<CrmContacto[]>;
  getCrmServicios(): Promise<CrmServicio[]>;
  getCrmPagos(): Promise<CrmPago[]>;
  /** Los menús semanales del atleta (borradores, publicados y archivados). */
  getWeeklyMenusForAthlete(email: string): Promise<WeeklyMenu[]>;
  /** Quién es el coach en esta ejecución: la sesión en la app, la cuenta fija en el servidor. */
  coachActual(): { uid: string; email: string };
}

let fuente: FuenteDeDatos | null = null;

export function usarFuenteDeDatos(f: FuenteDeDatos): void { fuente = f; }
export function hayFuenteDeDatos(): boolean { return fuente !== null; }

export function datos(): FuenteDeDatos {
  if (!fuente) throw new Error('Las tools no tienen fuente de datos: llama a usarFuenteDeDatos(...) antes de ejecutar una tool.');
  return fuente;
}

export const coachActual = (): { uid: string; email: string } => datos().coachActual();

export const appendDossierFacts: FuenteDeDatos['appendDossierFacts'] = (...a) => (datos().appendDossierFacts as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['appendDossierFacts']>;
export const createAiProposal: FuenteDeDatos['createAiProposal'] = (...a) => (datos().createAiProposal as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['createAiProposal']>;
export const createCoachClientTask: FuenteDeDatos['createCoachClientTask'] = (...a) => (datos().createCoachClientTask as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['createCoachClientTask']>;
export const updateAiProposal: FuenteDeDatos['updateAiProposal'] = (...a) => (datos().updateAiProposal as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['updateAiProposal']>;
export const getCdgCatalogoJson: FuenteDeDatos['getCdgCatalogoJson'] = () => datos().getCdgCatalogoJson();
export const getAiProposalsForAthlete: FuenteDeDatos['getAiProposalsForAthlete'] = (...a) => (datos().getAiProposalsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getAiProposalsForAthlete']>;
export const getAlimentosPersonales: FuenteDeDatos['getAlimentosPersonales'] = (...a) => (datos().getAlimentosPersonales as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getAlimentosPersonales']>;
export const getAllUserProfiles: FuenteDeDatos['getAllUserProfiles'] = (...a) => (datos().getAllUserProfiles as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getAllUserProfiles']>;
export const getApprovedAiProposals: FuenteDeDatos['getApprovedAiProposals'] = (...a) => (datos().getApprovedAiProposals as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getApprovedAiProposals']>;
export const getAssignmentsForAthlete: FuenteDeDatos['getAssignmentsForAthlete'] = (...a) => (datos().getAssignmentsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getAssignmentsForAthlete']>;
export const getAthleteDietConfig: FuenteDeDatos['getAthleteDietConfig'] = (...a) => (datos().getAthleteDietConfig as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getAthleteDietConfig']>;
export const getAthleteNutritionConfig: FuenteDeDatos['getAthleteNutritionConfig'] = (...a) => (datos().getAthleteNutritionConfig as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getAthleteNutritionConfig']>;
export const getBodyMeasurementsForAthlete: FuenteDeDatos['getBodyMeasurementsForAthlete'] = (...a) => (datos().getBodyMeasurementsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getBodyMeasurementsForAthlete']>;
export const getBodyweightForAthlete: FuenteDeDatos['getBodyweightForAthlete'] = (...a) => (datos().getBodyweightForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getBodyweightForAthlete']>;
export const getCardioAssignmentsForAthlete: FuenteDeDatos['getCardioAssignmentsForAthlete'] = (...a) => (datos().getCardioAssignmentsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getCardioAssignmentsForAthlete']>;
export const getCardioSessionsForAthlete: FuenteDeDatos['getCardioSessionsForAthlete'] = (...a) => (datos().getCardioSessionsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getCardioSessionsForAthlete']>;
export const getCheckIns: FuenteDeDatos['getCheckIns'] = (...a) => (datos().getCheckIns as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getCheckIns']>;
export const getExerciseNotesForAthlete: FuenteDeDatos['getExerciseNotesForAthlete'] = (...a) => (datos().getExerciseNotesForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getExerciseNotesForAthlete']>;
export const getNotasRevision: FuenteDeDatos['getNotasRevision'] = (...a) => (datos().getNotasRevision as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getNotasRevision']>;
export const createNotaRevision: FuenteDeDatos['createNotaRevision'] = (...a) => (datos().createNotaRevision as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['createNotaRevision']>;
export const updateNotaRevision: FuenteDeDatos['updateNotaRevision'] = (...a) => (datos().updateNotaRevision as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['updateNotaRevision']>;
export const savePreparacionRevision: FuenteDeDatos['savePreparacionRevision'] = (...a) => (datos().savePreparacionRevision as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['savePreparacionRevision']>;
export const getPreparacionRevision: FuenteDeDatos['getPreparacionRevision'] = (...a) => (datos().getPreparacionRevision as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getPreparacionRevision']>;
export const getCoachClientTasks: FuenteDeDatos['getCoachClientTasks'] = (...a) => (datos().getCoachClientTasks as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getCoachClientTasks']>;
export const getDietCompletionLogsForAthlete: FuenteDeDatos['getDietCompletionLogsForAthlete'] = (...a) => (datos().getDietCompletionLogsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getDietCompletionLogsForAthlete']>;
export const getDietsForAthlete: FuenteDeDatos['getDietsForAthlete'] = (...a) => (datos().getDietsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getDietsForAthlete']>;
export const getDossier: FuenteDeDatos['getDossier'] = (...a) => (datos().getDossier as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getDossier']>;
export const getExercises: FuenteDeDatos['getExercises'] = (...a) => (datos().getExercises as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getExercises']>;
export const getFoodItems: FuenteDeDatos['getFoodItems'] = (...a) => (datos().getFoodItems as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getFoodItems']>;
export const getKnowledgeNotes: FuenteDeDatos['getKnowledgeNotes'] = (...a) => (datos().getKnowledgeNotes as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getKnowledgeNotes']>;
export const getMesocycles: FuenteDeDatos['getMesocycles'] = (...a) => (datos().getMesocycles as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getMesocycles']>;
export const getNutritionProgram: FuenteDeDatos['getNutritionProgram'] = (...a) => (datos().getNutritionProgram as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getNutritionProgram']>;
export const getOnboarding: FuenteDeDatos['getOnboarding'] = (...a) => (datos().getOnboarding as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getOnboarding']>;
export const getOnboardingTemplate: FuenteDeDatos['getOnboardingTemplate'] = (...a) => (datos().getOnboardingTemplate as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getOnboardingTemplate']>;
export const getPhotoAssignmentsForAthlete: FuenteDeDatos['getPhotoAssignmentsForAthlete'] = (...a) => (datos().getPhotoAssignmentsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getPhotoAssignmentsForAthlete']>;
export const getProgressPhotos: FuenteDeDatos['getProgressPhotos'] = (...a) => (datos().getProgressPhotos as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getProgressPhotos']>;
export const getQuestionnairesByCoach: FuenteDeDatos['getQuestionnairesByCoach'] = (...a) => (datos().getQuestionnairesByCoach as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getQuestionnairesByCoach']>;
export const getRecetasDeAtleta: FuenteDeDatos['getRecetasDeAtleta'] = uid => datos().getRecetasDeAtleta(uid);
export const getRecetario: FuenteDeDatos['getRecetario'] = () => datos().getRecetario();
export const getRecetaPorId: FuenteDeDatos['getRecetaPorId'] = id => datos().getRecetaPorId(id);
export const getCatalogoAlimentos: FuenteDeDatos['getCatalogoAlimentos'] = () => datos().getCatalogoAlimentos();
export const getFavoritasDelCoach: FuenteDeDatos['getFavoritasDelCoach'] = () => datos().getFavoritasDelCoach();
export const getPaquetesDeRecetas: FuenteDeDatos['getPaquetesDeRecetas'] = () => datos().getPaquetesDeRecetas();
export const getLimpiezaRecetario: FuenteDeDatos['getLimpiezaRecetario'] = () => datos().getLimpiezaRecetario();
export const getReglasDeReceta: FuenteDeDatos['getReglasDeReceta'] = email => datos().getReglasDeReceta(email);
export const getCrmContactos: FuenteDeDatos['getCrmContactos'] = () => datos().getCrmContactos();
export const getCrmServicios: FuenteDeDatos['getCrmServicios'] = () => datos().getCrmServicios();
export const getCrmPagos: FuenteDeDatos['getCrmPagos'] = () => datos().getCrmPagos();
export const getWeeklyMenusForAthlete: FuenteDeDatos['getWeeklyMenusForAthlete'] = email => datos().getWeeklyMenusForAthlete(email);
export const getRepartosGuardados: FuenteDeDatos['getRepartosGuardados'] = (...a) => (datos().getRepartosGuardados as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getRepartosGuardados']>;
export const getResponsesForAthlete: FuenteDeDatos['getResponsesForAthlete'] = (...a) => (datos().getResponsesForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getResponsesForAthlete']>;
export const getRoadmap: FuenteDeDatos['getRoadmap'] = (...a) => (datos().getRoadmap as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getRoadmap']>;
export const getStepsForAthlete: FuenteDeDatos['getStepsForAthlete'] = (...a) => (datos().getStepsForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getStepsForAthlete']>;
export const getTasksForAthlete: FuenteDeDatos['getTasksForAthlete'] = (...a) => (datos().getTasksForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getTasksForAthlete']>;
export const getUserProfileByEmail: FuenteDeDatos['getUserProfileByEmail'] = (...a) => (datos().getUserProfileByEmail as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getUserProfileByEmail']>;
export const getVolumeLandmarks: FuenteDeDatos['getVolumeLandmarks'] = (...a) => (datos().getVolumeLandmarks as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getVolumeLandmarks']>;
export const getWeeklyChallenge: FuenteDeDatos['getWeeklyChallenge'] = (...a) => (datos().getWeeklyChallenge as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getWeeklyChallenge']>;
export const getWeeklyChallengesForAthlete: FuenteDeDatos['getWeeklyChallengesForAthlete'] = (...a) => (datos().getWeeklyChallengesForAthlete as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getWeeklyChallengesForAthlete']>;
export const getWorkoutAssignments: FuenteDeDatos['getWorkoutAssignments'] = (...a) => (datos().getWorkoutAssignments as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getWorkoutAssignments']>;
export const getWorkoutAssignmentsByMesocycleIds: FuenteDeDatos['getWorkoutAssignmentsByMesocycleIds'] = (...a) => (datos().getWorkoutAssignmentsByMesocycleIds as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getWorkoutAssignmentsByMesocycleIds']>;
export const getWorkoutLogs: FuenteDeDatos['getWorkoutLogs'] = (...a) => (datos().getWorkoutLogs as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getWorkoutLogs']>;
export const getWorkouts: FuenteDeDatos['getWorkouts'] = (...a) => (datos().getWorkouts as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['getWorkouts']>;
export const isLocalBypassActive: FuenteDeDatos['isLocalBypassActive'] = (...a) => (datos().isLocalBypassActive as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['isLocalBypassActive']>;
export const saveCoachReport: FuenteDeDatos['saveCoachReport'] = (...a) => (datos().saveCoachReport as (...x: unknown[]) => unknown)(...a) as ReturnType<FuenteDeDatos['saveCoachReport']>;
