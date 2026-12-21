import { describe, it, expect } from 'vitest';
import {
  planActual, planNuevo, repartirLoPendiente, anadirLinea, descuadre, errorDelPlan, cambiosDelPlan, hayCambios,
  type LineaDeCobro,
} from './planDeCobros';
import type { CrmPago } from '../types';

const SRV = { nombre: 'Asesoría trimestral' };
const pago = (id: string, extra: Partial<CrmPago> = {}): CrmPago => ({
  id, clientId: 'c', clientNombre: 'Bruno', servicioId: 's', concepto: 'Asesoría trimestral', importeCents: 30000,
  estado: 'pendiente', fechaEmision: '2026-12-07', createdAt: '', updatedAt: '', createdBy: '', ...extra,
});
const linea = (extra: Partial<LineaDeCobro>): LineaDeCobro => ({ clave: Math.random().toString(), importeCents: 10000, fecha: '2027-01-07', fija: false, ...extra });

describe('planActual', () => {
  it('ordena por fecha y deja fijas las cobradas, enteras o a medias', () => {
    const plan = planActual([
      pago('c', { fechaEmision: '2027-02-07' }),
      pago('a', { fechaEmision: '2026-12-07', estado: 'pagado', fechaCobro: '2026-12-07' }),
      pago('b', { fechaEmision: '2027-01-07', estado: 'parcial', importeCobradoCents: 5000 }),
    ]);
    expect(plan.map(l => [l.id, l.fija])).toEqual([['a', true], ['b', true], ['c', false]]);
  });
});

describe('repartir', () => {
  it('plan nuevo: cuotas iguales, una al mes, y la última se lleva el pico', () => {
    const plan = planNuevo(100000, 3, '2027-01-31');
    expect(plan.map(l => l.importeCents)).toEqual([33333, 33333, 33334]);
    expect(plan.map(l => l.fecha)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('repartir lo pendiente no toca lo cobrado y reparte solo el resto', () => {
    const antes = planActual([
      pago('a', { importeCents: 10000, estado: 'pagado' }),
      pago('b', { importeCents: 20000, fechaEmision: '2027-01-07' }),
    ]);
    const plan = repartirLoPendiente(antes, 30000, 2, '2027-01-15');
    expect(plan.map(l => [l.id, l.importeCents, l.fecha])).toEqual([
      ['a', 10000, '2026-12-07'], [undefined, 10000, '2027-01-15'], [undefined, 10000, '2027-02-15'],
    ]);
  });

  it('si ya está todo cobrado no inventa cuotas', () => {
    const antes = planActual([pago('a', { estado: 'pagado' })]);
    expect(repartirLoPendiente(antes, 30000, 3, '2027-01-15')).toHaveLength(1);
  });

  it('añadir cuota propone lo que falta, un mes después de la última', () => {
    const plan = anadirLinea([linea({ importeCents: 10000, fecha: '2027-01-07' })], 30000, '2026-12-21');
    expect(plan[1]).toMatchObject({ importeCents: 20000, fecha: '2027-02-07', fija: false });
  });
});

describe('descuadre', () => {
  it('cuadra con hasta un euro de redondeo', () => {
    const seis = Array.from({ length: 6 }, () => linea({ importeCents: 23283 }));
    expect(descuadre(seis, 139700).clase).toBe('cuadra');
  });
  it('dice cuánto falta o sobra', () => {
    expect(descuadre([linea({ importeCents: 10000 })], 30000)).toEqual({ clase: 'falta', cents: 20000 });
    expect(descuadre([linea({ importeCents: 40000 })], 30000)).toEqual({ clase: 'sobra', cents: 10000 });
  });
  it('sin cuotas es válido; bajar el importe por debajo de lo cobrado, no', () => {
    expect(errorDelPlan([], 30000)).toBeNull();
    expect(errorDelPlan([linea({ importeCents: 20000, fija: true })], 15000)).toMatch(/ya cobrado/);
  });
  it('una cuota sin importe o sin fecha no se guarda', () => {
    expect(errorDelPlan([linea({ importeCents: 0 })], 0)).toMatch(/importe y fecha/);
    expect(errorDelPlan([linea({ importeCents: 30000, fecha: '' })], 30000)).toMatch(/importe y fecha/);
  });
});

describe('cambiosDelPlan', () => {
  it('sin tocar nada no escribe nada', () => {
    const pagos = [pago('a', { estado: 'pagado' })];
    expect(hayCambios(cambiosDelPlan(SRV, pagos, planActual(pagos)))).toBe(false);
  });

  it('fraccionar un pago único pendiente: lo sustituye por las cuotas nuevas', () => {
    const pagos = [pago('a')];
    const plan = repartirLoPendiente(planActual(pagos), 30000, 3, '2026-12-07');
    const c = cambiosDelPlan(SRV, pagos, plan);
    expect(c.borrar).toEqual(['a']);
    expect(c.crear.map(x => [x.concepto, x.importeCents, x.fechaEmision, x.numeroCuota, x.totalCuotas])).toEqual([
      ['Asesoría trimestral (1/3)', 10000, '2026-12-07', 1, 3],
      ['Asesoría trimestral (2/3)', 10000, '2027-01-07', 2, 3],
      ['Asesoría trimestral (3/3)', 10000, '2027-02-07', 3, 3],
    ]);
  });

  it('con una cuota ya cobrada: la conserva, la renumera y no la duplica', () => {
    const pagos = [
      pago('a', { importeCents: 10000, estado: 'pagado', fechaCobro: '2026-12-07', concepto: 'Asesoría trimestral (1/2)', numeroCuota: 1, totalCuotas: 2 }),
      pago('b', { importeCents: 20000, fechaEmision: '2027-01-07', concepto: 'Asesoría trimestral (2/2)', numeroCuota: 2, totalCuotas: 2 }),
    ];
    const plan = [...planActual(pagos).map(l => (l.id === 'b' ? { ...l, importeCents: 12000, fecha: '2027-01-15' } : l)),
      linea({ importeCents: 8000, fecha: '2027-02-20' })];
    const c = cambiosDelPlan(SRV, pagos, plan);
    expect(c.borrar).toEqual([]);
    expect(c.actualizar).toEqual([
      { id: 'a', concepto: 'Asesoría trimestral (1/3)', totalCuotas: 3 },
      { id: 'b', importeCents: 12000, fechaEmision: '2027-01-15', concepto: 'Asesoría trimestral (2/3)', totalCuotas: 3 },
    ]);
    expect(c.crear).toEqual([{ concepto: 'Asesoría trimestral (3/3)', importeCents: 8000, fechaEmision: '2027-02-20', numeroCuota: 3, totalCuotas: 3 }]);
  });

  it('volver a un solo cobro quita la numeración', () => {
    const pagos = [
      pago('a', { importeCents: 15000, concepto: 'Asesoría trimestral (1/2)', numeroCuota: 1, totalCuotas: 2 }),
      pago('b', { importeCents: 15000, fechaEmision: '2027-01-07', concepto: 'Asesoría trimestral (2/2)', numeroCuota: 2, totalCuotas: 2 }),
    ];
    const plan = planActual(pagos).filter(l => l.id === 'a').map(l => ({ ...l, importeCents: 30000 }));
    const c = cambiosDelPlan(SRV, pagos, plan);
    expect(c.borrar).toEqual(['b']);
    expect(c.actualizar).toEqual([{ id: 'a', importeCents: 30000, concepto: 'Asesoría trimestral', numeroCuota: null, totalCuotas: null }]);
  });

  it('respeta un concepto escrito a mano', () => {
    const pagos = [pago('a', { concepto: 'Bizum de diciembre', importeCents: 15000 })];
    const plan = [...planActual(pagos), linea({ importeCents: 15000 })];
    expect(cambiosDelPlan(SRV, pagos, plan).actualizar).toEqual([{ id: 'a', numeroCuota: 1, totalCuotas: 2 }]);
  });

  it('se niega a quitar o cambiar una cuota ya cobrada', () => {
    const pagos = [pago('a', { estado: 'pagado' }), pago('b', { fechaEmision: '2027-01-07' })];
    expect(() => cambiosDelPlan(SRV, pagos, planActual(pagos).filter(l => l.id !== 'a'))).toThrow(/ya cobrado/);
    expect(() => cambiosDelPlan(SRV, pagos, planActual(pagos).map(l => ({ ...l, importeCents: 1 })))).toThrow(/ya cobrado/);
  });
});
