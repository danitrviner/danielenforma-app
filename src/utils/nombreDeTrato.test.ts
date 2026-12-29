import { describe, expect, it } from 'vitest';
import { nombreDeTrato, soloCifras, telefonoValido } from './nombreDeTrato';

describe('nombreDeTrato', () => {
  it('el mote manda', () => {
    expect(nombreDeTrato({ displayName: 'Federico Astigarraga', nombrePila: 'Federico', apodo: 'Fede' })).toBe('Fede');
  });
  it('sin mote, el nombre de pila (aunque sea compuesto)', () => {
    expect(nombreDeTrato({ displayName: 'José Luis Pérez', nombrePila: 'José Luis' })).toBe('José Luis');
  });
  it('perfiles de antes del cambio: la primera palabra', () => {
    expect(nombreDeTrato({ displayName: 'Tomás Hinojosa' })).toBe('Tomás');
    expect(nombreDeTrato({ displayName: '' })).toBe('');
    expect(nombreDeTrato(null)).toBe('');
  });
});

describe('teléfono', () => {
  it('se queda con las cifras', () => {
    expect(soloCifras('612 34-56 78')).toBe('612345678');
  });
  it('valida por longitud', () => {
    expect(telefonoValido('612 345 678')).toBe(true);
    expect(telefonoValido('612')).toBe(false);
    expect(telefonoValido('mi móvil')).toBe(false);
  });
});
