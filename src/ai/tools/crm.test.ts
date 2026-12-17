import { describe, it, expect } from 'vitest';
import { debeDe, deudas, leerTelefono, servicioVigente } from './crm';
import type { CrmPago, CrmServicio } from '../../features/crm/types';

const pago = (p: Partial<CrmPago>): CrmPago => ({ id: 'x', clientId: 'c1', clientNombre: 'Ana', concepto: 'Cuota', importeCents: 10000, estado: 'pendiente', fechaEmision: '2026-12-01', ...p } as CrmPago);
const servicio = (s: Partial<CrmServicio>): CrmServicio => ({ id: 's', clientId: 'c1', clientNombre: 'Ana', nombre: 'Asesoría', importeCents: 30000, fechaInicio: '2026-09-01', fechaFin: '2026-12-01', ...s } as CrmServicio);

describe('debeDe', () => {
  it('un pagado no debe nada y un parcial debe solo el resto', () => {
    expect(debeDe(pago({ estado: 'pagado' }))).toBe(0);
    expect(debeDe(pago({ estado: 'parcial', importeCobradoCents: 4000 }))).toBe(6000);
    expect(debeDe(pago({ estado: 'impagado' }))).toBe(10000);
  });
  it('una devolución pendiente no es deuda del cliente', () => {
    expect(debeDe(pago({ importeCents: -5000 }))).toBe(0);
  });
});

describe('deudas', () => {
  const HOY = '2026-12-08';
  it('separa pendiente de impagado, cuenta el retraso desde la emisión y da el próximo cobro', () => {
    const [d] = deudas([
      pago({ id: 'a', fechaEmision: '2026-12-01' }),
      pago({ id: 'b', estado: 'impagado', fechaEmision: '2026-11-08' }),
      pago({ id: 'c', fechaEmision: '2027-01-01' }),
      pago({ id: 'd', estado: 'pagado' }),
    ], HOY);
    expect(d.pendienteCents).toBe(20000);
    expect(d.impagadoCents).toBe(10000);
    expect(d.retrasoDias).toBe(30);
    expect(d.proximo).toEqual({ fecha: '2027-01-01', importeCents: 10000 });
  });
  it('un pago que vence hoy no lleva retraso y es el próximo cobro', () => {
    const [d] = deudas([pago({ fechaEmision: HOY })], HOY);
    expect(d.retrasoDias).toBe(0);
    expect(d.proximo?.fecha).toBe(HOY);
  });
  it('quien no debe nada no sale, y va primero el que más retraso lleva', () => {
    const lista = deudas([
      pago({ clientId: 'c1', fechaEmision: '2026-12-05' }),
      pago({ clientId: 'c2', clientNombre: 'Luis', fechaEmision: '2026-11-01' }),
      pago({ clientId: 'c3', estado: 'pagado' }),
    ], HOY);
    expect(lista.map(d => d.clientId)).toEqual(['c2', 'c1']);
  });
});

describe('servicioVigente', () => {
  it('prefiere el que está en curso hoy; si ninguno, el último; nunca un archivado', () => {
    const viejo = servicio({ id: 'viejo', fechaInicio: '2026-03-01', fechaFin: '2026-06-01' });
    const actual = servicio({ id: 'actual', fechaInicio: '2026-10-01', fechaFin: '2027-01-01' });
    expect(servicioVigente([viejo, actual], '2026-12-08')?.id).toBe('actual');
    expect(servicioVigente([viejo], '2026-12-08')?.id).toBe('viejo');
    expect(servicioVigente([{ ...actual, archivado: true } as CrmServicio], '2026-12-08')).toBeNull();
  });
});

describe('teléfono de un alta', () => {
  it('sin prefijo es de España; con «+» se separa', () => {
    expect(leerTelefono('612 345 678')).toEqual({ prefijo: '+34', numero: '612345678' });
    expect(leerTelefono('+34 612-345-678')).toEqual({ prefijo: '+34', numero: '612345678' });
    expect(leerTelefono('+44 7700900123')).toEqual({ prefijo: '+44', numero: '7700900123' });
  });
  it('lo que no es un teléfono no cuela', () => {
    expect(leerTelefono('mi móvil')).toBeNull();
    expect(leerTelefono(612345678)).toBeNull();
  });
});
