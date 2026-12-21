import { describe, it, expect } from 'vitest';
import { cuotaQueCasa } from './cobroSuelto';
import type { CrmPago } from '../types';

const p = (id: string, importeCents: number, estado: CrmPago['estado'], fechaEmision: string): CrmPago => ({
  id, clientId: 'c', clientNombre: 'C', concepto: id, importeCents, estado, fechaEmision,
  createdAt: '', updatedAt: '', createdBy: '',
});

describe('cuotaQueCasa', () => {
  const pagos = [
    p('cobrada', 23283, 'pagado', '2026-10-19'),
    p('dic', 23283, 'pendiente', '2026-12-19'),
    p('nov', 23283, 'pendiente', '2026-11-19'),
    p('devolucion', -23283, 'pendiente', '2026-11-01'),
  ];

  it('un cobro suelto por el importe de una cuota pendiente es esa cuota, la más antigua (caso Felice)', () => {
    expect(cuotaQueCasa(pagos, 23300)?.id).toBe('nov');
    expect(cuotaQueCasa(pagos, 23283)?.id).toBe('nov');
  });

  it('las impagadas también casan', () => {
    expect(cuotaQueCasa([p('imp', 25000, 'impagado', '2026-12-05')], 25000)?.id).toBe('imp');
  });

  it('otro importe, cobradas o sin importe: nada', () => {
    expect(cuotaQueCasa(pagos, 30000)).toBeNull();
    expect(cuotaQueCasa([pagos[0]], 23283)).toBeNull();
    expect(cuotaQueCasa(pagos, null)).toBeNull();
    expect(cuotaQueCasa(pagos, 0)).toBeNull();
  });
});
