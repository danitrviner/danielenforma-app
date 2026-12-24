import type { WorkoutAssignment, WorkoutExercise, WorkoutLog } from '../types.js';
import { seriesPrincipales } from './seriesPrincipales.js';
import { conBackoffsDesdeTop } from './topSet.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Una sesión ya hecha se enseña como se hizo, no como está la rutina hoy

   Una rutina de mesociclo es UN documento reutilizado en todas las vueltas.
   Cambiar el mesociclo —regenerarlo, cambiar un ejercicio, reasignarlo— edita
   ese documento, y con él cambiaba también el pasado: el lunes ya entrenado se
   pintaba con los ejercicios NUEVOS, y las series apuntadas de los ejercicios
   que ya no estaban en la rutina desaparecían de la pantalla. Peor: si el
   atleta abría ese lunes para corregir un peso y guardaba, el registro se
   reescribía a partir de la rutina nueva y esas series se borraban de verdad
   (13-10, «han perdido parte de los datos de los ejercicios»).

   La regla: si todo lo apuntado sigue en la rutina, nada cambia. Si falta
   algo, manda el registro: se enseñan los ejercicios que se hicieron, en el
   orden en que se hicieron, con la pauta de la rutina cuando sigue ahí y con
   una pauta deducida de las propias series cuando ya no.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Pauta mínima de un ejercicio que ya no está en la rutina, sacada de lo que
 *  se apuntó: tantas series como se hicieron (las bajadas y miniseries no son
 *  series) y el rango de reps real. */
function pautaDeducida(entrada: WorkoutLog['entries'][number], order: number): WorkoutExercise {
  const reps = entrada.sets.map(s => s.repsDone).filter(r => r > 0);
  const min = reps.length > 0 ? Math.min(...reps) : 0;
  const max = reps.length > 0 ? Math.max(...reps) : 0;
  return {
    exerciseId: entrada.exerciseId,
    order,
    sets: Math.max(1, seriesPrincipales(entrada.sets).length),
    reps: reps.length === 0 ? '—' : min === max ? String(min) : `${min}-${max}`,
    restSeconds: 0,
    rir: entrada.sets[0]?.rir ?? 0,
  };
}

/**
 * Los ejercicios con los que pintar (o editar) una sesión ya registrada.
 * `rutina` es la rutina actual, ya resuelta para esa semana; puede venir vacía
 * si la rutina se borró.
 */
export function ejerciciosDeSesionHecha(
  rutina: readonly WorkoutExercise[],
  log: Pick<WorkoutLog, 'entries'>,
): WorkoutExercise[] {
  // Un ejercicio que se cambió por su sustituto ese día se pinta como el que
  // se hizo, en su sitio y con su pauta (utils/cambioDeEjercicio.ts).
  const ordenada = rutina.slice().sort((a, b) => a.order - b.order).map(we => {
    const cambiado = log.entries.find(e => e.cambioDe === we.exerciseId && e.exerciseId !== we.exerciseId);
    if (!cambiado) return we;
    const { sustitutos: _, ...pauta } = we;
    return { ...pauta, exerciseId: cambiado.exerciseId };
  });
  const enRutina = new Set(ordenada.map(we => we.exerciseId));
  if (log.entries.every(e => enRutina.has(e.exerciseId))) return ordenada;

  return log.entries.map((entrada, i) => {
    const pautado = ordenada.find(we => we.exerciseId === entrada.exerciseId);
    return pautado ? { ...pautado, order: i } : pautaDeducida(entrada, i);
  });
}

interface FilaDeSesion {
  weight: string;
  done: boolean;
  segmento?: boolean;
  segmentoDe?: number;
}

/**
 * La tabla de un ejercicio al EDITAR una sesión ya terminada: lo que se apuntó
 * y, detrás, las series pautadas que faltan, sin marcar y prerrellenadas como
 * en una sesión normal (23-12-2026). Antes solo salía lo apuntado: quien le
 * daba a «Terminar» sin querer se encontraba los ejercicios que le faltaban
 * con la tabla vacía y no podía añadirlos.
 *
 * Sin marcar no se guardan, así que abrir y guardar no cambia el registro. Con
 * todas las series hechas no se toca nada: las bajadas que no hizo no reabren
 * el ejercicio (se siguen pudiendo añadir a mano).
 */
export function filasParaEditar<F extends FilaDeSesion>(
  hechas: readonly F[], prerrelleno: readonly F[],
  /** Las series pautadas (`expandSetGroups`), para el peso de las back-off. */
  pautas: Parameters<typeof conBackoffsDesdeTop>[1],
): F[] {
  const principales = seriesPrincipales(hechas);
  const pendientes = seriesPrincipales(prerrelleno).slice(principales.length);
  if (pendientes.length === 0) return [...hechas];

  // Un segmento antiguo sin `segmentoDe` es de la última serie HECHA; se fija
  // aquí porque con las pendientes detrás la última ya es otra.
  const segmentosHechos = hechas.filter(f => f.segmento)
    .map(f => (f.segmentoDe || principales.length === 0 ? f : { ...f, segmentoDe: principales.length }));
  const yaHechos = segmentosHechos.map(f => f.segmentoDe);
  const segmentosPendientes = prerrelleno.filter(f => {
    if (!f.segmento) return false;
    const i = yaHechos.indexOf(f.segmentoDe);
    if (i === -1) return true;
    yaHechos.splice(i, 1);
    return false;
  });

  const filas: F[] = [...principales, ...pendientes, ...segmentosHechos, ...segmentosPendientes];
  return principales.reduce<F[]>((acc, _, i) => [...conBackoffsDesdeTop(acc, pautas, i)], filas);
}

/**
 * El registro de una asignación. Primero por id; si no, por fecha —una
 * asignación recreada al reprogramar tiene id nuevo, pero el entreno de ese
 * día sigue siendo suyo—. Misma regla que `estadoDeAsignacion.ts`.
 */
export function logDeAsignacion<L extends Pick<WorkoutLog, 'assignmentId' | 'date' | 'workoutId'>>(
  logs: readonly L[],
  asignacion: Pick<WorkoutAssignment, 'id' | 'date' | 'workoutId'>,
): L | undefined {
  return logs.find(l => l.assignmentId === asignacion.id)
    ?? logs.find(l => l.date === asignacion.date && l.workoutId === asignacion.workoutId)
    ?? logs.find(l => l.date === asignacion.date);
}
