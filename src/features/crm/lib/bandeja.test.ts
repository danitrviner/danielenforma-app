import { describe, it, expect } from 'vitest';
import { bandejaDeHoy } from './bandeja';
import type { Cliente, CrmPago, CrmServicio } from '../types';

const HOY = '2026-12-17';
const cli = (id: string, extra: Partial<Cliente> = {}): Cliente =>
  ({ id, fuente: 'perfil', nombre: id, estadoCrm: 'activo', ...extra });
const srv = (id: string, clientId: string, extra: Partial<CrmServicio> = {}): CrmServicio => ({
  id, clientId, clientNombre: clientId, nombre: 'Trimestral', importeCents: 30000,
  periodicidad: 'trimestral', fechaContratacion: '2026-10-01', fechaInicio: '2026-10-01',
  fechaFin: '2027-06-01', createdAt: '', updatedAt: '', createdBy: '', ...extra,
} as CrmServicio);
const pago = (id: string, clientId: string, extra: Partial<CrmPago> = {}): CrmPago => ({
  id, clientId, clientNombre: clientId, concepto: 'Cuota', importeCents: 10000,
  estado: 'pagado', fechaEmision: '2026-10-01', createdAt: '', updatedAt: '', createdBy: '', ...extra,
});

describe('bandejaDeHoy', () => {
  it('un cliente con servicio cobrado y lejos de vencer está al día', () => {
    const b = bandejaDeHoy([cli('ana')], [srv('s1', 'ana')], [pago('p1', 'ana', { servicioId: 's1' })], HOY);
    expect(b.avisos).toEqual([]);
    expect(b.alDia).toBe(1);
  });

  it('debe: cuota vencida, con sus días y el más antiguo primero', () => {
    const b = bandejaDeHoy([cli('ana'), cli('luis')], [srv('s1', 'ana'), srv('s2', 'luis')], [
      pago('p1', 'ana', { servicioId: 's1', estado: 'pendiente', fechaEmision: '2026-12-05', numeroCuota: 2, totalCuotas: 3 }),
      pago('p2', 'luis', { servicioId: 's2', estado: 'pendiente', fechaEmision: '2026-11-19', importeCents: 23283 }),
    ], HOY);
    expect(b.avisos.map(a => [a.clase, a.nombre, a.dias])).toEqual([['debe', 'luis', 28], ['debe', 'ana', 12]]);
    expect(b.avisos[1].cuota).toBe('2/3');
    expect(b.debenCents).toBe(33283);
    expect(b.deudores).toBe(2);
    expect(b.masViejoDias).toBe(28);
    expect(b.alDia).toBe(0);
  });

  it('una cuota de hoy o futura no es deuda: cuenta en «vence en 30 días»', () => {
    const b = bandejaDeHoy([cli('ana')], [srv('s1', 'ana')], [
      pago('p1', 'ana', { servicioId: 's1', estado: 'pendiente', fechaEmision: HOY }),
      pago('p2', 'ana', { servicioId: 's1', estado: 'pendiente', fechaEmision: '2027-01-10' }),
      pago('p3', 'ana', { servicioId: 's1', estado: 'pendiente', fechaEmision: '2027-03-10' }),
    ], HOY);
    expect(b.avisos).toEqual([]);
    expect(b.venceCents).toBe(20000);
    expect(b.cuotasQueVencen).toBe(2);
  });

  it('de un pago parcial solo se debe lo que falta', () => {
    const b = bandejaDeHoy([cli('ana')], [srv('s1', 'ana')], [
      pago('p1', 'ana', { servicioId: 's1', estado: 'parcial', importeCobradoCents: 4000, fechaEmision: '2026-12-01' }),
    ], HOY);
    expect(b.debenCents).toBe(6000);
  });

  it('duplicado: dos servicios del mismo tipo solapados dan UN aviso y no «sin pago»', () => {
    const b = bandejaDeHoy([cli('isra')], [
      srv('a', 'isra', { fechaInicio: '2026-12-12', fechaFin: '2027-03-12' }),
      srv('b', 'isra', { fechaInicio: '2026-12-12', fechaFin: '2027-03-12' }),
    ], [pago('p1', 'isra', { servicioId: 'a' })], HOY);
    expect(b.avisos.map(a => a.clase)).toEqual(['duplicado']);
  });

  it('duplicado también si uno se guardó con el id del contacto', () => {
    const b = bandejaDeHoy([cli('rob', { contactoId: 'c-rob' })], [
      srv('a', 'rob'), srv('b', 'c-rob'),
    ], [pago('p1', 'rob', { servicioId: 'a' }), pago('p2', 'c-rob', { servicioId: 'b' })], HOY);
    expect(b.avisos.map(a => [a.clase, a.clienteId])).toEqual([['duplicado', 'rob']]);
  });

  it('sin pago: servicio vendido sin ningún cobro apuntado', () => {
    const b = bandejaDeHoy([cli('fer')], [srv('s1', 'fer', { importeCents: 39700 })], [], HOY);
    expect(b.avisos).toMatchObject([{ clase: 'sin_pago', nombre: 'fer', importeCents: 39700 }]);
  });

  it('decidir: acaba esta semana o ya acabó, sin renovar ni perder', () => {
    const b = bandejaDeHoy([cli('alv'), cli('mar'), cli('lej')], [
      srv('s1', 'alv', { fechaFin: HOY }),
      srv('s2', 'mar', { fechaFin: '2026-12-01' }),
      srv('s3', 'lej', { fechaFin: '2027-01-05' }),
    ], [pago('p1', 'alv', { servicioId: 's1' }), pago('p2', 'mar', { servicioId: 's2' }), pago('p3', 'lej', { servicioId: 's3' })], HOY);
    expect(b.avisos.map(a => [a.clase, a.nombre, a.dias])).toEqual([['decidir', 'mar', -16], ['decidir', 'alv', 0]]);
    expect(b.renovacionesQueVencen).toBe(3);
    expect(b.alDia).toBe(1);
  });

  it('no pide decidir si ya se renovó, se dio por perdido o el cliente no está activo', () => {
    const cobrados = ['v', 'n', 'p', 'b'].map(id => pago(`p-${id}`, 'x', { servicioId: id }));
    const b = bandejaDeHoy([cli('ana'), cli('per'), cli('baja', { estadoCrm: 'baja' })], [
      srv('v', 'ana', { fechaInicio: '2026-09-01', fechaFin: '2026-12-01' }),
      srv('n', 'ana', { fechaInicio: '2026-12-01', fechaFin: '2027-06-01' }),
      srv('p', 'per', { fechaFin: '2026-12-01', resultadoRenovacion: 'perdido' }),
      srv('b', 'baja', { fechaFin: '2026-12-01' }),
    ], cobrados, HOY);
    expect(b.avisos).toEqual([]);
  });

  it('sin servicio: cliente activo sin nada contratado; los archivados no cuentan', () => {
    const b = bandejaDeHoy([cli('her'), cli('lead', { estadoCrm: 'lead' })], [srv('s', 'her', { archivado: true })], [], HOY);
    expect(b.avisos.map(a => [a.clase, a.nombre])).toEqual([['sin_servicio', 'her']]);
  });

  it('una deuda de alguien que ya no está en clientes sale igual, sin ficha', () => {
    const b = bandejaDeHoy([], [], [pago('p1', 'ido', { estado: 'impagado', fechaEmision: '2026-12-01' })], HOY);
    expect(b.avisos).toMatchObject([{ clase: 'debe', nombre: 'ido', clienteId: undefined }]);
  });
});
