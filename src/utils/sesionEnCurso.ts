/* ═══════════════════════════════════════════════════════════════════════════
   Sesión de entrenamiento en curso · borrador local

   `05-5` de la revisión pre-publicación. Las series marcadas durante el
   entrenamiento vivían SOLO en el `useState` de TrainingScreen, y la única
   escritura era «Terminar sesión». En un gimnasio, con la pantalla apagada
   entre series y 40 minutos de sesión, que iOS mate la app en segundo plano no
   es el caso raro: es el caso normal. Cuando pasaba, las 15 series no existían
   en ningún sitio.

   Se persiste en localStorage y no en Firestore a propósito, por el mismo
   criterio que el borrador del cuestionario: no hay concepto de sesión parcial
   en el modelo de datos (`createWorkoutLog` es una escritura única), y el caso
   real es seguir en el mismo teléfono, no empezar en el móvil y acabar en el
   portátil.

   Tres decisiones que evitan que el remedio sea peor que la enfermedad:

   1. **La clave lleva el email del atleta.** `03-5` ya documenta que la app
      arrastra ~50 claves `enforma_*` globales que sobreviven al cierre de
      sesión; no se añade una más. En un móvil compartido, la sesión de uno no
      puede aparecer dentro de la de otro.
   2. **El borrador se descarta si la rutina ha cambiado de forma.** Si el
      coach reordena o cambia el número de series entre que el atleta abre el
      player y vuelve, restaurar por índice colocaría los kilos de un ejercicio
      en otro. Ante la duda, se pierde el borrador, que es recuperable
      repitiendo la sesión; un registro corrupto no lo es.
   3. **Caduca a las 20 horas.** Una sesión no dura más de un día. Sin caducidad
      el borrador de un martes reaparecería el jueves como si fuera de hoy.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Una fila de la tabla del player. Se declara aquí, y no se importa de
 *  TrainingScreen, para que el módulo sea testeable sin montar la pantalla. */
export interface SerieBorrador {
  weight: string;
  repsDone: string;
  rir: string;
  done: boolean;
  /** Bajada o miniserie añadida tras una serie principal. */
  segmento?: boolean;
  segmentoDe?: number;
  /** Instante (ISO) en que se marcó como hecha. Ver `WorkoutSetLog.hechaEn`. */
  hechaEn?: string;
}

export interface SesionEnCurso {
  assignmentId: string;
  workoutId: string;
  playerSets: SerieBorrador[][];
  exerciseNoteInputs: string[];
  /** D3: por ejercicio, «otra máquina o recorrido». Opcional por
   *  compatibilidad con borradores guardados antes de que existiera. */
  referenciasNuevas?: boolean[];
  /** Por ejercicio, «la máquina no da más peso». */
  topesDeMaquina?: boolean[];
  /** D2: por ejercicio, qué paró la última serie (`null` = sin contestar; en
   *  JSON un hueco de array no puede ser `undefined`). */
  quePararon?: (string | null)[];
  /** D5: por ejercicio, molestia de 1 a 10 (`null` = sin contestar). */
  molestias?: (number | null)[];
  /** D4: «¿cómo llegas hoy?». */
  comoLlega?: string;
  /** La nota del 1 al 10 de esa misma pregunta (opcional: borradores de antes). */
  comoLlegaNota?: number;
  /** «Hoy entreno fuera de mi gimnasio» (utils/sesionFuera.ts). Ausente en los
   *  borradores de antes: ahí se decide como al abrir (semana fuera o no). */
  fuera?: boolean;
  workoutNoteInput: string;
  /** Por ejercicio, si se cambió por su sustituto (`null` = no). Ver
   *  utils/cambioDeEjercicio.ts. Ausente en borradores de antes. */
  cambios?: ({ de: string; a: string } | null)[];
  /** ISO. Sirve para caducar el borrador, no para mostrarlo. */
  guardadoEn: string;
  /** La forma PRESCRITA (series por ejercicio según la rutina, sin las
   *  bajadas/miniseries que el atleta añada a mano) en el momento de guardar.
   *  Se compara por separado de `playerSets.length` porque, desde que existen
   *  dropset/myoreps con filas añadidas en caliente, `playerSets` puede tener
   *  MÁS filas que la prescripción sin que eso signifique que el coach cambió
   *  la rutina — y menos filas si el coach sí la cambió, que es justo lo que
   *  este campo tiene que seguir detectando. Opcional por compatibilidad con
   *  borradores guardados antes de que existiera este campo. */
  formaPrescrita?: number[];
}

const PREFIJO = 'enforma_sesion_en_curso_v1';

/** 36 h (antes 20 h). Dani, 26-08: «si dejo el entreno a medias, que se quede
 *  guardado para poder terminarlo cuando sea» — el caso real es entrenar por
 *  la tarde, olvidarse de apuntar la última serie y acordarse al día
 *  siguiente. Con 20 h ese borrador ya no existía. Se puede alargar sin
 *  riesgo desde que la lista de rutinas marca el borrador de forma explícita
 *  («Sin terminar · N series» + botón «Continuar»): ya no es una restauración
 *  silenciosa que pueda confundirse con la sesión de hoy. */
const CADUCIDAD_MS = 36 * 60 * 60 * 1000;

function clave(athleteEmail: string, assignmentId: string): string {
  return `${PREFIJO}_${athleteEmail}_${assignmentId}`;
}

/** La «forma» de una rutina: cuántas series tiene cada ejercicio, en orden.
 *  Es lo que se compara para decidir si un borrador sigue siendo aplicable. */
/** Series PRINCIPALES por ejercicio. Las bajadas y miniseries no cuentan: unas
 *  las añade el atleta y otras llegan ya puestas (14-b), y ninguna dice si el
 *  coach cambió la rutina. Así un borrador de antes de 14-b sigue valiendo. */
export function formaDeSesion(playerSets: SerieBorrador[][]): number[] {
  return playerSets.map(ex => ex.filter(s => !s.segmento).length);
}

function mismaForma(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

export function guardarSesion(athleteEmail: string, sesion: SesionEnCurso): void {
  try {
    localStorage.setItem(clave(athleteEmail, sesion.assignmentId), JSON.stringify(sesion));
  } catch {
    // best-effort: en modo privado o con el almacenamiento lleno el player
    // sigue funcionando igual que antes, solo sin red de seguridad.
  }
}

/**
 * Devuelve el borrador solo si se puede aplicar con seguridad a la rutina que
 * se está abriendo ahora mismo. `formaActual` es la forma PRESCRITA de la
 * tabla recién prerrellenada (sin filas añadidas a mano); si no coincide con
 * la `formaPrescrita` que se guardó con el borrador, se borra y se devuelve
 * `null`. Un borrador sin `formaPrescrita` (guardado antes de que existiera
 * el campo) se compara contra `playerSets.length` como hacía siempre —
 * conservador, pero nunca menos seguro que antes.
 */
export function cargarSesion(
  athleteEmail: string,
  assignmentId: string,
  workoutId: string,
  formaActual: number[],
): SesionEnCurso | null {
  try {
    const raw = localStorage.getItem(clave(athleteEmail, assignmentId));
    if (!raw) return null;

    const sesion = JSON.parse(raw) as SesionEnCurso;

    const caducado = !sesion.guardadoEn || Date.now() - Date.parse(sesion.guardadoEn) > CADUCIDAD_MS;
    const otraRutina = sesion.workoutId !== workoutId;
    const formaGuardada = Array.isArray(sesion.formaPrescrita) ? sesion.formaPrescrita : formaDeSesion(sesion.playerSets);
    const cambióLaForma = !Array.isArray(sesion.playerSets) || !mismaForma(formaGuardada, formaActual);

    if (caducado || otraRutina || cambióLaForma) {
      borrarSesion(athleteEmail, assignmentId);
      return null;
    }
    return sesion;
  } catch {
    // JSON corrupto: se trata igual que no tener borrador.
    borrarSesion(athleteEmail, assignmentId);
    return null;
  }
}

export function borrarSesion(
  athleteEmail: string, assignmentId: string,
  /** `conservarInicio`: solo se tiran las series (el autoguardado con la tabla
   *  aún sin nada marcado). Antes se llevaba también el inicio que se acababa
   *  de guardar al abrir, así que al marcar la primera serie el borrador ya no
   *  tenía inicio y, al salir y volver, el cronómetro empezaba de cero (Dani,
   *  25-11). */
  opciones: { conservarInicio?: boolean } = {},
): void {
  try {
    localStorage.removeItem(clave(athleteEmail, assignmentId));
  } catch {
    // best-effort
  }
  // El inicio de la sesión vive en su propia clave (ver más abajo) y caduca
  // con las mismas reglas que el borrador — si el borrador se tira, el
  // instante de inicio no debe sobrevivirlo: la próxima apertura es, a todos
  // los efectos, una sesión nueva.
  if (!opciones.conservarInicio) borrarInicioSesion(athleteEmail, assignmentId);
}

/** ¿Tiene el borrador alguna serie marcada? Un borrador sin nada hecho no
 *  merece ni restaurarse ni avisar de nada. */
export function tieneSeriesHechas(sesion: SesionEnCurso): boolean {
  return sesion.playerSets.some(ex => ex.some(s => s.done));
}

/** Lo que se recupera al volver a abrir la sesión. */
export interface SesionRetomada {
  /** Epoch ms desde el que cuenta el cronómetro. */
  iniciadaEn: number;
  comoLlega?: string;
  comoLlegaNota?: number;
  /** Había series marcadas: se sigue donde se dejó. */
  retomada: boolean;
}

/**
 * Qué pasa al abrir una sesión (Dani, 25-11): si ya había empezado a
 * registrar —alguna serie marcada—, se sigue donde lo dejó: el cronómetro
 * desde que empezó y sin volver a preguntar «¿cómo llegas hoy?». Si solo
 * entró, contestó y salió, no cuenta nada: cronómetro de cero y se pregunta
 * otra vez (abrir por la mañana para mirar y entrenar por la tarde no suma
 * las horas de en medio).
 *
 * Sin inicio guardado (borradores de antes del arreglo, que lo perdían), el
 * cronómetro cuenta desde la primera serie marcada: mejor eso que de cero.
 */
export function retomarSesion(borrador: SesionEnCurso | null, inicioGuardado: number | null, ahora: number): SesionRetomada {
  if (!borrador || !tieneSeriesHechas(borrador)) return { iniciadaEn: ahora, retomada: false };
  const primeraSerie = Math.min(...borrador.playerSets.flat()
    .map(serie => (serie.done && serie.hechaEn ? Date.parse(serie.hechaEn) : NaN))
    .filter(ms => Number.isFinite(ms) && ms <= ahora));
  const iniciadaEn = inicioGuardado ?? (Number.isFinite(primeraSerie) ? primeraSerie : ahora);
  return {
    iniciadaEn,
    retomada: true,
    ...(borrador.comoLlega ? { comoLlega: borrador.comoLlega } : {}),
    ...(typeof borrador.comoLlegaNota === 'number' ? { comoLlegaNota: borrador.comoLlegaNota } : {}),
  };
}

/**
 * Series marcadas en el borrador de esta sesión, para que la LISTA de rutinas
 * pueda decir «Sin terminar · 8 series» sin abrir el player. Devuelve 0 si no
 * hay borrador, si caducó o si no hay ninguna serie hecha.
 *
 * A diferencia de `cargarSesion`, aquí NO se valida la forma de la rutina ni
 * se borra nada: esto es solo un vistazo para pintar la lista, y una lectura
 * de lista jamás debe tener el efecto de tirar el borrador del atleta. Si la
 * rutina cambió de forma, `cargarSesion` ya lo descartará al abrir.
 */
export function seriesHechasEnBorrador(athleteEmail: string, assignmentId: string): number {
  try {
    const raw = localStorage.getItem(clave(athleteEmail, assignmentId));
    if (!raw) return 0;
    const sesion = JSON.parse(raw) as SesionEnCurso;
    if (!sesion.guardadoEn || Date.now() - Date.parse(sesion.guardadoEn) > CADUCIDAD_MS) return 0;
    if (!Array.isArray(sesion.playerSets)) return 0;
    return sesion.playerSets.reduce((n, ex) => n + ex.filter(s => s.done).length, 0);
  } catch {
    return 0;
  }
}

/**
 * Barre los borradores de este atleta que ya han caducado. Se llama al montar
 * la pantalla: sin esto, cada sesión abierta y nunca terminada dejaría una
 * clave para siempre.
 */
export function limpiarSesionesCaducadas(athleteEmail: string): void {
  try {
    const prefijo = `${PREFIJO}_${athleteEmail}_`;
    const prefijoDescanso = `${PREFIJO_DESCANSO}_${athleteEmail}_`;
    const prefijoInicio = `${PREFIJO_INICIO}_${athleteEmail}_`;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      // El descanso caduca por su cuenta y mucho antes (20 min): se barre
      // aquí igual, o cada sesión abierta dejaría también su clave suelta.
      if (k?.startsWith(prefijoDescanso)) {
        try {
          const d = JSON.parse(localStorage.getItem(k) || '') as DescansoEnCurso;
          if (typeof d?.restEndsAt !== 'number' || Date.now() - d.restEndsAt > CADUCIDAD_DESCANSO_MS) {
            localStorage.removeItem(k);
          }
        } catch {
          localStorage.removeItem(k);
        }
        continue;
      }
      // El inicio de sesión caduca con la misma regla de 36 h que el
      // borrador (mismo `CADUCIDAD_MS`): sin este barrido, una sesión abierta
      // y nunca terminada dejaría también ESTA clave para siempre.
      if (k?.startsWith(prefijoInicio)) {
        try {
          const ini = JSON.parse(localStorage.getItem(k) || '') as InicioSesionEnCurso;
          if (typeof ini?.iniciadaEn !== 'number' || Date.now() - ini.iniciadaEn > CADUCIDAD_MS) {
            localStorage.removeItem(k);
          }
        } catch {
          localStorage.removeItem(k);
        }
        continue;
      }
      if (!k?.startsWith(prefijo)) continue;
      try {
        const sesion = JSON.parse(localStorage.getItem(k) || '') as SesionEnCurso;
        if (!sesion.guardadoEn || Date.now() - Date.parse(sesion.guardadoEn) > CADUCIDAD_MS) {
          localStorage.removeItem(k);
        }
      } catch {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // best-effort
  }
}

/* ───────────────────────────────────────────────────────────────────────────
   Descanso en curso · su propia clave

   Handoff de notificaciones (03-09): «al restaurar la app (cold start
   incluido) se recalcula desde `restEndsAt` guardado en la sesión».

   Va en una clave HERMANA y no dentro de `SesionEnCurso` a propósito: el
   borrador de series se descarta entero si el coach cambió la forma de la
   rutina, y perder el descanso por eso sería absurdo. Además el descanso lo
   escribe el player varias veces por serie y las series las escribe
   TrainingScreen — mezclarlos obligaría a subir el estado del cronómetro dos
   componentes para nada.

   Se guarda el INSTANTE de fin, nunca segundos restantes: es lo único que
   sobrevive a que el móvil pase la noche apagado sin mentir al volver.
   ─────────────────────────────────────────────────────────────────────────── */

export interface DescansoEnCurso {
  /** Epoch ms del fin. Puede estar en el pasado: eso es «a por la serie N». */
  restEndsAt: number;
  /** Segundos prescritos, para la barra y el «DE 2:00». */
  restTotalSeconds: number;
  exerciseName: string;
  exIdx: number;
  setIdx: number;
}

const PREFIJO_DESCANSO = 'enforma_descanso_en_curso_v1';

/** Un descanso más viejo que esto es de otra sesión, no del hueco entre dos
 *  series. Coincide con el cierre automático de la actividad en vivo (§3.4:
 *  «a los 20 min sin registrar nada la actividad se cierra»). */
const CADUCIDAD_DESCANSO_MS = 20 * 60 * 1000;

function claveDescanso(athleteEmail: string, assignmentId: string): string {
  return `${PREFIJO_DESCANSO}_${athleteEmail}_${assignmentId}`;
}

export function guardarDescanso(athleteEmail: string, assignmentId: string, d: DescansoEnCurso): void {
  try {
    localStorage.setItem(claveDescanso(athleteEmail, assignmentId), JSON.stringify(d));
  } catch { /* best-effort, igual que el borrador de series */ }
}

export function cargarDescanso(athleteEmail: string, assignmentId: string): DescansoEnCurso | null {
  try {
    const raw = localStorage.getItem(claveDescanso(athleteEmail, assignmentId));
    if (!raw) return null;
    const d = JSON.parse(raw) as DescansoEnCurso;
    if (typeof d?.restEndsAt !== 'number') return null;
    // Caduca por cuánto hace que TERMINÓ, no por cuándo se guardó: un
    // descanso recién acabado sigue siendo el estado «a por la serie N».
    if (Date.now() - d.restEndsAt > CADUCIDAD_DESCANSO_MS) {
      borrarDescanso(athleteEmail, assignmentId);
      return null;
    }
    return d;
  } catch {
    borrarDescanso(athleteEmail, assignmentId);
    return null;
  }
}

export function borrarDescanso(athleteEmail: string, assignmentId: string): void {
  try { localStorage.removeItem(claveDescanso(athleteEmail, assignmentId)); } catch { /* best-effort */ }
}

/* ───────────────────────────────────────────────────────────────────────────
   Inicio de sesión en curso · su propia clave

   Cronómetro general de la sesión (cabecera del player, junto al contador de
   series): empieza a contar al ABRIR el player por primera vez y no se
   reinicia al salir y volver a entrar en la misma sesión. El instante de
   inicio tiene que sobrevivir a que iOS mate la app igual que el descanso, así
   que se persiste en cuanto se abre el player — NO cuando hay trabajo que
   guardar, que es la condición que gobierna `guardarSesion` (el autoguardado
   de arriba no escribe nada hasta que hay una serie marcada o una nota
   escrita, y para entonces ya habrían pasado minutos reales de sesión).

   Va en una clave HERMANA, igual que `DescansoEnCurso`, y no dentro de
   `SesionEnCurso`: así puede escribirse desde el primer render del player sin
   esperar a que exista nada que valga la pena guardar en el borrador de
   series.
   ─────────────────────────────────────────────────────────────────────────── */

export interface InicioSesionEnCurso {
  /** Epoch ms del instante en que se abrió esta sesión por primera vez. */
  iniciadaEn: number;
}

const PREFIJO_INICIO = 'enforma_sesion_inicio_v1';

function claveInicio(athleteEmail: string, assignmentId: string): string {
  return `${PREFIJO_INICIO}_${athleteEmail}_${assignmentId}`;
}

export function guardarInicioSesion(athleteEmail: string, assignmentId: string, iniciadaEn: number): void {
  try {
    localStorage.setItem(claveInicio(athleteEmail, assignmentId), JSON.stringify({ iniciadaEn }));
  } catch { /* best-effort, igual que el resto de este fichero */ }
}

/** Devuelve el instante de inicio guardado, o `null` si no hay ninguno o ya
 *  caducó (misma ventana de 36 h que el borrador: `CADUCIDAD_MS`). Quien
 *  llama a esto y recibe `null` debe tratarlo como "sesión nueva" y guardar
 *  un inicio fresco con `guardarInicioSesion`. */
export function cargarInicioSesion(athleteEmail: string, assignmentId: string): number | null {
  try {
    const raw = localStorage.getItem(claveInicio(athleteEmail, assignmentId));
    if (!raw) return null;
    const ini = JSON.parse(raw) as InicioSesionEnCurso;
    if (typeof ini?.iniciadaEn !== 'number') return null;
    if (Date.now() - ini.iniciadaEn > CADUCIDAD_MS) {
      borrarInicioSesion(athleteEmail, assignmentId);
      return null;
    }
    return ini.iniciadaEn;
  } catch {
    borrarInicioSesion(athleteEmail, assignmentId);
    return null;
  }
}

export function borrarInicioSesion(athleteEmail: string, assignmentId: string): void {
  try { localStorage.removeItem(claveInicio(athleteEmail, assignmentId)); } catch { /* best-effort */ }
}
