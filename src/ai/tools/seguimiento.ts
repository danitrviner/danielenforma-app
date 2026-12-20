/* Lecturas que el asistente no tenía (20-12-2026, lista «NO PUEDO» del bot de
   revisiones): las sesiones y el calendario publicado de un mesociclo, las
   fotos de progreso, el historial de peso cruzado con las fases de nutrición
   y quién usa el menú en formato batchcooking. Todo solo lectura. */
import { getAllUserProfiles, getAthleteNutritionConfig, getCardioAssignmentsForAthlete, getExercises, getMesocycles, getNutritionProgram, getOnboarding, getProgressPhotos, getBodyweightForAthlete, getWeeklyMenusForAthlete, getWorkoutAssignmentsByMesocycleIds, getWorkouts } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { computePhaseStartDate } from '../../utils/fasesNutricion.js';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek.js';
import { atletasActivos, esAnonimizado } from '../../utils/atletas.js';
import { puedeAnalizarseConIA } from '../consentimientoIA.js';
import type { BodyweightLog, Mesocycle, NutritionProgram, ProgressPhoto, UserProfile } from '../../types.js';

const esFecha = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

// ── Sesiones y calendario de un mesociclo ───────────────────────────────────

/** El fin (exclusivo) de un mesociclo: inicio + semanas. */
const finDe = (m: Pick<Mesocycle, 'startDate' | 'weeks'>) => addDays(m.startDate, (m.weeks || 0) * 7);

/** El meso que se pide (por id o por número) o, sin nada, el que está en curso hoy (o el último que empezó). */
export function elegirMesociclo(mesos: Mesocycle[], hoy: string, pedido?: { id?: unknown; numero?: unknown }): Mesocycle | null {
  if (typeof pedido?.id === 'string' && pedido.id) return mesos.find(m => m.id === pedido.id) ?? null;
  if (pedido?.numero !== undefined && pedido.numero !== null && pedido.numero !== '') return mesos.find(m => m.number === Number(pedido.numero)) ?? null;
  const empezados = mesos.filter(m => m.startDate && m.startDate <= hoy).sort((a, b) => b.startDate.localeCompare(a.startDate));
  return empezados.find(m => hoy < finDe(m)) ?? empezados[0] ?? [...mesos].sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null;
}

export async function getSesionesMesociclo(email: string, input: Record<string, unknown>): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const hoy = hoyIsoLocal();
  const mesos = (await getMesocycles(email)).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const lista = mesos.map(m => ({ id: m.id, numero: m.number, nombre: m.name ?? null, semanas: m.weeks, inicio: m.startDate, fin: addDays(finDe(m), -1), objetivo: m.objective, enCurso: m.startDate <= hoy && hoy < finDe(m) }));
  if (mesos.length === 0) return toResult({ cliente: perfil.displayName ?? email, mesociclos: [], note: 'No tiene ningún mesociclo.' });
  const meso = elegirMesociclo(mesos, hoy, { id: input.mesocycle_id, numero: input.numero });
  if (!meso) return toResult({ error: 'No encuentro ese mesociclo.', mesociclos: lista });

  const [rutinas, ejercicios, asignaciones, cardio] = await Promise.all([
    getWorkouts(), getExercises(), getWorkoutAssignmentsByMesocycleIds([meso.id]), getCardioAssignmentsForAthlete(email),
  ]);
  const nombreDe = new Map(ejercicios.map(e => [e.id, e.name]));
  const delMeso = rutinas.filter(w => w.mesocycleId === meso.id).sort((a, b) => (a.dayIndex ?? 99) - (b.dayIndex ?? 99) || a.name.localeCompare(b.name));
  const sesiones = delMeso.map(w => ({
    id: w.id, nombre: w.name, dia: w.dayIndex ?? null,
    ejercicios: [...w.exercises].sort((a, b) => a.order - b.order).map(e => ({
      ejercicio: nombreDe.get(e.exerciseId) ?? `(id ${e.exerciseId})`, exerciseId: e.exerciseId,
      series: e.sets, reps: e.reps, rir: e.rir, descanso_s: e.restSeconds,
      ...(e.technique ? { tecnica: e.technique } : {}),
      ...(e.setGroups?.length ? { gruposDeSeries: e.setGroups } : {}),
      ...(e.alterna ? { alternaCon: nombreDe.get(e.alterna) ?? e.alterna } : {}),
      ...(e.notes ? { notas: e.notes } : {}),
    })),
  }));

  const nombreSesion = new Map(delMeso.map(w => [w.id, w.name]));
  const fechas = asignaciones.filter(a => a.athleteId === email || a.athleteId === perfil.userId).sort((a, b) => a.date.localeCompare(b.date));
  const porEstado: Record<string, number> = {};
  for (const a of fechas) porEstado[a.status] = (porEstado[a.status] ?? 0) + 1;
  const ventana = esFecha(input.hasta) ? input.hasta : addDays(hoy, 14);
  const proximas = fechas.filter(a => a.date >= hoy && a.date <= ventana).map(a => ({ fecha: a.date, sesion: nombreSesion.get(a.workoutId) ?? a.workoutId, estado: a.status, ...(a.note ? { nota: a.note } : {}) }));
  const recientes = fechas.filter(a => a.date < hoy && a.date >= addDays(hoy, -14)).map(a => ({ fecha: a.date, sesion: nombreSesion.get(a.workoutId) ?? a.workoutId, estado: a.status }));

  return toResult({
    cliente: perfil.displayName ?? email,
    mesociclo: { id: meso.id, numero: meso.number, nombre: meso.name ?? null, semanas: meso.weeks, inicio: meso.startDate, fin: addDays(finDe(meso), -1), objetivo: meso.objective, diasPorSemana: meso.daysPerWeek, semanasDescarga: meso.semanasDescarga ?? (meso.deloadWeek ? [meso.deloadWeek] : []), ...(meso.notasSemana ? { notasSemana: meso.notasSemana } : {}) },
    sesiones,
    calendarioPublicado: {
      total: fechas.length, primera: fechas[0]?.date ?? null, ultima: fechas[fechas.length - 1]?.date ?? null, porEstado,
      ultimas2Semanas: recientes, proximas: { hasta: ventana, sesiones: proximas },
      ...(fechas.length === 0 ? { aviso: 'Este mesociclo no tiene ninguna sesión publicada en su calendario.' } : {}),
    },
    cardio: cardio.filter(c => c.active).map(c => ({ tipo: c.type, vecesPorSemana: c.timesPerWeek ?? null, minutos: c.targetDurationSec ? Math.round(c.targetDurationSec / 60) : null, zona: c.targetZone ?? null, ...(c.date ? { fecha: c.date } : {}), ...(c.intervals?.length ? { intervalos: c.intervals } : {}), ...(c.program ? { programa: c.program } : {}) })),
    mesociclos: lista,
  });
}

// ── Fotos de progreso ───────────────────────────────────────────────────────

export interface TandaDeFotos { fecha: string; fotos: { vista: string; url: string }[] }

/** Las fotos agrupadas por día, de la más antigua a la más nueva. */
export function tandasDeFotos(fotos: ProgressPhoto[]): TandaDeFotos[] {
  const porDia = new Map<string, TandaDeFotos>();
  for (const f of [...fotos].sort((a, b) => a.date.localeCompare(b.date) || a.view.localeCompare(b.view))) {
    const t = porDia.get(f.date) ?? { fecha: f.date, fotos: [] };
    t.fotos.push({ vista: f.view, url: f.url });
    porDia.set(f.date, t);
  }
  return [...porDia.values()];
}

export async function getFotosProgreso(email: string, input: Record<string, unknown>): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const tandas = tandasDeFotos(await getProgressPhotos(email));
  if (tandas.length === 0) return toResult({ cliente: perfil.displayName ?? email, tandas: 0, note: 'No ha subido ninguna foto de progreso.' });
  const que = typeof input.cuales === 'string' ? input.cuales : 'primera_y_ultima';
  let elegidas: TandaDeFotos[];
  if (esFecha(input.fecha)) elegidas = tandas.filter(t => t.fecha === input.fecha);
  else if (que === 'todas') elegidas = tandas;
  else if (que === 'ultimas') elegidas = tandas.slice(-3);
  else elegidas = tandas.length === 1 ? tandas : [tandas[0], tandas[tandas.length - 1]];
  return toResult({
    cliente: perfil.displayName ?? email,
    tandas: tandas.length, fechas: tandas.map(t => `${t.fecha} (${t.fotos.map(f => f.vista).join('/')})`),
    elegidas,
    note: 'Las url son las imágenes: para verlas hay que descargarlas. Vistas: front = frente, side = perfil, back = espalda.',
  });
}

// ── Historial de peso y fases de nutrición ──────────────────────────────────

export interface TramoDeFase { nombre: string; tipo: string; desde: string; hasta: string; de: 'nutricion' | 'entreno' }

/** Las fases del programa de nutrición con sus fechas. `tipo` = déficit, mantenimiento, superávit o «sin tipo». */
export function tramosDeFases(programa: NutritionProgram | null): TramoDeFase[] {
  if (!programa?.startDate || !programa.phases?.length) return [];
  return programa.phases.map((f, i) => {
    const desde = computePhaseStartDate(programa, i);
    return { nombre: f.name, tipo: f.phaseType ?? (f.objetivo ? String(f.objetivo) : 'sin tipo'), desde, hasta: addDays(desde, f.weeks * 7 - 1), de: 'nutricion' as const };
  });
}

/** Los mesociclos con su tipo de fase (definición, hipertrofia…): cubren los
 *  meses anteriores al programa de nutrición actual, que se rehace entero. */
export function tramosDeMesociclos(mesos: Pick<Mesocycle, 'number' | 'name' | 'startDate' | 'weeks' | 'phaseType'>[]): TramoDeFase[] {
  return mesos.filter(m => esFecha(m.startDate) && m.weeks > 0 && m.phaseType).map(m => ({
    nombre: m.name || `Meso ${m.number}`, tipo: m.phaseType as string, desde: m.startDate, hasta: addDays(m.startDate, m.weeks * 7 - 1), de: 'entreno' as const,
  }));
}

const PERDIDA = /deficit|déficit|perd|defin|grasa/i;
const SIN_TIPO = 'sin tipo';

export interface MesDePeso { mes: string; media: number; registros: number; fase: string | null; perdida: boolean | null; cambioKg: number | null }

/** Media de cada mes y su cambio frente al mes anterior con datos. La fase es
 *  la del día 15 del mes (nutrición y mesociclo). `perdida`: true si alguna
 *  es de pérdida de grasa, false si hay fase con tipo y ninguna lo es, null si
 *  no se sabe. */
export function mesesDePeso(registros: Pick<BodyweightLog, 'date' | 'weight'>[], tramos: TramoDeFase[]): MesDePeso[] {
  const porMes = new Map<string, number[]>();
  for (const r of registros) {
    if (!(r.weight > 20 && r.weight < 300) || !esFecha(r.date)) continue;
    const mes = r.date.slice(0, 7);
    (porMes.get(mes) ?? porMes.set(mes, []).get(mes)!).push(r.weight);
  }
  const meses = [...porMes.keys()].sort();
  let previa: number | null = null;
  return meses.map(mes => {
    const pesos = porMes.get(mes)!;
    const media = pesos.reduce((s, x) => s + x, 0) / pesos.length;
    const mitad = `${mes}-15`;
    const fases = tramos.filter(t => t.desde <= mitad && mitad <= t.hasta);
    const conTipo = fases.filter(t => t.tipo !== SIN_TIPO);
    const perdida = conTipo.length === 0 ? null : conTipo.some(t => PERDIDA.test(t.tipo) || PERDIDA.test(t.nombre));
    const fila: MesDePeso = { mes, media: r1(media), registros: pesos.length, fase: fases.length ? fases.map(t => `${t.nombre} (${t.tipo})`).join(' + ') : null, perdida, cambioKg: previa === null ? null : r2(media - previa) };
    previa = media;
    return fila;
  });
}

/** Cambio medio al mes contando solo los meses con fase conocida que NO es de pérdida de grasa. */
export function mediaSinPerdida(meses: MesDePeso[]): { kgMes: number | null; mesesContados: number } {
  const validos = meses.filter(m => m.cambioKg !== null && m.perdida === false);
  if (validos.length === 0) return { kgMes: null, mesesContados: 0 };
  return { kgMes: r2(validos.reduce((s, m) => s + (m.cambioKg as number), 0) / validos.length), mesesContados: validos.length };
}

const noEsCoach = (p: UserProfile) => p.role !== 'coach' && !!p.email && !/@danielenforma\.app$/i.test(p.email);

/** Para las listas de todos los clientes: solo salen quienes aceptaron el análisis del asistente. */
async function conConsentimiento(perfiles: UserProfile[]): Promise<{ si: UserProfile[]; no: number }> {
  const si: UserProfile[] = [];
  for (const p of perfiles) if (puedeAnalizarseConIA(await getOnboarding(p.email).catch(() => null))) si.push(p);
  return { si, no: perfiles.length - si.length };
}

export async function getHistorialPeso(input: Record<string, unknown>): Promise<string> {
  const email = typeof input.athlete_email === 'string' ? input.athlete_email.trim() : '';
  const desde = esFecha(input.desde) ? input.desde : undefined;
  if (email) {
    const perfil = await findProfile(email);
    if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
    const [registros, programa, mesos] = await Promise.all([getBodyweightForAthlete(email, desde), getNutritionProgram(email), getMesocycles(email)]);
    const tramos = [...tramosDeMesociclos(mesos), ...tramosDeFases(programa)];
    const meses = mesesDePeso(registros, tramos);
    return toResult({
      cliente: perfil.displayName ?? email, registros: registros.length,
      primero: registros[0] ? { fecha: registros[0].date, kg: registros[0].weight } : null,
      ultimo: registros.length ? { fecha: registros[registros.length - 1].date, kg: registros[registros.length - 1].weight } : null,
      fases: tramos, meses, mediaAlMesSinPerdida: mediaSinPerdida(meses),
      note: 'Peso de la báscula que registra el atleta en la app (bodyweightLogs). La fase de cada mes sale del programa de nutrición actual (solo sus fases, no las de programas anteriores) y del tipo de fase de cada mesociclo. Los meses sin fase conocida (perdida = null) no entran en la media sin pérdida.',
    });
  }
  // Las bajas cuentan: su historial de peso es tan válido como el de los activos.
  const { si: perfiles, no: sinConsentimiento } = await conConsentimiento((await getAllUserProfiles()).filter(p => noEsCoach(p) && !esAnonimizado(p)));
  const filas = [];
  for (const p of perfiles) {
    const [registros, programa, mesos] = await Promise.all([getBodyweightForAthlete(p.email, desde), getNutritionProgram(p.email), getMesocycles(p.email)]);
    if (registros.length < 2) continue;
    const meses = mesesDePeso(registros, [...tramosDeMesociclos(mesos), ...tramosDeFases(programa)]);
    const media = mediaSinPerdida(meses);
    const sinFase = meses.filter(m => m.cambioKg !== null && m.perdida === null).length;
    filas.push({ cliente: p.displayName ?? p.email, email: p.email, registros: registros.length, desde: registros[0].date, hasta: registros[registros.length - 1].date, ...media, mesesSinFaseConocida: sinFase });
  }
  const conDato = filas.filter(f => f.kgMes !== null);
  const total = conDato.reduce((s, f) => s + f.mesesContados, 0);
  return toResult({
    clientesConPeso: filas.length, clientesSinPeso: perfiles.length - filas.length,
    ...(sinConsentimiento ? { sinConsentimiento: `${sinConsentimiento} clientes no salen porque no han aceptado el análisis del asistente.` } : {}),
    mediaGlobalKgMes: total ? r2(conDato.reduce((s, f) => s + (f.kgMes as number) * f.mesesContados, 0) / total) : null,
    clientes: filas.sort((a, b) => (b.kgMes ?? -99) - (a.kgMes ?? -99)),
    note: 'kgMes = cambio medio de un mes al siguiente (media mensual de la báscula), contando solo los meses cuya fase se conoce (programa de nutrición actual o tipo de fase del mesociclo) y no es de pérdida de grasa. Los meses sin fase conocida no cuentan (mesesSinFaseConocida). mediaGlobalKgMes pondera por meses contados.',
  });
}

// ── Batchcooking ────────────────────────────────────────────────────────────

export async function getBatchcooking(input: Record<string, unknown>): Promise<string> {
  const email = typeof input.athlete_email === 'string' ? input.athlete_email.trim() : '';
  let sinConsentimiento = 0;
  let perfiles: UserProfile[];
  if (email) perfiles = [await findProfile(email)].filter((p): p is UserProfile => !!p);
  else ({ si: perfiles, no: sinConsentimiento } = await conConsentimiento(atletasActivos(await getAllUserProfiles()).filter(noEsCoach)));
  if (email && perfiles.length === 0) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const filas = [];
  for (const p of perfiles) {
    const [alta, config, menus] = await Promise.all([getOnboarding(p.email), getAthleteNutritionConfig(p.email).catch(() => null), getWeeklyMenusForAthlete(p.email)]);
    const publicado = menus.filter(m => m.status === 'published').sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt))[0];
    const borrador = menus.filter(m => m.status === 'draft').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    // Lo que ajustó el atleta en su configuración manda sobre lo que dijo en el alta (utils/hechoCon.ts).
    const loPidio = (config?.batchCookingPreferred ?? alta?.batchCookingPreferred) === true;
    const enMenu = publicado?.batchCooking === true;
    if (!email && !loPidio && !enMenu && borrador?.batchCooking !== true) continue;
    filas.push({
      cliente: p.displayName ?? p.email, email: p.email, loPrefiere: loPidio,
      menuPublicado: publicado ? { nombre: publicado.name, publicado: (publicado.publishedAt ?? publicado.createdAt).slice(0, 10), batchcooking: publicado.batchCooking === true } : null,
      ...(borrador ? { borrador: { nombre: borrador.name, batchcooking: borrador.batchCooking === true } } : {}),
    });
  }
  return toResult({
    clientes: filas,
    ...(sinConsentimiento ? { sinConsentimiento: `${sinConsentimiento} clientes activos no se miran porque no han aceptado el análisis del asistente.` } : {}),
    note: 'El batchcooking no es un ajuste de la dieta: es cómo se genera el menú semanal (el interruptor «batch» al generarlo, que se rellena con lo que el atleta pidió en el alta). loPrefiere = lo marcó en el alta o en su configuración. batchcooking=true en el menú publicado = lo tiene activado de verdad.',
  });
}
