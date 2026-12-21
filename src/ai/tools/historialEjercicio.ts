/* Historial de UN ejercicio de un atleta, sesión a sesión (21-12-2026, lista
   «NO PUEDO» del bot: Gonzalo M. preguntó por sus reps y kilos reales de
   dominadas y get_training_history solo da los ejercicios con más tonelaje
   del periodo, agregados). Solo lectura. */
import { getExercises, getWorkoutLogs } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { claveDeEjercicio } from '../validators.js';
import { esSerieFuera } from '../../utils/sesionFuera.js';
import type { Exercise, WorkoutLog } from '../../types.js';

const esFecha = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Los ejercicios del catálogo que encajan con lo que se pide: el nombre
 *  exacto (sin caja ni acentos) gana; si no, los que lo contienen. */
export function buscarEjercicios(catalogo: Pick<Exercise, 'id' | 'name'>[], pedido: string): Pick<Exercise, 'id' | 'name'>[] {
  const clave = claveDeEjercicio(pedido);
  if (!clave) return [];
  const exactos = catalogo.filter(e => claveDeEjercicio(e.name) === clave || e.id === pedido.trim());
  if (exactos.length) return exactos;
  const palabras = clave.split(' ');
  return catalogo.filter(e => { const n = claveDeEjercicio(e.name); return palabras.every(p => n.includes(p)); });
}

export interface SesionDeEjercicio {
  fecha: string;
  ejercicio: string;
  series: { kg: number; reps: number; rir: number | 'fallo'; fuera?: true }[];
  segmentos?: { kg: number; reps: number; trasLaSerie?: number }[];
  mejorSerie: { kg: number; reps: number } | null;
  cambiadoPor?: string;
  nota?: string;
}

/** Cada sesión en la que aparece alguno de los ejercicios, de la más reciente a la más vieja. */
export function sesionesDeEjercicios(logs: WorkoutLog[], ids: Set<string>, nombreDe: Map<string, string>, desde?: string): SesionDeEjercicio[] {
  const out: SesionDeEjercicio[] = [];
  for (const log of [...logs].sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))) {
    if (desde && log.date < desde) continue;
    for (const e of log.entries) {
      if (!ids.has(e.exerciseId) && !(e.cambioDe && ids.has(e.cambioDe))) continue;
      const principales = e.sets.filter(s => !s.segmento);
      const segmentos = e.sets.filter(s => s.segmento);
      if (principales.length === 0 && segmentos.length === 0) continue;
      const mejor = principales.reduce<{ kg: number; reps: number } | null>((m, s) =>
        !m || s.weight > m.kg || (s.weight === m.kg && s.repsDone > m.reps) ? { kg: s.weight, reps: s.repsDone } : m, null);
      out.push({
        fecha: log.date,
        ejercicio: nombreDe.get(e.exerciseId) ?? e.exerciseId,
        series: principales.map(s => ({ kg: s.weight, reps: s.repsDone, rir: s.alFallo ? 'fallo' as const : s.rir, ...(esSerieFuera(s) ? { fuera: true as const } : {}) })),
        ...(segmentos.length ? { segmentos: segmentos.map(s => ({ kg: s.weight, reps: s.repsDone, ...(s.segmentoDe ? { trasLaSerie: s.segmentoDe } : {}) })) } : {}),
        mejorSerie: mejor,
        ...(e.cambioDe && e.cambioDe !== e.exerciseId ? { cambiadoPor: `Pautado ${nombreDe.get(e.cambioDe) ?? e.cambioDe}; hizo ${nombreDe.get(e.exerciseId) ?? e.exerciseId}` } : {}),
        ...(e.note ? { nota: e.note } : {}),
      });
    }
  }
  return out;
}

export async function getHistorialEjercicio(email: string, input: Record<string, unknown>): Promise<string> {
  const pedido = typeof input.ejercicio === 'string' ? input.ejercicio.trim() : '';
  if (!pedido) return toResult({ error: 'Falta ejercicio (nombre o id)' });
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const [catalogo, logs] = await Promise.all([getExercises(), getWorkoutLogs(email)]);
  const encontrados = buscarEjercicios(catalogo, pedido);
  if (encontrados.length === 0) return toResult({ error: `No encuentro ningún ejercicio que se llame «${pedido}». Mira el nombre exacto en get_sesiones_mesociclo o get_exercise_library.` });
  const nombreDe = new Map(catalogo.map(e => [e.id, e.name]));
  const desde = esFecha(input.desde) ? input.desde : undefined;
  const max = Math.min(Math.max(1, Math.round(Number(input.max_sesiones) || 20)), 60);
  const todas = sesionesDeEjercicios(logs, new Set(encontrados.map(e => e.id)), nombreDe, desde);
  // Varios ejercicios con ese nombre y ninguno hecho: que el modelo afine.
  const hechos = new Set(todas.map(s => s.ejercicio));
  return toResult({
    cliente: perfil.displayName ?? email,
    ejercicios: encontrados.map(e => ({ id: e.id, nombre: e.name, sesiones: todas.filter(s => s.ejercicio === e.name).length })).filter(e => e.sesiones > 0 || encontrados.length <= 5),
    sesionesTotales: todas.length,
    sesiones: todas.slice(0, max),
    ...(todas.length > max ? { recortado: `Salen las ${max} más recientes de ${todas.length}; usa desde o max_sesiones (hasta 60) para ver más.` } : {}),
    ...(todas.length === 0 ? { note: 'No tiene ninguna sesión registrada con ese ejercicio.' } : {}),
    ...(hechos.size > 1 ? { aviso: 'Salen varios ejercicios que encajan con el nombre: separa por el campo ejercicio.' } : {}),
    leyenda: 'Lo que registró el atleta en la app, serie a serie. kg = carga apuntada (en dominadas y fondos suele ser el lastre; 0 = peso corporal). rir «fallo» = llegó al fallo. segmentos = bajadas o miniseries de dropset/myoreps tras una serie (no cuentan como serie). fuera = serie hecha fuera de su gimnasio (no comparar pesos). cambiadoPor = cambió el ejercicio pautado por su sustituto ese día.',
  });
}
