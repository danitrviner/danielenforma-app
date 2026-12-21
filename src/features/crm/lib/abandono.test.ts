import { describe, it, expect } from 'vitest';
import { planDeCierre, sePuedeCerrar, ultimoDiaValido } from './abandono';
import type { CrmPago, CrmServicio } from '../types';

const pago = (id: string, extra: Partial<CrmPago>): CrmPago => ({
  id, clientId: 'c', clientNombre: 'C', servicioId: 's', concepto: 'Cuota', importeCents: 18750,
  estado: 'pendiente', fechaEmision: '2026-10-01', createdAt: '', updatedAt: '', createdBy: '', ...extra,
});
const srv = (extra: Partial<CrmServicio> = {}): CrmServicio => ({
  id: 's', clientId: 'c', clientNombre: 'C', nombre: 'Semestral', importeCents: 75000, periodicidad: 'semestral',
  fechaContratacion: '2026-09-17', fechaInicio: '2026-10-01', fechaFin: '2027-04-01',
  createdAt: '', updatedAt: '', createdBy: '', ...extra,
} as CrmServicio);

describe('planDeCierre', () => {
  it('conserva lo cobrado y borra las cuotas sin cobrar', () => {
    const plan = planDeCierre([
      pago('1', { estado: 'pagado' }), pago('2', {}), pago('3', { estado: 'impagado' }), pago('4', {}),
    ]);
    expect(plan.cobradoCents).toBe(18750);
    expect(plan.anuladoCents).toBe(56250);
    expect(plan.borrar.map(p => p.id)).toEqual(['2', '3', '4']);
    expect(plan.recortar).toEqual([]);
  });

  it('una cuota cobrada a medias no se borra: se queda por lo cobrado', () => {
    const plan = planDeCierre([pago('1', { estado: 'parcial', importeCobradoCents: 10000 })]);
    expect(plan.borrar).toEqual([]);
    expect(plan.recortar.map(r => [r.pago.id, r.importeCents])).toEqual([['1', 10000]]);
    expect(plan.cobradoCents).toBe(10000);
    expect(plan.anuladoCents).toBe(8750);
  });

  it('un parcial sin nada cobrado se borra, y un descuento pendiente no se toca', () => {
    const plan = planDeCierre([
      pago('1', { estado: 'parcial', importeCobradoCents: 0 }),
      pago('2', { importeCents: -5000, tipo: 'descuento' }),
    ]);
    expect(plan.borrar.map(p => p.id)).toEqual(['1']);
    expect(plan.anuladoCents).toBe(18750);
  });

  it('todo cobrado: no hay nada que anular', () => {
    const plan = planDeCierre([pago('1', { estado: 'pagado' })]);
    expect(plan).toMatchObject({ cobradoCents: 18750, anuladoCents: 0, borrar: [], recortar: [] });
  });
});

describe('sePuedeCerrar', () => {
  const HOY = '2026-12-17';
  it('sí en un contrato en curso, con o sin fecha de fin', () => {
    expect(sePuedeCerrar(srv(), HOY)).toBe(true);
    expect(sePuedeCerrar(srv({ fechaFin: undefined }), HOY)).toBe(true);
    expect(sePuedeCerrar(srv({ fechaFin: HOY }), HOY)).toBe(true);
  });
  it('no si ya acabó, no ha empezado, está archivado o ya está resuelto', () => {
    expect(sePuedeCerrar(srv({ fechaFin: '2026-12-01' }), HOY)).toBe(false);
    expect(sePuedeCerrar(srv({ fechaInicio: '2027-01-01', fechaFin: '2027-07-01' }), HOY)).toBe(false);
    expect(sePuedeCerrar(srv({ archivado: true }), HOY)).toBe(false);
    expect(sePuedeCerrar(srv({ resultadoRenovacion: 'perdido' }), HOY)).toBe(false);
    expect(sePuedeCerrar(srv({ resultadoRenovacion: 'renovado' }), HOY)).toBe(false);
  });
});

describe('ultimoDiaValido', () => {
  it('dentro del contrato y no en el futuro', () => {
    const s = srv();
    expect(ultimoDiaValido(s, '2026-11-15', '2026-12-17')).toBe(true);
    expect(ultimoDiaValido(s, '2026-09-30', '2026-12-17')).toBe(false);
    expect(ultimoDiaValido(s, '2026-12-18', '2026-12-17')).toBe(false);
    expect(ultimoDiaValido(s, '', '2026-12-17')).toBe(false);
  });
});
