import React, { useState, useEffect, useMemo, useRef } from 'react';
import { resumenDeNota, type ResumenTecnico } from '../utils/resumenTecnico';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PlanSemanal, UserProfile, Workout, WorkoutAssignment, WorkoutLog, WorkoutEntryLog, WorkoutExercise } from '../types';
import { expandSetGroups } from '../utils/setGroups';
import { conBackoffsDesdeTop } from '../utils/topSet';
import { cambiarEjercicio, cambiosRepetidos, reaplicarCambios, sustitutosOfrecidos, AVISO_CAMBIOS } from '../utils/cambioDeEjercicio';
import { createNotificationDeduped } from '../db/notifications';
import { COACH_EMAIL } from '../utils/coach';
import LoadHistoryPanel from './LoadHistoryPanel';
import {
  getWorkoutAssignmentsForAthlete, getWorkoutsByIds, getExercises,
  createWorkoutLog, updateWorkoutLog, updateWorkoutAssignment, getWorkoutLogs, getExerciseNotesForAthlete,
  getCardioAssignmentsForAthlete, getMesocycles,
} from '../dbService';
import { MONTHS_ES, addDays, formatDate, getWeekStart, hoyIsoLocal } from '../utils/trainingWeek';
import { bloquesDelCiclo, bloqueActual, BloqueDelCiclo, DiaDelCiclo, EstadoDeDia } from '../utils/cicloDelAtleta';
import { prefillWorkoutSets, entradasDeLaUltimaVez } from '../utils/setPrefill';
import { tipoDeSemana } from '../utils/tipoDeSemana';
import {
  alternarSesionFuera, cambiarPrerrelleno, esSesionFuera, fueraAlAbrir, serieConFuera, sesionesPendientesDeLaSemana,
} from '../utils/sesionFuera';
import { getPlanSemanal, guardarSesionesFuera } from '../db/planSemanal';
import { saltoReal, sesionesPreviasDe, topeDeMaquina } from '../utils/cargaSugerida';
import { conEstadoReal } from '../utils/estadoDeAsignacion';
import { mesocycleWeekNumber, resolverEjercicioDelMeso } from '../utils/progression';
import { marcarRetoParaReevaluar } from '../hooks/useRetoDeLaSemana';
import { ejerciciosDeSesionHecha, filasParaEditar, logDeAsignacion } from '../utils/sesionHecha';
import { cicloDiasDeMeso } from '../utils/asignacionMesociclo';
import { useToast } from '../hooks/useToast';
import { useTourTarget } from '../features/tutorial/TourTargetContext';
import { useTutorialEngine } from '../features/tutorial/TutorialEngine';
import { exerciseBestProgress, exerciseWeightTrend, ExerciseBestProgress } from '../utils/athleteMetrics';
import { allTimeBestBefore } from '../utils/trainingReport';
import { Skeleton } from './ui';
import { useBotonAtras } from '../services/botonAtras';
import {
  guardarSesion, cargarSesion, borrarSesion, borrarDescanso, formaDeSesion, tieneSeriesHechas,
  limpiarSesionesCaducadas, seriesHechasEnBorrador, cargarInicioSesion, guardarInicioSesion, retomarSesion,
} from '../utils/sesionEnCurso';
import { segundosTranscurridos } from '../utils/duracionSesion';
import { haptics } from '../services/haptics';
import { Badge, BadgeTone, Button, Icon, SegmentedControl, Chip, EmptyState } from './ui';
import WorkoutSessionPlayer, { SessionCelebration } from './training/WorkoutSessionPlayer';
import NovedadesDeSemana from './training/NovedadesDeSemana';
import ObjetivoDelBloque from './training/ObjetivoDelBloque';
import BloqueTerminado from './training/BloqueTerminado';
import SesionesFueraDeLaSemana from './training/SesionesFueraDeLaSemana';
import { gimnasioQueryKey } from '../features/gimnasio/MiGimnasioPanel';
import { getEstadoCatalogo } from '../db/machines';
import { progresoDelObjetivo, mesoDelObjetivo } from '../utils/progresoDelObjetivo';
import { bloqueTerminadoParaElAtleta } from '../utils/bloqueTerminado';
import { novedadesDeSemana, hayNovedades } from '../utils/semanasDelBloque';
import { novedadesDeLaSesion, type NovedadesDeLaSesion } from '../utils/planificadorProgresion';
import { cargarAvisoSesion, guardarAvisoSesion, borrarAvisoSesion } from '../utils/avisoDeSesion';
import { SetInput, nuevaSerieVacia, tieneReps, seriesHechas, filaASerie } from './training/setInput';
import { mejorRmValido } from './training/cierreDeEjercicio';
import { AL_VOLVER_A_LA_APP } from '../utils/refrescoDelAtleta';
import { dondePreguntar, esMotivoDeParada, type MotivoDeParada } from '../utils/queTeParo';

interface TrainingScreenProps {
  profile: UserProfile;
}

// ── Types ────────────────────────────────────────────────────────────────────

type MainTab = 'programa' | 'progresion';

// ── Helpers ──────────────────────────────────────────────────────────────────

function diaCorto(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${parseInt(d)} ${MONTHS_ES[parseInt(m) - 1]}`;
}

/** «Esta semana · 6 sep – 11 sep» — el rango REAL de la vuelta, no lunes-domingo. */
function etiquetaBloque(b: BloqueDelCiclo, esActual: boolean): string {
  const rango = `${diaCorto(b.primeraFecha)} – ${diaCorto(b.ultimaFecha)}`;
  return esActual ? `Esta semana · ${rango}` : rango;
}

// Un día del ciclo tiene un solo estado y un solo color: verde hecho, amarillo
// el de hoy, rojo el que se pasó, gris el que aún no toca. Antes el color salía
// del `status` de Firestore, que no distingue "pendiente de mañana" de
// "pendiente de anteayer" — las dos se pintaban de amarillo.
const ESTADO_LABEL: Record<EstadoDeDia, string> = {
  completado: 'Completado',
  saltado:    'Saltado',
  hoy:        'Hoy',
  perdido:    'No hecho',
  pendiente:  'Pendiente',
};

const ESTADO_TONE: Record<EstadoDeDia, BadgeTone> = {
  completado: 'success',
  saltado:    'neutral',
  hoy:        'accent',
  perdido:    'danger',
  pendiente:  'neutral',
};

const ESTADO_ICONO: Record<EstadoDeDia, string> = {
  completado: 'check_circle',
  saltado:    'skip_next',
  hoy:        'bolt',
  perdido:    'event_busy',
  pendiente:  'fitness_center',
};

const ESTADO_CIRCULO: Record<EstadoDeDia, string> = {
  completado: 'bg-success/15 text-success',
  saltado:    'bg-raised text-ink-2',
  hoy:        'bg-accent/15 text-accent-ink',
  perdido:    'bg-danger/10 text-danger',
  pendiente:  'bg-raised text-ink-2',
};

// ── Component ─────────────────────────────────────────────────────────────────

/** Lo que trae el borrador (texto libre en JSON) solo vale si es una de las tres. */
const esComoLlega = (v: unknown): v is NonNullable<WorkoutLog['comoLlega']> => v === 'bien' || v === 'normal' || v === 'justo';

export default function TrainingScreen({ profile }: TrainingScreenProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const tutorial = useTutorialEngine();

  // Objetivos del tour dentro de la tabla de ejercicios (solo el primer
  // ejercicio/primera fila importa). `useTourTarget` da una referencia
  // ESTABLE (useCallback) — llamarlo aquí, fuera del .map(), es obligatorio:
  // una función inline nueva en cada render (`el => registerTourTarget(...)`)
  // hace que React reenganche el ref en CADA render, y cada reenganche
  // notifica al registro y dispara un re-render → bucle infinito ("Maximum
  // update depth exceeded", ver el comentario en TourTargetContext.tsx).
  const videoTargetRef = useTourTarget('training-exercise-video');
  const setEditorTargetRef = useTourTarget('training-set-editor');
  const firstSetRowTargetRef = useTourTarget('training-first-set-row');
  const [mainTab, setMainTab] = useState<MainTab>('programa');

  // Data
  const assignmentsKey = ['workoutAssignmentsForAthlete', profile.userId] as const;
  const { data: asignacionesCrudas = [], isPending: loadingAssignments } = useQuery({
    queryKey: assignmentsKey,
    queryFn: () => getWorkoutAssignmentsForAthlete({ uid: profile.userId, email: profile.email }),
  });
  // Solo las rutinas que las asignaciones de ESTE atleta referencian, no la
  // colección entera de todos los atletas — antes `getWorkouts()` se bajaba
  // las rutinas de todos los clientes al móvil de cada atleta.
  const workoutIds = useMemo(() => Array.from(new Set(asignacionesCrudas.map(a => a.workoutId))), [asignacionesCrudas]);
  const { data: workouts = [], isPending: loadingWorkoutsQuery } = useQuery({
    queryKey: ['workoutsByIds', workoutIds],
    queryFn: () => getWorkoutsByIds(workoutIds),
    enabled: workoutIds.length > 0,
    ...AL_VOLVER_A_LA_APP,
  });
  // Con `enabled: false` la consulta se queda en `isPending` para siempre —
  // sin este `&&`, un atleta sin asignaciones vería el esqueleto de carga sin
  // fin en vez del estado vacío.
  const loadingWorkouts = workoutIds.length > 0 && loadingWorkoutsQuery;
  // Sembrar el catálogo de ejercicios es mantenimiento del coach (escribe en
  // `exercises`, colección de solo-coach) — ya se hace desde ExerciseLibraryScreen,
  // WorkoutsScreen y ClientHub. Aquí, en la pantalla del atleta, solo se lee:
  // llamar a seedExercisesIfEmpty() en una sesión de atleta encendía el banner
  // de "sin permiso para guardar" sin que el atleta tocara nada.
  const { data: exercises = [], isPending: loadingExercises } = useQuery({
    queryKey: ['exercises'],
    queryFn: getExercises,
  });
  const logsKey = ['workoutLogs', profile.email] as const;
  const { data: logs = [], isPending: loadingLogs } = useQuery({
    queryKey: logsKey,
    queryFn: () => getWorkoutLogs(profile.email),
  });
  /* Red de seguridad: si hay un entreno guardado para un día, ese día está
   * hecho aunque la asignación diga «pendiente». Cubre los datos que quedaron
   * mal antes del arreglo de la reprogramación (auditoría §4.1) y cualquier
   * otra vía que deje los dos campos en desacuerdo. Los logs ya estaban
   * cargados en esta pantalla: no cuesta ni una lectura más. */
  const assignments = useMemo(() => conEstadoReal(asignacionesCrudas, logs), [asignacionesCrudas, logs]);

  const { data: personalNotes = [], isPending: loadingNotes } = useQuery({
    queryKey: ['exerciseNotesForAthlete', profile.email],
    queryFn: () => getExerciseNotesForAthlete(profile.email),
  });
  // Solo para el aviso informativo de cierre de ejercicio ("hoy toca cardio
  // después") — no dispara ninguna navegación, así que basta con la misma
  // query que ya usan HomeScreen/CardioScreen, sin nada nuevo del lado del
  // backend.
  const { data: cardioAssignments = [] } = useQuery({
    // Misma clave que HomeScreen/CardioScreen/useCardioSession — antes llevaba
    // el sufijo "ForAthlete" y react-query la trataba como una consulta
    // aparte, así que esta pantalla pagaba su propia lectura en vez de
    // compartir la de las demás.
    queryKey: ['cardioAssignments', profile.email],
    queryFn: () => getCardioAssignmentsForAthlete(profile.email),
  });
  // Solo para resolver la progresión por semanas (Bloque F) al abrir una sesión — saber
  // en qué semana del mesociclo cae `activeAssignment.date` requiere el `startDate` del
  // Mesocycle, que hasta ahora esta pantalla no necesitaba cargar.
  const { data: mesocycles = [], isPending: loadingMesocycles } = useQuery({
    queryKey: ['mesocycles', profile.email],
    queryFn: () => getMesocycles(profile.email),
    ...AL_VOLVER_A_LA_APP,
  });
  // Los mesociclos entran en el `loading` porque son los que dicen dónde
  // empieza y acaba la vuelta: sin ellos la lista se agruparía un instante por
  // semanas de calendario y se recolocaría sola al llegar la consulta.
  const loading = loadingAssignments || loadingWorkouts || loadingExercises || loadingLogs || loadingNotes || loadingMesocycles;

  // Pending assignments more than a week past their date are lost — the athlete missed
  // the weekly block entirely. Persist so the coach sees it too (ClientHub). Runs once
  // per athlete once assignments have loaded (guard pattern like StepsWidget) instead of
  // being baked into the fetch, so this query's cache entry stays a plain, shareable read
  // (also used as-is by AthleteRoadmapScreen).
  const markLostInitFor = useRef<string | null>(null);
  useEffect(() => {
    if (loadingAssignments || markLostInitFor.current === profile.userId) return;
    markLostInitFor.current = profile.userId;
    const cutoffStr = addDays(hoyIsoLocal(), -7);
    const toMarkLost = assignments.filter(a => a.status === 'pending' && a.date < cutoffStr);
    if (toMarkLost.length === 0) return;
    const lostIds = new Set(toMarkLost.map(a => a.id));
    queryClient.setQueryData<WorkoutAssignment[]>(assignmentsKey, prev =>
      prev?.map(a => lostIds.has(a.id) ? { ...a, status: 'perdido' as const } : a));
    Promise.all(toMarkLost.map(a => updateWorkoutAssignment(a.id, { status: 'perdido' })))
      .catch(err => console.error('mark lost assignments failed:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingAssignments, profile.userId]);

  // List filter
  const [listFilter, setListFilter] = useState<WorkoutAssignment['status'] | 'all'>('pending');

  // Player state
  const [activeAssignment, setActiveAssignment] = useState<WorkoutAssignment | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<Workout | null>(null);
  const [playerSets, setPlayerSets] = useState<SetInput[][]>([]);
  const [prevEntries, setPrevEntries] = useState<WorkoutEntryLog[]>([]);
  const [isFinishing, setIsFinishing] = useState(false);
  const [celebration, setCelebration] = useState<SessionCelebration | null>(null);
  const [exerciseNoteInputs, setExerciseNoteInputs] = useState<string[]>([]);
  // D3: por ejercicio, si hoy cambia la máquina o el recorrido (referencia nueva).
  const [referenciasNuevas, setReferenciasNuevas] = useState<boolean[]>([]);
  // Por ejercicio, si hoy ha marcado «la máquina no da más peso».
  const [topesDeMaquina, setTopesDeMaquina] = useState<boolean[]>([]);
  // Por ejercicio (índice en orden), el ejercicio PAUTADO si hoy se ha
  // cambiado por su sustituto (utils/cambioDeEjercicio.ts). Solo esta sesión.
  const [originales, setOriginales] = useState<(WorkoutExercise | undefined)[]>([]);
  // D2: por ejercicio, qué paró la última serie (lo contesta al cerrarlo).
  const [quePararon, setQuePararon] = useState<(MotivoDeParada | undefined)[]>([]);
  // D5: molestia de 1 a 10 por ejercicio. D4: cómo llega hoy.
  const [molestias, setMolestias] = useState<(number | undefined)[]>([]);
  const [comoLlega, setComoLlega] = useState<WorkoutLog['comoLlega']>(undefined);
  // La nota de 1 a 10, si la sesión la pregunta así (ver PreguntaComoLlega.tsx).
  const [comoLlegaNota, setComoLlegaNota] = useState<number | undefined>(undefined);
  // Sesión fuera de su gimnasio (utils/sesionFuera.ts). Desde el 18-11 no se
  // cambia dentro de la sesión: la decide el panel de la semana, en Rutinas.
  const [fuera, setFuera] = useState(false);
  // D6: cansancio al salir (0-10). Se contesta en el diálogo de fin de sesión,
  // con el entreno ya guardado: `logGuardadoId` es el registro al que se añade.
  const [cansancioAlSalir, setCansancioAlSalir] = useState<number | undefined>(undefined);
  const [logGuardadoId, setLogGuardadoId] = useState<string | null>(null);
  const [workoutNoteInput, setWorkoutNoteInput] = useState('');
  // Cambios que el coach ha programado para ESTA sesión respecto a la misma
  // sesión la semana anterior, y qué contestó el atleta al aviso (null = aún
  // no lo ha visto). Ver utils/avisoDeSesion.ts.
  const [avisoSesion, setAvisoSesion] = useState<{ datos: NovedadesDeLaSesion; semana: number; leido: boolean | null } | null>(null);
  // Id del WorkoutLog que se está editando (asignación YA completada,
  // reabierta desde su tarjeta) — si tiene valor, `handleFinish` actualiza
  // ese registro en vez de crear uno nuevo. `null` = sesión normal.
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  // Cronómetro general de la sesión (cabecera del player): epoch ms de
  // cuando se abrió la sesión por primera vez. `null` al editar una sesión ya
  // completada, donde no hay cronómetro corriendo — ver `openPlayer` y
  // `reopenCompletedPlayer`. Vive en React para que el player lo pueda leer
  // en cada render; lo que sobrevive a que iOS mate la app es la copia en
  // `sesionEnCurso.ts` (`guardarInicioSesion`/`cargarInicioSesion`).
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  // No necesita re-render propio: solo lo lee el autoguardado, y cambia junto
  // con activeWorkout (mismo ciclo de vida que el resto del estado del player).
  const formaPrescritaRef = useRef<number[]>([]);

  // 05-5. Barrido de borradores de sesión caducados: una sesión que se abre y
  // nunca se termina deja su clave, y sin esto se acumularían una por semana.
  useEffect(() => { limpiarSesionesCaducadas(profile.email); }, [profile.email]);

  // Sesiones a medias, por assignmentId → nº de series ya marcadas (Dani,
  // 26-08). El borrador se guardaba desde 05-5 y se restauraba al reabrir la
  // sesión, pero era invisible desde fuera: la tarjeta seguía diciendo
  // «Empezar», así que nada te contaba que tenías medio entreno guardado
  // esperando. Se recalcula también al cerrar el player (`activeAssignment`
  // en las dependencias) para que al volver a la lista el contador esté al
  // día sin recargar la pantalla.
  // Un borrador caduca a las 36h (sesionEnCurso.ts) sin que cambie nada de lo
  // anterior — si la lista se queda abierta en primer plano más tiempo que
  // eso, el badge se quedaría clavado diciendo "Continuar" sobre un borrador
  // que `cargarSesion` ya descartaría en silencio al pulsarlo. Un tick cada
  // 10 min basta para que el badge se autocorrija sin depender de que el
  // atleta navegue a otro sitio y vuelva.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick(t => t + 1), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);
  const borradores = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const a of assignments) {
      const hechas = seriesHechasEnBorrador(profile.email, a.id);
      if (hechas > 0) mapa[a.id] = hechas;
    }
    return mapa;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments, profile.email, activeAssignment, tick]);

  // "Tu mejor serie" de la ficha de ejercicio (F3.13, Biblioteca panel 02) —
  // useMemo a nivel de componente, no dentro del .map() de tarjetas de
  // ejercicio: llamar un hook con un nº de iteraciones variable rompería las
  // Rules of Hooks si el entreno activo cambiara de nº de ejercicios entre
  // renders. Se calcula sobre TODOS los ejercicios del entreno de una vez.
  const exerciseProgressById = useMemo(() => {
    const map = new Map<string, { progress: ExerciseBestProgress; trend: number[] }>();
    for (const we of activeWorkout?.exercises ?? []) {
      const progress = exerciseBestProgress(logs, we.exerciseId);
      if (progress) map.set(we.exerciseId, { progress, trend: exerciseWeightTrend(logs, we.exerciseId) });
    }
    return map;
  }, [logs, activeWorkout]);

  // Solo la CardioAssignment PUNTUAL (con `date`) del mismo día del entreno —
  // las recurrentes por `timesPerWeek` no se pueden atribuir a un día exacto
  // sin más lógica, así que se dejan fuera a propósito (ver el plan).
  const sameDayCardio = activeAssignment
    ? cardioAssignments.find(c => c.active && c.date === activeAssignment.date) ?? null
    : null;

  // ── Derived ────────────────────────────────────────────────────────────────
  const getWorkout = (id: string) => workouts.find(w => w.id === id);
  const getExercise = (id: string) => exercises.find(e => e.id === id);
  // Con resumen técnico, la nota va en la franja de arriba y no se repite al pie.
  const resumenes = useMemo(() => {
    const mapa = new Map<string, ResumenTecnico>();
    for (const n of personalNotes) { const r = resumenDeNota(n); if (r) mapa.set(n.exerciseId, r); }
    return mapa;
  }, [personalNotes]);
  const getResumenTecnico = (exerciseId: string) => resumenes.get(exerciseId) ?? null;
  const getPersonalNote = (exerciseId: string) => (resumenes.has(exerciseId) ? undefined : personalNotes.find(n => n.exerciseId === exerciseId)?.observation);

  // La fecha LOCAL, no la de `toISOString()` (que es UTC): entre medianoche y
  // las 2 de la mañana en España el UTC va un día por detrás, y con él se
  // pintaba de rojo la sesión de hoy y de amarillo la de ayer.
  const today = hoyIsoLocal();

  // «¿Entrenas fuera esta semana?» (17-11-2026): las sesiones de esta semana
  // que el atleta marcó para hacer fuera de su gimnasio, en su plan semanal.
  // Clave propia y no la de Mi semana: allí se guarda el plan sin este campo
  // y su caché lo pisaría (utils/sesionFuera.ts, db/planSemanal.ts).
  // Solo si el atleta lo ha activado en Perfil › Mi gimnasio (18-11-2026).
  // Misma clave que Mi gimnasio y el aviso de Hoy: no añade una lectura.
  const { data: estadoGimnasio } = useQuery({
    queryKey: gimnasioQueryKey(profile.email),
    queryFn: () => getEstadoCatalogo(profile.email),
  });
  const fueraActivo = estadoGimnasio?.gimnasio.entrenoFuera === true;
  const lunesDeHoy = getWeekStart(today);
  const planFueraKey = ['sesionesFuera', profile.email, lunesDeHoy] as const;
  const { data: planDeLaSemana } = useQuery({
    queryKey: planFueraKey,
    queryFn: () => getPlanSemanal(profile.email, lunesDeHoy),
    enabled: fueraActivo,
    ...AL_VOLVER_A_LA_APP,
  });
  const sesionesFueraMarcadas = planDeLaSemana?.sesionesFuera ?? [];
  const [guardandoFuera, setGuardandoFuera] = useState(false);
  const sesionesDelPanelFuera = sesionesPendientesDeLaSemana<WorkoutAssignment>(assignments, lunesDeHoy)
    .map(a => ({ id: a.id, nombre: getWorkout(a.workoutId)?.name ?? 'Rutina', fecha: a.date }));
  /** Marca o desmarca una sesión como «fuera» en el plan de la semana. Se pinta
   *  al momento y, si no se puede guardar, vuelve atrás con un aviso. */
  const marcarSesionFuera = (id: string, avisarSiFalla = true) => {
    const anterior = queryClient.getQueryData<PlanSemanal | null>(planFueraKey);
    const marcadas = alternarSesionFuera(anterior?.sesionesFuera, id);
    queryClient.setQueryData<PlanSemanal | null>(planFueraKey, {
      ...(anterior ?? { id: `${profile.email}_${lunesDeHoy}`, athleteId: profile.email, semana: lunesDeHoy, platos: [] }),
      sesionesFuera: marcadas,
    });
    setGuardandoFuera(true);
    guardarSesionesFuera(profile.email, lunesDeHoy, marcadas)
      .catch(err => {
        console.warn('guardarSesionesFuera failed:', err);
        queryClient.setQueryData(planFueraKey, anterior ?? null);
        if (avisarSiFalla) showToast('No se ha podido guardar. Inténtalo otra vez.');
      })
      .finally(() => setGuardandoFuera(false));
  };

  const sortedAssignments = [...assignments].sort((a, b) => a.date.localeCompare(b.date));
  const filteredAssignments = listFilter === 'all'
    ? sortedAssignments
    : sortedAssignments.filter(a => a.status === listFilter);

  // La vuelta del microciclo que el atleta está viviendo, del Día 1 al Día N y
  // en ese orden. Sustituye al par «Esta semana (lunes-domingo) + Atrasados»:
  // la semana natural partía el ciclo por la mitad (Día 2…Día 6, Día 1, Día 2)
  // y los que se pasaban se acumulaban en un cajón al final. Ahora cada día
  // sale en su sitio con su color, y lo de vueltas anteriores no se arrastra.
  const bloques = useMemo(
    () => bloquesDelCiclo(assignments, workouts, mesocycles, today),
    [assignments, workouts, mesocycles, today],
  );
  const bloqueHoy = useMemo(() => bloqueActual(bloques, today), [bloques, today]);
  const diasDelBloque = bloqueHoy?.dias ?? [];

  // Lo que el coach ha programado que cambie ESTA semana de ciclo respecto a
  // la anterior (un top set nuevo, otro ejercicio, la descarga).
  // El objetivo del bloque en una frase y cuánto le falta (17-11-2026). Sin
  // hipótesis en el bloque no sale nada: el componente se calla solo.
  const objetivoDelBloque = useMemo(
    () => progresoDelObjetivo({ meso: mesoDelObjetivo(mesocycles, today), logs, exercises, workouts, assignments, hoy: today }),
    [mesocycles, logs, exercises, workouts, assignments, today],
  );
  // El bloque que acaba de terminar: sus «antes → después» y su constancia.
  const bloqueTerminado = useMemo(
    () => bloqueTerminadoParaElAtleta({ mesociclos: mesocycles, assignments, logs, exercises, hoy: today }),
    [mesocycles, assignments, logs, exercises, today],
  );

  const novedades = useMemo(() => {
    const primera = bloqueHoy?.dias[0]?.assignment;
    const meso = primera?.mesocycleId ? mesocycles.find(m => m.id === primera.mesocycleId) : undefined;
    if (!primera || !meso) return null;
    const semana = mesocycleWeekNumber(meso.startDate, primera.date, cicloDiasDeMeso(meso));
    const ejercicios = workouts
      .filter(w => w.mesocycleId === meso.id)
      .flatMap(w => w.exercises.map(we => ({ we, dia: w.name })));
    const n = novedadesDeSemana(ejercicios, meso, semana, id => exercises.find(e => e.id === id)?.name ?? 'Ejercicio');
    return hayNovedades(n) ? { n, clave: `${meso.id}_${semana}`, semana } : null;
  }, [bloqueHoy, mesocycles, workouts, exercises]);

  // El destacado es el de HOY; si hoy es descanso (o ya está hecho), el
  // siguiente que quede por hacer — nunca uno del pasado, que ya sale en rojo.
  const destacadoId =
    diasDelBloque.find(d => d.estado === 'hoy')?.assignment.id
    ?? diasDelBloque.find(d => d.estado === 'pendiente')?.assignment.id
    ?? null;

  const visiblePendingCount = diasDelBloque.filter(d => d.estado === 'hoy' || d.estado === 'pendiente' || d.estado === 'perdido').length;
  const bloqueCompletados = diasDelBloque.filter(d => d.estado === 'completado').length;

  // ── Player helpers ─────────────────────────────────────────────────────────
  // Fase 3 (decisión de Dani, 2026-08-07 — "Registro editable en la sesión"):
  // la tabla llega PRERRELLENADA con lo del último día y el atleta corrige,
  // no un campo vacío con el dato anterior solo como referencia gris. La
  // lógica vive en utils/setPrefill.ts (testeada ahí) para no depender de
  // montar todo el player en el test.
  const openPlayer = (assignment: WorkoutAssignment) => {
    const baseWorkout = getWorkout(assignment.workoutId);
    if (!baseWorkout) return;

    // Progresión por semanas (Bloque F): la rutina base es una sola plantilla
    // reutilizada en todas las semanas del mesociclo — aquí se resuelve cuál es la
    // prescripción EFECTIVA para la semana en la que cae esta fecha, sin tocar la
    // plantilla guardada.
    const meso = assignment.mesocycleId ? mesocycles.find(m => m.id === assignment.mesocycleId) : undefined;
    // Bloque H2.2 — con qué datos evalúan sus condiciones las reglas
    // condicionales ("+1 serie solo si..."). Solo adherencia de entrenamiento
    // y RIR medio son evaluables aquí (esta pantalla no carga dieta ni peso);
    // una condición que dependa de esas dos métricas simplemente no se aplica
    // desde la sesión del atleta — mismo comportamiento seguro que sin datos.
    const conditionCtx = { today: hoyIsoLocal(), workoutAssignments: assignments, workoutLogs: logs, bodyweightLogs: [] };
    const wo: Workout = meso
      ? {
          ...baseWorkout,
          exercises: baseWorkout.exercises.map(we =>
            resolverEjercicioDelMeso(we, meso, mesocycleWeekNumber(meso.startDate, assignment.date, cicloDiasDeMeso(meso)), conditionCtx)
          ),
        }
      : baseWorkout;

    // Para cada ejercicio de la rutina, la sesión registrada más reciente
    // entre TODAS las sesiones anteriores — es lo que rellena la tabla. Un
    // ejercicio saltado con motivo no cuenta como «la última vez» (F19): se
    // usa la sesión anterior que sí tenga series.
    const entries = entradasDeLaUltimaVez(logs, assignment.date);

    // F7a: en descarga, puente y vuelta de parón la tabla no llega con la
    // carga subida; se repite lo de la última vez.
    const semana = meso ? mesocycleWeekNumber(meso.startDate, assignment.date, cicloDiasDeMeso(meso)) : 0;
    const prerrellenadas = prefillWorkoutSets(wo, entries, id => saltoReal(logs, id), tipoDeSemana(meso, semana), false,
      id => sesionesPreviasDe(logs, id, assignment.date), id => topeDeMaquina(logs, id, assignment.date));
    // Fuera de su gimnasio: peso vacío y el objetivo del rango. Lo es si el
    // atleta la marcó en el panel de la semana (con el ajuste activado).
    const prerrellenadasFuera = prefillWorkoutSets(wo, entries, id => saltoReal(logs, id), tipoDeSemana(meso, semana), true);
    const marcadaEnElPanel = sesionesFueraMarcadas.includes(assignment.id);

    if (meso) {
      const base = baseWorkout.exercises.slice().sort((a, b) => a.order - b.order);
      const datos = novedadesDeLaSesion(base, meso, semana, baseWorkout.name, id => exercises.find(e => e.id === id)?.name ?? 'Ejercicio');
      setAvisoSesion(hayNovedades(datos.novedades)
        ? { datos, semana, leido: cargarAvisoSesion(profile.email, assignment.id) }
        : null);
    } else {
      setAvisoSesion(null);
    }
    // La forma PRESCRITA (sin las filas de dropset/myoreps que el atleta
    // pueda añadir después) — se guarda con cada autoguardado para poder
    // distinguir "el coach cambió la rutina" de "yo añadí una bajada".
    formaPrescritaRef.current = formaDeSesion(prerrellenadas);

    // 05-5. Si esta misma sesión quedó a medias —la app murió en segundo plano,
    // o el atleta salió a la lista entre series— se recupera lo que ya había
    // marcado en vez de volver a empezar. `cargarSesion` solo devuelve algo si
    // la rutina sigue teniendo la misma forma; si el coach la cambió, prefiere
    // perder el borrador antes que colocar los kilos en el ejercicio de al lado.
    const borrador = cargarSesion(profile.email, assignment.id, wo.id, formaDeSesion(prerrellenadas));

    // Cronómetro general: empieza a contar AL ABRIR, no al marcar la primera
    // serie. Si ya había un inicio guardado de esta misma sesión (se salió y
    // se volvió a entrar, o la app murió en segundo plano) se recupera tal
    // cual; si no, arranca aquí y se persiste de inmediato — no se espera a
    // que `guardarSesion` decida que hay trabajo que proteger, porque para
    // entonces ya habrían pasado minutos reales de sesión sin contar.
    //
    // Pero sin ninguna serie marcada el inicio guardado no vale (Dani,
    // 01-10): abrir la sesión por la mañana solo para mirarla y entrenar por
    // la tarde sumaba las horas de en medio. Mientras no haya trabajo hecho,
    // cada apertura vuelve a empezar de cero.
    //
    // «¿Cómo llegas hoy?» sigue la misma regla (Dani, 25-11): con series
    // marcadas no se vuelve a preguntar; si solo entró, contestó y salió, sí.
    const retomada = retomarSesion(borrador, cargarInicioSesion(profile.email, assignment.id), Date.now());
    guardarInicioSesion(profile.email, assignment.id, retomada.iniciadaEn);
    setSessionStartedAt(retomada.iniciadaEn);

    setActiveAssignment(assignment);
    // Los cambios por el sustituto que ya había en el borrador.
    const conCambios = reaplicarCambios(wo.exercises.slice().sort((a, b) => a.order - b.order), borrador?.cambios, exercises);
    setActiveWorkout({ ...wo, exercises: conCambios.ejercicios });
    setOriginales(conCambios.originales);
    // El panel de la semana manda. Si entre una apertura y otra la marcó o la
    // desmarcó, las filas del borrador que no ha tocado pasan al otro modo.
    const arrancaFuera = fueraAlAbrir(fueraActivo, marcadaEnElPanel);
    setFuera(arrancaFuera);
    const fueraDelBorrador = borrador?.fuera === true;
    setPlayerSets(borrador?.playerSets
      ? (fueraDelBorrador === arrancaFuera
          ? borrador.playerSets
          : cambiarPrerrelleno(borrador.playerSets,
              fueraDelBorrador ? prerrellenadasFuera : prerrellenadas,
              arrancaFuera ? prerrellenadasFuera : prerrellenadas))
      : (arrancaFuera ? prerrellenadasFuera : prerrellenadas));
    setExerciseNoteInputs(borrador?.exerciseNoteInputs
      ?? wo.exercises.slice().sort((a, b) => a.order - b.order).map(() => ''));
    setReferenciasNuevas(Array.isArray(borrador?.referenciasNuevas) ? borrador.referenciasNuevas : []);
    setTopesDeMaquina(Array.isArray(borrador?.topesDeMaquina) ? borrador.topesDeMaquina : []);
    setQuePararon(Array.isArray(borrador?.quePararon)
      ? borrador.quePararon.map(m => (esMotivoDeParada(m) ? m : undefined)) : []);
    setMolestias(Array.isArray(borrador?.molestias) ? borrador.molestias.map(m => m ?? undefined) : []);
    setComoLlega(esComoLlega(retomada.comoLlega) ? retomada.comoLlega : undefined);
    setComoLlegaNota(retomada.comoLlegaNota);
    setWorkoutNoteInput(borrador?.workoutNoteInput ?? '');
    setCelebration(null);
    setPrevEntries(entries);

    if (borrador && tieneSeriesHechas(borrador)) {
      const hechas = borrador.playerSets.reduce((n, ex) => n + ex.filter(s => s.done).length, 0);
      showToast(`Recuperamos tu sesión: ${hechas} ${hechas === 1 ? 'serie marcada' : 'series marcadas'}.`);
    }
  };

  /** Reabre una asignación YA completada para corregir algo (peso/reps mal
   * apuntados, por ejemplo). A diferencia de `openPlayer`, la tabla no se
   * prerrellena con la sesión anterior sino con lo que de verdad se guardó
   * en ESTE `WorkoutLog`, con esas series marcadas como hechas, así que un
   * ejercicio completo se ve "cerrado" hasta que se pulse "Editar" (ver
   * ExerciseCloseCard/WorkoutSessionPlayer). Las series pautadas que no se
   * hicieron llegan detrás, sin marcar, para poder completar una sesión que se
   * terminó sin querer (`filasParaEditar`). Y como completarla puede ser media
   * hora más de gimnasio, lo que no se llegó a guardar se recupera del borrador
   * local, igual que en una sesión normal. */
  const reopenCompletedPlayer = (assignment: WorkoutAssignment) => {
    // Por id y, si no, por fecha: una asignación recreada al reprogramar el
    // mesociclo tiene id nuevo, pero el entreno de ese día sigue siendo suyo.
    const existingLog = logDeAsignacion(logs, assignment);
    if (!existingLog) {
      showToast('No se encontró el registro de esta sesión.');
      return;
    }
    // Sin rutina (se borró al rehacer el bloque) la sesión se reconstruye
    // entera desde el registro, en vez de no abrir nada.
    const baseWorkout: Workout = getWorkout(assignment.workoutId)
      ?? { id: assignment.workoutId, ownerId: '', name: 'Sesión registrada', exercises: [] };

    const meso = assignment.mesocycleId ? mesocycles.find(m => m.id === assignment.mesocycleId) : undefined;
    const conditionCtx = { today: hoyIsoLocal(), workoutAssignments: assignments, workoutLogs: logs, bodyweightLogs: [] };
    const resueltos = meso
      ? baseWorkout.exercises.map(we =>
          resolverEjercicioDelMeso(we, meso, mesocycleWeekNumber(meso.startDate, assignment.date, cicloDiasDeMeso(meso)), conditionCtx)
        )
      : baseWorkout.exercises;
    // La sesión como se HIZO, no como está la rutina hoy: si el coach cambió
    // el mesociclo después, los ejercicios apuntados que ya no están en la
    // rutina se perdían de la pantalla —y al guardar, del registro—.
    const wo: Workout = { ...baseWorkout, exercises: ejerciciosDeSesionHecha(resueltos, existingLog) };
    const orderedExercises = wo.exercises.slice().sort((a, b) => a.order - b.order);

    // "Última vez" para la referencia en pantalla: la sesión anterior a
    // ESTA, no la propia sesión que se está editando.
    const prevEntriesForEdit = entradasDeLaUltimaVez(logs, assignment.date, existingLog.id);
    const tipo = meso
      ? tipoDeSemana(meso, mesocycleWeekNumber(meso.startDate, assignment.date, cicloDiasDeMeso(meso)))
      : null;
    // Lo que tocaba, prerrellenado como al empezar: de aquí salen las series
    // que faltan.
    const prerrellenadas = prefillWorkoutSets(wo, prevEntriesForEdit, id => saltoReal(logs, id), tipo, esSesionFuera(existingLog),
      id => sesionesPreviasDe(logs, id, assignment.date), id => topeDeMaquina(logs, id, assignment.date));

    const playerSetsFromLog: SetInput[][] = orderedExercises.map((we, exIdx) => {
      const entry = existingLog.entries.find(e => e.exerciseId === we.exerciseId);
      const hechas: SetInput[] = (entry?.sets ?? []).map(s => ({
        weight: String(s.weight),
        repsDone: String(s.repsDone),
        rir: s.alFallo ? 'fallo' : String(s.rir),
        done: true,
        ...(s.segmento ? { segmento: true } : {}),
        ...(s.segmento && s.segmentoDe ? { segmentoDe: s.segmentoDe } : {}),
        // Al corregir una sesión se conserva la hora original de cada serie.
        ...(s.hechaEn ? { hechaEn: s.hechaEn } : {}),
        // Y si el RIR lo apuntó el atleta o no (D1b). Un registro antiguo no
        // lleva la marca y sigue sin ella salvo que ahora lo cambie.
        ...(s.rirApuntado != null ? { rirApuntado: s.rirApuntado } : {}),
      }));
      return filasParaEditar(hechas, prerrellenadas[exIdx] ?? [], expandSetGroups(we));
    });
    const exerciseNoteInputsFromLog = orderedExercises.map(we =>
      existingLog.entries.find(e => e.exerciseId === we.exerciseId)?.note ?? '');

    // Lo que se quedó sin guardar la última vez que se abrió para editar. Solo
    // si es posterior a lo guardado: si no, el registro es más nuevo.
    formaPrescritaRef.current = formaDeSesion(playerSetsFromLog);
    const guardado = cargarSesion(profile.email, assignment.id, wo.id, formaPrescritaRef.current);
    const borrador = guardado && guardado.guardadoEn > existingLog.completedAt ? guardado : null;

    setActiveAssignment(assignment);
    setActiveWorkout(wo);
    setPlayerSets(borrador?.playerSets ?? playerSetsFromLog);
    setExerciseNoteInputs(borrador?.exerciseNoteInputs ?? exerciseNoteInputsFromLog);
    setReferenciasNuevas(orderedExercises.map(we =>
      existingLog.entries.find(e => e.exerciseId === we.exerciseId)?.nuevaReferencia === true));
    setTopesDeMaquina(orderedExercises.map(we =>
      existingLog.entries.find(e => e.exerciseId === we.exerciseId)?.topeDeMaquina === true));
    setQuePararon(orderedExercises.map((we, i) => {
      const m = borrador?.quePararon ? borrador.quePararon[i] : existingLog.entries.find(e => e.exerciseId === we.exerciseId)?.queParo;
      return esMotivoDeParada(m) ? m : undefined;
    }));
    setMolestias(orderedExercises.map((we, i) => (borrador?.molestias
      ? borrador.molestias[i] ?? undefined
      : existingLog.entries.find(e => e.exerciseId === we.exerciseId)?.molestia)));
    // Lo que se cambió ese día sigue constando como cambio al corregir.
    setOriginales(orderedExercises.map(we => {
      const de = existingLog.entries.find(e => e.exerciseId === we.exerciseId)?.cambioDe;
      return de ? { ...we, exerciseId: de } : undefined;
    }));
    setComoLlega(existingLog.comoLlega);
    setComoLlegaNota(existingLog.comoLlegaNota);
    setFuera(esSesionFuera(existingLog));
    setWorkoutNoteInput(borrador?.workoutNoteInput ?? existingLog.note ?? '');
    setCelebration(null);
    setPrevEntries(prevEntriesForEdit);
    setEditingLogId(existingLog.id);
    setAvisoSesion(null);
    // Editar no tiene cronómetro en marcha: el player enseña la duración que
    // ya se guardó con el log (`completedDurationSeg`, prop aparte), no una
    // que siga corriendo.
    setSessionStartedAt(null);
    if (borrador && JSON.stringify(borrador.playerSets) !== JSON.stringify(playerSetsFromLog)) {
      showToast('Recuperamos los cambios que no habías guardado.');
    }
  };

  /** Cierra el player y deja el estado como estaba antes de abrirlo. **No borra
   *  el borrador a propósito**: salir a la lista a mitad de sesión es algo que
   *  se hace para mirar otra cosa, no para tirar 20 minutos de trabajo, así que
   *  volver a entrar en la misma sesión la recupera. El borrador solo se borra
   *  cuando la sesión se cierra de verdad: al terminarla o al saltarla. */
  const cerrarPlayer = () => {
    setActiveAssignment(null);
    setActiveWorkout(null);
    setPlayerSets([]);
    setPrevEntries([]);
    setExerciseNoteInputs([]);
    setReferenciasNuevas([]);
    setOriginales([]);
    setQuePararon([]);
    setMolestias([]);
    setComoLlega(undefined);
    setComoLlegaNota(undefined);
    setFuera(false);
    setCansancioAlSalir(undefined);
    setLogGuardadoId(null);
    setWorkoutNoteInput('');
    setEditingLogId(null);
    // Solo se limpia el estado de React, no el inicio guardado en
    // `sesionEnCurso.ts`: salir a la lista a mitad de sesión no debe
    // reiniciar el cronómetro, igual que no borra el borrador de series.
    setSessionStartedAt(null);
  };

  // Solo se copia el array del ejercicio TOCADO, no los de todos — antes
  // `prev.map(ex => [...ex])` clonaba las N filas de series en cada tecla,
  // así que `exSets` cambiaba de referencia para TODOS los ejercicios de la
  // sesión aunque solo uno tuviera un cambio real. Con ExerciseCard en
  // React.memo (ver WorkoutSessionPlayer.tsx) eso habría invalidado el memo
  // de cada tarjeta cada vez que se marcaba una sola serie — el caso más
  // frecuente de toda la pantalla.
  const updateSet = (exIdx: number, sIdx: number, field: keyof SetInput, value: string | boolean) => {
    setPlayerSets(prev => {
      const fila = { ...prev[exIdx][sIdx], [field]: value };
      // F23: una fila sin repeticiones no se da por hecha, venga de donde
      // venga la orden (la tarjeta, que además avisa; el botón del bloqueo;
      // «Cerrar ejercicio»). Va dentro del actualizador para ver las
      // repeticiones recién escritas en la misma tanda. El peso 0 sí vale.
      if (field === 'done' && value === true && !tieneReps(fila)) return prev;
      const next = [...prev];
      next[exIdx] = [...next[exIdx]];
      // D1: la hora a la que se marca la serie. Corrigiendo una sesión ya
      // terminada no se sella (ahí «ahora» no es cuando se hizo) y se conserva
      // la que tuviera; al desmarcar, se quita.
      if (field === 'done') {
        if (value === true) { if (!editingLogId) fila.hechaEn = new Date().toISOString(); }
        else delete fila.hechaEn;
      }
      next[exIdx][sIdx] = fila;
      // Top set marcada: las back-off que faltan pasan a su % menos (14-12-2026).
      if (field === 'done' && value === true && activeWorkout) {
        const we = activeWorkout.exercises.slice().sort((a, b) => a.order - b.order)[exIdx];
        if (we) next[exIdx] = [...conBackoffsDesdeTop(next[exIdx], expandSetGroups(we), sIdx)];
      }
      return next;
    });
  };

  /** Añade una bajada (dropset) o miniserie (myoreps) suelta durante la
   * sesión — mismo `SetInput` que cualquier otra fila, con `segmento: true`
   * para que no cuente como una serie más (volumen, estímulo). `sesionEnCurso.ts` ya sabe tolerar que el borrador tenga más
   * series por ejercicio que el prerelleno recién calculado. */
  const addSetRow = (exIdx: number, segmentoDe: number) => {
    setPlayerSets(prev => {
      const next = [...prev];
      next[exIdx] = [...(next[exIdx] || []), nuevaSerieVacia(true, segmentoDe)];
      return next;
    });
  };

  const marcarTopeDeMaquina = (exIdx: number, marcado: boolean) => {
    setTopesDeMaquina(prev => {
      const next = [...prev];
      next[exIdx] = marcado;
      return next;
    });
  };

  const marcarReferenciaNueva = (exIdx: number, marcada: boolean) => {
    setReferenciasNuevas(prev => {
      const next = [...prev];
      next[exIdx] = marcada;
      return next;
    });
  };

  // D2: en qué ejercicios de esta sesión se pregunta «¿qué te ha parado?» —
  // los ejercicios clave del mesociclo o, si no hay, los dos primeros.
  const preguntarQueParo = useMemo(() => {
    if (!activeWorkout) return [];
    const ids = activeWorkout.exercises.slice().sort((a, b) => a.order - b.order).map(we => we.exerciseId);
    const meso = activeAssignment?.mesocycleId ? mesocycles.find(m => m.id === activeAssignment.mesocycleId) : undefined;
    return dondePreguntar(ids, meso?.ejerciciosClave);
  }, [activeWorkout, activeAssignment, mesocycles]);

  // F7a: si la sesión abierta cae en semana de descarga, puente o vuelta de
  // parón, para que sus tarjetas no sugieran subir carga.
  const tipoSemanaActiva = useMemo(() => {
    const meso = activeAssignment?.mesocycleId ? mesocycles.find(m => m.id === activeAssignment.mesocycleId) : undefined;
    if (!activeAssignment || !meso) return null;
    return tipoDeSemana(meso, mesocycleWeekNumber(meso.startDate, activeAssignment.date, cicloDiasDeMeso(meso)));
  }, [activeAssignment, mesocycles]);

  // Cambiar un ejercicio por una de las variantes del coach (08-12-2026): solo
  // en esta sesión, con la misma pauta, y la tabla se rellena con lo último
  // que hizo de ESE ejercicio. Solo antes de marcar ninguna serie.
  const ponerEjercicio = (exIdx: number, nuevo: WorkoutExercise, original: WorkoutExercise | undefined) => {
    if (!activeWorkout) return;
    const ordenados = activeWorkout.exercises.slice().sort((a, b) => a.order - b.order);
    const actual = ordenados[exIdx];
    if (!actual || (playerSets[exIdx] ?? []).some(s => s.done)) return;
    setActiveWorkout({ ...activeWorkout, exercises: activeWorkout.exercises.map(we => (we === actual ? nuevo : we)) });
    setOriginales(prev => { const next = [...prev]; next[exIdx] = original; return next; });
    const [filas] = prefillWorkoutSets({ ...activeWorkout, exercises: [nuevo] }, prevEntries, id => saltoReal(logs, id), tipoSemanaActiva, fuera,
      id => sesionesPreviasDe(logs, id, activeAssignment?.date ?? hoyIsoLocal()),
      id => topeDeMaquina(logs, id, activeAssignment?.date ?? hoyIsoLocal()));
    setPlayerSets(prev => { const next = [...prev]; next[exIdx] = filas ?? []; return next; });
    // «Otra máquina» era del ejercicio de antes.
    setReferenciasNuevas(prev => { const next = [...prev]; next[exIdx] = false; return next; });
    setTopesDeMaquina(prev => { const next = [...prev]; next[exIdx] = false; return next; });
  };

  const cambiarPorSustituto = (exIdx: number, id: string) => {
    const we = activeWorkout?.exercises.slice().sort((a, b) => a.order - b.order)[exIdx];
    const sustituto = we && sustitutosOfrecidos(we, exercises).find(e => e.id === id);
    if (!we || !sustituto || originales[exIdx]) return;
    ponerEjercicio(exIdx, cambiarEjercicio(we, sustituto), we);
    void haptics.light();
  };

  const deshacerCambio = (exIdx: number) => {
    const original = originales[exIdx];
    if (original) ponerEjercicio(exIdx, original, undefined);
  };

  const marcarQueParo = (exIdx: number, motivo: MotivoDeParada | undefined) => {
    setQuePararon(prev => {
      const next = [...prev];
      next[exIdx] = motivo;
      return next;
    });
  };

  const marcarMolestia = (exIdx: number, valor: number | undefined) => {
    setMolestias(prev => {
      const next = [...prev];
      next[exIdx] = valor;
      return next;
    });
  };

  const updateExerciseNote = (exIdx: number, value: string) => {
    setExerciseNoteInputs(prev => {
      const next = [...prev];
      next[exIdx] = value;
      return next;
    });
  };

  // 07-9. El player no es una ruta, es estado de esta pantalla, así que sin
  // esto el Atrás de Android navegaba fuera del entrenamiento —o cerraba la
  // app— en vez de volver a la lista de sesiones. Se apila igual que un
  // overlay, y mientras la celebración esté abierta manda ella.
  useBotonAtras(cerrarPlayer, !!activeAssignment && !celebration);

  // Solo cuentan las series con repeticiones (F23): son las que se guardan.
  const canFinish = playerSets.some(exSets => seriesHechas(exSets).length > 0);

  // 05-5. Autoguardado del entrenamiento en curso: cada serie marcada y cada
  // nota persiste al instante en el dispositivo. Antes, la única escritura era
  // «Terminar sesión», así que 40 minutos de gimnasio con la pantalla apagada
  // entre series desaparecían si iOS decidía matar la app en segundo plano.
  useEffect(() => {
    if (!activeAssignment || !activeWorkout || celebration) return;

    const hayTrabajo = canFinish
      || workoutNoteInput.trim() !== ''
      || exerciseNoteInputs.some(n => n.trim() !== '');

    // Una tabla solo prerrellenada, sin nada marcado, no es trabajo que
    // proteger: guardarla dejaría una clave por cada sesión que se abre y se
    // cierra sin entrenar. Y si el atleta desmarca todo, el borrador se va con
    // ello en vez de quedarse resucitando series que él mismo quitó.
    if (!hayTrabajo) {
      // El inicio se queda: si luego marca una serie, el cronómetro sigue
      // contando desde que abrió (al reabrir sin series se pone de cero igual).
      borrarSesion(profile.email, activeAssignment.id, { conservarInicio: true });
      return;
    }

    guardarSesion(profile.email, {
      assignmentId:      activeAssignment.id,
      workoutId:         activeWorkout.id,
      playerSets,
      exerciseNoteInputs,
      referenciasNuevas,
      topesDeMaquina,
      // Los huecos del array salen como `null` al pasar por JSON.
      quePararon:        quePararon.map(m => m ?? null),
      molestias:         molestias.map(m => m ?? null),
      comoLlega,
      ...(comoLlegaNota != null ? { comoLlegaNota } : {}),
      fuera,
      workoutNoteInput,
      cambios:           originales.some(Boolean)
        ? activeWorkout.exercises.slice().sort((a, b) => a.order - b.order)
            .map((we, i) => (originales[i] ? { de: originales[i]!.exerciseId, a: we.exerciseId } : null))
        : undefined,
      guardadoEn:        new Date().toISOString(),
      formaPrescrita:    formaPrescritaRef.current,
    });
  }, [activeAssignment, activeWorkout, playerSets, exerciseNoteInputs, referenciasNuevas, topesDeMaquina, quePararon, molestias, comoLlega, fuera, workoutNoteInput,
      celebration, canFinish, profile.email, comoLlegaNota, originales]);

  const handleFinish = async () => {
    if (!activeAssignment || !activeWorkout || !canFinish) return;
    setIsFinishing(true);
    try {
      const orderedExercises = activeWorkout.exercises.slice().sort((a, b) => a.order - b.order);
      const entries: WorkoutEntryLog[] = orderedExercises
        .map((we, exIdx) => ({
          exerciseId: we.exerciseId,
          // F23: marcada Y con repeticiones. Una fila marcada en blanco (de un
          // borrador anterior al arreglo) se guardaba como 0 kg × 0 reps.
          // D1b: cada serie guarda si el RIR lo eligió el atleta (`rirApuntado`).
          // Fuera de su gimnasio, la marca va en cada serie (utils/sesionFuera.ts);
          // al apagarlo en una corrección, se quita.
          sets: seriesHechas<SetInput>(playerSets[exIdx] || []).map(s => serieConFuera(filaASerie(s), fuera)),
          note: (exerciseNoteInputs[exIdx] || '').trim() || undefined,
          ...(referenciasNuevas[exIdx] ? { nuevaReferencia: true } : {}),
          ...(topesDeMaquina[exIdx] ? { topeDeMaquina: true } : {}),
          ...(originales[exIdx] ? { cambioDe: originales[exIdx]!.exerciseId } : {}),
          ...(quePararon[exIdx] ? { queParo: quePararon[exIdx] } : {}),
          // La molestia solo vale mientras siga diciendo que eso fue lo que le paró.
          ...(quePararon[exIdx] === 'molestia' && molestias[exIdx] ? { molestia: molestias[exIdx] } : {}),
        }))
        // Antes era `.filter(e => e.sets.length > 0)` a secas, y eso TIRABA la
        // nota de un ejercicio que no se llegó a hacer: el atleta escribía «no
        // pude, máquina ocupada» y al guardar desaparecía. Justo el caso en el
        // que la nota es lo único que hay que contar. Ahora se conserva la
        // entrada si tiene series O si tiene nota.
        .filter(e => e.sets.length > 0 || !!e.note);

      const now = new Date().toISOString();

      // Editando una sesión YA completada: se actualiza el mismo `WorkoutLog`
      // (nada de PRs/celebración — es una corrección, no un entreno nuevo; y
      // comparar la sesión contra sí misma daría un "récord" falso).
      if (editingLogId) {
        // `fuera: false` solo si antes lo estaba: así una corrección cualquiera
        // no le añade el campo a un registro que nunca lo tuvo.
        const original = logs.find(l => l.id === editingLogId);
        const marcaFuera = fuera || original?.fuera ? { fuera } : {};
        // Lo que el coach contestó a la nota de un ejercicio sigue ahí mientras
        // la nota sea la misma: guardar una corrección lo borraba.
        const conRespuestas = entries.map(e => {
          const antes = original?.entries.find(o => o.exerciseId === e.exerciseId);
          if (!antes || !e.note || antes.note !== e.note) return e;
          return {
            ...e,
            ...(antes.noteCoachSeen != null ? { noteCoachSeen: antes.noteCoachSeen } : {}),
            ...(antes.noteReply ? { noteReply: antes.noteReply } : {}),
          };
        });
        await updateWorkoutLog(editingLogId, {
          entries: conRespuestas,
          note: workoutNoteInput.trim() || undefined,
          completedAt: now,
          ...marcaFuera,
        });
        queryClient.setQueryData<WorkoutLog[]>(logsKey, prev => prev?.map(l =>
          l.id === editingLogId ? { ...l, entries: conRespuestas, note: workoutNoteInput.trim() || undefined, completedAt: now, ...marcaFuera } : l
        ));
        // Ya está en Firestore: el borrador y el descanso sobran. Y si ha
        // completado series que faltaban, el reto de la semana puede moverse.
        borrarSesion(profile.email, activeAssignment.id);
        borrarDescanso(profile.email, activeAssignment.id);
        marcarRetoParaReevaluar(queryClient, profile.email);
        void haptics.success();
        showToast('Cambios guardados.');
        cerrarPlayer();
        return;
      }

      // PRs: mejor 1RM estimado de esta sesión por ejercicio contra el mejor
      // histórico ANTES de esta fecha — mismo criterio que el motor de
      // reportes (exige historial previo; un primer registro nunca es récord).
      const priorBest = allTimeBestBefore(logs, activeAssignment.date);
      const prs: SessionCelebration['prs'] = [];
      for (const entry of entries) {
        // Con referencia nueva (otra máquina u otro recorrido) no hay marca
        // anterior con la que comparar: no puede ser récord (D3).
        if (entry.nuevaReferencia) continue;
        // D9: el récord de RM solo se celebra con una serie válida para estimarlo.
        const newBest = mejorRmValido(entry.sets)?.rm ?? 0;
        const prevBest = priorBest.get(entry.exerciseId);
        if (newBest > 0 && prevBest != null && newBest > prevBest) {
          prs.push({ exerciseId: entry.exerciseId, name: getExercise(entry.exerciseId)?.name || entry.exerciseId, newBest });
        }
      }
      const tonnage = entries.reduce((sum, e) => sum + e.sets.reduce((s, set) => s + set.weight * set.repsDone, 0), 0);
      const totalSets = entries.reduce((sum, e) => sum + e.sets.length, 0);
      const isFirstEver = logs.length === 0;

      // Duración real de la sesión: de `sessionStartedAt` (instante en que se
      // ABRIÓ el player) a ahora. Si falta el inicio — borrador viejo de
      // antes de que existiera este cronómetro, o caducado a las 36h — se
      // omiten los dos campos en vez de inventar una duración; `undefined`
      // llega a Firestore vía `stripUndefined` igual que `note` más abajo.
      const duracionSeg = sessionStartedAt != null ? segundosTranscurridos(sessionStartedAt, Date.now()) : undefined;
      const startedAtIso = sessionStartedAt != null ? new Date(sessionStartedAt).toISOString() : undefined;

      const newLog = await createWorkoutLog({
        athleteId:   profile.email,
        workoutId:   activeWorkout.id,
        assignmentId: activeAssignment.id,
        mesocycleId:  activeAssignment.mesocycleId,
        date:         activeAssignment.date,
        completedAt:  now,
        entries,
        note: workoutNoteInput.trim() || undefined,
        startedAt: startedAtIso,
        duracionSeg,
        comoLlega,
        ...(comoLlegaNota != null ? { comoLlegaNota } : {}),
        // Para el coach: si la sesión traía cambios, si el atleta leyó el aviso.
        novedadesVistas: avisoSesion ? avisoSesion.leido === true : undefined,
        ...(fuera ? { fuera: true } : {}),
      });

      // El entrenamiento ya está a salvo en `workoutLogs` en este punto. Marcar
      // la asignación como completada es una segunda escritura independiente
      // — si falla, el atleta no debe pensar que ha perdido la sesión (bug
      // real: antes las dos escrituras compartían el mismo mensaje de error,
      // así que un fallo aquí decía "no se pudo guardar el entrenamiento"
      // aunque el entreno sí estuviera guardado).
      let assignmentUpdateFailed = false;
      try {
        await updateWorkoutAssignment(activeAssignment.id, { status: 'completed' });
        queryClient.setQueryData<WorkoutAssignment[]>(assignmentsKey, prev => prev?.map(a =>
          a.id === activeAssignment.id ? { ...a, status: 'completed' } : a
        ));
      } catch (err) {
        console.error('No se pudo marcar la asignación como completada:', err);
        assignmentUpdateFailed = true;
      }

      queryClient.setQueryData<WorkoutLog[]>(logsKey, prev => [...(prev ?? []), newLog]);
      // D6: el diálogo de fin de sesión pregunta el cansancio y lo añade a este registro.
      setCansancioAlSalir(undefined);
      setLogGuardadoId(newLog.id);
      /* El reto de la semana puede haberse movido con este entreno —«sentadilla
         a 100 kg», «12 series de pecho»— así que se marca para reevaluar. Sin
         esto, Inicio seguiría enseñando el progreso de la última evaluación
         (ver `evaluadoEn` en types.ts) y la barra no se movía hasta el día
         siguiente: justo después de entrenar es cuando el atleta quiere verla
         subir. Solo cuesta lecturas al terminar una sesión, no en cada
         apertura de la app. */
      marcarRetoParaReevaluar(queryClient, profile.email);
      // Si con este entreno ya van 3 cambios del mismo ejercicio en 4
      // semanas, se avisa al coach: quizá toca cambiarlo en el plan.
      for (const { exerciseId, veces } of cambiosRepetidos(logs, { date: activeAssignment.date, entries })) {
        const hecho = entries.find(e => e.cambioDe === exerciseId);
        const de = getExercise(exerciseId)?.name ?? 'un ejercicio';
        const por = hecho ? getExercise(hecho.exerciseId)?.name ?? 'su sustituto' : 'su sustituto';
        void createNotificationDeduped(`notif_cambio_${profile.email}_${exerciseId}_${activeAssignment.date}`, {
          recipientEmail: COACH_EMAIL,
          type: 'cambio_ejercicio_repetido',
          title: `${profile.displayName || profile.email}: cambia ${de} a menudo`,
          body: `Lo ha cambiado por ${por} ${veces} veces en ${AVISO_CAMBIOS.dias / 7} semanas. ¿Lo sustituyes en el plan?`,
          link: 'clients',
          createdAt: new Date().toISOString(),
          read: false,
        }).catch(console.error);
      }
      // 05-5. El entrenamiento ya está en Firestore: el borrador local sobra.
      // Va después de las escrituras y no antes, para que un fallo al
      // guardar deje el trabajo del atleta donde estaba.
      borrarSesion(profile.email, activeAssignment.id);
      // Y el descanso con él: si no, reabrir la rutina resucitaría el
      // cronómetro de la serie que se acaba de guardar.
      borrarDescanso(profile.email, activeAssignment.id);
      borrarAvisoSesion(profile.email, activeAssignment.id);
      void haptics.success();
      if (assignmentUpdateFailed) {
        showToast('Entreno guardado, pero no se pudo marcar como completado.');
      }
      // El modal de celebración se muestra ANTES de cerrar el player — el
      // atleta lo despide él mismo (dismissCelebration) y ahí se limpia todo.
      setCelebration({ isFirstEver, totalSets, tonnage, prs, durationSeg: duracionSeg });
    } catch (err) {
      console.error(err);
      showToast('No se pudo guardar el entrenamiento.');
    } finally {
      setIsFinishing(false);
    }
  };

  const dismissCelebration = () => {
    setCelebration(null);
    cerrarPlayer();
  };

  // D6: «¿Cómo de cansado sales?». El entreno ya está guardado cuando sale el
  // diálogo, así que la respuesta se añade a ese registro en el mismo toque,
  // sin esperar a «Genial»: si cierra la app antes, ya está guardada.
  const apuntarCansancio = async (valor: number) => {
    setCansancioAlSalir(valor);
    if (!logGuardadoId) return;
    try {
      await updateWorkoutLog(logGuardadoId, { cansancioAlSalir: valor });
      queryClient.setQueryData<WorkoutLog[]>(logsKey, prev => prev?.map(l =>
        l.id === logGuardadoId ? { ...l, cansancioAlSalir: valor } : l
      ));
    } catch (err) {
      console.error('No se pudo guardar el cansancio al salir:', err);
      showToast('No se pudo guardar cómo de cansado sales.');
    }
  };

  // ── Tarjeta de un día del ciclo (la usan tanto la vuelta en curso como el
  // histórico por vueltas) ───────────────────────────────────────────────────
  const renderAssignmentCard = (dia: DiaDelCiclo, opts?: { destacado?: boolean }) => {
    const a = dia.assignment;
    const estado = dia.estado;
    const wo = getWorkout(a.workoutId);
    // Destacado = el día que toca ahora. Se pinta con el marco dorado, y solo
    // uno por lista: los demás son verdes, rojos o grises según su estado.
    const isNext = opts?.destacado ?? false;
    const canAct = a.status === 'pending' || a.status === 'perdido';
    // Series ya marcadas en el borrador local de esta sesión (0 = no hay nada
    // a medias). Solo se muestra en las sesiones que todavía se pueden hacer:
    // en una completada el dato ya está en Firestore y el borrador sobra.
    const seriesAMedias = canAct ? (borradores[a.id] ?? 0) : 0;
    return (
      <div
        key={a.id}
        className={`border p-4 transition-[color,background-color,border-color,opacity,transform,box-shadow] flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isNext
            ? 'protagonista rounded-canvas bg-accent-bg border-accent/50 shadow-glow'
            : estado === 'perdido'
              ? 'rounded-surface bg-surface border-danger/40'
              : 'rounded-surface bg-surface border-hairline'
        }`}
      >
        <div className="flex items-center gap-4">
          <div className={`w-10 h-10 rounded-surface flex items-center justify-center flex-shrink-0 ${
            isNext && estado === 'pendiente' ? 'bg-accent/15 text-accent-ink' : ESTADO_CIRCULO[estado]
          }`}>
            <Icon
              name={isNext && estado === 'pendiente' ? 'bolt' : ESTADO_ICONO[estado]}
              size="m"
              filled
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-sans font-bold text-ink text-title-s">{wo?.name || 'Rutina'}</p>
              {isNext && estado === 'pendiente' && <Badge tone="accent">Siguiente</Badge>}
              {seriesAMedias > 0 && (
                <Badge tone="warning" icon="pause_circle">
                  Sin terminar · {seriesAMedias} serie{seriesAMedias !== 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <p className="font-mono text-label text-ink-2 ">
              {formatDate(a.date)} · {wo ? `${wo.exercises.length} ejercicio${wo.exercises.length !== 1 ? 's' : ''}` : '—'}
            </p>
            {/* Nota del coach para ESE día (día señalado: AMRAP, toma de marcas,
                subida obligatoria). Va en la tarjeta y no dentro del player para
                que se vea ANTES de empezar, que es cuando cambia lo que hace. */}
            {a.note && (
              <div className="flex gap-2 items-start mt-1 bg-accent-bg border border-accent-line rounded-surface p-2">
                <Icon name="push_pin" size="s" filled className="text-accent-ink mt-0.5 shrink-0" />
                <p className="text-caption text-ink">{a.note}</p>
              </div>
            )}
            {/* Pasada la espera ya no se puede volver a «pendiente» (reglas),
                pero sí hacerla: al terminarla queda como completada. */}
            {wo && a.status === 'skipped' && (
              <button
                type="button"
                onClick={() => openPlayer(a)}
                className="mt-1.5 inline-flex items-center gap-1 font-sans text-caption text-ink-4 underline underline-offset-2 hover:text-ink-2"
              >
                Al final sí la hago
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 self-end md:self-auto">
          <Badge tone={ESTADO_TONE[estado]}>{ESTADO_LABEL[estado]}</Badge>
          {canAct && wo && (
            <Button
              variant="primary" size="s"
              icon={seriesAMedias > 0 ? 'play_arrow' : 'play_circle'}
              onClick={() => openPlayer(a)}
            >
              {seriesAMedias > 0 ? 'Continuar' : estado === 'perdido' ? 'Recuperar' : 'Empezar'}
            </Button>
          )}
          {a.status === 'completed' && wo && (
            <button
              type="button"
              onClick={() => reopenCompletedPlayer(a)}
              className="flex items-center gap-1.5 text-success"
            >
              <Icon name="task_alt" size="l" filled />
              <span className="font-mono text-caption font-bold uppercase tracking-wide text-ink-2">Editar</span>
            </button>
          )}
          {a.status === 'completed' && !wo && <Icon name="task_alt" size="l" filled className="text-success" />}
        </div>
      </div>
    );
  };

  // ── Render: PLAYER ─────────────────────────────────────────────────────────
  if (activeAssignment && activeWorkout) {
    return (
      <WorkoutSessionPlayer
        profile={profile}
        activeAssignment={activeAssignment}
        activeWorkout={activeWorkout}
        playerSets={playerSets}
        updateSet={updateSet}
        addSetRow={addSetRow}
        prevEntries={prevEntries}
        exerciseNoteInputs={exerciseNoteInputs}
        updateExerciseNote={updateExerciseNote}
        referenciasNuevas={referenciasNuevas}
        marcarReferenciaNueva={marcarReferenciaNueva}
        topesDeMaquina={topesDeMaquina}
        marcarTopeDeMaquina={marcarTopeDeMaquina}
        originales={originales}
        onCambiarEjercicio={editingLogId ? undefined : cambiarPorSustituto}
        onDeshacerCambio={editingLogId ? undefined : deshacerCambio}
        quePararon={quePararon}
        marcarQueParo={marcarQueParo}
        preguntarQueParo={preguntarQueParo}
        molestias={molestias}
        marcarMolestia={marcarMolestia}
        comoLlega={comoLlega}
        onComoLlega={(valor, nota) => { setComoLlega(valor); setComoLlegaNota(nota); }}
        getExercise={getExercise}
        getPersonalNote={getPersonalNote}
        getResumenTecnico={getResumenTecnico}
        logs={logs}
        exerciseProgressById={exerciseProgressById}
        handleFinish={handleFinish}
        isFinishing={isFinishing}
        canFinish={canFinish}
        sessionStartedAt={sessionStartedAt}
        completedDurationSeg={editingLogId ? logs.find(l => l.id === editingLogId)?.duracionSeg : undefined}
        celebration={celebration}
        dismissCelebration={dismissCelebration}
        cerrarPlayer={cerrarPlayer}
        sameDayCardio={sameDayCardio}
        videoTargetRef={videoTargetRef}
        setEditorTargetRef={setEditorTargetRef}
        firstSetRowTargetRef={firstSetRowTargetRef}
        onMarkActionDone={() => tutorial.markActionDone('marcar-serie')}
        avisoSesion={avisoSesion}
        onAvisoSesion={leido => {
          guardarAvisoSesion(profile.email, activeAssignment.id, leido);
          setAvisoSesion(a => a ? { ...a, leido } : a);
        }}
        tipoSemana={tipoSemanaActiva}
        fuera={fuera}
        cansancioAlSalir={cansancioAlSalir}
        onCansancioAlSalir={logGuardadoId ? apuntarCansancio : undefined}
      />
    );
  }

  // ── Render: LIST + PROGRESSION ─────────────────────────────────────────────
  return (
    <div className="pantalla pantalla-b space-y-6">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between pb-4 gap-3">
        <div>
          <h1 className="font-display text-hero font-black tracking-tight text-ink uppercase">Rutinas</h1>
          <p className="text-ink-2 text-body-s mt-1">
            {visiblePendingCount > 0
              ? `${visiblePendingCount} entrenamientos pendientes`
              : 'Todo al día — sin pendientes'}
          </p>
        </div>
        {/* Week summary chip */}
        <div className="flex items-center gap-2 bg-surface border border-hairline px-4 py-2 rounded-surface">
          <Icon name="calendar_today" size="s" className="text-accent-ink" />
          <span className="font-sans text-label text-ink-2">Esta semana:</span>
          <span className="font-mono text-body-s font-bold text-ink">{bloqueCompletados}/{diasDelBloque.length}</span>
          <span className="font-mono text-label text-ink-2">completados</span>
        </div>
      </header>

      {/* Main tabs */}
      <SegmentedControl
        label="Vista"
        value={mainTab}
        onChange={(v) => setMainTab(v as MainTab)}
        options={[{ value: 'programa', label: 'Programa' }, { value: 'progresion', label: 'Progresión' }]}
        className="w-full sm:w-fit"
      />

      {/* ── PROGRAMA TAB ───────────────────────────────────────────────────── */}
      {mainTab === 'programa' && (
        <div className="space-y-4">
          {/* Status filter */}
          <div className="flex gap-2 flex-wrap">
            {(['pending', 'completed', 'all'] as const).map(f => (
              <Chip key={f} selected={listFilter === f} onClick={() => setListFilter(f)}>
                {f === 'pending' ? `Esta semana (${visiblePendingCount})` :
                 f === 'completed' ? `Completados (${assignments.filter(a => a.status === 'completed').length})` :
                 `Todos (${assignments.length})`}
              </Chip>
            ))}
          </div>

          {/* Fuera de la lista: se ve aunque no queden sesiones pendientes, que es
              justo lo que pasa cuando el bloque acaba de terminar. */}
          {!loading && listFilter === 'pending' && <BloqueTerminado cierre={bloqueTerminado} className="mb-3" />}

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : listFilter === 'pending' ? (
            diasDelBloque.length === 0 ? (
              <div className="rounded-surface border border-dashed border-accent/45 bg-surface p-10">
                <EmptyState
                  icon="fitness_center"
                  title="Sin entrenamientos pendientes"
                  description="Tu entrenador asignará sesiones próximamente."
                />
              </div>
            ) : (
              /* La vuelta en curso, del Día 1 al Día N y en ese orden. Sin bloque
                 «Atrasados» al final: el que se pasó sale en su sitio, en rojo. */
              <div className="space-y-3">
                <ObjetivoDelBloque progreso={objetivoDelBloque} />
                {novedades && <NovedadesDeSemana novedades={novedades.n} clave={novedades.clave} semana={novedades.semana} />}
                <div className="flex items-center gap-3">
                  <span className="font-mono text-caption uppercase font-bold tracking-widest text-accent-ink">
                    {bloqueHoy ? etiquetaBloque(bloqueHoy, true) : 'Esta semana'}
                  </span>
                  <div className="flex-1 h-px bg-hairline" />
                  <span className="font-mono text-caption text-ink-2">
                    {bloqueCompletados}/{diasDelBloque.length}
                  </span>
                </div>
                {diasDelBloque.map(d => renderAssignmentCard(d, { destacado: d.assignment.id === destacadoId }))}
              </div>
            )
          ) : filteredAssignments.length === 0 ? (
            <EmptyState
              icon="fitness_center"
              title={`Sin entrenamientos ${listFilter === 'completed' ? 'completados' : ''}`}
              description="Tu entrenador asignará sesiones próximamente."
            />
          ) : (
            (() => {
              // Histórico de «Completados» y «Todos»: las mismas vueltas del
              // microciclo que la lista de arriba —no semanas de calendario—,
              // para que el Día 1 siga siendo el primero también aquí.
              const bloquesFiltrados = bloquesDelCiclo(filteredAssignments, workouts, mesocycles, today);
              return (
                <div className="space-y-6">
                  {bloquesFiltrados.map(b => {
                    const esActual = b.clave === bloqueHoy?.clave;
                    return (
                      <div key={b.clave} className="space-y-3">
                        <div className="flex items-center gap-3">
                          <span className={`font-mono text-caption uppercase font-bold tracking-widest ${esActual ? 'text-accent-ink' : 'text-ink-2'}`}>
                            {etiquetaBloque(b, esActual)}
                          </span>
                          <div className="flex-1 h-px bg-hairline" />
                          <span className="font-mono text-caption text-ink-2">
                            {b.dias.filter(d => d.estado === 'completado').length}/{b.dias.length}
                          </span>
                        </div>

                        {b.dias.map(d => renderAssignmentCard(d, { destacado: esActual && d.assignment.id === destacadoId }))}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}

          {/* «¿Entrenas fuera esta semana?»: al final del todo, para quien
              baja buscándolo; no compite con las sesiones. */}
          {!loading && listFilter === 'pending' && fueraActivo && (
            <SesionesFueraDeLaSemana
              sesiones={sesionesDelPanelFuera}
              marcadas={sesionesFueraMarcadas}
              onAlternar={id => marcarSesionFuera(id)}
              guardando={guardandoFuera}
            />
          )}
        </div>
      )}

      {/* ── PROGRESIÓN TAB ─────────────────────────────────────────────────── */}
      {mainTab === 'progresion' && (
        <LoadHistoryPanel logs={logs} exercises={exercises} athleteId={profile.email} />
      )}
    </div>
  );
}
