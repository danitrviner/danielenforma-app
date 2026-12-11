import type { Exercise, WorkoutEntryLog, WorkoutExercise, WorkoutLog } from '../types.js';
import { addDays } from './trainingWeek.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Cambiar un ejercicio por otro en la sesión (08-12-2026)

   Idea de Dani: «que el cliente pueda cambiar un ejercicio por otro (p. ej. un
   remo cuando la máquina está ocupada) y que yo lo configure desde
   entrenamiento». Decisión suya: UN sustituto fijo por ejercicio
   (`WorkoutExercise.sustituto`), el atleta no elige entre varios.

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

/** El sustituto que se le ofrece al atleta para este ejercicio, si lo hay y
 *  existe en el catálogo. */
export function sustitutoOfrecido<E extends Pick<Exercise, 'id'>>(
  we: Pick<WorkoutExercise, 'exerciseId' | 'sustituto'>,
  ejercicios: readonly E[],
): E | undefined {
  if (!we.sustituto || we.sustituto === we.exerciseId) return undefined;
  return ejercicios.find(e => e.id === we.sustituto);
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
  const { sustituto: _quitado, ...pauta } = we;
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
 * ejercicio o su sustituto entre medias— se descarta: mejor volver a lo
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
    if (!c || we.exerciseId !== c.de || we.sustituto !== c.a) return we;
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
