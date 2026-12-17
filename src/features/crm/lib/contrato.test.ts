import { describe, it, expect } from 'vitest';
import { contratoDe, contratosVivos, cobrosSueltosPendientes, deudaVencida } from './contrato';
import type { CrmPago, CrmServicio } from '../types';

const HOY = '2026-12-17';
const srv = (id: string, extra: Partial<CrmServicio> = {}): CrmServicio => ({
  id, clientId: 'c', clientNombre: 'C', nombre: 'Semestral', importeCents: 75000, periodicidad: 'semestral',
  fechaContratacion: '2026-10-01', fechaInicio: '2026-10-01', fechaFin: '2027-04-01',
  createdAt: '', updatedAt: '', createdBy: '', ...extra,
} as CrmServicio);
const pago = (id: string, extra: Partial<CrmPago> = {}): CrmPago => ({
  id, clientId: 'c', clientNombre: 'C', servicioId: 's', concepto: 'Cuota', importeCents: 18750,
  estado: 'pendiente', fechaEmision: '2026-10-01', createdAt: '', updatedAt: '', createdBy: '', ...extra,
});
const cuatro = [
  pago('1', { estado: 'pagado', numeroCuota: 1, totalCuotas: 4, fechaEmision: '2026-10-01' }),
  pago('2', { numeroCuota: 2, totalCuotas: 4, fechaEmision: '2026-11-01' }),
  pago('3', { numeroCuota: 3, totalCuotas: 4, fechaEmision: '2026-12-17' }),
  pago('4', { numeroCuota: 4, totalCuotas: 4, fechaEmision: '2027-01-01' }),
];

describe('contratoDe', () => {
  it('ordena las cuotas, dice cuál toca y cuánto ha vencido', () => {
    const c = contratoDe(srv('s'), [srv('s')], [...cuatro].reverse(), HOY);
    expect(c.cuotas.map(q => [q.etiqueta, q.estado])).toEqual([
      ['1/4', 'cobrada'], ['2/4', 'vencida'], ['3/4', 'pendiente'], ['4/4', 'pendiente'],
    ]);
    expect(c.siguiente?.pago.id).toBe('2');
    expect(c.cobradoCents).toBe(18750);
    expect(c.pct).toBe(25);
    expect(c.vencidoCents).toBe(18750);
    expect(c.sinApuntarCents).toBe(0);
    expect(c).toMatchObject({ estado: 'en_curso', tocaDecidir: false, sePuedeCerrar: true });
  });

  it('avisa del importe que no tiene cuota apuntada', () => {
    const c = contratoDe(srv('s'), [srv('s')], [cuatro[0]], HOY);
    expect(c.sinApuntarCents).toBe(56250);
    expect(c.siguiente).toBeNull();
  });

  it('el redondeo de las cuotas no es dinero sin apuntar', () => {
    const s = srv('s', { importeCents: 139700 });
    const seis = Array.from({ length: 6 }, (_, i) => pago(`${i}`, { importeCents: 23283, fechaEmision: `2027-0${i + 1}-01` }));
    expect(contratoDe(s, [s], seis, HOY).sinApuntarCents).toBe(0);
  });

  it('un cobro a medias cuenta lo cobrado y deja el resto por cobrar', () => {
    const c = contratoDe(srv('s'), [srv('s')], [pago('1', { estado: 'parcial', importeCobradoCents: 10000 })], HOY);
    expect(c.cobradoCents).toBe(10000);
    expect(c.cuotas[0]).toMatchObject({ estado: 'vencida', faltaCents: 8750 });
  });

  it('un descuento resta del cobrado y no sale como cuota', () => {
    const c = contratoDe(srv('s', { importeCents: 30000 }), [srv('s')], [
      pago('1', { estado: 'pagado', importeCents: 30000 }),
      pago('d', { estado: 'pagado', importeCents: -5000, tipo: 'descuento' }),
    ], HOY);
    expect(c.cuotas.map(q => q.pago.id)).toEqual(['1']);
    expect(c.cobradoCents).toBe(25000);
  });

  it('solo mira los cobros de ese servicio', () => {
    const c = contratoDe(srv('s'), [srv('s')], [pago('x', { servicioId: 'otro' }), pago('y', { servicioId: undefined })], HOY);
    expect(c.cuotas).toEqual([]);
  });

  it('vencido sin renovar: toca decidir y ya no se puede «dejar el programa»', () => {
    const s = srv('s', { fechaFin: '2026-12-01' });
    expect(contratoDe(s, [s], [], HOY)).toMatchObject({ estado: 'pendiente', tocaDecidir: true, sePuedeCerrar: false });
  });
});

describe('contratosVivos', () => {
  it('deja fuera lo archivado, lo ya acabado y renovado y lo perdido; el más reciente primero', () => {
    const servicios = [
      srv('viejo', { fechaInicio: '2026-04-01', fechaFin: '2026-10-01' }),
      srv('actual'),
      srv('perdido', { fechaInicio: '2025-01-01', fechaFin: '2025-07-01', resultadoRenovacion: 'perdido' }),
      srv('arch', { fechaInicio: '2027-01-01', archivado: true }),
      srv('upsell', { fechaInicio: '2026-11-01', fechaFin: '2027-02-01' }),
    ];
    expect(contratosVivos(servicios, [], HOY).map(c => c.servicio.id)).toEqual(['upsell', 'actual']);
  });

  it('el último contrato sigue vivo aunque haya vencido', () => {
    const servicios = [srv('a', { fechaInicio: '2026-06-01', fechaFin: '2026-12-01' })];
    expect(contratosVivos(servicios, [], HOY).map(c => [c.servicio.id, c.estado])).toEqual([['a', 'pendiente']]);
  });
});

describe('cobros sueltos y deuda', () => {
  it('sueltos: pendientes sin servicio o de un contrato que ya no está vivo', () => {
    const vivos = contratosVivos([srv('s')], cuatro, HOY);
    const pagos = [...cuatro, pago('suelto', { servicioId: undefined, fechaEmision: '2026-12-01' }), pago('muerto', { servicioId: 'ido', fechaEmision: '2026-09-01' }), pago('ok', { servicioId: undefined, estado: 'pagado' })];
    expect(cobrosSueltosPendientes(pagos, vivos, HOY).map(c => c.pago.id)).toEqual(['muerto', 'suelto']);
  });

  it('deuda vencida: lo de hoy y lo futuro no cuentan', () => {
    expect(deudaVencida(cuatro, HOY)).toBe(18750);
  });
});
