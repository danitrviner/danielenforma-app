import RecetasDelAtletaPanel from './RecetasDelAtletaPanel';
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  UserProfile, OnboardingData, Diet, AthleteDietConfig, AthleteNutritionConfig,
  DietMode, WeekDay, WeeklyMenu, MenuCompletionLog,
} from '../types';
import { isMenuStale } from '../utils/menuEngine';
import { computeMenuAdherenceRate } from '../utils/nutritionAnalysis';
import { DEFAULT_KCAL_PER_STEP } from '../utils/nutritionConstants';
import { buildPhaseEnergyPlans } from '../utils/nutritionPeriodization';
import { objetivoDeFase } from '../utils/objetivoDeFase';
import { OBJETIVO_LABEL } from '../utils/verificacionObjetivo';
import { isDietPending } from '../utils/exchangeHelpers';
import { objetivoDeDieta } from '../utils/macrosLegado';
import { SLOT_LABEL, HUNGER_PROFILE_LABEL } from '../utils/mealDistribution';
import { getDietsForAthlete, deleteWeeklyMenu, getWeeklyMenusForAthlete, getNutritionProgram, computeActivePhase, updateAiProposal } from '../dbService';
import { appendDossierFacts } from '../db/dossier';
import { recogerBorradorDeDieta } from '../ai/borradorDieta';
import NutritionPlansScreen from './NutritionPlansScreen';
import RespuestasDelAlta from './RespuestasDelAlta';
import WeeklyMenuEditor from './WeeklyMenuEditor';
import FoodPreferencesPanel from './FoodPreferencesPanel';
import MisCaprichosPanel from './MisCaprichosPanel';
import LibertadDelMenu from './LibertadDelMenu';
import MicronutrientesPanel from './MicronutrientesPanel';
import { EmptyState, SegmentedControl, Dialog, Button } from './ui';

import { useConfirm } from '../hooks/useConfirm';
import { hoyIsoLocal, diasEntreFechas } from '../utils/trainingWeek';
const GOAL_BODY_LABELS: Record<string, string> = {
  aumentar_musculo: 'Aumentar músculo',
  reducir_grasa:    'Reducir grasa',
  mantener:         'Mantener',
};

type SubView = 'programacion' | 'info';
const SUBVIEW_KEY = 'enforma_coach_diets_subview';
const readSubView = (): SubView => {
  try { return localStorage.getItem(SUBVIEW_KEY) === 'info' ? 'info' : 'programacion'; }
  catch { return 'programacion'; }
};

const DIET_MODE_LABELS: Record<DietMode, string> = {
  OMNIVORO:  'Omnívoro',
  VEGANO:    'Vegano',
  SIN_PESAR: 'Sin pesar',
};

const WEEK_DAYS: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WEEK_DAY_SHORT: Record<WeekDay, string> = { mon: 'L', tue: 'M', wed: 'X', thu: 'J', fri: 'V', sat: 'S', sun: 'D' };
const WEEK_DAY_FULL: Record<WeekDay, string> = {
  mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves',
  fri: 'Viernes', sat: 'Sábado', sun: 'Domingo',
};

interface Props {
  athlete: UserProfile;
  coachId: string;
  onboardingData: OnboardingData | null;
  setOnboardingData: React.Dispatch<React.SetStateAction<OnboardingData | null>>;
  athleteDiets: Diet[];
  setAthleteDiets: React.Dispatch<React.SetStateAction<Diet[]>>;
  athleteDietConfig: AthleteDietConfig | null;
  nutritionConfig: AthleteNutritionConfig | null;
  weeklyMenus: WeeklyMenu[];
  setWeeklyMenus: React.Dispatch<React.SetStateAction<WeeklyMenu[]>>;
  menuCompletionLogs: MenuCompletionLog[];
  onToggleDiet: (dietId: string) => void;
  onDeleteDiet: (dietId: string) => Promise<void> | void;
  onDuplicateDiet: (diet: Diet) => Promise<void> | void;
  onScheduleDay: (day: WeekDay, dietId: string | null) => void;
  onToggleDietMode: (mode: DietMode) => void;
  onSaveStepConfig: (updates: Partial<Pick<AthleteNutritionConfig, 'stepGoal' | 'kcalPerStep'>>) => void;
  /** Abre Objetivo › Plan, donde se editan las fases (ya no aquí). */
  onEditarPlan: () => void;
}

export default function ClientDietsPanel({
  athlete, coachId, onboardingData, setOnboardingData, athleteDiets, setAthleteDiets, athleteDietConfig,
  nutritionConfig, weeklyMenus, setWeeklyMenus, menuCompletionLogs,
  onToggleDiet, onDeleteDiet, onDuplicateDiet, onScheduleDay, onToggleDietMode, onSaveStepConfig, onEditarPlan,
}: Props) {
  // Diet editor state: undefined = closed, null = create new, Diet = edit existing
  const [dietEditorDiet, setDietEditorDiet] = useState<Diet | null | undefined>(undefined);
  const queryClient = useQueryClient();

  /* Propuesta de dieta de la IA abierta aquí para tocarla de verdad.
     El botón "Abrir en el editor de dietas" del panel del asistente deja el
     borrador y navega hasta aquí; se recoge una sola vez al montar. El id vacío
     hace que el editor la trate como dieta nueva: al guardar, la crea. */
  const [propuestaAbierta, setPropuestaAbierta] = useState<string | null>(null);
  useEffect(() => {
    const borrador = recogerBorradorDeDieta(athlete.email);
    if (!borrador) return;
    setPropuestaAbierta(borrador.proposalId);
    setDietEditorDiet({ id: '', ...borrador.diet } as Diet);
  }, [athlete.email]);

  /* Borrar y duplicar dietas desde esta lista. Hasta ahora el único botón era
     "Editar": una dieta creada aquí no se podía quitar ni copiar sin salir a la
     pantalla de Nutrición del coach, así que en la práctica se acumulaban. */
  const { confirm, ConfirmDialog } = useConfirm();
  const [dietPendingDelete, setDietPendingDelete] = useState<Diet | null>(null);
  const [dietBusyId, setDietBusyId] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    const dt = dietPendingDelete;
    if (!dt) return;
    setDietBusyId(dt.id);
    try { await onDeleteDiet(dt.id); }
    finally { setDietBusyId(null); setDietPendingDelete(null); }
  };

  const handleDuplicate = async (dt: Diet) => {
    setDietBusyId(dt.id);
    try { await onDuplicateDiet(dt); }
    finally { setDietBusyId(null); }
  };

  const [subView, setSubView] = useState<SubView>(readSubView);
  const changeSubView = (v: string) => {
    setSubView(v as SubView);
    try { localStorage.setItem(SUBVIEW_KEY, v); } catch { /* noop */ }
  };

  // T12 (18-08). Misma clave de caché que NutritionPeriodizationPanel
  // (['nutritionProgram', email]), que vive en Objetivo › Plan: al volver de
  // allí no es una lectura nueva.
  const { data: nutritionProgram = null } = useQuery({
    queryKey: ['nutritionProgram', athlete.email],
    queryFn: () => getNutritionProgram(athlete.email),
  });
  const activePhase = useMemo(
    () => nutritionProgram ? computeActivePhase(nutritionProgram, hoyIsoLocal()) : null,
    [nutritionProgram]
  );
  const resumenFase = useMemo(() => {
    if (!nutritionProgram || !activePhase) return null;
    const idx = nutritionProgram.phases.indexOf(activePhase);
    const tramo = buildPhaseEnergyPlans(nutritionProgram, athleteDiets)[idx];
    const objetivo = objetivoDeFase(nutritionProgram, idx);
    return {
      semana: Math.floor(diasEntreFechas(tramo.startDate, hoyIsoLocal()) / 7) + 1,
      semanas: activePhase.weeks,
      kcal: tramo.targetKcal,
      objetivo: objetivo ? OBJETIVO_LABEL[objetivo.tipo] : null,
    };
  }, [nutritionProgram, activePhase, athleteDiets]);

  // Weekly menu (recipe-first): editor state. undefined = editor closed,
  // 'new' = fresh generation, WeeklyMenu = editing/reviewing an existing one.
  const [menuEditor, setMenuEditor] = useState<'new' | WeeklyMenu | undefined>(undefined);
  const [showSwapHistory, setShowSwapHistory] = useState(false);

  const reloadWeeklyMenus = () => {
    getWeeklyMenusForAthlete(athlete.email).then(setWeeklyMenus).catch(console.error);
  };

  const publishedMenu = weeklyMenus.find(m => m.status === 'published') ?? null;
  const menuAdherence = useMemo(
    () => computeMenuAdherenceRate(menuCompletionLogs, publishedMenu),
    [menuCompletionLogs, publishedMenu],
  );

  // Diets scheduled across the week (día A/B/C) that the athlete hasn't finished
  // filling in yet — surfaced so the coach knows who still owes the athlete nothing,
  // but the athlete still owes themselves food items to hit the budget assigned.
  const pendingScheduledDiets = useMemo(() => {
    const scheduledIds = new Set(Object.values(athleteDietConfig?.weeklySchedule ?? {}).filter((id): id is string => typeof id === 'string'));
    return athleteDiets.filter(d => scheduledIds.has(d.id) && isDietPending(d));
  }, [athleteDiets, athleteDietConfig]);

  return menuEditor !== undefined ? (
    /* ── Weekly menu editor (recipe-first generator) ── */
    <div className="space-y-4">
    <RespuestasDelAlta onboarding={onboardingData} tema="nutricion" />
    <WeeklyMenuEditor
      athleteEmail={athlete.email}
      athleteUid={athlete.userId}
      coachId={coachId}
      onboarding={onboardingData}
      diets={athleteDiets}
      dietConfig={athleteDietConfig}
      nutritionConfig={nutritionConfig}
      initialMenu={menuEditor === 'new' ? undefined : menuEditor}
      onSaved={() => { setMenuEditor(undefined); reloadWeeklyMenus(); }}
      onCancel={() => { setMenuEditor(undefined); reloadWeeklyMenus(); }}
    />
    </div>
  ) : dietEditorDiet !== undefined ? (
    /* ── Diet editor (embedded NutritionPlansScreen) ── */
    <div className="space-y-4">
    <RespuestasDelAlta onboarding={onboardingData} tema="nutricion" />
    <NutritionPlansScreen
      coachId={coachId}
      athleteEmail={athlete.email}
      embeddedDiet={dietEditorDiet}
      onboardingData={onboardingData}
      nutritionProgram={nutritionProgram}
      activePhase={activePhase}
      onSaved={async (saved) => {
        setDietEditorDiet(undefined);
        // Si lo que se acaba de guardar venía de una propuesta, la propuesta
        // queda aprobada aquí: es donde de verdad ha terminado. Cerrarla en el
        // panel al pulsar "Abrir en el editor" habría dado por buena una dieta
        // que Dani todavía no había visto.
        if (propuestaAbierta) {
          const id = propuestaAbierta;
          setPropuestaAbierta(null);
          updateAiProposal(id, {
            status: 'approved', reviewedAt: new Date().toISOString(), resultEntityId: saved.id,
          }).catch(console.error);
          appendDossierFacts(athlete.email, [{
            at: new Date().toISOString(),
            kind: 'aprobacion',
            text: `Dieta "${saved.name}" aprobada desde el editor (Dani la retocó allí antes de guardarla)`,
            proposalId: id,
          }]).catch(console.error);
          queryClient.invalidateQueries({ queryKey: ['aiProposalsForAthlete', athlete.email] });
        }
        getDietsForAthlete(athlete.email)
          .then(diets => setAthleteDiets(diets.filter(d => !d.selfManaged)))
          .catch(console.error);
      }}
      onCancelled={() => { setPropuestaAbierta(null); setDietEditorDiet(undefined); }}
    />
    </div>
  ) : (
    /* ── Diet list + config ── */
    <div className="pantalla space-y-6">
      <SegmentedControl
        label="Vista de dietas"
        options={[{ value: 'programacion', label: 'Programación' }, { value: 'info', label: 'Información' }]}
        value={subView}
        onChange={changeSubView}
      />

      {/* La periodización (fases, objetivo, kcal, semanas) se edita en
          Objetivo › Plan (Dani, 28-10-2026). Aquí solo su resumen, para
          programar las dietas sabiendo en qué fase está. */}
      <div className="bg-surface border border-hairline rounded-surface px-5 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0 space-y-0.5">
          <p className="font-sans text-caption text-ink-3">Plan nutricional</p>
          {resumenFase && activePhase ? (
            <p className="font-sans text-body-s text-ink-2">
              <span className="text-ink font-bold">{activePhase.name}</span>
              {resumenFase.objetivo && resumenFase.objetivo !== activePhase.name && <> · {resumenFase.objetivo}</>}
              {' · '}semana {resumenFase.semana} de {resumenFase.semanas}
              {resumenFase.kcal != null && <> · <span className="font-mono text-accent-ink">{`${resumenFase.kcal.toLocaleString('es-ES')}\u00a0kcal`}</span></>}
            </p>
          ) : (
            <p className="font-sans text-body-s text-ink-2">
              {nutritionProgram ? 'Sin fase en curso hoy.' : 'Sin periodización todavía.'}
              {onboardingData?.goalBody && <> Objetivo de la ficha: <span className="text-ink font-bold">{GOAL_BODY_LABELS[onboardingData.goalBody] ?? onboardingData.goalBody}</span></>}
            </p>
          )}
        </div>
        <Button variant="secondary" size="s" icon="timeline" onClick={onEditarPlan}>
          {nutritionProgram ? 'Editar en Objetivo' : 'Crear en Objetivo'}
        </Button>
      </div>

      <RespuestasDelAlta onboarding={onboardingData} tema="nutricion" />

      {subView === 'programacion' && (
      <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
            <span className="material-symbols-outlined text-accent-ink text-body-s">nutrition</span>
            Dietas disponibles
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => setDietEditorDiet(null)}
              className="flex items-center gap-2 px-3 py-2 bg-accent text-on-accent font-sans text-caption font-bold uppercase rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
            >
              <span className="material-symbols-outlined text-body-s">add</span>
              Nueva dieta
            </button>
          </div>
        </div>
        {athleteDiets.length === 0 ? (
          <EmptyState
            icon="nutrition"
            title="No hay dietas creadas para este atleta."
            description='Pulsa "Nueva dieta" para crear la primera.'
          />
        ) : (
          <div className="space-y-2">
            {athleteDiets.map(dt => {
              const active = athleteDietConfig?.activeDietIds?.includes(dt.id) ?? false;
              return (
                <div
                  key={dt.id}
                  className={`flex items-center gap-3 px-4 py-3 rounded-surface border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${active ? 'bg-surface border-accent-press ring-1 ring-inset ring-accent-press' : 'bg-surface border-hairline'}`}
                >
                  {/* Toggle checkbox */}
                  <button
                    onClick={() => onToggleDiet(dt.id)}
                    className="flex-shrink-0"
                    title={active ? 'Desactivar dieta' : 'Activar dieta'}
                  >
                    <span className={`w-4 h-4 rounded-control border-2 flex items-center justify-center transition-colors ${active ? 'bg-accent border-accent' : 'border-hairline hover:border-ink-2'}`}>
                      {active && <span className="material-symbols-outlined text-on-accent" style={{ fontSize: '11px' }}>check</span>}
                    </span>
                  </button>

                  {/* Diet info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className={`font-sans font-bold text-body-s truncate ${active ? 'text-ink' : 'text-ink-2'}`}>{dt.name}</p>
                      {dt.isDraft === true && (
                        <span className="flex-shrink-0 text-caption font-mono font-bold uppercase text-warning bg-warning/10 px-2 rounded-control border border-warning/20">
                          BORRADOR
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-caption text-ink-2">
                      {dt.meals.length} comida{dt.meals.length !== 1 ? 's' : ''} · {Math.round(objetivoDeDieta(dt).kcal).toLocaleString('es-ES')} kcal
                    </p>
                  </div>

                  {active && (
                    <span className="text-caption font-sans font-bold uppercase text-accent-ink bg-accent/10 px-2 rounded-surface border border-accent/20 flex-shrink-0">
                      Activa
                    </span>
                  )}

                  {/* Editar · duplicar · eliminar */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => setDietEditorDiet(dt)}
                      className="flex items-center gap-1 px-3 py-1 bg-raised border border-hairline text-data hover:border-data/40 font-mono text-caption uppercase rounded-control transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                      title="Editar dieta"
                    >
                      <span className="material-symbols-outlined text-body-s">edit</span>
                      Editar
                    </button>
                    <button
                      onClick={() => void handleDuplicate(dt)}
                      disabled={dietBusyId === dt.id}
                      className="p-2 text-ink-2 hover:text-accent-ink disabled:opacity-40 transition-colors"
                      title="Duplicar dieta"
                      aria-label={`Duplicar ${dt.name}`}
                    >
                      <span className="material-symbols-outlined text-body-s">content_copy</span>
                    </button>
                    <button
                      onClick={() => setDietPendingDelete(dt)}
                      disabled={dietBusyId === dt.id}
                      className="p-2 text-ink-2 hover:text-danger disabled:opacity-40 transition-colors"
                      title="Eliminar dieta"
                      aria-label={`Eliminar ${dt.name}`}
                    >
                      <span className="material-symbols-outlined text-body-s">delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Preferencias alimentarias */}
      {subView === 'info' && onboardingData && (
        <div className="bg-surface border border-hairline rounded-surface p-5">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2 mb-4">
            <span className="material-symbols-outlined text-accent-ink text-title-s">restaurant</span>
            Preferencias alimentarias
          </h3>
          <FoodPreferencesPanel
            athleteEmail={athlete.email}
            initialLiked={onboardingData.likedFoods}
            initialDisliked={onboardingData.dislikedFoods}
            allergies={onboardingData.allergies}
            onSaved={(liked, disliked) =>
              setOnboardingData(prev => prev ? { ...prev, likedFoods: liked, dislikedFoods: disliked } : null)
            }
          />
        </div>
      )}

      {/* Cuánto puede mover él en su menú: cambios de plato, ración y caprichos. */}
      {subView === 'info' && (
        <div className="bg-surface border border-hairline rounded-surface p-5">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2 mb-4">
            <span className="material-symbols-outlined text-accent-ink text-title-s">tune</span>
            Libertad en su menú
          </h3>
          <LibertadDelMenu athleteEmail={athlete.email} />
        </div>
      )}

      {/* Sus caprichos: los apunta el atleta en Perfil › Preferencias. */}
      {subView === 'info' && onboardingData && (
        <div className="bg-surface border border-hairline rounded-surface p-5">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2 mb-4">
            <span className="material-symbols-outlined text-accent-ink text-title-s">cookie</span>
            Sus caprichos
          </h3>
          <MisCaprichosPanel
            vista="coach"
            athleteEmail={athlete.email}
            caprichos={onboardingData.caprichos ?? []}
            onSaved={caprichos => setOnboardingData(prev => prev ? { ...prev, caprichos } : null)}
          />
        </div>
      )}

      {/* Con qué recetas trabaja: tablero Disponibles → En su plan */}
      {subView === 'info' && (
        <RecetasDelAtletaPanel
          athleteEmail={athlete.email}
          athleteUid={athlete.userId}
          athleteName={athlete.displayName}
          diets={athleteDiets}
          dietConfig={athleteDietConfig}
          onboarding={onboardingData}
          nutritionConfig={nutritionConfig}
        />
      )}

      {/* Weekly schedule grid */}
      {subView === 'programacion' && (
      <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
            <span className="material-symbols-outlined text-accent-ink text-body-s">calendar_month</span>
            Programación semanal
          </h3>
          {pendingScheduledDiets.length > 0 && (
            <span className="flex items-center gap-1 text-caption font-mono font-bold uppercase text-warning bg-warning/10 px-2 py-1 rounded-surface border border-warning/20">
              <span className="material-symbols-outlined" style={{ fontSize: '12px' }}>pending_actions</span>
              {pendingScheduledDiets.length} {pendingScheduledDiets.length === 1 ? 'pendiente de generar' : 'pendientes de generar'}
            </span>
          )}
        </div>
        <p className="text-caption text-ink-2 font-sans">
          Asigna una dieta a cada día. El atleta la verá cargada automáticamente.
        </p>
        <div className="overflow-x-auto">
        <div className="grid grid-cols-7 gap-2 min-w-[360px]">
          {WEEK_DAYS.map(day => {
            const scheduledId = athleteDietConfig?.weeklySchedule?.[day] ?? null;
            const scheduledDiet = scheduledId ? athleteDiets.find(d => d.id === scheduledId) ?? null : null;
            const kcalDia = scheduledDiet ? Math.round(objetivoDeDieta(scheduledDiet).kcal) : null;
            return (
              <div key={day} className="flex flex-col gap-1">
                <span className="text-caption font-mono font-bold text-ink-2 uppercase text-center tracking-widest">
                  {WEEK_DAY_SHORT[day]}
                </span>
                <select
                  value={scheduledId ?? ''}
                  onChange={e => onScheduleDay(day, e.target.value || null)}
                  className="w-full bg-raised border border-control-line text-ink-2 text-title-s font-mono rounded-control px-2 py-2 focus:outline-none focus:border-accent/40 hover:border-control-line transition-colors cursor-pointer"
                  title={WEEK_DAY_FULL[day]}
                >
                  <option value="">Libre</option>
                  {athleteDiets.map(dt => (
                    <option key={dt.id} value={dt.id}>{dt.name}</option>
                  ))}
                </select>
                {kcalDia !== null && (
                  <span className="text-caption font-mono text-accent-ink text-center">
                    {kcalDia.toLocaleString('es-ES')} kcal
                  </span>
                )}
              </div>
            );
          })}
        </div>{/* end grid cols-7 */}
        </div>{/* end overflow-x-auto */}
      </div>
      )}

      {/* Menú semanal — generador automático basado en recetas. Lee sus
          puntos de las dietas de tipo de día programadas arriba. */}
      {subView === 'programacion' && (
      <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
            <span className="material-symbols-outlined text-accent-ink text-body-s">restaurant_menu</span>
            Menú semanal
          </h3>
          <button
            onClick={() => setMenuEditor('new')}
            className="flex items-center gap-2 px-3 py-2 bg-accent text-on-accent font-sans text-caption font-bold uppercase rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
          >
            <span className="material-symbols-outlined text-body-s">auto_awesome</span>
            Generar menú
          </button>
        </div>
        <p className="text-caption text-ink-2 font-sans">
          Reparte recetas reales por comida según los puntos ya pautados. Se genera como borrador — el atleta solo lo ve tras publicarlo.
        </p>

        {publishedMenu && menuAdherence.daysLogged > 0 && (
          <div className="flex items-center gap-2 bg-bg border border-hairline rounded-surface px-3 py-2">
            <span className="material-symbols-outlined text-data text-body-s">task_alt</span>
            <span className="font-mono text-caption text-ink-2">
              Adherencia al menú (últimas 2 semanas): <span className="text-ink font-bold">{menuAdherence.avgPct}%</span> · {menuAdherence.daysLogged} {menuAdherence.daysLogged === 1 ? 'día' : 'días'} registrados
            </span>
          </div>
        )}

        {weeklyMenus.filter(m => m.status !== 'archived').length === 0 ? (
          <EmptyState icon="restaurant_menu" title="Aún no hay ningún menú generado." />
        ) : (
          <div className="space-y-2">
            {weeklyMenus.filter(m => m.status !== 'archived').map(m => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3 rounded-surface border bg-surface border-hairline">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <p className="font-sans font-bold text-body-s text-ink truncate">{m.name}</p>
                    <span className={`flex-shrink-0 text-caption font-mono font-bold uppercase px-2 rounded-control border ${m.status === 'published' ? 'text-success bg-success/10 border-success/20' : 'text-warning bg-warning/10 border-warning/20'}`}>
                      {m.status === 'published' ? 'PUBLICADO' : 'BORRADOR'}
                    </span>
                    {m.batchCooking && (
                      <span className="flex-shrink-0 flex items-center text-caption font-mono font-bold uppercase text-accent-ink bg-accent/10 border border-accent/25 px-2 rounded-control">
                        <span className="material-symbols-outlined" style={{ fontSize: '10px' }}>inventory_2</span>batch
                      </span>
                    )}
                    {isMenuStale(m, athleteDietConfig?.weeklySchedule ?? {}, athleteDiets, nutritionProgram) && (
                      <span className="flex-shrink-0 flex items-center text-caption font-mono font-bold uppercase text-warning bg-warning/10 border border-warning/25 px-2 rounded-control" title="Las dietas o el calendario han cambiado desde que se generó — regenera para actualizar las kcal.">
                        <span className="material-symbols-outlined" style={{ fontSize: '10px' }}>sync_problem</span>desactualizado
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-caption text-ink-2">
                    {m.days.filter(d => d.meals.length > 0).length} días con comidas · {m.batchCooking ? 'batch cooking' : `variedad ${m.varietyLevel}/5`}
                  </p>
                </div>
                <button
                  onClick={() => setMenuEditor(m)}
                  className="flex-shrink-0 flex items-center gap-1 px-3 py-1 bg-raised border border-hairline text-data hover:border-data/40 font-mono text-caption uppercase rounded-control transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                >
                  <span className="material-symbols-outlined text-body-s">edit</span>
                  {m.status === 'published' ? 'Revisar' : 'Editar'}
                </button>
                <button
                  onClick={async () => {
                    // `useConfirm` y no `window.confirm`: el nativo no se pinta
                    // en el WebView de Capacitor y devuelve `false` en
                    // silencio, así que el botón «no hacía nada» en el móvil.
                    if (!await confirm(`¿Eliminar el menú «${m.name}»?`)) return;
                    try {
                      await deleteWeeklyMenu(m.id);
                      reloadWeeklyMenus();
                    } catch (err) { console.error(err); }
                  }}
                  className="flex-shrink-0 text-ink-2 hover:text-danger p-1 rounded-control transition-colors"
                  title="Eliminar"
                >
                  <span className="material-symbols-outlined text-body-s">delete</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {weeklyMenus.some(m => m.status === 'published' && m.swapHistory.length > 0) && (
          <div>
            <button
              onClick={() => setShowSwapHistory(v => !v)}
              className="flex items-center gap-2 text-caption font-mono text-ink-2 hover:text-ink transition-colors"
            >
              <span className="material-symbols-outlined text-body-s">{showSwapHistory ? 'expand_less' : 'history'}</span>
              Historial de cambios del atleta
            </button>
            {showSwapHistory && (
              <div className="mt-2 space-y-2 max-h-48 overflow-y-auto">
                {weeklyMenus.find(m => m.status === 'published')?.swapHistory
                  .slice().reverse().map((s, i) => (
                    <div key={i} className="font-mono text-caption text-ink-2 bg-bg border border-hairline rounded-surface px-3 py-2">
                      <span className="text-ink-3">{new Date(s.at).toLocaleString('es-ES')}</span> — {WEEK_DAY_FULL[s.day]}: cambió <span className="text-ink">{s.fromRecipeName}</span> por <span className="text-accent-ink">{s.toRecipeName}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Referencia rápida para "Repartir objetivos" en Mi plan / Dietas —
          para que el coach vea de un vistazo si ya tiene sentido pulsar el
          botón o si primero hay que pedirle esto al atleta. */}
      {subView === 'info' && nutritionConfig?.hungerProfile && (
        <div className="flex items-center gap-2 bg-data/10 border border-data/25 text-data px-4 py-3 rounded-surface text-caption font-mono">
          <span className="material-symbols-outlined text-body-s flex-shrink-0">restaurant</span>
          <span>
            Más hambre: {HUNGER_PROFILE_LABEL[nutritionConfig.hungerProfile]}
            {nutritionConfig.trainingSlot != null && ` · Entreno cerca de: ${SLOT_LABEL[nutritionConfig.trainingSlot]}`}
          </span>
        </div>
      )}

      {/* Nutrition mode config */}
      {subView === 'info' && nutritionConfig && (
        <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
            <span className="material-symbols-outlined text-data text-body-s">tune</span>
            Modos de alimentación habilitados
          </h3>
          <p className="text-caption text-ink-2 font-sans">
            Si hay varios activos, el atleta podrá elegir entre ellos en su tracker.
          </p>
          <div className="flex gap-3 flex-wrap">
            {(['OMNIVORO', 'VEGANO', 'SIN_PESAR'] as DietMode[]).map(mode => {
              const active = nutritionConfig.enabledModes?.includes(mode) ?? false;
              return (
                <button
                  key={mode}
                  onClick={() => onToggleDietMode(mode)}
                  className={`flex items-center gap-2 px-4 py-3 rounded-control font-mono text-label font-bold uppercase tracking-wider border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${active ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-hairline text-ink-2 hover:border-strong hover:text-ink'}`}
                >
                  <span className={`w-3.5 h-3.5 rounded-control flex-shrink-0 border-2 flex items-center justify-center transition-colors ${active ? 'bg-accent border-accent' : 'border-hairline'}`}>
                    {active && <span className="material-symbols-outlined text-on-accent" style={{ fontSize: '10px' }}>check</span>}
                  </span>
                  {DIET_MODE_LABELS[mode]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step goal config */}
      {subView === 'info' && nutritionConfig && (
        <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
            <span className="material-symbols-outlined text-data text-body-s">directions_walk</span>
            Objetivo de pasos
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="clientdietspanel-pasos-dia" className="block font-mono text-caption text-ink-2 uppercase mb-1">Pasos/día</label>
              <input id="clientdietspanel-pasos-dia"
                type="number"
                min={0}
                defaultValue={nutritionConfig.stepGoal ?? ''}
                placeholder="8000"
                onBlur={e => {
                  const val = parseInt(e.target.value, 10);
                  onSaveStepConfig({ stepGoal: isNaN(val) ? undefined : val });
                }}
                className="w-full bg-raised border border-control-line rounded-control px-3 py-2 text-ink font-mono text-title-s focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <div>
              <label htmlFor="clientdietspanel-kcal-paso" className="block font-mono text-caption text-ink-2 uppercase mb-1">Kcal/paso</label>
              <input id="clientdietspanel-kcal-paso"
                type="number"
                min={0}
                step={0.001}
                defaultValue={nutritionConfig.kcalPerStep ?? DEFAULT_KCAL_PER_STEP}
                onBlur={e => {
                  const val = parseFloat(e.target.value);
                  onSaveStepConfig({ kcalPerStep: isNaN(val) ? undefined : val });
                }}
                className="w-full bg-raised border border-control-line rounded-control px-3 py-2 text-ink font-mono text-title-s focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
          </div>
          <p className="text-caption text-ink-2 font-mono">
            Por defecto {DEFAULT_KCAL_PER_STEP} kcal/paso (1000 pasos ≈ 46 kcal).
          </p>
        </div>
      )}

      {/* Micronutrientes estimados de la dieta activa, con los dos controles de
          verdura. Venía de «Análisis › Nutrición», que se disolvió dentro de
          Revisión; esta mitad no era revisión —no cuenta lo que el atleta hizo,
          estima lo que aporta la dieta que le has puesto— así que vive donde se
          decide esa dieta, con el resto de su configuración. */}
      {subView === 'info' && <MicronutrientesPanel athleteEmail={athlete.email} />}

      {/* Confirmar el borrado de una dieta */}
      {dietPendingDelete && (
        <Dialog
          open
          onClose={() => setDietPendingDelete(null)}
          title="¿Eliminar esta dieta?"
          size="s"
          footer={(
            <>
              <Button onClick={() => setDietPendingDelete(null)} variant="secondary">Cancelar</Button>
              <Button
                onClick={() => void handleConfirmDelete()}
                variant="danger"
                loading={dietBusyId === dietPendingDelete.id}
              >Eliminar</Button>
            </>
          )}
        >
          <p className="text-body-s text-ink-2">
            Se eliminará «{dietPendingDelete.name}». Si estaba activa o programada algún día de la
            semana, dejará de estarlo. El atleta ya no la verá.
          </p>
        </Dialog>
      )}
      <ConfirmDialog />
    </div>
  );
}
