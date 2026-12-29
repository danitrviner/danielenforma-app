import {
  WorkoutLog, Exercise, Mesocycle, MuscleGroup, BodyweightLog,
  Questionnaire, QuestionnaireResponse, WeightCheckIn, MUSCLE_ORDER,
} from '../types.js';
import {
  buildTrainingReport, TrainingReport, ExercisePerf, ComparisonMode, resolveWindows,
} from './trainingReport.js';
import {
  buildMovementPatternReport, MovementPattern, PatternPerf, patronesDeEjercicio, PATTERN_LABELS,
} from './movementPatterns.js';
import { seriesRealizadasPorGrupo } from './programacion.js';
import { construirMapaCalor, CeldaMapaCalor } from './mapaCalorCorporal.js';
import { VolumeLandmark, VOLUME_LANDMARKS_DEFAULT } from '../data/volumeLandmarks.js';
import { addDays, hoyIsoLocal } from './trainingWeek.js';
import { nombreDeMeso } from './nombresMeso.js';
import { mesocycleWeekNumber } from './progression.js';
import { ewmaDeSeñal } from './wellnessTrend.js';
import { ewmaDeSeriePorSesion } from './loadTrend.js';
import { avisosDeDescanso, type AvisoDeDescanso } from './reglaDel80.js';
import { avisosDeLimitante, type AvisoDeLimitante } from './queTeParo.js';
import { diasMalosSeguidos, DIAS_MALOS_PARA_AVISAR } from './diaMalo.js';
import { cambiosEnLaVentana, type CambioEnLaVentana } from './comparabilidad.js';
import { calibracionDelAtleta, type CalibracionDelAtleta } from './calibracionRir.js';
import { detectarEstancamiento, type Estancamiento } from './estancamiento.js';
import { clasificarCaida, CAIDA_PCT, type PatronDeCaida } from './patronDeCaida.js';
import { seriesEfectivas, type SeriesEfectivas } from './seriesEfectivas.js';
import { senalesActivas, avisosDeSesionesDuras, recortesPosibles, SENALES_PARA_DESCARGA, type Recorte, type SenalesDeDescarga } from './descargaPorSenales.js';
import { historialDeSeñal } from './signalReading.js';
import { agujetasPorZona, agujetasVigentes, ultimaVigente, contextoDeLaSemana, UMBRALES_PROTOCOLO, type Contexto } from './cdg/agujetas.js';
import { cansancioDeSesiones, zonasDeEjercicios } from './cdg/senalesPorSemana.js';
import { ZONA_POR_CLAVE } from './cdg/zonas.js';
import { domsCronicoDeGrupo, domsCronicoGlobal, esDomsCronico } from './domsCronico.js';
import { DataPoint } from './seriesCorrelation.js';
import { pesoRepresentativo } from './verificacionObjetivo.js';
import { RUIDO_RM_PCT } from './ruidoDeMedida.js';
import { erroresDeApunte, ejerciciosConErrorDeApunte, type ErrorDeApunte } from './erroresDeApunte.js';

/** Hasta cuánto antes de la ventana se buscan errores de apunte: lo que dura un bloque. */
const DIAS_ATRAS_ERRORES_DE_APUNTE = 42;

// ═══════════════════════════════════════════════════════════════════════════
// REVISIÓN DEL COACH — el motor de la pantalla que Dani graba en vídeo para
// contarle al atleta cómo va.
//
// No inventa ni una cuenta: encadena los motores que ya existían y estaban
// repartidos por cinco pantallas distintas (trainingReport, movementPatterns,
// programacion, mapaCalorCorporal; el antiguo accumulatedStimulusIndex se
// retiró en E-11). Lo único propio
// de aquí es QUÉ ventana se mira, CÓMO se agrupa para contarlo, y qué merece
// salir en el vídeo.
//
// Determinista y sin IA, como el resto de motores de análisis del proyecto:
// los mismos logs dan siempre los mismos números. Fecha inyectable (`hoy`)
// para poder testear.
// ═══════════════════════════════════════════════════════════════════════════

export type PeriodoRevision =
  | { tipo: '7d' }
  | { tipo: '14d' }
  | { tipo: 'ultima_revision' }
  | { tipo: 'meso'; mesoId: string };

/**
 * Fecha del último check-in que Dani ya contestó o aprobó — el corte real de
 * «desde la última vez que hablamos».
 *
 * Un check-in recibido y sin tocar NO vale: ese es justo el que se está a punto
 * de contestar, y tomarlo como corte dejaría la ventana en cero días. El
 * criterio es que haya feedback escrito o esté aprobado, que es lo que
 * significa que esa conversación ya ocurrió.
 */
export function fechaDeLaUltimaRevision(checkins: WeightCheckIn[]): string | null {
  const fechas = checkins
    .filter(c => c.approved || (c.coachFeedback ?? '').trim().length > 0)
    .map(c => {
      const d = c.timestamp instanceof Date ? c.timestamp : new Date(c.timestamp);
      return Number.isNaN(d.getTime())
        ? null
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })
    .filter((f): f is string => f !== null)
    .sort();
  return fechas.length > 0 ? fechas[fechas.length - 1] : null;
}

export interface VentanaRevision {
  desde: string;
  hasta: string;
  comparison: ComparisonMode;
  /** Lo que se lee en el selector: «Últimos 7 días», «Meso #4 · en curso». */
  etiqueta: string;
  /** Con qué se compara: «vs la semana anterior», «vs Macrociclo 3». */
  etiquetaComparacion: string;
  /**
   * Semanas que abarca la ventana, con decimales. Es lo que normaliza el mapa
   * de calor. Nunca baja de 1 — ver `semanasDeVentana`.
   */
  semanas: number;
  /** Semana N del mesociclo activo, si la ventana es un mesociclo. */
  semanaDelPlan: number | null;
  /** De cuántas. */
  semanasDelPlan: number | null;
  /** El mesociclo de la ventana, si lo hay. */
  meso: Mesocycle | null;
}

/**
 * Cuántas semanas mide una ventana, con decimales, para poder pasar un total de
 * series a series/semana.
 *
 * Dos detalles que parecen menores y no lo son:
 *
 *  · **Con decimales.** Un bloque de 5 semanas visto el octavo día lleva 8 días
 *    corridos, no 2 semanas. Redondear a 2 repartiría entre dos semanas lo que
 *    se hizo en una y pintaría al atleta haciendo la mitad de volumen del que
 *    hace, justo el lunes, que es cuando Dani graba la revisión.
 *  · **Suelo de 1.** El primer día de un bloque, 1/7 de semana convertiría tres
 *    series en «21 a la semana» y mandaría el grupo a MRV. Extrapolar al alza
 *    desde dos días de datos es inventar. Quedarse corto al principio del
 *    bloque es el error seguro de los dos.
 */
/** Días naturales entre dos fechas ISO (exclusivo: del 1 al 8 son 7). */
export function diasEntre(desde: string, hasta: string): number {
  const ms = new Date(hasta + 'T12:00:00').getTime() - new Date(desde + 'T12:00:00').getTime();
  return Math.round(ms / 86_400_000);
}

export function semanasDeVentana(desde: string, hasta: string): number {
  const ms = new Date(hasta + 'T12:00:00').getTime() - new Date(desde + 'T12:00:00').getTime();
  const dias = Math.floor(ms / 86_400_000) + 1; // inclusivo por los dos extremos
  return Math.max(1, Math.round((dias / 7) * 100) / 100);
}

/**
 * El mesociclo que toca por defecto: el que contiene a hoy; si ninguno, el
 * último que empezó. `null` si el atleta no tiene bloques.
 */
export function mesoActivo(mesocycles: Mesocycle[], hoy: string): Mesocycle | null {
  const empezados = [...mesocycles]
    .filter(m => !!m.startDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (empezados.length === 0) return null;
  const enCurso = empezados.find(m => hoy >= m.startDate && hoy <= addDays(m.startDate, m.weeks * 7 - 1));
  return enCurso ?? empezados[empezados.length - 1];
}

/**
 * Traduce la elección del selector a fechas y modo de comparación.
 *
 * Los dos modos por días comparan contra la ventana equivalente inmediatamente
 * anterior; el de mesociclo compara contra el bloque de número anterior, que es
 * el mismo criterio que usa el cierre de mesociclo — si los dos comparasen
 * distinto, los números de esta pantalla y los de aquella no cuadrarían y no
 * habría forma de saber cuál está mal.
 */
export function resolverPeriodoRevision(
  periodo: PeriodoRevision,
  mesocycles: Mesocycle[],
  hoy: string = hoyIsoLocal(),
  checkins: WeightCheckIn[] = [],
): VentanaRevision {
  if (periodo.tipo === 'ultima_revision') {
    const corte = fechaDeLaUltimaRevision(checkins);
    // Sin ninguna revisión contestada no hay «desde la última»: se cae a la
    // semana, que es la ventana por defecto de la pantalla. El selector solo
    // ofrece esta opción cuando hay corte, así que aquí llegar es raro
    // (borraron el feedback en otra pestaña) y vale más caer a algo con
    // sentido que pintar una ventana vacía.
    if (corte === null) return resolverPeriodoRevision({ tipo: '7d' }, mesocycles, hoy, checkins);
    // Desde el día SIGUIENTE al del check-in contestado: ese día ya se comentó.
    const desde = addDays(corte, 1) > hoy ? hoy : addDays(corte, 1);
    const dias = diasEntre(desde, hoy) + 1;
    // La ventana equivalente justo antes. Se usa 'offset' y no 'weeks' porque
    // «desde la última revisión» mide días sueltos (once, diecisiete), no
    // semanas enteras: con 'weeks' habría que redondear y los dos lados de la
    // comparación dejarían de medir lo mismo.
    const comparison: ComparisonMode = {
      mode: 'offset', dias, label: `vs los ${dias} días anteriores`,
    };
    const w = resolveWindows(desde, hoy, comparison, mesocycles);
    return {
      desde, hasta: hoy, comparison,
      etiqueta: `Desde la última revisión · ${dias} ${dias === 1 ? 'día' : 'días'}`,
      etiquetaComparacion: w.comparisonLabel,
      semanas: semanasDeVentana(desde, hoy),
      semanaDelPlan: null, semanasDelPlan: null, meso: null,
    };
  }

  if (periodo.tipo === '7d' || periodo.tipo === '14d') {
    const dias = periodo.tipo === '7d' ? 7 : 14;
    const desde = addDays(hoy, -(dias - 1));
    const comparison: ComparisonMode = { mode: 'weeks', n: dias / 7 };
    const w = resolveWindows(desde, hoy, comparison, mesocycles);
    return {
      desde, hasta: hoy, comparison,
      etiqueta: `Últimos ${dias} días`,
      etiquetaComparacion: w.comparisonLabel,
      semanas: semanasDeVentana(desde, hoy),
      semanaDelPlan: null, semanasDelPlan: null, meso: null,
    };
  }

  const meso = mesocycles.find(m => m.id === periodo.mesoId) ?? null;
  if (!meso) {
    // El mesociclo elegido ya no existe (lo borró el coach en otra pestaña).
    // Caer a 7 días es preferible a pintar una ventana vacía sin explicación.
    return resolverPeriodoRevision({ tipo: '7d' }, mesocycles, hoy);
  }

  const fin = addDays(meso.startDate, meso.weeks * 7 - 1);
  const enCurso = hoy >= meso.startDate && hoy <= fin;
  const anterior = [...mesocycles]
    .filter(m => m.id !== meso.id && m.number < meso.number)
    .sort((a, b) => b.number - a.number)[0] ?? null;

  // Mientras el bloque está en curso, la ventana termina HOY: si llegase hasta
  // el final programado, el mapa de calor dividiría lo hecho en dos semanas
  // entre las cinco del bloque y todo parecería un tercio de lo que es.
  const hasta = enCurso ? hoy : fin;

  // Y la COMPARACIÓN tiene que medir lo mismo a los dos lados. El modo
  // 'mesocycle' compara bloque entero contra bloque entero, que es lo correcto
  // al cerrar uno y una trampa a mitad: 16 días contra 35 salen siempre en
  // −45 % de tonelaje, un número que solo dice «aún no ha terminado» y que el
  // coach leería en el vídeo como un bajón. Con el bloque en curso se compara
  // contra los MISMOS días iniciales del bloque anterior, desplazando la
  // ventana justo la distancia entre los dos inicios.
  const comparison: ComparisonMode = enCurso && anterior
    ? {
        mode: 'offset',
        dias: diasEntre(anterior.startDate, meso.startDate),
        label: `vs el mismo tramo de ${nombreDeMeso(anterior)}`,
      }
    : { mode: 'mesocycle', currentId: meso.id, previousId: anterior?.id ?? null };

  const w = resolveWindows(meso.startDate, hasta, comparison, mesocycles);
  const semanaDelPlan = enCurso
    ? Math.min(meso.weeks, mesocycleWeekNumber(meso.startDate, hoy))
    : meso.weeks;

  return {
    desde: meso.startDate, hasta, comparison,
    etiqueta: `${nombreDeMeso(meso)}${enCurso ? ' · en curso' : ''}`,
    etiquetaComparacion: w.comparisonLabel,
    semanas: semanasDeVentana(meso.startDate, hasta),
    semanaDelPlan, semanasDelPlan: meso.weeks, meso,
  };
}

export interface RevisionDelAtleta {
  ventana: VentanaRevision;
  informe: TrainingReport;
  patrones: PatternPerf[];
  /** Los ejercicios de cada patrón, ya ordenados por tonelaje (como vienen del informe). */
  ejerciciosPorPatron: Record<MovementPattern, ExercisePerf[]>;
  /** Ejercicios sin patrón asignado (core, gemelo, lumbares, rotadores y los que no tienen grupo). */
  ejerciciosSinPatron: ExercisePerf[];
  suben: ExercisePerf[];
  bajan: ExercisePerf[];
  mapa: CeldaMapaCalor[];
  bienestar: BienestarDeLaVentana;
  /**
   * Curva EWMA del 1RM estimado de cada ejercicio de la ventana, calculada
   * sobre TODO su historial y no solo sobre la ventana.
   *
   * Es a propósito: el porcentaje de la columna de al lado compara dos ventanas
   * y no distingue «lleva seis meses subiendo» de «rebotó después de tres meses
   * cayendo». La curva sí, y es la diferencia entre felicitar y preocuparse.
   * Recortarla a la ventana la dejaría en dos o tres puntos, que no dibujan
   * nada.
   */
  curvaPorEjercicio: Record<string, number[]>;
  /** Última fecha con una serie registrada de ese ejercicio, en todo su historial. */
  ultimaSesionPorEjercicio: Record<string, string>;
  /**
   * Lo que dicen las series de los ejercicios de la ventana, más allá de los
   * kilos (11-11-2026): si el descanso se queda corto (regla del 80 %), si lo
   * que para la serie no es el músculo objetivo, y si lleva dos sesiones
   * seguidas empezando peor. Se calculan con el historial hasta el final de
   * la ventana, no solo con ella: un patrón necesita varias sesiones.
   */
  descansos: AvisoDeDescanso[];
  limitantes: AvisoDeLimitante[];
  diasMalos: { exerciseId: string; seguidos: number }[];
  /**
   * Bloque F4 + S1 + S3 (11-11-2026):
   *  · `cambiosDeTarea`: ejercicios cuya tarea cambió dentro de la ventana
   *    (orden, descanso, RIR, rango, técnica o máquina). Lo que baje ahí no es
   *    comparable con lo de antes y no se da como alarma.
   *  · `estancados`: seis semanas o más sin mejorar el nivel con la misma
   *    tarea (auditoría de cifras, 17-11-2026; antes seis sesiones, que a
   *    frecuencia 2 eran tres semanas), con qué hacer.
   *  · `calibracion`: cuánto se desvía su RIR cuando se comprueba con una
   *    serie al máximo. `null` si nunca se ha comprobado.
   */
  cambiosDeTarea: Record<string, CambioEnLaVentana>;
  /**
   * Series con un cero de más o de menos en el peso (29-12-2026), en la
   * ventana o en las seis semanas de antes (con lo que se compara). El
   * porcentaje de esos ejercicios no es de fiar: no cuentan como caída y los
   * titulares no los dan ni como alarma ni como récord. Opcional: los bancos
   * de pruebas montan revisiones a mano.
   */
  erroresDeApunte?: ErrorDeApunte[];
  estancados: Estancamiento[];
  calibracion: CalibracionDelAtleta | null;
  /**
   * S2 + S7 (11-11-2026):
   *  · `caida`: dónde baja el rendimiento (un ejercicio, una zona o todo).
   *    `null` si no baja nada comparable.
   *  · `descarga`: las señales que coinciden, si ya piden descarga y qué
   *    recortar primero.
   */
  caida: PatronDeCaida | null;
  descarga: {
    recomendada: boolean; senales: string[]; recortes: Recorte[];
    /** Sesiones de las que salió con 8 o más sin que la media de la semana
     *  llegue a 8: qué no subir y qué sesión aligerar. No son señal de descarga. */
    sesionesDuras?: string[];
  };
  /** S10: cuántas de las series de la ventana llegaron a RIR 4 o menos. */
  efectivas: SeriesEfectivas;
  /** D5: ejercicios con molestia apuntada en la ventana (la más alta y cuántas veces). */
  molestias: { exerciseId: string; maxima: number; veces: number }[];
  /** D4: de las sesiones en las que contestó «¿cómo llegas hoy?», cuántas llegó justo. */
  llegadas: { justo: number; contestadas: number };
}

/**
 * Cómo ha dormido, cuánto estrés arrastra y qué grupos le siguen doliendo.
 *
 * Todo sale de los cuestionarios que el atleta ya contesta: nada nuevo que
 * pedirle. Cada pieza por separado y con su evolución; lo que falta sale
 * `null`, nunca un 0 ni una media inventada.
 *
 * 18-11-2026 (Dani): fuera el índice «Disposición para entrenar» (IRP, sueño ×
 * (10 − estrés − agujetas crónicas) ÷ 10). No tenía escala, daba negativos en
 * cuanto estrés y agujetas sumaban 10 y mezclaba tres señales que ya se leen
 * por separado. Lo que decidía (estancamiento, caída, descarga) pasa a las
 * señales del protocolo: `contexto` (estrés, sueño, motivación con los
 * umbrales de `UMBRALES_PROTOCOLO`), las agujetas que no se van y el cansancio
 * al salir de las sesiones.
 */
export interface BienestarDeLaVentana {
  /** Lo último de cada pieza: sueño y estrés suavizados (EWMA) y la media de
   *  las agujetas crónicas de sus zonas. `null` si no hay lecturas. */
  actual: { horasSueño: number | null; estres: number | null; domsCronico: number | null };
  /** Contexto de la semana del protocolo (`contextoDeLaSemana`) a fecha del
   *  final de la ventana, con la última respuesta vigente de estrés, sueño y
   *  motivación (sin suavizar, como en el protocolo semanal). */
  contexto: { contexto: Contexto; motivos: string[] };
  sueño: DataPoint[];
  estres: DataPoint[];
  /** Grupos con agujetas crónicas (media ≥ 6/10 sostenida), de más a menos. */
  domsCronico: { grupo: MuscleGroup; media: number }[];
  /**
   * La media crónica de CADA grupo que tenga lecturas suficientes, pase o no el
   * umbral. `domsCronico` es la lista de alarma; esto es la columna que se pone
   * al lado de las series en la tabla de volumen, donde un 4/10 tampoco es
   * alarma pero sí cambia la lectura de un grupo que no sube.
   */
  domsPorGrupo: Partial<Record<MuscleGroup, number>>;
}

export function construirBienestar(params: {
  responses: QuestionnaireResponse[];
  questionnaires: Questionnaire[];
  ventana: Pick<VentanaRevision, 'desde' | 'hasta'>;
}): BienestarDeLaVentana {
  const { responses, questionnaires, ventana } = params;
  const sueño = ewmaDeSeñal('wellness.sleep_hours_weekly', responses, questionnaires);
  const estres = ewmaDeSeñal('wellness.stress_weekly', responses, questionnaires);
  const ultimo = (puntos: DataPoint[]) => (puntos.length > 0 ? puntos[puntos.length - 1].value : null);
  const vigente = (clave: string) =>
    ultimaVigente(historialDeSeñal(clave, responses, questionnaires).filter(p => p.date <= ventana.hasta), ventana.hasta)?.value;

  const medias = MUSCLE_ORDER
    .map(grupo => ({ grupo, media: domsCronicoDeGrupo(grupo, responses, questionnaires) }))
    .filter((d): d is { grupo: MuscleGroup; media: number } => d.media != null);
  const domsPorGrupo: Partial<Record<MuscleGroup, number>> = {};
  for (const d of medias) domsPorGrupo[d.grupo] = d.media;
  const domsCronico = medias
    .filter(d => esDomsCronico(d.media))
    .sort((a, b) => b.media - a.media);

  return {
    actual: { horasSueño: ultimo(sueño), estres: ultimo(estres), domsCronico: domsCronicoGlobal(responses, questionnaires) },
    contexto: contextoDeLaSemana({
      estres: vigente('wellness.stress_weekly'),
      sueñoHoras: vigente('wellness.sleep_hours_weekly'),
      motivacion: vigente('wellness.motivation_weekly'),
    }),
    sueño, estres,
    domsCronico, domsPorGrupo,
  };
}

/**
 * Las señales del protocolo semanal que también cuentan para la descarga (R3,
 * 17-11-2026): el cansancio al salir de las sesiones y las agujetas 1-5 por
 * zona con su lectura de la semana previa. Salen de los mismos cuestionarios
 * que ya recibe la revisión: ni una lectura más a la base de datos.
 *
 * Todo se mira a fecha de `hasta` (el final de la ventana), no de hoy: una
 * revisión de hace un mes no puede usar lo contestado después, ni dar por
 * vigente lo que entonces ya había caducado. Las agujetas convertidas del
 * DOM's 0-10 no entran: ese cuestionario ya alimenta «agujetas que no se van»
 * y contarlo dos veces haría una descarga de una sola fuente.
 *
 * El aviso de salto de carga NO sale de aquí: necesita el catálogo CDG, que
 * esta función pura no tiene. `senalesActivas` ya lo acepta (`saltoDeCarga`).
 *
 * Con `logs` (D6r, 17-11-2026) se lee además el cansancio que el atleta apunta
 * al acabar cada sesión: la media de las sesiones de los 7 días que acaban en
 * `hasta`, y de cuál salió peor. Las agujetas son las del cuestionario semanal
 * (Dani, 18-11: no se preguntan a los dos días). Sin nada por sesión, lo de siempre.
 */
export function senalesDelProtocolo(params: {
  responses: QuestionnaireResponse[];
  questionnaires: Questionnaire[];
  hasta: string;
  logs?: readonly WorkoutLog[];
  /** Nombre de la rutina de una sesión, para decir cuál fue la más dura. */
  nombreDeSesion?: (workoutId: string) => string | undefined;
  /** Grupo muscular principal de un ejercicio: con él, cada sesión de 8 o más
   *  dice qué zonas frena (auditoría de cifras, 17-11-2026). */
  grupoDe?: (exerciseId: string) => MuscleGroup | undefined;
}): Pick<SenalesDeDescarga, 'cansancioAlSalir' | 'sesionMasCansada' | 'agujetasPorZona' | 'sesionesDuras'> {
  const { responses, questionnaires, hasta, logs = [] } = params;
  const serie = (k: string) => historialDeSeñal(k, responses, questionnaires).filter(p => p.date <= hasta);
  const deSesiones = cansancioDeSesiones(logs, { desde: addDays(hasta, -6), hasta, nombreDe: params.nombreDeSesion });
  const cansancioAlSalir = deSesiones?.media ?? ultimaVigente(serie('wellness.fatigue_post_weekly'), hasta)?.value;
  const zonas = Object.values(agujetasPorZona(serie))
    .filter(l => !l.deEscala10 && agujetasVigentes(l.fecha, hasta))
    .map(l => ({ nombre: ZONA_POR_CLAVE[l.zona].nombre, valor: l.valor, anterior: l.anterior }));
  const grupoDe = params.grupoDe ?? (() => undefined);
  const sesionesDuras = (deSesiones?.duras ?? []).map(d => ({
    etiqueta: d.etiqueta, valor: d.valor,
    zonas: zonasDeEjercicios(d.ejercicios, grupoDe).map(z => ZONA_POR_CLAVE[z].nombre),
  }));
  return {
    cansancioAlSalir,
    ...(deSesiones ? { sesionMasCansada: { etiqueta: deSesiones.peor.etiqueta, valor: deSesiones.peor.valor } } : {}),
    ...(sesionesDuras.length > 0 ? { sesionesDuras } : {}),
    agujetasPorZona: zonas,
  };
}

export interface RevisionParams {
  logs: WorkoutLog[];
  exercises: Exercise[];
  mesocycles: Mesocycle[];
  periodo: PeriodoRevision;
  landmarks?: Record<MuscleGroup, VolumeLandmark>;
  hoy?: string;
  /** Nombre de la rutina de una sesión (por `workoutId`), para nombrar la
   *  sesión de la que salió más cansado («la del jueves, Pierna A»). Sin él se
   *  dice solo el día. */
  nombreDeSesion?: (workoutId: string) => string | undefined;
  /** Cuestionarios contestados — alimentan el bienestar. Sin ellos sale vacío. */
  responses?: QuestionnaireResponse[];
  questionnaires?: Questionnaire[];
  /** Check-ins — solo para resolver el periodo «desde la última revisión». */
  checkins?: WeightCheckIn[];
  /** Peso del atleta: suma a las series de dominadas, fondos… (CR5). */
  pesoCorporalKg?: number | null;
}

export function buildRevisionCoach(params: RevisionParams): RevisionDelAtleta {
  const {
    logs, exercises, mesocycles, periodo,
    landmarks = VOLUME_LANDMARKS_DEFAULT,
    hoy = hoyIsoLocal(),
    responses = [], questionnaires = [], checkins = [],
  } = params;

  const ventana = resolverPeriodoRevision(periodo, mesocycles, hoy, checkins);
  const comun = {
    logs, exercises, mesocycles, pesoCorporalKg: params.pesoCorporalKg,
    periodStart: ventana.desde, periodEnd: ventana.hasta,
    comparison: ventana.comparison,
  };

  const informe = buildTrainingReport(comun);
  const patrones = buildMovementPatternReport(comun).patterns;

  // El mapa de calor cuenta SOLO el grupo principal, igual que el cierre de
  // mesociclo: es la unidad con la que se programó `Mesocycle.groups`. Las
  // series ponderadas de `informe.muscleGroups` responden a otra pregunta y
  // viven en el bloque de tonelaje.
  const logsVentana = logs.filter(l => l.date >= ventana.desde && l.date <= ventana.hasta);
  const mapa = construirMapaCalor({
    realizadas: seriesRealizadasPorGrupo(logsVentana, exercises),
    groups: ventana.meso?.groups,
    landmarks,
    semanasDeLaVentana: ventana.semanas,
  });

  const { porPatron, sinPatron } = agruparEjerciciosPorPatron(informe.perExercise, exercises);
  const { suben, bajan } = mejoresYPeores(informe.perExercise);

  const bienestar = construirBienestar({ responses, questionnaires, ventana });
  const { curvaPorEjercicio, ultimaSesionPorEjercicio } = curvasDeLaVentana(informe.perExercise, logs);

  const idsDeLaVentana = informe.perExercise.map(e => e.exerciseId);
  const logsHastaLaVentana = logs.filter(l => l.date <= ventana.hasta);
  const diasMalos = idsDeLaVentana
    .map(exerciseId => ({ exerciseId, seguidos: diasMalosSeguidos(logsHastaLaVentana, exerciseId) }))
    .filter(d => d.seguidos >= DIAS_MALOS_PARA_AVISAR)
    .sort((a, b) => b.seguidos - a.seguidos);

  const limitantes = avisosDeLimitante(logsHastaLaVentana, idsDeLaVentana);
  const calibracion = calibracionDelAtleta(logsHastaLaVentana);
  const grupoDe = new Map(exercises.map(e => [e.id, e.muscleGroup]));
  // R3: cansancio al salir y agujetas 1-5, de los cuestionarios que ya están aquí
  // y, desde D6r/D7, de lo que apunta en cada sesión (los registros también están).
  // El salto de carga (aguda:crónica) necesita el catálogo CDG y no se pasa todavía.
  const delProtocolo = senalesDelProtocolo({
    responses, questionnaires, hasta: ventana.hasta, logs: logsHastaLaVentana,
    nombreDeSesion: params.nombreDeSesion, grupoDe: id => grupoDe.get(id),
  });
  // Recuperación general mala (18-11-2026, sustituye a «disposición ≤ 0», que
  // en la práctica saltaba cuando estrés y agujetas crónicas sumaban 10): el
  // contexto de la semana desfavorable del protocolo (estrés ≥ 7, menos de 6 h
  // de sueño o motivación ≤ 4) o salir de las sesiones con 8 o más de media,
  // que el protocolo ya usa para no subir. Las agujetas crónicas siguen
  // contando por grupo, abajo, como antes.
  const contextoDesfavorable = bienestar.contexto.contexto === 'desfavorable';
  const cansancioAlto = delProtocolo.cansancioAlSalir != null && delProtocolo.cansancioAlSalir >= UMBRALES_PROTOCOLO.fatigaPostAlta;
  const recuperacionGeneralMala = contextoDesfavorable || cansancioAlto;
  const estancados = idsDeLaVentana
    .map(exerciseId => {
      const grupo = grupoDe.get(exerciseId);
      return detectarEstancamiento(logsHastaLaVentana, exerciseId, {
        recuperacionMala: recuperacionGeneralMala || bienestar.domsCronico.some(d => d.grupo === grupo),
        desfaseRir: calibracion?.porEjercicio.find(c => c.exerciseId === exerciseId)?.desfaseMedio ?? calibracion?.desfaseMedio,
        limitante: limitantes.find(l => l.exerciseId === exerciseId)?.motivo,
        zona: mapa.find(c => c.group === grupo)?.zona,
      });
    })
    .filter((e): e is Estancamiento => e != null)
    .sort((a, b) => b.semanas - a.semanas || b.sesiones - a.sesiones);

  const molestiasPor = new Map<string, { maxima: number; veces: number }>();
  for (const log of logsVentana) {
    for (const e of log.entries) {
      if (!e.molestia) continue;
      const m = molestiasPor.get(e.exerciseId) ?? { maxima: 0, veces: 0 };
      molestiasPor.set(e.exerciseId, { maxima: Math.max(m.maxima, e.molestia), veces: m.veces + 1 });
    }
  }
  const molestias = [...molestiasPor.entries()].map(([exerciseId, m]) => ({ exerciseId, ...m })).sort((a, b) => b.maxima - a.maxima);
  const contestadas = logsVentana.filter(l => l.comoLlega);
  const llegadas = { justo: contestadas.filter(l => l.comoLlega === 'justo').length, contestadas: contestadas.length };

  const cambiosDeTarea = cambiosEnLaVentana(logsHastaLaVentana, idsDeLaVentana, ventana.desde, ventana.hasta);
  // Cae lo que baja más que el ruido de medida (`CAIDA_PCT` = `RUIDO_RM_PCT`)
  // siendo la misma tarea, o lo que lleva sesiones seguidas empezando peor.
  // Un «4» donde iba «40»: lo que baje (o suba) por eso no es del atleta.
  const erroresApunte = erroresDeApunte(logsHastaLaVentana, {
    desde: addDays(ventana.desde, -Math.max(DIAS_ATRAS_ERRORES_DE_APUNTE, Math.round(ventana.semanas * 7))),
    hasta: ventana.hasta, ejercicios: idsDeLaVentana,
  });
  const conErrorDeApunte = ejerciciosConErrorDeApunte(erroresApunte);
  const caen = [...new Set([
    ...informe.perExercise
      .filter(e => e.deltaOrmPct != null && e.deltaOrmPct <= -CAIDA_PCT && !cambiosDeTarea[e.exerciseId] && !conErrorDeApunte.has(e.exerciseId))
      .map(e => e.exerciseId),
    ...diasMalos.map(d => d.exerciseId),
  ])];
  // También cuenta lo que dice él al empezar: si llega justo a la mayoría de las sesiones.
  // El sueño < 6 h y el estrés ≥ 7 que se miraban aquí aparte ya van dentro del
  // contexto desfavorable (mismos umbrales, `UMBRALES_PROTOCOLO`).
  const llegaJusto = llegadas.contestadas >= 2 && llegadas.justo * 2 > llegadas.contestadas;
  const contextoMalo = recuperacionGeneralMala || llegaJusto;
  const caida = clasificarCaida(caen, exercises, { enLaVentana: idsDeLaVentana.length, contextoMalo });
  const senales = senalesActivas({
    caidaTransversal: caida?.tipo === 'transversal',
    // Para la descarga solo el contexto: el cansancio al salir y las agujetas
    // ya son señales propias (vienen en `delProtocolo` y `gruposConAgujetasCronicas`)
    // y contarlos otra vez aquí haría una descarga de una sola fuente.
    ...(contextoDesfavorable ? { contextoDesfavorable: bienestar.contexto.motivos } : {}),
    ejerciciosConDiasMalos: diasMalos.length,
    gruposConAgujetasCronicas: bienestar.domsCronico.length,
    ...delProtocolo,
  });
  // Una sesión de 8 o más con la media por debajo: no pide descarga, frena lo
  // que se trabajó ese día (auditoría de cifras, 17-11-2026).
  const sesionesDuras = avisosDeSesionesDuras(delProtocolo);
  const descarga = {
    recomendada: senales.length >= SENALES_PARA_DESCARGA,
    senales,
    ...(sesionesDuras.length > 0 ? { sesionesDuras } : {}),
    recortes: recortesPosibles({
      logs: logsHastaLaVentana, ejercicios: idsDeLaVentana, catalogo: exercises,
      mantenimiento: mapa
        .filter(c => c.prioridad === 'baja')
        .map(c => ({ grupo: c.group, hechas: c.realizadasSemana, bastan: Math.round(c.planificadasSemana ?? landmarks[c.group]?.mv ?? 0) }))
        .filter(m => m.bastan > 0),
    }),
  };

  return {
    ventana, informe, patrones,
    ejerciciosPorPatron: porPatron,
    ejerciciosSinPatron: sinPatron,
    suben, bajan, mapa, bienestar,
    curvaPorEjercicio, ultimaSesionPorEjercicio,
    descansos: avisosDeDescanso(logsHastaLaVentana, idsDeLaVentana),
    limitantes,
    diasMalos,
    cambiosDeTarea,
    ...(erroresApunte.length > 0 ? { erroresDeApunte: erroresApunte } : {}),
    caida,
    descarga,
    efectivas: seriesEfectivas(logsVentana),
    molestias,
    llegadas,
    estancados,
    calibracion,
  };
}

/** Cuántos puntos pinta la primitiva Sparkline. Más no caben. */
const PUNTOS_DE_CURVA = 8;

/**
 * Curva y última sesión de cada ejercicio que aparece en la ventana, sacadas de
 * su historial completo. Solo de los de la ventana: calcular la curva de los
 * doscientos ejercicios del catálogo para pintar quince sería trabajo tirado.
 */
export function curvasDeLaVentana(
  perExercise: ExercisePerf[],
  logs: WorkoutLog[],
): { curvaPorEjercicio: Record<string, number[]>; ultimaSesionPorEjercicio: Record<string, string> } {
  const curvaPorEjercicio: Record<string, number[]> = {};
  const ultimaSesionPorEjercicio: Record<string, string> = {};

  for (const e of perExercise) {
    const puntos = ewmaDeSeriePorSesion(logs, e.exerciseId);
    if (puntos.length === 0) continue;
    curvaPorEjercicio[e.exerciseId] = puntos
      .slice(-PUNTOS_DE_CURVA)
      .map(p => Math.round(p.value * 10) / 10);
    ultimaSesionPorEjercicio[e.exerciseId] = puntos[puntos.length - 1].date;
  }
  return { curvaPorEjercicio, ultimaSesionPorEjercicio };
}

/**
 * Reparte los ejercicios entre los cinco patrones de movimiento.
 *
 * Un ejercicio puede caer en DOS (el press francés es empuje de torso y es
 * brazo), igual que hace `patronesDeGrupo` para el agregado — aparece entero en
 * los dos, no se reparte. Por eso la suma de las listas no es el total de
 * ejercicios, y por eso `ejerciciosSinPatron` existe: core, gemelo, lumbares y
 * rotadores no entran en ningún patrón del protocolo, y un ejercicio sin
 * `muscleGroup` tampoco. Sin esa lista, esos ejercicios desaparecerían de la
 * pantalla sin dejar rastro.
 */
export function agruparEjerciciosPorPatron(
  perExercise: ExercisePerf[],
  exercises: Exercise[],
): { porPatron: Record<MovementPattern, ExercisePerf[]>; sinPatron: ExercisePerf[] } {
  const porId = new Map(exercises.map(e => [e.id, e]));
  const porPatron = {} as Record<MovementPattern, ExercisePerf[]>;
  for (const p of Object.keys(PATTERN_LABELS) as MovementPattern[]) porPatron[p] = [];
  const sinPatron: ExercisePerf[] = [];

  for (const ex of perExercise) {
    // El patrón lo decide el ejercicio (F17): un curl no es una tracción.
    const patrones = patronesDeEjercicio(porId.get(ex.exerciseId));
    if (patrones.length === 0) { sinPatron.push(ex); continue; }
    for (const p of patrones) porPatron[p].push(ex);
  }
  return { porPatron, sinPatron };
}

/**
 * Cuántos ejercicios de un patrón suben, bajan o se mantienen (18-11-2026).
 *
 * Sustituye al % agregado del patrón en su cabecera: cuando mezcla ejercicios
 * distintos, la media de sus RM no es de ninguno —en el banco «Empujes torso
 * −17,1 %» con sus dos ejercicios subiendo, porque entraba uno nuevo con menos
 * kilos—. Contar ejercicios no engaña. Mismo umbral que «lo que sube y lo que
 * baja» (`RUIDO_RM_PCT`); los que no tienen con qué compararse no cuentan.
 */
export function resumenDelPatron(
  ejercicios: readonly Pick<ExercisePerf, 'deltaOrmPct'>[],
  umbralPct: number = RUIDO_RM_PCT,
): { suben: number; bajan: number; seMantienen: number } {
  let suben = 0; let bajan = 0; let seMantienen = 0;
  for (const e of ejercicios) {
    if (e.deltaOrmPct == null) continue;
    if (e.deltaOrmPct >= umbralPct) suben++;
    else if (e.deltaOrmPct <= -umbralPct) bajan++;
    else seMantienen++;
  }
  return { suben, bajan, seMantienen };
}

export interface OpcionesMejoresYPeores {
  /** Cuántos devolver de cada lado. */
  n?: number;
  /** Series mínimas en la ventana para entrar en la lista. */
  minSeries?: number;
  /** Variación mínima en % para considerarla movimiento y no ruido. */
  umbralPct?: number;
}

/**
 * Los ejercicios que más suben y los que más bajan en 1RM estimado.
 *
 * Tres filtros, y los tres existen por el mismo motivo: esto se lee en voz alta
 * en un vídeo, así que un dato flojo cuesta la credibilidad de todo lo demás.
 *
 *  · `deltaOrmPct != null` — sin ventana de comparación no hay progresión que
 *    contar. Un ejercicio que se estrena no «sube un 100 %».
 *  · `minSeries` — dos series sueltas de un accesorio no son una tendencia.
 *  · `umbralPct` — por debajo del ruido de medida (`RUIDO_RM_PCT`, 3 %: lo que
 *    mueve una repetición más o menos) no es ni mejora ni caída. Antes era un
 *    2 % suelto y «va a menos» saltaba con una repetición de diferencia.
 */
export function mejoresYPeores(
  perExercise: ExercisePerf[],
  opciones: OpcionesMejoresYPeores = {},
): { suben: ExercisePerf[]; bajan: ExercisePerf[] } {
  const { n = 5, minSeries = 3, umbralPct = RUIDO_RM_PCT } = opciones;
  const elegibles = perExercise.filter(e =>
    e.deltaOrmPct != null && e.sets >= minSeries && e.bestOrm > 0);

  const suben = elegibles
    .filter(e => (e.deltaOrmPct as number) >= umbralPct)
    .sort((a, b) => (b.deltaOrmPct as number) - (a.deltaOrmPct as number))
    .slice(0, n);

  const bajan = elegibles
    .filter(e => (e.deltaOrmPct as number) <= -umbralPct)
    .sort((a, b) => (a.deltaOrmPct as number) - (b.deltaOrmPct as number))
    .slice(0, n);

  return { suben, bajan };
}

// ── Peso: esta semana contra la pasada ──────────────────────────────────────

export interface PesoVsSemanaPasada {
  /** Media de los pesos registrados esta semana. */
  estaSemana: number | null;
  semanaAnterior: number | null;
  /** estaSemana − semanaAnterior. Negativo = ha bajado. */
  deltaKg: number | null;
  registrosEstaSemana: number;
}

/**
 * Cuánto ha movido el peso en la ventana de la revisión contra la ventana
 * equivalente justo antes, comparando MEDIAS.
 *
 * Se comparan medias y no el último registro de cada ventana a propósito: el
 * peso diario oscila un kilo largo por hidratación y sal, así que coger un día
 * suelto de cada ventana mide sobre todo cuándo se pesó, no cómo va. Con dos
 * medias, un día raro pesa lo que le toca.
 *
 * Las fechas son las de `VentanaRevision` (`desde`/`hasta`), NO la semana de
 * calendario (lunes-domingo) de hoy: antes se comparaba contra el calendario y
 * la mayoría de atletas se pesan una vez por semana en un día que no cae en
 * ese tramo exacto, así que la burbuja salía casi siempre vacía aunque hubiera
 * un peso reciente a un par de días de la ventana real que se está mirando.
 * La ventana anterior es la misma duración, desplazada hacia atrás.
 *
 * `null` si falta cualquiera de las dos ventanas: sin las dos no hay
 * diferencia que dar, y enseñar un cero sería decir «no ha cambiado» cuando lo
 * que pasa es que no se sabe.
 */
export function pesoVsSemanaPasada(
  logs: BodyweightLog[],
  desde: string,
  hasta: string,
): PesoVsSemanaPasada {
  const dias = diasEntre(desde, hasta) + 1;
  const inicioAnterior = addDays(desde, -dias);
  const finAnterior = addDays(desde, -1);

  // Peso representativo de la ventana (mediana con 3+ pesajes, media con
  // menos): el mismo criterio que Cuerpo y los reportes (M4, 26-10-2026).
  const media = (desde: string, hasta: string): { media: number | null; n: number } => {
    const v = logs.filter(l => l.date >= desde && l.date <= hasta).map(l => l.weight);
    return v.length === 0
      ? { media: null, n: 0 }
      : { media: Math.round(pesoRepresentativo(v) * 10) / 10, n: v.length };
  };

  const esta = media(desde, hasta);
  const anterior = media(inicioAnterior, finAnterior);

  return {
    estaSemana: esta.media,
    semanaAnterior: anterior.media,
    deltaKg: esta.media != null && anterior.media != null
      ? Math.round((esta.media - anterior.media) * 10) / 10
      : null,
    registrosEstaSemana: esta.n,
  };
}
