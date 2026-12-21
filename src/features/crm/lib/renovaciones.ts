// Qué se le enseña al coach en cada fila de Renovaciones y cuándo se le deja
// renovar. Puro y aparte para poder probarlo: los dos duplicados que había en
// los datos reales (17-12-2026) salieron de aquí.
//
//  - Javier Muñoz: tras renovar, la renovación recién creada aparecía en la
//    tabla como «Pendiente» con su enlace «renovado». Se pulsó otra vez y se
//    creó una tercera, con otro cobro de 300 €.
//  - Israel Cabrera: dos renovaciones iguales del mismo periodo, una con cobro
//    y otra sin él.
import { parseDia, sumarMeses, mesesDePeriodicidad, aDiaISO } from './fechas';
import type { CrmServicio, Periodicidad, ResultadoRenovacion } from '../types';

/** Un contrato se trabaja (renovar / perder) desde que le quedan estos días. */
export const DIAS_AVISO_RENOVACION = 30;

export type EstadoRenovacion = ResultadoRenovacion | 'en_curso';

function sumarDias(iso: string, dias: number): string {
  const d = parseDia(iso);
  d.setDate(d.getDate() + dias);
  return aDiaISO(d);
}

/**
 * El contrato que sigue a este: del mismo cliente, sin archivar y que empieza
 * después. Si existe, este ya se renovó aunque nadie lo marcara.
 */
export function sucesorDe(s: CrmServicio, serviciosDelCliente: CrmServicio[]): CrmServicio | null {
  return serviciosDelCliente
    .filter(o => o.id !== s.id && !o.archivado && o.fechaInicio > s.fechaInicio)
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))[0] ?? null;
}

/**
 * Cómo está la renovación de un contrato:
 *  - lo que marcó el coach, si lo marcó;
 *  - `renovado` si ya hay un contrato posterior (aunque no se marcara);
 *  - `en_curso` si aún le queda más de un mes: no hay nada que decidir y no
 *    se ofrece renovar (era la trampa del doble clic);
 *  - `pendiente` si vence en el próximo mes o ya venció.
 */
export function estadoDeRenovacion(
  s: CrmServicio, serviciosDelCliente: CrmServicio[], hoy: string,
): EstadoRenovacion {
  if (s.resultadoRenovacion && s.resultadoRenovacion !== 'pendiente') return s.resultadoRenovacion;
  if (sucesorDe(s, serviciosDelCliente)) return 'renovado';
  if (!s.fechaFin || s.fechaFin > sumarDias(hoy, DIAS_AVISO_RENOVACION)) return 'en_curso';
  return 'pendiente';
}

/** ¿Se puede abrir «Renovar» sobre este contrato sin arriesgar un duplicado? */
export function sePuedeRenovar(s: CrmServicio, serviciosDelCliente: CrmServicio[], hoy: string): boolean {
  return estadoDeRenovacion(s, serviciosDelCliente, hoy) === 'pendiente';
}

interface PeriodoNuevo {
  fechaInicio: string;
  fechaFin?: string;
  tipoServicio?: string | null;
}

/**
 * Un servicio del mismo tipo que ya cubre parte de ese periodo. Dos contratos
 * del mismo programa a la vez casi siempre son un duplicado; si no lo es (dos
 * programas distintos), el coach confirma y sigue.
 */
export function servicioQueSolapa(nuevo: PeriodoNuevo, existentes: CrmServicio[]): CrmServicio | null {
  const finNuevo = nuevo.fechaFin || '9999-12-31';
  return existentes.find(e => {
    if (e.archivado) return false;
    if ((e.tipoServicio ?? null) !== (nuevo.tipoServicio ?? null)) return false;
    const finE = e.fechaFin || '9999-12-31';
    return e.fechaInicio < finNuevo && nuevo.fechaInicio < finE;
  }) ?? null;
}

/**
 * La fecha de fin no cuadra con la duración del contrato (más de 20 días de
 * diferencia). Thomas tenía un anual que acababa a los seis días y salía como
 * vencido.
 */
export function finIncoherente(fechaInicio: string, fechaFin: string | undefined, periodicidad: Periodicidad): string | null {
  const meses = mesesDePeriodicidad(periodicidad);
  if (meses == null || !fechaFin || !fechaInicio) return null;
  const esperado = sumarMeses(fechaInicio, meses);
  const dias = Math.round(Math.abs(parseDia(fechaFin).getTime() - parseDia(esperado).getTime()) / 86_400_000);
  return dias > 20 ? esperado : null;
}
