import type { AceptacionesLegales } from './legal/aceptacion.js';
import type { DietaryRestrictionCode } from './utils/dietaryRestrictions.js';
import type { ObjetivoCorporalTipo } from './utils/verificacionObjetivo.js';
import type { CaprichoDelAtleta } from './utils/caprichos.js';
import type { ArranqueGuardado } from './utils/arranqueDeGustos.js';

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────

export type NotificationType =
  | 'checkin_submitted'
  | 'questionnaire_submitted'
  | 'nutrition_phase_change'
  | 'plan_expiring'
  | 'checkin_late'
  | 'report_sent'
  | 'weekly_challenge_new'
  | 'weekly_challenge_won'
  | 'plan_phase_change'
  | 'level_up'
  | 'hrtest_pending'
  | 'hrtest_approved'
  | 'academy_access_granted'
  | 'lesson_completed'
  // Nota que el coach deja sobre un DÍA concreto desde el calendario del
  // roadmap (ver `CoachDayNote`). Solo se manda si el coach marca "avisarle":
  // la nota se ve sola en el Inicio del atleta ese día, la notificación es
  // para cuando quiere que se entere ya.
  | 'coach_day_note'
  // El coach ha contestado a una nota que el atleta dejó en un entreno (28-10-2026).
  | 'note_reply'
  // Recordatorio que el COACH se puso a sí mismo sobre un paso del montaje o
  // una tarea suelta (`CoachClientTask.dueDate`). No hay servidor que lo
  // dispare: se crea al abrir la consola de clientes y ver que la fecha ya
  // pasó, con clave deduplicada por fecha de vencimiento para que no aparezca
  // uno nuevo cada día que no se le haga caso.
  | 'coach_task_due'
  // Menú semanal generado solo al empezar una semana en la que la dieta del
  // atleta cambia (periodización). Llega como borrador: el coach lo publica.
  | 'menu_draft_ready'
  // Cuestionarios (paquete oficial, 27-10): recordatorio al atleta cuando se
  // abre su revisión y 24 h antes de que caduque (los crea el latido diario).
  | 'revision_recordatorio'
  // Aviso al coach EN EL MOMENTO de enviar una revisión con una molestia o un
  // 5 de agujetas: no espera a su día de revisión.
  | 'revision_alerta'
  // El coach ha contestado la revisión del atleta (texto, audio o vídeo).
  | 'revision_respondida'
  // Al atleta se le abre un cuestionario fuera del día de su revisión: un
  // «Mandar ahora» del coach, una fecha movida o un hito que cae otro día
  // (18-11-2026). Ver `avisoDeCuestionarioNuevo` en utils/recordatoriosRevision.ts.
  | 'cuestionario_nuevo'
  // Un mensaje del coach en su canal (29-10): cambio explicado, acuse de un
  // problema, hito, línea suelta. Ver `MensajeCoach`.
  | 'coach_mensaje'
  // Al coach: un atleta ha cambiado el mismo ejercicio por su sustituto varias
  // veces en pocas semanas (08-12-2026). Ver utils/cambioDeEjercicio.ts.
  | 'cambio_ejercicio_repetido'
  // Lo que Dani le pide en la revisión (14-12-2026): al dejárselo, y la mañana
  // del día que vence (api/recordatorio-tareas.ts).
  | 'tarea_revision';

export interface AppNotification {
  id: string;                   // deterministic dedup key
  recipientEmail: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;               // tab to navigate to on click
  createdAt: string;           // ISO string
  read: boolean;
  /** Lo que el aviso deja LEER entero en la campana (23-12-2026): las
   *  correcciones de un ejercicio o lo que pide Dani, una por línea. `body`
   *  sigue siendo el resumen de una línea (push y binarios ya instalados). */
  detalle?: string[];
}

// ─── COACH REPORTS ────────────────────────────────────────────────────────────
// Persistent, coach-authored performance/nutrition report the athlete keeps and
// can revisit. The coach reviews an auto-generated draft, edits the message and
// decides which sections are shown, then sends. The numeric `data` of each
// section is a SNAPSHOT taken at generation time, so the history never changes
// retroactively; the coach only curates title/intro/section visibility/notes.

export type CoachReportKind = 'entrenamiento' | 'nutricion' | 'combinado';

export interface CoachReportSection {
  id: string;            // 'tonnage' | 'per-exercise' | 'muscle-progression' | 'nutrition' | 'micros'
  title: string;
  included: boolean;     // coach toggles whether this section is shown to the athlete
  data: unknown;         // structured payload, snapshotted at generation time
  coachNote?: string;    // optional per-section note from the coach
}

export interface CoachReport {
  id: string;
  athleteId: string;     // email
  coachId: string;
  kind: CoachReportKind;
  periodStart: string;   // YYYY-MM-DD
  periodEnd: string;
  createdAt: string;     // ISO
  updatedAt: string;     // ISO
  status: 'draft' | 'sent';
  sentAt?: string;       // ISO, set when status flips to 'sent'
  title: string;         // editable
  intro: string;         // editable free-text message from the coach
  sections: CoachReportSection[];
}

// ─────────────────────────────────────────────────────────────────────────────

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  role: 'client' | 'coach';
  avatarUrl: string;
  /**
   * Cuántos peldaños de su escalera de niveles (Road map) lleva alcanzados.
   * Lo escribe `AthleteRoadmapScreen` al detectar uno nuevo, y solo lo lee la
   * regla de desbloqueo «Nivel mínimo» de la Academia.
   *
   * Antes era un contador de XP (ver `xp`, ya retirado): subía viendo
   * lecciones, no lo leía nadie salvo una tarjeta decorativa, y sus dos
   * escritores no coincidían en cuántos puntos vale un nivel.
   */
  level: number;
  /** Umbrales de aviso de la carga aguda/crónica (CDG) de ESTE atleta. Ausente = 0,8 – 1,6.
   *  `limitesArticulares` (X1, 17-11-2026): estrés articular semanal máximo de
   *  este atleta por articulación (clave = nombre de la articulación en el
   *  motor CDG, p. ej. «Hombro Articular»). Va aquí dentro, junto a sus otros
   *  umbrales, para guardarse por el mismo camino (Seguimiento › «Guardar para
   *  este atleta»). Ausente, o sin una articulación = sin límite en ella. */
  cdgUmbralesCarga?: { inferior: number; superior: number; limitesArticulares?: Partial<Record<string, number>> };
  currentStreak: number;
  maxStreak: number;
  initialWeight: number;
  targetWeight: number;
  actualWeight: number;
  planStartDate?: string;       // ISO YYYY-MM-DD set by coach
  planDurationMonths?: 3 | 6 | 12;
  // Personal reorder of ProfileScreen's content blocks — block ids not present here
  // fall back to the default order (see ProfileScreen.tsx DEFAULT_BLOCK_ORDER).
  dashboardOrder?: string[];
  // Cached result of computeSetupChecklist, refreshed whenever the coach opens
  // the Setup tab — lets the clients grid show a % without recomputing per card.
  setupSummary?: { pct: number; attention: number; updatedAt: string };
  // ISO timestamp of first profile creation. Missing on profiles created before
  // this field existed — treat as undefined (no daysSinceJoin drip gating) rather
  // than backfilling, since the real join date is unrecoverable for those.
  createdAt?: string;

  /** Prueba del consentimiento: qué documentos legales aceptó, en qué versión y
   *  cuándo (art. 7.1 RGPD — hay que poder demostrarlo). Vive aquí y no en el
   *  onboarding porque el muro se enseña ANTES del alta. La lógica y el porqué,
   *  en `src/legal/aceptacion.ts`. */
  legal?: AceptacionesLegales;

  // ── Campos CRM (2026-08-01) ───────────────────────────────────────────────
  // Todos opcionales: un perfil sin ellos es exactamente lo que era antes, y
  // ninguna pantalla existente los lee. El CRM extiende este documento en vez
  // de crear una colección `clientes` paralela.
  //
  // OJO con las reglas: `dni`, `direccion` y `telefono` son datos del propio
  // atleta y puede editarlos; `estadoCrm` NO — está en la lista de campos
  // bloqueados del `allow update` de user_profiles, junto a planStartDate/role,
  // porque es una decisión comercial del coach. Sin eso, un cliente se
  // reactivaría solo desde la consola del navegador.
  dni?: string;                                  // normalizado: mayúsculas, sin guiones ni espacios
  direccion?: string;
  telefono?: { prefijo: string; numero: string }; // prefijo con '+' («+34»)
  estadoCrm?: EstadoCrm;                          // ausente ⇒ se trata como 'activo'
  /** Alta (29-12-2026): nombre, apellidos y mote por separado. `displayName`
   *  sigue siendo «Nombre Apellidos» (listas, CRM); para dirigirse a la persona
   *  se usa `nombreDeTrato` (utils/nombreDeTrato.ts), que prefiere el mote.
   *  Ausentes en los perfiles anteriores. Datos suyos: no están bloqueados. */
  nombrePila?: string;
  apellidos?: string;
  apodo?: string;

  /** Día de la semana en que el coach revisa a este atleta (0=dom…6=sáb).
   *  Ausente = lunes (1), la regla de siempre: la revisión se le abre el
   *  viernes y caduca el martes. Se abre 3 días antes y caduca el día después
   *  (ver `diasDelCiclo` en utils/questionnaireSchedule.ts). Lo elige el
   *  coach: bloqueado en las reglas para el atleta. */
  diaRevision?: number;
  /** Inicio › «Lo último de Dani»: cuando no hay mensajes, avisar de que la
   *  revisión está abierta los dos primeros días de la ventana (30-10, Dani:
   *  apagado por defecto, se activa por atleta; que lo vea un par de veces). */
  avisoRevisionEnInicio?: boolean;
  /** Vacaciones o pausa (YYYY-MM-DD, ambos inclusive): los ciclos que se abren
   *  dentro no se piden ni cuentan como no respondidos. */
  pausaRevisiones?: { desde: string; hasta: string };

  // ── Bienvenida guiada / tutorial (F3.12, Fase 3) ──────────────────────────
  // Dato del propio atleta (su progreso viendo el tour), no una decisión
  // comercial del coach — por eso NO está en la lista bloqueada del `allow
  // update` de arriba: el atleta puede escribirlo sin pasar por el coach.
  tutorial?: {
    completado: boolean;
    pasoAlcanzado: number;    // índice del último paso visto, para reanudar si se cierra la app
    ejemplosVistos: string[]; // ids de paso cuyo aviso "EJEMPLO" ya no debe repetirse
    completadoEn?: string;    // ISO
  };
  /** Paseo por la app (features/paseo, 02-12-2026): capítulos que el atleta ha
   *  terminado y cuándo los terminó todos. Dato suyo, como `tutorial` (el tour
   *  antiguo, apagado): tampoco está en la lista bloqueada de user_profiles. */
  paseo?: { capitulos: string[]; terminadoEn?: string };
  /** Id de la última novedad («Qué hay de nuevo», data/novedades.ts) que el
   *  atleta ha cerrado. Dato suyo, como `tutorial`: tampoco está en la lista
   *  bloqueada de user_profiles. */
  novedadesVistas?: string;
  /** Avisos de «solo N veces» (guía de intercambios, coachmarks): id → veces
   *  vistas, 999 = cerrado a mano. Dato suyo, como `tutorial`. Ver
   *  utils/avisosVistos.ts. */
  avisosVistos?: Record<string, number>;
  checklistInicial?: {
    primeraSesion: boolean;
    cincoIngestas: boolean;
    leccionRir: boolean;
  };

  // ── Preferencias de notificaciones (F3.13e) ────────────────────────────────
  // Silencia un tipo en la campanita (NotificationBell) — NO evita que se
  // escriba en Firestore (createNotificationDeduped no lee esto: hacerlo
  // añadiría una lectura extra en cada notificación de la app entera, atleta
  // incluido). Ausente o `true` ⇒ activada; solo `false` la silencia.
  notificationPrefs?: Partial<Record<NotificationType, boolean>>;

  // ── Churn + atribución (2026-08-02) ────────────────────────────────────────
  // Sin fechaBaja/motivoBaja, marcar a alguien de baja pierde para siempre
  // CUÁNDO y POR QUÉ — y el churn (KPI real del negocio, objetivo <10%) queda
  // incalculable hacia atrás. Se capturan juntos, en el mismo momento en que
  // se cambia estadoCrm a 'baja' — nunca por separado, para que no pueda haber
  // una baja sin motivo registrado.
  fechaBaja?: string;               // ISO 'YYYY-MM-DD', el día en que estadoCrm pasó a 'baja'
  motivoBaja?: MotivoBaja;
  motivoBajaDetalle?: string;       // texto libre — obligatorio en la UI si motivoBaja === 'otro'
  // Canal de captación. Ya existía en CrmContacto (gente sin cuenta); aquí se
  // espeja para que TODOS los clientes tengan atribución, no solo los
  // importados — sin esto, el CAC por canal es incalculable para cualquiera
  // que ya tenga cuenta en la app.
  origen?: string;                  // 'instagram' | 'referido' | 'ads' | ... (mismo campo libre que CrmContacto.origen)

  // ── Archivado del CRM (2026-09-03) ─────────────────────────────────────────
  // Baja LÓGICA de la vista del coach, no del negocio: un archivado desaparece
  // de las listas, de los contadores y de los selectores del CRM hasta que se
  // desarchiva. No es lo mismo que `estadoCrm: 'baja'` — una baja sigue siendo
  // un hecho comercial que cuenta para el churn y hay que poder consultar;
  // archivar es «quítamelo de delante». Lo escribe SOLO el coach (está en la
  // lista de campos bloqueados del `allow update` del atleta, junto a
  // estadoCrm/fechaBaja), porque si no, un cliente podría desarchivarse solo.
  archivadoCrm?: boolean;

  // ── Borrado de cuenta (2026-07-23) ─────────────────────────────────────────
  // api/delete-account.ts ANONIMIZA en vez de borrar (a propósito: el cuadro de
  // mandos sigue contando altas/bajas sobre estos documentos), y ya escribe
  // estos dos campos en Firestore — pero el tipo no los tenía, así que nadie en
  // src/ los leía y el perfil `borrado_…@anonimo.local` seguía apareciendo en
  // todas las listas de atletas. Ver src/utils/atletas.ts.
  anonimizado?: boolean;
  anonimizadoEn?: string; // ISO

  /** Señales de acompañamiento que calcula el latido diario (28-10-2026).
   *  Las escribe SOLO el servidor con el Admin SDK (está en la lista bloqueada
   *  del `allow update` de user_profiles); la bandeja del coach las lee sin
   *  pagar el historial de cada atleta. Ver utils/senalesDelAtleta.ts. */
  senales?: SenalesDelAtleta;

  // ── Publicación del plan (T7.b, 2026-08-18) ────────────────────────────────
  // Antes la puerta de la sala de espera era `hasPlan` (asignaciones > 0), una
  // deducción: en cuanto el coach asignaba un mesociclo, el atleta veía su
  // plan sin que Dani hubiera decidido el momento. `hasPlan` sigue existiendo
  // como señal separada — es lo que decide si el botón "Mostrar el plan al
  // atleta" puede pulsarse, y lo que arranca el tour — pero lo que abre la
  // sala de espera ahora es esto, una decisión explícita del coach.
  planPublishedAt?: string; // ISO, el día en que el coach le mostró su primer plan
  /** Día (YYYY-MM-DD) en que el coach se compromete a tener el plan (29-10):
   *  la sala de espera cuenta hacia esa fecha en vez de contar los días que
   *  lleva esperando. Lo decide el coach; bloqueado al atleta en las reglas. */
  planPrometidoPara?: string;

  // ISO timestamp de la última vez que el atleta abrió la app (escrito por su
  // propio cliente en cada arranque de sesión, ver App.tsx loadUserSession).
  // Solo para mostrarlo en la tarjeta del coach — no gatea nada.
  lastLoginAt?: string;
}

/**
 * Lo que la bandeja del día necesita saber de un atleta sin leer sus logs:
 * cuándo registró algo por última vez, cuántas sesiones ha perdido en dos
 * semanas y cuándo contestó la última revisión. Lo calcula el latido cada
 * noche (api/latido-diario.ts) con los datos que ya lee para lo demás.
 */
export interface SenalesDelAtleta {
  /** Día (YYYY-MM-DD, zona del coach) en que se calcularon. */
  calculadoEn: string;
  /** Último día con algo registrado: entreno, peso, pasos, comida o cuestionario. */
  ultimoRegistro: string | null;
  /** Días distintos con registro en los últimos 14. */
  registros14d: number;
  /** Sesiones dadas por perdidas en los últimos 14 días. */
  perdidas14d: number;
  /** Última respuesta a un cuestionario (día). */
  ultimaRespuesta: string | null;
  tieneCuestionarios: boolean;
}

/** Constancia de que el coach escribió a un atleta fuera de la app (WhatsApp)
 *  por una señal de la bandeja. Ver src/db/contactos.ts. */
export interface Contacto {
  id: string;             // `${email}_${fecha}_${motivo}`
  athleteId: string;      // email en minúsculas
  fecha: string;          // YYYY-MM-DD
  motivo: string;         // MotivoContacto (utils/plantillasWhatsApp.ts)
  canal: 'whatsapp';
  createdAt: string;      // ISO
}

// ─── MENSAJES DEL COACH (29-10-2026) ─────────────────────────────────────────
// El único canal por el que el atleta lee algo «de Dani» que no sea la
// respuesta a su revisión: un cambio explicado, el acuse de un problema, un
// hito, la bienvenida, una línea suelta. Es la misma pieza que el diseño del
// autopiloto (§6): lo que decida la máquina llega aquí como BORRADOR y solo
// se enseña cuando Dani lo firma (`estado: 'aprobado'`). Lo que no está
// firmado no existe para el atleta (firestore.rules).

export type TipoMensajeCoach =
  | 'cambio'        // «He bajado la dieta a 2.600 kcal: …»
  | 'problema'      // acuse de una molestia o un texto libre, con estado
  | 'hito'          // primer mes, récord, peso objetivo a la vista
  | 'implantacion'  // bienvenida, «he leído tu alta»
  | 'libre';        // lo que Dani quiera decirle

export type EstadoProblema = 'recibido' | 'en_curso' | 'hecho';

export interface MensajeCoach {
  id: string;
  athleteId: string;        // email
  tipo: TipoMensajeCoach;
  texto: string;
  /** El porqué, en una frase, cuando es un cambio. */
  porque?: string;
  /** Solo `aprobado` llega al atleta. `borrador` lo deja la máquina (latido,
   *  asistente) o el propio coach para terminarlo luego. */
  /** 'descartado' (30-10): un borrador que Dani no quiso firmar. Se guarda
   *  para que el latido no lo vuelva a proponer; el atleta nunca lo ve. */
  estado: 'borrador' | 'aprobado' | 'descartado';
  autor: 'coach' | 'asistente' | 'latido' | 'app';
  /** Día al que pertenece (YYYY-MM-DD): ordena la tarjeta del atleta. */
  fecha: string;
  creadoEn: string;         // ISO
  firmadoEn?: string;       // ISO, cuando pasa a aprobado
  mediaUrl?: string;
  mediaKind?: 'audio' | 'video';
  /** De dónde salió: un cambio de `cambiosAtleta`, una respuesta de cuestionario… */
  origen?: { coleccion: string; id: string };
  /** Solo en `tipo: 'problema'`. */
  problema?: { estado: EstadoProblema; actualizadoEn: string; detalle?: string };
}

// Estado comercial del cliente. Deliberadamente separado de `role`, que es un
// permiso de la app ('client' | 'coach'), no una situación de negocio.
//
// 'lead' y 'llamada_agendada' son las dos etapas previas a ser cliente —
// preventa. En la práctica solo se usan en `CrmContacto` (gente sin cuenta
// todavía): un `UserProfile` ya implica que la persona se registró en la app,
// así que nunca debería tener estos dos valores, pero el tipo es el mismo en
// ambos sitios para no duplicarlo — la UI es quien restringe qué opciones
// ofrece según de dónde viene el cliente.
export type EstadoCrm = 'lead' | 'llamada_agendada' | 'activo' | 'pausado' | 'baja';

export type MotivoBaja =
  | 'precio'
  | 'resultados'
  | 'tiempo_disponibilidad'
  | 'insatisfaccion'
  | 'lesion_salud'
  | 'otro';

export interface WeightCheckIn {
  id: string;
  userId: string;
  email: string;
  timestamp: Date;
  dateStr: string; // "12 Oct" or standard format
  weight: number;
  mood: string; // 😩, 😴, 😐, 😊, 🔥
  adherence: 'Sí' | 'Parcial' | 'No';
  notes: string;
  coachFeedback?: string; // written by coach
  approved?: boolean;
  approvedAt?: Date;
}

export type FoodCategory = 'HC' | 'PROT' | 'GRASA' | 'MIX_HC' | 'MIX_GRASA';
export type DietMode = 'OMNIVORO' | 'VEGANO' | 'SIN_PESAR';

/** Calorías y gramos de proteína, hidratos y grasa. La unidad de toda la
 *  nutrición desde 10-2026 (adiós a los intercambios). Ver utils/macros.ts;
 *  los datos viejos en intercambios se leen con utils/macrosLegado.ts. */
export interface Macros {
  kcal: number;
  p: number;
  hc: number;
  g: number;
}

export interface MealItem {
  id: string;
  mode: DietMode;
  category: FoodCategory;
  label: string; // texto completo "1 intercambio = ..."
  /** Lo que ponía la etiqueta del producto, por 100 g.
   *
   *  Solo lo traen los alimentos creados con la calculadora
   *  (`utils/alimentoDesdeMacros.ts`); los 310 del sistema no, porque sus
   *  porciones vienen del criterio de Dani y no de una cuenta. Se guarda para
   *  poder reabrir el alimento y corregir un dato sin volver a teclearlo todo. */
  porCien?: MacrosDeEtiqueta;
  /** Gramos de producto que son un intercambio. Redundante con el número que
   *  va dentro de `label` —que es de donde lo lee toda la app— y guardado
   *  aparte solo para la ficha de edición. */
  gramosPorIntercambio?: number;
  /** Alimento del banco PERSONAL de un atleta, no del banco común. Lo pone
   *  `getAlimentosPersonales` al mezclarlos; no se guarda en Firestore. */
  personal?: boolean;
  /** Código de barras (EAN/UPC) con el que se creó desde la etiqueta de un
   *  producto. El escáner busca primero entre los alimentos propios por este
   *  campo, antes que en Open Food Facts. */
  codigo?: string;
}

/** Información nutricional de una etiqueta, por 100 g o 100 ml de producto. */
export interface MacrosDeEtiqueta {
  kcal: number;
  hc: number;
  prot: number;
  grasa: number;
}

/** El banco propio de un atleta: los alimentos que se ha añadido él.
 *
 *  Un documento por atleta (docId = su email) con la lista dentro, en vez de
 *  un documento por alimento: son pocos, se leen SIEMPRE todos juntos al abrir
 *  el buscador, y así es una lectura en vez de N. Los ve el propio atleta y el
 *  coach; nunca entran en el banco común (`foodItems`), que es de todos. */
export interface BancoPersonal {
  ownerEmail: string;
  foods: MealItem[];
  actualizadoEn?: string;
}

export interface AthleteNutritionConfig {
  athleteId: string; // email
  /** Lo que el atleta acepta de «Dani te recomienda» (12-2026): nivel por
   *  recomendación, o «no». Ver utils/recomendacionesDeDani.ts. */
  recomendaciones?: Partial<Record<string, 'no' | 'empezar' | 'objetivo'>>;
  enabledModes: DietMode[];
  stepGoal?: number;      // daily step target set by the coach
  kcalPerStep?: number;   // configurable conversion rate; falls back to DEFAULT_KCAL_PER_STEP when unset
  vegServingsPerDay?: number; // assumed daily vegetable servings for the micronutrient estimate (veg are "libre" in the exchange system, so uncounted)
  vegTypes?: string[];    // ids from data/micronutrients VEGETABLES — the athlete's usual vegetables; empty/unset = generic mixed-veg profile
  /** Ración propia por alimento (28-10-2026): «mi rebanada de pan son 37,6 g».
   *  Clave = la misma que usa el historial de lo comido (id del banco, `cat:…`
   *  del catálogo, `off:…` de un producto); valor en gramos. Manda sobre la
   *  ración del producto y sobre lo de la última vez. */
  racionesPropias?: Record<string, number>;
  // AI dashboard "share with athlete" — private by default, only set when the coach shares a snapshot
  sharedReportSnapshot?: { generatedAt: string; summary: string; flags: string[] };
  menuVariety?: number; // 1 (repetitive/monotone) - 5 (max variety); athlete-adjustable override of OnboardingData.menuVariety
  batchCookingPreferred?: boolean; // athlete prefers cooking the whole week at once; pre-fills the coach's batch toggle
  preferredDishTypes?: string[]; // DishType ids the athlete wants to see more of (see utils/dishTypes)
  excludedDishTypes?: string[];  // DishType ids the athlete never wants in the menu
  /** Cuándo el atleta tiene más hambre — alimenta el reparto automático de
   *  intercambios por comida (utils/mealDistribution.ts). Sin valor = reparto
   *  uniforme (comportamiento histórico). */
  hungerProfile?: HungerProfile;
  /** Franja (escala 1-5, ver DietMeal.slot) de la ingesta pegada al entreno,
   *  para cuando ninguna comida de la dieta trae `aroundTraining` explícito. */
  trainingSlot?: number;
  /* ── Respuestas de la ficha de iniciación que el atleta puede corregir ──────
     Se preguntan una vez al darse de alta y luego quedaban congeladas para
     siempre: quien decía cocinar 15 minutos porque estaba de mudanza se
     quedaba con menús de 15 minutos un año después. Todas siguen el mismo
     patrón que `menuVariety`: aquí vive lo que el atleta cambie, y
     `OnboardingData` es el valor de partida cuando esto no tiene nada. */
  dietType?: DietType;
  cookingMaxTime?: number;    // minutos
  quiereRapidas?: boolean;    // ver OnboardingData.quiereRapidas
  mealCount?: number;         // 3 | 4 | 5 | 6 (ver CONTEOS_COMIDAS)
  /** Reparto de las kcal por comida que había hasta 10-2026. Ya no se usa
   *  (solo cuenta el total del día); puede venir en datos guardados. */
  repartoKcalPct?: number[];
}

export type HungerProfile = 'manana' | 'equilibrado' | 'noche';

export interface Exercise {
  id: string;
  ownerId: string;
  name: string;
  primaryFocus: string;      // legacy free-form label
  muscleGroup?: MuscleGroup; // typed macrocycle key (optional; old docs lack it) — grupo PRINCIPAL, peso 1.0
  // Grupos que el ejercicio trabaja además del principal (p.ej. isquios en un
  // "buenos días" cuyo principal es lumbares). Cada uno cuenta 0.5 fijo en el
  // cálculo de series efectivas de trainingReport.ts — método "fractional sets"
  // (Pelland et al. 2026, Sports Med): es el reparto con más evidencia frente a
  // contarlo como set completo o no contarlo, y no se normaliza para sumar 1.0
  // por ejercicio (un ejercicio de 3 grupos reparte 1.0 + 0.5 + 0.5).
  // Solo afecta al informe; el resto de la app (MesocycleManager, el picker,
  // el filtro de la IA) sigue usando únicamente `muscleGroup`.
  secondaryMuscleGroups?: MuscleGroup[];
  type: 'fuerza' | 'cardio' | 'estiramiento' | 'pliometría';
  /** El atleta mueve su propio peso (dominadas, fondos, flexiones…). Sus
   *  series se registran a 0 kg o con el lastre: para el 1RM, el tonelaje y
   *  el CDG se les suma el peso corporal (utils/pesoCorporal.ts, CR5
   *  26-10-2026). Sin el campo, se deduce del nombre. */
  pesoCorporal?: boolean;
  enduranceProfile?: 'ascendente' | 'campana' | 'descendente'; // curva de esfuerzo a lo largo de la serie (cardio)
  // Dónde carga más el ejercicio de fuerza dentro de su rango de movimiento —
  // no es lo mismo que enduranceProfile (esa es la curva de esfuerzo dentro
  // de UNA serie de cardio; esta es dónde está el pico de tensión mecánica en
  // el recorrido, un concepto de hipertrofia). 'estiramiento' = carga máxima
  // en posición alargada (ej. curl femoral, aperturas), 'acortamiento' =
  // carga máxima en contracción máxima (ej. gemelo en máquina, curl en
  // polea baja), 'campana' = carga máxima a mitad de recorrido (la mayoría
  // de ejercicios con peso libre — sentadilla, press banca).
  strengthCurve?: 'estiramiento' | 'acortamiento' | 'campana';
  equipment?: string[];      // material necesario; undefined/empty = siempre disponible
  // Atributos deducidos del nombre por scripts/atributosEjercicios.mjs (E-03).
  // Todos opcionales: sin dato no se filtra por ellos (ver utils/atributosEjercicio.ts).
  lateralidad?: 'uni' | 'bi'; // se trabaja un lado cada vez (uni) o los dos a la vez
  goma?: boolean;             // lleva banda elástica
  guiado?: boolean;           // trayectoria fija (máquina, multipower); la polea no
  videoUrl?: string;
  imageUrl?: string;
  instructions?: string;     // descripción global — visible para cualquier atleta
  isCustom: boolean;

  // ─── Vínculo con el catálogo CDG (Índice de hipertrofia V4) ─────────────
  // Nombre EXACTO del ejercicio en el catálogo CDG (scripts/cdg/catalogo-cdg.json).
  // El motor de src/utils/cdg busca por este nombre; sin él el ejercicio cuenta 0
  // en IF/IEM/estrés articular. Lo escribe scripts/aplicarEmparejadoCdg.mjs.
  cdgNombre?: string;
  // El coach revisó el ejercicio y no tiene equivalente en CDG (distinto de
  // «aún sin emparejar»). Con esto la pantalla de emparejado no lo vuelve a pedir.
  cdgSinEquivalente?: boolean;

  // ─── Curaduría del coach ────────────────────────────────────────────────
  // El catálogo son 1.721 ejercicios: 40 escritos a mano y 1.681 importados de
  // un banco de vídeos y traducidos con un diccionario palabra por palabra, así
  // que muchos tienen el nombre mal o describen algo que el vídeo no hace. Estos
  // campos son el resultado de que el coach los revise uno a uno en
  // ExerciseTriageScreen. Todos opcionales: un ejercicio sin revisar es el
  // estado normal de partida, no un error.

  // Dónde aparece en los buscadores del coach. 'alta' = los que prescribe a
  // diario y quiere ver primero; 'baja' = los relega al final sin ocultarlos.
  prioridad?: 'alta' | 'normal' | 'baja';

  // El coach ha validado nombre, grupo muscular y curva mirando el vídeo. Es
  // lo que da el progreso de la revisión y lo que permite reanudarla.
  revisado?: boolean;
  revisadoAt?: string;       // ISO

  // Marcado como "esto sobra" durante la revisión. NO borra nada: la decisión
  // de eliminar ejercicios y sus vídeos es aparte y del coach.
  descartado?: boolean;

  // Nota libre del coach durante la revisión (dudas, "falta grabar de otro
  // ángulo", "confirmar con fisio"...). Solo la ve el coach, nunca el atleta.
  notasRevision?: string;

  // Se puede hacer en casa sin ir al gimnasio (peso corporal, banda, mancuernas
  // ligeras...). Curación manual del coach, no se infiere de `equipment`.
  casa?: boolean;
}

// Observación personalizada de un ejercicio, visible únicamente para un atleta concreto
// (distinta de `Exercise.instructions`, que es la descripción global). Doc ID determinista
// `${exerciseId}_${athleteId}` — evita duplicados y permite getDoc directo sin query.
// Registro de un cambio de clasificación muscular de un ejercicio del catálogo
// (E-04). Solo el coach lo lee y lo escribe; no lleva datos de atletas.
export interface ExerciseChange {
  id: string;
  exerciseId: string;
  exerciseName: string;
  coachId: string;
  at: string; // ISO
  before: { muscleGroup?: MuscleGroup; secondaryMuscleGroups?: MuscleGroup[] };
  after: { muscleGroup?: MuscleGroup; secondaryMuscleGroups?: MuscleGroup[] };
}

export interface ExercisePersonalNote {
  id: string;
  exerciseId: string;
  athleteId: string; // email
  observation: string;
  updatedAt: string; // ISO timestamp
  // ── Resumen técnico (15-12-2026): las correcciones de Dani a ESTE atleta en
  // este ejercicio, una por línea. Opcional: los binarios viejos leen solo
  // `observation`, que se sigue escribiendo con las claves unidas.
  claves?: ClaveTecnica[];
  /** Revisión de la que salen (YYYY-MM-DD). */
  fechaRevision?: string;
  /** Tramo del vídeo de esa revisión (segundos). Se guarda desde la fase 5; aún no se enseña. */
  clip?: { videoId: string; start: number; end: number };
}

export interface ClaveTecnica { id: string; texto: string; fecha: string }

// ─── CATÁLOGO DE MÁQUINAS DE GIMNASIO ─────────────────────────────────────────
// Eje SEPARADO de `Exercise.equipment[]` (texto libre, taxonomía divergente): esto
// describe máquinas concretas de marca concreta que existen físicamente en el
// gimnasio del atleta. La relación máquina→ejercicio NO está implementada; ver
// docs/catalogo-maquinas.md para el diseño de la colección puente futura.
//
// El catálogo publicado vive como JSON en src/data/maquinas/<marca>.json (entra en
// el bundle, cero lecturas de Firestore); la colección `maquinas` guarda SOLO los
// cambios del admin sobre esa semilla y las máquinas creadas a mano. El catálogo
// efectivo es el merge de ambos — ver src/db/machines.ts.

// Abierto a propósito: añadir Panatta/Matrix/Prime es un importador nuevo, no un
// cambio de tipo. Los literales están para autocompletado de lo ya importado.
export type MarcaMaquina = 'hammerStrength' | 'technogym' | (string & {});

export const MARCA_LABELS: Record<string, string> = {
  hammerStrength: 'Hammer Strength',
  technogym: 'Technogym',
};

export interface Maquina {
  // Slug determinista `${marca}-${familia}-${nombreOriginal}` calculado en el
  // importador y congelado en el JSON. A diferencia de los IDs de `Exercise`
  // (autogenerados por addDoc, irreproducibles entre entornos), reimportar no
  // duplica ni renumera. Es la garantía de las migraciones y de la futura
  // relación con ejercicios.
  id: string;
  nombreOriginal: string;   // 'Iso-Lateral Incline Press' — nunca se le muestra al atleta
  nombreMostrado: string;   // 'Press inclinado' — lo único que ve el atleta
  marca: MarcaMaquina;
  familia: string;          // 'Plate Loaded' | 'Pure Strength'
  categoria: MuscleGroup;   // agrupa el swipe; reutiliza el enum ya tipado
  fotoUrl: string;          // ruta relativa a public/ para el catálogo, URL de Storage para las manuales
  fuente: 'scraping' | 'manual';
  visible: boolean;
  publicadoEn: string | null; // null = importada pero sin revisar; el scraping nunca publica directo
  creadoPor: 'admin' | 'sistema';
}

// Lo que el admin cambia sobre una máquina de la semilla. Es lo único que se
// guarda en Firestore para las máquinas importadas — un doc por máquina tocada,
// no uno por máquina del catálogo.
export interface MaquinaOverride extends Partial<Omit<Maquina, 'id'>> {
  id: string;
  actualizadoEn: string;
}

export interface DecisionMaquina {
  maquinaId: string;
  tengo: boolean;
  decididoEn: string; // ISO
}

// Máquina que el atleta añade con foto propia. Vive SOLO en su gimnasio; nunca
// entra al catálogo global hasta que un admin la promueve.
export interface MaquinaPropia {
  id: string;
  nombre: string;
  fotoUrl: string;
  creadaEn: string;
  candidataAPublica: boolean;
}

export interface ProgresoCatalogo {
  revisadas: number;
  total: number;
  categoriaActual: MuscleGroup | null;
  completado: boolean;
  // true si el atleta cerró el onboarding sin completar el catálogo. Lo leen
  // PendingTasksPanel (tarjeta en Hoy) y el badge de la pestaña.
  pendienteRecordatorio: boolean;
  // Versión del catálogo con la que se completó. Sin esto, al importar una marca
  // nueva el atleta que ya terminó queda `completado: true` para siempre y nunca
  // ve las máquinas añadidas.
  versionCatalogo: string;
}

export interface Gimnasio {
  atletaId: string; // email — misma convención que onboarding/, tasks, progressPhotos
  maquinas: DecisionMaquina[];
  progresoCatalogo: ProgresoCatalogo;
  maquinasPropias: MaquinaPropia[];
  /** «A veces entreno fuera de mi gimnasio» (18-11-2026). Apagado por defecto:
   *  el atleta lo enciende en Perfil › Mi gimnasio y solo entonces sale, al
   *  final de Rutinas, el panel para marcar las sesiones de la semana que hace
   *  fuera (utils/sesionFuera.ts). */
  entrenoFuera?: boolean;
}

// High-intensity techniques a coach can flag on an exercise so the athlete sees a
// distinct badge + explanation of what to actually do. See utils/workoutTechniques.ts.
export type WorkoutTechnique = 'amrap' | 'dropset' | 'myoreps' | 'restpause' | 'fallo';

/** Cómo se hace la técnica y en qué series (E-06). Sin esto —o sin alguno de
 *  sus campos— valen los de `utils/tecnicaDeSerie.ts` (AJUSTES_POR_DEFECTO):
 *  la técnica va en la última serie, que es como se leía antes. */
export interface AjustesDeTecnica {
  /** 'ultima' (por defecto), 'todas' o números de serie (1 = la primera). */
  series?: 'ultima' | 'todas' | number[];
  dropset?: { bajadas: number; pctBajada: number; hastaFallo: boolean };
  myoreps?: { repsActivacion: string; miniSeries: string; repsMini: string; descansoSeg: number };
}

// One warm-up approximation set — display-only, never logged, never counts toward
// volume/records/progression. See src/utils/warmup/.
export interface WarmupSet {
  weight: number;
  reps: number;
}

// 'none' (default, opt-in) — no warm-up shown. 'auto' — WarmupGenerator computes the
// ramp live from the athlete's typed set-1 weight + exercise history. 'manual' — coach's
// own `manualWarmupSets` are shown as-is (still scored by ReadinessCalculator).
export type WarmupMode = 'none' | 'auto' | 'manual';

// A block of sets sharing the same rep range/RIR within one exercise — lets a coach
// split e.g. "4 series" into "2 series @ 10-12" (top sets) + "2 series @ 14-19"
// (back-off sets). `label` is free text (not a fixed enum) so it isn't limited to
// exactly those two names. All of these are effective sets — unlike warm-up sets they
// count for volume/records/progression like any other logged set.
export interface WorkoutSetGroup {
  label?: string;      // e.g. "Top set", "Back-off" — optional, shown as a badge
  sets: number;
  reps: string;        // "8-10", "AMRAP", "12", etc.
  rir: number;
  /** Estas series van al fallo (24-11-2026): `rir` queda en 0 para lo que
   *  solo lee el número. Ver src/utils/seriesPorSerie.ts. */
  alFallo?: boolean;
  /** Tipo de serie (14-12-2026, Dani: «serie normal, le daría clic y pondría
   *  top set o back-off»). Sin campo = normal. Ver src/utils/topSet.ts. */
  tipo?: TipoDeSerie;
  /** Back-off: cuánto menos peso que la top set de ese día, en %. Sin campo =
   *  `BAJADA_BACKOFF_POR_DEFECTO`. */
  bajadaPct?: number;
}

/** Top set: la serie pesada (menos reps, más carga). Back-off: las de después,
 *  con un % menos de peso que la top set. */
export type TipoDeSerie = 'top' | 'backoff';

export interface WorkoutExercise {
  exerciseId: string;
  order: number;
  sets: number;
  reps: string;        // "8-10", "AMRAP", "12", etc.
  restSeconds: number;
  rir: number;         // reps in reserve (0-5)
  notes?: string;
  muscleGroup?: MuscleGroup;
  // Coach flags this exercise so the athlete is reminded to film it with the phone —
  // 'all' highlights every set, a number highlights only that set (1-indexed).
  recordVideoSet?: number | 'all';
  technique?: WorkoutTechnique;
  /** Series y parámetros de `technique` (E-06). Ver utils/tecnicaDeSerie.ts. */
  tecnicaAjustes?: AjustesDeTecnica;
  warmupMode?: WarmupMode;            // undefined behaves as 'none'
  manualWarmupSets?: WarmupSet[];     // only read when warmupMode === 'manual'
  // When present (non-empty), overrides the uniform `sets`/`reps`/`rir` scheme above —
  // those three fields stay in sync as an aggregate (total sets, joined rep ranges,
  // first group's RIR) purely so summary views that just print "3×8-10" keep working
  // without knowing about groups. See src/utils/setGroups.ts.
  setGroups?: WorkoutSetGroup[];
  /** Series alternas (P4): clave de pareja. Los dos ejercicios de la sesión
   *  que la comparten se hacen por turnos (A1, B1, A2, B2…). Una clave suelta
   *  no significa nada. Ver src/utils/seriesAlternas.ts. */
  alterna?: string;
  /** Variantes (ids del catálogo, en el orden en que se ofrecen; hasta
   *  `MAX_SUSTITUTOS`) por las que el atleta puede cambiar este en la sesión,
   *  p. ej. si la máquina está ocupada o no la tiene (08-12-2026; varias desde
   *  el 14-12, Dani: «si no tiene remo en T, que haga un remo…»). El cambio es
   *  de un día: el plan no se toca y el registro guarda el hecho con
   *  `WorkoutEntryLog.cambioDe`. Ver utils/cambioDeEjercicio.ts. */
  sustitutos?: string[];
  // Progresión automática por semana del mesociclo (periodización) — cada regla es un
  // escalón que entra en `atWeek` y se mantiene hasta que una regla posterior lo
  // sustituye (acumulativo, no un delta de una sola semana). Se aplica en el momento de
  // LEER la sesión de una semana concreta (ver src/utils/progression.ts), nunca se
  // "explota" en documentos por semana — el `Workout` sigue siendo uno solo por
  // día-tipo, reutilizado en todas las semanas del mesociclo.
  weeklyProgression?: WeeklyProgressionRule[];
}

export interface WeeklyProgressionRule {
  atWeek: number;       // semana del mesociclo (1-indexada) en la que entra este escalón
  addSets?: number;     // series añadidas sobre la base, acumulado desde la regla anterior
  addReps?: string;     // sustituye el rango de reps a partir de esta semana (si se indica)
  setRir?: number;      // sustituye el RIR a partir de esta semana (si se indica)
  // Periodización auto-regulada (Bloque H2.2) — la regla solo se aplica si se
  // cumple. Aditivo y opcional: sin esto, la regla se comporta exactamente
  // igual que antes (siempre activa desde `atWeek`). Ver `src/utils/conditions.ts`.
  condition?: RuleCondition;
  /** Cambio de prescripción programado desde la barra de semanas del
   *  mesociclo: sustituye esos campos desde `atWeek` y se ACUMULA con los
   *  cambios anteriores (a diferencia de addSets/addReps/setRir, donde manda
   *  solo el último escalón). `null` = quitar el campo (p. ej. volver a un
   *  solo rango quitando `setGroups`). */
  cambios?: CambiosDeSemana;
  /** Solo vale en la semana `atWeek`; la siguiente vuelve a lo anterior. */
  soloEstaSemana?: boolean;
}

/** Lo que se puede cambiar de un ejercicio a partir de una semana. */
export interface CambiosDeSemana {
  exerciseId?: string;
  muscleGroup?: MuscleGroup;
  sets?: number;
  reps?: string;
  rir?: number;
  restSeconds?: number;
  setGroups?: WorkoutSetGroup[] | null;
  technique?: WorkoutTechnique | null;
  tecnicaAjustes?: AjustesDeTecnica | null;
  notes?: string;
  warmupMode?: WarmupMode | null;
  manualWarmupSets?: WarmupSet[] | null;
  recordVideoSet?: number | 'all' | null;
}

export type ConditionMetric = 'adherenciaEntreno' | 'adherenciaDieta' | 'rirMedio' | 'peso';
export type ConditionOperator = '>=' | '<=' | '=';
export type ConditionFallback = 'mantener' | 'mitad' | 'posponer' | 'avisar';

export interface ConditionRow {
  metric: ConditionMetric;
  operator: ConditionOperator;
  value: number;
}

export interface RuleCondition {
  rows: ConditionRow[]; // encadenadas con Y (AND) — el constructor de EventPlannerSheet no ofrece O
  fallback: ConditionFallback;
}

export interface TemplateDay {
  id: string;
  name: string;
  exercises: WorkoutExercise[];
}

export interface TemplateStage {
  id: string;
  name: string;
  weeks: number;
  daysPerWeek: number;
  groups: Record<MuscleGroup, MuscleGroupConfig>;
  days?: TemplateDay[];
  deloadWeek?: number;          // semana (1-indexada) de descarga dentro de esta etapa
  /** Ver Mesocycle.semanasDescarga / semanasTest: viajan con la plantilla. */
  semanasDescarga?: number[];
  semanasTest?: number[];
  semanasPivot?: number[];
  reviewCadenceWeeks?: number;  // cada cuántas semanas se programa una revisión durante esta etapa
  reviewType?: TaskType;
  /**
   * El PLAN del mesociclo, igual que en `Mesocycle` (16-10). Antes una etapa
   * solo guardaba volumen y días, y al guardar un mesociclo como plantilla o
   * aplicarla se perdían el reparto, el ciclo, la distribución… Ahora la
   * plantilla se edita con el mismo editor y viaja entera: ver
   * `utils/plantillaMeso.ts`, el único sitio que traduce entre los dos.
   */
  objective?: string;
  cycleDays?: number;
  customOffsets?: number[];
  splitId?: string;
  reparto?: RepartoPropio;
  distribution?: WeekDistribution;
  phaseType?: PhaseType;
  nombresSesion?: string[];
  ejerciciosClave?: string[];
  notasSemana?: Record<string, string>;
  /** Tipo de bloque y semana 1 reducida (17-11-2026): viajan con la plantilla.
   *  Las hipótesis no, porque dependen del atleta. Ver `Mesocycle.tipoBloque`. */
  tipoBloque?: TipoDeBloque;
  semana1Reducida?: boolean;
}

export interface Workout {
  id: string;
  ownerId: string;
  name: string;
  tags?: string[];
  exercises: WorkoutExercise[];
  mesocycleId?: string;
  /**
   * Qué sesión del microciclo es esta, 0-based. Solo lo llevan las rutinas
   * generadas por un mesociclo (`mesocycleId` puesto).
   *
   * Existe porque el orden se estaba deduciendo del nombre («Día 1 – Meso
   * #2») y del orden en que Firestore devolvía los documentos, que no es
   * ninguno en concreto. Al renombrar una sesión o al leerlas en otro orden,
   * la sesión 2 podía acabar pintada —y asignada— antes que la 1. El día al
   * que pertenece una sesión es un dato, no algo que se adivine del texto.
   *
   * `undefined` en las rutinas creadas antes de esto: quien ordene debe caer
   * al orden de siempre en vez de mandarlas todas al principio.
   */
  dayIndex?: number;
}

export interface WorkoutSetLog {
  weight: number;   // kg lifted
  repsDone: number; // actual reps completed
  rir: number;      // perceived reps in reserve — se ignora si alFallo es true
  // Fase 3 (decisión de Dani, 2026-08-07): FALLO no es RIR 0. Son dos cosas
  // distintas ("no podía hacer ni una más pero paré ahí" vs "seguí hasta que
  // la forma se rompió") y el contrato de datos original lo mezclaba. Cuando
  // es true, `rir` no se lee — se conserva por compatibilidad con logs viejos.
  alFallo?: boolean;
  // Bajada (dropset) o miniserie (myoreps) hecha DESPUÉS de la última serie
  // principal. Cuenta como carga (tonelaje, 1RM) pero NO como serie: no suma
  // volumen ni estímulo. Ausente en los registros anteriores.
  segmento?: boolean;
  /** Serie principal (1 = la primera) tras la que se hizo el segmento. Ausente
   *  en los registros anteriores a E-06: entonces es la última principal. */
  segmentoDe?: number;
  /** Instante (ISO) en que el atleta marcó la serie como hecha (D1,
   *  11-11-2026). De la diferencia entre dos series seguidas sale el descanso
   *  REAL, que hasta ahora no se guardaba (solo el pautado). Ausente en los
   *  registros anteriores y en las series añadidas al corregir una sesión ya
   *  terminada: ahí «ahora» no es cuando se hizo. Ver utils/tiemposDeSerie.ts. */
  hechaEn?: string;
  /** ¿El RIR lo eligió el atleta? (17-11-2026). `true` = lo apuntó él (lo
   *  cambió o marcó fallo). Ausente = se guardó con el RIR pautado sin tocar o
   *  es un registro anterior: no se sabe y se da por bueno. Al guardar una
   *  sesión no se escribe `false`; los motores lo siguen tratando por si acaso
   *  (un `false` no dice nada de su esfuerzo y no entra en el RM ni en la
   *  calibración). */
  rirApuntado?: boolean;
  /** La serie se hizo FUERA del gimnasio habitual (17-11-2026): otras poleas,
   *  otras máquinas, otros pesos. Cuenta para el volumen y el estímulo (el RIR
   *  sí se cumple), pero no para la fuerza: ni RM, ni récords, ni tonelaje, ni
   *  referencia de carga para la sesión siguiente. Se copia de
   *  `WorkoutLog.fuera` en cada serie para que cualquier motor que filtre por
   *  serie (rmValido.ts) la deje fuera sin saber de dónde viene. */
  fuera?: boolean;
}

/** Respuesta del coach a una nota del atleta (28-10-2026). */
export interface RespuestaCoach {
  text: string;
  at: string; // ISO
}

export interface WorkoutEntryLog {
  exerciseId: string;
  sets: WorkoutSetLog[];
  note?: string;         // athlete's note on this specific exercise
  noteCoachSeen?: boolean;
  /** Lo que el coach contestó a `note`. El atleta lo ve la próxima vez que
   *  hace el ejercicio (tarjeta de la sesión) y le llega como notificación. */
  noteReply?: RespuestaCoach;
  /** El atleta marcó «Otra máquina o recorrido» (D3): desde esta
   *  sesión el 1RM, los récords y la tendencia de este ejercicio no se
   *  comparan con lo anterior. Ver utils/referenciaDeEjercicio.ts. */
  nuevaReferencia?: boolean;
  /** El atleta marcó «La máquina no da más peso» (23-12-2026): el peso más
   *  alto de esta sesión es el tope de su máquina. Desde aquí no se le propone
   *  más peso en este ejercicio, sino más repeticiones. Deja de valer si un día
   *  apunta más peso o marca «otra máquina». Ver `topeDeMaquina` (cargaSugerida.ts). */
  topeDeMaquina?: boolean;
  /** Qué paró la última serie, contestado por el atleta al cerrar el ejercicio
   *  (D2): 'musculo' | 'agarre' | 'aire' | 'ardor' | 'tecnica' | 'molestia'.
   *  Ver utils/queTeParo.ts (`MotivoDeParada`). */
  queParo?: string;
  /** Molestia de 1 a 10 en este ejercicio (D5, 11-11-2026). Solo se pregunta
   *  si el atleta dice que lo que le paró fue una molestia. */
  molestia?: number;
  /** El ejercicio PAUTADO (id) cuando el atleta lo cambió en la sesión por su
   *  sustituto (`WorkoutExercise.sustituto`). `exerciseId` es siempre el que
   *  hizo de verdad: tonelaje, 1RM y series por grupo cuentan lo real. */
  cambioDe?: string;
}

export interface WorkoutLog {
  id: string;
  athleteId: string;
  workoutId: string;
  assignmentId: string;
  mesocycleId?: string; // resolved from assignment at creation time; older logs may lack it
  date: string;        // YYYY-MM-DD
  completedAt: string; // ISO timestamp string
  entries: WorkoutEntryLog[];
  note?: string;         // athlete's note on the workout as a whole
  noteCoachSeen?: boolean;
  /** «¿Cómo llegas hoy?», contestado en un toque al empezar (D4, 11-11-2026).
   *  Da contexto a un día malo: no es lo mismo rendir peor habiendo llegado
   *  justo que habiendo llegado bien. */
  comoLlega?: 'bien' | 'normal' | 'justo';
  /** Cómo de fuerte empieza, de 1 a 10, si la sesión lo preguntó con la
   *  escala (18-11-2026). `comoLlega` se guarda igual, por tramos, para lo que
   *  ya lo lee (revisionCoach.ts): 1-4 justo, 5-7 normal, 8-10 con energía. */
  comoLlegaNota?: number;
  /** Cansancio al salir de ESTA sesión, 0-10 (17-11-2026). El protocolo del
   *  Índice de Hipertrofia lo usa de freno (8-9: no subir sin bajar antes la
   *  fatiga de la sesión) y hasta ahora solo existía como pregunta semanal. */
  cansancioAlSalir?: number;
  /** Sesión hecha fuera del gimnasio habitual (viaje, hotel, otro gimnasio),
   *  marcada por el atleta o por el coach (17-11-2026). Ver `WorkoutSetLog.fuera`. */
  fuera?: boolean;
  /** Respuesta del coach a la nota del entreno completo. */
  noteReply?: RespuestaCoach;
  /** Instante en que se ABRIÓ el player por primera vez (ISO), no en que se
   *  guardó. Ausente en logs antiguos y en los que perdieron el borrador de
   *  inicio (`utils/sesionEnCurso.ts`) antes de terminar la sesión. */
  startedAt?: string;
  /** Duración real de la sesión, de `startedAt` a "Terminar sesión" — reloj
   *  de pared, no suma de descansos. Solo existe junto a `startedAt`: sin
   *  inicio no hay nada que restar, y se prefiere omitir el dato a
   *  inventarlo. Al EDITAR una sesión ya completada no se recalcula. */
  duracionSeg?: number;
  /** Si la sesión traía cambios programados por el coach (otra serie, otro
   *  RIR, la descarga…): true = el atleta pulsó «Entendido» en el aviso al
   *  empezar; false = lo cerró sin leerlo. Ausente = no había nada que avisar. */
  novedadesVistas?: boolean;
}

export interface WorkoutAssignment {
  id: string;
  workoutId: string;
  athleteId: string;
  date: string;
  status: 'pending' | 'completed' | 'skipped' | 'perdido';
  mesocycleId?: string;
  /**
   * Lo que el atleta lee ESE día, encima de su sesión ("hoy la última serie de
   * press va al fallo: apunta las reps"). Va aquí y no en el `Workout` porque
   * la rutina se reutiliza todas las semanas del mesociclo — una nota escrita
   * en la rutina saldría también los otros días, que es justo lo contrario de
   * lo que hace que un día se sienta especial.
   */
  note?: string;
}

// ─── QUESTIONNAIRES ───────────────────────────────────────────────────────────

// 'keep_change' (27-10): «¿lo mantenemos o cambiamos algo?». Valor 'mantener' o
// 'cambiar'; el texto de qué cambiaría va en la respuesta `${id}__comentario`.
export type QuestionType = 'numeric' | 'scale' | 'choice' | 'text' | 'boolean' | 'metric' | 'media' | 'keep_change';

// 'mesocycle_week' (27-10): una semana CONCRETA de cada bloque (primera, mitad o
// última), así mediciones y cierre encajan en bloques de cualquier duración y se
// recalculan solos si el bloque se alarga o se acorta.
export type QScheduleType = 'once' | 'weekdays' | 'interval' | 'monthly' | 'plan_week' | 'mesocycle_end' | 'mesocycle_week';

export type SemanaDelBloque = 'primera' | 'mitad' | 'ultima';

export interface QSchedule {
  type: QScheduleType;
  weekdays?: number[];    // 0=Sun..6=Sat  (for 'weekdays')
  intervalDays?: number;  // (for 'interval')
  dayOfMonth?: number;    // (for 'monthly')
  planWeek?: number;          // (for 'plan_week') 1-indexed week since assignment.startDate
  planWeekday?: number;       // (for 'plan_week') 0=Sun..6=Sat, default = startDate's weekday
  mesocycleOffsetDays?: number; // (for 'mesocycle_end') days before/after the mesocycle's last day, default 0
  semanaDelBloque?: SemanaDelBloque; // (for 'mesocycle_week')
  /** (for 'mesocycle_week') solo en bloques de al menos N semanas: «mitad» de
   *  las mediciones solo tiene sentido en bloques largos. */
  minSemanasBloque?: number;
  /** (for 'mesocycle_week', 18-11-2026) una semana CONCRETA del bloque, de
   *  calendario (1 = la primera). Manda sobre `semanaDelBloque` y nunca pasa
   *  de las semanas que tenga cada bloque. Ver `semanaPedida` en
   *  utils/cicloRevision.ts. */
  semanaNumero?: number;
}

/**
 * Una ocasión puntual de un cuestionario asignado que no cae cuando dice su
 * cadencia (18-11-2026). Con `ocurrencia`, la ocasión de esa fecha (la que la
 * cadencia daba, AAAA-MM-DD) se abre y caduca según `nuevaFecha`; las demás no
 * cambian. Sin `ocurrencia` es una ocasión EXTRA («Mandar ahora»): pendiente
 * desde `nuevaFecha` durante 7 días o hasta que la conteste. Ver
 * utils/excepcionesCuestionario.ts.
 */
export interface ExcepcionDeFecha {
  ocurrencia?: string;
  nuevaFecha: string;
}

// Perímetros y peso corporal recogidos vía preguntas tipo 'metric'. El peso
// (`bodyweight`) no genera un BodyMeasurement — reutiliza bodyweightLogs para
// no partir en dos la serie que ya alimenta perfil/reportes/periodización.
//
// biceps_izq/biceps_der/muslo_izq/muslo_der/gemelo son claves LEGACY (protocolo
// simplificado, un solo valor por perímetro): se conservan para no romper el
// histórico de clientes que ya midieron con ellas, pero el preset "Mediciones"
// (questionnairePresets.ts) ya no las usa — pide el protocolo completo de
// relajado/contraído por lado, que es lo que necesitan los índices
// antropométricos (ver utils/anthropometricIndices.ts). Sin pliegues/calibre:
// decisión explícita de Dani, ni el subglúteo del Excel original ni el
// tricipital de CAMA — solo cinta métrica.
export type BodyMetricKey =
  | 'bodyweight' | 'altura' | 'pecho' | 'cintura' | 'abdomen' | 'cadera' | 'cuello'
  | 'biceps_izq' | 'biceps_der' | 'muslo_izq' | 'muslo_der' | 'gemelo' // legacy
  | 'biceps_izq_relajado' | 'biceps_izq_contraido'
  | 'biceps_der_relajado' | 'biceps_der_contraido'
  | 'muslo_izq_relajado' | 'muslo_izq_contraido'
  | 'muslo_der_relajado' | 'muslo_der_contraido'
  | 'gemelo_izq' | 'gemelo_der';

export interface QuestionnaireQuestion {
  id: string;
  label: string;
  type: QuestionType;
  required: boolean;
  helpText?: string;
  graphable?: boolean;       // auto-true for numeric/scale; used in R2 charts
  // Clave semántica ESTABLE de la respuesta, para que un motor pueda leerla.
  // `id` se genera aleatorio al instanciar una plantilla (`q-{ts}-{i}-{rnd}`),
  // así que no sirve para preguntar "¿dónde está la respuesta de qué grupo
  // priorizar?". Opcional y aditiva: una pregunta sin `signalKey` es lo normal
  // — solo la llevan las pocas que alimentan un cálculo. Ver
  // src/data/questionnaireSignals.ts.
  signalKey?: string;
  // numeric
  unit?: string;
  min?: number;
  max?: number;
  decimals?: number;
  // scale
  scaleMin?: number;         // default 1
  scaleMax?: number;         // default 10
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  // choice
  options?: string[];
  multiSelect?: boolean;
  // text
  maxChars?: number;
  // boolean
  labelTrue?: string;        // default 'Sí'
  labelFalse?: string;       // default 'No'
  // metric
  metricKey?: BodyMetricKey;
  // media
  mediaKind?: 'video' | 'image';
  maxSizeMb?: number;        // default 50

  // ── Presentación (asistente conversación + selección, 27-10) ─────────────
  // Todo opcional: una pregunta sin estos campos se ve como siempre.
  /** Bloque al que pertenece («Tu plan», «Sensaciones»…). Las preguntas
   *  seguidas del mismo bloque forman la barra de pasos del asistente. */
  bloque?: string;
  /** Contexto que va ANTES de la pregunta, en la burbuja del coach («Llevas 7
   *  días entrenando…»). `label` queda solo para la pregunta en sí. */
  contexto?: string;
  /** Nombre corto para el repaso antes de enviar («Rutina», «Sueño»). */
  tituloCorto?: string;
  /** Escala o mantener/cambiar con un comentario opcional debajo. El texto se
   *  guarda como otra respuesta con id `${id}__comentario`. */
  conComentario?: boolean;
  /** Choice de grupos musculares pintado como mapa corporal. */
  presentacion?: 'mapa';
  /** La app ya sabe la respuesta y la propone: el atleta solo confirma. */
  autoRelleno?: AutoRelleno;
}

export type AutoRelleno = 'pasos_media' | 'sueno_media' | 'peso_medio' | 'cumplimiento_entrenos';

export interface Questionnaire {
  id: string;
  ownerId: string;   // coachUid
  title: string;
  description?: string;
  questions: QuestionnaireQuestion[];
}

// Personalización por cliente sobre la plantilla maestra: el questionId se
// conserva siempre, así que gráficas/correlaciones/reportes pueden seguir
// comparando la misma pregunta entre atletas y en el tiempo aunque cada uno
// tenga su propia versión (ocultada, reformulada o con preguntas extra).
export interface QuestionnaireOverrides {
  hidden?: string[];                       // questionIds ocultos para este atleta
  relabeled?: Record<string, string>;      // questionId -> enunciado propio
  required?: Record<string, boolean>;      // questionId -> forzar/quitar obligatoriedad
  extra?: QuestionnaireQuestion[];         // preguntas exclusivas de este atleta (id con prefijo 'x_')
  order?: string[];                        // orden personalizado de questionIds (plantilla + extra)
}

export interface QuestionnaireAssignment {
  id: string;
  questionnaireId: string;
  athleteId: string;           // email
  schedule: QSchedule;
  startDate: string;           // YYYY-MM-DD
  active: boolean;
  createdAt: string;
  overrides?: QuestionnaireOverrides;
  /** Fechas movidas y ocasiones extra («Mandar ahora»). Las ya pasadas se
   *  limpian al guardar (`limpiarExcepciones`). */
  excepciones?: ExcepcionDeFecha[];
}

// Un paquete es un CONJUNTO de cuestionarios con su cadencia ya decidida:
// "Alta de cliente" = Revisión Semanal los sábados + Mediciones el día 26 +
// DOM's cada dos lunes. El coach lo monta una vez y lo aplica entero a cada
// atleta nuevo, en vez de repetir tres veces el mismo formulario de asignación.
//
// Guarda la CADENCIA, no los overrides: la personalización pregunta a pregunta
// es de un atleta concreto y no tiene sentido arrastrarla a los demás.
export interface QuestionnairePackItem {
  questionnaireId: string;
  schedule: QSchedule;
}

export interface QuestionnairePack {
  id: string;
  ownerId: string;   // coachUid
  name: string;
  items: QuestionnairePackItem[];
  createdAt: string;
}

/** Los tres bloques fijos de la respuesta a la revisión (Dani, 28-10). */
export interface BloquesRespuesta {
  comoHaIdo: string;
  queCambia: string;
  queEspero: string;
}

/**
 * Respuesta del coach a una revisión (27-10, ampliada 29-10).
 * `texto` sigue siendo lo que se enseña y se copia; `bloques` es la misma
 * respuesta partida en tres, para pintarla con sus títulos. `canal: 'whatsapp'`
 * significa «te he escrito por WhatsApp»: sin texto en la app, pero el atleta
 * ve que hubo respuesta y la latencia se mide igual.
 */
export interface RespuestaCoachRevision {
  texto: string;
  mediaUrl?: string;
  mediaKind?: 'audio' | 'video';
  enviadaEn: string;
  bloques?: BloquesRespuesta;
  canal?: 'app' | 'whatsapp';
  /** De dónde salió el texto antes de que el coach lo firmara. */
  borrador?: 'asistente' | 'coach';
}

export interface QuestionnaireResponse {
  id: string;
  questionnaireId: string;
  assignmentId: string;
  athleteId: string;           // email
  submittedAt: string;
  answers: { questionId: string; value: string | number | boolean }[];
  /**
   * Cuándo el coach la dio por vista (ISO). Ausente = sin ver.
   *
   * Un check-in se resuelve contestándolo (`approved` + `coachFeedback`), pero
   * una respuesta de cuestionario no tiene respuesta que dar: se lee y ya. Sin
   * este campo no había forma de sacarla de la bandeja, así que la lista solo
   * crecía y acababa siendo un archivo que nadie mira en vez de una bandeja de
   * trabajo.
   */
  reviewedAt?: string;
  /** Lo que el coach le contesta sobre esta revisión (texto y, si quiere, un
   *  audio o vídeo). Al guardarla se marca también `reviewedAt`. */
  respuestaCoach?: RespuestaCoachRevision;
}

/**
 * Progreso de la revisión semanal (K-02): lo que el atleta lleva respondido,
 * guardado en servidor para poder retomarlo en cualquier dispositivo. Un
 * documento por atleta y ciclo (`${email}_${viernes}`). NO son respuestas: las
 * respuestas se siguen escribiendo en `questionnaireResponses` al enviar cada
 * cuestionario, así que gráficas, informes y bandeja del coach no cambian.
 */
export interface ProgresoRevision {
  id: string;
  athleteId: string;           // email
  /** Viernes del ciclo (YYYY-MM-DD). El ciclo caduca el martes siguiente. */
  ciclo: string;
  /** Borrador por asignación: respuestas hasta ahora y paso en el que iba. */
  respuestas: Record<string, { answers: Record<string, string | number | boolean>; stepIdx: number }>;
  /** Cuándo pulsó «Enviar» en el resumen. */
  enviadaEn?: string;
  /** Al enviar faltaba algún paso obligatorio. */
  incompleta?: boolean;
  actualizadoEn: string;
}

// ─── BODY MEASUREMENTS ─────────────────────────────────────────────────────────
// Serie propia de perímetros corporales. Se escribe desde una respuesta de
// cuestionario (pregunta tipo 'metric') o manualmente. docId determinista
// `${athleteId}_${date}_${metricKey}` (mismo patrón que progressPhotos) para
// que responder dos veces el mismo día sobrescriba en vez de duplicar.

export interface BodyMeasurement {
  id: string;
  athleteId: string;  // email
  date: string;       // YYYY-MM-DD
  metricKey: BodyMetricKey;
  value: number;
  unit: 'cm' | 'kg';
  source: 'questionnaire' | 'manual';
  responseId?: string;
  createdAt: string;  // ISO timestamp
}

export const BODY_METRIC_LABELS: Record<BodyMetricKey, string> = {
  bodyweight: 'Peso corporal',
  altura:     'Altura',
  pecho:      'Contorno de pecho',
  cintura:    'Perímetro de cintura',
  abdomen:    'Perímetro de abdomen',
  cadera:     'Perímetro de cadera',
  cuello:     'Cuello',
  // legacy
  biceps_izq: 'Bíceps izquierdo (legacy)',
  biceps_der: 'Bíceps derecho (legacy)',
  muslo_izq:  'Muslo izquierdo (legacy)',
  muslo_der:  'Muslo derecho (legacy)',
  gemelo:     'Gemelo (legacy)',
  // protocolo completo
  biceps_izq_relajado:   'Bíceps izquierdo relajado',
  biceps_izq_contraido:  'Bíceps izquierdo contraído',
  biceps_der_relajado:   'Bíceps derecho relajado',
  biceps_der_contraido:  'Bíceps derecho contraído',
  muslo_izq_relajado:    'Muslo izquierdo relajado',
  muslo_izq_contraido:   'Muslo izquierdo contraído',
  muslo_der_relajado:    'Muslo derecho relajado',
  muslo_der_contraido:   'Muslo derecho contraído',
  gemelo_izq:             'Gemelo izquierdo',
  gemelo_der:             'Gemelo derecho',
};

export const BODY_METRIC_UNITS: Record<BodyMetricKey, 'cm' | 'kg'> = {
  bodyweight: 'kg', altura: 'cm', pecho: 'cm', cintura: 'cm', abdomen: 'cm', cadera: 'cm', cuello: 'cm',
  biceps_izq: 'cm', biceps_der: 'cm', muslo_izq: 'cm', muslo_der: 'cm', gemelo: 'cm',
  biceps_izq_relajado: 'cm', biceps_izq_contraido: 'cm',
  biceps_der_relajado: 'cm', biceps_der_contraido: 'cm',
  muslo_izq_relajado: 'cm', muslo_izq_contraido: 'cm',
  muslo_der_relajado: 'cm', muslo_der_contraido: 'cm',
  gemelo_izq: 'cm', gemelo_der: 'cm',
};

// ─── BODYWEIGHT ───────────────────────────────────────────────────────────────

export interface BodyweightLog {
  id: string;
  athleteId: string;  // email
  date: string;       // YYYY-MM-DD
  weight: number;
  kind?: 'daily' | 'weekly_avg'; // cómo lo registró el atleta; undefined (docs antiguos) = 'daily'
  createdAt: string;  // ISO timestamp
}

// Kept separate from BodyweightLog so step tracking never has to carry a
// placeholder weight value — manual entry until Fase 3 wires up Apple Health /
// Google Health Connect (see AthleteNutritionConfig.stepGoal for the target).
export interface StepLog {
  id: string;
  athleteId: string;  // email
  date: string;       // YYYY-MM-DD
  steps: number;
  source: 'manual' | 'apple_health' | 'google_health_connect';
  createdAt: string;  // ISO timestamp
}

// ─── ONBOARDING ──────────────────────────────────────────────────────────────

export type DietType        = 'omnivoro' | 'vegano' | 'vegetariano' | 'otro';
export type ExperienceLevel = 'principiante' | 'intermedio' | 'avanzado';
export type ActivityLevel   = 'sedentario' | 'poco_activo' | 'activo' | 'muy_activo';
export type GoalBody        = 'aumentar_musculo' | 'reducir_grasa' | 'mantener';
export type GoalCapacity    = 'fuerza' | 'fuerza_resistencia' | 'salud';

export interface OnboardingMeal {
  intakeType:  number;    // 1=Desayuno 2=Media 3=Comida 4=Merienda 5=Cena
  name:        string;
  needsTupper: boolean;
}

export interface MacroSplit { hc: number; prot: number; grasa: number }
export interface MacroGrams { hc: number; prot: number; grasa: number }

export interface SupplementEntry { name: string; dose: string; frequency: string }

export type ProgressFrequency = 'cada_semana' | 'cada_varias_semanas' | 'con_dificultad';
export type TechniqueLevel    = 'mala' | 'regular' | 'buena' | 'muy_buena';
export type SleepRoutineOrScreen = 'rutina' | 'pantalla';

export interface OnboardingData {
  athleteId:          string;         // email
  /** A-2. Consentimiento explícito para que sus datos se analicen con IA
   *  (Anthropic). Ausente = no ha contestado, y sin respuesta NO se envía nada:
   *  son datos de salud, art. 9 del RGPD. La lógica y el porqué, en
   *  `src/ai/consentimientoIA.ts`. */
  consentimientoIA?:  { aceptado: boolean; fecha: string; version: number };
  // ── Composición corporal ──────────────────────────────────────────────────
  sex?:               'male' | 'female';
  birthDate?:         string;         // YYYY-MM-DD
  weightKg?:          number;
  heightCm?:          number;
  bodyFatPct?:        number;
  musclePct?:         number;
  // ── Datos personales adicionales ───────────────────────────────────────────
  occupation?:        string;
  referralSource?:    string;         // ¿cómo nos conociste?
  goalFreeText?:      string;         // cómo se ve/siente el atleta cuando consiga su objetivo
  goalTimelineMotivation?: string;    // para cuándo lo quiere y qué hay detrás (fecha, evento, motivo)
  coachExpectations?: string;         // qué espera de su entrenador — última pregunta del alta
  // ── Actividad ─────────────────────────────────────────────────────────────
  activityLevel?:     ActivityLevel;
  // ── Objetivo ──────────────────────────────────────────────────────────────
  goalBody?:          GoalBody;
  goalCapacity?:      GoalCapacity;
  // ── Salud ─────────────────────────────────────────────────────────────────
  hasCurrentInjury?:      boolean;
  currentInjuryLocation?: string;
  currentInjuryIntensity?: number;    // 1–10
  currentInjuryMovements?: string;    // gestos/movimientos que duelen
  hadPastInjuries?:       boolean;
  pastInjuriesDetail?:    string;
  takesMedication?:       boolean;
  medicationDetail?:      string;
  recentSurgery?:         boolean;
  recentSurgeryDetail?:   string;
  smokesAlcoholSubstances?: string;   // tabaco/alcohol/otras sustancias, texto libre
  sunExposureWeekly?:     string;
  // ── Nutrición ─────────────────────────────────────────────────────────────
  dietType:           DietType;
  targetCalories:     number;
  macroSplit:         MacroSplit;     // percentages (hc+prot+grasa = 100)
  macroGrams:         MacroGrams;     // computed grams/day
  appetitePeakTime?:      string;     // momento del día con más apetito
  dietSince?:             string;     // desde cuándo sigue dieta vegana/vegetariana
  hadOverweightHistory?:  boolean;
  foodRelationshipGood?:  boolean;
  foodRelationshipReason?: string;    // por qué, si la relación no es buena
  eatsTooFast?:           boolean;
  supplements?:           SupplementEntry[];
  weightTendency?:        string;     // tendencia a ganar/perder peso, texto libre
  neckCm?:                number;
  waistCm?:               number;
  hipCm?:                 number;
  // ── Alimentos ─────────────────────────────────────────────────────────────
  likedFoods:         string[];
  dislikedFoods:      string[];
  /** Los caprichos que el atleta quiere meter en su plan (11-2026, Dani). Los
   *  apunta él en Perfil › Preferencias y el coach los ve al poner el extra
   *  fijo de una comida. Ver `utils/caprichos.ts`. */
  caprichos?:         CaprichoDelAtleta[];
  allergies:          string[];
  /* Condiciones de salud que hacen que una receta entera no sea apta (celiaquía,
     intolerancias, embarazo…). Son los códigos `forbiddenFor` del recetario, ver
     `utils/dietaryRestrictions.ts`. Antes esto se contestaba dentro de
     `allergies` como texto libre y no filtraba NADA: el filtro de alergias busca
     la palabra dentro del nombre de los ingredientes, y "gluten" no aparece en
     "Seitán". Los perfiles antiguos no lo tienen; para ellos se deduce del texto
     de `allergies` con `conditionCodesFromText`. */
  healthConditions?:  DietaryRestrictionCode[];
  // ── Comidas ───────────────────────────────────────────────────────────────
  mealCount?:         number;         // 3 | 4 | 5 | 6 (ver CONTEOS_COMIDAS)
  meals?:             OnboardingMeal[];
  // ── Cocina ────────────────────────────────────────────────────────────────
  /* `cookingLevel`, `breakfastVariety` y `lunchVariety` se preguntaban aquí y
     no los leía NADIE: se guardaban, se pintaban en la ficha y ahí morían. Tres
     preguntas obligatorias del alta que el atleta contestaba creyendo que
     afinaban su plan. Se retiraron el 2026-09-05 (decisión de Dani: mejor
     quitar la pregunta que fingir que hace algo). Los documentos antiguos de
     Firestore conservan los campos; simplemente se ignoran. */
  cookingMaxTime?:    number;         // minutes
  /** «¿Quieres recetas rápidas de supervivencia en tu menú?». Con más de 15
   *  min el generador adelanta las Rápidas; con ≤15 ya son las únicas que
   *  entran (ver `superaElTiempo`), así que la respuesta no cambia nada ahí. */
  quiereRapidas?:     boolean;
  menuVariety?:       number;         // 1–5, preference for the auto-generated weekly menu (1=repetitive, 5=max variety)
  batchCookingPreferred?: boolean;    // prefers cooking the whole week's meals in one session
  preferredDishTypes?: string[];      // dish types the athlete wants more of (see utils/dishTypes)
  excludedDishTypes?: string[];       // dish types the athlete wants to avoid
  // ── Entrenamiento ─────────────────────────────────────────────────────────
  equipment:          string[];
  favoriteExercises:  string[];
  hatedExercises:     string[];
  experienceLevel:    ExperienceLevel;
  injuries:           string;
  oneRepMaxTotal?:        number;     // press banca + sentadilla + peso muerto
  progressFrequency?:     ProgressFrequency;
  techniqueLevel?:        TechniqueLevel;
  currentMotivation?:     number;     // 1–10
  muscleGroupsToImprove?: string;
  /** Días a la semana que PUEDE entrenar, y minutos de los que dispone por
   *  sesión. Son las dos primeras cosas que hacen falta para programar un
   *  mesociclo y no estaban en ninguna parte del alta: vivían solo como
   *  preguntas sueltas de la plantilla del coach, que rellenaba él a mano. */
  availableDaysPerWeek?:  number;
  sessionMaxMinutes?:     number;
  /* 03-09. Hasta dónde quiere llegar la persona, y en qué se deja ayudar.
     Es la diferencia entre alguien que quiere que le digan qué comer y punto, y
     alguien dispuesto a tocar su alimentación y su descanso — y decide el tono
     del acompañamiento entero, no solo el plan. Se le pregunta a él porque
     suponerlo por su cuenta es lo que hace que un coach empuje donde no le han
     dado permiso. */
  /** 'solo_fisico' | 'abierto' | 'cambio_vida' */
  lifestyleScope?:        string;
  /** Áreas concretas en las que acepta que le metan mano (ver LIFESTYLE_AREAS). */
  lifestyleAreas?:        string[];
  restDayActive?:         boolean;
  restDayActiveDetail?:   string;
  sittingHoursPerDay?:    number;
  stressReason?:          string;     // motivo del nivel de estrés (complementa la plantilla)
  // ── Descanso ──────────────────────────────────────────────────────────────
  sleepDeficitCauses?:    string[];   // checkboxes: cuesta dormir / estrés / pensamientos / ansiedad / duerme pero no descansa
  sleepRoutineOrScreen?:  SleepRoutineOrScreen;
  sleepMedication?:       boolean;
  sleepMedicationDetail?: string;
  // ── Meta ──────────────────────────────────────────────────────────────────
  completedAt:        string;         // ISO timestamp
  extraAnswers?:      Record<string, string | number>;
}

export type OnboardingSection = 'entrenamiento' | 'nutricion' | 'descanso';

export interface OnboardingTemplateQuestion {
  id: string;
  label: string;
  section: OnboardingSection;
  type: 'numeric' | 'scale' | 'choice' | 'text';
  options?: string[];
  unit?: string;
  scaleMin?: number;
  scaleMax?: number;
}

export interface OnboardingTemplate {
  coachEmail: string;
  questions: OnboardingTemplateQuestion[];
}

// ─── DIET ─────────────────────────────────────────────────────────────────────

export interface DietItem {
  category: FoodCategory;
  foodLabel: string;
  quantity: number;   // multiples of 0.25 (e.g. 0.25, 0.5, 1, 1.25)
  /** Gramos de ALIMENTO que pesa UN intercambio de este ítem.
   *
   *  Se pone al crearlo desde una receta o desde el banco, y es lo que hace que
   *  60 g de pan sigan siendo 60 g al pasar a intercambios. Per-intercambio y
   *  no absoluto a propósito: los gramos son `baseGrams × quantity`, así que
   *  los escaladores que ya existen (handleUpdateQuantity, escalarReceta) mueven
   *  `quantity` y los gramos les siguen solos, sin tener que acordarse de nada.
   *
   *  NO confundir con GRAMS_PER_EXCHANGE (utils/nutritionConstants.ts), que son
   *  gramos de MACRO: mezclar las dos tablas es lo que convertía 60 g de pan en
   *  40 o en 70 según la receta. Ver utils/conversionNutricional.ts y
   *  docs/gramos-e-intercambios.md.
   *
   *  Ausente en todo lo guardado antes de 09-2026: entonces se deriva del banco,
   *  igual que se hacía hasta ahora. */
  baseGrams?: number;
  originRecipeId?: string; // set when the item was added via "Usar receta" — scopes "Cambiar comida"
  /** Puesto aquí automáticamente al marcar una comida del menú semanal como
   *  hecha: `${día}_${idComidaDelMenu}`. Es lo que evita contar dos veces si se
   *  marca y desmarca, y lo que permite quitar exactamente lo que se puso sin
   *  tocar lo que el atleta apuntó a mano. Ver utils/registroDesdeElMenu.ts. */
  origenMenu?: string;
  /** Factor acumulado con el que se ha escalado la receta de la que sale este
   *  ítem. 1 o ausente = ración tal cual.
   *
   *  Se guarda porque deducirlo de los intercambios no siempre funciona: un
   *  toque del stepper son 0,25, y en un plato de 5,5-6 intercambios eso es un
   *  4,2 % que `factorDeReceta` descarta como ruido de redondeo — y el ruido
   *  llega también a 0,25, así que por tamaño son indistinguibles. Medido el
   *  16-09-2026: le pasaba al 9,1 % del recetario. Ver `escalaDeReceta`. */
  escala?: number;
  /** Hora "HH:mm" a la que se apuntó, en «Día flexible» (utils/diaFlexible.ts):
   *  ahí no hay comidas con las que ordenar, así que la lista de "Lo que voy
   *  comiendo" se ordena por esto. Ausente en un día "por comidas" normal —
   *  ahí el orden lo da la comida en la que vive el ítem, no la hora. */
  hora?: string;

  // ─── Diario de alimentos (D-02) ──────────────────────────────────────────
  // Lo que sabemos de un alimento apuntado que NO viene solo del banco de
  // intercambios: un producto escaneado, uno personal… Todo opcional: lo
  // guardado antes no lo trae y se lee igual.

  /** De dónde sale: tu banco, un alimento personal, Open Food Facts o una receta. */
  origen?: { tipo: 'catalogo' | 'personal' | 'off' | 'receta'; id?: string; codigo?: string };
  marca?: string;
  /** Gramos reales que comió. Solo en la PRIMERA línea de un producto repartido
   *  en varias categorías (ver `lineaId`), para no contarlos dos veces. */
  gramos?: number;
  /** Nutrientes de esa ración, congelados al apuntarla. `null` = el producto no
   *  los declara completos («datos incompletos»): no se inventan. Igual que
   *  `gramos`, solo en la primera línea del producto. Ausente = alimento del
   *  banco, cuyos kcal y macros se derivan de sus intercambios. */
  nutrientes?: { kcal: number; p: number; hc: number; g: number } | null;
  /** Enlaza las líneas por categoría de UN mismo producto (un yogur proteico
   *  son «1 PROT» + «0,25 GRASA»): la pantalla las pinta como una fila y
   *  borrarla las quita todas. Ver utils/productoAIntercambios.ts. */
  lineaId?: string;
  /** Resto de nutrientes de la ración, congelados como `nutrientes` y solo en la
   *  primera línea: fibra, azúcares, saturada y sal en gramos; `m` son
   *  micronutrientes con las claves y unidades de `data/micronutrients.ts`.
   *  Solo está lo que el producto declara: ausente = no declarado, no cero. */
  extras?: { f?: number; az?: number; sat?: number; sal?: number; m?: Record<string, number> };
  /** Receta de la que sale este ingrediente cuando se apuntó desglosada (modo
   *  «Calorías y macros»): cada ingrediente es su propia línea, editable, y la
   *  pantalla las agrupa bajo el nombre del plato. Ver utils/recetaDesglosada.ts. */
  receta?: { id: string; nombre: string };
}

/** Una receta camino de «Mi plan», con lo que se come de ella ya resuelto.
 *
 *  `items` lo rellena quien SÍ sabe la ración exacta: «Mi menú» conoce la
 *  escala servida y los extras de esa comida. Sin `items`, se derivan de la
 *  receta cruda, que es lo correcto cuando se añade desde el recetario.
 *  Ver utils/conversionNutricional.ts e itemsDeComidaDelMenu. */
export interface RecetaPendiente {
  recipe: Recipe;
  items?: DietItem[];
  /** Escala elegida en la ficha del Recetario (×0,25–×3). `recipe` va SIN
   *  escalar: la escala se aplica al desglosarla en el diario. */
  escala?: number;
}

export interface DietMeal {
  id: string;
  name: string;
  items: DietItem[];
  target?: Record<FoodCategory, number>; // per-meal exchange targets (optional, set by coach)
  /** Franja horaria: 1=Desayuno 2=Media mañana 3=Comida 4=Merienda 5=Cena.
   *  Misma escala que OnboardingMeal.intakeType y MenuMeal.slot (utils/menuEngine.ts).
   *  Ausente en dietas antiguas — se resuelve con utils/mealDistribution.ts:resolveSlots(). */
  slot?: number;
  /** Ingesta pegada al entreno (pre/post) — como mucho una por dieta. El
   *  reparto automático (utils/mealDistribution.ts) sesga hidratos hacia ella. */
  aroundTraining?: boolean;
  /** Comida libre programada por el coach para ese día (ver NutritionProgram.comidasLibres). */
  libre?: boolean;
}

export interface Diet {
  id: string;
  athleteId: string;  // email
  name: string;
  budget: Record<FoodCategory, number>; // total exchanges per category for the day
  /** Objetivo del día en kcal y gramos (10-2026). Manda sobre `budget`, que
   *  se sigue escribiendo para los binarios viejos; leer con `objetivoDeDieta`. */
  objetivo?: Macros;
  meals: DietMeal[];
  coachNote?: string;
  isDraft?: boolean;
  selfManaged?: boolean; // true = created by the athlete in "Mis Dietas", private to them
  /** true = guardada desde "Guardar como menú" (una plantilla de un día
   *  completo para repetir más adelante), no una dieta que el atleta esté
   *  usando activamente. Vive como un Diet más (mismo CRUD, misma sheet
   *  "Mis dietas") pero en su propio grupo "Tus menús guardados". */
  menuTemplate?: boolean;
}

export type WeekDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface AthleteDietConfig {
  athleteId: string;        // email
  activeDietIds: string[];  // which of their diets are enabled in the tracker
  weeklySchedule?: Partial<Record<WeekDay, string | null>>; // day → dietId or null (libre)
}

// Doc id = `${athleteId}_${date}`. One log per athlete per day; doneItemIds keys
// match NutritionScreen's in-memory item keys (`${mealId}_${itemIdx}`) so the
// persisted state can be loaded straight into the existing itemStates shape.
export interface DietCompletionLog {
  id: string;
  athleteId: string;  // email
  date: string;        // YYYY-MM-DD
  dietId: string;
  doneItemIds: string[];
  /** Agua bebida ese día (ml) y raciones de verdura/fruta, si las apunta. */
  aguaMl?: number;
  racionesVegetales?: number;
  /**
   * Lo que el atleta comió ESE día, congelado en el propio día (09-2026).
   *
   * Antes el día no guardaba comidas: guardaba solo marcas de "hecho"
   * (`doneItemIds`) que apuntaban por posición —`${mealId}_${idx}`— a las
   * comidas de la dieta `dietId`. Eso tenía dos consecuencias malas:
   *
   *  · El historial mentía. La dieta es un documento vivo: si el martes cambias
   *    el arroz por pasta, el lunes —que apuntaba a la misma dieta— pasaba a
   *    decir que comiste pasta. No había forma de ver de verdad qué comiste el
   *    lunes, ni de corregirlo.
   *  · Cambiar de dieta dejaba el registro huérfano: las claves apuntaban a
   *    `mealId`s que ya no existían y el día aparecía vacío aunque estuviera
   *    registrado (de ahí el "he registrado la comida y al volver no está").
   *
   * Ahora el día es el documento: `meals` es la lista real de ese día y
   * `doneItemIds` sigue indexando sobre ella con las mismas claves. Los días
   * anteriores a este cambio no lo traen — `dietDelDia()` (utils/diaDeDieta.ts)
   * cae a la dieta de `dietId` para ellos, así que el histórico viejo se sigue
   * leyendo igual.
   */
  meals?: DietMeal[];
  /** Cupo de intercambios pautado ese día. Igual que `meals`: se congela para
   *  que el histórico no se mueva si luego le cambias el cupo al atleta. */
  budget?: Record<FoodCategory, number>;
  /** Objetivo de ese día en kcal y gramos (10-2026). Congelado igual que
   *  `budget`, que manda solo si falta este. Leer con `objetivoDelRegistro`. */
  objetivo?: Macros;
  /** «Día flexible» de antes de 10-2026: ya no existe (Dani, 26-10-2026). Los
   *  días guardados así se leen como un día normal con una sola comida. */
  modoFlexible?: boolean;
  /** Cuándo se guardó por última vez (ISO). Lo pone `saveDietCompletionLog` y
   *  sirve para decidir, al reabrir la app, si manda el día que hay en el móvil
   *  o el del servidor — ver `db/registroDelDia.ts`. Los días anteriores a
   *  09-2026 no lo traen. */
  updatedAt?: string;
}

/* ── Plan de la semana (cocina en tandas, 30-10-2026) ──────────────────────
   Quien cocina de golpe no lleva un diario: apunta lo que va a comer esa
   semana —los táperes de la tanda, lo de cada día, lo suelto— y la app le
   suma las macros contra el objetivo de los siete días. Se da por hecho que lo
   cumple. Doc id = `${athleteId}_${lunes}`. Ver utils/planSemanal.ts. */
export type GrupoDelPlan = 'tanda' | 'cadaDia' | 'suelto';

export interface PlatoDelPlan {
  id: string;
  nombre: string;
  origen: { tipo: 'receta'; id: string } | { tipo: 'alimento'; id: string };
  /** Gramos de una ración (alimentos). Las recetas van por raciones de la receta. */
  gramos?: number;
  /** kcal y gramos de UNA ración, congelados al apuntarla. */
  macros: Macros;
  /** Cuántas veces se come en la semana (táperes, días…). */
  veces: number;
  grupo: GrupoDelPlan;
}

export interface PlanSemanal {
  id: string;
  athleteId: string;  // email
  /** Lunes de la semana (YYYY-MM-DD). */
  semana: string;
  platos: PlatoDelPlan[];
  /** Sesiones de esta semana que el atleta va a hacer FUERA de su gimnasio
   *  (ids de `WorkoutAssignment`), marcadas por él desde Rutinas (17-11-2026).
   *  Al empezar una de ellas, la sesión arranca ya como «fuera». Ver
   *  `WorkoutLog.fuera`. Va aquí porque el atleta puede escribir este documento
   *  sin reglas nuevas: en `workoutAssignments` solo puede cambiar el estado. */
  sesionesFuera?: string[];
  updatedAt?: string;
}

export interface NutritionPhase {
  id: string;
  name: string;
  weeks: number;
  dietId: string;
  targetWeight?: number; // kg at end of phase; undefined = not projected
  /**
   * Ritmo objetivo en kg/semana: +0,2 para ganar, −0,5 para perder.
   *
   * Cuando está puesto, `weeks` se DERIVA de él y del peso objetivo — que es
   * como piensa un entrenador: «quiero que llegue a 82 kg subiendo 200 g por
   * semana», no «esta fase dura 10 semanas» (auditoría §12-§14). Permite
   * ritmos distintos por tramo: 87→79 rápido, 79→74 más despacio, 74→70 al
   * mínimo.
   *
   * Sin él, manda `weeks` como siempre: los programas de antes no se tocan.
   * Ver utils/ritmoDePeso.ts.
   */
  targetRateKgWeek?: number;
  targetKcal?: number;   // kcal/day objective driving the deficit/surplus calc; undefined = derive from the linked diet's exchange budget
  /**
   * Tipo de fase nutricional (Roadmap → Calendario, coach): decide el color
   * del bloque. `undefined` = el coach no lo ha marcado — `clasificarFaseNutricion`
   * (utils/roadmapCalendar.ts) lo deduce del delta de `targetKcal` contra la
   * fase anterior; sin fase anterior con la que comparar, color neutro.
   */
  phaseType?: NutritionPhaseType;
  /**
   * Objetivo corporal de la fase (Volumen, Déficit, Pérdida acelerada, Salida
   * de déficit, Mantenimiento, Recomposición). Decide el rango de ritmo con el
   * que se verifica el peso en Revisión › Cuerpo. Al marcarlo se rellena
   * también `phaseType` (el color), así que quien solo lee `phaseType` sigue
   * funcionando. Sin él, se deduce — ver utils/objetivoDeFase.ts.
   */
  objetivo?: ObjetivoCorporalTipo;
  /**
   * Hoja de periodización (30-10-2026, Dani): qué fija el coach.
   *  · 'ritmo': fija ritmo (`ritmoPctSem`) y `weeks`; `targetWeight` SALE
   *    SOLO y se guarda calculado para que el resto del motor no cambie.
   *  · 'peso' (o ausente): lo de antes, peso objetivo + ritmo → semanas.
   */
  modo?: 'ritmo' | 'peso';
  /** Ritmo en % del peso por semana, con signo (−0,55 = bajar). Se guarda
   *  también su equivalente en `targetRateKgWeek`. */
  ritmoPctSem?: number;
  /** Macros por kg de peso; los hidratos son el resto hasta `targetKcal`. */
  proteinaGKg?: number;
  grasaGKg?: number;
  /** Pasos/día al empezar la fase (se escribe en `pasosPorSemana` al guardar). */
  pasos?: number;
  /** Cardio pautado de la fase, solo informativo para el atleta. */
  cardio?: { sesiones: number; zona?: string; minutos?: number };
  /** Escalones: cada N semanas, ±kcal (y ±pasos). Los propone la hoja y los
   *  confirma el coach; al confirmarlos se escriben en `cambiosSemana` y
   *  `pasosPorSemana`, que es lo que lee el día del atleta. */
  escalon?: { cadaSemanas: number; kcal: number; pasos?: number };
  /** Días altos y bajos de hidratos (11-2026): el día que entrena come `altoG`
   *  g de hidratos más y el día de descanso los que hagan falta menos para que
   *  la MEDIA de la semana siga siendo la de la fase. Se cuenta con los entrenos
   *  reales de cada semana; `diasEntreno` es lo previsto (vista previa y reserva).
   *  Gana al `ciclado` del programa en las semanas de esta fase. */
  ciclado?: { altoG: number; diasEntreno: number };
  /** Para qué es esta fase, con las palabras del coach; el atleta lo lee en su Road map. */
  paraQue?: string;
}

/** Plantilla de periodización del coach (coachSettings/plantillasPeriodizacion). */
export interface PlantillaPeriodizacion {
  id: string;
  nombre: string;
  fases: PlantillaFase[];
}
export type PlantillaFase = Pick<NutritionPhase, 'name' | 'objetivo' | 'weeks' | 'ritmoPctSem' | 'proteinaGKg' | 'grasaGKg' | 'pasos' | 'cardio' | 'escalon' | 'ciclado' | 'paraQue'>;

// Mismos 3 tipos que usa el color de fase de nutrición del Roadmap → Calendario.
export type NutritionPhaseType = 'deficit' | 'mantenimiento' | 'superavit';

/**
 * Día de recarga suelto dentro de la periodización — el clásico refeed de un
 * día en mitad de un déficit, o la carga de hidratos antes de una sesión de
 * pierna dura.
 *
 * Vive en el PROGRAMA y no dentro de la fase a propósito. Las fases se definen
 * por número de semanas desde `startDate`, no por fechas: guardar un refeed
 * con fecha absoluta dentro de una fase lo dejaría huérfano en cuanto el coach
 * alargue o acorte cualquier fase anterior. Un refeed es un evento de
 * calendario, y va donde vive el calendario.
 */
export interface RefeedDay {
  date: string;        // YYYY-MM-DD
  /** Dieta que manda ESE día, por encima del calendario semanal del atleta.
   *  Sin ella el refeed es solo una marca en el calendario del coach. */
  dietId?: string;
  /** Lo que el coach quiere que el atleta lea ese día ("sube 500 kcal de HC"). */
  note?: string;
}

export interface NutritionProgram {
  athleteId: string;          // email, also the Firestore doc id
  startDate: string;          // YYYY-MM-DD
  phases: NutritionPhase[];
  lastSeenPhaseId?: string;   // tracks when athlete saw the phase change banner
  refeedDays?: RefeedDay[];   // recargas sueltas — ver RefeedDay
  /** Ajustes de intercambios programados por semana del programa (barra de
   *  semanas de la periodización). Se acumulan desde su semana, o valen solo
   *  esa si `solo`. Se aplican sobre la dieta que toque cada día, sea de la
   *  fase que sea. Ver utils/semanasNutricion.ts. */
  cambiosSemana?: CambioNutricionSemana[];
  /** Semanas del programa de mantenimiento (diet break): el objetivo del día
   *  sube `mantenimientoG` g de hidratos (100 g = 400 kcal si no se dice). Hasta
   *  el 26-10-2026 era +1 intercambio de HC por comida, que con una dieta sin
   *  comidas no subía nada y con cinco sumaba 500 kcal. */
  semanasMantenimiento?: number[];
  mantenimientoG?: number;
  comidasLibres?: ComidaLibre[];
  suplementos?: Suplemento[];
  /** Hidratos distintos según si ese día entrena o descansa (días altos/bajos). */
  ciclado?: CicladoPorEntreno;
  /** Objetivo de pasos desde una semana del programa (manda el último que haya empezado). */
  pasosPorSemana?: { semana: number; pasos: number }[];
  /** Reglas que PROPONEN un ajuste cuando el peso no va al ritmo (nunca se aplican solas). */
  reglasPeso?: ReglaDePeso[];
  /** Proteína mínima en g por kg de peso; por debajo, la barra avisa. Por defecto 1,6. */
  proteinaMinGKg?: number;
  /** Mínimos diarios de hábitos que el atleta apunta en su día. */
  minimos?: { aguaL?: number; raciones?: number };
}

/** «Si en N semanas seguidas baja menos de X kg/semana, propón −1 hidrato». */
export interface ReglaDePeso {
  id: string;
  /** 'bajar' = fase de pérdida (vigila que baje lo suficiente); 'subir' = volumen. */
  tipo: 'bajar' | 'subir';
  /** kg/semana mínimos (en positivo). */
  ritmoMinimo: number;
  semanas: number;
  cat: MacroAjustable;
  /** Intercambios (en positivo); el signo lo pone el tipo. Equivalente de
   *  `gramos` para binarios viejos. */
  cantidad: number;
  /** Gramos del macro (en positivo), 10-2026. Mandan sobre `cantidad`. */
  gramos?: number;
}

export interface CicladoPorEntreno {
  desde: number;
  hasta?: number;
  /** Intercambios de HC a sumar (o restar) el día que tiene sesión asignada; van a la comida pegada al entreno si la hay. */
  entreno: number;
  /** Ídem los días sin sesión. */
  descanso: number;
  /** Gramos de hidratos (10-2026); mandan sobre `entreno`/`descanso`, que
   *  quedan como su equivalente para binarios viejos. */
  entrenoG?: number;
  descansoG?: number;
}

export type MacroAjustable = 'HC' | 'PROT' | 'GRASA';

/** +/− gramos de un macro en el día (10-2026). `delta` es su equivalente en
 *  intercambios, que se sigue escribiendo para binarios viejos y para ajustar
 *  los alimentos del plan; `slot` (de cuando había reparto por comidas) solo
 *  dice en qué comida del plan se nota. */
export interface AjusteDeComida {
  slot?: number;   // 1=Desayuno … 5=Cena, misma escala que DietMeal.slot
  cat: MacroAjustable;
  delta: number;
  /** Gramos del macro; mandan sobre `delta`. */
  gramos?: number;
}

export interface CambioNutricionSemana {
  semana: number;  // semana del programa, 1-indexada desde startDate
  solo?: boolean;
  ajustes: AjusteDeComida[];
}

export interface ComidaLibre {
  dia: WeekDay;
  slot: number;
  desde: number;
  hasta?: number;
}

export interface Suplemento {
  id: string;
  nombre: string;
  dosis?: string;
  momento?: string;
  desde?: number;
  hasta?: number;
}

export interface RoadmapItem {
  id: string;
  title: string;
  description?: string;
  type: 'objetivo' | 'hito' | 'nota';
  lane: 'entreno' | 'nutricion' | 'movilidad' | 'general';
  startDate?: string;   // YYYY-MM-DD
  targetDate?: string;  // YYYY-MM-DD
  status?: 'pendiente' | 'en_progreso' | 'logrado';
}

export interface Roadmap {
  athleteId: string;    // email, also Firestore doc id
  items: RoadmapItem[];
  planPhases?: PlanPhase[];   // fases macro por progresión; ausente en docs antiguos
  levelLadder?: LevelLadder;  // undefined → usar DEFAULT_LEVEL_LADDER
  challengeConfig?: ChallengeConfig;
  /**
   * Fechas ISO que el coach marcó como "Destacar día" desde el sheet del
   * Roadmap → Calendario — independiente de los días que el propio calendario
   * ya destaca solo (cambio de mesociclo, cambio de fase de nutrición, hito).
   * `undefined` = ninguna marcada a mano todavía.
   */
  highlightedDays?: string[];
}

// Configuración de retos por atleta (dentro del doc roadmap).
export interface ChallengeConfig {
  // Ejercicios en los que se pueden proponer retos de carga; undefined/vacío →
  // fallback a los básicos por keyword (BASIC_LIFT_KEYWORDS).
  liftExerciseIds?: string[];
  /** Nivel de retos fijado a mano por el coach. Sin él se calcula de la
   *  antigüedad y la experiencia del alta (`nivelDeRetos`). */
  nivel?: NivelDeRetos;
}

// ─── PLAN PHASES ──────────────────────────────────────────────────────────────
// Fases macro del asesoramiento por PROGRESIÓN, no por tiempo (metodología del
// coach). El paso de fase lo decide el coach manualmente; la app solo informa
// del % de avance de las métricas objetivo de la fase actual.

export type PhaseMetricKind =
  | 'peso'            // llegar a X kg
  | 'peso_perdido'    // perder X kg desde el inicio
  | 'sentadilla_xbw'  // e1RM sentadilla ÷ peso corporal ≥ X
  | 'pasos_media'     // media diaria de pasos ≥ X
  | 'adherencia'      // adherencia semanal a la dieta ≥ X %
  | 'manual';         // el coach lo marca a mano (sin datos en la app)

export interface PhaseMetricTarget {
  id: string;
  kind: PhaseMetricKind;
  label: string;            // "Bajar a 82 kg", "Sentadilla 1.25x peso corporal"
  targetValue?: number;
  unit?: string;            // 'kg' | 'xBW' | 'pasos' | '%'
  manualDone?: boolean;     // solo kind 'manual'
}

export type WeightDirection = 'deficit' | 'superavit' | 'mantenimiento';

export interface PlanPhase {
  id: string;
  order: number;
  name: string;             // "Pérdida de grasa", "Recomposición"…
  motto?: string;           // frase motivadora corta
  description?: string;
  color: string;            // de PHASE_COLORS (theme.ts)
  icon: string;             // material symbol
  status: 'futura' | 'actual' | 'completada';
  startedAt?: string;       // YYYY-MM-DD
  completedAt?: string;
  metrics: PhaseMetricTarget[];
  exitCriteria?: string;    // texto libre: qué hace falta para pasar de fase
  // Datos para generar la periodización nutricional desde las fases del plan.
  suggestedWeeks?: number;       // duración orientativa (las fases van por progresión)
  weightDirection?: WeightDirection;
  weightRateKgWeek?: number;     // magnitud kg/semana; el signo lo da weightDirection
  nutritionPhaseId?: string;     // NutritionPhase generada/enlazada (`nph_${id}`)
}

// ─── LEVEL LADDER ─────────────────────────────────────────────────────────────
// Escalera vertical de niveles con nombres motivadores. Un nivel se alcanza
// cuando se cumplen TODOS sus criterios; una vez alcanzado no se pierde
// (achievedLevelIds persiste el logro).

export type LevelCriterionKind =
  | 'peso_perdido_kg'     // kg perdidos desde el peso inicial
  | 'sentadilla_xbw'      // e1RM del ejercicio ÷ peso corporal ≥ target
  | 'pasos_media_diaria'  // media diaria de pasos (4 semanas) ≥ target
  | 'manual';             // verificado por el coach (flexiones, dominadas…)

export interface LevelCriterion {
  id: string;
  kind: LevelCriterionKind;
  label: string;              // "10 dominadas estrictas", "Sentadilla 1x peso corporal"
  targetValue?: number;       // no aplica a 'manual'
  exerciseNameMatch?: string; // sentadilla_xbw: substring del nombre del ejercicio
  manualDone?: boolean;       // el coach lo marca al verificarlo
}

export interface LadderLevel {
  id: string;
  order: number;              // 0 = base
  name: string;               // "Club" → "Hombre Sano" → …
  icon: string;
  criteria: LevelCriterion[]; // deben cumplirse TODOS
}

export interface LevelLadder {
  levels: LadderLevel[];
  achievedLevelIds?: Record<string, string>; // levelId → YYYY-MM-DD en que se logró
}

// ─── WEEKLY CHALLENGES ────────────────────────────────────────────────────────
// Reto semanal del atleta. Doc ID determinista `${athleteId}_${isoWeek}` en la
// colección weeklyChallenges: garantiza un único reto por semana y hace
// idempotente la auto-generación (generate-on-read, sin backend).

export type ChallengeKind =
  | 'pasos_media'          // media diaria de pasos ≥ target
  | 'pasos_total'          // pasos totales de la semana ≥ target
  | 'carga_ejercicio'      // superar e1RM en un ejercicio concreto
  | 'reps_ejercicio'       // sacar N reps a un peso ya dominado (PR de reps)
  | 'adherencia_dieta'     // adherencia semanal ≥ target %
  | 'peso_objetivo'        // terminar la semana en ≤/≥ target kg (según baseline)
  | 'entrenos_completados' // completar los entrenos asignados de la semana
  | 'series_grupo'         // series fraccionales de un grupo muscular ≥ target
  | 'cardio_zona2'         // minutos acumulados en Zona 2 ≥ target
  | 'racha_registro'       // días con registro (peso/pasos/dieta) ≥ target — reto de hábito
  // Retos de rendimiento (28-10-2026): siempre sobre lo programado esa semana
  // en el mesociclo activo. Ver utils/retosDeRendimiento.ts.
  | 'amrap_serie'          // última serie de un ejercicio al máximo: reps ≥ target con atWeight
  | 'doble_progresion'     // llegar al tope del rango (o subir peso y volver al suelo)
  | 'record_reps'          // batir N récords de repeticiones a un peso
  | 'mas_reserva'          // mismo peso y reps que la última vez, con más RIR
  | 'supera_sesion'        // mejorar a la última vez en N ejercicios de una sesión
  | 'grupo_estancado'      // mejorar en N ejercicios de un grupo que no sube
  | 'rir_minimo'           // descarga / vuelta de parón: ninguna serie por debajo de minRir
  | 'custom';              // creado por el coach sin métrica automática

/** Nivel del atleta para elegir qué tipo de reto le toca (28-10-2026). Ver
 *  `nivelDeRetos` en utils/planDeLaSemana.ts. */
export type NivelDeRetos = 'arranque' | 'constancia' | 'rendimiento';

/** Marca de referencia de un ejercicio («la última vez») guardada en el reto,
 *  para que la evaluación no dependa de volver a leer el plan. */
export interface ReferenciaDeEjercicio {
  exerciseId: string;
  exerciseName: string;
  weight: number;
  reps: number;
}

/** De qué bloque y semana sale un reto de rendimiento. Lo pinta la tarjeta. */
export interface ContextoDeReto {
  bloque: string;              // «Hipertrofia 1»
  semana: number;              // vuelta del ciclo, 1-indexada
  semanas: number;             // vueltas totales del bloque
  tipoSemana?: 'test' | 'descarga' | 'puente' | 'paron' | 'evento';
  /** El ejercicio (o el grupo) del reto es de una zona con estrella del bloque
   *  (17-11-2026): la tarjeta añade «va con tu objetivo del bloque». */
  conObjetivo?: boolean;
}

// De qué registro habla un reto de racha (kind 'racha_registro').
export type ChallengeStreakSource = 'peso' | 'pasos' | 'dieta';

// Cómo de exigente es el objetivo respecto a lo que el atleta ya hace. Se
// calcula en challengeMemory a partir del historial y se guarda en el reto
// para que el coach vea a posteriori con qué listón se envió.
export type ChallengeDifficulty = 'suave' | 'justo' | 'ambicioso';

export interface WeeklyChallenge {
  id: string;               // `${athleteId}_${isoWeek}`
  athleteId: string;        // email
  isoWeek: string;          // '2026-W28'
  weekStart: string;        // YYYY-MM-DD (lunes)
  weekEnd: string;          // YYYY-MM-DD (domingo)
  kind: ChallengeKind;
  title: string;
  description: string;
  origin: 'coach' | 'auto';
  templateId?: string;
  metric: {
    unit: string;           // 'pasos' | 'kg' | '%' | 'sesiones' | 'series' | 'min' | 'días'
    target: number;
    baseline?: number;      // punto de partida (media previa, peso actual…)
    exerciseId?: string;    // carga_ejercicio | reps_ejercicio
    exerciseName?: string;  // snapshot para pintar sin lookup
    atWeight?: number;      // reps_ejercicio: peso al que hay que sacar las reps
    /** doble_progresion «toca subir»: vale cualquier peso POR ENCIMA de este. */
    subirDe?: number;
    muscleGroup?: MuscleGroup;    // series_grupo
    muscleLabel?: string;         // snapshot para pintar sin lookup
    streakSource?: ChallengeStreakSource; // racha_registro
    minRir?: number;              // mas_reserva | rir_minimo
    /** Sesión concreta del reto (supera_sesion, y donde el player enseña el
     *  aviso). Sin ella, vale cualquier sesión de la semana. */
    workoutId?: string;
    workoutName?: string;
    assignmentId?: string;
    sessionDate?: string;         // día programado de esa sesión
    mesocycleId?: string;         // entrenos_completados: solo cuenta este bloque
    sesiones?: number;            // rir_minimo: sesiones del bloque esa semana
    referencias?: ReferenciaDeEjercicio[]; // supera_sesion | grupo_estancado
  };
  status: 'activo' | 'conseguido' | 'fallido';
  progressValue?: number;   // snapshot de la última evaluación
  createdAt: string;        // ISO
  resolvedAt?: string;      // ISO
  // Metadatos del motor (docs viejos no los tienen). isMilestone permite contar
  // intentos fallidos de un mismo hito redondo para no reproponerlo eternamente.
  isMilestone?: boolean;
  difficulty?: ChallengeDifficulty;
  /**
   * Día (YYYY-MM-DD) en que el motor evaluó el progreso por última vez.
   *
   * Existe para no pagar el motor entero en cada apertura de la app. Desde
   * 09-2026 el reto es lo primero que se ve en Inicio, y `ensureWeeklyChallenge`
   * necesita el historial de pasos, pesajes, entrenos y comidas: sin ventana,
   * eso son cientos de lecturas (solo `stepLogs` son ~728 documentos a los dos
   * años). Si ya se evaluó hoy, se pinta el snapshot guardado y no se carga
   * nada. Los documentos anteriores a 09-2026 no lo llevan y se reevalúan.
   */
  evaluadoEn?: string;
  /** Bloque y semana de los retos de rendimiento. Docs viejos no lo llevan. */
  contexto?: ContextoDeReto;
}

// Plantilla de la biblioteca de retos del coach (colección challengeTemplates).
export interface ChallengeTemplate {
  id: string;
  ownerId: string;          // UID del coach
  kind: ChallengeKind;
  title: string;
  description: string;
  defaultTarget?: number;
  unit: string;
}

// Coach invites a new client by email (passwordless sign-in link). Doc id = email.
export interface Invite {
  id: string;          // = email
  email: string;
  invitedAt: string;   // ISO timestamp, overwritten on resend
  status: 'pending' | 'joined';
  joinedAt?: string;
}

export type PhotoView = 'front' | 'side' | 'back';

export interface ProgressPhoto {
  id: string;          // `${athleteId}_${date}_${view}`
  athleteId: string;   // email
  date: string;        // YYYY-MM-DD
  view: PhotoView;
  url: string;
  uploadedAt: string;  // ISO timestamp
}

export interface PhotoAssignment {
  id: string;
  athleteId: string;   // email
  schedule: QSchedule;
  startDate: string;   // YYYY-MM-DD
  views: PhotoView[];  // which views must be uploaded per occurrence
  active: boolean;
  createdAt: string;
}

export interface RecipeIngredient {
  foodLabel: string;
  category: FoodCategory;
  mode: DietMode;
  quantity: number; // multiples of 0.25
}

export interface RecetaIngrediente {
  name: string;
  quantity: number; // grams or units
}

export interface RecetaPaso {
  position: number;
  description: string;
  /** Lo que va DEBAJO del enunciado del paso. Casi todos los pasos del recetario
   *  original son del tipo "Coloca en un bol y mezcla bien:" seguidos de una
   *  lista ("El queso batido", "El cacao en polvo"…), y el importador se quedaba
   *  solo con el enunciado: 32.408 líneas de instrucciones tiradas en 6.308 de
   *  las 8.850 recetas, que quedaban como una frase acabada en dos puntos y
   *  nada más (07-09-2026). */
  items?: { position: number; description: string }[];
}

/* Recetas con ingredientes vinculados al catálogo por 100 g (N-05). La lógica
   está en utils/recetaVinculada.ts; los tipos viven aquí porque `Recipe` los usa. */
export type Palanca = 'hc' | 'proteina' | 'grasa';

export interface IngredienteVinculado {
  /** Posición del ingrediente en `ingredients` de la receta. */
  n: number;
  /** null = no cuenta (sal, especias, agua). */
  alimentoId: string | null;
  gramos: number;
  min: number;
  max: number;
  /** Qué macro mueve este ingrediente cuando el motor (N-06) ajusta la receta. */
  palanca?: Palanca;
  /** No se toca al ajustar. */
  fijo?: boolean;
  /** Copia de los valores por 100 g del alimento al calcular la receta. Con
   *  ella el ajuste (N-06) funciona en el móvil sin bajar el catálogo; se
   *  refresca con `vincularRecetas.ts recalcular`. */
  porCien?: { kcal: number; p: number; hc: number; g: number };
}

/** Un producto de la compra de una receta: cómo se llama en cada súper y en
 *  qué fijarse en la etiqueta. Lo pinta `recetario/QueComprar.tsx`. */
export interface ProductoDeCompra {
  /** Qué es, en corto: «Pasta», «Tomate frito». */
  producto: string;
  /** El nombre tal como viene en el envase, uno por supermercado. */
  marcas: { super: string; nombre: string }[];
  /** En qué fijarse en la etiqueta, por si no encuentra ese. */
  mirar?: string;
}

export interface VinculoDeReceta {
  ingredientes: IngredienteVinculado[];
  calculadoEn: string;
  /** Macros y kcal que tenía la receta antes de vincularla, para auditar o revertir. */
  antes?: { macros: MacrosCrudos | null; kcal: number | null; weight: number | null };
}

/** Macros en el formato del recetario original. */
export interface MacrosCrudos {
  carbohydrate: { grams: number; percentage: number };
  protein: { grams: number; percentage: number };
  fat: { grams: number; percentage: number };
}

export interface Recipe {
  id: string;
  ownerId: string;    // UID de Firebase, o el centinela del recetario importado (OWNER_RECETARIO en db/recipes)
  name: string;
  photoUrl?: string;
  // ── Coach / athlete builder ───────────────────────────────────────────────
  categories: string[];
  ingredients: RecipeIngredient[];
  extras: string[];
  steps: string[];
  // ── imported only fields (all optional) ────────────────────────────────────
  image?: string;
  ingredientsText?: RecetaIngrediente[];
  stepsText?: RecetaPaso[];
  /** Apartado «Qué comprar»: los productos del súper con los que se hace. */
  queComprar?: ProductoDeCompra[];
  macros?: { carb: number; prot: number; fat: number };
  kcal?: number;
  weight?: number;
  cookingTime?: number;
  difficulty?: number;
  tupper?: boolean;
  intakeTypes?: number[];
  categoria?: string;
  exchanges?: { HC: number; PROT: number; GRASA: number };
  /** Intercambios antes del redondeo a enteros, para auditar o revertir.
   *  Lo escribe scripts/redondearIntercambiosRecetas.mjs; no lo lee la app. */
  exchangesRaw?: { HC: number; PROT: number; GRASA: number };
  /** Códigos de régimen/patología para los que esta receta NO es apta —
   *  `forbiddenFor` del recetario original. Ver utils/dietaryRestrictions.ts.
   *  Ausente en las recetas importadas antes de que se recuperara este campo. */
  restrictions?: number[];
  /** Plato de «supervivencia»: rápido, pocos ingredientes y de supermercado.
   *  Pestaña «Básicas» del recetario. */
  basica?: boolean;
  /** Ingredientes vinculados al catálogo por 100 g (N-05, solo recetas base):
   *  de aquí salen sus macros. Ver utils/recetaVinculada.ts. */
  vinculo?: VinculoDeReceta;
  /** De dónde sale un plato que no es del recetario («Wetaca»). Solo informa. */
  fuente?: string;
  /** Plato que el coach le dejó a ESTE atleta (12-2026): vive entre sus recetas
   *  (`ownerId` = su UID), así que solo lo ve él y no entra en el menú de nadie más. */
  puestaPorCoach?: boolean;
}

export interface RecipeFavorites {
  athleteId: string; // email
  recipeIds: string[];    // favorites — surface more in the generator/swaps
  dislikedIds?: string[]; // "no me gusta" — hard-excluded from the generator/swaps
  /** Lo que contestó en el arranque de gustos (40 recetas «sí / no», 11-2026):
   *  pista suave para el generador, no fuerza ni excluye. Ver arranqueDeGustos.ts. */
  arranque?: ArranqueGuardado;
  /** Franjas (1–5) en las que el atleta quiere SOLO sus corazones
   *  («Personalizar mi menú», 12-2026). Ver utils/personalizarMenu.ts. */
  soloFavoritasEn?: number[];
}

// ─── WEEKLY MENUS ─────────────────────────────────────────────────────────────
// Recipe-first weekly menu generated by the coach from a client's exchange-type
// diets (Diet.budget) and their weeklySchedule. Athlete can swap meals freely
// within tolerance once published; see utils/menuEngine.ts for the generator.

export type BudgetVec = { HC: number; PROT: number; GRASA: number };

export interface MenuComplement {
  foodLabel: string;
  category: FoodCategory;
  /** Raciones del banco (la ración de referencia de ese alimento), múltiplos
   *  de 0,25. Es el mismo número que antes eran «intercambios». En los extras
   *  del catálogo (abajo) es 0: lo que cuenta son `gramos` y `macros`. */
  quantity: number;
  /** Extra del catálogo por 100 g (28-10-2026, Dani: «que la fruta sea exacta»):
   *  un alimento del catálogo en gramos reales, en piezas cuando tiene medida
   *  casera («1½ plátano»). `macros` son los de ESOS gramos, congelados al
   *  generar. Ausentes en los extras del banco de intercambios. */
  alimentoId?: string;
  gramos?: number;
  /** Piezas servidas (múltiplos de ½) cuando el alimento tiene medida casera. */
  piezas?: number;
  /** Nombre de la medida casera («unidad», «yogur», «rebanada»). */
  unidad?: string;
  macros?: Macros;
  /** Fruta que el coach pide en esa ingesta («plato + fruta», «solo fruta»,
   *  11-2026): no es un extra para cuadrar, así que reajustar el día la conserva. */
  obligatoria?: boolean;
  /** Extra fijo que el coach programó en esa ingesta (ingestaPersonalizada.ts):
   *  va siempre con `obligatoria`, y así se distingue de la fruta. */
  fijo?: boolean;
  /** Lo añadió el atleta (extra o capricho, 11-2026): no es de cuadrar, así
   *  que el reajuste del día no lo quita (utils/reajusteDelAtleta.ts). */
  delAtleta?: boolean;
  /** Lo puso el coach a mano en esa comida de ese día: no se rehace al cuadrar el día. */
  delCoach?: boolean;
}

/** Más ración de algo que la receta YA lleva: "+60g de arroz" en el arroz con
 *  pollo, en vez de colgarle dos tostadas al lado. Es la primera opción para
 *  cerrar lo que al plato le falta; los `MenuComplement` son el plan B, para
 *  cuando la receta no tiene nada de esa categoría que subir.
 *  Ver `utils/escalarIngrediente.ts`. */
export interface MenuRacionExtra {
  /** Nombre tal cual aparece en la receta ("Pechuga de pollo"). */
  ingrediente: string;
  /** Cómo se le llama al atleta ("pollo"). */
  nombre: string;
  category: FoodCategory;
  /** Raciones del banco, múltiplos de 0,25 (antes «intercambios»). */
  quantity: number;
  gramos: number;   // lo que hay que añadir, ya calculado
}

/** Gramos de cada ingrediente de una receta base ajustada a una comida (N-06),
 *  por su posición en la receta, y qué se cambió y por qué (para enseñarlo). */
export interface AjusteDeReceta {
  gramos: Array<{ n: number; gramos: number }>;
  cambios: Array<{ n: number; nombre: string; antes: number; despues: number; motivo: string }>;
}

/** El plato tal cual salió del generador, guardado la primera vez que el
 *  atleta (o el reajuste de su día) le cambia la ración: de aquí se parte
 *  siempre, para no acumular redondeos y poder volver a lo pautado. */
export interface PautadoDeComida {
  scale: number;
  macros: Macros;
  ajuste?: AjusteDeReceta;
  racionesExtra?: MenuRacionExtra[];
}

/** Los ingredientes del plato a medida del atleta (11-2026): más patata, menos
 *  aceite, o lo que cede el plato cuando le cuelga un capricho. Siempre A LA
 *  RACIÓN PAUTADA, para que la barra de ración siga escalando el plato entero
 *  sin deshacer la mezcla. Ver `utils/reajusteDelAtleta.ts`. */
export interface MezclaDelPlato {
  /** Gramos de CADA ingrediente vinculado, por su posición en la receta. */
  gramos: Array<{ n: number; gramos: number }>;
  /** Lo que suma el plato con esa mezcla (sin extras). */
  macros: Macros;
}

export interface MenuMeal {
  id: string;
  /** Lo que esta comida debería sumar, guardado al generar el día.
   *
   *  Se persiste porque el reparto del día entre comidas sale del perfil de
   *  hambre del onboarding (`slotsPorConteo`), que no viaja con el menú: sin
   *  esto, cualquier capa que quisiera saber cuánto cabe en una comida tendría
   *  que ADIVINARLO, y un tope adivinado recorta extras legítimos.
   *
   *  Es lo que hace cumplir la regla de los extras: solo rellenan lo que falta
   *  para llegar aquí (ver `topeDeExtra`). Ausente en los menús publicados
   *  antes de 09-2026, y en ese caso NO se recorta nada.
   */
  objetivo?: BudgetVec;
  /** Lo mismo en kcal y gramos (10-2026). Manda sobre `objetivo`, que se sigue
   *  escribiendo para binarios viejos. Leer con `objetivoDeLaComida`. */
  objetivoMacros?: Macros;
  slot: number; // intakeType 1-5
  name: string; // "Desayuno", "Comida"...
  recipeId: string;
  recipeName: string;  // denormalized so the viewer can render without a fetch
  recipeImage?: string;
  scale: number;       // 0.5-4.0, en pasos de 0.25 (ver MENU_SCALES)
  /** Receta base ajustada ingrediente a ingrediente (N-06) en vez de escalada
   *  entera: entonces `scale` es 1 y las cantidades salen de aquí. */
  ajuste?: AjusteDeReceta;
  exch: BudgetVec;      // exchanges already scaled (binarios viejos; manda `macros`)
  /** kcal y gramos del PLATO ya escalado (10-2026), sin extras. Leer con
   *  `macrosDelPlato`: en menús viejos se deduce de `exch`. */
  macros?: Macros;
  kcal: number;
  /** Acompañamientos: alimentos sueltos que cierran lo que el plato no llega a
   *  cubrir. Plan B de `racionesExtra`. */
  complements: MenuComplement[];
  /** Más ración de un ingrediente de la propia receta. Se intenta ANTES que un
   *  acompañamiento (ver `MenuRacionExtra`). */
  racionesExtra?: MenuRacionExtra[];
  // Athlete swapped an ingredient for a same-group equivalent (e.g. leche → bebida
  // de avena). Approximate equivalence, so exch/kcal are left unchanged; the viewer
  // renders `to` in place of `from`. See utils/ingredientSubstitutions.
  ingredientSwaps?: { from: string; to: string }[];
  /** Ingesta de «solo fruta» (11-2026): sin receta, la fruta va en `complements`. */
  soloFruta?: boolean;
  /** «Con cambios» del repaso del alta (12-2026): ingredientes de la receta que
   *  este atleta no quiere y que no tienen sustituto; el plato se sirve sin
   *  ellos (sus macros ya están restados de `macros` cuando la receta los trae).
   *  Ver `cambiosDePlato` en utils/repasoEnElMenu.ts. */
  sinIngredientes?: string[];
  /** Plato de legumbre en fase de volumen: va a media ración a propósito (el
   *  resto de la comida lo cubren las demás). El cierre del día no le sube la
   *  legumbre. */
  mediaRacion?: boolean;
  /** Ver `PautadoDeComida`. Ausente = nadie ha tocado la ración. */
  pautado?: PautadoDeComida;
  /** Ver `MezclaDelPlato`. Ausente = los ingredientes van como en lo pautado. */
  mezcla?: MezclaDelPlato;
  /** La ración la eligió el atleta («quiero más desayuno»): el reajuste de las
   *  demás comidas ya no la mueve. */
  racionDelAtleta?: boolean;
  /** El coach retocó este plato a mano en el menú (12-2026): gramos, ración o
   *  extras. Es lo pautado; ver `utils/platoDelCoach.ts`. */
  ajusteDelCoach?: boolean;
}

export interface MenuDay {
  day: WeekDay;
  dietId: string | null;
  dietName?: string;
  target: BudgetVec;   // snapshot of the linked diet's budget at generation time
  /** Objetivo del día en kcal y gramos al generar (10-2026). Manda sobre
   *  `target`. Leer con `objetivoDelDiaDeMenu`. */
  objetivo?: Macros;
  meals: MenuMeal[];
}

/** Lo que el atleta mueve en su día (ración de un plato, un extra o capricho):
 *  para la revisión del coach y para aprender su reparto. */
export interface MenuReajusteEntry {
  at: string; // ISO
  day: WeekDay;
  mealId: string;
  tipo: 'racion' | 'extra' | 'ingrediente';
  /** «Desayuno ×1 → ×1,25» o «Onza de chocolate». */
  texto: string;
  /** kcal de más (+) o de menos (−) que deja el día respecto al objetivo. */
  desvioKcal: number;
  /** Capricho que eligió él: cuenta para su tope semanal (libertadDelAtleta.ts). */
  capricho?: boolean;
}

export interface MenuSwapEntry {
  at: string; // ISO timestamp
  day: WeekDay;
  mealId: string;
  fromRecipeId: string;
  fromRecipeName: string;
  toRecipeId: string;
  toRecipeName: string;
  toScale: number;
  /** Lo cambió la app al guardar «Personalizar mi menú» («rehacer lo que me
   *  queda»), no el atleta plato a plato: no cuenta como gusto suyo. */
  automatico?: boolean;
}

export interface WeeklyMenu {
  id: string;
  athleteId: string; // email
  status: 'draft' | 'published' | 'archived';
  name: string;
  createdAt: string;
  publishedAt?: string;
  varietyLevel: number; // 1 (monotone) - 5 (max variety)
  batchCooking?: boolean; // true = generated to minimize distinct recipes so the athlete can cook the whole week at once
  days: MenuDay[];
  coachNote?: string;
  swapHistory: MenuSwapEntry[];
  reajustes?: MenuReajusteEntry[];
  /** Semana de la periodización con cuyos ajustes se generó (si había periodización). */
  semanaPrograma?: number;
}

// Athlete's tick-off of a published menu's meals. Kept in its own collection
// (doc id = `${athleteId}_${date}`) rather than reusing DietCompletionLog, so
// menu progress never mixes with the Intercambios tracker's per-item state and
// can't inflate that diet's adherence. Keys are `${day}_${mealId}`.
export interface MenuCompletionLog {
  id: string;
  athleteId: string;  // email
  date: string;        // YYYY-MM-DD
  menuId: string;
  doneMealKeys: string[];
  /** Igual que en `DietCompletionLog`: ver `db/registroDelDia.ts`. */
  updatedAt?: string;
}

// ─── MESOCYCLE ────────────────────────────────────────────────────────────────

export type MuscleGroup =
  | 'pecho' | 'dorsal' | 'trapecio'
  | 'deltoide_ant' | 'deltoide_lat' | 'deltoide_post'
  | 'biceps' | 'triceps' | 'antebrazo'
  | 'cuadriceps' | 'isquios' | 'gluteo' | 'aductores' | 'gemelo' | 'core'
  | 'lumbares' | 'rotadores';

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  pecho:         'Pecho',
  dorsal:        'Dorsal',
  trapecio:      'Trapecio',
  deltoide_ant:  'Deltoides ant.',
  deltoide_lat:  'Deltoides lat.',
  deltoide_post: 'Deltoides post.',
  biceps:        'Bíceps',
  triceps:       'Tríceps',
  antebrazo:     'Antebrazo',
  cuadriceps:    'Cuádriceps',
  isquios:       'Isquiotibiales',
  gluteo:        'Glúteo',
  aductores:     'Aductores',
  gemelo:        'Gemelo',
  core:          'Core',
  lumbares:      'Lumbares',
  rotadores:     'Rotadores (manguito)',
};

// T10 (18-08). Antes había cuatro copias de este mismo orden repartidas por
// MesocycleDashboard, MesocycleManager, MesocycleTemplateLibrary y
// ExerciseLibraryScreen (esta última como MACRO_MUSCLE_GROUPS) — exactamente
// por eso añadir un grupo nuevo era caro: había que tocar el mismo enum en
// cinco sitios. Un único origen de verdad.
export const MUSCLE_ORDER: MuscleGroup[] = [
  'pecho', 'dorsal', 'trapecio',
  'deltoide_ant', 'deltoide_lat', 'deltoide_post',
  'biceps', 'triceps', 'antebrazo',
  'cuadriceps', 'isquios', 'gluteo', 'aductores', 'gemelo', 'core',
  'lumbares', 'rotadores',
];

// Etiquetas cortas para tablas y gráficas estrechas (MesocycleDashboard). No
// son solo MUSCLE_LABELS truncado: "Delt.Ant" no es "Deltoides ant." cortado,
// es la abreviatura que ya se usaba.
export const MUSCLE_LABELS_SHORT: Record<MuscleGroup, string> = {
  pecho: 'Pecho', dorsal: 'Dorsal', trapecio: 'Trapecio',
  deltoide_ant: 'Delt.Ant', deltoide_lat: 'Delt.Lat', deltoide_post: 'Delt.Post',
  biceps: 'Bíceps', triceps: 'Tríceps', antebrazo: 'Antebrazo',
  cuadriceps: 'Cuáds', isquios: 'Isquios', gluteo: 'Glúteo',
  aductores: 'Aduct.', gemelo: 'Gemelo', core: 'Core',
  lumbares: 'Lumbares', rotadores: 'Rotad.',
};

export interface MuscleGroupConfig {
  series: number;          // 0..25 series semanales
  /**
   * Cuatro niveles (17-11-2026). En pantalla: ⭐ Especializar ('alta'),
   * ◑ Desarrollar ('media'), ⚪ Mantener ('baja', la mitad de lo que hacía) y
   * ⊘ Ignorar ('ignorar': 0 series y fuera de sugerencias, avisos y reparto).
   * Los tres primeros conservan su valor guardado de siempre: no hay migración.
   */
  priority: 'alta' | 'media' | 'baja' | 'ignorar';
}

export interface DayAssignment {
  group: MuscleGroup;
  series: number;
}

export interface DayPlan {
  assignments: DayAssignment[];
  totalSeries: number;
  dayType?: string; // etiqueta del reparto elegido (p.ej. "Torso", "Push") — solo visual
  /** El coach ordenó los grupos de este día a mano (29-10): al generar, la
   *  sesión sale en ESE orden y no en el de la guía del IH (`ordenarSesion`). */
  ordenPropio?: boolean;
}

export interface WeekDistribution {
  days: DayPlan[];
  overloadAlert: boolean;
  snapshot: {
    daysPerWeek: number;
    // Cambiar la duración del ciclo, el reparto elegido o el calendario a mano
    // cambia el reparto entero (el volumen del ciclo, la frecuencia por grupo,
    // qué día es de qué tipo), así que los tres entran en la foto que decide
    // si la distribución se ha quedado vieja.
    cycleDays?: number;
    splitId?: string;
    customOffsets?: string; // Mesocycle.customOffsets, serializado con .join(',')
    /** Huella de los grupos de cada sesión del reparto propio (ver `huellaDeReparto`). */
    reparto?: string;
    groupSeries: Partial<Record<MuscleGroup, number>>;
  };
  generatedAt: string;
}

/** Un día de entrenamiento de un reparto propio. */
export interface DiaDeReparto {
  /** Nombre del día que ve el coach y que da nombre a la rutina («Pierna», «Pecho · Tríceps»). */
  tipo: string;
  /** Grupos que se entrenan ese día. Es lo que usa la distribución, no el nombre. */
  grupos: MuscleGroup[];
}

export interface RepartoPropio {
  nombre: string;
  /** Una entrada por DÍA DEL CICLO, en orden; `null` = descanso. */
  dias: (DiaDeReparto | null)[];
  /** Frecuencia por semana que pidió el coach en la calculadora (si salió de ahí). */
  frecuencias?: Partial<Record<MuscleGroup, number>>;
  /** Id del reparto del catálogo del que se partió, si se partió de uno. */
  basadoEn?: string;
}

/**
 * Un reparto propio guardado en «Mis repartos» (colección `repartosGuardados`)
 * para reutilizarlo en otros mesociclos. Solo del coach: el atleta nunca lo lee.
 */
export interface RepartoGuardado extends RepartoPropio {
  id: string;
  /** UID del coach. */
  ownerId: string;
  creadoEn: string;
}

export interface Mesocycle {
  id: string;
  athleteId: string;
  number: number;
  /**
   * Nombre que le pone el coach («Fuerza invierno», «Vuelta tras lesión»).
   * Opcional: sin él, el mesociclo se sigue llamando «Meso #N» en todas
   * partes. No sustituye a `number` —que es lo que ordena los bloques y lo
   * que compara el cierre— sino que se muestra en su lugar.
   *
   * Ver `nombreDeMeso()` en utils/nombresMeso.ts: nadie debería leer este
   * campo a pelo, porque el fallback a «Meso #N» tiene que ser el mismo en
   * las quince pantallas que enseñan un mesociclo.
   */
  name?: string;
  weeks: number;
  startDate: string;
  objective: string;
  // Nº de SESIONES de entrenamiento que tiene un microciclo. Se llama así por
  // historia: nació cuando un microciclo era siempre una semana. Con
  // `cycleDays` puesto deja de ser "por semana" y pasa a ser "por ciclo".
  daysPerWeek: number;
  /**
   * Duración del microciclo en DÍAS, descansos incluidos. `undefined` = 7 (el
   * ciclo semanal de siempre, y el comportamiento de todos los mesociclos ya
   * creados).
   *
   * Existe porque hay frecuencias que no caben en una semana: entrenar un
   * grupo tres veces cada dos semanas —1,5 veces por semana— exige un ciclo de
   * 14 días, y entrenarlo cada 5 días exige uno de 5. Ver `diasDeCiclo` en
   * utils/progression.ts y los repartos rotativos de utils/trainingSplits.ts.
   */
  cycleDays?: number;
  /**
   * Días del ciclo (0-based) elegidos A MANO como sesión, en vez de dejar que
   * `offsetsDeSesiones` los calcule solo. Longitud = `daysPerWeek`; si no
   * cuadra, se ignora y se cae al cálculo automático — nunca deja el
   * mesociclo en un estado sin calendario válido.
   *
   * Existe porque el cálculo automático asume patrones razonables (reparte
   * uniforme, ancla a la semana...), y hay coaches que quieren el descanso
   * exactamente donde ellos digan — un fin de semana libre fijo, un día
   * concreto reservado para otra actividad — sin que eso encaje en ningún
   * reparto de la lista.
   */
  customOffsets?: number[];
  /**
   * Nombre de cada sesión del ciclo puesto por el coach, por posición
   * (0 = primera sesión). Vive aquí y no en `DayPlan` porque repartir de nuevo
   * recrea los `DayPlan` y se llevaría los nombres por delante. Una posición
   * vacía o ausente = «el del reparto» («Torso», «Pierna»…). Ver
   * `nombreDeSesion` en utils/nombresMeso.ts.
   */
  nombresSesion?: string[];
  /**
   * Draft de ejercicios: la lista corta que el coach elige POR GRUPO antes de
   * repartir series. Son ids de `Exercise`, en el orden en que los quiere.
   * Sin entrada para un grupo = el generador elige del catálogo entero, como
   * siempre. Ver utils/draftEjercicios.ts.
   */
  draft?: Partial<Record<MuscleGroup, string[]>>;
  /**
   * Máquina del gimnasio del atleta con la que el coach ha relacionado cada
   * ejercicio del draft (`exerciseId` → `Maquina.id`). Es solo una ayuda para
   * que el atleta, si duda, sepa qué aparato es.
   */
  draftMaquinas?: Record<string, string>;
  groups: Record<MuscleGroup, MuscleGroupConfig>;
  distribution?: WeekDistribution;
  days?: TemplateDay[];
  programId?: string;      // links mesocycles created from the same template
  programOrder?: number;   // position in the sequence (0-based)
  splitId?: string;        // id del reparto de días elegido (ver utils/trainingSplits.ts)
  /**
   * Reparto PROPIO del mesociclo: qué se entrena cada día del ciclo y en qué
   * orden. Manda sobre `splitId` (ver `repartoDelMesociclo`).
   *
   * Existe porque el catálogo trae el orden y los grupos de cada día ya
   * escritos: empezar por Pierna en vez de por Push, o un día «Pecho ·
   * Hombro · Tríceps» que no es ninguno de la lista, no se podía decir.
   * `daysPerWeek` y `cycleDays` se mantienen sincronizados con él al escribir.
   */
  reparto?: RepartoPropio;
  deloadWeek?: number;    // semana (1-indexada) de descarga dentro del meso; undefined = sin descarga marcada
  /**
   * Semanas DE CICLO (vueltas, 1-indexadas) en las que el volumen baja de
   * verdad: cada ejercicio hace la mitad de series (redondeando hacia arriba).
   * `deloadWeek` solo pinta el calendario; esto cambia el entrenamiento. Al
   * marcarlas desde la barra de semanas se rellena también `deloadWeek` para
   * que el calendario siga viéndolas.
   */
  semanasDescarga?: number[];
  /** Nota privada del coach por semana de ciclo ("3" → "subo a top set porque..."). */
  notasSemana?: Record<string, string>;
  /** Semanas de ciclo de test: los ejercicios sin técnica pasan a AMRAP esa
   *  semana, y el atleta lo ve en sus novedades. */
  semanasTest?: number[];
  /** Semanas pivot (guía del IH): mitad de series salvo los grupos de
   *  prioridad alta. Baja el IF manteniendo el estímulo de lo que importa. */
  semanasPivot?: number[];
  /** Vuelve de un parón: la semana 1 va a RPE 6-7 (RIR ≥ 3). Guía del IH. */
  vuelveDeParon?: boolean;
  /** Algo del cliente que cae esa semana de ciclo (vacaciones, viaje,
   *  competición). El atleta ve la nota en sus novedades. */
  eventosSemana?: Record<string, EventoDeSemana>;
  /** Semana DE CICLO (la S de la barra de semanas, 1-indexada) en la que se
   *  pide el cuestionario de cierre (18-11-2026). Sin valor = la última. Solo
   *  la lee la asignación del cuestionario de CIERRE («semana del bloque =
   *  última» con señales `meso_end.*`); las mediciones siguen al final del
   *  bloque. Ver `semanaPedida` y `esCuestionarioDeCierre` en
   *  utils/cicloRevision.ts. */
  semanaDeCierre?: number;
  /** Ejercicios que el coach eligió para planificar su progresión semana a
   *  semana («Planificar progresión»): `d<dayIndex>::<exerciseId>` (o
   *  `n:<nombre del día>::<exerciseId>` en rutinas sin `dayIndex`). Se
   *  recuerdan para que la próxima vez ya salgan marcados. */
  ejerciciosClave?: string[];
  /**
   * Tipo de fase de entreno (Roadmap → Calendario, coach): decide el color/
   * icono del bloque en los 3 niveles del calendario. `undefined` = el coach
   * no lo ha marcado todavía — `clasificarFaseEntreno` (utils/roadmapCalendar.ts)
   * lo deduce entonces por palabras clave de `objective`, y si tampoco
   * reconoce nada usa un color neutro en vez de inventar un tipo.
   */
  phaseType?: PhaseType;
  /**
   * IEM semanal objetivo por zona (utils/cdg/zonas.ts), la «premisa» del bloque
   * con la que el panel CDG compara lo programado. Solo coach.
   */
  cdgObjetivosIem?: Partial<Record<string, number>>;
  /** Actitud del bloque para el freno/acelerador por agujetas (utils/cdg/agujetas.ts). Sin valor = estático. */
  cdgActitud?: 'estatico' | 'dinamico' | 'agresivo';
  /** Tipo de bloque (guía del IH): cuándo se sube (estático = agujetas 1; dinámico = 1-3). Manda sobre `cdgActitud`. */
  cdgSensibilidad?: 'estatico' | 'dinamico';
  /** Tipo de bloque: cuánto se sube (suave ~10 %, medio ~20 %, agresivo ~30 %). Manda sobre `cdgActitud`. */
  cdgVelocidad?: 'suave' | 'medio' | 'agresivo';
  /** Modo de cada zona para el freno/acelerador (Dani, 25-10). Sin valor: las
   *  zonas con objetivo de IEM van en dinámico y el resto en estático. Manda
   *  sobre `cdgSensibilidad`, que queda para bloques antiguos. */
  cdgModoPorZona?: Partial<Record<string, 'estatico' | 'dinamico'>>;
  /** Tipo de bloque (17-11-2026): un preset EDITABLE que rellena duración,
   *  velocidad, modo por zona y estrellas; no un catálogo cerrado. Sustituye en
   *  pantalla a `objective` y a `phaseType`, que se siguen escribiendo
   *  derivados para el calendario y las plantillas. Ver utils/hipotesisDeBloque/tiposDeBloque.ts. */
  tipoBloque?: TipoDeBloque;
  /** Empezar con la semana 1 reducida. Opcional y APAGADA por defecto (Dani,
   *  17-11): la app solo la sugiere con ejercicios nuevos o tras un parón de
   *  más de 3 semanas. Apagada, el bloque arranca donde acabó el anterior. */
  semana1Reducida?: boolean;
  /** Con `semana1Reducida`: series que pierde cada ejercicio (clave =
   *  `exerciseId`) en cada sesión de la semana 1 en la que aparece. Lo calcula
   *  el editor con todas las rutinas delante (`planDeSemana1Reducida`, en
   *  utils/progression.ts: un 7 % menos por grupo, en series enteras) y lo
   *  aplica `resolverEjercicioDelMeso`. Sin él, la semana 1 no recorta nada. */
  semana1Recorte?: Record<string, number>;
  /** Hipótesis del bloque, una por zona con estrella (clave = `ZonaIem`).
   *  Solo coach: la pantalla del atleta no la enseña. */
  hipotesis?: Partial<Record<string, HipotesisDeZona>>;
  /** Qué pasó con cada hipótesis, firmado por el coach al cerrar el bloque. De
   *  aquí sale el mapa de respuesta del atleta (qué le funciona a cada zona). */
  cierreDeHipotesis?: CierreDeHipotesis;
}

/** Los cuatro tipos de bloque acordados con Dani (17-11-2026). Las semanas
 *  puente no son un tipo: son una transición (`semanasPivot`). */
export type TipoDeBloque = 'primer' | 'desarrollo' | 'especializacion' | 'mantenimiento';

/** A qué se apuesta en una zona: más estímulo subiendo series, más estímulo
 *  acercándose al fallo, el mismo estímulo con otros ejercicios, o menos para
 *  recuperar. */
export type PalancaDeHipotesis = 'volumen' | 'intensidad' | 'ejercicios' | 'recuperar';

/**
 * La hipótesis de una zona en un bloque (17-11-2026): qué se apuesta, cómo se
 * sabrá si se HIZO (proceso) y cómo se sabrá si SIRVIÓ (resultado).
 *
 * Los IEM son semanales, de la zona. Todo lo «anterior» es una foto del bloque
 * previo tomada al crear este: se guarda para que el cierre compare contra lo
 * que se sabía entonces, no contra un cálculo que puede cambiar.
 */
export interface HipotesisDeZona {
  palanca: PalancaDeHipotesis;
  /** IEM medio semanal realizado del bloque anterior. */
  iemMedioAnterior?: number;
  /** IEM semanal con el que acabó el bloque anterior. */
  iemFinalAnterior?: number;
  /** Referencia PROPIA (23-11-2026): la zona no tiene bloque anterior del que
   *  partir y la referencia son las primeras semanas de ESTE bloque. Es cuántas
   *  semanas que cuentan del arranque la forman (hasta la 2.ª en la que entrenó:
   *  normalmente 2); su estímulo va en `iemFinalAnterior` e `iemMedioAnterior`
   *  y esas semanas NO entran en la media del proceso, que se mide desde la
   *  siguiente (utils/hipotesisDeBloque/referenciaPropia.ts). Ausente = la
   *  referencia es el bloque anterior. */
  semanasDeReferencia?: number;
  /** PROCESO: IEM medio semanal que se quiere en este bloque. Es el umbral tal
   *  cual, sin tolerancia (auditoría de cifras, 17-11-2026): por defecto, donde
   *  ACABÓ el anterior + medio escalón de la velocidad (un 5 % en suave); si la
   *  zona no sube, sostener: el 95 % de donde acabó. */
  iemMedioObjetivo?: number;
  /** IEM semanal de arranque (por defecto, donde acabó el anterior; un 5-10 %
   *  menos con `semana1Reducida`). */
  iemArranque?: number;
  /** Techo del bloque: hasta dónde puede subir (por defecto, donde acabó el
   *  anterior + un escalón de la velocidad). Es el mismo número que
   *  `cdgObjetivosIem[zona]`, que es el que lee el protocolo semanal. */
  iemTecho?: number;
  /** RESULTADO: mejora de RM estimado medio que se espera, en % (por defecto 5;
   *  8 en un principiante). 0 = no perder (zona que se recupera o bloque en
   *  déficit). */
  rmObjetivoPct?: number;
  /** Límite propio de la zona, en palabras del coach («hombro sin molestias»). */
  limite?: string;
}

/** Los desenlaces de una hipótesis: se hizo o no, sirvió o no. `mejora_parcial`
 *  (auditoría de cifras, 17-11-2026) es «se hizo y mejora, pero menos de lo
 *  buscado»: el RM queda entre el ruido de medida y el objetivo. No cuenta como
 *  «no responde» (ni para rotar la estrella ni para cambiar de palanca). */
export type LecturaDeHipotesis = 'confirmada' | 'mejora_parcial' | 'no_responde' | 'responde_con_menos' | 'sin_probar';

export interface VeredictoDeHipotesis {
  zona: string;
  palanca: PalancaDeHipotesis;
  /** PROCESO: IEM medio semanal realizado y si llegó al objetivo. */
  iemMedio: number | null;
  iemMedioObjetivo?: number;
  procesoCumplido: boolean | null;
  /** RESULTADO: % de RM estimado medio de los ejercicios de la zona. `null`
   *  si no hubo marcas suficientes para medirlo. */
  rmPct: number | null;
  rmObjetivoPct: number;
  resultadoCumplido: boolean | null;
  lectura: LecturaDeHipotesis;
  /** Lo que el coach decide para el bloque siguiente, en sus palabras. */
  decision?: string;
}

/** Lo que se hizo en una zona durante un bloque y lo que se obtuvo. */
export interface DosisDeZona {
  zona: string;
  /** Series por semana, de media, en ejercicios cuya zona principal es esta. */
  seriesSemana: number;
  /** Sesiones por semana, de media, en las que se trabajó la zona. */
  frecuencia: number;
  /** RIR medio de esas series (`null` si no hay RIR fiable). */
  rirMedio: number | null;
  /** IEM medio semanal realizado. `null` sin motor CDG. */
  iemMedio: number | null;
  /** % de RM estimado medio de sus ejercicios. `null` sin marcas suficientes. */
  rmPct: number | null;
  /** Ejercicios con marca que entran en `rmPct`. */
  ejercicios: number;
}

export interface CierreDeHipotesis {
  firmadoEn: string; // ISO
  veredictos: VeredictoDeHipotesis[];
  /** Foto de «dosis y respuesta» de cada zona con marca en este bloque
   *  (18-11-2026): con qué volumen, frecuencia y cercanía al fallo se trabajó y
   *  cuánto mejoró. De aquí salen los indicios de a qué responde el atleta
   *  (utils/hipotesisDeBloque/respuestaADosis.ts). Ausente en cierres anteriores. */
  dosis?: DosisDeZona[];
  /** Ficha de cierre del método: con qué contexto se hizo el bloque. */
  ficha?: {
    contexto?: 'favorable' | 'neutro' | 'desfavorable';
    cansancioMedio?: number;
    molestias?: string;
    motivacion?: string;
    faseNutricional?: string;
    pesoDeltaKg?: number;
  };
}

// Tipos de fase de un mesociclo, para el color/icono del Roadmap → Calendario.
// Mismos 5 tipos que el handoff de diseño (fuerza/hipertrofia/definición/
// mantenimiento/descarga) — no una taxonomía nueva, solo la etiqueta que
// falta para no tener que adivinar el color a partir de texto libre.
export type PhaseType = 'fuerza' | 'hipertrofia' | 'definicion' | 'mantenimiento' | 'descarga';

export type TipoEventoSemana = 'vacaciones' | 'viaje' | 'competicion' | 'otro';
export interface EventoDeSemana {
  tipo: TipoEventoSemana;
  /** Lo que lee el atleta ("Entrena en el hotel: 3 días, lo que tengas"). */
  nota?: string;
}

export interface MesocycleTemplate {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  stages: TemplateStage[];
  /** Etiquetas para encontrarla (guía del IH: «3 días», «IF bajo», «sin cizalla»…). */
  etiquetas?: string[];
  /** El bloque se programa por IEM (CDG) en vez de por reparto propio. Lo marca Dani. */
  cdg?: boolean;
}

// ─── PENDING TASKS (athlete dashboard) ─────────────────────────────────────────
// Generic task feed for the "Tareas pendientes" dashboard block. New task types
// (e.g. future integrations) just add a TaskType value + a case in the renderer's
// icon/color map — no change needed to the aggregation or storage shape.

export type TaskType = 'revision' | 'cuestionario' | 'foto' | 'manual' | 'otro';

export interface TaskItem {
  id: string;
  athleteId: string;      // email
  type: TaskType;
  title: string;
  dueDate?: string;       // YYYY-MM-DD
  status: 'pending' | 'done';
  linkTab?: 'checkin' | 'training' | 'nutrition' | 'roadmap';
  createdBy: 'system' | 'coach';
  createdAt: string;      // ISO timestamp
  // ── Lo que Dani pide en la revisión (14-12-2026) ──────────────────────────
  // Todo opcional: la web va dentro del binario y los instalados no los conocen.
  /** Una línea más de contexto bajo el título («de lado, con el móvil a la altura de la cadera»). */
  detalle?: string;
  /** De dónde salió: un vídeo de Clips, el asistente por Telegram o Dani a mano. */
  origen?: 'clips' | 'asistente' | 'coach';
  /** Revisión en la que se pidió (YYYY-MM-DD). */
  fechaRevision?: string;
  /** Dónde lo explica Dani en el vídeo: segundo `t` del clip. */
  clip?: { videoId: string; t: number };
  exerciseId?: string;
  /** «Pésate tres días»: cuántas veces hay que hacerla… */
  veces?: number;
  /** …y cuántas lleva. Al llegar a `veces` pasa a hecha. */
  vecesHechas?: number;
  doneAt?: string;        // ISO timestamp
  doneBy?: 'atleta' | 'coach';
}

/* Notas de revisión (15-12-2026): lo que Dani se apunta de una revisión y el
   atleta NO ve. «Le pedí» no vive aquí: son las `tasks` del atleta. */
export type TipoNotaRevision = 'promesa' | 'proximo';
export interface NotaRevision {
  id: string;
  athleteId: string;      // email
  /** `promesa` = «prometí cambiar» (pendiente de Dani); `proximo` = «para el próximo clip». */
  tipo: TipoNotaRevision;
  texto: string;
  fecha: string;          // YYYY-MM-DD, la revisión de la que sale
  origen: 'clips' | 'asistente' | 'coach';
  clip?: { videoId: string; t: number };
  exerciseId?: string;
  estado: 'abierta' | 'hecha' | 'descartada';
  cerradaEn?: string;     // ISO
  createdAt: string;      // ISO
}

/* Preparación de la revisión (29-12-2026): lo que antes solo existía en el
   chat de la sesión que prepara la revisión —el veredicto, lo que pide, lo que
   no cuadra, lo que solo decide Dani, el resumen de WhatsApp y el último
   clip—. Un documento por cliente y ciclo (`{email}_{ciclo}`), SOLO coach: el
   atleta no lo lee nunca. Guarda texto y fechas; los números se siguen
   calculando en vivo. */
export type TipoSoloTu = 'clinico' | 'dinero' | 'renovacion' | 'otro';
export interface AsuntoSoloTu {
  tipo: TipoSoloTu;
  titulo: string;
  detalle?: string;
  /** ISO: cuándo lo dio Dani por hecho desde la ficha. */
  hechoEn?: string;
}
export interface NoCuadra {
  /** Lo que dice el atleta (o lo que dijo Dani). */
  dice: string;
  /** Lo que hay en la app. */
  hay: string;
  nota?: string;
}
/** Solo lo operativo del chat: nada de quién es ni de lo personal delicado
 *  (eso se queda en la ficha de la bóveda). */
export interface ResumenWhatsapp {
  /** YYYY-MM-DD: el día en que se leyó el chat. Es una foto, por eso lleva fecha. */
  fecha: string;
  /** Lo que cuenta que cambia una decisión. Cinco líneas como mucho. */
  cuenta: string[];
  /** A qué se comprometió y, si se sabe, cómo va. */
  compromisos: { texto: string; estado?: string }[];
  /** Sin el campo = sin dato (no es lo mismo que cero). */
  videosSinVer?: number;
  audiosSinOir?: number;
  /** ISO: «ya los he visto», marcado por Dani. */
  vistosEn?: string;
}
export interface UltimoClip {
  videoId: string;
  fecha: string;           // YYYY-MM-DD
  duracionSeg?: number;
  /** Lo que Dani le dijo, en tres líneas como mucho. La transcripción no se copia. */
  leDijiste: string[];
}
export interface PreparacionRevision {
  id: string;              // `${email}_${ciclo}`
  athleteId: string;       // email
  /** Apertura del ciclo que se revisa (la misma fecha que usa la lista). */
  ciclo: string;           // YYYY-MM-DD
  actualizadaEn: string;   // ISO
  veredicto?: string[];
  loQuePide?: string[];
  noCuadra?: NoCuadra[];
  soloTu?: AsuntoSoloTu[];
  whatsapp?: ResumenWhatsapp;
  clip?: UltimoClip;
}

// Coach's own private to-do list ("enviar mensaje a X", "cambiar rutina a Y").
// Never visible to athletes — separate from TaskItem, which is a task the
// coach assigns TO an athlete.
export interface CoachNote {
  id: string;
  text: string;
  relatedAthleteEmail?: string;  // optional link to a client
  relatedAthleteName?: string;   // denormalized for display without extra lookups
  done: boolean;
  createdAt: string;             // ISO timestamp
}

// Nota del coach sobre un día CONCRETO del atleta (Roadmap → Calendario,
// sheet de Día · botón "Nota"). Distinta de `CoachNote` (lista privada de
// tareas del coach, nunca visible al atleta) y de `WorkoutLog.note` (nota del
// ATLETA sobre su propia sesión): esta la escribe el coach y el atleta SÍ la
// ve, en Inicio, el día al que corresponde — cierra el hueco que
// `HomeScreen.tsx` documenta como pendiente por no existir "campo de nota por
// asignación". Doc ID determinista `${athleteId}_${date}`, mismo patrón que
// `DietCompletionLog`/`ProgressPhoto`: como mucho una nota por atleta y día,
// escribir de nuevo la sustituye en vez de duplicarla.
export interface CoachDayNote {
  id: string;          // `${athleteId}_${date}`
  athleteId: string;   // email
  date: string;        // YYYY-MM-DD
  text: string;
  createdAt: string;   // ISO timestamp
  updatedAt?: string;  // ISO timestamp — presente solo si se editó tras crearse
}

// Coach's setup checklist for a single client: seeded items (auto-detected steps
// the coach must confirm manually, e.g. "contacto diario semana 1") plus free-form
// extras the coach adds. Distinct from TaskItem (assigned TO the athlete, visible
// to them) and CoachNote (a global to-do, not tied to a checklist item/phase).
export interface CoachClientTask {
  id: string;
  athleteId: string;        // email
  itemId?: string;          // links to a SetupItem id when createdBy === 'seed'
  title: string;
  phase?: string;           // SetupPhaseId, when relevant
  done: boolean;
  doneAt?: string;          // ISO timestamp
  dueDate?: string;         // YYYY-MM-DD
  createdBy: 'seed' | 'coach';
  createdAt: string;        // ISO timestamp
}

// ─── RESOURCES (coach-shared files/links) ──────────────────────────────────────

export type ResourceKind = 'pdf' | 'video' | 'image' | 'doc' | 'link' | 'guide';

export interface Resource {
  id: string;
  coachId: string;
  title: string;
  kind: ResourceKind;
  url: string;
  createdAt: string; // ISO timestamp
}

// ─── TRAININGLAB (academia de vídeo: cursos > lecciones, drip) ─────────────────

export type AcademyCategory = 'entrenamiento' | 'nutricion' | 'fisiologia' | 'biomecanica' | 'mentalidad' | 'recuperacion';

export type UnlockRule =
  | { type: 'immediate' }
  | { type: 'daysSinceJoin'; value: number }
  | { type: 'level'; value: number }
  | { type: 'prerequisite'; value: string }; // courseId

export interface AcademyCourse {
  id: string;
  title: string;
  description: string;
  category: AcademyCategory;
  coverImageUrl?: string;
  order: number;
  published: boolean;
  unlockRule: UnlockRule;
  lessonCount: number; // denormalized, kept in sync on lesson create/delete
  /** Se abre solo al darle acceso a Training Lab a un atleta nuevo (p. ej. el curso 1). */
  inicial?: boolean;
}

export interface AcademyLessonResource {
  kind: 'pdf' | 'link';
  title: string;
  url: string;
}

export interface AcademyLesson {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  order: number;
  videoProvider: 'youtube' | 'vimeo';
  videoId: string;
  durationSec?: number;
  resources?: AcademyLessonResource[];
  unlockRule?: UnlockRule; // overrides course-level rule when present
}

export interface AcademyProgress {
  athleteId: string; // email, doc id
  completed: { [lessonId: string]: string };   // ISO date completada
  courseProgress: { [courseId: string]: number }; // 0..100
  lastLessonId?: string;
  lastCourseId?: string;
}

// Capa 1 — entitlement: quién ve la pestaña Academia. Sin doc (o enabled=false)
// el atleta ni la ve. grantedCourses opcional para acceso granular por curso.
export interface AcademyAccess {
  athleteId: string; // email, doc id
  enabled: boolean;
  grantedCourses?: string[];
  grantedBy: string;
  grantedAt: string; // ISO
}

// ─── CARDIO (zonas de FC, BLE en vivo, tests de campo) ─────────────────────────

export type CardioZoneMethod = 'hrr' | 'hrmax' | 'lthr';

export interface CardioZoneBand { min: number; max: number } // BPM

export interface CardioZones { z1: CardioZoneBand; z2: CardioZoneBand; z3: CardioZoneBand; z4: CardioZoneBand; z5: CardioZoneBand }

export interface AthleteCardioProfile {
  athleteId: string; // email, doc id
  restingHR?: number;
  maxHR?: number;
  lthr?: number;
  method: CardioZoneMethod;
  zones: CardioZones;
  updatedAt: string; // ISO
  updatedBy: string; // coach email, o 'auto' si vino de un test aprobado
}

export type CardioSessionType = 'libre' | 'zona2' | 'intervalos';

// F9 del plan de réplica FITIV (docs/FITIV-analisis-y-plan.md §4.3): un
// bloque cierra por uno de estos criterios en vez de solo por tiempo.
// 'distance' se queda fuera — depende de GPS, aparcado en F7.
export type CardioIntervalCloseType = 'time' | 'zone' | 'heartRate' | 'calories' | 'manual';

export interface CardioIntervalBlock {
  label: string;
  closeType: CardioIntervalCloseType;
  durationSec: number; // estimación mostrada en el resumen aunque el cierre real sea por otro criterio
  targetZone?: keyof CardioZones; // color/anuncio del bloque en todos los tipos; criterio de cierre solo si closeType === 'zone'
  hrThresholdBpm?: number; // closeType === 'heartRate'
  hrDirection?: 'above' | 'below'; // closeType === 'heartRate'
  targetKcal?: number; // closeType === 'calories', acumulado dentro del bloque
}

/**
 * Programa progresivo de cardio (Dani, 26-08). Guarda la INTENCIÓN, no la
 * prescripción: los minutos de Zona 2 o las series de VO₂máx de esta semana se
 * derivan de aquí en `utils/cardioProgression.ts`, igual que la rutina de la
 * semana se deriva del mesociclo en vez de duplicarse semana a semana.
 */
export interface CardioProgram {
  kind: 'zona2' | 'vo2max';
  /** Solo 'vo2max': id de PROTOCOLOS_VO2MAX ('noruego4x4' | 'billat30_30' | 'sprints30_90'). */
  protocolId: string;
  startDate: string;   // YYYY-MM-DD
  baseMinutes?: number;          // 'zona2': minutos de la semana 1
  targetZone?: keyof CardioZones; // 'zona2': normalmente z2
}

export interface CardioAssignment {
  id: string;
  athleteId: string;
  type: CardioSessionType;
  targetDurationSec?: number;      // 'libre' / 'zona2'
  targetZone?: keyof CardioZones;  // 'zona2' (normalmente z2)
  intervals?: CardioIntervalBlock[]; // 'intervalos'
  timesPerWeek?: number;
  date?: string; // YYYY-MM-DD si es puntual; si no, recurrente por timesPerWeek
  active: boolean;
  createdAt: string; // ISO
  /** Si viene, la duración/los bloques de arriba son los de la semana en curso
   *  y los recalcula `resolverAsignacionCardio` — no se editan a mano. */
  program?: CardioProgram;
}

/**
 * «Mover a mañana»: el atleta aplaza el cardio PAUTADO de un día al siguiente.
 * Una por atleta y día de origen (id `{email}_{desde}`). No es una sesión ni
 * toca el objetivo semanal; solo cambia en qué día toca la asignación.
 */
export interface CardioAplazo {
  id: string;
  athleteId: string;   // email
  desde: string;       // YYYY-MM-DD: el día que tocaba
  hasta: string;       // YYYY-MM-DD: el día al que se pasa
  assignmentId?: string;
  createdAt: string;   // ISO
}

export interface CardioSession {
  id: string;
  athleteId: string;
  assignmentId?: string;
  type: CardioSessionType;
  date: string;       // YYYY-MM-DD
  startedAt: string;  // ISO
  durationSec: number;
  avgHR?: number;
  maxHR?: number;
  timeInZoneSec: { z1: number; z2: number; z3: number; z4: number; z5: number };
  samples: number[];  // FC submuestreada 1/3-5s — nunca cruda por segundo (§7.4 del plan)
  sampleIntervalSec: number;

  // ── Motor de cálculo — F4 del plan de réplica FITIV (docs/FITIV-analisis-y-plan.md §5) ──
  // Todos opcionales: requieren datos de la anamnesis (peso/edad/sexo) que un
  // atleta puede no tener rellenos, o (TSS) el LTHR del perfil cardio.
  caloriesKcal?: number;       // Keytel corregida (§5.3) — la fórmula publicada de FITIV está mal transcrita
  caloriesActiveKcal?: number; // caloriesKcal menos el BMR (Mifflin-St Jeor) del tramo — solo si hay altura en la anamnesis
  mets?: number;
  fitivPoints?: number;     // METs × min, solo si METs > 3.0 (§5.5)
  trimp?: number;           // Banister, ponderación exponencial por sexo (§5.4)
  hrTss?: number;           // TSS de FC vía IF = FC media / LTHR (§5.4)
  perceivedEffort?: number; // 1–10, autoestimado por zona dominante y ajustable por el atleta
  effortMinutes?: number;   // PE × duración en minutos (§5.4)
  hrr1Min?: number;         // Heart Rate Recovery a 1 min (§5.6) — requiere 2 min de vuelta a la calma
  hrr2Min?: number;         // Heart Rate Recovery a 2 min

  // ── Anotación e historial — F5 del plan de réplica FITIV (§6) ──────────────
  title?: string;         // editable por el atleta; el tipo (`type`) no se puede cambiar, como en FITIV
  notes?: string;
  tags?: string[];
  manual?: boolean;       // añadida a mano, sin banda real — no otorga XP ni Puntos (regla de FITIV, §6)
}

// Objetivo semanal de cardio (F3.9, `objetivosCardio` del contrato). Doc ID
// determinista `${athleteId}_${isoWeek}`, mismo patrón que WeeklyChallenge.
// `minutesGoal`/`sessionsGoal` son lo único que persiste: los minutos hechos
// siempre se derivan de `cardioSessions` (ver weeklyCardioMinutesDone) para
// que el contador nunca pueda divergir de las sesiones reales. `closed`
// existe solo para no repetir el haptic de éxito una vez la semana ya cerró.
export interface CardioWeeklyGoal {
  id: string;          // `${athleteId}_${isoWeek}`
  athleteId: string;
  isoWeek: string;      // '2026-W28'
  minutesGoal: number;
  sessionsGoal?: number;
  closed: boolean;
  closedAt?: string;    // ISO
}

export type HrTestType = 'resting' | 'talktest' | 'tt30' | 'maxramp' | 'decoupling';

export interface HrTestResult {
  restingHR?: number;
  maxHR?: number;
  lthr?: number;
  z2Ceiling?: number;
  decouplingPct?: number;
}

export interface HrTest {
  id: string;
  athleteId: string;
  type: HrTestType;
  date: string;       // YYYY-MM-DD
  durationSec: number;
  result: HrTestResult;
  samples: number[];  // FC submuestreada
  approvedByCoach: boolean;
  notes?: string;
}

// ─── HRV MATINAL (F8 — docs/FITIV-analisis-y-plan.md §7/§8) ────────────────
// Medición puntual diaria (3 min tumbado, no continua) — a diferencia de
// HrTest no es una calibración que el coach aprueba: es un hábito del atleta,
// una lectura por día, mismo patrón que BodyweightLog/StepLog.
export interface HrvReading {
  id: string;
  athleteId: string;  // email
  date: string;       // YYYY-MM-DD
  rmssd: number;
  restingHR?: number;
  readinessScore?: number; // 0–100, solo si ya hay línea base (≥3 lecturas previas)
  rrIntervals: number[];   // ms — la materia prima del RMSSD, para poder recalcular si cambia el método
  createdAt: string;  // ISO timestamp
}

// ─── AI ASSISTANT (coach-only) ─────────────────────────────────────────────────
// Chat del asistente de IA del coach + propuestas de cambio pendientes de
// aprobación. La IA nunca escribe datos visibles para el atleta: sus tools de
// escritura solo crean AiProposal; el coach aprueba/rechaza desde la UI y la
// aprobación llama a los writers normales de dbService.

// Bloques de contenido tal y como los devuelve la Messages API de Anthropic.
// Se persisten VERBATIM (incluidos los bloques thinking, con su signature) para
// poder reenviar la conversación al modelo sin alterarla — la API rechaza
// bloques thinking modificados.
export interface AiTextBlock { type: 'text'; text: string }
export interface AiThinkingBlock { type: 'thinking'; thinking: string; signature?: string }
export interface AiToolUseBlock { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
export interface AiToolResultBlock { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }
export type AiContentBlock = AiTextBlock | AiThinkingBlock | AiToolUseBlock | AiToolResultBlock;

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: AiContentBlock[];
}

export interface AiChat {
  id: string;
  title: string;
  athleteId?: string;      // email del cliente activo cuando se abrió el chat
  createdAt: string;       // ISO
  updatedAt: string;       // ISO
  messages: AiChatMessage[];
}

// ── Ficha viva del atleta ───────────────────────────────────────────────────
// Vive en el MISMO documento que la nota de estado del ClientHub
// (`athleteStatus/{email}`), que ya existía como texto libre del coach: sin
// colección nueva, sin reglas nuevas que desplegar, y la nota de Dani se queda
// donde estaba.
//
// La frontera que importa es quién escribe cada parte:
//   · `hechos` es lo que PASÓ (se propuso esto, se aprobó, después cambió).
//     La IA los añade sola, sin pedir permiso: son datos, no criterio.
//   · lo demás son JUICIOS sobre el atleta. La IA solo puede PROPONERLOS
//     (AiProposal de kind 'dossier') y Dani los aprueba, igual que una dieta.
// Esa línea es la que evita las dos formas de fallar: una ficha que se llena
// de ruido, y una ficha que nadie mantiene porque cada línea cuesta un clic.
export type DossierFactKind = 'propuesta' | 'aprobacion' | 'cambio' | 'observacion';

export interface DossierFact {
  at: string;              // ISO
  kind: DossierFactKind;
  text: string;
  proposalId?: string;
  chatId?: string;
}

export interface AthleteDossier {
  note: string;                 // nota libre del coach — la de siempre
  objetivos: string;            // los suyos, con sus palabras
  evaluacion: string;           // dónde está hoy
  esperado: string;             // qué esperamos ver en las próximas semanas
  foco: string;                 // foco de la siguiente revisión
  preguntasAbiertas: string[];  // lo que falta saber, y a quién preguntárselo
  hechos: DossierFact[];        // append-only, lo escribe la IA
  updatedAt: string;
  /** Tipificación del cliente (guía del IH). Ver utils/cdg/tipificacion.ts. */
  tipificacion?: TipificacionCliente;
}

/**
 * Tipificación del cliente (guía del Índice de Hipertrofia): cinco escalas
 * 1-5, del polo izquierdo al derecho. No son etiquetas para el atleta.
 */
export interface TipificacionCliente {
  /** 1 Pupas … 5 Tanque: cuánto freno necesita. */
  freno?: number;
  /** 1 Prisillas … 5 «el gym es mi vida»: tolerancia a más tiempo y volumen. */
  tiempo?: number;
  /** 1 Me aburro … 5 Costumbres: necesidad de cambios. */
  cambios?: number;
  /** 1 Honesto … 5 Copy-paste: cuánto fiarse del seguimiento. */
  honestidad?: number;
  /** 1 Dejado … 5 Minucioso: cumplimentación. */
  cumplimentacion?: number;
}

/** Los campos de juicio: los únicos que necesitan el OK de Dani. */
export type DossierJudgement = Pick<AthleteDossier, 'objetivos' | 'evaluacion' | 'esperado' | 'foco' | 'preguntasAbiertas' | 'tipificacion'>;
export type DossierPatch = Partial<DossierJudgement>;

// El contexto con el que la IA propuso algo. Se congela con la propuesta: la
// ficha viva guarda la foto de AHORA, y esto guarda en qué se basaba entonces
// — que es lo que se perdía al cerrar el chat.
export interface ProposalExpediente {
  datos: string;         // en qué datos concretos se apoyó
  huecos: string;        // qué NO sabía al proponer
  preguntas: string[];   // lo que queda por preguntar
  esperado: string;      // qué espera ver, en cuánto tiempo, y qué haría si no pasa
  notaAlAprobar?: string; // el porqué que escribe Dani al aprobar (opcional)
}

// ── Lo que la IA puede programar además de dietas y mesociclos ─────────────
// El entreno concreto lo sigue montando Dani. Esto es el resto del plan: los
// hitos que el atleta ve venir, las fases de nutrición encadenadas, y los días
// señalados que hacen que la programación se note viva.

export interface RoadmapProposalPayload {
  /** Se AÑADEN a los que ya tiene; no reemplazan el roadmap entero. */
  items: RoadmapItem[];
  /** Fases macro del plan, si la propuesta también las toca. */
  planPhases?: PlanPhase[];
}

/** Una fase de nutrición propuesta: o enlaza una dieta que ya existe, o trae
 *  la dieta que hay que crear con ella. */
export interface NutritionPhaseProposal {
  name: string;
  weeks: number;
  phaseType?: NutritionPhaseType;
  /** Ver NutritionPhase.objetivo. */
  objetivo?: ObjetivoCorporalTipo;
  targetKcal?: number;
  targetWeight?: number;
  /** Ritmo objetivo en kg/semana. Si viene, manda sobre `weeks` al aprobar:
   *  la duración se recalcula desde el objetivo, igual que en el editor.
   *  Ver NutritionPhase.targetRateKgWeek y utils/ritmoDePeso.ts. */
  targetRateKgWeek?: number;
  /** Dieta existente del atleta. Excluyente con `diet`. */
  dietId?: string;
  /** Dieta nueva que se crea al aprobar y queda enlazada a esta fase. */
  diet?: Omit<Diet, 'id'>;
}

export interface NutritionProgramProposalPayload {
  startDate: string;
  phases: NutritionPhaseProposal[];
  refeedDays?: RefeedDay[];
}

export type SpecialDayKind = 'amrap' | 'marcas' | 'subida' | 'otro';

/** Un día señalado: hito en el roadmap + tarea con fecha + la nota que el
 *  atleta lee encima de su entreno de ese día. Las tres cosas a la vez, porque
 *  por separado ninguna se nota. */
export interface SpecialDayProposalPayload {
  date: string;              // YYYY-MM-DD
  kind: SpecialDayKind;
  title: string;             // "Toma de marcas — press banca"
  athleteNote: string;       // lo que lee ese día encima de la sesión
  description?: string;      // detalle del hito en el roadmap
}

/** Un ejercicio dentro de una sesión propuesta. Se referencia por NOMBRE
 *  (el del catálogo) porque es lo que el modelo maneja; la validación lo
 *  resuelve a `exerciseId` antes de guardar la propuesta, así lo que se aprueba
 *  ya apunta a un ejercicio real y no a una cadena que se parecía. */
export interface WorkoutDayExerciseProposal {
  exerciseId: string;
  exerciseName: string;      // para pintar la tarjeta sin cargar el catálogo
  sets: number;
  reps: string;
  rir: number;
  restSeconds: number;
  notes?: string;
  muscleGroup?: MuscleGroup;
  /** Técnica (21-12-2026). Sin el campo, al reescribir una sesión que ya
   *  existía el ejercicio conserva la que tenía; `null` la quita. */
  technique?: WorkoutTechnique | null;
  tecnicaAjustes?: AjustesDeTecnica;
}

export interface WorkoutDayProposal {
  dayIndex: number;          // 0-based, la sesión del microciclo
  name?: string;             // si falta, se nombra como las que genera la app
  exercises: WorkoutDayExerciseProposal[];
}

/** Las sesiones de un mesociclo que YA existe. Al aprobar, cada día se guarda
 *  como el `Workout` de ese `dayIndex`: si ya había uno, se reescribe conservando
 *  su id — las asignaciones del calendario siguen apuntando a él. */
export interface WorkoutDaysProposalPayload {
  mesocycleId: string;
  days: WorkoutDayProposal[];
}

export type AiProposalKind = 'diet' | 'mesocycle' | 'checkinFeedback' | 'periodizationBlock' | 'dossier'
  | 'roadmap' | 'nutritionProgram' | 'specialDay' | 'workoutDays' | 'levelLadder'
  | 'setupConfig' | 'publishBlock' | 'weeklyChallenge' | 'workoutTemplate' | 'mesocycleTemplate' | 'weekPlan'
  // Lo que el latido diario aplicó solo (sesiones perdidas, dieta de la fase,
  // niveles): no se aprueba, se ve en «Hecho hoy» y se puede deshacer.
  | 'latido'
  // La respuesta del coach a una revisión (cuestionario) del atleta: el canal
  // vivo desde 10-2026 (131 respuestas en 60 días frente a 1 check-in).
  | 'respuestaRevision'
  // Un mensaje del coach al atleta fuera de la revisión (qué cambia esta
  // semana, perdidas, vuelta de un viaje). Se lee en su Inicio.
  | 'mensajeAtleta'
  // Puente ampliado (12-2026): una receta del recetario (nueva o editada), un
  // alimento propio para un atleta, y un movimiento del CRM (cobro, renovación,
  // baja). Los tres se aprueban siempre a mano.
  | 'receta' | 'alimentoAtleta' | 'crm' | 'menuAMedida'
  // Lo que Dani le pide al atleta en la revisión (14-12-2026): tareas nuevas en
  // su Inicio y/o dar por hechas las que ya tenía.
  | 'tareasAtleta'
  // Las correcciones técnicas de un ejercicio para un atleta (15-12-2026): las
  // ve bajo la cabecera del ejercicio al entrenar.
  | 'resumenTecnico'
  // Un ejercicio nuevo en el catálogo del coach (20-12-2026).
  | 'ejercicio'
  // Crear un paquete de recetas o cambiar las que lleva (21-12-2026).
  | 'paquete';

/** Una tarea que Dani le pide al atleta, tal como se guardará en `tasks`. */
export interface TareaPedida {
  title: string;
  detalle?: string;
  dueDate?: string;        // YYYY-MM-DD
  veces?: number;
  exerciseId?: string;
  clip?: { videoId: string; t: number };
}

export interface ResumenTecnicoProposalPayload {
  exerciseId: string;
  exerciseName: string;
  /** Sustituyen a las que hubiera. Vacío = quitar el resumen. */
  claves: string[];
  fechaRevision: string;
  /** El tramo del vídeo de la revisión donde Dani lo explica. */
  clip?: { videoId: string; start: number; end: number };
}

export interface TareasAtletaProposalPayload {
  nuevas: TareaPedida[];
  /** Tareas que ya tiene y que Dani da por hechas. `title` es solo para leerla. */
  cerrar: { taskId: string; title: string }[];
  /** Revisión en la que se pidieron (YYYY-MM-DD). */
  fechaRevision?: string;
  origen: 'clips' | 'asistente';
}

/** Lo que cambia en un paquete de recetas (`recipeAccess/global.paquetes`).
 *  Se aplica sobre lo que haya guardado AL ESCRIBIR, no al proponer: así una
 *  receta aprobada entra en el paquete aunque otra lo haya tocado antes. Si no
 *  existe un paquete con ese id, se crea con `nombre`. */
export interface CambioDePaquete {
  id: string;
  nombre?: string;
  /** Franjas (1-5) para las que es; ausente = no se tocan. */
  comidas?: number[];
  anadir?: string[];
  quitar?: string[];
}

/** Crear un paquete de recetas o cambiar sus recetas, nombre o comidas. */
export interface PaqueteProposalPayload {
  cambio: CambioDePaquete;
}

/** Un ejercicio nuevo en el catálogo del coach (`exercises`, isCustom). */
export interface EjercicioProposalPayload {
  ejercicio: Omit<Exercise, 'id'>;
}

/** Crear o editar una receta del recetario del coach. */
export interface RecetaProposalPayload {
  /** `nueva`: documento nuevo del coach. `coach`: se reescribe el suyo.
   *  `recetario`: una de las importadas; la edición se superpone al índice. */
  origen: 'nueva' | 'coach' | 'recetario';
  recetaId?: string;
  campos: Pick<Recipe, 'name'> & Partial<Pick<Recipe, 'vinculo' | 'ingredientsText' | 'macros' | 'kcal' | 'weight' | 'intakeTypes' | 'stepsText' | 'queComprar' | 'fuente' | 'puestaPorCoach'>>;
  /** Marcarla (o desmarcarla) como favorita del coach: el generador la adelanta. */
  favorita?: boolean;
  /** Plato privado: UID del atleta que será su dueño (sin él, la receta es del coach). */
  ownerUid?: string;
  /** Al aprobarla, la receta entra en este paquete (se crea si no existe). */
  paquete?: { id: string; nombre: string };
}

/** Las recetas entre las que el atleta elige en cada comida de su menú
 *  (`athleteRecipeRules/{email}.ingestas`, lo mismo que «A medida» en Dietas).
 *  Lleva el mapa ENTERO de ingestas tal y como debe quedar. */
export interface MenuAMedidaProposalPayload {
  ingestas: Record<string, Record<string, unknown>>;
}

/** Un alimento nuevo en el banco propio de un atleta. */
export interface AlimentoAtletaProposalPayload {
  alimento: Omit<MealItem, 'id'>;
}

/** Un movimiento del CRM. Importes en céntimos; fechas YYYY-MM-DD. */
export type CrmProposalPayload =
  | { accion: 'cobro'; clientId: string; clientNombre: string; pagoId: string; cambios: Record<string, unknown> }
  | { accion: 'pagoSuelto'; clientId: string; clientNombre: string; pago: Record<string, unknown> }
  /** Alta en el CRM: contacto nuevo (o uno que ya estaba, que pasa a activo) con su primer servicio y sus cuotas.
   *  Con `contactoNuevo`, `clientId` es la referencia `$ref:contacto` hasta que se crea. */
  | { accion: 'alta'; clientId: string; clientNombre: string; contactoNuevo?: Record<string, unknown>; activar?: 'perfil' | 'contacto'; servicio: Record<string, unknown>; pagos: Record<string, unknown>[] }
  | { accion: 'renovacion'; clientId: string; clientNombre: string; servicio: Record<string, unknown>; pagos: Record<string, unknown>[]; renuevaA?: string }
  | { accion: 'baja'; clientId: string; clientNombre: string; /** id del perfil (tiene cuenta) o del contacto del CRM. */ donde: 'perfil' | 'contacto'; cambios: Record<string, unknown> }
  /** Archivar o desarchivar: `archivadoCrm` en el perfil o `archivado` en el contacto. */
  | { accion: 'archivo'; clientId: string; clientNombre: string; donde: 'perfil' | 'contacto'; cambios: Record<string, unknown> };

/** Programación semana a semana de un mesociclo y/o de la periodización
 *  nutricional, propuesta por el asistente. Los ejercicios ya vienen resueltos
 *  a id (la herramienta los busca por nombre en las rutinas del mesociclo). */
export interface WeekPlanProposalPayload {
  mesocycleId?: string;
  mesocycleName?: string;
  semanasDescarga?: number[];
  semanasTest?: number[];
  rir?: { desde: number; hasta: number };
  series?: { cada: number; hasta: number };
  cambios?: {
    workoutId: string; exerciseId: string; ejercicio: string; semana: number; solo?: boolean;
    sets?: number; reps?: string; rir?: number; restSeconds?: number; bloques?: WorkoutSetGroup[];
    /** Ejercicio que lo SUSTITUYE desde esa semana (molestia, material): id del
     *  catálogo y su nombre para la tarjeta. Se guarda como `cambios.exerciseId`
     *  en la regla de la semana, igual que desde la barra del mesociclo. */
    sustitutoId?: string; sustituto?: string;
  }[];
  /** Los cambios los calculó el protocolo CDG (propose_progresion_iem): política `progresion_iem`. */
  origenIem?: boolean;
  nutricion?: {
    /** `gramos` del macro desde 10-2026; `delta` (intercambios) va al lado para binarios viejos. */
    ajustes?: { semana: number; solo?: boolean; slot?: number; cat: MacroAjustable; delta: number; gramos?: number }[];
    semanasMantenimiento?: number[];
    suplementos?: Omit<Suplemento, 'id'>[];
    pasosPorSemana?: { semana: number; pasos: number }[];
  };
}

// ── Lo demás que se programa al atleta ──────────────────────────────────────
// Todo lo que la checklist de Setup pide y que hasta ahora la IA no podía
// tocar: fechas del plan, pasos, calendario de dietas, cuestionario y fotos
// periódicas, retos elegibles, cardio. Un solo tipo de propuesta con campos
// opcionales: la IA manda los que aplican y al aprobar se escriben todos.
export interface SetupConfigProposalPayload {
  planStartDate?: string;          // YYYY-MM-DD
  planDurationMonths?: number;
  targetWeight?: number;
  stepGoal?: number;
  /** Dietas del atleta por NOMBRE: se resuelven a id al aprobar, porque las
   *  dietas de la periodización todavía no existen cuando se propone esto. */
  activeDietNames?: string[];
  weeklyScheduleByName?: Partial<Record<WeekDay, string | null>>;
  questionnaire?: { questionnaireId: string; questionnaireTitle: string; schedule: QSchedule; startDate: string };
  photos?: { schedule: QSchedule; startDate: string; views: PhotoView[] };
  /** Ejercicios elegibles para retos de carga, por nombre del catálogo. */
  liftExerciseNames?: string[];
  cardio?: { kind: 'zona2' | 'vo2max'; protocolId?: string; startDate: string; baseMinutes?: number };
}

/** Vuelca al calendario del atleta las sesiones de un mesociclo que ya tiene
 *  rutinas (las de propose_workout_days, una vez aprobadas). */
export interface PublishBlockProposalPayload {
  mesocycleId: string;
  mesocycleName: string;
}

export interface WeeklyChallengeProposalPayload {
  kind: ChallengeKind;
  title: string;
  description: string;
  metric: WeeklyChallenge['metric'];
  difficulty?: ChallengeDifficulty;
  isMilestone?: boolean;
  /** Para qué semana: el reto se guarda con el id `${email}_${isoWeek}` de este día. */
  today: string;
}

/** Una rutina del coach (sin mesociclo): la plantilla que luego reutiliza. */
export interface WorkoutTemplateProposalPayload {
  name: string;
  exercises: WorkoutDayExerciseProposal[];
}

export interface MesocycleTemplateStageProposal {
  name: string;
  weeks: number;
  daysPerWeek: number;
  groups: Record<MuscleGroup, MuscleGroupConfig>;
  days?: { name: string; exercises: WorkoutDayExerciseProposal[] }[];
  deloadWeek?: number;
  reviewCadenceWeeks?: number;
  reviewType?: TaskType;
  /** Reparto propio de la etapa (16-10), con su ciclo y la distribución ya calculada. */
  reparto?: RepartoPropio;
  cycleDays?: number;
  distribution?: WeekDistribution;
}

export interface MesocycleTemplateProposalPayload {
  name: string;
  description?: string;
  stages: MesocycleTemplateStageProposal[];
}
/** `approved` = Dani la aprobó y la app la aplicó (lo de siempre).
 *  `aplicada` = la aplicó la máquina bajo su política (automático o con aviso).
 *  `deshecha` = se restauró el `snapshotAntes`. `caducada` = nadie la decidió
 *  a tiempo (p. ej. el día del reto ya pasó). */
export type AiProposalStatus = 'proposed' | 'approved' | 'rejected' | 'aplicada' | 'deshecha' | 'caducada'
  /** El autopiloto decidió pero NO escribió: se compara con lo que hizo Dani. */
  | 'sombra';

export type AutorPropuesta = 'asistente' | 'latido' | 'coach';
export type PoliticaPropuesta = 'automatico' | 'aviso' | 'proponer' | 'sombra';

/** Un documento tal y como estaba ANTES de aplicar la propuesta. `datos: null`
 *  = no existía (deshacer = borrarlo). Es lo que permite el botón «Deshacer»
 *  sin tener que adivinar qué había. */
export interface SnapshotDocumento {
  coleccion: string;
  id: string;
  datos: Record<string, unknown> | null;
  /** `datos` son solo los campos que se tocaron: deshacer los vuelve a poner
   *  con un update en vez de reescribir el documento entero. */
  parcial?: boolean;
}

// Bloque H2.1 — "la IA propone el bloque entero periodizado". Alcance real:
// el mesociclo con su semana de descarga (si aplica) más la cadencia de
// revisiones, ambos materializables de golpe al aprobar. Las reglas de
// `weeklyProgression` por ejercicio y las fases de nutrición NO entran aquí
// — dependen de datos que no existen todavía en el momento de la propuesta
// (los `Workout` del mesociclo, que Dani genera después con "Distribución";
// la dieta enlazada de cada fase). La justificación de la IA sobre cómo
// progresar sí viaja en `rationale`, como guía para cuando Dani configure la
// progresión por ejercicio.
export interface PeriodizationBlockPayload {
  mesocycle: Omit<Mesocycle, 'id'>;
  reviewCadenceWeeks: number; // cada cuántas semanas se programa una revisión
  reviewType: 'revision' | 'cuestionario' | 'foto';
}

/** Lo que hizo el latido en un atleta un día. Una entrada por acción. */
export interface LatidoProposalPayload {
  fecha: string;
  acciones: { tipo: string; texto: string }[];
}

/** Lo que el coach le contesta a una revisión (questionnaireResponses.respuestaCoach). */
export interface RespuestaRevisionProposalPayload {
  responseId: string;
  texto: string;
  /** Fecha de envío de la revisión, para la tarjeta. */
  submittedAt?: string;
}

/** Un mensaje del coach al atleta propuesto por el asistente. Al aplicarse se
 *  escribe en `mensajesCoach` (ver `MensajeCoach`, el canal de 29-10) como
 *  `aprobado` y firmado: la política o Dani ya lo han decidido. */
export interface MensajeAtletaProposalPayload {
  texto: string;
  /** Por qué se escribe: para agrupar en la bandeja y en la línea de tiempo; se traduce a `TipoMensajeCoach`. */
  motivo: 'semana_nueva' | 'perdidas' | 'peso_sin_registrar' | 'dolor' | 'viaje' | 'otro';
  semana?: number;
}

export type AiProposalPayload =
  | RecetaProposalPayload
  | EjercicioProposalPayload
  | PaqueteProposalPayload
  | MenuAMedidaProposalPayload
  | TareasAtletaProposalPayload
  | ResumenTecnicoProposalPayload
  | AlimentoAtletaProposalPayload
  | CrmProposalPayload
  | MensajeAtletaProposalPayload
  | RespuestaRevisionProposalPayload
  | LatidoProposalPayload
  | WeekPlanProposalPayload
  | Omit<Diet, 'id'>
  | Omit<Mesocycle, 'id'>
  | { checkInId: string; feedback: string }
  | PeriodizationBlockPayload
  | DossierPatch
  | RoadmapProposalPayload
  | NutritionProgramProposalPayload
  | SpecialDayProposalPayload
  | WorkoutDaysProposalPayload
  | LevelLadder
  | SetupConfigProposalPayload
  | PublishBlockProposalPayload
  | WeeklyChallengeProposalPayload
  | WorkoutTemplateProposalPayload
  | MesocycleTemplateProposalPayload;

/** Un comentario de Dani sobre una propuesta, escrito en la pantalla de
 *  Propuestas. Ni la aprueba ni la rechaza: queda con ella para poder pedirle
 *  a la IA que la rehaga atendiéndolos (los lee con get_proposal_feedback). */
export interface ProposalComment {
  at: string;    // ISO
  text: string;
}

export interface AiProposal {
  id: string;
  athleteId: string;       // email
  kind: AiProposalKind;
  status: AiProposalStatus;
  chatId: string;          // AiChat que la generó
  summary: string;         // una línea en español, para la tarjeta
  rationale: string;       // justificación de la IA, expandible
  payload: AiProposalPayload;
  expediente?: ProposalExpediente; // en qué se basó y qué dejó sin saber
  // «Antes → después» frente a lo que el atleta tiene hoy (su último
  // mesociclo, la dieta que ajusta, su periodización). Lo calcula la app al
  // crear la propuesta (src/ai/cambiosPropuesta.ts); vacío o ausente cuando no
  // hay nada con qué comparar (primer mes).
  cambios?: string[];
  /** Lo que Dani le ha dicho a esta propuesta sin aprobarla ni rechazarla. */
  comentarios?: ProposalComment[];
  baseEntityId?: string;   // dietId/mesocycleId que modifica (vs. nuevo)
  resultEntityId?: string; // id de la entidad real creada al aprobar
  createdAt: string;       // ISO
  reviewedAt?: string;     // ISO, al aprobar/rechazar
  // ── Autopiloto (28-10-2026) ────────────────────────────────────────────────
  /** Episodio que la generó (`episodios/{id}`); ausente en las del chat. */
  episodioId?: string;
  /** Quién la creó. Ausente = `asistente` (las de antes del 28-10). */
  autor?: AutorPropuesta;
  /** Con qué política se decidió. Ausente = `proponer` (lo de siempre). */
  politica?: PoliticaPropuesta;
  /** Lo que había antes de aplicarla, documento a documento. Se escribe al
   *  aplicar, venga de Dani o de la máquina. */
  snapshotAntes?: SnapshotDocumento[];
  aplicadaEn?: string;     // ISO
  /** Con política `aviso`: hasta cuándo puede Dani deshacerla sin más. */
  avisoHasta?: string;     // ISO
  deshechaEn?: string;     // ISO
  /** Si se comprobó después lo que el expediente decía esperar. */
  resultado?: { comprobadoEn: string; cumplioEsperado: boolean | null; nota: string };
  /** El texto que llegó al atleta, literal, si lo hubo. */
  paraAtleta?: string;
  /** Lo que Dani dijo de esta decisión en la auditoría de calidad (§5.4). */
  calidad?: { veredicto: 'bien' | 'mal' | 'no_vuelvas'; en: string; nota?: string };
}

// Nota de metodología ingerida desde la bóveda de Obsidian del coach (apuntes
// `interno-only` de cursos). Solo-coach: la IA la consulta vía search_knowledge
// para fundamentar sus propuestas, pero debe PARAFRASEAR, nunca reproducir el
// texto del curso al atleta (material de terceros).
export interface KnowledgeNote {
  id: string;              // `${folder}/${slug}` — determinista para reimportar sin duplicar
  title: string;
  folder: 'entrenamiento' | 'nutricion';
  tags: string[];
  text: string;            // cuerpo sin frontmatter
}

// Reglas fijas del coach para el asistente IA ("siempre empieza el mesociclo
// con una semana de descarga", etc.) — editables por el coach en la app,
// se inyectan en TODAS las conversaciones con prioridad sobre convenciones
// genéricas. Doc único de la colección coachSettings.
export interface CoachInstructions {
  text: string;
  updatedAt: string; // ISO
  /** Solo en las doctrinas: huella del texto por defecto del que partió esta
   *  copia, para poder avisar cuando se queda atrás (utils/doctrinaAtrasada.ts). */
  base?: string;
}

// Frases reutilizables para el feedback de revisiones (check-ins) — el coach
// las guarda una vez y las inserta con un clic en vez de escribirlas cada
// vez. Doc separado ('quickReplies') en la misma colección coachSettings.
export interface CoachQuickReplies {
  replies: string[];
  updatedAt: string; // ISO
}
