// «Qué hacer hoy»: una sola lista con lo que el coach tiene que mirar, ordenada
// por gravedad. Sale del repaso del 17-12-2026: quién debía, qué estaba
// duplicado y qué alta no tenía cobro eran tres pantallas y ninguna lo decía.
// Puro: recibe los datos y el día, no lee nada.
import { pendienteDe } from './dinero';
import { parseDia, aDiaISO } from './fechas';
import { agruparPorCliente, indiceDeClaves } from './clavesDelCliente';
import { estadoDeRenovacion, servicioQueSolapa, DIAS_AVISO_RENOVACION } from './renovaciones';
import type { Cliente, CrmPago, CrmServicio } from '../types';

export type ClaseDeAviso = 'debe' | 'duplicado' | 'sin_pago' | 'decidir' | 'sin_servicio';

export interface Aviso {
  clave: string;
  clase: ClaseDeAviso;
  /** Ausente si el cobro es de alguien que ya no está en la lista de clientes. */
  clienteId?: string;
  nombre: string;
  /** Solo en `debe`. */
  importeCents?: number;
  /** `debe`: días de retraso. `decidir`: días que faltan (negativo = ya venció). */
  dias?: number;
  /** Cuota «2/6», si el cobro viene de fraccionar. */
  cuota?: string;
  /** Servicio o concepto al que se refiere. */
  detalle?: string;
  /** Periodo del servicio, en `duplicado` y `decidir`. */
  fechaInicio?: string;
  fechaFin?: string;
}

export interface Bandeja {
  avisos: Aviso[];
  debenCents: number;
  deudores: number;
  masViejoDias: number;
  /** Cuotas que vencen de hoy a 30 días. */
  venceCents: number;
  cuotasQueVencen: number;
  renovacionesQueVencen: number;
  /** Clientes activos sin ningún aviso. */
  alDia: number;
}

/** Una decisión de renovación entra en la bandeja cuando le queda esta semana. */
export const DIAS_DECIDIR = 7;

const ORDEN: ClaseDeAviso[] = ['debe', 'duplicado', 'sin_pago', 'decidir', 'sin_servicio'];

function dias(desde: string, hasta: string): number {
  return Math.round((parseDia(hasta).getTime() - parseDia(desde).getTime()) / 86_400_000);
}
function masDias(iso: string, n: number): string {
  const d = parseDia(iso);
  d.setDate(d.getDate() + n);
  return aDiaISO(d);
}

export function bandejaDeHoy(
  clientes: Cliente[], servicios: CrmServicio[], pagos: CrmPago[], hoy: string,
): Bandeja {
  const indice = indiceDeClaves(clientes);
  const vivos = servicios.filter(s => !s.archivado);
  const serviciosDe = agruparPorCliente(vivos, indice);
  const conCobro = new Set(pagos.map(p => p.servicioId).filter(Boolean));
  const avisos: Aviso[] = [];

  // Debe: cuota por cobrar cuya fecha ya pasó.
  const deudores = new Set<string>();
  let debenCents = 0, masViejoDias = 0, venceCents = 0, cuotasQueVencen = 0;
  const en30 = masDias(hoy, DIAS_AVISO_RENOVACION);
  for (const p of pagos) {
    const falta = pendienteDe(p);
    if (falta <= 0) continue;
    if (p.fechaEmision < hoy) {
      const clienteId = indice.get(p.clientId);
      const retraso = dias(p.fechaEmision, hoy);
      debenCents += falta;
      masViejoDias = Math.max(masViejoDias, retraso);
      deudores.add(clienteId ?? p.clientId);
      avisos.push({
        clave: `debe-${p.id}`, clase: 'debe', clienteId, nombre: p.clientNombre,
        importeCents: falta, dias: retraso, detalle: p.concepto,
        cuota: p.numeroCuota && p.totalCuotas ? `${p.numeroCuota}/${p.totalCuotas}` : undefined,
      });
    } else if (p.fechaEmision <= en30) {
      venceCents += falta;
      cuotasQueVencen++;
    }
  }

  let renovacionesQueVencen = 0;
  for (const c of clientes) {
    const suyos = serviciosDe.get(c.id) ?? [];

    // Duplicado: dos servicios del mismo tipo que se pisan. Uno por pareja.
    const enDuplicado = new Set<string>();
    suyos.forEach((s, i) => {
      const otro = servicioQueSolapa(s, suyos.slice(i + 1));
      if (!otro || enDuplicado.has(s.id)) return;
      enDuplicado.add(s.id); enDuplicado.add(otro.id);
      avisos.push({
        clave: `duplicado-${s.id}`, clase: 'duplicado', clienteId: c.id, nombre: c.nombre,
        detalle: s.nombre, fechaInicio: s.fechaInicio, fechaFin: s.fechaFin,
      });
    });

    for (const s of suyos) {
      // Sin pago: se vendió y no hay ni un cobro apuntado. Si además está
      // duplicado, ya sale arriba: lo normal es que sobre, no que falte cobrar.
      if (s.importeCents > 0 && !conCobro.has(s.id) && !enDuplicado.has(s.id)) {
        avisos.push({
          clave: `sin_pago-${s.id}`, clase: 'sin_pago', clienteId: c.id, nombre: c.nombre,
          detalle: s.nombre, importeCents: s.importeCents,
        });
      }
      if (c.estadoCrm !== 'activo' || estadoDeRenovacion(s, suyos, hoy) !== 'pendiente') continue;
      renovacionesQueVencen++;
      const faltan = dias(hoy, s.fechaFin!);
      if (faltan <= DIAS_DECIDIR) {
        avisos.push({
          clave: `decidir-${s.id}`, clase: 'decidir', clienteId: c.id, nombre: c.nombre,
          detalle: s.nombre, dias: faltan, fechaFin: s.fechaFin,
        });
      }
    }

    if (c.estadoCrm === 'activo' && suyos.length === 0) {
      avisos.push({ clave: `sin_servicio-${c.id}`, clase: 'sin_servicio', clienteId: c.id, nombre: c.nombre });
    }
  }

  avisos.sort((a, b) =>
    ORDEN.indexOf(a.clase) - ORDEN.indexOf(b.clase)
    || (a.clase === 'debe' ? (b.dias ?? 0) - (a.dias ?? 0) : (a.dias ?? 0) - (b.dias ?? 0))
    || a.nombre.localeCompare(b.nombre));

  const conAviso = new Set(avisos.map(a => a.clienteId).filter(Boolean));
  const alDia = clientes.filter(c => c.estadoCrm === 'activo' && !conAviso.has(c.id)).length;

  return {
    avisos, debenCents, deudores: deudores.size, masViejoDias,
    venceCents, cuotasQueVencen, renovacionesQueVencen, alDia,
  };
}
