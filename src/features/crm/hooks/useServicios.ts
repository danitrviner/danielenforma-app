import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCrmServicios, getCrmServiciosByCliente, createCrmServicioConPago,
  updateCrmServicio, archivarCrmServicio, desarchivarCrmServicio, cerrarServicioPorAbandono,
  guardarServicioConPlan,
} from '../../../dbService';
import { crmKeys } from '../lib/crmQueries';
import { clavesDe, type ConClaves } from '../lib/clavesDelCliente';
import { hoyISO } from '../lib/fechas';
import type { PlanDeCierre } from '../lib/abandono';
import type { CambiosDelPlan } from '../lib/planDeCobros';
import type { Cliente, CrmServicio, MotivoBaja, Periodicidad, TipoDeServicio, TipoServicio } from '../types';

export interface NuevoServicio {
  nombre: string;
  importeCents: number;
  /** Alta, renovación o upsell. Ver docs/crm-modelo-v2.md. */
  tipo: TipoServicio;
  periodicidad: Periodicidad;
  /** Qué servicio es (catálogo cerrado). Siempre se pide al crear. */
  tipoServicio: TipoDeServicio;
  fechaContratacion: string;
  fechaInicio: string;
  fechaFin?: string;
  descripcion?: string;
  /** Genera el/los pago(s) pendiente(s) en la misma transacción. Por defecto sí. */
  generarPago: boolean;
  /** 1 (o ausente) = un pago único. >1 = fraccionado en N cuotas mensuales. */
  cuotas?: number;
  /**
   * Día de emisión del primer cobro. Por defecto el inicio del servicio, no
   * hoy: un plan contratado hoy que arranca dentro de dos semanas se cobra
   * cuando arranca, no nace ya «pendiente desde hoy» (y en rojo por retraso a
   * los ocho días).
   */
  primerCobro?: string;
  /**
   * El servicio ya está cobrado: las cuotas que ya han vencido nacen `pagado`
   * con su propia fecha de emisión como fecha de cobro. Es lo que hace que un
   * servicio apuntado con fecha de la semana pasada cuente en la facturación
   * en vez de quedarse eternamente en «pendiente de cobro».
   */
  yaCobrado?: boolean;
  /** Cuotas a medida (importe y día de cada una); manda sobre `cuotas` y `primerCobro`. */
  plan?: { importeCents: number; fechaEmision: string }[];
  /** Servicio que este renueva; se marca `renovado` en el mismo lote. */
  renuevaA?: string;
}

export function useServicios() {
  return useQuery({
    queryKey: crmKeys.servicios,
    queryFn: getCrmServicios,
  });
}

/** Recibe el cliente (no solo su id) para incluir lo apuntado a su contacto
 *  antes de registrarse — ver lib/clavesDelCliente.ts. */
export function useServiciosDe(cliente?: ConClaves) {
  return useQuery({
    queryKey: crmKeys.serviciosDe(cliente?.id ?? ''),
    queryFn: () => getCrmServiciosByCliente(clavesDe(cliente!)),
    enabled: Boolean(cliente?.id),
  });
}

/**
 * El servicio «actual» de un cliente para la columna de la tabla: el activo
 * (no archivado, sin fecha de fin o con fin en el futuro) que empezó más tarde.
 * Devuelve null si no tiene ninguno vigente.
 */
export function servicioActual(servicios: CrmServicio[], hoy: string = hoyISO()): CrmServicio | null {
  const vigentes = servicios
    .filter(s => !s.archivado)
    .filter(s => !s.fechaFin || s.fechaFin >= hoy)
    .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  return vigentes[0] ?? null;
}

/**
 * Fecha de fin de programa del cliente: la `fechaFin` más lejana entre todos
 * sus servicios (no solo el vigente — un servicio ya archivado puede tener el
 * fin "oficial" del programa si es el que se contrató por más tiempo). null si
 * ningún servicio tiene fecha de fin.
 */
export function fechaFinPrograma(servicios: CrmServicio[]): string | null {
  const fines = servicios.map(s => s.fechaFin).filter((f): f is string => Boolean(f));
  if (fines.length === 0) return null;
  return fines.reduce((max, f) => (f > max ? f : max));
}

export function useCrearServicio() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ cliente, datos, coachEmail }: {
      cliente: Cliente; datos: NuevoServicio; coachEmail: string;
    }) => {
      const { generarPago, cuotas, primerCobro, yaCobrado, renuevaA, plan, ...resto } = datos;
      return createCrmServicioConPago(
        {
          ...resto,
          clientId: cliente.id,
          clientNombre: cliente.nombre,
          createdBy: coachEmail,
        },
        { generarPago, cuotas, primerCobro, yaCobrado, renuevaA, plan }
      );
    },
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: crmKeys.serviciosDe(vars.cliente.id) });
      qc.invalidateQueries({ queryKey: crmKeys.pagosDe(vars.cliente.id) });
      qc.invalidateQueries({ queryKey: crmKeys.servicios });
      qc.invalidateQueries({ queryKey: crmKeys.pagos });
    },
  });
}

export function useActualizarServicio(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<CrmServicio> }) =>
      updateCrmServicio(id, updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: crmKeys.serviciosDe(clientId) });
      qc.invalidateQueries({ queryKey: crmKeys.servicios });
    },
  });
}

export function useArchivarServicio(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archivar }: { id: string; archivar: boolean }) =>
      archivar ? archivarCrmServicio(id) : desarchivarCrmServicio(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: crmKeys.serviciosDe(clientId) });
      qc.invalidateQueries({ queryKey: crmKeys.servicios });
    },
  });
}

/** «Dejó el programa» (lib/abandono.ts): cierra el contrato y anula sus cuotas. */
export function useCerrarServicio(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ servicio, fecha, motivo, detalle, plan }: {
      servicio: CrmServicio; fecha: string; motivo: MotivoBaja; detalle?: string; plan: PlanDeCierre;
    }) => cerrarServicioPorAbandono(
      servicio.id,
      { fecha, motivo, detalle },
      {
        borrar: plan.borrar.map(p => p.id),
        recortar: plan.recortar.map(r => ({ id: r.pago.id, importeCents: r.importeCents })),
      },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: crmKeys.serviciosDe(clientId) });
      qc.invalidateQueries({ queryKey: crmKeys.pagosDe(clientId) });
      qc.invalidateQueries({ queryKey: crmKeys.servicios });
      qc.invalidateQueries({ queryKey: crmKeys.pagos });
    },
  });
}

/** «Editar servicio»: sus datos y su plan de cobros, en un lote (lib/planDeCobros.ts). */
export function useGuardarServicioConPlan(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ servicio, updates, cambios }: {
      servicio: CrmServicio;
      updates: Partial<Pick<CrmServicio, 'importeCents' | 'fechaInicio' | 'fechaFin'>>;
      cambios: CambiosDelPlan;
    }) => guardarServicioConPlan(servicio, updates, cambios),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: crmKeys.serviciosDe(clientId) });
      qc.invalidateQueries({ queryKey: crmKeys.pagosDe(clientId) });
      qc.invalidateQueries({ queryKey: crmKeys.servicios });
      qc.invalidateQueries({ queryKey: crmKeys.pagos });
    },
  });
}
