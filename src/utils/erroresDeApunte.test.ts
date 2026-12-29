import { describe, it, expect } from 'vitest';
import { erroresDeApunte } from './erroresDeApunte';
import type { WorkoutLog } from '../types';

const serie = (weight: number, extra: object = {}) => ({ weight, repsDone: 8, rir: 2, ...extra });
const sesion = (date: string, pesos: number[], exerciseId = 'curl'): Pick<WorkoutLog, 'date' | 'entries'> => ({
  date, entries: [{ exerciseId, sets: pesos.map(p => serie(p)) }],
});
const TODO = { desde: '2026-12-01', hasta: '2026-12-31' };

describe('erroresDeApunte', () => {
  it('un cero de menos: 4 kg donde mueve 40', () => {
    const r = erroresDeApunte([
      sesion('2026-12-09', [40, 40, 40]), sesion('2026-12-16', [40, 42.5, 40]), sesion('2026-12-23', [4, 40, 40]),
    ], TODO);
    expect(r).toEqual([{ exerciseId: 'curl', fecha: '2026-12-23', peso: 4, habitual: 40, sentido: 'de_menos', series: 1 }]);
  });

  it('un cero de más: 400 kg donde mueve 40, en todas las series de la sesión', () => {
    const r = erroresDeApunte([
      sesion('2026-12-09', [40, 40, 40]), sesion('2026-12-16', [400, 400, 400]), sesion('2026-12-23', [42.5, 40, 40]),
    ], TODO);
    expect(r).toEqual([{ exerciseId: 'curl', fecha: '2026-12-16', peso: 400, habitual: 40, sentido: 'de_mas', series: 3 }]);
  });

  it('una descarga o un día flojo no son un error', () => {
    expect(erroresDeApunte([
      sesion('2026-12-09', [100, 100, 100]), sesion('2026-12-16', [60, 60, 60]), sesion('2026-12-23', [102.5, 100, 95]),
    ], TODO)).toEqual([]);
  });

  it('quien apunta siempre el calentamiento con la barra no dispara nada', () => {
    expect(erroresDeApunte([
      sesion('2026-12-09', [20, 200, 200, 200]), sesion('2026-12-16', [20, 200, 200, 200]), sesion('2026-12-23', [20, 205, 200, 200]),
    ], TODO)).toEqual([]);
  });

  it('con poca historia no opina', () => {
    expect(erroresDeApunte([sesion('2026-12-23', [4, 40])], TODO)).toEqual([]);
  });

  it('en la primera sesión de un ejercicio se apoya en sus otras series', () => {
    const r = erroresDeApunte([sesion('2026-12-23', [50, 5, 50, 50])], TODO);
    expect(r.map(e => [e.peso, e.habitual, e.sentido])).toEqual([[5, 50, 'de_menos']]);
  });

  it('solo señala las sesiones de la ventana, pero se apoya en las de fuera', () => {
    const logs = [sesion('2026-11-20', [4, 40, 40]), sesion('2026-11-27', [40, 40, 40]), sesion('2026-12-23', [40, 40, 40])];
    expect(erroresDeApunte(logs, TODO)).toEqual([]);
    expect(erroresDeApunte(logs, { desde: '2026-11-01', hasta: '2026-11-30' }).length).toBe(1);
  });

  it('las bajadas (dropsets) no cuentan como serie', () => {
    const logs: Pick<WorkoutLog, 'date' | 'entries'>[] = [
      sesion('2026-12-09', [40, 40, 40]), sesion('2026-12-16', [40, 40, 40]),
      { date: '2026-12-23', entries: [{ exerciseId: 'curl', sets: [serie(40), serie(40), serie(4, { segmento: true })] }] },
    ];
    expect(erroresDeApunte(logs, TODO)).toEqual([]);
  });

  it('cada ejercicio con su propia referencia', () => {
    const r = erroresDeApunte([
      sesion('2026-12-09', [8, 8, 8], 'laterales'), sesion('2026-12-16', [8, 8, 8], 'laterales'), sesion('2026-12-23', [8, 8, 8], 'laterales'),
      sesion('2026-12-09', [80, 80], 'banca'), sesion('2026-12-16', [80, 80], 'banca'), sesion('2026-12-23', [8, 80], 'banca'),
    ], TODO);
    expect(r.map(e => e.exerciseId)).toEqual(['banca']);
  });
});
