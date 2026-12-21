import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCrmPagos, getCrmPagosByCliente, createCrmPago, updateCrmPago, deleteCrmPago } from '../../../dbService';
import { crmKeys } from '../lib/crmQueries';
import { clavesDe, type ConClaves } from '../lib/clavesDelCliente';
import { hoyISO } from '../lib/fechas';
import type { Cliente, CrmPago, EstadoPago, TipoMovimiento } from '../types';

export interface NuevoPago {
  concepto: string;
  importeCents: number;
  estado: EstadoPago;
  fechaEmision: string;
  fechaCobro?: string;
  /** Alta, renovación o upsell. Sin esto el dinero entra en el total pero no se
   *  reparte, y el desglose del panel sale en blanco (auditoría §1.4). */
  tipo?: TipoMovimiento;
}

export function usePagos() {
  return useQuery({
    queryKey: crmKeys.pagos,
    queryFn: getCrmPagos,
  });
}

/** Recibe el cliente (no solo su id) para incluir lo apuntado a su contacto
 *  antes de registrarse — ver lib/clavesDelCliente.ts. */
export function usePagosDe(cliente?: ConClaves) {
  return useQuery({
    queryKey: crmKeys.pagosDe(cliente?.id ?? ''),
    queryFn: () => getCrmPagosByCliente(clavesDe(cliente!)),
    enabled: Boolean(cliente?.id),
  });
}

function invalidarPagos(qc: ReturnType<typeof useQueryClient>, clientId: string) {
  qc.invalidateQueries({ queryKey: crmKeys.pagos });
  qc.invalidateQueries({ queryKey: crmKeys.pagosDe(clientId) });
}

export function useCrearPago() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ cliente, coachEmail, datos }: {
      cliente: Cliente; coachEmail: string; datos: NuevoPago;
    }) => createCrmPago({
      clientId: cliente.id,
      clientNombre: cliente.nombre,
      concepto: datos.concepto,
      importeCents: datos.importeCents,
      estado: datos.estado,
      fechaEmision: datos.fechaEmision,
      ...(datos.tipo ? { tipo: datos.tipo } : {}),
      fechaCobro: datos.estado === 'pagado' ? (datos.fechaCobro || hoyISO()) : undefined,
      createdBy: coachEmail,
    }),
    onSuccess: (_res, vars) => invalidarPagos(qc, vars.cliente.id),
  });
}

// Cubre tanto la edición completa (vía PagoModal) como la acción rápida de un
// clic "marcar como pagado" (updates: {estado:'pagado', fechaCobro: hoyISO()})
// — ambas son la misma operación de fondo, solo cambia qué updates se pasan.
export function useActualizarPago() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; clientId: string; updates: Partial<CrmPago> }) =>
      updateCrmPago(id, updates),
    onSuccess: (_res, vars) => invalidarPagos(qc, vars.clientId),
  });
}

// Desde el 16-09 se puede borrar cualquier pago, cobrado o no (regla
// `crmPagos` en firestore.rules). La confirmación vive en PagosTable.
export function useEliminarPago() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; clientId: string }) => deleteCrmPago(id),
    onSuccess: (_res, vars) => invalidarPagos(qc, vars.clientId),
  });
}
