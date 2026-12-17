// «Registrar pago» suelto crea un movimiento NUEVO sin servicio. Si el cliente
// ya tenía esa cuota pendiente, el dinero queda contado dos veces a la vez: la
// cuota sigue en «pendiente de cobro» (parece que debe) y el pago nuevo suma a
// la facturación sin colgar de ningún servicio. Antes de crear, se busca la
// cuota que ese cobro está pagando.
import { pendienteDe } from './dinero';
import type { CrmPago } from '../types';

/** Margen de redondeo: 232,83 € de cuota se cobran como 233 €. */
const TOLERANCIA_CENTS = 100;

/**
 * La cuota pendiente (o impagada) más antigua del cliente por ese importe, o
 * null si no hay ninguna. Solo cuotas por cobrar de verdad: nunca negativos.
 */
export function cuotaQueCasa(pagosDelCliente: CrmPago[], importeCents: number | null): CrmPago | null {
  if (importeCents == null || importeCents <= 0) return null;
  return pagosDelCliente
    .filter(p => pendienteDe(p) > 0 && Math.abs(pendienteDe(p) - importeCents) <= TOLERANCIA_CENTS)
    .sort((a, b) => a.fechaEmision.localeCompare(b.fechaEmision))[0] ?? null;
}
