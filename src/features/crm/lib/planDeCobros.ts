// El plan de cobros de un servicio, editable: cuántas cuotas, de cuánto y qué
// día cada una. Lo usa la hoja «Editar servicio» y el alta / la renovación.
//
// Puro y aparte para poder probarlo, porque aquí está la regla que no puede
// fallar (Dani, 18-12-2026: «las renovaciones se tienen que poder modificar y
// fraccionar»): lo que ya está cobrado NI SE PIERDE NI SE DUPLICA. Una cuota
// cobrada —entera o a medias— es fija: no cambia de importe ni de fecha y no se
// puede quitar. Todo lo demás se puede rehacer.
import { repartirEnCuotas } from './dinero';
import { sumarMeses } from './fechas';
import type { CrmPago, CrmServicio } from '../types';

export interface LineaDeCobro {
  /** Estable entre renders; no se guarda. */
  clave: string;
  /** El cobro que ya existe. Sin `id` es una cuota nueva. */
  id?: string;
  importeCents: number;
  /** Día en que toca cobrarla (`fechaEmision`). */
  fecha: string;
  /** Ya cobrada, entera o a medias: se enseña pero no se toca. */
  fija: boolean;
}

/** Seis cuotas de 232,83 € no suman 1.397 €: hasta un euro es redondeo. */
export const REDONDEO_CENTS = 100;

let serie = 0;
const claveNueva = () => `nueva-${++serie}`;

function enOrden<T extends { fecha: string }>(lineas: T[]): T[] {
  return lineas.map((l, i) => ({ l, i })).sort((a, b) => a.l.fecha.localeCompare(b.l.fecha) || a.i - b.i).map(x => x.l);
}

/** Los cobros del servicio tal como están hoy, en el orden en que se cobran. */
export function planActual(pagosDelServicio: CrmPago[]): LineaDeCobro[] {
  return [...pagosDelServicio]
    .sort((a, b) => a.fechaEmision.localeCompare(b.fechaEmision) || (a.numeroCuota ?? 0) - (b.numeroCuota ?? 0))
    .map(p => ({ clave: p.id, id: p.id, importeCents: p.importeCents, fecha: p.fechaEmision, fija: p.estado !== 'pendiente' }));
}

/** Plan desde cero: `n` cuotas iguales, una al mes desde `primera`. */
export function planNuevo(importeCents: number, n: number, primera: string): LineaDeCobro[] {
  if (importeCents <= 0 || !primera) return [];
  return repartirEnCuotas(importeCents, n).map((c, i) => ({
    clave: claveNueva(), importeCents: c, fecha: sumarMeses(primera, i), fija: false,
  }));
}

export function sumaDe(lineas: LineaDeCobro[]): number {
  return lineas.reduce((s, l) => s + l.importeCents, 0);
}

/**
 * Reparte lo que queda por cobrar en `n` cuotas iguales, una al mes desde
 * `primera`. Las fijas se quedan como están; las pendientes se sustituyen.
 */
export function repartirLoPendiente(
  lineas: LineaDeCobro[], importeCents: number, n: number, primera: string,
): LineaDeCobro[] {
  const fijas = lineas.filter(l => l.fija);
  return enOrden([...fijas, ...planNuevo(importeCents - sumaDe(fijas), n, primera)]);
}

export function anadirLinea(lineas: LineaDeCobro[], importeCents: number, hoy: string): LineaDeCobro[] {
  const ultima = enOrden(lineas).at(-1);
  const falta = Math.max(0, importeCents - sumaDe(lineas));
  return [...lineas, { clave: claveNueva(), importeCents: falta, fecha: ultima ? sumarMeses(ultima.fecha, 1) : hoy, fija: false }];
}

export type Descuadre =
  | { clase: 'cuadra' }
  | { clase: 'sin_cuotas' }
  | { clase: 'falta'; cents: number }
  | { clase: 'sobra'; cents: number }
  /** El importe nuevo es menor que lo que ya se ha cobrado. */
  | { clase: 'menos_que_lo_cobrado'; cents: number };

/** ¿Suman las cuotas el importe del servicio? Sin cuotas es válido: no se generó cobro. */
export function descuadre(lineas: LineaDeCobro[], importeCents: number): Descuadre {
  if (lineas.length === 0) return { clase: 'sin_cuotas' };
  const fijo = sumaDe(lineas.filter(l => l.fija));
  if (fijo - importeCents >= REDONDEO_CENTS) return { clase: 'menos_que_lo_cobrado', cents: fijo };
  const dif = sumaDe(lineas) - importeCents;
  if (Math.abs(dif) < REDONDEO_CENTS) return { clase: 'cuadra' };
  return dif < 0 ? { clase: 'falta', cents: -dif } : { clase: 'sobra', cents: dif };
}

/** Motivo por el que el plan no se puede guardar, o null si vale. */
export function errorDelPlan(lineas: LineaDeCobro[], importeCents: number): string | null {
  if (lineas.some(l => !l.fija && (!l.fecha || !(l.importeCents > 0)))) return 'Cada cuota necesita importe y fecha.';
  const d = descuadre(lineas, importeCents);
  if (d.clase === 'menos_que_lo_cobrado') return 'El importe no puede ser menor que lo ya cobrado.';
  if (d.clase === 'falta' || d.clase === 'sobra') return 'Las cuotas no suman el importe del servicio.';
  return null;
}

export function conceptoDeCuota(nombre: string, numero: number, total: number): string {
  return total > 1 ? `${nombre} (${numero}/${total})` : nombre;
}

export interface CambioDeCobro {
  id: string;
  importeCents?: number;
  fechaEmision?: string;
  concepto?: string;
  /** `null` quita la numeración (el plan se queda en un solo cobro). */
  numeroCuota?: number | null;
  totalCuotas?: number | null;
}

export interface CobroNuevo {
  concepto: string;
  importeCents: number;
  fechaEmision: string;
  numeroCuota?: number;
  totalCuotas?: number;
}

export interface CambiosDelPlan {
  crear: CobroNuevo[];
  actualizar: CambioDeCobro[];
  /** Solo cobros pendientes. */
  borrar: string[];
}

/**
 * Qué hay que escribir para que los cobros del servicio queden como `lineas`.
 * Renumera las cuotas por fecha. Lanza si el plan intenta quitar o cambiar una
 * cuota ya cobrada: eso no debe poder llegar a la base de datos.
 */
export function cambiosDelPlan(
  servicio: Pick<CrmServicio, 'nombre'>, pagosDelServicio: CrmPago[], lineas: LineaDeCobro[],
): CambiosDelPlan {
  const porId = new Map(pagosDelServicio.map(p => [p.id, p]));
  const enElPlan = new Set(lineas.map(l => l.id).filter(Boolean));
  for (const p of pagosDelServicio) {
    if (p.estado !== 'pendiente' && !enElPlan.has(p.id)) throw new Error(`El plan quita un cobro ya cobrado (${p.concepto}).`);
  }
  const orden = enOrden(lineas);
  const total = orden.length;
  const cambios: CambiosDelPlan = { crear: [], actualizar: [], borrar: [] };

  orden.forEach((l, i) => {
    const numero = i + 1;
    const concepto = conceptoDeCuota(servicio.nombre, numero, total);
    const numeracion = total > 1 ? { numeroCuota: numero, totalCuotas: total } : {};
    const p = l.id ? porId.get(l.id) : undefined;
    if (!p) {
      cambios.crear.push({ concepto, importeCents: l.importeCents, fechaEmision: l.fecha, ...numeracion });
      return;
    }
    const cobrado = p.estado !== 'pendiente';
    if (cobrado && (l.importeCents !== p.importeCents || l.fecha !== p.fechaEmision)) {
      throw new Error(`El plan cambia un cobro ya cobrado (${p.concepto}).`);
    }
    const c: CambioDeCobro = { id: p.id };
    if (l.importeCents !== p.importeCents) c.importeCents = l.importeCents;
    if (l.fecha !== p.fechaEmision) c.fechaEmision = l.fecha;
    // Un concepto escrito a mano se respeta; solo se rehace el automático.
    const eraAutomatico = p.concepto === conceptoDeCuota(servicio.nombre, p.numeroCuota ?? 1, p.totalCuotas ?? 1);
    if (eraAutomatico && p.concepto !== concepto) c.concepto = concepto;
    if (total > 1) {
      if (p.numeroCuota !== numero) c.numeroCuota = numero;
      if (p.totalCuotas !== total) c.totalCuotas = total;
    } else if (p.numeroCuota != null || p.totalCuotas != null) {
      c.numeroCuota = null; c.totalCuotas = null;
    }
    if (Object.keys(c).length > 1) cambios.actualizar.push(c);
  });

  cambios.borrar = pagosDelServicio.filter(p => !enElPlan.has(p.id)).map(p => p.id);
  return cambios;
}

export function hayCambios(c: CambiosDelPlan): boolean {
  return c.crear.length + c.actualizar.length + c.borrar.length > 0;
}
