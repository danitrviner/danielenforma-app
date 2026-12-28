/* Informe de HISTORIAL de un atleta (28-12-2026, lista «NO PUEDO» del bot:
   Dani pidió el historial completo para pasárselo a un entrenador nuevo y hubo
   que decir que no a casi todo). Reúne en una llamada lo que antes no salía de
   ninguna tool: series por grupo muscular semana a semana, cómo ha ido cada
   ejercicio de la primera sesión a la última, todos los mesociclos con sus
   fechas (y cuáles se solapan), las fases de nutrición con fechas y lo que ha
   comido de media cada mes. Solo lectura. */
import { getDietCompletionLogsForAthlete, getDietsForAthlete, getExercises, getMesocycles, getNutritionProgram, getWorkoutLogs } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { diasDelResumen, paginar } from './comida.js';
import { tramosDeFases } from './seguimiento.js';
import { seriesPrincipales } from '../../utils/seriesPrincipales.js';
import { sinSesionesFuera } from '../../utils/sesionFuera.js';
import { rmDeSerie } from '../../utils/oneRepMax.js';
import { addDays, hoyIsoLocal, getWeekStart } from '../../utils/trainingWeek.js';
import { finDeBloque } from '../../utils/finDeBloque.js';
import type { Exercise, Mesocycle, WorkoutLog } from '../../types.js';

const esFecha = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const r1 = (n: number) => Math.round(n * 10) / 10;

export const SEMANAS_POR_DEFECTO = 12;
export const SEMANAS_MAXIMO = 52;
export const EJERCICIOS_POR_PAGINA = 40;

// ── Series por grupo y semana ───────────────────────────────────────────────

export interface SemanaDeSeries { semana: string; sesiones: number; series: Record<string, number> }

/** Series principales registradas por grupo muscular en cada semana de
 *  calendario (lunes). Las semanas sin registros no salen. */
export function seriesPorGrupoYSemana(logs: WorkoutLog[], exercises: Pick<Exercise, 'id' | 'muscleGroup'>[]): SemanaDeSeries[] {
  const grupoDe = new Map(exercises.map(e => [e.id, e.muscleGroup]));
  const porSemana = new Map<string, SemanaDeSeries>();
  for (const log of logs) {
    if (!esFecha(log.date)) continue;
    const semana = getWeekStart(log.date);
    const fila = porSemana.get(semana) ?? { semana, sesiones: 0, series: {} };
    let cuenta = false;
    for (const entry of log.entries ?? []) {
      const grupo = grupoDe.get(entry.exerciseId);
      const n = seriesPrincipales(entry.sets ?? []).length;
      if (!grupo || n === 0) continue;
      fila.series[grupo] = (fila.series[grupo] ?? 0) + n;
      cuenta = true;
    }
    if (cuenta) { fila.sesiones += 1; porSemana.set(semana, fila); }
  }
  return [...porSemana.values()].sort((a, b) => a.semana.localeCompare(b.semana));
}

// ── Progresión por ejercicio ────────────────────────────────────────────────

export interface MarcaDeEjercicio { fecha: string; kg: number; reps: number; rm: number }
export interface ProgresionDeEjercicio { ejercicio: string; grupo: string | null; sesiones: number; primera: MarcaDeEjercicio; ultima: MarcaDeEjercicio; mejor: MarcaDeEjercicio; cambioPct: number | null }

/** De cada ejercicio, la mejor serie de su primera sesión, de la última y de
 *  toda la ventana (por fuerza estimada), sin sesiones fuera de su gimnasio. */
export function progresionPorEjercicio(logs: WorkoutLog[], exercises: Pick<Exercise, 'id' | 'name' | 'muscleGroup'>[]): ProgresionDeEjercicio[] {
  const porId = new Map(exercises.map(e => [e.id, e]));
  const marcas = new Map<string, MarcaDeEjercicio[]>();
  for (const log of [...sinSesionesFuera(logs)].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const entry of log.entries ?? []) {
      let mejor: MarcaDeEjercicio | null = null;
      for (const s of seriesPrincipales(entry.sets ?? [])) {
        const kg = Number(s.weight) || 0, reps = Number(s.repsDone) || 0;
        if (reps <= 0 || s.fuera) continue;
        const rm = kg > 0 ? rmDeSerie({ weight: kg, repsDone: reps, rir: s.alFallo ? 0 : (s.rir ?? undefined), alFallo: s.alFallo }) : 0;
        if (!mejor || rm > mejor.rm || (rm === mejor.rm && reps > mejor.reps)) mejor = { fecha: log.date, kg, reps, rm: r1(rm) };
      }
      if (mejor) marcas.set(entry.exerciseId, [...(marcas.get(entry.exerciseId) ?? []), mejor]);
    }
  }
  return [...marcas.entries()].map(([id, ms]) => {
    const primera = ms[0], ultima = ms[ms.length - 1];
    const mejor = ms.reduce((m, x) => (x.rm > m.rm || (x.rm === m.rm && x.reps > m.reps) ? x : m));
    return {
      ejercicio: porId.get(id)?.name ?? id, grupo: porId.get(id)?.muscleGroup ?? null, sesiones: ms.length,
      primera, ultima, mejor,
      cambioPct: ms.length > 1 && primera.rm > 0 ? r1(((ultima.rm - primera.rm) / primera.rm) * 100) : null,
    };
  }).sort((a, b) => b.sesiones - a.sesiones || a.ejercicio.localeCompare(b.ejercicio));
}

// ── Mesociclos ──────────────────────────────────────────────────────────────

export interface MesoDelHistorial { id: string; numero: number; nombre: string | null; desde: string; hasta: string; semanas: number; objetivo: string | null; tipoDeFase: string | null; estado: 'terminado' | 'en curso' | 'por empezar'; sesionesRegistradas: number; seSolapaCon: number[] }

/** Todos los mesociclos, del más antiguo al más nuevo, con su estado a día de
 *  hoy y con cuáles se pisan en fechas (dos «en curso» a la vez). */
export function mesociclosDelHistorial(mesos: Mesocycle[], logs: WorkoutLog[], hoy: string): MesoDelHistorial[] {
  const filas = mesos.filter(m => esFecha(m.startDate)).map(m => {
    const hasta = finDeBloque(m);
    return {
      id: m.id, numero: m.number, nombre: m.name ?? null, desde: m.startDate, hasta, semanas: m.weeks,
      objetivo: m.objective || null, tipoDeFase: (m.phaseType as string | undefined) ?? null,
      estado: (hasta < hoy ? 'terminado' : m.startDate > hoy ? 'por empezar' : 'en curso') as MesoDelHistorial['estado'],
      sesionesRegistradas: logs.filter(l => (l.mesocycleId ? l.mesocycleId === m.id : l.date >= m.startDate && l.date <= hasta)).length,
      seSolapaCon: [] as number[],
    };
  }).sort((a, b) => a.desde.localeCompare(b.desde) || a.numero - b.numero);
  for (const a of filas) for (const b of filas) {
    if (a !== b && a.desde <= b.hasta && b.desde <= a.hasta) a.seSolapaCon.push(b.numero);
  }
  return filas;
}

// ── Lo comido de media cada mes ─────────────────────────────────────────────

export interface MesDeDiario { mes: string; dias: number; kcal: number; proteina_g: number; hidratos_g: number; grasa_g: number }

export function mediasMensuales(dias: { fecha: string; comido: { kcal: number; p: number; hc: number; g: number } }[]): MesDeDiario[] {
  const porMes = new Map<string, typeof dias>();
  for (const d of dias) porMes.set(d.fecha.slice(0, 7), [...(porMes.get(d.fecha.slice(0, 7)) ?? []), d]);
  const m = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
  return [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, ds]) => ({
    mes, dias: ds.length, kcal: m(ds.map(d => d.comido.kcal)), proteina_g: m(ds.map(d => d.comido.p)),
    hidratos_g: m(ds.map(d => d.comido.hc)), grasa_g: m(ds.map(d => d.comido.g)),
  }));
}

// ── La tool ─────────────────────────────────────────────────────────────────

export async function getInformeHistorial(email: string, input: Record<string, unknown>): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const hoy = hoyIsoLocal();
  const semanas = Math.min(Math.max(1, Math.round(Number(input.semanas) || SEMANAS_POR_DEFECTO)), SEMANAS_MAXIMO);
  const desde = esFecha(input.desde) ? input.desde : addDays(getWeekStart(hoy), -(semanas - 1) * 7);
  const [todosLosLogs, exercises, mesos, programa, dietas, diario] = await Promise.all([
    getWorkoutLogs(email), getExercises(), getMesocycles(email), getNutritionProgram(email),
    getDietsForAthlete(email), getDietCompletionLogsForAthlete(email),
  ]);
  const logs = todosLosLogs.filter(l => esFecha(l.date) && l.date >= desde && l.date <= hoy);
  const dias = diasDelResumen(diario.filter(l => l.date >= desde && l.date <= hoy), dietas);
  const porSemana = seriesPorGrupoYSemana(logs, exercises);
  const progresion = progresionPorEjercicio(logs, exercises);
  const marca = (m: MarcaDeEjercicio) => `${m.fecha} · ${m.kg} kg × ${m.reps}`;
  const compacta = (e: ProgresionDeEjercicio) => ({ ejercicio: e.ejercicio, grupo: e.grupo, sesiones: e.sesiones, primera: marca(e.primera), ultima: marca(e.ultima), mejor: marca(e.mejor), cambioPct: e.cambioPct });
  const parte = input.parte === 'series' || input.parte === 'ejercicios' ? input.parte : 'resumen';
  const cabecera = { cliente: perfil.displayName ?? email, desde, hasta: hoy, parte };
  if (parte === 'series') {
    return toResult({ ...cabecera, sesionesRegistradas: logs.length, seriesPorGrupoYSemana: porSemana, leyenda: 'Series principales registradas (sin calentamiento ni bajadas) por grupo muscular; cada semana empieza el lunes indicado. Una semana que no sale es una semana sin registros.' });
  }
  if (parte === 'ejercicios') {
    const { trozo, pagina, paginas } = paginar(progresion, input.pagina, EJERCICIOS_POR_PAGINA);
    return toResult({ ...cabecera, ejercicios: progresion.length, pagina, paginas, progresionPorEjercicio: trozo.map(compacta), leyenda: 'De cada ejercicio, la mejor serie (por fuerza estimada) de su primera sesión de la ventana, de la última y de toda la ventana. cambioPct compara la fuerza estimada de la última contra la primera; no cuentan las sesiones fuera de su gimnasio. Ordenados por número de sesiones.' });
  }
  const semanasConRegistro = porSemana.length;
  const mediaPorGrupo: Record<string, number> = {};
  for (const sem of porSemana) for (const [g, n] of Object.entries(sem.series)) mediaPorGrupo[g] = (mediaPorGrupo[g] ?? 0) + n;
  for (const g of Object.keys(mediaPorGrupo)) mediaPorGrupo[g] = r1(mediaPorGrupo[g] / semanasConRegistro);
  return toResult({
    ...cabecera,
    mesociclos: mesociclosDelHistorial(mesos, todosLosLogs, hoy),
    entreno: {
      sesionesRegistradas: logs.length, semanasConRegistro,
      seriesMediasPorGrupoYSemana: mediaPorGrupo,
      ejerciciosRegistrados: progresion.length,
      losMasHechos: progresion.slice(0, 10).map(compacta),
    },
    nutricion: {
      fasesDelProgramaActual: tramosDeFases(programa),
      dietas: dietas.map(d => ({ id: d.id, nombre: d.name, borrador: !!d.isDraft })),
      comidoDeMediaPorMes: mediasMensuales(dias),
    },
    leyenda: 'Todo es lo que el atleta REGISTRÓ en la app entre desde y hasta. Para el detalle pide parte «series» (series por grupo semana a semana) y parte «ejercicios» (todos los ejercicios, de la primera sesión a la última). seriesMediasPorGrupoYSemana: media de series principales por grupo en las semanas con registro. losMasHechos: los 10 ejercicios con más sesiones. mesociclos: TODOS, no solo los de la ventana; seSolapaCon = números de mesociclo que se pisan en fechas con ese (si hay dos «en curso», el que tiene sesiones registradas recientes es el que está usando). comidoDeMediaPorMes: media de los días CON registro (dias = cuántos). Programas de nutrición anteriores al actual no se guardan: solo queda el vigente. Para el peso mes a mes usa get_historial_peso; para un ejercicio serie a serie, get_historial_ejercicio; para sueño, estrés y perímetros, get_questionnaire_trends y get_progress_metrics.',
  });
}
