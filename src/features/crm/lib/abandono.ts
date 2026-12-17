// «Dejó el programa»: un cliente con un servicio a plazos deja de venir a
// mitad. Hasta ahora no había forma de decirlo: las cuotas sin cobrar seguían
// «pendientes» para siempre y él salía como deudor de un dinero que no se va a
// cobrar (Roberto, 17-12-2026: 187,50 € cobrados de 750 €).
//
// Cerrar conserva lo cobrado y anula lo que quedaba por cobrar. Puro: aquí se
// decide QUÉ se toca; quien escribe es `cerrarServicioPorAbandono` (db/crm.ts).
import { cobradoDe, pendienteDe } from './dinero';
import type { CrmPago, CrmServicio } from '../types';

export interface PlanDeCierre {
  /** Lo que ya entró y se queda. */
  cobradoCents: number;
  /** Lo que deja de esperarse. */
  anuladoCents: number;
  /** Cuotas sin cobrar nada: se borran. */
  borrar: CrmPago[];
  /** Cuotas cobradas a medias: se quedan por lo cobrado, ya como pagadas. */
  recortar: { pago: CrmPago; importeCents: number }[];
}

export function planDeCierre(pagosDelServicio: CrmPago[]): PlanDeCierre {
  const plan: PlanDeCierre = { cobradoCents: 0, anuladoCents: 0, borrar: [], recortar: [] };
  for (const p of pagosDelServicio) {
    plan.cobradoCents += cobradoDe(p);
    const falta = pendienteDe(p);
    // Un descuento o devolución pendiente (negativo) no es una cuota: no se toca.
    if (falta <= 0) continue;
    plan.anuladoCents += falta;
    if (cobradoDe(p) > 0) plan.recortar.push({ pago: p, importeCents: cobradoDe(p) });
    else plan.borrar.push(p);
  }
  return plan;
}

/** Solo un contrato vivo: sin archivar, sin resolver y que no ha terminado. */
export function sePuedeCerrar(s: CrmServicio, hoy: string): boolean {
  if (s.archivado) return false;
  if (s.resultadoRenovacion === 'perdido' || s.resultadoRenovacion === 'renovado') return false;
  return s.fechaInicio <= hoy && (!s.fechaFin || s.fechaFin >= hoy);
}

/** El último día tiene que caer dentro del contrato y no en el futuro. */
export function ultimoDiaValido(s: CrmServicio, fecha: string, hoy: string): boolean {
  return Boolean(fecha) && fecha >= s.fechaInicio && fecha <= hoy;
}
