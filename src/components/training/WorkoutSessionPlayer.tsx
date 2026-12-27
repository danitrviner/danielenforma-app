import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ResumenTecnico } from '../../utils/resumenTecnico';
import {
  UserProfile, WorkoutAssignment, Workout, WorkoutEntryLog, WorkoutExercise, WorkoutLog, Exercise, CardioAssignment,
} from '../../types';
import { Button, Icon, Dialog } from '../ui';
import Pager from '../ui/Pager';
import Coachmark from '../Coachmark';
import ExerciseBestSetCard from '../ExerciseBestSetCard';
import { exerciseSessionHistory, ExerciseBestProgress } from '../../utils/athleteMetrics';
import { allTimeBestBefore } from '../../utils/trainingReport';
import { publicarEstado, cerrarSesionEnVivo, leerToquesDelBloqueo, EstadoEnVivo } from '../../services/sesionEnVivo';
import { cargarDescanso, guardarDescanso, borrarDescanso, DescansoEnCurso } from '../../utils/sesionEnCurso';
import { segundosTranscurridos, formatearDuracion } from '../../utils/duracionSesion';
import { haptics } from '../../services/haptics';
import { formatDate } from '../../utils/trainingWeek';
import { useEstable } from '../../hooks/useEstable';
import { SetInput, tieneReps, filaASerie, rirDesdeElBloqueo } from './setInput';
import { estadoDelEjercicio, seriesPrincipales } from '../../utils/seriesPrincipales';
import { tonelajeMaximoAntesDe, type Logro } from '../../utils/logrosDelEjercicio';
import { logrosDelCierre, mensajeTrasCerrar, comprobacionDelRir } from './cierreDeEjercicio';
import { recordDeReps } from '../../utils/planDeLaSemana';
import ExerciseCard from './ExerciseCard';
import { detalleDelSustituto, sustitutosOfrecidos, type VarianteOfrecida } from '../../utils/cambioDeEjercicio';
import type { MotivoDeParada } from '../../utils/queTeParo';
import ExerciseCloseCard from './ExerciseCloseCard';
import ParejaAlternaCard, { type LadoDePareja } from './ParejaAlternaCard';
import { paginasDeSesion, siguienteTurno, descansoTrasTurno } from '../../utils/seriesAlternas';
import { llevaSegmentos } from '../../utils/tecnicaDeSerie';
import { saltoReal, sesionesPreviasDe, topeDeMaquina } from '../../utils/cargaSugerida';
import AvisoDeRetoEnSesion from './AvisoDeRetoEnSesion';
import { ListaDeNovedades } from './NovedadesDeSemana';
import type { NovedadesDeLaSesion } from '../../utils/planificadorProgresion';
import type { TipoDeSemana } from '../../utils/tipoDeSemana';
import { tieneSeriesValidas, rirPautadoPorSerie } from '../../utils/setPrefill';
import { mensajeDeCierreFuera, rirCumplidoDeFilas } from '../../utils/sesionFuera';
import PreguntaComoLlega, { VARIANTE_COMO_LLEGA_POR_DEFECTO, type VarianteComoLlega } from './PreguntaComoLlega';

export interface SessionCelebration {
  isFirstEver: boolean;
  totalSets: number;
  tonnage: number;
  prs: { exerciseId: string; name: string; newBest: number }[];
  /** Ausente si la sesión no tenía instante de inicio guardado (borrador
   *  viejo): se omite la tarjeta de duración en vez de inventar un número. */
  durationSeg?: number;
}

interface Props {
  profile: UserProfile;
  activeAssignment: WorkoutAssignment;
  activeWorkout: Workout;
  playerSets: SetInput[][];
  updateSet: (exIdx: number, sIdx: number, field: keyof SetInput, value: string | boolean) => void;
  addSetRow: (exIdx: number, segmentoDe: number) => void;
  prevEntries: WorkoutEntryLog[];
  exerciseNoteInputs: string[];
  updateExerciseNote: (exIdx: number, value: string) => void;
  /** D3: por ejercicio, si el atleta ha marcado «otra máquina o recorrido». */
  referenciasNuevas?: boolean[];
  /** Ausente = la casilla no se ofrece. */
  marcarReferenciaNueva?: (exIdx: number, marcada: boolean) => void;
  /** Por ejercicio, si el atleta ha marcado «la máquina no da más peso». */
  topesDeMaquina?: boolean[];
  marcarTopeDeMaquina?: (exIdx: number, marcado: boolean) => void;
  /** Por ejercicio, el PAUTADO si hoy se cambió por su sustituto
   *  (utils/cambioDeEjercicio.ts). */
  originales?: (WorkoutExercise | undefined)[];
  /** Ausentes = no se ofrece cambiar (p. ej. al corregir una sesión hecha). */
  onCambiarEjercicio?: (exIdx: number, id: string) => void;
  onDeshacerCambio?: (exIdx: number) => void;
  /** D2: por ejercicio, qué paró la última serie y en cuáles se pregunta. */
  quePararon?: (string | undefined)[];
  marcarQueParo?: (exIdx: number, motivo: MotivoDeParada | undefined) => void;
  preguntarQueParo?: boolean[];
  /** D5: por ejercicio, molestia de 1 a 10. */
  molestias?: (number | undefined)[];
  marcarMolestia?: (exIdx: number, valor: number | undefined) => void;
  /** D4: «¿cómo llegas hoy?». Ausente `onComoLlega` = no se pregunta. Si se
   *  pregunta, va LO PRIMERO y tapa los ejercicios hasta que se contesta
   *  (PreguntaComoLlega.tsx). */
  comoLlega?: WorkoutLog['comoLlega'];
  onComoLlega?: (valor: WorkoutLog['comoLlega'], nota?: number) => void;
  /** Cómo se pregunta (ver PreguntaComoLlega.tsx). Solo el banco pasa otra. */
  varianteComoLlega?: VarianteComoLlega;
  getExercise: (id: string) => Exercise | undefined;
  getPersonalNote: (exerciseId: string) => string | undefined;
  /** Correcciones técnicas del ejercicio. Tiene que devolver SIEMPRE el mismo objeto: las tarjetas van con memo. */
  getResumenTecnico?: (exerciseId: string) => ResumenTecnico | null;
  logs: WorkoutLog[];
  exerciseProgressById: Map<string, { progress: ExerciseBestProgress; trend: number[] }>;
  handleFinish: () => void | Promise<void>;
  isFinishing: boolean;
  canFinish: boolean;
  /** Epoch ms del inicio de la sesión en curso — `null` al editar una sesión
   *  YA completada, donde no hay cronómetro corriendo (ver `completedDurationSeg`). */
  sessionStartedAt: number | null;
  /** Duración ya guardada de la sesión que se está EDITANDO (rama
   *  `editingLogId` en TrainingScreen) — se enseña estática, sin cronómetro
   *  en marcha. `undefined` si el log es anterior a este campo. */
  completedDurationSeg?: number;
  celebration: SessionCelebration | null;
  dismissCelebration: () => void;
  cerrarPlayer: () => void;
  sameDayCardio: CardioAssignment | null;
  videoTargetRef?: (el: HTMLElement | null) => void;
  setEditorTargetRef?: (el: HTMLElement | null) => void;
  firstSetRowTargetRef?: (el: HTMLElement | null) => void;
  onMarkActionDone: () => void;
  /** Cambios que trae esta sesión respecto a la semana anterior. `leido`
   *  null = aún no ha visto el aviso (se abre al entrar). */
  avisoSesion?: { datos: NovedadesDeLaSesion; semana: number; leido: boolean | null } | null;
  onAvisoSesion?: (leido: boolean) => void;
  /** F7a: la sesión cae en semana de descarga, puente o vuelta de parón. En
   *  ellas las tarjetas no sugieren subir carga. */
  tipoSemana?: TipoDeSemana | null;
  /** D6: cansancio al salir, 0-10, contestado en el diálogo de fin de sesión.
   *  Ausente `onCansancioAlSalir` = no se pregunta. */
  cansancioAlSalir?: number;
  onCansancioAlSalir?: (valor: number) => void;
  /** Sesión fuera de su gimnasio (utils/sesionFuera.ts). Se decide antes, en
   *  el panel de la semana de Rutinas: dentro de la sesión no se pregunta. */
  fuera?: boolean;
  /** Página en la que se abre (0 = el primer ejercicio). Solo la usa el paseo
   *  por la app, que enseña un ejercicio concreto sin pasar por los anteriores. */
  paginaInicial?: number;
}

const CANSANCIO = Array.from({ length: 11 }, (_, i) => i);

/**
 * Sesión de entrenamiento activa — "Entreno · Serie en curso v2" del mockup.
 * Un ejercicio a la vez con swipe (Pager de ui/Pager.tsx), y al completar
 * todas sus series se sustituye por la tarjeta de cierre con récord/volumen.
 * Toda la lógica de negocio (autoguardado, prefill, cálculo de PR, guardado
 * final) vive en TrainingScreen.tsx — este componente es solo interacción.
 */
export default function WorkoutSessionPlayer({
  profile, activeAssignment, activeWorkout, playerSets, updateSet, addSetRow, prevEntries,
  exerciseNoteInputs, updateExerciseNote,
  referenciasNuevas, marcarReferenciaNueva, topesDeMaquina, marcarTopeDeMaquina,
  originales, onCambiarEjercicio, onDeshacerCambio,
  quePararon, marcarQueParo, preguntarQueParo,
  molestias, marcarMolestia, comoLlega, onComoLlega,
  getExercise, getPersonalNote, getResumenTecnico, logs, exerciseProgressById, handleFinish, isFinishing,
  sessionStartedAt, completedDurationSeg,
  celebration, dismissCelebration, cerrarPlayer, sameDayCardio,
  videoTargetRef, setEditorTargetRef, firstSetRowTargetRef, onMarkActionDone,
  avisoSesion, onAvisoSesion, tipoSemana,
  cansancioAlSalir, onCansancioAlSalir,
  fuera = false, varianteComoLlega = VARIANTE_COMO_LLEGA_POR_DEFECTO,
  paginaInicial = 0,
}: Props) {
  const orderedExercises = activeWorkout.exercises.slice().sort((a, b) => a.order - b.order);
  const doneSetsTotal = playerSets.flat().filter(s => s.done).length;
  const totalSetsAll = playerSets.flat().length;

  // Páginas del carrusel: un ejercicio cada una, salvo las parejas de series
  // alternas (P4), que comparten página. `pageIdx` cuenta PÁGINAS, no
  // ejercicios. Lo que lleva bajadas o miniseries no se alterna aunque venga
  // emparejado: cada uno va a su página, como siempre.
  const paginas = useMemo(
    () => {
      const ordenados = activeWorkout.exercises.slice().sort((a, b) => a.order - b.order);
      return paginasDeSesion(ordenados, i => !llevaSegmentos(ordenados[i].technique));
    },
    [activeWorkout.exercises],
  );
  const parejaDe = (exIdx: number) => paginas.find(pg => pg.length === 2 && pg.includes(exIdx));
  const hechasDe = (exIdx: number) => (playerSets[exIdx] || []).map(x => x.done);
  const [pageIdx, setPageIdx] = useState(paginaInicial);
  const paginaActual = paginas[Math.min(pageIdx, paginas.length - 1)] ?? [0];

  // Al pasar de ejercicio, el nombre del nuevo arriba del todo (Dani, 18-11):
  // si estaba abajo mirando su historial y deslizaba, el siguiente aparecía
  // también abajo y había que subir a ver qué ejercicio era. Solo se mueve si
  // el título ha quedado tapado por la cabecera fija; si ya se ve, no.
  const inicioDelEjercicioRef = useRef<HTMLDivElement>(null);
  const cabeceraRef = useRef<HTMLElement>(null);
  const paginaAnterior = useRef(pageIdx);
  useEffect(() => {
    if (paginaAnterior.current === pageIdx) return;
    paginaAnterior.current = pageIdx;
    const el = inicioDelEjercicioRef.current;
    const cab = cabeceraRef.current;
    if (!el || !cab) return;
    const margen = cab.getBoundingClientRect().bottom + 8;
    if (el.getBoundingClientRect().top < margen - 1) {
      el.style.scrollMarginTop = `${margen}px`;
      el.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'auto' });
    }
  }, [pageIdx]);
  const [openVideoIdx, setOpenVideoIdx] = useState<number | null>(null);
  const [historyExId, setHistoryExId] = useState<string | null>(null);
  // Ejercicios que el atleta ha reabierto explícitamente tras cerrarlos (ver
  // ExerciseCloseCard → "Editar"). Solo UI: no toca `playerSets`, así que no
  // afecta a `canFinish` ni desmarca ninguna serie. Vive fuera de `playerSets`
  // a propósito — reabrir es "déjame ver el editor otra vez", no "deshaz lo
  // marcado".
  const [reopenedExercises, setReopenedExercises] = useState<Set<number>>(new Set());
  useEffect(() => {
    setReopenedExercises(new Set());
  }, [activeAssignment.id]);
  const onReopenExercise = useEstable((exIdx: number) => {
    setReopenedExercises(prev => {
      const next = new Set(prev);
      next.add(exIdx);
      return next;
    });
  });
  // Ejercicios con la técnica a medias que el atleta da por terminados con
  // «Cerrar ejercicio» (ver `estadoDelEjercicio`). Solo UI, como el de arriba.
  const [cerradosAMano, setCerradosAMano] = useState<Set<number>>(new Set());
  useEffect(() => {
    setCerradosAMano(new Set());
  }, [activeAssignment.id]);
  const estaCerrado = (exIdx: number) => {
    const estado = estadoDelEjercicio(playerSets[exIdx] || []);
    return estado === 'cerrado' || (estado === 'tecnica-pendiente' && cerradosAMano.has(exIdx));
  };
  const isLastPage = pageIdx === paginas.length - 1;
  const isEditingCompleted = activeAssignment.status === 'completed';
  const preguntarComoLlega = !!onComoLlega && !isEditingCompleted && comoLlega == null;

  // Cronómetro de descanso — vive aquí (antes en TrainingScreen) porque solo
  // el player lo usa; se arranca al marcar una serie como hecha con el
  // `restSeconds` prescrito del ejercicio.
  //
  // Reloj de pared, no cuenta de ticks (Dani, 26-08: «bloqueas el móvil y el
  // temporizador se queda pillado»). El descuento anterior era un
  // `setTimeout` encadenado de 1 s: con la pantalla bloqueada o la app en
  // segundo plano, iOS y Android estrangulan o congelan los temporizadores de
  // JS, así que al volver el descanso seguía marcando los segundos que
  // faltaban cuando se apagó la pantalla. Aquí se guarda el INSTANTE de fin
  // (`endsAtMs`) y lo que falta se calcula contra `Date.now()`: se congele lo
  // que se congele, al volver el número es el correcto. Es el mismo criterio
  // que ya usaba la sesión de cardio (utils/cardioSession.ts).
  //
  // 03-09 (handoff de notificaciones): el instante de fin además se PERSISTE
  // y se publica a la actividad en vivo, así que sobrevive a que el sistema
  // mate la app entre series — no solo a que la congele.
  const [restTimer, setRestTimer] = useState<DescansoEnCurso | null>(
    () => cargarDescanso(profile.email, activeAssignment.id),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Antes este intervalo solo corría con un descanso activo — el cronómetro
  // GENERAL de la sesión (debajo) necesita el mismo "ahora" recalculado
  // contra `Date.now()` durante TODA la sesión, no solo entre series. Se
  // apaga al editar una sesión ya completada: la duración se enseña fija. Salvo
  // que haya un descanso en marcha: si está completando las series que le
  // faltaban, la cuenta atrás tiene que correr.
  const relojParado = isEditingCompleted && !restTimer;
  useEffect(() => {
    if (relojParado) return;
    const marcarAhora = () => setNowMs(Date.now());
    marcarAhora();
    // 500 ms para que el segundo cambie a tiempo sin depender de que el tick
    // caiga justo en el borde; el coste es el mismo re-render que ya había.
    const id = window.setInterval(marcarAhora, 500);
    // Al volver de segundo plano el intervalo puede tardar en retomarse: se
    // recalcula en cuanto la pantalla vuelve a estar visible o la ventana
    // recupera el foco, sin esperar al siguiente tick.
    const alVolver = () => { if (document.visibilityState === 'visible') marcarAhora(); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', marcarAhora);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', marcarAhora);
    };
  }, [relojParado]);

  const restSecondsLeft = restTimer ? Math.max(0, Math.ceil((restTimer.restEndsAt - nowMs) / 1000)) : null;

  // Cronómetro general de la sesión — cabecera, junto a «series hechas».
  // Editando una sesión ya completada se enseña la duración GUARDADA, fija
  // (no hay cronómetro que correr: esto es una corrección, no un entreno en
  // marcha). `null` cuando no hay nada que mostrar — borrador viejo sin
  // inicio guardado, o log viejo sin `duracionSeg` — en vez de inventar un
  // número o dejar un "0:00" que parezca real.
  const cronometroSeg = isEditingCompleted
    ? completedDurationSeg ?? null
    : (sessionStartedAt != null ? segundosTranscurridos(sessionStartedAt, nowMs) : null);

  // Al llegar a 0: haptic de AVISO (doble golpe corto — categoría propia del
  // handoff maestro, no es selección ni éxito).
  //
  // Lo que YA NO se hace: cerrar el cronómetro a los 3 s. La actividad en
  // vivo «no desaparece nunca sola» (§3.2); se queda en «a por la serie N»
  // contando hacia arriba hasta que el atleta marque la siguiente serie o
  // pasen los 20 min de abandono. Cerrarla aquí era lo que dejaba al atleta
  // sin nada en la pantalla de bloqueo justo cuando iba a apuntar.
  useEffect(() => {
    if (restSecondsLeft !== 0) return;
    void haptics.aviso();
  }, [restSecondsLeft]);

  // Igual que antes: se calcula una sola vez para toda la sesión, no dentro
  // del .map() de tarjetas (Rules of Hooks / coste).
  const priorBestByExercise = useMemo(
    () => allTimeBestBefore(logs, activeAssignment.date),
    [logs, activeAssignment.date],
  );

  const handleMarkDone = (exIdx: number, sIdx: number, markingDone: boolean) => {
    const we = orderedExercises[exIdx];
    const ex = getExercise(we.exerciseId);
    // F23: sin repeticiones no hay serie que marcar (ni descanso que arrancar).
    // La tarjeta ya avisa junto a la fila; esto es la red por si llega de otro
    // sitio.
    if (markingDone && !tieneReps(playerSets[exIdx]?.[sIdx])) return;
    void haptics.light();
    updateSet(exIdx, sIdx, 'done', markingDone);
    if (markingDone) onMarkActionDone();
    // En una pareja de series alternas, tras la serie toca el otro ejercicio:
    // la pausa es la corta (el descanso de cada músculo sigue entero porque
    // mientras tanto trabaja el compañero).
    let descanso = we.restSeconds;
    const pareja = parejaDe(exIdx);
    if (markingDone && pareja) {
      const lado = pareja[0] === exIdx ? 0 : 1;
      const hechas = pareja.map(i => hechasDe(i).map((h, s) => (i === exIdx && s === sIdx ? true : h)));
      descanso = descansoTrasTurno(
        lado, hechas[0], hechas[1],
        orderedExercises[pareja[0]].restSeconds ?? 0, orderedExercises[pareja[1]].restSeconds ?? 0,
      );
    }
    if (markingDone && descanso) {
      setRestTimer({
        restTotalSeconds: descanso,
        restEndsAt: Date.now() + descanso * 1000,
        exerciseName: ex?.name || 'tu ejercicio',
        exIdx, setIdx: sIdx,
      });
    } else if (!markingDone) {
      // Desmarcar es deshacer: el descanso que arrancó esa serie sobra.
      setRestTimer(null);
    }
  };

  const addRestSeconds = (s: number) => {
    if (!restTimer) return;
    // Si el descanso ya había llegado a 0, los segundos se suman desde AHORA,
    // no desde un fin que ya quedó atrás.
    setRestTimer({
      ...restTimer,
      restTotalSeconds: restTimer.restTotalSeconds + s,
      restEndsAt: Math.max(Date.now(), restTimer.restEndsAt) + s * 1000,
    });
  };

  /* ─── Actividad en vivo ────────────────────────────────────────────────
     Una sola vía de salida: cualquier cambio de `restTimer` o de la serie en
     curso re-publica el estado entero, y ahí dentro se (re)programa el aviso
     del sistema. Antes cada handler llamaba a `startRestTimer` por su cuenta
     y era cuestión de tiempo que uno se olvidara — `+30 S` reprogramaba el
     aviso pero cambiar de ejercicio no, así que la notificación seguía
     diciendo el ejercicio anterior.

     `restEndsAt: 0` (sin descanso) NO cierra la actividad: se queda viva
     mostrando la serie en curso durante toda la sesión (§3 del handoff). */

  /** La serie que toca: la primera sin marcar del ejercicio que se está
   *  viendo. Es lo que se apunta desde la pantalla de bloqueo. */
  const serieEnCurso = useMemo(() => {
    const base = restTimer ? restTimer.exIdx : paginaActual[0];
    // En una pareja la que toca es el siguiente turno, que suele ser del OTRO
    // ejercicio, no la serie siguiente del que se acaba de marcar.
    const pareja = parejaDe(base);
    if (pareja) {
      const turno = siguienteTurno(hechasDe(pareja[0]), hechasDe(pareja[1]));
      const exIdxP = turno ? pareja[turno.ej] : pareja[1];
      const setsP = playerSets[exIdxP] || [];
      return { exIdx: exIdxP, setIdx: turno ? turno.serie : Math.max(setsP.length - 1, 0), exSets: setsP };
    }
    const exIdx = base;
    const exSets = playerSets[exIdx] || [];
    const pendiente = exSets.findIndex(x => !x.done);
    // Si el descanso viene de marcar una serie, la que toca es la siguiente.
    const setIdx = restTimer
      ? Math.min(restTimer.setIdx + 1, Math.max(exSets.length - 1, 0))
      : (pendiente === -1 ? Math.max(exSets.length - 1, 0) : pendiente);
    return { exIdx, setIdx, exSets };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restTimer, pageIdx, playerSets, paginas]);

  const estadoEnVivo = useMemo((): EstadoEnVivo | null => {
    const { exIdx, setIdx, exSets } = serieEnCurso;
    const we = orderedExercises[exIdx];
    if (!we) return null;
    const fila = exSets[setIdx];
    // Fuera de su gimnasio los kilos de la última vez no se enseñan ni en el bloqueo.
    const prev = fuera ? undefined : prevEntries.find(e => e.exerciseId === we.exerciseId);
    // Última vez: la mejor referencia que existe de verdad. Si no hay
    // histórico, se dejan sin definir — el handoff prohíbe rellenar la línea
    // «arranca desde lo de la última vez» con nada inventado.
    const ultima = prev?.sets?.[setIdx] ?? prev?.sets?.[prev.sets.length - 1];
    return {
      assignmentId: activeAssignment.id,
      exerciseName: getExercise(we.exerciseId)?.name || 'tu ejercicio',
      exIdx,
      setIdx,
      setNumber: setIdx + 1,
      setTotal: exSets.length,
      restEndsAt: restTimer?.restEndsAt ?? 0,
      restTotalSeconds: restTimer?.restTotalSeconds ?? we.restSeconds ?? 0,
      reps: Number(fila?.repsDone) || Number(ultima?.repsDone) || 0,
      weight: Number(fila?.weight) || Number(ultima?.weight) || 0,
      // 'fallo' no es un número: en el bloqueo se muestra como 0 y el valor
      // literal se conserva intacto en la tabla de la app.
      rir: Number(fila?.rir) || 0,
      lastReps: ultima?.repsDone == null ? undefined : Number(ultima.repsDone),
      lastWeight: ultima?.weight == null ? undefined : Number(ultima.weight),
    };
  }, [serieEnCurso, orderedExercises, prevEntries, activeAssignment.id, restTimer, getExercise, fuera]);

  useEffect(() => {
    if (!estadoEnVivo) return;
    void publicarEstado(estadoEnVivo);
  }, [estadoEnVivo]);

  // Persistencia del descanso — sobrevive a que el sistema mate la app entre
  // series, que en un gimnasio con 40 min de sesión es el caso normal.
  useEffect(() => {
    if (restTimer) guardarDescanso(profile.email, activeAssignment.id, restTimer);
    else borrarDescanso(profile.email, activeAssignment.id);
  }, [restTimer, profile.email, activeAssignment.id]);

  // La actividad y los avisos mueren con el player, no con el descanso.
  useEffect(() => () => { void cerrarSesionEnVivo(); }, []);

  /* ─── Buzón: lo apuntado desde la pantalla de bloqueo ──────────────────
     Los botones del bloqueo corren en otro proceso y dejan sus toques en el
     almacén compartido. Al volver a primer plano se aplican TAL CUAL encima
     del estado local: lo escrito desde el bloqueo es la verdad (§3.4), y la
     app no lo pisa con lo que tuviera en memoria. */
  const aplicarToques = useEstable(async () => {
    const toques = await leerToquesDelBloqueo();
    for (const t of toques) {
      if (t.reps != null) updateSet(t.exIdx, t.setIdx, 'repsDone', String(t.reps));
      if (t.weight != null) updateSet(t.exIdx, t.setIdx, 'weight', String(t.weight));
      if (t.rir != null) {
        // Un 0 sobre una serie «al fallo» es como el bloqueo enseña el fallo,
        // no un cambio; y si el número es otro, lo ha cambiado él (D1b).
        const rir = rirDesdeElBloqueo(playerSets[t.exIdx]?.[t.setIdx]?.rir, Number(t.rir));
        if (rir) {
          updateSet(t.exIdx, t.setIdx, 'rir', rir.valor);
          if (rir.apuntado) updateSet(t.exIdx, t.setIdx, 'rirApuntado', true);
        }
      }
      if (t.done) updateSet(t.exIdx, t.setIdx, 'done', true);
      if (t.restEndsAt != null) {
        setRestTimer(r => (r ? { ...r, restEndsAt: t.restEndsAt as number } : r));
      }
    }
  });

  useEffect(() => {
    void aplicarToques();
    const alVolver = () => { if (document.visibilityState === 'visible') void aplicarToques(); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
    };
  }, [aplicarToques]);

  // ExerciseCard va en React.memo (ver ExerciseCard.tsx): antes cada página
  // pasaba callbacks nuevos en cada render («() => updateSet(exIdx, ...)»),
  // así que el memo no servía de nada — marcar UNA serie repintaba las
  // tarjetas de TODOS los ejercicios de la sesión, no solo la que cambió.
  //
  // `useEstable` (misma idea que en useCardioSession.tsx) da identidad
  // estable a las funciones que SÍ cambian en cada render (props, y
  // `handleMarkDone`/`addRestSeconds`, definidas aquí sin useCallback) sin
  // arriesgar una closure vieja: por dentro siempre llaman a la versión de
  // ESTE render. `updateSet`/`addSetRow` en TrainingScreen.tsx también se
  // tocaron para copiar solo el ejercicio tocado, no los N — si no, esto no
  // habría servido de nada: `exSets` habría seguido siendo un array nuevo
  // para cada ejercicio en cada tecla.
  const updateSetStable = useEstable(updateSet);
  const addSetRowStable = useEstable(addSetRow);
  const updateExerciseNoteStable = useEstable(updateExerciseNote);
  const marcarReferenciaNuevaStable = useEstable((exIdx: number, marcada: boolean) => marcarReferenciaNueva?.(exIdx, marcada));
  const marcarTopeStable = useEstable((exIdx: number, marcado: boolean) => marcarTopeDeMaquina?.(exIdx, marcado));
  const marcarQueParoStable = useEstable((exIdx: number, motivo: MotivoDeParada | undefined) => marcarQueParo?.(exIdx, motivo));
  const handleMarkDoneStable = useEstable(handleMarkDone);
  const cambiarStable = useEstable((exIdx: number, id: string) => onCambiarEjercicio?.(exIdx, id));
  const deshacerCambioStable = useEstable((exIdx: number) => onDeshacerCambio?.(exIdx));
  // `EMPEZAR YA` / `SIGUIENTE`: el descanso termina AHORA, no desaparece.
  // La actividad sigue viva en «a por la serie N» (§3.2).
  const onSkipRestStable = useEstable(() => {
    setRestTimer(r => (r ? { ...r, restEndsAt: Date.now() } : r));
  });
  const addRestSecondsStable = useEstable(addRestSeconds);

  const cerrarConTecnicaPendiente = useEstable((exIdx: number) => {
    // Lo que tenga reps escritas se da por hecho; lo vacío no se guarda.
    (playerSets[exIdx] || []).forEach((x, sIdx) => {
      if (x.segmento && !x.done && x.repsDone) updateSet(exIdx, sIdx, 'done', true);
    });
    setCerradosAMano(prev => new Set(prev).add(exIdx));
    setReopenedExercises(prev => {
      const next = new Set(prev);
      next.delete(exIdx);
      return next;
    });
  });

  // Tabla de callbacks por índice — identidad estable por ejercicio. Depende
  // de `activeWorkout.exercises` (la fuente, estable mientras no cambie el
  // entreno), no de `orderedExercises` (un array nuevo cada render por el
  // `.slice().sort()` de arriba) ni de nada que cambie con cada serie
  // marcada — si no, se recalcularía en cada tecla igual que sin memoizar.
  const exerciseCallbacksByIdx = useMemo(() => (
    orderedExercises.map((we, exIdx) => ({
      onToggleVideo: () => setOpenVideoIdx(v => (v === exIdx ? null : exIdx)),
      onOpenHistory: () => setHistoryExId(we.exerciseId),
      onUpdateSet: (sIdx: number, field: keyof SetInput, value: string | boolean) => updateSetStable(exIdx, sIdx, field, value),
      onMarkDone: (sIdx: number, markingDone: boolean) => handleMarkDoneStable(exIdx, sIdx, markingDone),
      onAddRow: (segmentoDe: number) => addSetRowStable(exIdx, segmentoDe),
      onNoteChange: (v: string) => updateExerciseNoteStable(exIdx, v),
      onToggleReferencia: (marcada: boolean) => marcarReferenciaNuevaStable(exIdx, marcada),
      onToggleTope: (marcado: boolean) => marcarTopeStable(exIdx, marcado),
      onQueParo: (motivo: MotivoDeParada | undefined) => marcarQueParoStable(exIdx, motivo),
      onCerrarEjercicio: () => cerrarConTecnicaPendiente(exIdx),
      onCambiar: (id: string) => cambiarStable(exIdx, id),
      onDeshacerCambio: () => deshacerCambioStable(exIdx),
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [activeWorkout.exercises]);

  /* Celebración al cerrar un ejercicio (Dani, 28-10-2026): solo en el paso de
     abierto a cerrado DURANTE la sesión. Lo que ya venía cerrado al abrir el
     player (un borrador recuperado, o una sesión completada que se edita) no
     se celebra otra vez. */
  const tonelajeMaxAntes = useMemo(
    () => tonelajeMaximoAntesDe(logs, activeAssignment.date),
    [logs, activeAssignment.date],
  );
  const cerradosAlAbrir = React.useRef<Set<number> | null>(null);
  if (cerradosAlAbrir.current === null) {
    cerradosAlAbrir.current = new Set(orderedExercises.map((_, i) => i).filter(estaCerrado));
  }
  // Los logros se calculan al pintar (no en un efecto: así la tarjeta de
  // cierre sale ya con ellos, sin un fotograma con el bloque de récord viejo)
  // y siguen lo apuntado si se reabre y se corrige. La animación solo suena
  // una vez, al cerrarlo.
  const logrosDe = (exIdx: number): Logro[] | undefined => {
    if (isEditingCompleted || cerradosAlAbrir.current?.has(exIdx)) return undefined;
    // Con referencia nueva no se celebra nada contra las marcas de antes (D3).
    // Fuera de su gimnasio tampoco: ni récords ni confeti con kilos de otras
    // máquinas. Lo que se celebra es el RIR (ver `mensajeDe`).
    if (referenciasNuevas?.[exIdx] || fuera) return undefined;
    const we = orderedExercises[exIdx];
    // D9: el récord de RM solo con una serie válida; si no, las repeticiones.
    return logrosDelCierre({
      nombre: getExercise(we.exerciseId)?.name || 'este ejercicio',
      hechas: (playerSets[exIdx] || []).filter(x => x.done).map(x => filaASerie(x)),
      mejorRmAntes: priorBestByExercise.get(we.exerciseId),
      tonelajeMaxAntes: tonelajeMaxAntes.get(we.exerciseId),
      ultimaVez: prevEntries.find(e => e.exerciseId === we.exerciseId)?.sets,
      repsMaximasAntes: peso => recordDeReps(logs, we.exerciseId, peso, activeAssignment.date),
    });
  };
  const [festejando, setFestejando] = useState<number | null>(null);
  useEffect(() => {
    if (festejando == null) return;
    const id = window.setTimeout(() => setFestejando(null), 2400);
    return () => window.clearTimeout(id);
  }, [festejando]);
  const yaCelebrados = React.useRef<Set<number>>(new Set());
  const cerradosAhora = orderedExercises.map((_, i) => estaCerrado(i));
  const firmaCerrados = cerradosAhora.join(',');
  useEffect(() => {
    if (isEditingCompleted) return;
    cerradosAhora.forEach((cerrado, exIdx) => {
      if (!cerrado || cerradosAlAbrir.current?.has(exIdx) || yaCelebrados.current.has(exIdx)) return;
      yaCelebrados.current.add(exIdx);
      if ((logrosDe(exIdx) ?? []).length > 0) {
        setFestejando(exIdx);
        void haptics.success();
      }
    });
    // Solo cuando cambia qué ejercicios están cerrados.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaCerrados, isEditingCompleted]);

  // P12: el salto de carga que usa de verdad en cada ejercicio.
  const saltos = useMemo(
    () => new Map(activeWorkout.exercises.map(we => [we.exerciseId, saltoReal(logs, we.exerciseId)])),
    [logs, activeWorkout.exercises],
  );

  // Las sesiones de antes de la última: qué pesos ya superó en cada ejercicio.
  const anteriores = useMemo(
    () => new Map(activeWorkout.exercises.map(we => [
      we.exerciseId, sesionesPreviasDe(logs, we.exerciseId, activeAssignment.date),
    ])),
    [logs, activeWorkout.exercises, activeAssignment.date],
  );

  // El tope de la máquina de cada ejercicio, si lo marcó en una sesión anterior.
  const topes = useMemo(
    () => new Map(activeWorkout.exercises.map(we => [we.exerciseId, topeDeMaquina(logs, we.exerciseId, activeAssignment.date)])),
    [logs, activeWorkout.exercises, activeAssignment.date],
  );

  // F6: ejercicios que el atleta no ha registrado nunca. Uno que solo ha
  // saltado con motivo (entrada sin series, F19) sigue siendo un estreno.
  const yaHechos = useMemo(
    () => new Set(logs.flatMap(l => l.entries.filter(tieneSeriesValidas).map(e => e.exerciseId))),
    [logs],
  );

  // F3: cuando sale igual que la última vez, que no se lea como un fracaso.
  // «Hoy ha salido por debajo» solo si el RIR de esas series lo apuntó él (D1d).
  const mensajeDe = (exIdx: number): string | undefined => {
    // Fuera de su gimnasio no se compara con la última vez: se cuentan las
    // series hechas y cuántas a su RIR.
    if (fuera) {
      return mensajeDeCierreFuera(rirCumplidoDeFilas(playerSets[exIdx] || [], rirPautadoPorSerie(orderedExercises[exIdx])));
    }
    if (isEditingCompleted || referenciasNuevas?.[exIdx]) return undefined;
    const previa = prevEntries.find(e => e.exerciseId === orderedExercises[exIdx].exerciseId);
    if (!previa) return undefined;
    return mensajeTrasCerrar((playerSets[exIdx] || []).filter(x => x.done).map(x => filaASerie(x)), previa.sets);
  };

  // F4: si hoy hay una serie al máximo comparable con lo que venía apuntando,
  // se le enseña al cerrar el ejercicio cuánto se desviaba su RIR. Con
  // referencia nueva la sesión anterior no vale de estimación. Y solo con RIR
  // que apuntó él: del pautado sin tocar no se opina (D1d).
  const comprobacionDe = (exIdx: number) => {
    const hechas = seriesPrincipales(playerSets[exIdx] || []).filter(x => x.done).map(x => filaASerie(x));
    const previa = referenciasNuevas?.[exIdx] || fuera ? undefined : prevEntries.find(e => e.exerciseId === orderedExercises[exIdx].exerciseId);
    return comprobacionDelRir(hechas, previa ? seriesPrincipales(previa.sets) : undefined);
  };

  // Fuera de su gimnasio, en el diálogo de fin de sesión: cuántas series a su RIR.
  const rirDeLaSesion = celebration && fuera
    ? orderedExercises.reduce((acc, we, exIdx) => {
      const r = rirCumplidoDeFilas(playerSets[exIdx] || [], rirPautadoPorSerie(we));
      return { aTuRir: acc.aTuRir + r.aTuRir, hechas: acc.hechas + r.hechas };
    }, { aTuRir: 0, hechas: 0 })
    : null;

  // Cambio por una variante: cuáles se ofrecen (con su última marca) o de
  // cuál viene. Memorizado por ejercicio: no rompe el React.memo de la tarjeta.
  const variantesPorEjercicio = useMemo<(readonly VarianteOfrecida[] | undefined)[]>(
    () => activeWorkout.exercises.slice().sort((a, b) => a.order - b.order).map(we => {
      if (!onCambiarEjercicio) return undefined;
      const catalogo = (we.sustitutos ?? []).map(id => getExercise(id)).filter((e): e is Exercise => !!e);
      const lista = sustitutosOfrecidos(we, catalogo);
      return lista.length
        ? lista.map(e => ({ id: e.id, nombre: e.name, detalle: detalleDelSustituto(e, prevEntries.find(p => p.exerciseId === e.id)) }))
        : undefined;
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeWorkout.exercises, prevEntries, !!onCambiarEjercicio, getExercise],
  );
  const cambioDe = (exIdx: number): { variantes?: readonly VarianteOfrecida[]; cambiadoDe?: string } => {
    const original = originales?.[exIdx];
    if (original) return { cambiadoDe: getExercise(original.exerciseId)?.name ?? 'el ejercicio pautado' };
    const variantes = variantesPorEjercicio[exIdx];
    return variantes ? { variantes } : {};
  };

  const nombreDePagina = (pg: number[] | undefined) => pg?.map(i => getExercise(orderedExercises[i]?.exerciseId)?.name).filter(Boolean).join(' + ') || undefined;
  const irALaSiguiente = () => setPageIdx(i => Math.min(i + 1, paginas.length - 1));

  const paginaDeUno = (exIdx: number, pIdx: number, enPareja?: 'primera' | 'segunda') => {
    const we = orderedExercises[exIdx];
    const ex = getExercise(we.exerciseId);
    const exSets = playerSets[exIdx] || [];
    const prevEntry = prevEntries.find(e => e.exerciseId === we.exerciseId);
    const cerrado = estaCerrado(exIdx);
    const isLast = pIdx === paginas.length - 1;
    const cb = exerciseCallbacksByIdx[exIdx];

    // Reabierto manualmente (botón "Editar" en la tarjeta de cierre): se
    // queda editable el resto de la sesión, aunque se vuelvan a marcar todas
    // las series como hechas — no lo colapsamos solo, para no sacar al
    // atleta de en medio de una edición.
    if (enPareja || (cerrado && !reopenedExercises.has(exIdx))) {
      return (
        <ExerciseCloseCard
          key={`${we.exerciseId}-${exIdx}`}
          we={we}
          ex={ex}
          exSets={exSets}
          // Con referencia nueva no hay marca anterior con la que comparar (D3),
          // ni fuera de su gimnasio.
          priorBestOrm={referenciasNuevas?.[exIdx] || fuera ? undefined : priorBestByExercise.get(we.exerciseId)}
          noteValue={exerciseNoteInputs[exIdx] || ''}
          onNoteChange={cb.onNoteChange}
          queParo={quePararon?.[exIdx]}
          onQueParo={marcarQueParo && preguntarQueParo?.[exIdx] ? cb.onQueParo : undefined}
          isLast={isLast}
          nextExerciseName={!isLast ? nombreDePagina(paginas[pIdx + 1]) : undefined}
          onNext={irALaSiguiente}
          // Reabrir uno de la pareja reabre la tabla por turnos entera.
          onReopen={() => (parejaDe(exIdx) ?? [exIdx]).forEach(onReopenExercise)}
          sameDayCardio={enPareja === 'primera' ? null : sameDayCardio}
          sinSiguiente={enPareja === 'primera'}
          comprobacion={comprobacionDe(exIdx)}
          molestia={molestias?.[exIdx]}
          onMolestia={marcarMolestia ? v => marcarMolestia(exIdx, v) : undefined}
          mensaje={mensajeDe(exIdx)}
          logros={logrosDe(exIdx)}
          festejar={festejando === exIdx}
          fuera={fuera}
        />
      );
    }

    return (
      <div key={`${we.exerciseId}-${exIdx}`} className="space-y-3">
      {/* Los retos de la sesión son de carga o de repeticiones con un peso:
          fuera de su gimnasio no aplican. */}
      {!fuera && <AvisoDeRetoEnSesion athleteEmail={profile.email} exerciseId={we.exerciseId} workoutId={activeWorkout.id} />}
      <ExerciseCard
        we={we}
        exIdx={exIdx}
        ex={ex}
        exSets={exSets}
        prevEntry={prevEntry}
        personalNote={getPersonalNote(we.exerciseId)}
        resumenTecnico={getResumenTecnico?.(we.exerciseId)}
        isVideoOpen={openVideoIdx === exIdx}
        onToggleVideo={cb.onToggleVideo}
        onOpenHistory={cb.onOpenHistory}
        onUpdateSet={cb.onUpdateSet}
        onMarkDone={cb.onMarkDone}
        onAddRow={cb.onAddRow}
        noteValue={exerciseNoteInputs[exIdx] || ''}
        onNoteChange={cb.onNoteChange}
        saltoKg={saltos.get(we.exerciseId)}
        anteriores={anteriores.get(we.exerciseId)}
        esNuevo={!isEditingCompleted && !yaHechos.has(we.exerciseId)}
        tipoSemana={tipoSemana}
        nuevaReferencia={referenciasNuevas?.[exIdx] ?? false}
        onToggleReferencia={marcarReferenciaNueva && !isEditingCompleted ? cb.onToggleReferencia : undefined}
        topeKg={topes.get(we.exerciseId)}
        topeMarcado={topesDeMaquina?.[exIdx] ?? false}
        onToggleTope={marcarTopeDeMaquina && !isEditingCompleted ? cb.onToggleTope : undefined}
        restTimer={pageIdx === pIdx && restTimer && restSecondsLeft
          ? { totalSeconds: restTimer.restTotalSeconds, secondsLeft: restSecondsLeft }
          : null}
        onSkipRest={onSkipRestStable}
        onAddRestSeconds={addRestSecondsStable}
        videoTargetRef={exIdx === 0 ? videoTargetRef : undefined}
        setEditorTargetRef={exIdx === 0 ? setEditorTargetRef : undefined}
        firstSetRowTargetRef={exIdx === 0 ? firstSetRowTargetRef : undefined}
        cambios={avisoSesion?.datos.porEjercicio[exIdx]}
        onCerrarEjercicio={estadoDelEjercicio(exSets) === 'tecnica-pendiente' ? cb.onCerrarEjercicio : undefined}
        fuera={fuera}
        {...cambioDe(exIdx)}
        onCambiar={cambioDe(exIdx).variantes ? cb.onCambiar : undefined}
        onDeshacerCambio={cambioDe(exIdx).cambiadoDe && onDeshacerCambio ? cb.onDeshacerCambio : undefined}
      />
      </div>
    );
  };

  const pages = paginas.map((pg, pIdx) => {
    if (pg.length < 2) return paginaDeUno(pg[0], pIdx);
    const [a, b] = pg;
    // Los dos cerrados y ninguno reabierto: las dos tarjetas de cierre, una
    // encima de otra, con el «Siguiente» solo en la segunda.
    if (pg.every(estaCerrado) && !pg.some(i => reopenedExercises.has(i))) {
      return (
        <div key={`pareja-${a}-${b}`} className="space-y-3">
          {paginaDeUno(a, pIdx, 'primera')}
          {paginaDeUno(b, pIdx, 'segunda')}
        </div>
      );
    }
    const lado = (exIdx: number): LadoDePareja => {
      const we = orderedExercises[exIdx];
      const cb = exerciseCallbacksByIdx[exIdx];
      return {
        we,
        ex: getExercise(we.exerciseId),
        exSets: playerSets[exIdx] || [],
        prevEntry: prevEntries.find(e => e.exerciseId === we.exerciseId),
        personalNote: getPersonalNote(we.exerciseId),
        resumenTecnico: getResumenTecnico?.(we.exerciseId),
        isVideoOpen: openVideoIdx === exIdx,
        onToggleVideo: cb.onToggleVideo,
        onOpenHistory: cb.onOpenHistory,
        onUpdateSet: cb.onUpdateSet,
        onMarkDone: cb.onMarkDone,
        noteValue: exerciseNoteInputs[exIdx] || '',
        onNoteChange: cb.onNoteChange,
        nuevaReferencia: referenciasNuevas?.[exIdx] ?? false,
        onToggleReferencia: marcarReferenciaNueva && !isEditingCompleted ? cb.onToggleReferencia : undefined,
        topeKg: topes.get(we.exerciseId),
        topeMarcado: topesDeMaquina?.[exIdx] ?? false,
        onToggleTope: marcarTopeDeMaquina && !isEditingCompleted ? cb.onToggleTope : undefined,
        cambios: avisoSesion?.datos.porEjercicio[exIdx],
        saltoKg: saltos.get(we.exerciseId),
        anteriores: anteriores.get(we.exerciseId),
        esNuevo: !isEditingCompleted && !yaHechos.has(we.exerciseId),
        ...cambioDe(exIdx),
        onCambiar: cambioDe(exIdx).variantes ? cb.onCambiar : undefined,
        onDeshacerCambio: cambioDe(exIdx).cambiadoDe && onDeshacerCambio ? cb.onDeshacerCambio : undefined,
      };
    };
    return (
      <div key={`pareja-${a}-${b}`} className="space-y-3">
        {!fuera && pg.map(i => (
          <React.Fragment key={i}>
            <AvisoDeRetoEnSesion athleteEmail={profile.email} exerciseId={orderedExercises[i].exerciseId} workoutId={activeWorkout.id} />
          </React.Fragment>
        ))}
        <ParejaAlternaCard
          lados={[lado(a), lado(b)]}
          restTimer={pageIdx === pIdx && restTimer && restSecondsLeft
            ? { totalSeconds: restTimer.restTotalSeconds, secondsLeft: restSecondsLeft }
            : null}
          onSkipRest={onSkipRestStable}
          onAddRestSeconds={addRestSecondsStable}
          tipoSemana={tipoSemana}
          fuera={fuera}
        />
      </div>
    );
  });

  return (
    <div className="pantalla space-y-3">
      {/* Cabecera compacta: con la sesión en marcha el nombre del entreno no
          aporta (ya se eligió para entrar) y en el móvil ocupaba tres líneas.
          Queda solo para lectores de pantalla; todo sube para que la ficha del
          ejercicio quepa sin scroll vertical. */}
      <header ref={cabeceraRef} className="pb-2 border-b border-hairline sticky top-[var(--header-h)] bg-bg/92 backdrop-blur-md z-[var(--z-sticky)] pt-1 space-y-2">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="s" icon="arrow_back" label="Volver" onClick={cerrarPlayer} className="shrink-0" />
          <div className="flex-1 min-w-0">
            <h1 className="sr-only">{activeWorkout.name}</h1>
            <p className="font-mono text-caption text-ink-2 uppercase whitespace-nowrap truncate">
              {formatDate(activeAssignment.date).replace(/ \d{4}$/, '')} · EJ. {paginaActual.map(i => String(i + 1).padStart(2, '0')).join('-')}/{orderedExercises.length}
            </p>
          </div>
          {/* Cronómetro general — empieza al abrir la sesión (no al marcar la
              primera serie) y sigue corriendo aunque se salga y se vuelva a
              entrar. Editando una sesión completada enseña la duración
              GUARDADA y fija, sin cronómetro en marcha. Sin icono: "timer" no
              existe en la lista cerrada de material-symbols-iconos.txt. */}
          {cronometroSeg != null && (
            <>
              <div className="w-px h-8 bg-hairline hidden sm:block" />
              <div className="flex-shrink-0 text-right">
                <span className="font-mono text-label text-ink font-bold tabular-nums">{formatearDuracion(cronometroSeg)}</span>
                <span className="block font-mono text-caption text-ink-2 uppercase">{isEditingCompleted ? 'duración' : 'tiempo'}</span>
              </div>
            </>
          )}
          <div className="flex-shrink-0 text-right">
            <span className="font-mono text-label text-accent-ink font-bold">{doneSetsTotal}/{totalSetsAll}</span>
            <span className="block font-mono text-caption text-ink-2 uppercase">series hechas</span>
          </div>
        </div>

        {/* Barra segmentada — un tramo por ejercicio (mockup frame 01), sustituye
            al contador de texto como referencia visual rápida de dónde vas. */}
        <div className="flex gap-1.5" role="group" aria-label={`Ejercicio ${paginaActual.map(i => i + 1).join(' y ')} de ${orderedExercises.length}`}>
          {orderedExercises.map((_, i) => {
            const cerrado = estaCerrado(i);
            return (
              <span
                key={i}
                className={`h-[3px] flex-1 rounded-full ${
                  paginaActual.includes(i) ? 'bg-accent' : cerrado ? 'bg-accent/45' : 'bg-hairline'
                }`}
              />
            );
          })}
        </div>
      </header>

      {avisoSesion && onAvisoSesion && !isEditingCompleted && (
        <Dialog
          open={avisoSesion.leido === null}
          onClose={() => onAvisoSesion(false)}
          size="s"
          title="Cambios en esta sesión"
          footer={<Button icon="done_all" fullWidth onClick={() => onAvisoSesion(true)}>Entendido</Button>}
        >
          <div className="space-y-3">
            <p className="font-sans text-label text-ink-2">
              {/* En la semana 1 no hay «semana pasada» con la que comparar (la
                  vuelta de parón siempre cae ahí). */}
              {avisoSesion.semana > 1
                ? `Semana ${avisoSesion.semana}. Tu entrenador ha cambiado esto respecto a la semana pasada:`
                : `Semana ${avisoSesion.semana}. Tenlo en cuenta antes de empezar:`}
            </p>
            <ListaDeNovedades novedades={avisoSesion.datos.novedades} sinDia />
            {avisoSesion.datos.porEjercicio.some(c => c.length > 0) && (
              <p className="font-sans text-caption text-ink-3">Los ejercicios que cambian llevan la marca «Nuevo».</p>
            )}
          </div>
        </Dialog>
      )}

      {/* Las ayudas hablan de marcar series: después de «¿cómo llegas?». */}
      {!preguntarComoLlega && (
        <>
        <Coachmark
          id="training_player_mark_set"
          profile={profile}
          icon="touch_app"
          text="Marca el círculo al terminar cada serie — es lo que usa tu coach para progresarte."
        />

        {/* F5: RIR 0 y FALLO no son lo mismo, y el dato solo vale si se apunta bien. */}
        <Coachmark
          id="training_rir0_vs_fallo"
          profile={profile}
          icon="help"
          text="RIR 0: no te quedaba otra repetición con buena técnica y paraste. FALLO: intentaste otra y no salió. Apunta lo que pasó de verdad."
        />
        </>
      )}

      {/* D4 (18-11-2026): «¿cómo llegas hoy?» va lo primero y tapa los
          ejercicios hasta que se contesta. Al reabrir la sesión se vuelve a
          preguntar (TrainingScreen borra la respuesta al abrir). */}
      {preguntarComoLlega ? (
        <PreguntaComoLlega variante={varianteComoLlega} onContestar={(valor, nota) => onComoLlega?.(valor, nota)} />
      ) : (
        <div ref={inicioDelEjercicioRef}>
          <Pager value={pageIdx} onChange={setPageIdx} label="Ejercicios de la sesión" dots="none">
            {pages}
          </Pager>
        </div>
      )}

      {/* Terminar la sesión: SOLO en la página del último ejercicio.
          Antes aparecía en cuanto se marcaba una sola serie en cualquier
          página (`canFinish`), lo que convertía el primer toque de la
          sesión en una salida — un roce accidental cerraba el entreno
          entero sin poder recuperarlo. Ahora el botón vive únicamente aquí,
          sin ninguna otra condición: para corregir algo a mitad de sesión
          está el "Editar" de la tarjeta de cierre de cada ejercicio, no
          hace falta terminar antes de tiempo. */}
      {isLastPage && !preguntarComoLlega && (
        <div className="px-4 pt-4">
          <div className="flex justify-center gap-3">
            <Button
              variant="primary" size="l" icon="flag" loading={isFinishing} loadingLabel="Guardando"
              disabled={!!celebration} onClick={handleFinish} className="flex-1 max-w-xs"
            >
              {isEditingCompleted ? 'Guardar cambios' : 'Terminar sesión'}
            </Button>
          </div>
        </div>
      )}

      {celebration && (
        <Dialog
          open
          onClose={dismissCelebration}
          size="s"
          label={celebration.isFirstEver ? 'Primera sesión registrada' : 'Entreno completado'}
          footer={<Button onClick={dismissCelebration} fullWidth>Genial</Button>}
        >
          <div className="space-y-5 text-center">
            <div className="w-16 h-16 mx-auto rounded-surface bg-accent/10 border border-accent/30 flex items-center justify-center">
              <Icon name={celebration.isFirstEver ? 'celebration' : 'bolt'} size="xl" filled className="text-accent-ink" />
            </div>
            <div>
              <h2 className="font-sans font-bold text-title-m text-ink">
                {celebration.isFirstEver ? '¡Primera sesión registrada! 💪' : '¡Entreno completado! 💪'}
              </h2>
              <p className="text-body-s text-ink-2 mt-1">
                {celebration.isFirstEver ? 'Así se empieza — a partir de aquí, todo suma.' : 'Buen trabajo. Sigue así.'}
              </p>
            </div>
            {/* Tercera tarjeta de duración solo si hay dato — una sesión sin
                instante de inicio guardado (borrador viejo) no inventa un
                número, se queda en la cuadrícula de 2 columnas de siempre. */}
            <div className={`grid gap-3 ${celebration.durationSeg != null ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <div className="bg-raised rounded-surface p-3">
                <p className="font-mono text-title-l font-bold text-ink tabular-nums">{celebration.totalSets}</p>
                <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Series</p>
              </div>
              {/* Fuera de su gimnasio los kilos no cuentan: se enseñan las series a su RIR. */}
              {rirDeLaSesion ? (
                <div className="bg-raised rounded-surface p-3">
                  <p className="font-mono text-title-l font-bold text-ink tabular-nums">{rirDeLaSesion.aTuRir}/{rirDeLaSesion.hechas}</p>
                  <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">A tu RIR</p>
                </div>
              ) : (
                <div className="bg-raised rounded-surface p-3">
                  <p className="font-mono text-title-l font-bold text-ink tabular-nums">{Math.round(celebration.tonnage).toLocaleString('es-ES')}</p>
                  <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">kg movidos</p>
                </div>
              )}
              {celebration.durationSeg != null && (
                <div className="bg-raised rounded-surface p-3">
                  <p className="font-mono text-title-l font-bold text-ink tabular-nums">{formatearDuracion(celebration.durationSeg)}</p>
                  <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Duración</p>
                </div>
              )}
            </div>
            {/* D6: cansancio al salir. Opcional, pero a la vista y de un toque:
                sin texto que escribir. Lo usa el coach de freno antes de subir. */}
            {onCansancioAlSalir && (
              <div className="text-left">
                <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">¿Cómo de cansado sales?</p>
                <p className="font-sans text-caption text-ink-3 mb-2">Un toque: 0 es como si nada y 10, no puedo más.</p>
                <div role="group" aria-label="Cansancio al salir, de 0 a 10" className="grid grid-cols-6 gap-1.5">
                  {CANSANCIO.map(v => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onCansancioAlSalir(v)}
                      aria-pressed={cansancioAlSalir === v}
                      aria-label={`Cansancio ${v} de 10`}
                      className={`h-11 rounded-control border font-mono text-title-s transition-colors duration-(--duration-state) active:scale-95 ${
                        cansancioAlSalir === v ? 'bg-accent border-accent text-on-accent' : 'border-hairline text-ink-2 hover:border-accent-line hover:text-accent-ink'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {celebration.prs.length > 0 && (
              <div className="bg-accent/10 border border-accent/30 rounded-surface p-3 space-y-2 text-left">
                {celebration.prs.map(pr => (
                  <p key={pr.exerciseId} className="text-label text-accent-ink flex items-center gap-2">
                    <Icon name="military_tech" size="s" />
                    Récord en {pr.name} — {pr.newBest} kg est.
                  </p>
                ))}
              </div>
            )}
          </div>
        </Dialog>
      )}

      {historyExId && (() => {
        const progress = exerciseProgressById.get(historyExId);
        const sessions = exerciseSessionHistory(logs, historyExId);
        return (
          <Dialog
            open
            onClose={() => setHistoryExId(null)}
            size="s"
            title={`Historial — ${getExercise(historyExId)?.name ?? 'Ejercicio'}`}
          >
            <div className="space-y-4">
              {progress ? (
                <ExerciseBestSetCard {...progress} />
              ) : (
                <p className="font-sans text-label text-ink-2">
                  Todavía no hay series registradas de este ejercicio — esta será tu primera vez.
                </p>
              )}
              {sessions.length > 0 && (
                <div className="space-y-2">
                  <p className="font-sans text-caption text-ink-2 uppercase tracking-widest">Sesiones anteriores</p>
                  <div className="space-y-1.5">
                    {sessions.map(s => (
                      <div key={s.date} className="flex items-center justify-between gap-3 py-1.5 border-b border-hairline last:border-b-0">
                        <span className="font-mono text-caption text-ink-3">{s.date}{s.fuera ? ' · fuera' : ''}</span>
                        <span className="font-mono text-label text-ink text-right">
                          {s.sets.map(set => `${set.weight}×${set.reps}`).join(' · ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Dialog>
        );
      })()}
    </div>
  );
}
