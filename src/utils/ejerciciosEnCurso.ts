import { addDays } from './trainingWeek.js';

/* Los ejercicios que un atleta entrena AHORA (15-12-2026): los de las rutinas
   que tiene asignadas en las dos últimas semanas y las dos próximas.

   Los usa el asistente para elegir el ejercicio de una corrección técnica, y
   Clips para emparejar lo que Dani dice en alto («ahora sentadilla») con un
   ejercicio de verdad. Solo nombres: nada de pesos, series ni datos de salud. */

export const DIAS_EN_CURSO = 14;

export interface EjercicioEnCurso { exerciseId: string; nombre: string; dia: string }

export function ejerciciosEnCurso(
  asignaciones: readonly { workoutId: string; date: string }[],
  rutinas: readonly { id: string; name?: string; exercises?: readonly { exerciseId: string }[] }[],
  ejercicios: readonly { id: string; name: string }[],
  hoy: string,
): EjercicioEnCurso[] {
  const desde = addDays(hoy, -DIAS_EN_CURSO), hasta = addDays(hoy, DIAS_EN_CURSO);
  const idsDeRutina = new Set(asignaciones.filter(a => a.date >= desde && a.date <= hasta).map(a => a.workoutId));
  const nombre = new Map(ejercicios.map(e => [e.id, e.name]));
  const vistos = new Set<string>();
  const salida: EjercicioEnCurso[] = [];
  for (const r of rutinas) {
    if (!idsDeRutina.has(r.id)) continue;
    for (const e of r.exercises ?? []) {
      if (vistos.has(e.exerciseId)) continue;
      vistos.add(e.exerciseId);
      salida.push({ exerciseId: e.exerciseId, nombre: nombre.get(e.exerciseId) ?? e.exerciseId, dia: r.name ?? '' });
    }
  }
  return salida;
}
