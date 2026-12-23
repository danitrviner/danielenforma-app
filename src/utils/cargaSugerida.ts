import { WorkoutExercise, WorkoutEntryLog, WorkoutLog } from '../types.js';
import { expandSetGroups } from './setGroups.js';
import { seriesPrincipales } from './tecnicaDeSerie.js';
import type { TipoDeSemana } from './tipoDeSemana.js';
import { esSerieFuera, esSesionFuera } from './sesionFuera.js';
import { addDays } from './trainingWeek.js';

/* Doble progresión: se sube la carga cuando el atleta llegó al TOPE del rango
   de repeticiones A RIR PAUTADO. Si no llegó, se repite la carga y se busca
   una rep más. Es lo que el coach haría mirando la sesión anterior; aquí la
   tabla ya llega con ese peso puesto y una frase que dice por qué.

   «A RIR pautado» (17-11-2026): lo hecho se lleva al esfuerzo que pidió el
   coach antes de compararlo con el rango (`repsAlRirPautado`). Si el RIR no lo
   apuntó el atleta —se guardó el pautado sin tocar, o es un registro antiguo—
   vale el criterio de siempre: las repeticiones tal cual, con su RIR igual o
   mayor que el del coach y sin fallo. */

export function rangoDeReps(reps: string): { min: number; max: number } | null {
  const nums = (reps.match(/\d+/g) ?? []).map(Number).filter(n => n > 0);
  if (nums.length === 0) return null;
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

/** +1 kg en cargas pequeñas (mancuernas ligeras, poleas), +2,5 kg a partir de 20 kg. */
export function incrementoDe(peso: number): number {
  return peso < 20 ? 1 : 2.5;
}

/* ── El salto de carga (P12 11-11-2026, corregido 21-12-2026) ──────────────
   El historial dice qué pesos ha ido usando el atleta, no qué discos o placas
   tiene la máquina. Quien pasó de 20 a 25 kg en un remo puede tener placas de
   1,25: el salto «real» de 5 kg era una suposición, y con ella la app le
   decía «el siguiente peso son 5 kg más de golpe, llega a 16 repeticiones
   antes de subir». Dani (21-12): eso no es verdad, en las máquinas hay saltos
   de 0,25, 1,25 o 2,5. Así que al llegar al tope del rango SIEMPRE toca subir,
   y nunca se supone un salto mayor que el estándar (+1 o +1,25 / +2,5 kg): si el
   historial enseña uno más pequeño, ese. El atleta ajusta el peso a lo que
   tenga su máquina. */

/** Lo que se sube al llegar al tope: el estándar, o el salto del historial si es menor. */
export function pasoDeSubida(peso: number, salto?: number | null): number {
  const estandar = incrementoDe(peso);
  if (salto != null && salto > 0 && salto < estandar) return salto;
  // Microcargas (Dani, 23-12-2026): por debajo de 20 kg, quien se mueve en
  // pesos de 1,25 en 1,25 (7,5 / 10 / 12,5, o 5 / 6,25) sube 1,25 y no 1: con
  // +1 se le proponían 8,5 o 18,5 kg, que no existen en su máquina. Quien usa
  // kilos sueltos (3, 4, 5) sigue subiendo de 1 en 1.
  if (peso < 20 && enRejillaDe125(peso) && (salto != null ? enRejillaDe125(salto) : !Number.isInteger(peso))) return 1.25;
  return estandar;
}

const enRejillaDe125 = (n: number) => Number.isInteger(Math.round(n * 100) / 125);

/**
 * El salto de carga que el atleta usa de verdad en un ejercicio: la diferencia
 * más repetida entre pesos consecutivos de su historial (a igualdad, la menor).
 * `null` si solo ha usado un peso: no hay con qué saberlo. Las series hechas
 * fuera de su gimnasio no cuentan: sus kilos son de otras máquinas.
 */
export function saltoReal(logs: readonly Pick<WorkoutLog, 'entries'>[], exerciseId: string): number | null {
  const pesos = new Set<number>();
  for (const log of logs) {
    for (const e of log.entries) {
      if (e.exerciseId !== exerciseId) continue;
      for (const s of seriesPrincipales(e.sets)) if (s.weight > 0 && !esSerieFuera(s)) pesos.add(s.weight);
    }
  }
  const orden = [...pesos].sort((a, b) => a - b);
  const veces = new Map<number, number>();
  for (let i = 1; i < orden.length; i++) {
    const d = Math.round((orden[i] - orden[i - 1]) * 100) / 100;
    // Por debajo de 1 kg solo valen los saltos de placa (0,5 / 0,75). Un 0,6
    // suelto es apuntar 29,4 un día y 30 otro, no un salto de la máquina: con
    // él la app proponía «sube de 20 a 20,6 kg» (23-12-2026).
    if (d >= 1 || (d >= 0.5 && Number.isInteger(d * 4))) veces.set(d, (veces.get(d) ?? 0) + 1);
  }
  if (veces.size === 0) return null;
  return [...veces.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

export interface SerieSugerida { peso: number; reps: number }

export interface CargaSugerida {
  /** Por serie (mismo orden que `expandSetGroups`): la carga a usar hoy, o null si se repite. */
  series: (SerieSugerida | null)[];
  /** Frase para el atleta, o null si no hay nada que subir. */
  resumen: string | null;
}

const kg = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 2 })} kg`;

/** Una serie ya hecha, en lo que importa para decidir la carga. */
export interface SerieHecha {
  weight: number; repsDone: number; rir: number; alFallo?: boolean;
  /** ¿El RIR lo eligió el atleta? Ver `WorkoutSetLog.rirApuntado`. */
  rirApuntado?: boolean;
}

/**
 * Las repeticiones de una serie ya hecha, llevadas al RIR PAUTADO (D1a,
 * 17-11-2026): repeticiones hechas + (RIR hecho − RIR pautado), con el mismo
 * peso y un mínimo de 1. Al fallo cuenta como RIR 0.
 *
 * Dani: «si hago 10 repeticiones y marco RIR 0 cuando tenía que haber hecho
 * RIR 1, en la siguiente sesión me tiene que marcar 9». Y al revés: 10 a RIR 3
 * con RIR 1 pautado son 12. El RIR del coach no se toca; lo que se mueve es la
 * referencia con la que se calcula la sesión siguiente.
 *
 * Solo se normaliza si el RIR lo apuntó el atleta (`rirApuntado === true`). Si
 * se guardó el pautado sin tocar, o el registro es de antes de que existiera la
 * marca, no se sabe cuánto apretó: se usa lo hecho tal cual.
 */
export function repsAlRirPautado(
  serie: Pick<SerieHecha, 'repsDone' | 'rir' | 'alFallo' | 'rirApuntado'>, rirPautado: number,
): number {
  if (serie.rirApuntado !== true || !(serie.repsDone > 0)) return serie.repsDone;
  const rirHecho = serie.alFallo ? 0 : Number(serie.rir);
  if (!Number.isFinite(rirHecho) || !Number.isFinite(rirPautado)) return serie.repsDone;
  return Math.max(1, serie.repsDone + (rirHecho - rirPautado));
}

/** Lo que toca con una serie que llegó al tope del rango con margen. */
export type Veredicto =
  /** Sube: `peso` es la carga nueva y `reps` el mínimo del rango. */
  { que: 'subir'; peso: number; reps: number;
    /** El peso ya superado en una sesión ANTERIOR a la última, si la subida sale de él. */
    superado?: number };

/* ── El peso que ya superó (22-12-2026) ────────────────────────────────────
   La app solo miraba la última sesión. Una atleta hizo tríceps katana con
   5 kg × 12, a la semana siguiente 3 × 12, y a la tercera se le dijo «prueba
   con 4 kg»: una subida que en realidad era bajar. Si la última vez llegó al
   tope y en la sesión de JUSTO ANTES ya había llegado con más peso, se sube
   desde ese. Si la última vez NO llegó al tope, manda esa sesión: con menos
   peso y sin llegar, hoy no toca pedirle más.

   Solo la sesión de justo antes (23-12-2026). El primer día se miraban 4
   semanas, y con los registros reales salió mal: quien lleva dos o más
   sesiones con menos peso lo ha bajado A PROPÓSITO («bajé de peso para hacer
   el recorrido completo», «me compré una rodillera») y la app le devolvía de
   golpe al peso de antes más un salto: hack de 80 a 112,5 kg, press de hombros
   de 45 a 67,5. Un bache es UNA sesión; dos seguidas ya es una decisión. */

/** ¿Le molestó algo ese día? Lo marcó, o lo escribió en la nota («el codo me
 *  dolía un poco»), que es lo que hace casi siempre. Ante la duda, no se le
 *  empuja a volver al peso de antes. */
function huboMolestia(entry: Pick<WorkoutEntryLog, 'queParo' | 'molestia' | 'note'>): boolean {
  return entry.queParo === 'molestia' || (entry.molestia ?? 0) > 0
    || /dolor|dol[ií]|duele|molest|pinchaz|lesi[oó]n/i.test(entry.note ?? '');
}

/** Lo más lejos que puede quedar la sesión de justo antes, desde la última. */
const DIAS_PESO_SUPERADO = 28;

/**
 * Las series de la sesión de JUSTO ANTES de la última de un ejercicio, para
 * saber si ya había superado más peso (una lista con una sesión, o vacía). No
 * hay nada que mirar si en la última hubo una máquina
 * nueva (`nuevaReferencia`: lo de antes no se compara) y en una molestia (bajar
 * peso por dolor no es un despiste). Las sesiones fuera de su gimnasio no cuentan.
 */
export function sesionesPreviasDe(
  logs: readonly WorkoutLog[], exerciseId: string, antesDe: string, sinLogId?: string,
): SerieHecha[][] {
  const out: SerieHecha[][] = [];
  let desde: string | null = null;
  const anteriores = logs
    .filter(l => l.date < antesDe && l.id !== sinLogId && !esSesionFuera(l))
    .sort((a, b) => b.date.localeCompare(a.date));
  for (const log of anteriores) {
    if (desde && log.date < desde) break;
    const entry = log.entries.find(e => e.exerciseId === exerciseId);
    if (!entry) continue;
    if (huboMolestia(entry)) break;
    const series = seriesPrincipales(entry.sets);
    if (series.some(s => s.repsDone > 0)) {
      if (desde) { out.push(series); break; }
      else desde = addDays(log.date, -DIAS_PESO_SUPERADO); // la última: ya es `previa`
    }
    if (entry.nuevaReferencia) break;
  }
  return out;
}

/* ── El tope de la máquina (23-12-2026) ────────────────────────────────────
   Una atleta llegó a 60 kg × 18 en abducciones, que es todo lo que tiene su
   máquina, y la app le seguía diciendo «prueba con 62,5». Lo escribió en la
   nota: «la máquina tiene 60 de límite. Debería recomendarme más reps».

   La app no puede adivinarlo: lo marca el atleta en la sesión («La máquina no
   da más peso») y queda en `WorkoutEntryLog.topeDeMaquina`. El tope es el peso
   más alto de esa sesión. Desde entonces nunca se propone más que eso: si va
   por debajo, se sube hasta el tope; si ya está en él, se mantiene el peso y
   se le piden más repeticiones. Se olvida solo si un día apunta más peso
   (resulta que sí había) o marca «otra máquina o recorrido». */

/** El tope de la máquina de un ejercicio, en kg, o `null` si no lo ha marcado
 *  (o ya no vale). Solo miran las sesiones anteriores a `antesDe`. */
export function topeDeMaquina(logs: readonly WorkoutLog[], exerciseId: string, antesDe: string): number | null {
  let despues = 0; // lo más que ha cargado DESPUÉS de marcarlo
  const orden = logs.filter(l => l.date < antesDe && !esSesionFuera(l)).sort((a, b) => b.date.localeCompare(a.date));
  for (const log of orden) {
    const entry = log.entries.find(e => e.exerciseId === exerciseId);
    if (!entry) continue;
    const max = Math.max(0, ...seriesPrincipales(entry.sets).filter(s => s.repsDone > 0 && !esSerieFuera(s)).map(s => s.weight));
    if (entry.topeDeMaquina && max > 0) return despues > max ? null : max;
    if (entry.nuevaReferencia) return null;
    despues = Math.max(despues, max);
  }
  return null;
}

/**
 * EL criterio de «toca subir», uno solo para toda la app (F7c, 17-11-2026):
 * llegó al tope del rango A RIR PAUTADO. `null` = se repite la carga.
 *
 * Con el RIR apuntado por el atleta, las repeticiones se llevan antes al RIR
 * del coach (`repsAlRirPautado`): 10 a RIR 3 con RIR 1 pautado son 12, y 10 al
 * fallo son 9. Sin apuntar, lo de siempre: las repeticiones hechas, con el RIR
 * pautado o más y sin ir al fallo.
 *
 * Lo usan la tarjeta de la sesión (`sugerirCarga`) y el reto «toca subir»
 * (retosDeRendimiento). Antes el reto solo miraba las repeticiones: al atleta
 * que llegó al tope yendo al fallo el reto le decía «sube» y la tarjeta, el
 * mismo día, le dejaba el peso de siempre.
 */
export function veredictoDeSerie(
  prev: SerieHecha | undefined, pauta: { reps: string; rir: number }, salto?: number | null,
  /** Esa serie en la sesión de justo antes (`sesionesPreviasDe`): si ahí ya superó más peso, se sube desde ese. */
  anteriores: readonly (SerieHecha | undefined)[] = [],
  /** El tope de su máquina (`topeDeMaquina`): nunca se propone más peso que ese. */
  tope?: number | null,
): Veredicto | null {
  const rango = rangoDeReps(pauta.reps);
  if (!prev || !rango || prev.weight <= 0) return null;
  // Sin el RIR apuntado no hay con qué normalizar: no sube quien fue al fallo
  // ni quien se guardó con menos margen del pautado.
  if (prev.rirApuntado !== true && (prev.alFallo || prev.rir < pauta.rir)) return null;
  const reps = repsAlRirPautado(prev, pauta.rir);
  if (reps < rango.max) return null;
  const superado = Math.max(prev.weight, ...anteriores.map(s => (s && veredictoDeSerie(s, pauta) ? s.weight : 0)));
  let peso = Math.round((superado + pasoDeSubida(superado, salto)) * 100) / 100;
  if (tope != null && tope > 0 && peso > tope) {
    if (prev.weight >= tope) return null; // ya está en el tope: mismo peso, más repeticiones
    peso = tope;
  }
  return { que: 'subir', peso, reps: rango.min, ...(superado > prev.weight ? { superado } : {}) };
}

/**
 * La serie de la última vez con la que se compara la fila `i` de hoy (F19).
 * Normalmente es la misma serie. Si la última vez hubo menos series que las
 * pautadas hoy (sesión cortada, o venir de una descarga con la mitad), las
 * filas de más toman la última serie con repeticiones en vez de llegar en
 * blanco; lo mismo si esa serie se guardó sin repeticiones. Sin ninguna serie
 * con repeticiones, lo que hubiera en esa posición.
 */
export function serieDeReferencia<T extends { repsDone: number }>(previas: readonly T[], i: number): T | undefined {
  const suya = previas[i];
  if (suya && suya.repsDone > 0) return suya;
  for (let k = previas.length - 1; k >= 0; k--) if (previas[k].repsDone > 0) return previas[k];
  return suya;
}

export function sugerirCarga(
  we: WorkoutExercise, previa: WorkoutEntryLog | undefined,
  /** Salto del historial (`saltoReal`): solo se usa si es menor que +1 / +2,5 kg. */
  salto?: number | null,
  /** Semana de descarga, puente o vuelta de parón (`tipoDeSemana`), si lo es. */
  semana?: TipoDeSemana | null,
  /** Sesión fuera del gimnasio habitual (utils/sesionFuera.ts). */
  fuera = false,
  /** La sesión de justo antes de `previa` (`sesionesPreviasDe`). */
  anteriores: readonly (readonly SerieHecha[])[] = [],
  /** El tope de su máquina (`topeDeMaquina`), si lo ha marcado. */
  tope?: number | null,
): CargaSugerida {
  const filas = expandSetGroups(we);
  // F7a: en descarga, puente y vuelta de parón no se sube. La semana es para
  // recuperar o readaptarse, y una frase de «hoy prueba con más» iba justo en
  // contra de lo que el coach ha programado: se repite lo de la última vez.
  // Fuera de su gimnasio tampoco: los kilos de allí no son los de aquí, y lo
  // que se le pide es el RIR.
  if (!previa || semana || fuera) return { series: filas.map(() => null), resumen: null };
  const previas = seriesPrincipales(previa.sets);
  let superado = 0;
  const series = filas.map((fila, i) => {
    const v = veredictoDeSerie(serieDeReferencia(previas, i), fila, salto, anteriores.map(s => serieDeReferencia(s, i)), tope);
    superado = Math.max(superado, v?.superado ?? 0);
    return v ? { peso: v.peso, reps: v.reps } : null;
  });
  const suben = series.filter((s): s is SerieSugerida => s !== null);
  if (suben.length === 0) {
    // En el tope de la máquina y con el rango cumplido: no hay más kilos que
    // poner, así que lo que se busca es una repetición más.
    const enElTope = tope != null && tope > 0 && filas.some((fila, i) => {
      const prev = serieDeReferencia(previas, i);
      return !!prev && prev.weight >= tope && veredictoDeSerie(prev, fila) != null;
    });
    return {
      series,
      resumen: enElTope
        ? `Con ${kg(tope!)} ya estás en el tope de la máquina, así que hoy no subimos peso. Mantenlo y busca una repetición más que la última vez en cada serie.`
        : null,
    };
  }
  const pesos = [...new Set(suben.map(s => s.peso))];
  // En la voz del coach, no de la app (Dani, 28-10-2026): el atleta lo lee
  // como un consejo suyo, y por eso se hace más caso.
  const resumen = suben.length === filas.length && pesos.length === 1
    ? `${superado > 0 ? `Hace poco ya llegaste al tope de repeticiones con ${kg(superado)}` : 'La última vez llegaste al tope de repeticiones con margen'}. Hoy quiero que pruebes con ${kg(pesos[0])} y vemos cómo va. Es normal que salgan menos repeticiones que la última vez.`
    : `En ${suben.length} de ${filas.length} series llegaste al tope con margen. Ahí te he subido el peso: pruébalo y vemos cómo va. Es normal que salgan menos repeticiones.`;
  return { series, resumen };
}

export interface ConsejoEnVivo {
  /** Índice de la serie a la que se refiere (la siguiente sin hacer). */
  serie: number;
  peso: number;
  texto: string;
}

/**
 * Consejo en plena sesión: si la última serie marcada pasó del tope del rango
 * con el esfuerzo pautado (su RIR igual o mayor que el del coach, sin fallo),
 * la siguiente pide más peso. Es lo que diría el coach al lado del banco, en
 * vez de esperar a la semana que viene. `null` si no toca decir nada o si la
 * siguiente ya lleva ese peso o más.
 */
export function consejoEnVivo(
  we: Pick<WorkoutExercise, 'sets' | 'reps' | 'rir' | 'setGroups'>,
  sets: readonly { weight: string; repsDone: string; rir: string; done: boolean; segmento?: boolean }[],
  salto?: number | null,
  /** Semana de descarga, puente o vuelta de parón (`tipoDeSemana`), si lo es. */
  semana?: TipoDeSemana | null,
  /** Sesión fuera del gimnasio habitual (utils/sesionFuera.ts). */
  fuera = false,
  /** El tope de su máquina (`topeDeMaquina`), si lo ha marcado. */
  tope?: number | null,
): ConsejoEnVivo | null {
  // F7a: en las semanas de aflojar tampoco se pide más peso a mitad de sesión.
  // Ni fuera de su gimnasio: allí el peso lo elige él para llegar al RIR.
  if (semana || fuera) return null;
  const filas = expandSetGroups(we);
  const principales = sets.map((s, i) => ({ s, i })).filter(x => !x.s.segmento);
  const siguiente = principales.findIndex(x => !x.s.done);
  if (siguiente <= 0) return null;
  const hecha = principales[siguiente - 1].s;
  const proxima = principales[siguiente];
  const rango = rangoDeReps(filas[siguiente - 1]?.reps ?? '');
  const peso = parseFloat(hecha.weight);
  const reps = parseInt(hecha.repsDone, 10);
  if (!rango || !(peso > 0) || !(reps > rango.max) || hecha.rir === 'fallo') return null;
  if (Number(hecha.rir) < (filas[siguiente - 1]?.rir ?? 0)) return null;
  let nuevo = Math.round((peso + pasoDeSubida(peso, salto)) * 100) / 100;
  if (tope != null && tope > 0 && nuevo > tope) {
    if (peso >= tope) return null; // no hay más peso que poner
    nuevo = tope;
  }
  if ((parseFloat(proxima.s.weight) || 0) >= nuevo) return null;
  const rangoTxt = rango.min === rango.max ? `${rango.max}` : `${rango.min}-${rango.max}`;
  return {
    serie: proxima.i,
    peso: nuevo,
    // «Si te sobraba», no «aún te sobraba» (F20b): el RIR llega prerrellenado
    // con el pautado y puede que el atleta ni lo haya tocado. No se afirma algo
    // que quizá no ha dicho.
    texto: `Te has pasado del rango (${reps} reps en ${rangoTxt}). Si te sobraba, sube a ${kg(nuevo)} en la siguiente serie y vemos cómo va.`,
  };
}
