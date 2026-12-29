import { useDireccionDePestana } from './ui/internal/useDireccionDePestana';
import { nombreDeTransicion } from '../utils/transicionDeVista';
import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { pantallaDiferida } from '../utils/pantallaDiferida';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  UserProfile, WeightCheckIn, WorkoutAssignment, WorkoutLog,
  Diet, AthleteDietConfig, AthleteNutritionConfig, DietMode,
  PhotoAssignment,
  Questionnaire, QuestionnaireAssignment, QuestionnaireResponse,
  OnboardingData, WeekDay, OnboardingTemplateQuestion, WeeklyMenu,
} from '../types';
import { computeAdherenceScore, scoreStyle, SIN_DATOS_ADHERENCIA } from '../utils/adherence';
import { atletasActivos } from '../utils/atletas';
import { makeId } from './nutrition/dietHelpers';
import { computeAverageRir } from '../utils/rirStats';
import { avisosActivos } from '../utils/avisosDelCoach';
import { hoyIsoLocal } from '../utils/trainingWeek';
import { leerSexo } from '../utils/athleteProfileSignals';
import { calcPlanExpiry } from '../hooks/usePlanExpiry';
import { useToast } from '../hooks/useToast';
import { useAthleteWeight } from '../hooks/useAthleteWeight';
import {
  getWorkouts, getWorkoutAssignments,
  getWorkoutLogs,
  getExercises, seedExercisesIfEmpty, getDietsForAthlete,
  createDiet, deleteDiet,
  getAthleteNutritionConfig, saveAthleteNutritionConfig,
  getAthleteDietConfig, saveAthleteDietConfig, getProgressPhotos,
  updateUserProfile,
  getQuestionnairesByCoach, getAssignmentsForAthlete,
  getResponsesForAthlete,
  getPhotoAssignmentsForAthlete,
  getOnboarding,
  getOnboardingTemplate, getMesocycles, getCoachReportsForAthlete, getAiProposalsForAthlete,
  getWeeklyMenusForAthlete, getMenuCompletionLogsForAthlete, getAllUserProfilesOrThrow,
  getCoachClientTasks,
} from '../dbService';
/* 06-7. El Hub es la ruta más pesada del coach: ~1 MB, y buena parte es
   recharts entrando por Análisis y Entrenamientos. Los paneles se importaban
   en estático aunque el Hub solo pinta UNO cada vez —es una pantalla de
   pestañas—, así que abrir la ficha de un cliente para mirar el setup
   descargaba también los gráficos de correlaciones que quizá no se abren nunca.
   En diferido, cada pestaña trae lo suyo la primera vez que se toca.
   Desde el 16-09, Correlaciones y Análisis nutricional ya no son pestañas: sus
   paneles los monta Revisión (los titulares y el explorador dentro del bloque
   del cuerpo, la adherencia como bloque propio) y los micronutrientes se
   montan en Dietas, así que recharts entra con Revisión y con Entrenamientos,
   no con una pestaña propia. */
const ClientRoadmapPanel = pantallaDiferida('ClientRoadmapPanel', () => import('./ClientRoadmapPanel'));
const ClientFichaPanel = pantallaDiferida('ClientFichaPanel', () => import('./ClientFichaPanel'));
const ClientBodyPanel = pantallaDiferida('ClientBodyPanel', () => import('./ClientBodyPanel'));
const ClientDietsPanel = pantallaDiferida('ClientDietsPanel', () => import('./ClientDietsPanel'));
const SeguimientoPlanPanel = pantallaDiferida('SeguimientoPlanPanel', () => import('./plan/SeguimientoPlanPanel'));
const HojaDePeriodizacion = pantallaDiferida('HojaDePeriodizacion', () => import('./plan/HojaDePeriodizacion'));
const ClientWorkoutsPanel = pantallaDiferida('ClientWorkoutsPanel', () => import('./ClientWorkoutsPanel'));
const ClientCardioPanel = pantallaDiferida('ClientCardioPanel', () => import('./ClientCardioPanel'));
const ClientReviewsPanel = pantallaDiferida('ClientReviewsPanel', () => import('./ClientReviewsPanel'));
const ClientImplantacionPanel = pantallaDiferida('ClientImplantacionPanel', () => import('./implantacion/ClientImplantacionPanel'));
const ClientRevisionPanel = pantallaDiferida('ClientRevisionPanel', () => import('./revision/ClientRevisionPanel'));
import PendingTray from './PendingTray';
import ClientAlertsBar from './ClientAlertsBar';
import { Avatar, Badge, Tabs, Skeleton, Sheet, SearchField, ListRow, Icon, SegmentedControl } from './ui';
import FaseDelCliente from './FaseDelCliente';
import { coincideBusqueda } from '../utils/busqueda';
import { DEFAULT_KCAL_PER_STEP } from '../utils/nutritionConstants';

export type HubTab =
  | 'revision' | 'setup' | 'revisiones'
  | 'ficha' | 'cuerpo'
  | 'entrenamientos' | 'cardio' | 'dietas' | 'objetivo' | 'fases' | 'roadmap';
export const HUB_TABS: readonly HubTab[] = [
  'revision', 'revisiones', 'setup', 'ficha', 'cuerpo',
  'entrenamientos', 'cardio', 'dietas', 'objetivo', 'fases', 'roadmap',
];

/**
 * Pestañas que existieron y ya no. La URL vieja no se rompe: se redirige a la
 * pantalla que se quedó con su contenido. `analisis-nutricion` y
 * `correlaciones` se disolvieron dentro de Revisión el 16-09 (ver
 * ClientRevisionPanel); `analisis`, `analisis-entrenos` y `dashboard` son
 * restos anteriores que apuntaban al mismo sitio.
 */
export const PESTANAS_RETIRADAS: Record<string, HubTab> = {
  'analisis-nutricion': 'revision',
  correlaciones: 'revision',
  analisis: 'revision',
  // Reportes se retiró el 23-11-2026 (Dani): su sitio en «Hoy» lo ocupa
  // Objetivo. Un enlace viejo abre Objetivo.
  reportes: 'objetivo',
};

// Las 10 pestañas se agrupan en 3 zonas para responder a una pregunta distinta
// cada una: qué reviso y qué le mando (Hoy), quién es y cómo está (Atleta), qué
// programo (Plan). La URL sigue direccionando por HubTab — la zona es puramente
// de navegación/UI, así que los deep links y ClientSetupPanel.onGoToTab no
// cambian.
//
// La zona «Análisis» ya no existe (16-09, decisión de Dani). Tenía tres
// pestañas y ninguna contestaba a una pregunta entera: Correlaciones enseñaba
// los titulares del progreso —justo lo que se cuenta en el vídeo, pero a dos
// clics de la Revisión donde se cuenta—, y Análisis nutricional mezclaba
// adherencia (revisión) con verduras y micronutrientes (configuración de la
// dieta). Cada mitad se ha ido con su pregunta: los titulares y el explorador a
// Revisión › El cuerpo, la adherencia a Revisión › Adherencia y hábitos, los
// micronutrientes a Dietas.
//
// 23-11-2026 (Dani): Reportes sale del Hub y su hueco en «Hoy» lo ocupa
// Objetivo, que SIGUE también en «Plan»: el mismo panel en las dos zonas. Por
// eso la zona activa ya no se deduce solo de la pestaña (ver `tabEnZona`): si
// abres Objetivo desde Hoy, te quedas en Hoy.
type Zone = 'hoy' | 'atleta' | 'plan';
const ZONE_TABS: Record<Zone, HubTab[]> = {
  hoy: ['revision', 'revisiones', 'objetivo', 'setup'],
  atleta: ['ficha', 'cuerpo'],
  // Road map vive DENTRO de Objetivo (Dani, 28-10-2026: «objetivo es lo
  // principal para programar; el road map sale de los objetivos»). Su id de
  // pestaña se conserva para que los enlaces /roadmap sigan abriendo. Igual
  // `fases`: la periodización (fases, objetivo, kcal, semanas) se edita en
  // Objetivo › Plan, no en Dietas (Dani, 28-10: «los cambios se deberían
  // hacer desde objetivos no desde dieta, información»).
  plan: ['entrenamientos', 'cardio', 'dietas', 'objetivo'],
};
const ZONE_META: Record<Zone, { label: string; icon: string }> = {
  hoy: { label: 'Hoy', icon: 'today' },
  atleta: { label: 'Atleta', icon: 'person' },
  plan: { label: 'Plan', icon: 'event_note' },
};
const TAB_META: Record<HubTab, { label: string; icon: string }> = {
  revision:             { label: 'Revisión',       icon: 'query_stats' },
  setup:                { label: 'Setup',          icon: 'checklist' },
  revisiones:           { label: 'Revisiones',     icon: 'rate_review' },
  ficha:                { label: 'Ficha',          icon: 'badge' },
  cuerpo:               { label: 'Cuerpo',         icon: 'monitor_weight' },
  entrenamientos:       { label: 'Entrenamientos', icon: 'fitness_center' },
  cardio:               { label: 'Cardio',         icon: 'monitor_heart' },
  dietas:               { label: 'Dietas',         icon: 'nutrition' },
  objetivo:             { label: 'Objetivo',       icon: 'timeline' },
  fases:                { label: 'Plan',           icon: 'tune' },
  roadmap:              { label: 'Road map',       icon: 'map' },
};
/** ¿Se puede ver `tab` sin salir de `zone`? Plan y Road map son secciones de
 *  Objetivo: valen en cualquier zona que tenga Objetivo. */
function tabEnZona(tab: HubTab, zone: Zone): boolean {
  if (ZONE_TABS[zone].includes(tab)) return true;
  return (tab === 'fases' || tab === 'roadmap') && ZONE_TABS[zone].includes('objetivo');
}
function zoneOf(tab: HubTab): Zone {
  if (tab === 'roadmap' || tab === 'fases') return 'plan';
  return (Object.keys(ZONE_TABS) as Zone[]).find(z => ZONE_TABS[z].includes(tab)) ?? 'hoy';
}

interface ClientHubProps {
  key?: React.Key;
  athlete: UserProfile;
  coachId: string;
  coachEmail: string;
  checkins: WeightCheckIn[];
  onRefreshCheckIns: () => void;
  onBack: () => void;
  // Tab position is owned by the URL (see ClientsScreen) so refreshing or
  // deep-linking lands on the exact same tab instead of always resetting.
  activeTab: HubTab;
  onTabChange: (tab: HubTab) => void;
}

export default function ClientHub({
  athlete, coachId, coachEmail, checkins, onRefreshCheckIns, onBack,
  activeTab, onTabChange,
}: ClientHubProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // ── Selector de atleta — saltar a otro sin volver a /clients. Comparte la
  // clave de caché ['userProfiles'] con ClientsScreen/CommandPalette, así que
  // normalmente ya está en caché al llegar aquí.
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherSearch, setSwitcherSearch] = useState('');
  const { data: allProfiles = [] } = useQuery({
    queryKey: ['userProfiles'],
    queryFn: getAllUserProfilesOrThrow,
    enabled: switcherOpen,
  });
  const switcherAthletes = useMemo(() => {
    const q = switcherSearch.trim().toLowerCase();
    return atletasActivos(allProfiles)
      .filter(p => p.role === 'client' && p.email !== athlete.email)
      .filter(p => coincideBusqueda(p.displayName, q) || coincideBusqueda(p.email, q))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [allProfiles, switcherSearch, athlete.email]);

  // Consultas que solo alimentan UNA o unas pocas pestañas se activan solo
  // cuando esa pestaña está abierta — antes las ~19 consultas del Hub
  // disparaban todas de golpe al abrir la ficha, aunque la pestaña por
  // defecto sea "revisiones" (ClientsScreen.DEFAULT_HUB_TAB) y no necesite ni
  // la mitad. Lo que alimenta cabecera/PendingTray (siempre visibles) se
  // queda eager: assignments, athleteLogs, coachReports, aiProposals.
  const tabIn = (...tabs: HubTab[]): boolean => (tabs as HubTab[]).includes(activeTab);

  // ── Onboarding ─────────────────────────────────────────────────────────────
  const onboardingKey = ['onboarding', athlete.email] as const;
  const { data: onboardingData = null } = useQuery({
    queryKey: onboardingKey,
    queryFn: () => getOnboarding(athlete.email),
    enabled: tabIn('setup', 'ficha', 'dietas', 'fases'),
  });
  // ClientReviewsPanel writes through this (OnboardingForm / FoodPreferencesPanel
  // saves) without needing to know about react-query — same Dispatch-shaped API
  // it had before, now backed by the query cache instead of local state.
  const setOnboardingData = (updater: React.SetStateAction<OnboardingData | null>) =>
    queryClient.setQueryData<OnboardingData | null>(onboardingKey, prev =>
      typeof updater === 'function' ? (updater as (p: OnboardingData | null) => OnboardingData | null)(prev ?? null) : updater);

  const { data: onboardingTemplateDoc } = useQuery({
    queryKey: ['onboardingTemplate', coachEmail],
    queryFn: () => getOnboardingTemplate(coachEmail),
    enabled: tabIn('ficha'),
  });
  const onboardingTemplate: OnboardingTemplateQuestion[] = onboardingTemplateDoc?.questions ?? [];

  // ── Assignment state ───────────────────────────────────────────────────────
  const assignmentsKey = ['workoutAssignments', athlete.userId] as const;
  const { data: assignments = [] } = useQuery({
    queryKey: assignmentsKey,
    queryFn: () => getWorkoutAssignments({ uid: athlete.userId, email: athlete.email }),
  });
  const setAssignments = (updater: React.SetStateAction<WorkoutAssignment[]>) =>
    queryClient.setQueryData<WorkoutAssignment[]>(assignmentsKey, prev =>
      typeof updater === 'function' ? (updater as (p: WorkoutAssignment[]) => WorkoutAssignment[])(prev ?? []) : updater);

  // Shared ['workouts'] cache key with HomeScreen/MesocycleManager — no more
  // "only fetch if empty" guard needed, react-query's cache already dedupes.
  const { data: workouts = [] } = useQuery({
    queryKey: ['workouts'],
    queryFn: getWorkouts,
  });

  // ── Load history ───────────────────────────────────────────────────────────
  const athleteLogsKey = ['workoutLogs', athlete.email] as const;
  const { data: athleteLogs = [] } = useQuery({
    queryKey: athleteLogsKey,
    queryFn: () => getWorkoutLogs(athlete.email),
  });
  const setAthleteLogs = (updater: React.SetStateAction<WorkoutLog[]>) =>
    queryClient.setQueryData<WorkoutLog[]>(athleteLogsKey, prev =>
      typeof updater === 'function' ? (updater as (p: WorkoutLog[]) => WorkoutLog[])(prev ?? []) : updater);

  const { data: mesocycles = [] } = useQuery({
    queryKey: ['mesocycles', athlete.email],
    queryFn: () => getMesocycles(athlete.email),
    enabled: tabIn('setup', 'ficha', 'entrenamientos', 'revision'),
  });

  // Shared ['exercises'] cache key with MesocycleManager/CoachRoadmapView —
  // seeding only runs from whichever mount actually performs the fetch, same
  // as the old "if (exercises.length === 0)" guard only ever ran it once.
  const { data: exercises = [] } = useQuery({
    queryKey: ['exercises'],
    queryFn: () => seedExercisesIfEmpty().then(getExercises),
  });

  // ── Nutrition/diet ─────────────────────────────────────────────────────────
  // Self-managed diets ("Mis Dietas") are private to the athlete — the coach's
  // "Dietas disponibles" tab only lists/assigns diets the coach itself authored.
  // Deliberately a DIFFERENT key from plain ['dietsForAthlete', email]
  // (NutritionAnalysisPanel/CoachRoadmapView fetch that one unfiltered and
  // filter locally) — this one bakes the filter into the queryFn, so sharing
  // one key across both shapes would make whichever query wins the mount race
  // silently feed the wrong list to the other. The 'coachOnly' suffix keeps
  // this a separate cache entry (one extra read vs. true sharing, but correct).
  const athleteDietsKey = ['dietsForAthlete', athlete.email, 'coachOnly'] as const;
  const { data: athleteDiets = [] } = useQuery({
    queryKey: athleteDietsKey,
    queryFn: () => getDietsForAthlete(athlete.email).then(list => list.filter(d => !d.selfManaged)),
    enabled: tabIn('setup', 'dietas', 'fases'),
  });
  const setAthleteDiets = (updater: React.SetStateAction<Diet[]>) =>
    queryClient.setQueryData<Diet[]>(athleteDietsKey, prev =>
      typeof updater === 'function' ? (updater as (p: Diet[]) => Diet[])(prev ?? []) : updater);

  const athleteDietConfigKey = ['athleteDietConfig', athlete.email] as const;
  const { data: athleteDietConfig = null } = useQuery({
    queryKey: athleteDietConfigKey,
    queryFn: () => getAthleteDietConfig(athlete.email),
    enabled: tabIn('setup', 'dietas', 'fases'),
  });

  const nutritionConfigKey = ['athleteNutritionConfig', athlete.email] as const;
  const { data: nutritionConfig = null } = useQuery({
    queryKey: nutritionConfigKey,
    queryFn: () => getAthleteNutritionConfig(athlete.email),
    enabled: tabIn('setup', 'dietas', 'fases'),
  });

  // ── Photos ─────────────────────────────────────────────────────────────────
  const fotosActivas = tabIn('setup', 'cuerpo', 'revision');
  const { data: athletePhotos = [], isPending: loadingPhotosQuery } = useQuery({
    queryKey: ['progressPhotos', athlete.email],
    queryFn: () => getProgressPhotos(athlete.email),
    enabled: fotosActivas,
  });
  const loadingPhotos = fotosActivas && loadingPhotosQuery;

  // Weekly menu (recipe-first): list of drafts/published/archived — feeds both
  // the Dietas tab (editor state is local to ClientDietsPanel) and the menu
  // adherence rate computed there.
  const weeklyMenusKey = ['weeklyMenusForAthlete', athlete.email] as const;
  const { data: weeklyMenus = [] } = useQuery({
    queryKey: weeklyMenusKey,
    queryFn: () => getWeeklyMenusForAthlete(athlete.email),
    enabled: tabIn('dietas'),
  });
  const setWeeklyMenus = (updater: React.SetStateAction<WeeklyMenu[]>) =>
    queryClient.setQueryData<WeeklyMenu[]>(weeklyMenusKey, prev =>
      typeof updater === 'function' ? (updater as (p: WeeklyMenu[]) => WeeklyMenu[])(prev ?? []) : updater);

  const { data: menuCompletionLogs = [] } = useQuery({
    queryKey: ['menuCompletionLogsForAthlete', athlete.email],
    queryFn: () => getMenuCompletionLogsForAthlete(athlete.email),
    enabled: tabIn('dietas'),
  });

  // Plan duration — snapshot-diff dirty check, same pattern as NutritionScreen's
  // dietSnapshot/isDirty (src/components/NutritionScreen.tsx), so an edit here
  // can't be silently discarded by switching tabs or leaving the Hub.
  const planSnapshot = (start: string, months: number) => `${start}|${months}`;
  const [planStart, setPlanStart] = useState(athlete.planStartDate ?? '');
  const [planMonths, setPlanMonths] = useState<3 | 6 | 12>(athlete.planDurationMonths ?? 3);
  const [savedPlanSnapshot, setSavedPlanSnapshot] = useState(() => planSnapshot(athlete.planStartDate ?? '', athlete.planDurationMonths ?? 3));
  const [savingPlan, setSavingPlan] = useState(false);
  const isPlanDirty = planSnapshot(planStart, planMonths) !== savedPlanSnapshot;

  const confirmDiscardPlanChanges = () =>
    !isPlanDirty || window.confirm('Tienes cambios sin guardar en la duración del plan. ¿Continuar y descartarlos?');
  const guardedTabChange = (tab: HubTab) => { if (confirmDiscardPlanChanges()) onTabChange(tab); };
  const guardedBack = () => { if (confirmDiscardPlanChanges()) onBack(); };

  // Zona activa (nav de nivel 1) + última pestaña visitada por zona, para que
  // saltar entre zonas y volver no te devuelva siempre a la primera pestaña.
  const [activeZone, setActiveZone] = useState<Zone>(() => zoneOf(activeTab));
  const [lastTabByZone, setLastTabByZone] = useState<Partial<Record<Zone, HubTab>>>({});
  // Una pestaña que está en la zona activa (Objetivo, en Hoy y en Plan) no
  // te cambia de zona; si no está, se salta a la suya.
  useEffect(() => {
    const z = tabEnZona(activeTab, activeZone) ? activeZone : zoneOf(activeTab);
    setActiveZone(z);
    setLastTabByZone(prev => ({ ...prev, [z]: activeTab }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de pestaña
  }, [activeTab]);
  const goToZone = (zone: Zone) => {
    if (zone === activeZone) return;
    if (!confirmDiscardPlanChanges()) return;
    // La zona se fija aquí y no en el efecto: con Objetivo en dos zonas, la
    // pestaña puede ser la misma y entonces el efecto no salta.
    setActiveZone(zone);
    onTabChange(lastTabByZone[zone] ?? ZONE_TABS[zone][0]);
  };

  // Altura real del bloque sticky de pestañas (nav de zona + sub-pestañas si
  // la zona tiene más de una), medida y no escrita a mano: la segunda fila
  // solo existe a veces, así que la altura cambia según la zona. Publicada
  // como --hub-sticky-top para que paneles embebidos (p. ej. la barra de
  // intercambios de nutrición) se peguen justo debajo sin taparla.
  const subnavRef = useRef<HTMLDivElement>(null);
  const [subnavHeight, setSubnavHeight] = useState(0);
  useEffect(() => {
    const el = subnavRef.current;
    if (!el) return;
    const observer = new ResizeObserver(entries => {
      const h = entries[0]?.contentRect.height;
      if (h !== undefined) setSubnavHeight(h);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeZone]);

  // ── Questionnaires ─────────────────────────────────────────────────────────
  const coachQuestionnairesKey = ['questionnairesByCoach', coachId] as const;
  const { data: coachQuestionnaires = [] } = useQuery({
    queryKey: coachQuestionnairesKey,
    queryFn: () => getQuestionnairesByCoach(coachId),
    enabled: tabIn('revisiones', 'cuerpo', 'revision'),
  });
  const setCoachQuestionnaires = (updater: React.SetStateAction<Questionnaire[]>) =>
    queryClient.setQueryData<Questionnaire[]>(coachQuestionnairesKey, prev =>
      typeof updater === 'function' ? (updater as (p: Questionnaire[]) => Questionnaire[])(prev ?? []) : updater);

  const athleteQAssignmentsKey = ['assignmentsForAthlete', athlete.email] as const;
  const { data: athleteQAssignments = [] } = useQuery({
    queryKey: athleteQAssignmentsKey,
    queryFn: () => getAssignmentsForAthlete(athlete.email),
    enabled: tabIn('setup', 'revisiones'),
  });
  const setAthleteQAssignments = (updater: React.SetStateAction<QuestionnaireAssignment[]>) =>
    queryClient.setQueryData<QuestionnaireAssignment[]>(athleteQAssignmentsKey, prev =>
      typeof updater === 'function' ? (updater as (p: QuestionnaireAssignment[]) => QuestionnaireAssignment[])(prev ?? []) : updater);

  const athleteQResponsesKey = ['responsesForAthlete', athlete.email] as const;
  const { data: athleteQResponses = [] } = useQuery({
    queryKey: athleteQResponsesKey,
    queryFn: () => getResponsesForAthlete(athlete.email),
    enabled: tabIn('revisiones', 'cuerpo', 'revision'),
  });
  const setAthleteQResponses = (updater: React.SetStateAction<QuestionnaireResponse[]>) =>
    queryClient.setQueryData<QuestionnaireResponse[]>(athleteQResponsesKey, prev =>
      typeof updater === 'function' ? (updater as (p: QuestionnaireResponse[]) => QuestionnaireResponse[])(prev ?? []) : updater);

  // ── Photo check-in assignments ────────────────────────────────────────────
  const athletePhotoAssignmentsKey = ['photoAssignmentsForAthlete', athlete.email] as const;
  const { data: athletePhotoAssignments = [] } = useQuery({
    queryKey: athletePhotoAssignmentsKey,
    queryFn: () => getPhotoAssignmentsForAthlete(athlete.email),
    enabled: tabIn('setup', 'cuerpo'),
  });
  const setAthletePhotoAssignments = (updater: React.SetStateAction<PhotoAssignment[]>) =>
    queryClient.setQueryData<PhotoAssignment[]>(athletePhotoAssignmentsKey, prev =>
      typeof updater === 'function' ? (updater as (p: PhotoAssignment[]) => PhotoAssignment[])(prev ?? []) : updater);

  // ── Bodyweight logs (for Análisis tab) ────────────────────────────────────
  // Shared query key/hook with BodyweightPanel (writer) and CoachRoadmapView
  // (reader) — see src/hooks/useAthleteWeight.ts.
  const { logs: bodyweightLogs } = useAthleteWeight(athlete.email);

  // El sexo biológico sale de la anamnesis (una respuesta de cuestionario), y
  // lo necesitan el %grasa US Navy de Revisión y el de Correlaciones. Antes se
  // recalculaba dentro del render de Correlaciones; con dos consumidores, un
  // solo cálculo memoizado.
  const sexoDelAtleta = useMemo(
    () => leerSexo(athleteQResponses, coachQuestionnaires),
    [athleteQResponses, coachQuestionnaires],
  );

  // Reportes ya enviados al atleta (la pestaña se retiró el 23-11-2026): la
  // Ficha sigue enseñando cuándo se mandó el último.
  const { data: coachReports = [] } = useQuery({
    queryKey: ['coachReportsForAthlete', athlete.email],
    queryFn: () => getCoachReportsForAthlete(athlete.email),
  });
  // Propuestas del asistente IA pendientes de revisión — se aprueban/rechazan
  // desde las tarjetas del panel de chat (AiChatPanel), no aquí. Filter baked
  // into the queryFn to match AiChatPanel's identical query for this key.
  const { data: aiProposals = [] } = useQuery({
    queryKey: ['aiProposalsForAthlete', athlete.email],
    queryFn: () => getAiProposalsForAthlete(athlete.email).then(list => list.filter(p => p.status === 'proposed')),
  });

  const athleteCheckins = checkins.filter(
    c => c.userId === athlete.userId || c.email.toLowerCase() === athlete.email.toLowerCase()
  );

  const adherence = computeAdherenceScore(assignments, athleteCheckins);
  const adh        = adherence.hasData ? scoreStyle(adherence.score) : SIN_DATOS_ADHERENCIA;

  // ── Resumen del Hub (F3.13b) ──────────────────────────────────────────────
  // RIR medio de las últimas 4 semanas (rirStats.ts) — el peso más reciente lo
  // calcula ClientOverviewCard internamente con el mismo criterio.
  const avgRir = computeAverageRir(athleteLogs);
  // "Próxima revisión" del handoff = el próximo check-in que el coach aún no
  // ha revisado (sin feedback ni aprobar) — es exactamente lo que Revisiones
  // resuelve, así que el CTA salta directo ahí.
  const pendingCheckins = athleteCheckins.filter(c => !c.coachFeedback && !c.approved);

  // ── Exercise history ───────────────────────────────────────────────────────
  const getWorkout = (id: string) => workouts.find(w => w.id === id);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleToggleDiet = async (dietId: string) => {
    const current = athleteDietConfig ?? { athleteId: athlete.email, activeDietIds: [] };
    // Old docs can predate this field — never trust it to be present just because the type says so.
    const activeDietIds = current.activeDietIds ?? [];
    const next: AthleteDietConfig = {
      ...current,
      activeDietIds: activeDietIds.includes(dietId)
        ? activeDietIds.filter(id => id !== dietId)
        : [...activeDietIds, dietId],
    };
    queryClient.setQueryData(athleteDietConfigKey, next);
    await saveAthleteDietConfig(next).catch(err => { console.error(err); showToast('No se pudo guardar el cambio de dieta.'); });
  };

  const handleScheduleDay = async (day: WeekDay, dietId: string | null) => {
    const current = athleteDietConfig ?? { athleteId: athlete.email, activeDietIds: [] };
    const next: AthleteDietConfig = {
      ...current,
      weeklySchedule: { ...current.weeklySchedule, [day]: dietId },
    };
    queryClient.setQueryData(athleteDietConfigKey, next);
    await saveAthleteDietConfig(next).catch(err => { console.error(err); showToast('No se pudo guardar el calendario de dietas.'); });
  };

  /* Borrar una dieta del atleta. El documento se va, pero la referencia a él
     vive en OTRO sitio (AthleteDietConfig: activas + calendario semanal), así
     que hay que limpiarla en la MISMA escritura — encadenar onToggleDiet y
     onScheduleDay habría hecho varias, cada una leyendo el config de antes de
     la anterior y pisándose entre ellas. */
  const handleDeleteDiet = async (dietId: string) => {
    try {
      await deleteDiet(dietId);
    } catch (err) {
      console.error(err);
      showToast('No se pudo eliminar la dieta.');
      return;
    }
    setAthleteDiets(prev => prev.filter(d => d.id !== dietId));

    const current = athleteDietConfig;
    if (current) {
      const activeDietIds = (current.activeDietIds ?? []).filter(id => id !== dietId);
      const schedule = current.weeklySchedule ?? {};
      const weeklySchedule = Object.fromEntries(
        Object.entries(schedule).map(([day, id]) => [day, id === dietId ? null : id]),
      ) as AthleteDietConfig['weeklySchedule'];
      const next: AthleteDietConfig = { ...current, activeDietIds, weeklySchedule };
      queryClient.setQueryData(athleteDietConfigKey, next);
      await saveAthleteDietConfig(next).catch(err => {
        console.error(err);
        showToast('La dieta se borró, pero no se pudo actualizar la programación.');
      });
    }
    showToast('Dieta eliminada.', 'success');
  };

  /* Duplicar: copia inactiva y sin programar (los ids de comida se regeneran
     para que editar la copia no toque la original). Es el atajo para "esta
     misma dieta pero con un cambio", que hasta ahora obligaba a rehacerla. */
  const handleDuplicateDiet = async (diet: Diet) => {
    try {
      const copia = await createDiet({
        athleteId: diet.athleteId,
        name: `${diet.name} (copia)`,
        budget: { ...diet.budget },
        ...(diet.objetivo ? { objetivo: { ...diet.objetivo } } : {}),
        meals: diet.meals.map(m => ({
          ...m,
          id: makeId(),
          items: m.items.map(it => ({ ...it })),
        })),
        ...(diet.coachNote ? { coachNote: diet.coachNote } : {}),
        isDraft: false,
      });
      setAthleteDiets(prev => [...prev, copia]);
      showToast('Dieta duplicada.', 'success');
    } catch (err) {
      console.error(err);
      showToast('No se pudo duplicar la dieta.');
    }
  };

  const handleToggleDietMode = async (mode: DietMode) => {
    if (!nutritionConfig) return;
    const enabledModes = nutritionConfig.enabledModes ?? [];
    const already  = enabledModes.includes(mode);
    const updated  = already
      ? enabledModes.filter(m => m !== mode)
      : [...enabledModes, mode];
    if (updated.length === 0) return;
    const next: AthleteNutritionConfig = { ...nutritionConfig, enabledModes: updated };
    queryClient.setQueryData(nutritionConfigKey, next);
    await saveAthleteNutritionConfig(next).catch(err => { console.error(err); showToast('No se pudo guardar el modo de dieta.'); });
  };

  const handleSaveStepConfig = async (updates: Partial<Pick<AthleteNutritionConfig, 'stepGoal' | 'kcalPerStep'>>) => {
    const current = nutritionConfig ?? { athleteId: athlete.email, enabledModes: ['OMNIVORO'] as DietMode[] };
    const next: AthleteNutritionConfig = { ...current, ...updates };
    queryClient.setQueryData(nutritionConfigKey, next);
    await saveAthleteNutritionConfig(next).catch(err => { console.error(err); showToast('No se pudo guardar la configuración de pasos.'); });
  };

  const handleSavePlan = async () => {
    setSavingPlan(true);
    try {
      await updateUserProfile(athlete.userId, {
        planStartDate: planStart || undefined,
        planDurationMonths: planStart ? planMonths : undefined,
      });
      setSavedPlanSnapshot(planSnapshot(planStart, planMonths));
      showToast('Plan actualizado.', 'success');
    } catch (err) {
      console.error('Error guardando plan:', err);
      showToast('No se pudo guardar el plan.');
    } finally {
      setSavingPlan(false);
    }
  };

  const { daysLeft, weekNumber, totalWeeks } = calcPlanExpiry({ planStartDate: planStart, planDurationMonths: planMonths });
  // "Semana 11 de 24" (patrón HubFit) en vez de solo días restantes — dice
  // más al programar. El vencimiento, que sí es accionable/urgente, se queda
  // como texto secundario junto al email en vez de desaparecer del todo.
  const planBadge = daysLeft !== null ? (
    <Badge tone={daysLeft > 30 ? 'success' : daysLeft >= 0 ? 'warning' : 'danger'}>
      {weekNumber !== null && totalWeeks !== null ? `Semana ${weekNumber} de ${totalWeeks}` : (daysLeft >= 0 ? `Vence en ${daysLeft}d` : `Vencido hace ${-daysLeft}d`)}
    </Badge>
  ) : null;
  const planExpiryCaption = daysLeft !== null
    ? (daysLeft >= 0 ? `Vence en ${daysLeft}d` : `Vencido hace ${-daysLeft}d`)
    : null;

  // El editor que Implantación abre a pantalla completa sin salir del
  // recorrido. Es el MISMO componente que pinta la pestaña, montado en una
  // hoja: por eso `panelDePestana` es una función y no JSX suelto.
  const [editorEnHoja, setEditorEnHoja] = useState<HubTab | null>(null);

  // Los recordatorios vencidos de ESTE cliente, para la cabecera. Comparte
  // clave con Implantación, así que no añade lectura: si esa pestaña ya las
  // trajo, esto las lee de la caché; si no, las trae una vez y las reutiliza.
  const { data: tareasDelCliente = [] } = useQuery({
    queryKey: ['coachClientTasks', athlete.email],
    queryFn: () => getCoachClientTasks(athlete.email),
    enabled: tabIn('setup'),
  });
  const avisosVencidos = useMemo(
    () => avisosActivos(tareasDelCliente, hoyIsoLocal()).filter(a => a.estado !== 'proximo'),
    [tareasDelCliente],
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  const panelDePestana = (pestana: HubTab): React.ReactNode => {
    switch (pestana) {

      /* ── Tab: Revisión ───────────────────────────────────────────────────
          La pantalla de un vistazo: lo que Dani mira (y graba por fuera) para
          contarle al atleta cómo va. No sustituye a Revisiones ni a Reportes
          —que siguen en su sitio—, junta en una sola pantalla lo que estaba
          repartido en cinco. */
      case 'revision':
        return (
        <ClientRevisionPanel
          key={athlete.email}
          athlete={athlete}
          logs={athleteLogs}
          exercises={exercises}
          mesocycles={mesocycles}
          photos={athletePhotos}
          bodyweightLogs={bodyweightLogs}
          sexo={sexoDelAtleta}
          checkins={athleteCheckins}
          questionnaires={coachQuestionnaires}
          responses={athleteQResponses}
          assignments={assignments}
          onGoToTab={guardedTabChange}
        />
      );

      /* ── Tab: Setup ──────────────────────────────────────────────────────── */
      case 'setup':
        return (
        <ClientImplantacionPanel
          key={athlete.email}
          onAbrirEditor={setEditorEnHoja}
          athlete={athlete}
          checkins={athleteCheckins}
          onboarding={onboardingData}
          mesocycles={mesocycles}
          workoutAssignments={assignments}
          diets={athleteDiets}
          dietConfig={athleteDietConfig}
          nutritionConfig={nutritionConfig}
          qAssignments={athleteQAssignments}
          photoAssignments={athletePhotoAssignments}
          photos={athletePhotos}
          workoutLogs={athleteLogs}
          onGoToTab={guardedTabChange}
        />
      );

      /* ── Tab: Revisiones ────────────────────────────────────────────────── */
      case 'revisiones':
        return (
        <ClientReviewsPanel
          key={athlete.email}
          athlete={athlete}
          coachId={coachId}
          athleteCheckins={athleteCheckins}
          onRefreshCheckIns={onRefreshCheckIns}
          athleteQResponses={athleteQResponses}
          setAthleteQResponses={setAthleteQResponses}
          coachQuestionnaires={coachQuestionnaires}
          setCoachQuestionnaires={setCoachQuestionnaires}
          athleteQAssignments={athleteQAssignments}
          setAthleteQAssignments={setAthleteQAssignments}
        />
      );

      /* ── Tab: Ficha ───────────────────────────────────────────────────── */
      /* Un solo componente. Antes se montaban DOS aquí (DossierPanel y
          ClientFichaPanel), diseñados sin mirarse, con la nota del coach y la
          lista de actividad duplicadas cada una en el suyo. ClientFichaPanel
          es ahora el dueño de la ficha entera y monta la ficha viva por dentro
          — ver la cabecera de ese archivo para el orden de los 4 bloques. */
      case 'ficha':
        return (
        <ClientFichaPanel
          key={athlete.email}
          athlete={athlete}
          onboardingData={onboardingData}
          setOnboardingData={setOnboardingData}
          onboardingTemplate={onboardingTemplate}
          planStart={planStart}
          onPlanStartChange={setPlanStart}
          planMonths={planMonths}
          onPlanMonthsChange={setPlanMonths}
          savingPlan={savingPlan}
          onSavePlan={handleSavePlan}
          mesocycles={mesocycles}
          checkins={athleteCheckins}
          coachReports={coachReports}
          athleteLogs={athleteLogs}
          bodyweightLogs={bodyweightLogs}
          adherenceScore={adherence.hasData ? adherence.score : null}
          adherenceStyle={adh}
          averageRir={avgRir}
        />
      );

      /* ── Tab: Cuerpo ──────────────────────────────────────────────────── */
      case 'cuerpo':
        return (
        <ClientBodyPanel
          key={athlete.email}
          athlete={athlete}
          athletePhotos={athletePhotos}
          loadingPhotos={loadingPhotos}
          athletePhotoAssignments={athletePhotoAssignments}
          setAthletePhotoAssignments={setAthletePhotoAssignments}
          athleteQResponses={athleteQResponses}
          coachQuestionnaires={coachQuestionnaires}
          bodyweightLogs={bodyweightLogs}
        />
      );

      /* ── Tab: Entrenamientos ───────────────────────────────────────────── */
      case 'entrenamientos':
        return (
        <ClientWorkoutsPanel
          athlete={athlete}
          coachId={coachId}
          mesocycles={mesocycles}
          athleteLogs={athleteLogs}
          setAthleteLogs={setAthleteLogs}
          exercises={exercises}
          onboardingData={onboardingData}
          assignments={assignments}
          setAssignments={setAssignments}
          workouts={workouts}
          getWorkout={getWorkout}
        />
      );

      /* ── Tab: Cardio ───────────────────────────────────────────────────── */
      case 'cardio':
      return <ClientCardioPanel athlete={athlete} />;

      /* ── Tab: Dietas ───────────────────────────────────────────────────── */
      case 'dietas':
        return (
        <ClientDietsPanel
          athlete={athlete}
          coachId={coachId}
          onboardingData={onboardingData}
          setOnboardingData={setOnboardingData}
          athleteDiets={athleteDiets}
          setAthleteDiets={setAthleteDiets}
          athleteDietConfig={athleteDietConfig}
          nutritionConfig={nutritionConfig}
          weeklyMenus={weeklyMenus}
          setWeeklyMenus={setWeeklyMenus}
          menuCompletionLogs={menuCompletionLogs}
          onToggleDiet={handleToggleDiet}
          onDeleteDiet={handleDeleteDiet}
          onDuplicateDiet={handleDuplicateDiet}
          onScheduleDay={handleScheduleDay}
          onToggleDietMode={handleToggleDietMode}
          onSaveStepConfig={handleSaveStepConfig}
          onEditarPlan={() => guardedTabChange('fases')}
        />
      );

      /* ── Tab: Objetivo — seguimiento, el plan de fases y el Road map ──── */
      case 'objetivo':
      case 'fases':
      case 'roadmap':
        return (
        <div className="space-y-4">
          <SegmentedControl
            label="Secciones de Objetivo"
            value={activeTab}
            onChange={v => guardedTabChange(v as HubTab)}
            options={[
              { value: 'objetivo', label: 'Seguimiento' },
              { value: 'fases', label: 'Plan' },
              { value: 'roadmap', label: 'Road map' },
            ]}
          />
          {activeTab === 'objetivo' && <SeguimientoPlanPanel athlete={athlete} />}
          {activeTab === 'fases' && (
            <HojaDePeriodizacion
              athleteEmail={athlete.email}
              athleteName={athlete.displayName}
              diets={athleteDiets}
              onboarding={onboardingData}
              currentWeightKg={bodyweightLogs.length > 0 ? bodyweightLogs[bodyweightLogs.length - 1].weight : onboardingData?.weightKg}
              stepGoal={nutritionConfig?.stepGoal ?? 8000}
              kcalPerStep={nutritionConfig?.kcalPerStep ?? DEFAULT_KCAL_PER_STEP}
              onDietsChanged={() => { queryClient.invalidateQueries({ queryKey: athleteDietsKey }); }}
            />
          )}
          {activeTab === 'roadmap' && (
            <ClientRoadmapPanel
              athleteEmail={athlete.email}
              coachId={coachId}
              onGoToTab={tab => { setActiveZone('plan'); guardedTabChange(tab); }}
            />
          )}
        </div>
      );

      default:
        return null;
    }
  };

  // P3: el panel entra desde el lado hacia el que te mueves (solo entre pestañas vecinas de la misma zona).
  const direccion = useDireccionDePestana(ZONE_TABS[activeZone] as readonly string[], activeTab);
  return (
    <div className="pantalla space-y-6">
      {/* Header */}
      <div className="pb-4 space-y-4">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={guardedBack}
            className="p-1 px-3 bg-raised hover:bg-raised text-accent-ink border border-hairline text-label font-sans rounded-control flex items-center gap-1 active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
          >
            <span className="material-symbols-outlined text-body-s">arrow_back</span>
            Clientes
          </button>
          <button
            onClick={() => { if (confirmDiscardPlanChanges()) setSwitcherOpen(true); }}
            title="Cambiar de atleta"
            aria-label="Cambiar de atleta"
            className="p-1 px-2 bg-raised hover:bg-raised text-ink-2 hover:text-accent-ink border border-hairline rounded-control flex items-center active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
          >
            <span className="material-symbols-outlined text-body-s">swap_horiz</span>
          </button>
          <Avatar src={athlete.avatarUrl} name={athlete.displayName} className="w-11 h-11 rounded-full border border-accent/30 object-cover" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display font-black uppercase text-ink text-title-l leading-tight tracking-tight" style={{ viewTransitionName: nombreDeTransicion('atleta', athlete.userId) }}>{athlete.displayName}</h1>
              {planBadge}
              <FaseDelCliente athleteEmail={athlete.email} logs={athleteLogs} />
            </div>
            <p className="font-mono text-caption text-ink-2">
              {athlete.email}
              {planExpiryCaption && <span className="text-ink-3"> · {planExpiryCaption}</span>}
            </p>
          </div>
        </div>

        {/* Lo urgente, siempre visible sea cual sea la pestaña. Lo
            descriptivo (KPIs, fase, objetivo, nota, últimos cambios) vive
            ahora en la pestaña Ficha — ver ClientFichaPanel. */}
        <ClientAlertsBar
          avisosVencidos={avisosVencidos}
          onGoToImplantacion={() => guardedTabChange('setup')}
          planUnpublished={assignments.length === 0}
          pendingReviewsCount={pendingCheckins.length}
          onGoToEntrenamientos={() => guardedTabChange('entrenamientos')}
          onGoToRevisiones={() => guardedTabChange('revisiones')}
        />
      </div>

      {/* Pendientes de hoy — lo accionable, independiente de la zona/pestaña activa */}
      <PendingTray
        athleteLogs={athleteLogs}
        getWorkout={getWorkout}
        aiProposals={aiProposals}
        onGoToNotes={() => { setActiveZone('plan'); guardedTabChange('entrenamientos'); }}
        onGoToAiProposals={() => navigate('/propuestas')}
      />

      {/* Nav de zonas (nivel 1). z-subnav, no z-sticky: los paneles que se
          montan dentro (matriz de series, barra de intercambios…) también
          usan sticky con z-sticky, y a igualdad de z-index gana el que va
          después en el DOM — las pestañas quedaban tapadas por su propio
          contenido. */}
      <div ref={subnavRef} className="sticky top-[var(--header-h)] z-[var(--z-subnav)] bg-bg/[0.98] backdrop-blur-sm space-y-2 ">
        <Tabs
          items={(Object.keys(ZONE_TABS) as Zone[]).map(zone => ({ id: zone, label: ZONE_META[zone].label, icon: ZONE_META[zone].icon }))}
          value={activeZone}
          onChange={id => goToZone(id as Zone)}
          label="Zonas del cliente"
        />

        {/* Sub-tabs de la zona activa (solo si tiene más de una) */}
        {ZONE_TABS[activeZone].length > 1 && (
          <Tabs
            items={ZONE_TABS[activeZone].map(tab => ({ id: tab, label: TAB_META[tab].label, icon: TAB_META[tab].icon }))}
            value={activeTab === 'roadmap' || activeTab === 'fases' ? 'objetivo' : activeTab}
            onChange={id => guardedTabChange(id as HubTab)}
            label="Secciones de la zona"
          />
        )}
      </div>

      {/* Un solo Suspense para las diez pestañas: solo hay una montada a la
          vez, así que diez serían diez veces el mismo hueco.
          --hub-sticky-top: publica dónde termina el bloque sticky de arriba
          para que paneles embebidos con su propio sticky (p. ej. la barra de
          intercambios de nutrición) se peguen justo debajo, sin taparlo. */}
      <div style={{ ['--hub-sticky-top' as string]: `calc(var(--header-h) + ${subnavHeight}px)` } as React.CSSProperties}>
      <Suspense fallback={<Skeleton className="w-full h-64 rounded-surface" />}>
      {/* Un solo sitio que decide qué componente pinta cada pestaña.
          Antes era una cascada de `{activeTab === 'x' && <Panel .../>}` en el
          JSX. Es una función porque el MISMO panel se monta ahora en dos
          sitios: en la pestaña, y dentro de la hoja a pantalla completa que
          abre Implantación para que el coach no tenga que salirse del
          recorrido. Duplicar el JSX habría significado duplicar veinte props
          por panel y que los dos se desincronizaran a la primera. */}
      {/* `key`: al cambiar de pestaña el panel se remonta y entra escalonado (`.pantalla` en su raíz). */}
      <div key={`${activeZone}/${activeTab}`} className={direccion}>{panelDePestana(activeTab)}</div>

      {/* ── El editor a pantalla completa ──────────────────────────────────
          Implantación abre aquí el editor de verdad del paso en el que está el
          coach, y al cerrarlo vuelve al mismo sitio del recorrido. Es lo que
          permite montar un mes entero sin salirse de la pestaña, que era la
          queja de fondo: antes cada ítem te echaba a otra pantalla. */}
      <Sheet
        open={editorEnHoja !== null}
        onClose={() => setEditorEnHoja(null)}
        title={editorEnHoja ? TAB_META[editorEnHoja].label : ''}
        size="xl"
        alto="completo"
      >
        <Suspense fallback={<Skeleton className="w-full h-64 rounded-surface" />}>
          {editorEnHoja && panelDePestana(editorEnHoja)}
        </Suspense>
      </Sheet>
      </Suspense>
      </div>

      {/* Selector de atleta — la key={athlete.email} del padre (ClientsScreen)
          ya garantiza un remonte limpio del Hub entero al navegar aquí. */}
      {switcherOpen && (
        <Sheet open onClose={() => setSwitcherOpen(false)} title="Cambiar de atleta" size="m">
          <div className="space-y-3">
            <SearchField value={switcherSearch} onChange={setSwitcherSearch} placeholder="Buscar atleta..." label="Buscar atleta" />
            <div className="space-y-1">
              {switcherAthletes.length === 0 ? (
                <p className="font-sans text-body-s text-ink-2 text-center py-6">Ningún atleta coincide.</p>
              ) : switcherAthletes.map(a => (
                <ListRow
                  key={a.userId}
                  title={a.displayName}
                  subtitle={a.email}
                  leading={<Avatar src={a.avatarUrl} name={a.displayName} className="w-9 h-9 rounded-full object-cover flex-shrink-0" />}
                  trailing={<Icon name="chevron_right" size="m" className="text-ink-4" />}
                  onClick={() => { setSwitcherOpen(false); navigate(`/clients/${encodeURIComponent(a.email)}`); }}
                />
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
