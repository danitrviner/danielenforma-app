import { useCuentaAlMontar } from '../hooks/useCuentaAlMontar';
import { nombreDeTrato } from '../utils/nombreDeTrato';
import React, { useMemo, useState } from 'react';
import { usaCiclado, entrenosDeLaSemana } from '../utils/semanasNutricion';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { UserProfile, WeightCheckIn } from '../types';
import { getWorkoutAssignmentsForAthlete, getWorkoutsByIds, getCardioAssignmentsForAthlete, getDietsForAthlete, getAthleteDietConfig, getDietCompletionLog, getOnboarding, getCoachDayNote, getMesocycles, getBodyweightForAthlete, updateUserProfile, getNutritionProgram, getCardioSessionsSince, getResponsesForAthlete } from '../dbService';
import LoUltimoDeDani from './home/LoUltimoDeDani';
import PrimeraSemanaCard from './home/PrimeraSemanaCard';
import LoQueVinisteABuscar from './home/LoQueVinisteABuscar';
import VueltaCard from './home/VueltaCard';
import RenovacionCard from './home/RenovacionCard';
import { faseEnCurso } from '../utils/objetivoDeFase';
import { formatDate, hoyIsoLocal } from '../utils/trainingWeek';
import { bloquesDelCiclo, bloqueActual, EstadoDeDia } from '../utils/cicloDelAtleta';
import { pickActiveZona2Assignment, pickActiveIntervalAssignment } from '../utils/cardioSession';
import { macrosDeIntercambios, objetivoDelRegistro } from '../utils/macrosLegado';
import { sonMacrosVacios } from '../utils/macros';
import { sembrarDiaDelPlan, plantillaDeComidas } from './nutrition/dietHelpers';
import TarjetaNutricionHoy, { type AccionAnadir } from './home/TarjetaNutricionHoy';
import TarjetaCardio from './home/TarjetaCardio';
import { ventanaCardio } from '../utils/ventanaHistorial';
import { lunesDe } from '../utils/cardioProgression';
import { objetivoDelDia } from '../utils/objetivoDelDia';
import PendingTasksPanel from './PendingTasksPanel';
import { TareasDeRevisionCard } from './tareas/TareasPedidas';
import SolicitudConsentimientoIA from './SolicitudConsentimientoIA';
import NovedadesSheet from './NovedadesSheet';
import { NOVEDADES } from '../data/novedades';
import { idMasReciente, novedadesPendientes, MAX_EN_VENTANA } from '../utils/novedades';
import { debePedirseConsentimiento, haSidoAplazado, marcarAplazado } from '../ai/consentimientoIA';
import StepsWidget from './StepsWidget';
import TarjetaPeso from './home/TarjetaPeso';
import RegistrarPesoSheet from './home/RegistrarPesoSheet';
import WeeklyChallengeCard, { ChallengePendingCard } from './roadmap/WeeklyChallengeCard';
import { useRetoDeLaSemana } from '../hooks/useRetoDeLaSemana';
import AthleteReportsPanel from './AthleteReportsPanel';
import PlanInPreparationCard from './PlanInPreparationCard';
import RecordatorioGimnasioCard from '../features/gimnasio/RecordatorioGimnasioCard';
import TarjetaActivarAvisos from './avisos/TarjetaActivarAvisos';
import { useTourTarget } from '../features/tutorial/TourTargetContext';
import { Skeleton } from './ui';
import { Icon, Button, PageHeader, ListRow } from './ui';
import { dietaDelDia } from '../utils/diaDeDieta';
import { addDays } from '../utils/trainingWeek';
import { AL_VOLVER_A_LA_APP } from '../utils/refrescoDelAtleta';

type NavTarget = 'checkin' | 'training' | 'nutrition' | 'roadmap' | 'academy' | 'cardio' | 'profile';

interface HomeScreenProps {
  profile: UserProfile;
  checkins: WeightCheckIn[];
  onNavigate: (tab: NavTarget) => void;
  /** Para reflejar enseguida un dato del perfil que acaba de escribir (novedades vistas). */
  onProfileChanged?: (updates: Partial<UserProfile>) => void;
}

const DIA_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/* ═══════════════════════════════════════════════════════════════════════════
   HomeScreen — "Hoy" (F3.11, módulo 8 del handoff)

   Una tarea manda: el entreno del día es siempre la primera tarjeta con el
   único botón primario. El cardio nunca aparece por encima del entreno de
   fuerza — solo sube a tarjeta principal en día de descanso (sin nada de
   fuerza programado hoy). La nutrición se resume en una fila de progreso,
   nunca repite el detalle de NutritionScreen. Entreno hecho se confirma en
   verde, no en oro. Sin datos todavía, la tarjeta se omite.

   Fuera de alcance a propósito: el checklist de los "tres primeros pasos"
   (primera sesión, cinco ingestas, lección del RIR) necesita el campo
   `checklistInicial` que el motor de tutorial de F3.12 todavía no ha creado
   — se añade en esa fase, no aquí, para no inventar un modelo de datos que
   F3.12 podría necesitar dar forma distinta.

   Auditoría visual vs. `Hoy - Experiencia.dc.html` (docs/design/fase3):
   cabecera pasa a saludo personalizado + día + racha (dato real,
   `profile.currentStreak`, ya usado en Perfil/Clientes). Se queda FUERA a
   propósito, por no tener dato real que no sea inventado: el pill "DÍA N ·
   SPLIT" y "~N MIN" (no hay campo de duración estimada ni de nombre de
   split en `Workout`). "Semana N de M" tampoco se añade — exigiría resolver
   el mesociclo activo y no hay ese cálculo ya hecho en ningún sitio
   reutilizable. Todo esto queda anotado para Dani en vez de inventado.

   El aviso del coach SÍ tiene ya campo propio (`CoachDayNote`, Roadmap →
   Calendario · sheet de Día · botón "Nota") — se muestra debajo como tarjeta
   propia cuando hay una para hoy, en vez de vivir dentro de esta cabecera.
   ═══════════════════════════════════════════════════════════════════════════ */

// Mismos colores que la pantalla de Rutinas: verde hecho, amarillo el de hoy,
// rojo el que se pasó, gris el que aún no toca.
const MARCO_DEL_DIA: Record<EstadoDeDia, string> = {
  completado: 'border-success/30',
  saltado:    'border-hairline',
  hoy:        'border-accent/50',
  // Sin rojo (29-10): una sesión no hecha es un hecho, no una alarma. Al
  // volver tras unos días, una fila de rojos es lo primero que ve y lo que
  // le hace cerrar la app.
  perdido:    'border-hairline opacity-70',
  pendiente:  'border-hairline',
};

const TEXTO_DEL_DIA: Record<EstadoDeDia, string> = {
  completado: 'text-success',
  saltado:    'text-ink-3',
  hoy:        'text-accent-ink',
  perdido:    'text-ink-3 line-through',
  pendiente:  'text-ink-2',
};

export default function HomeScreen({ profile, checkins, onNavigate, onProfileChanged }: HomeScreenProps) {
  const rachaAnimada = useCuentaAlMontar(profile.currentStreak);
  // Dentro del componente, no a nivel de módulo: una constante de módulo se
  // calcula una sola vez y se queda anclada al día en que se cargó la app —
  // en una sesión de Capacitor que sigue viva en segundo plano toda la noche,
  // "hoy" se quedaba en ayer y esta pantalla podía desacordar con las que sí
  // recalculaban la fecha en cada render (p. ej. CardioScreen).
  const TODAY_DATE = hoyIsoLocal();
  // Nota del coach para hoy (Roadmap → Calendario, sheet de Día · botón
  // "Nota") — cierra el hueco que este archivo documenta más abajo como
  // pendiente por no existir "campo de nota por asignación". Un doc por
  // fetch, no la lista entera: es un dato de un solo día.
  // La última respuesta del coach a su revisión (29-10). Misma clave que
  // PendingTasksPanel y CheckInScreen: una sola lectura entre las tres.
  const { data: respuestasRevision = [] } = useQuery({
    queryKey: ['responsesForAthlete', profile.email],
    queryFn: () => getResponsesForAthlete(profile.email),
  });

  const { data: coachDayNote } = useQuery({
    queryKey: ['coachDayNote', profile.email, TODAY_DATE],
    queryFn: () => getCoachDayNote(profile.email, TODAY_DATE),
  });
  const { data: assignments = [], isPending: loadingAssignments } = useQuery({
    queryKey: ['workoutAssignments', profile.userId],
    queryFn: () => getWorkoutAssignmentsForAthlete({ uid: profile.userId, email: profile.email }),
  });
  // Solo las rutinas que las asignaciones de ESTE atleta referencian, no la
  // colección entera de todos los atletas — antes `getWorkouts()` se bajaba
  // las rutinas de todos los clientes al móvil de cada atleta.
  const workoutIds = React.useMemo(() => Array.from(new Set(assignments.map(a => a.workoutId))), [assignments]);
  const { data: workouts = [], isPending: loadingWorkoutsQuery } = useQuery({
    queryKey: ['workoutsByIds', workoutIds],
    queryFn: () => getWorkoutsByIds(workoutIds),
    enabled: workoutIds.length > 0,
    ...AL_VOLVER_A_LA_APP,
  });
  // Con `enabled: false` (sin ids que pedir) la consulta se queda en
  // `isPending` para siempre porque nunca llega a ejecutarse — sin este `&&`,
  // un atleta sin asignaciones vería el esqueleto de carga sin fin en vez del
  // estado vacío.
  const loadingWorkouts = workoutIds.length > 0 && loadingWorkoutsQuery;

  const { data: cardioAssignments = [] } = useQuery({
    queryKey: ['cardioAssignments', profile.email],
    queryFn: () => getCardioAssignmentsForAthlete(profile.email),
  });
  const { data: mesocycles = [], isPending: loadingMesocycles } = useQuery({
    queryKey: ['mesocycles', profile.email],
    queryFn: () => getMesocycles(profile.email),
    ...AL_VOLVER_A_LA_APP,
  });
  // Los mesociclos delimitan la vuelta: sin ellos la lista se agruparía un
  // instante por semanas de calendario y se recolocaría sola al llegar.
  const loadingTraining = loadingAssignments || loadingWorkouts || loadingMesocycles;
  const { data: diets = [] } = useQuery({
    queryKey: ['dietsForAthlete', profile.email],
    queryFn: () => getDietsForAthlete(profile.email),
  });
  const { data: dietConfig = null } = useQuery({
    queryKey: ['athleteDietConfig', profile.email],
    queryFn: () => getAthleteDietConfig(profile.email).catch(() => null),
  });
  // Misma clave que Nutrición y el Road map: una sola lectura entre las tres pantallas.
  const { data: nutritionProgram = null } = useQuery({
    queryKey: ['nutritionProgram', profile.email],
    queryFn: () => getNutritionProgram(profile.email).catch(() => null),
  });
  const { data: completionLog } = useQuery({
    queryKey: ['dietCompletionLog', profile.email, TODAY_DATE],
    queryFn: () => getDietCompletionLog(profile.email, TODAY_DATE),
  });

  /* El reto de la semana (va debajo de Nutrición de hoy desde el 29-10).
     Comparte todas las claves de consulta con el Road map, así que un atleta
     que pase por las dos pantallas paga las lecturas UNA vez. */
  const { resultado: reto, racha, cargando: cargandoReto } =
    useRetoDeLaSemana(profile.email, assignments, loadingAssignments);

  /* Los pesajes de la curva, con VENTANA y clave propia. El historial entero
     son cientos de documentos y aquí solo hacen falta los últimos doce puntos;
     la clave no se comparte con Revisión ni con el Road map a propósito, que
     esos sí necesitan el histórico completo. */
  const desdePeso = useMemo(() => {
    return addDays(hoyIsoLocal(), -120);
  }, []);
  const { data: pesajes = [] } = useQuery({
    queryKey: ['bodyweightDesde', profile.email, desdePeso],
    queryFn: () => getBodyweightForAthlete(profile.email, desdePeso),
  });

  const [pesoAbierto, setPesoAbierto] = useState(false);

  const sorted = [...assignments].sort((a, b) => a.date.localeCompare(b.date));
  // La misma vuelta del microciclo que enseña Rutinas (Día 1 → Día N, sin cajón
  // de «Atrasados» al final), para que el resumen y la pantalla no cuenten dos
  // historias distintas. La consulta de mesociclos comparte clave de caché con
  // TrainingScreen, así que no añade una lectura por pantalla.
  const diasDelBloque = bloqueActual(bloquesDelCiclo(assignments, workouts, mesocycles, TODAY_DATE), TODAY_DATE)?.dias ?? [];
  const getWorkout = (id: string) => workouts.find(w => w.id === id);

  const todayAssignment = assignments.find(a => a.date === TODAY_DATE);
  const todayWorkout = todayAssignment ? getWorkout(todayAssignment.workoutId) : undefined;
  const isRestDay = !todayAssignment;

  const zona2Assignment = pickActiveZona2Assignment(cardioAssignments, TODAY_DATE);
  const intervalAssignment = pickActiveIntervalAssignment(cardioAssignments, TODAY_DATE);
  const cardioRx = zona2Assignment ?? intervalAssignment;
  // Misma clave y ventana que CardioScreen y el reto de la semana: no añade lectura.
  const cardioSince = ventanaCardio();
  const { data: cardioSessions = [] } = useQuery({
    queryKey: ['cardioSessions', profile.email, cardioSince],
    queryFn: () => getCardioSessionsSince(profile.email, cardioSince),
    enabled: !!cardioRx,
  });
  const cardioSemana = useMemo(() => {
    const lunes = lunesDe(TODAY_DATE);
    const semana = cardioSessions.filter(c => c.date >= lunes && c.date <= TODAY_DATE);
    return { hechas: semana.length, hoy: semana.some(c => c.date === TODAY_DATE) };
  }, [cardioSessions, TODAY_DATE]);

  /* Las ingestas de HOY salen del registro del día, no de la dieta "programada
     para el martes": el plan del día vive en su propio documento desde 09-2026
     (ver DietCompletionLog.meals). `dietaDelDia` cae a la dieta antigua para
     los días de antes del cambio, así que un histórico viejo se sigue leyendo. */
  // La fase en curso del programa: la meta de peso de «Lo que viniste a buscar».
  const faseDelPlan = useMemo(() => faseEnCurso(nutritionProgram, TODAY_DATE), [nutritionProgram]); // eslint-disable-line react-hooks/exhaustive-deps -- TODAY_DATE es constante del módulo
  const entrenaEn = (fecha: string) => (usaCiclado(nutritionProgram) ? assignments.some(a => a.date === fecha && a.status !== 'skipped') : undefined);
  const entrenaHoy = entrenaEn(TODAY_DATE);
  const entrenosSemana = nutritionProgram ? entrenosDeLaSemana(nutritionProgram, TODAY_DATE, entrenaEn) : undefined;
  const dietaPautada = objetivoDelDia({ diets, config: dietConfig, program: nutritionProgram, fecha: TODAY_DATE, entrena: entrenaHoy, entrenosSemana }).dieta;
  const todaysDiet = dietaDelDia(completionLog ?? null, diets) ?? dietaPautada;
  /* Las comidas y el objetivo, sembrados igual que en Nutrición
     (NutritionScreen, efecto de `cargadoPara`): un día sin registro arranca
     con las cinco comidas vacías y el objetivo de la dieta del coach. Así la
     posición de cada comida casa con la de allí al abrirla desde aquí. */
  const diaNutricion = useMemo(() => {
    if (completionLog === undefined) return null;
    const { meals, budget } = sembrarDiaDelPlan(completionLog, diets, plantillaDeComidas(), dietaPautada?.budget ?? null, null);
    const delRegistro = objetivoDelRegistro(completionLog);
    const objetivo = (!sonMacrosVacios(delRegistro) ? delRegistro : null) ?? dietaPautada?.objetivo ?? macrosDeIntercambios(budget);
    return { meals, objetivo };
  }, [completionLog, diets, dietaPautada]);
  const navigate = useNavigate();
  const abrirNutricion = (accion?: AccionAnadir, comida?: number) => {
    if (!accion || comida === undefined) { onNavigate('nutrition'); return; }
    navigate(`/nutrition?anadir=${accion}&comida=${comida}`);
  };

  /* A-2. Se le pregunta aquí, en la primera pantalla que abre, porque los
     atletas que ya están dentro terminaron su alta hace meses y no van a volver
     a verla. Sin esto el consentimiento solo llegaría a los clientes nuevos.

     T6 (18-08): `aplazado` vivía en el estado del componente, así que "Ahora
     no" solo valía para esa sesión — cada vez que se reabría la app volvía a
     interrumpir a pantalla completa. Ahora se guarda en localStorage: se
     pregunta una vez a pantalla completa, y a partir de ahí la única puerta
     es el interruptor discreto de Perfil → Ajustes → Análisis con IA (que ya
     existe). No es un rechazo —`debePedirseConsentimiento` sigue devolviendo
     `true` sobre el dato real y Ajustes lo sigue enseñando— es solo dejar de
     interrumpir. */
  const { data: onboarding = null } = useQuery({
    queryKey: ['onboarding', profile.email],
    queryFn: () => getOnboarding(profile.email),
  });
  const [aplazado, setAplazado] = useState(() => haSidoAplazado(profile.email));
  const aplazar = () => {
    marcarAplazado(profile.email);
    setAplazado(true);
  };
  const pedirConsentimiento = !aplazado && !!onboarding && debePedirseConsentimiento(onboarding);

  /* «Qué hay de nuevo»: solo si hay algo sin ver, con el tutorial ya hecho (o
     sin tutorial: cuentas antiguas) y sin otra petición delante. Una sola
     ventana a la vez: si ahora está la del consentimiento, esta espera a la
     siguiente vez que abra Inicio. */
  const [novedadesCerradas, setNovedadesCerradas] = useState(false);
  const novedadesSinVer = useMemo(
    () => novedadesPendientes(NOVEDADES, { vistas: profile.novedadesVistas, creadaEn: profile.createdAt }),
    [profile.novedadesVistas, profile.createdAt],
  );
  const tutorialEnCurso = profile.tutorial?.completado === false;
  const mostrarNovedades = !novedadesCerradas && novedadesSinVer.length > 0 && !tutorialEnCurso
    && !pedirConsentimiento && !!onboarding;
  const cerrarNovedades = () => {
    setNovedadesCerradas(true);
    const id = idMasReciente(NOVEDADES);
    if (!id) return;
    onProfileChanged?.({ novedadesVistas: id });
    updateUserProfile(profile.userId, { novedadesVistas: id })
      .catch(err => console.warn('updateUserProfile (novedades vistas) failed:', err));
  };

  const cardioIsPrimary = isRestDay && !!cardioRx;
  const primaryCardRef = useTourTarget('home-primary-card');
  const cardioRowRef = useTourTarget('home-cardio-row');

  return (
    <div className="pantalla pantalla-b space-y-6">
      {pedirConsentimiento && onboarding && (
        <SolicitudConsentimientoIA onboarding={onboarding} onAhoraNo={aplazar} />
      )}

      <NovedadesSheet
        open={mostrarNovedades}
        onClose={cerrarNovedades}
        novedades={novedadesSinVer.slice(0, MAX_EN_VENTANA)}
        hayMas={novedadesSinVer.length > MAX_EN_VENTANA}
      />

      <PageHeader
        title={`Hola, ${nombreDeTrato(profile) || 'de nuevo'}`}
        subtitle={DIA_SEMANA[new Date().getDay()]}
        actionInline
        action={profile.currentStreak > 0 ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-accent-line bg-accent/13">
            <span className="font-mono text-body-s font-bold text-accent-ink">{Math.round(rachaAnimada)}</span>
          </span>
        ) : undefined}
      />

      {/* Lo que Dani pidió en la revisión, lo primero (14-12, variante A1). */}
      <TareasDeRevisionCard email={profile.email} />

      {/* Tras tres días sin registrar nada: vuelta sin culpa (29-10). */}
      <VueltaCard profile={profile} />

      {/* ── «Lo último de Dani» (29-10) ───────────────────────────────────────
          Todo lo que viene de una persona, justo debajo del reto: la respuesta
          a su revisión, los cambios explicados, el acuse de lo que contó, la
          nota del día. Siete días; si no hay nada, dice cuándo se abre la
          próxima revisión. No se finge. */}
      <LoUltimoDeDani
        profile={profile}
        respuestas={respuestasRevision}
        notaDeHoy={coachDayNote}
        onNavigate={onNavigate}
      />

      {/* «Lo que viniste a buscar» (29-10): su frase del alta y el antes → ahora. */}
      <LoQueVinisteABuscar
        athleteEmail={profile.email}
        pesos={pesajes}
        pesoMeta={faseDelPlan?.fase.targetWeight ?? null}
        objetivo={faseDelPlan?.objetivo?.tipo ?? null}
      />

      {/* Los últimos 10 días del plan (tanda 8): esto hemos conseguido, esto viene. */}
      <RenovacionCard
        profile={profile}
        pesos={pesajes}
        objetivo={faseDelPlan?.objetivo?.tipo ?? null}
        pesoMeta={faseDelPlan?.fase.targetWeight ?? null}
      />

      {/* «Tu primera semana» (29-10): los tres primeros pasos, 14 días. */}
      {!loadingTraining && (
        <PrimeraSemanaCard
          profile={profile}
          assignments={assignments}
          pesos={pesajes}
          respuestas={respuestasRevision}
          onNavigate={onNavigate}
        />
      )}

      {/* ── Peso y pasos: los dos de un vistazo, sin hacer scroll ───────────
          Si a uno le faltan datos, no deja un agujero: cada tarjeta resuelve
          su propio hueco por dentro. */}
      <div className="grid grid-cols-2 gap-2">
        <TarjetaPeso
          logs={pesajes}
          metaKg={profile.targetWeight}
          onClick={() => setPesoAbierto(true)}
        />
        <StepsWidget athleteEmail={profile.email} compacto />
      </div>
      <RegistrarPesoSheet
        open={pesoAbierto}
        onClose={() => setPesoAbierto(false)}
        athleteEmail={profile.email}
        logs={pesajes}
        hoy={TODAY_DATE}
      />

      {/* ── Nutrición: acceso rápido a la comida que toca. Justo debajo de peso
          y pasos (Dani, 28-10): es lo que más veces al día se abre desde aquí,
          y fuera del bloque del entreno para que salga aunque no haya rutina. */}
      {todaysDiet && diaNutricion && diaNutricion.meals.length > 0 && (
        <TarjetaNutricionHoy
          meals={diaNutricion.meals}
          doneItemIds={completionLog?.doneItemIds ?? []}
          objetivo={diaNutricion.objetivo}
          onAbrir={abrirNutricion}
        />
      )}

      {/* ═══ El reto de la semana ══════════════════════════════════════════
          Debajo de Nutrición de hoy (Dani, 29-10): arriba restaba sitio a lo
          que se abre varias veces al día. Antes iba lo primero porque:
           · Siempre hay uno — si el coach no asigna, se genera solo.
           · El progreso sale de lo ya registrado, sin marcar nada a mano.
           · El generador solo propone retos de los que HAY datos, así que un
             atleta que no ha sincronizado los pasos no recibe un reto de
             pasos que no pueda cumplir.
          Los pasos fallaban lo tercero y las fases lo primero: una fase la
          monta el coach a mano cliente a cliente, y ponerle los objetivos en
          la cara exige que eso esté impecable (Dani, 10-09-2026). */}
      {cargandoReto ? (
        <Skeleton className="h-[188px] w-full rounded-canvas" />
      ) : reto && (reto.pending
        ? <ChallengePendingCard />
        : <WeeklyChallengeCard challenge={reto.challenge!} progress={reto.progress!} streak={racha} destacado />
      )}


      {!loadingTraining && assignments.length === 0 && (
        <PlanInPreparationCard profile={profile} onNavigate={onNavigate} />
      )}

      {!loadingTraining && assignments.length > 0 && (
        <>
          {/* ── Tarjeta primaria: entreno de fuerza, salvo día de descanso con cardio prescrito ── */}
          {!cardioIsPrimary && todayAssignment && (
            <section ref={primaryCardRef} className={`protagonista rounded-canvas p-5 border ${todayAssignment.status === 'completed' ? 'bg-success/8 border-success/25' : 'bg-surface border-hairline'}`}>
              <p className="text-caption font-mono uppercase tracking-wider text-ink-2">
                Entreno de hoy{todayWorkout && ` · ${todayWorkout.exercises.length} ejercicio${todayWorkout.exercises.length === 1 ? '' : 's'}`}
              </p>
              <p className="font-display text-feature font-black uppercase text-ink mt-1">{todayWorkout?.name ?? 'Rutina'}</p>
              {todayAssignment.status === 'completed' ? (
                <p className="flex items-center gap-2 text-body-s font-sans font-bold text-success mt-3">
                  <Icon name="check_circle" size="m" />
                  Hecho
                </p>
              ) : (
                <Button onClick={() => onNavigate('training')} fullWidth size="l" className="mt-4">Empezar entreno</Button>
              )}
            </section>
          )}

          {cardioIsPrimary && cardioRx && (
            <section ref={primaryCardRef} className="protagonista rounded-canvas p-5 border bg-surface border-hairline">
              <p className="text-caption font-mono uppercase tracking-wider text-ink-2">Día de descanso · Cardio</p>
              <p className="font-display text-feature font-black uppercase text-ink mt-1">
                {cardioRx.type === 'zona2' ? 'Zona 2' : 'Intervalos'}
              </p>
              <Button onClick={() => onNavigate('cardio')} fullWidth size="l" className="mt-4">Empezar cardio</Button>
            </section>
          )}

          {isRestDay && !cardioRx && (() => {
            const proxima = sorted.find(a => a.date > TODAY_DATE && a.status === 'pending');
            const proximoWorkout = proxima ? getWorkout(proxima.workoutId) : undefined;
            return (
              <section className="rounded-canvas border border-dashed border-strong p-6 text-center">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-field bg-hairline">
                  <Icon name="bedtime" size="m" className="text-ink-3" />
                </span>
                <p className="font-sans text-body-s font-bold text-ink mt-3.5">Hoy toca descanso</p>
                {proximoWorkout && (
                  <p className="font-sans text-body-s text-ink-2 mt-1.5">
                    Próxima sesión: {proximoWorkout.name} · {formatDate(proxima!.date)}
                  </p>
                )}
              </section>
            );
          })()}

          {/* ── Cardio como fila secundaria cuando hoy toca fuerza ── */}
          {!cardioIsPrimary && cardioRx && (
            <div ref={cardioRowRef}>
              <TarjetaCardio
                cardio={cardioRx}
                hechasSemana={cardioSemana.hechas}
                hechoHoy={cardioSemana.hoy}
                onAbrir={() => onNavigate('cardio')}
              />
            </div>
          )}

        </>
      )}

      {/* Va ANTES de las tareas: si el atleta omitió el catálogo, es lo único
          de esta pantalla que le pide terminar algo que él mismo dejó a medias.
          No entra en PendingTasksPanel porque ahí todas las filas tienen la
          misma forma y esta lleva barra de progreso y recuento propios. */}
      <RecordatorioGimnasioCard email={profile.email} />

      {/* Notificaciones push (18-11): la única puerta para pedir el permiso.
          Discreta y aquí abajo, con lo que está «a medio configurar»; no sale
          sin clave VAPID, en la app nativa ni si ya están activas. */}
      <TarjetaActivarAvisos uid={profile.userId} />

      <PendingTasksPanel profile={profile} checkins={checkins} onNavigate={onNavigate} />

      <AthleteReportsPanel athleteEmail={profile.email} />

      {/* ── La vuelta del microciclo en curso, del Día 1 al Día N ────────────── */}
      {(loadingTraining || assignments.length > 0) && (
      <section className="bg-surface border border-hairline rounded-surface p-4 sm:p-5">
        <h2 className="font-sans font-bold uppercase tracking-tight text-title-s text-ink mb-3 pb-2 border-b border-hairline flex items-center gap-2">
          <Icon name="fitness_center" size="l" className="text-accent-ink" />
          Esta semana
          <button
            onClick={() => onNavigate('training')}
            className="ml-auto text-caption font-mono font-bold uppercase text-ink-2 hover:text-accent-ink transition-colors"
          >
            Ver todo
          </button>
        </h2>

        {loadingTraining ? (
          <div className="space-y-2">
            <Skeleton className="h-11 w-full rounded-surface" />
            <Skeleton className="h-11 w-full rounded-surface" />
          </div>
        ) : diasDelBloque.length === 0 ? (
          <p className="text-label text-ink-3 font-sans py-2">Sin entrenamientos pendientes esta semana.</p>
        ) : (
          <div className="space-y-2">
            {diasDelBloque.map(({ assignment: a, estado }) => (
              <ListRow
                key={a.id}
                onClick={() => onNavigate('training')}
                className={`rounded-control border bg-raised ${MARCO_DEL_DIA[estado]}`}
                title={getWorkout(a.workoutId)?.name || 'Rutina'}
                trailing={<span className={`font-mono text-caption flex-shrink-0 ${TEXTO_DEL_DIA[estado]}`}>{formatDate(a.date)}</span>}
              />
            ))}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
