// La ficha de una sola página enseña cada contrato vivo con sus cuotas y lo que
// se puede hacer con él. Aquí se calcula todo eso; el componente solo pinta.
import { cobradoDe, pendienteDe } from './dinero';
import { estadoDeRenovacion, type EstadoRenovacion } from './renovaciones';
import { sePuedeCerrar } from './abandono';
import type { CrmPago, CrmServicio } from '../types';

export type EstadoDeCuota = 'cobrada' | 'vencida' | 'pendiente';

export interface Cuota {
  pago: CrmPago;
  /** «2/6», o vacío si el cobro no viene de fraccionar. */
  etiqueta: string;
  estado: EstadoDeCuota;
  /** Lo que falta por cobrar de esta cuota. */
  faltaCents: number;
}

export interface Contrato {
  servicio: CrmServicio;
  estado: EstadoRenovacion;
  cuotas: Cuota[];
  cobradoCents: number;
  /** 0–100, sobre el importe del servicio. */
  pct: number;
  /** La cuota más antigua sin cobrar: la que toca cobrar ahora. */
  siguiente: Cuota | null;
  /** Lo que ya ha vencido y no se ha cobrado. */
  vencidoCents: number;
  /**
   * Parte del importe que no tiene ninguna cuota apuntada. Un semestral de
   * 750 € con una sola cuota de 187,50 € deja 562,50 € que nadie va a
   * reclamar porque no existen (auditoría 17-12-2026).
   */
  sinApuntarCents: number;
  /** Vence en el próximo mes o ya venció: toca renovar o darlo por perdido. */
  tocaDecidir: boolean;
  /** Sigue en curso: se puede cerrar con «Dejó el programa». */
  sePuedeCerrar: boolean;
}

function cuotaDe(p: CrmPago, hoy: string): Cuota {
  const falta = pendienteDe(p);
  return {
    pago: p,
    etiqueta: p.numeroCuota && p.totalCuotas ? `${p.numeroCuota}/${p.totalCuotas}` : '',
    estado: falta <= 0 ? 'cobrada' : p.fechaEmision < hoy ? 'vencida' : 'pendiente',
    faltaCents: Math.max(0, falta),
  };
}

/** Seis cuotas de 232,83 € no suman 1.397 €: faltan 2 céntimos, no una cuota. */
const REDONDEO_CENTS = 100;

export function contratoDe(
  servicio: CrmServicio, serviciosDelCliente: CrmServicio[], pagosDelCliente: CrmPago[], hoy: string,
): Contrato {
  // Descuentos y devoluciones (negativos) restan del cobrado pero no son cuotas.
  const suyos = pagosDelCliente.filter(p => p.servicioId === servicio.id);
  const cuotas = suyos.filter(p => p.importeCents > 0)
    .sort((a, b) => a.fechaEmision.localeCompare(b.fechaEmision) || (a.numeroCuota ?? 0) - (b.numeroCuota ?? 0))
    .map(p => cuotaDe(p, hoy));
  const cobradoCents = suyos.reduce((s, p) => s + cobradoDe(p), 0);
  const apuntadoCents = cuotas.reduce((s, c) => s + c.pago.importeCents, 0);
  const estado = estadoDeRenovacion(servicio, serviciosDelCliente, hoy);
  return {
    servicio, estado, cuotas, cobradoCents,
    pct: servicio.importeCents > 0 ? Math.max(0, Math.min(100, Math.round((cobradoCents / servicio.importeCents) * 100))) : 100,
    siguiente: cuotas.find(c => c.estado !== 'cobrada') ?? null,
    vencidoCents: cuotas.filter(c => c.estado === 'vencida').reduce((s, c) => s + c.faltaCents, 0),
    sinApuntarCents: servicio.importeCents - apuntadoCents >= REDONDEO_CENTS ? servicio.importeCents - apuntadoCents : 0,
    tocaDecidir: estado === 'pendiente',
    sePuedeCerrar: sePuedeCerrar(servicio, hoy),
  };
}

/**
 * Los contratos que se enseñan arriba en la ficha: los que siguen corriendo hoy
 * y los vencidos que nadie ha renovado ni dado por perdidos. El más reciente
 * primero. «Sigue corriendo» manda sobre «ya tiene sucesor»: un upsell a mitad
 * de un semestral no hace desaparecer el semestral.
 */
export function contratosVivos(servicios: CrmServicio[], pagos: CrmPago[], hoy: string): Contrato[] {
  return servicios
    .filter(s => !s.archivado && s.resultadoRenovacion !== 'perdido')
    .map(s => contratoDe(s, servicios, pagos, hoy))
    .filter(c => c.estado === 'pendiente'
      || (c.servicio.fechaInicio <= hoy && (!c.servicio.fechaFin || c.servicio.fechaFin >= hoy)))
    .sort((a, b) => b.servicio.fechaInicio.localeCompare(a.servicio.fechaInicio));
}

/** Cobros por cobrar que no cuelgan de ningún contrato vivo: no tienen tarjeta. */
export function cobrosSueltosPendientes(pagos: CrmPago[], vivos: Contrato[], hoy: string): Cuota[] {
  const ids = new Set(vivos.map(c => c.servicio.id));
  return pagos
    .filter(p => pendienteDe(p) > 0 && !(p.servicioId && ids.has(p.servicioId)))
    .sort((a, b) => a.fechaEmision.localeCompare(b.fechaEmision))
    .map(p => cuotaDe(p, hoy));
}

/** Todo lo vencido y sin cobrar del cliente, cuelgue de donde cuelgue. */
export function deudaVencida(pagos: CrmPago[], hoy: string): number {
  return pagos.reduce((s, p) => s + (p.fechaEmision < hoy ? Math.max(0, pendienteDe(p)) : 0), 0);
}
