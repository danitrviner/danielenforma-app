import { describe, it, expect } from 'vitest';
import { estadoDeRenovacion, sePuedeRenovar, sucesorDe, servicioQueSolapa, finIncoherente } from './renovaciones';
import type { CrmServicio } from '../types';

const s = (id: string, fechaInicio: string, fechaFin?: string, extra: Partial<CrmServicio> = {}): CrmServicio => ({
  id, clientId: 'c', clientNombre: 'C', nombre: 'Asesoría trimestral', importeCents: 30000,
  periodicidad: 'trimestral', tipoServicio: 'trimestral', fechaContratacion: fechaInicio, fechaInicio, fechaFin,
  createdAt: '', updatedAt: '', createdBy: '', ...extra,
});

const HOY = '2026-12-17';

describe('estadoDeRenovacion', () => {
  it('la renovación recién creada NO se ofrece para renovar otra vez (caso Javier Muñoz)', () => {
    const viejo = s('viejo', '2026-09-07', '2026-12-07', { resultadoRenovacion: 'renovado' });
    const nuevo = s('nuevo', '2026-12-07', '2027-03-07', { tipo: 'renovacion' });
    expect(estadoDeRenovacion(nuevo, [viejo, nuevo], HOY)).toBe('en_curso');
    expect(sePuedeRenovar(nuevo, [viejo, nuevo], HOY)).toBe(false);
  });

  it('un contrato con otro posterior cuenta como renovado aunque no se marcara', () => {
    const viejo = s('viejo', '2026-09-12', '2026-12-12');
    const nuevo = s('nuevo', '2026-12-12', '2027-03-12');
    expect(sucesorDe(viejo, [viejo, nuevo])?.id).toBe('nuevo');
    expect(estadoDeRenovacion(viejo, [viejo, nuevo], HOY)).toBe('renovado');
    expect(sePuedeRenovar(viejo, [viejo, nuevo], HOY)).toBe(false);
  });

  it('el posterior archivado no cuenta', () => {
    const viejo = s('viejo', '2026-09-17', '2026-12-17');
    const archivado = s('a', '2026-12-17', '2027-03-17', { archivado: true });
    expect(estadoDeRenovacion(viejo, [viejo, archivado], HOY)).toBe('pendiente');
  });

  it('vence en menos de un mes o ya venció → pendiente y se puede renovar', () => {
    expect(estadoDeRenovacion(s('x', '2026-09-17', '2026-12-17'), [], HOY)).toBe('pendiente');
    expect(estadoDeRenovacion(s('x', '2026-10-16', '2027-01-16'), [], HOY)).toBe('pendiente');
    expect(estadoDeRenovacion(s('x', '2026-08-31', '2026-11-30'), [], HOY)).toBe('pendiente');
    expect(sePuedeRenovar(s('x', '2026-08-31', '2026-11-30'), [], HOY)).toBe(true);
  });

  it('lo marcado a mano manda', () => {
    expect(estadoDeRenovacion(s('x', '2026-10-29', '2027-04-29', { resultadoRenovacion: 'perdido' }), [], HOY)).toBe('perdido');
  });
});

describe('servicioQueSolapa', () => {
  it('detecta la segunda renovación del mismo periodo (caso Israel Cabrera)', () => {
    const ya = s('40OOr', '2026-12-12', '2027-03-12');
    expect(servicioQueSolapa({ fechaInicio: '2026-12-12', fechaFin: '2027-03-12', tipoServicio: 'trimestral' }, [ya])?.id).toBe('40OOr');
  });

  it('una renovación que empieza justo cuando acaba la anterior no solapa', () => {
    const ya = s('a', '2026-09-07', '2026-12-07');
    expect(servicioQueSolapa({ fechaInicio: '2026-12-07', fechaFin: '2027-03-07', tipoServicio: 'trimestral' }, [ya])).toBeNull();
  });

  it('otro tipo de servicio o un archivado no cuentan', () => {
    const otro = s('a', '2026-12-01', '2027-06-01', { tipoServicio: 'semestral' });
    const arch = s('b', '2026-12-01', '2027-03-01', { archivado: true });
    expect(servicioQueSolapa({ fechaInicio: '2026-12-12', fechaFin: '2027-03-12', tipoServicio: 'trimestral' }, [otro, arch])).toBeNull();
  });

  it('sin fecha de fin cubre hasta siempre', () => {
    const abierto = s('a', '2026-01-01', undefined);
    expect(servicioQueSolapa({ fechaInicio: '2026-12-12', tipoServicio: 'trimestral' }, [abierto])?.id).toBe('a');
  });
});

describe('finIncoherente', () => {
  it('un anual que acaba a los seis días es un error (caso Thomas)', () => {
    expect(finIncoherente('2026-12-01', '2026-12-07', 'anual')).toBe('2027-12-01');
  });
  it('unos días de margen no avisan', () => {
    expect(finIncoherente('2026-10-16', '2027-01-16', 'trimestral')).toBeNull();
    expect(finIncoherente('2026-10-16', '2027-01-30', 'trimestral')).toBeNull();
  });
  it('sin fin o pago único no se comprueba', () => {
    expect(finIncoherente('2026-10-16', undefined, 'trimestral')).toBeNull();
    expect(finIncoherente('2026-10-16', '2026-10-17', 'unico')).toBeNull();
  });
});
