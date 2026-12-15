import { describe, it, expect } from 'vitest';
import { conBackoffsDesdeTop, pesoBackoff, siguienteBajada, siguienteTipo } from './topSet';

describe('pesoBackoff', () => {
  it('la top set menos el %, a medio kilo', () => {
    expect(pesoBackoff(100)).toBe(90);
    expect(pesoBackoff(82.5, 15)).toBe(70);
    expect(pesoBackoff(27, 10)).toBe(24.5);
    expect(pesoBackoff(0)).toBe(0);
  });
});

describe('siguienteTipo / siguienteBajada', () => {
  it('dan la vuelta', () => {
    expect(siguienteTipo('normal')).toBe('top');
    expect(siguienteTipo('top')).toBe('backoff');
    expect(siguienteTipo('backoff')).toBe('normal');
    expect(siguienteBajada(undefined)).toBe(15);
    expect(siguienteBajada(20)).toBe(5);
  });
});

describe('conBackoffsDesdeTop', () => {
  const pautas = [{ tipo: 'top' as const }, { tipo: 'backoff' as const }, { tipo: 'backoff' as const, bajadaPct: 20 }];
  const fila = (weight: string, done = false) => ({ weight, done, repsDone: '8', rir: '1' });
  it('al marcar la top set, rellena las back-off que faltan', () => {
    const r = conBackoffsDesdeTop([fila('100', true), fila('85'), fila('')], pautas, 0);
    expect(r.map(f => f.weight)).toEqual(['100', '90', '80']);
  });
  it('no toca las ya hechas, las de antes ni las bajadas de una técnica', () => {
    const filas = [fila('100', true), fila('85', true), { ...fila(''), segmento: true }];
    expect(conBackoffsDesdeTop(filas, [...pautas.slice(0, 2), { tipo: 'backoff' as const }], 0)).toBe(filas);
  });
  it('sin peso en la top set o si no es top set, nada', () => {
    const filas = [fila('', true), fila('85'), fila('')];
    expect(conBackoffsDesdeTop(filas, pautas, 0)).toBe(filas);
    expect(conBackoffsDesdeTop(filas, pautas, 1)).toBe(filas);
  });
});
