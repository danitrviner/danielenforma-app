import { describe, it, expect } from 'vitest';
import type { WorkoutExercise, WorkoutLog } from '../types';
import { ejerciciosDeSesionHecha, filasParaEditar, logDeAsignacion } from './sesionHecha';

const ej = (exerciseId: string, order: number): WorkoutExercise =>
  ({ exerciseId, order, sets: 3, reps: '8-10', restSeconds: 90, rir: 2 });

const entrada = (exerciseId: string, reps: number[]) =>
  ({ exerciseId, sets: reps.map(r => ({ weight: 50, repsDone: r, rir: 1 })) });

/* 13-10: el lunes entrenado se pintaba con la rutina de HOY. Al cambiar el
   mesociclo, las series de los ejercicios que ya no estaban se perdían de la
   pantalla, y si el atleta editaba ese lunes, también del registro. */
describe('ejerciciosDeSesionHecha', () => {
  it('sin rutina, las bajadas no cuentan como series', () => {
    const sets = [{ weight: 50, repsDone: 8, rir: 0 }, { weight: 40, repsDone: 8, rir: 0, segmento: true }];
    expect(ejerciciosDeSesionHecha([], { entries: [{ exerciseId: 'curl', sets }] })[0].sets).toBe(1);
  });

  it('si todo lo apuntado sigue en la rutina, devuelve la rutina tal cual', () => {
    const rutina = [ej('press', 1), ej('remo', 0)];
    const res = ejerciciosDeSesionHecha(rutina, { entries: [entrada('press', [8])] });
    expect(res.map(e => e.exerciseId)).toEqual(['remo', 'press']);
  });

  it('si la rutina cambió, enseña lo que se hizo y no pierde ningún ejercicio', () => {
    const rutinaNueva = [ej('sentadilla', 0), ej('press', 1)];
    const log: Pick<WorkoutLog, 'entries'> = { entries: [entrada('peso-muerto', [6, 5, 5]), entrada('press', [8, 8])] };
    const res = ejerciciosDeSesionHecha(rutinaNueva, log);
    expect(res.map(e => e.exerciseId)).toEqual(['peso-muerto', 'press']);
    // El que ya no está en la rutina se pauta con lo que se hizo.
    expect(res[0]).toMatchObject({ sets: 3, reps: '5-6' });
    // El que sigue conserva la pauta de la rutina.
    expect(res[1]).toMatchObject({ sets: 3, reps: '8-10' });
  });

  it('sin rutina (borrada) reconstruye la sesión entera desde el registro', () => {
    const res = ejerciciosDeSesionHecha([], { entries: [entrada('curl', [12, 12])] });
    expect(res).toEqual([expect.objectContaining({ exerciseId: 'curl', sets: 2, reps: '12' })]);
  });
});

/* 23-12: quien le daba a «Terminar» sin querer no podía añadir después los
   ejercicios que le faltaban: al editar, su tabla salía vacía. */
describe('filasParaEditar', () => {
  const fila = (weight: string, done: boolean, extra: object = {}) =>
    ({ weight, repsDone: '8', rir: '1', done, ...extra }) as { weight: string; repsDone: string; rir: string; done: boolean; segmento?: boolean; segmentoDe?: number };
  const seg = (segmentoDe: number | undefined, done: boolean) => fila('', done, { segmento: true, ...(segmentoDe ? { segmentoDe } : {}) });

  it('un ejercicio sin hacer llega con todas sus series, sin marcar', () => {
    const plan = [fila('50', false), fila('50', false), seg(2, false)];
    expect(filasParaEditar([], plan, [{}, {}])).toEqual(plan);
  });

  it('uno a medias conserva lo hecho y añade las que faltan', () => {
    const res = filasParaEditar([fila('60', true)], [fila('50', false), fila('50', false), fila('50', false)], [{}, {}, {}]);
    expect(res.map(f => [f.weight, f.done])).toEqual([['60', true], ['50', false], ['50', false]]);
  });

  it('uno completo no cambia, aunque no hiciera las bajadas o hiciera series de más', () => {
    const hechas = [fila('60', true), fila('60', true)];
    expect(filasParaEditar(hechas, [fila('50', false), fila('50', false), seg(2, false)], [{}, {}])).toEqual(hechas);
    expect(filasParaEditar(hechas, [fila('50', false)], [{}])).toEqual(hechas);
  });

  it('las bajadas hechas siguen en su serie y no se repiten', () => {
    const res = filasParaEditar(
      [fila('60', true), seg(undefined, true)],
      [fila('50', false), fila('50', false), seg(1, false), seg(2, false)], [{}, {}],
    );
    expect(res.map(f => [f.segmento ?? false, f.segmentoDe, f.done])).toEqual([
      [false, undefined, true], [false, undefined, false], [true, 1, true], [true, 2, false],
    ]);
  });

  it('con la top set hecha, las back-off que faltan llegan con su % menos', () => {
    const res = filasParaEditar([fila('100', true)], [fila('80', false), fila('80', false)], [{ tipo: 'top' }, { tipo: 'backoff', bajadaPct: 10 }]);
    expect(res[1]).toMatchObject({ weight: '90', done: false });
  });
});

describe('logDeAsignacion', () => {
  const log = (id: string, assignmentId: string, date: string, workoutId = 'w1') =>
    ({ id, assignmentId, date, workoutId });

  it('encuentra el registro de una asignación recreada (id nuevo) por su fecha', () => {
    const logs = [log('l1', 'a-vieja', '2026-10-12')];
    expect(logDeAsignacion(logs, { id: 'a-nueva', date: '2026-10-12', workoutId: 'w1' })?.id).toBe('l1');
  });

  it('prefiere el registro con su mismo id', () => {
    const logs = [log('l1', 'otra', '2026-10-12'), log('l2', 'a1', '2026-10-12')];
    expect(logDeAsignacion(logs, { id: 'a1', date: '2026-10-12', workoutId: 'w1' })?.id).toBe('l2');
  });
});
