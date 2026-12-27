import type { Exercise, WorkoutEntryLog, WorkoutExercise, WorkoutLog } from '../types.js';
import { addDays } from './trainingWeek.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Cambiar un ejercicio por otro en la sesión (08-12-2026)

   Idea de Dani: «que el cliente pueda cambiar un ejercicio por otro (p. ej. un
   remo cuando la máquina está ocupada) y que yo lo configure desde
   entrenamiento». Primero uno fijo por ejercicio; desde el 14-12-2026 varias
   variantes en orden (`WorkoutExercise.sustitutos`, hasta `MAX_SUSTITUTOS`):
   «si no tiene remo en T, que haga un remo…». El atleta elige entre ellas.

   · El cambio es de un día: solo vive en la sesión abierta (y en su
     borrador). La rutina y el mesociclo no se tocan.
   · Se conserva la pauta entera (series, reps, RIR, bloques, técnica,
     descanso): solo cambia el ejercicio.
   · El registro guarda el ejercicio HECHO en `exerciseId` y el pautado en
     `cambioDe`: tonelaje, 1RM y series por grupo cuentan lo real sin que
     ningún cálculo tenga que saber nada de esto.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Un cambio hecho en la sesión: de qué ejercicio pautado a cuál. */
export interface CambioEnSesion {
  de: string;
  a: string;
}

/** Lo que la tarjeta del atleta enseña de cada variante. */
export interface VarianteOfrecida {
  id: string;
  nombre: string;
  detalle?: string;
}

/** Cuántas variantes puede dejar el coach por ejercicio. */
export const MAX_SUSTITUTOS = 3;

/** Las variantes que se le ofrecen al atleta para este ejercicio, en el
 *  orden del coach: solo las que existen en el catálogo, sin repetir y nunca
 *  el propio ejercicio. */
export function sustitutosOfrecidos<E extends Pick<Exercise, 'id'>>(
  we: Pick<WorkoutExercise, 'exerciseId' | 'sustitutos'>,
  ejercicios: readonly E[],
): E[] {
  const vistos = new Set<string>([we.exerciseId]);
  const out: E[] = [];
  for (const id of we.sustitutos ?? []) {
    if (vistos.has(id)) continue;
    vistos.add(id);
    const e = ejercicios.find(x => x.id === id);
    if (e) out.push(e);
    if (out.length >= MAX_SUSTITUTOS) break;
  }
  return out;
}

/** Pone o quita una variante de la lista del coach (al final; tope
 *  `MAX_SUSTITUTOS`). Lista vacía = sin campo. */
export function alternarSustituto(
  we: Pick<WorkoutExercise, 'exerciseId' | 'sustitutos'>,
  id: string,
): Pick<WorkoutExercise, 'sustitutos'> {
  const lista = (we.sustitutos ?? []).filter(x => x !== we.exerciseId);
  const nueva = lista.includes(id)
    ? lista.filter(x => x !== id)
    : id === we.exerciseId || lista.length >= MAX_SUSTITUTOS ? lista : [...lista, id];
  return { sustitutos: nueva.length ? nueva : undefined };
}

/** Lo que se enseña bajo el nombre del sustituto: su material y lo que hizo
 *  la última vez con él (la mejor serie principal), si lo ha hecho. */
export function detalleDelSustituto(
  e: Pick<Exercise, 'equipment'>,
  ultima: Pick<WorkoutEntryLog, 'sets'> | undefined,
): string {
  const material = e.equipment?.length ? e.equipment.join(', ') : '';
  const series = (ultima?.sets ?? []).filter(s => !s.segmento && s.repsDone > 0);
  const mejor = series.reduce<(typeof series)[number] | undefined>(
    (m, s) => (!m || s.weight > m.weight || (s.weight === m.weight && s.repsDone > m.repsDone) ? s : m), undefined);
  const marca = mejor
    ? (mejor.weight > 0 ? `${mejor.weight} kg × ${mejor.repsDone}` : `${mejor.repsDone} reps`) + ' la última vez'
    : 'Sin registro todavía';
  return material ? `${material} · ${marca}` : marca;
}

/** El ejercicio de la sesión cambiado por `sustituto`, con la misma pauta. */
export function cambiarEjercicio(
  we: WorkoutExercise,
  sustituto: Pick<Exercise, 'id' | 'muscleGroup'>,
): WorkoutExercise {
  const { sustitutos: _quitadas, ...pauta } = we;
  return {
    ...pauta,
    exerciseId: sustituto.id,
    // El grupo del que se HACE: es el que cuentan las series por grupo.
    ...(sustituto.muscleGroup ? { muscleGroup: sustituto.muscleGroup } : {}),
  };
}

/**
 * Vuelve a aplicar los cambios de un borrador sobre la sesión recién
 * resuelta (por índice). Un cambio que ya no encaja —el coach cambió el
 * ejercicio o sus variantes entre medias— se descarta: mejor volver a lo
 * pautado que dejar un ejercicio que nadie ha permitido.
 */
export function reaplicarCambios(
  ordenados: readonly WorkoutExercise[],
  cambios: readonly (CambioEnSesion | null | undefined)[] | undefined,
  ejercicios: readonly Pick<Exercise, 'id' | 'muscleGroup'>[],
): { ejercicios: WorkoutExercise[]; originales: (WorkoutExercise | undefined)[] } {
  const originales: (WorkoutExercise | undefined)[] = [];
  const resultado = ordenados.map((we, i) => {
    const c = cambios?.[i];
    if (!c || we.exerciseId !== c.de || !we.sustitutos?.includes(c.a)) return we;
    const sustituto = ejercicios.find(e => e.id === c.a);
    if (!sustituto) return we;
    originales[i] = we;
    return cambiarEjercicio(we, sustituto);
  });
  return { ejercicios: resultado, originales };
}

/** La entrada de un registro que corresponde al ejercicio PAUTADO
 *  `exerciseId`: la suya o la del sustituto que se hizo en su lugar. */
export function entradaDelPautado<E extends Pick<WorkoutEntryLog, 'exerciseId' | 'cambioDe'>>(
  entries: readonly E[],
  exerciseId: string,
): E | undefined {
  return entries.find(e => e.exerciseId === exerciseId && !e.cambioDe)
    ?? entries.find(e => e.cambioDe === exerciseId)
    ?? entries.find(e => e.exerciseId === exerciseId);
}

/** Cuántas veces y en cuántos días cuenta el aviso al coach. */
export const AVISO_CAMBIOS = { veces: 3, dias: 28 } as const;

/**
 * Ejercicios pautados que, con ESTA sesión (aún no está en `logs`), el atleta
 * ha cambiado justo `AVISO_CAMBIOS.veces` veces en los últimos
 * `AVISO_CAMBIOS.dias` días. Justo al llegar, no cada vez de ahí en adelante:
 * un aviso por racha, no uno por sesión.
 */
export function cambiosRepetidos(
  logs: readonly Pick<WorkoutLog, 'id' | 'date' | 'entries'>[],
  sesion: { date: string; entries: readonly Pick<WorkoutEntryLog, 'cambioDe'>[]; sinLogId?: string },
): { exerciseId: string; veces: number }[] {
  const desde = addDays(sesion.date, -(AVISO_CAMBIOS.dias - 1));
  const hoy = new Set(sesion.entries.map(e => e.cambioDe).filter((id): id is string => !!id));
  const out: { exerciseId: string; veces: number }[] = [];
  for (const id of hoy) {
    const antes = logs.filter(l => l.id !== sesion.sinLogId && l.date >= desde && l.date <= sesion.date
      && l.entries.some(e => e.cambioDe === id)).length;
    const veces = antes + 1;
    if (veces === AVISO_CAMBIOS.veces) out.push({ exerciseId: id, veces });
  }
  return out;
}

/** Un ejercicio pautado que el atleta cambió por otro, y cuándo. */
export interface CambioHecho {
  /** El pautado (`cambioDe`). */
  de: string;
  /** El que hizo en su lugar. */
  a: string;
  veces: number;
  /** Días en que lo cambió, del más antiguo al más reciente. */
  fechas: string[];
}

/**
 * Los cambios de ejercicio que el atleta hizo entre `desde` y `hasta` (los dos
 * incluidos), agrupados por pareja pautado → hecho. Primero el que más veces;
 * a igualdad, el más reciente. Es lo que leen el asistente y la Revisión del
 * coach: antes el cambio solo se veía en el aviso del tercer cambio.
 */
export function cambiosHechos(
  logs: readonly Pick<WorkoutLog, 'date' | 'entries'>[],
  desde: string,
  hasta: string,
): CambioHecho[] {
  const porPareja = new Map<string, CambioHecho>();
  for (const l of logs) {
    if (l.date < desde || l.date > hasta) continue;
    for (const e of l.entries) {
      if (!e.cambioDe || e.cambioDe === e.exerciseId) continue;
      const clave = `${e.cambioDe}→${e.exerciseId}`;
      const c = porPareja.get(clave) ?? { de: e.cambioDe, a: e.exerciseId, veces: 0, fechas: [] };
      if (!c.fechas.includes(l.date)) { c.fechas.push(l.date); c.veces += 1; }
      porPareja.set(clave, c);
    }
  }
  const lista = [...porPareja.values()];
  for (const c of lista) c.fechas.sort();
  return lista.sort((x, y) => y.veces - x.veces || y.fechas[y.fechas.length - 1].localeCompare(x.fechas[x.fechas.length - 1]));
}
