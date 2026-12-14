import { describe, expect, it } from 'vitest';
import type { WorkoutExercise } from '../types';
import {
  seriesDe, seriesDistintas, guardarSeries, cambiarSerie, cambiarNumeroDeSeries, tecnicaEnSerie, rirDeSerie,
} from './seriesPorSerie';
import { rirPautadoPorSerie, prefillWorkoutSets } from './setPrefill';
import { resolverEjercicioDelMeso, resolveExerciseForWeek } from './progression';
import { syncAggregateFromGroups, expandSetGroups } from './setGroups';

const BASE: WorkoutExercise = {
  exerciseId: 'ex1', order: 0, sets: 4, reps: '8-10', restSeconds: 120, rir: 1,
};

/** Lo que pide Dani: 4 series, las 2 primeras a RIR 0 y las 2 últimas al fallo. */
const DANI: WorkoutExercise = {
  ...BASE, rir: 0,
  setGroups: [{ sets: 2, reps: '8-10', rir: 0 }, { sets: 2, reps: '8-10', rir: 0, alFallo: true }],
};

const aplicar = (we: WorkoutExercise, patch: Partial<WorkoutExercise>): WorkoutExercise => ({ ...we, ...patch });

describe('series distintas dentro de un ejercicio', () => {
  it('lo guardado antes se lee igual: sin bloques, todas las series son la del ejercicio', () => {
    expect(seriesDe(BASE)).toEqual(Array.from({ length: 4 }, () => ({ reps: '8-10', rir: 1, alFallo: false, label: undefined, tecnica: false })));
    expect(seriesDistintas(BASE)).toBe(false);
  });

  it('sin `tecnicaAjustes` la técnica va en la última serie', () => {
    expect(seriesDe({ ...BASE, technique: 'dropset' }).map(s => s.tecnica)).toEqual([false, false, false, true]);
  });

  it('2 a RIR 0 y 2 al fallo son series distintas; todas al fallo, no', () => {
    expect(seriesDistintas(DANI)).toBe(true);
    expect(seriesDe(DANI).map(rirDeSerie)).toEqual(['RIR 0', 'RIR 0', 'Fallo', 'Fallo']);
    const todasAlFallo = { ...BASE, setGroups: [{ sets: 4, reps: '8-10', rir: 0, alFallo: true }] };
    expect(seriesDistintas(todasAlFallo)).toBe(false);
  });

  it('poner al fallo las dos últimas deja dos bloques, con los campos sueltos al día', () => {
    let we = aplicar(BASE, cambiarSerie(BASE, 1, { rir: 0 }));
    we = aplicar(we, cambiarSerie(we, 2, { rir: 0 }));
    we = aplicar(we, cambiarSerie(we, 3, { alFallo: true }));
    we = aplicar(we, cambiarSerie(we, 4, { alFallo: true }));
    expect(we.setGroups).toEqual(DANI.setGroups);
    expect(we.sets).toBe(4);
    expect(we.reps).toBe('8-10');
    expect(we.rir).toBe(0);
  });

  it('si todas vuelven a ser iguales, el ejercicio vuelve a ser uniforme (sin bloques)', () => {
    const series = seriesDe(DANI).map(s => ({ ...s, alFallo: false, rir: 2 }));
    expect(guardarSeries(DANI, series)).toMatchObject({ setGroups: undefined, sets: 4, reps: '8-10', rir: 2 });
  });

  it('todas al fallo se guardan como un bloque: el número solo no dice «fallo»', () => {
    const p = guardarSeries(BASE, seriesDe(BASE).map(s => ({ ...s, alFallo: true })));
    expect(p.setGroups).toEqual([{ sets: 4, reps: '8-10', rir: 0, alFallo: true }]);
  });

  it('la etiqueta de un bloque antiguo se conserva', () => {
    const viejo = { ...BASE, setGroups: [{ label: 'Pesado', sets: 1, reps: '6-8', rir: 1 }, { label: 'Ligero', sets: 2, reps: '10-12', rir: 2 }] };
    const p = cambiarSerie(viejo, 3, { rir: 3 });
    expect(p.setGroups).toEqual([
      { label: 'Pesado', sets: 1, reps: '6-8', rir: 1 },
      { label: 'Ligero', sets: 1, reps: '10-12', rir: 2 },
      { label: 'Ligero', sets: 1, reps: '10-12', rir: 3 },
    ]);
  });

  it('más series copian la última; si la técnica iba en la última, sigue en la última', () => {
    const we = { ...DANI, technique: 'dropset' as const };
    const p = cambiarNumeroDeSeries(we, 5);
    expect(p.setGroups).toEqual([{ sets: 2, reps: '8-10', rir: 0 }, { sets: 3, reps: '8-10', rir: 0, alFallo: true }]);
    expect(p.tecnicaAjustes?.series).toBe('ultima');
    expect(cambiarNumeroDeSeries(we, 2).setGroups).toBeUndefined();
  });

  it('una técnica por ejercicio: elegirla en una serie la deja solo en esa', () => {
    const p = tecnicaEnSerie(DANI, 2, 'myoreps');
    expect(p).toEqual({ technique: 'myoreps', tecnicaAjustes: { series: [2] } });
    const conDos = aplicar(DANI, { technique: 'dropset', tecnicaAjustes: { series: [3, 4] } });
    expect(tecnicaEnSerie(conDos, 3, undefined).tecnicaAjustes?.series).toBe('ultima');
    const soloUna = aplicar(DANI, { technique: 'dropset' });
    expect(tecnicaEnSerie(soloUna, 4, undefined)).toMatchObject({ technique: undefined, tecnicaAjustes: undefined });
  });
});

describe('lo que ve el atleta', () => {
  it('cada serie con su objetivo: RIR 0, RIR 0, fallo, fallo', () => {
    expect(rirPautadoPorSerie(DANI)).toEqual(['0', '0', 'fallo', 'fallo']);
  });

  it('las series al fallo llegan sin repeticiones puestas, como las de AMRAP', () => {
    const filas = prefillWorkoutSets({ id: 'w', ownerId: 'c', name: 'Empuje', exercises: [DANI] },
      [{ exerciseId: 'ex1', sets: [1, 2, 3, 4].map(() => ({ weight: 60, repsDone: 9, rir: 0, rirApuntado: true })) }])[0];
    expect(filas.map(f => f.rir)).toEqual(['0', '0', 'fallo', 'fallo']);
    expect(filas.map(f => f.repsDone === '')).toEqual([false, false, true, true]);
  });
});

describe('semanas que fijan el RIR', () => {
  it('vuelta de un parón: con un mínimo de RIR 3 no queda ninguna al fallo', () => {
    const r = resolverEjercicioDelMeso(DANI, { vuelveDeParon: true }, 1);
    expect(r.setGroups?.every(g => !g.alFallo && g.rir === 3)).toBe(true);
    expect(resolverEjercicioDelMeso(DANI, { vuelveDeParon: true }, 2).setGroups).toEqual(DANI.setGroups);
  });

  it('un RIR fijado para la semana manda sobre «al fallo» en el último bloque', () => {
    const r = resolveExerciseForWeek({ ...DANI, weeklyProgression: [{ atWeek: 3, setRir: 2 }] }, 3);
    expect(r.setGroups?.[1]).toEqual({ sets: 2, reps: '8-10', rir: 2 });
  });

  it('las descargas quitan series, no el fallo', () => {
    const r = resolverEjercicioDelMeso(DANI, { semanasDescarga: [4] }, 4);
    expect(r.setGroups).toEqual([{ sets: 1, reps: '8-10', rir: 0 }, { sets: 1, reps: '8-10', rir: 0, alFallo: true }]);
  });
});

describe('agregado de los bloques', () => {
  it('las reps repetidas no se repiten: «8-10», no «8-10 / 8-10»', () => {
    expect(syncAggregateFromGroups(DANI).reps).toBe('8-10');
  });
});

describe('top set y back-off (14-12-2026)', () => {
  it('marcar la primera como top set y las demás como back-off se guarda en bloques y se relee', () => {
    let we = BASE;
    we = aplicar(we, cambiarSerie(we, 1, { tipo: 'top', reps: '5-6' }));
    for (let n = 2; n <= we.sets; n++) we = aplicar(we, cambiarSerie(we, n, { tipo: 'backoff' }));
    expect(we.setGroups?.map(g => [g.sets, g.tipo, g.reps])).toEqual([[1, 'top', '5-6'], [we.sets - 1, 'backoff', BASE.reps]]);
    expect(seriesDe(we).map(s => s.tipo)).toEqual(['top', ...Array(we.sets - 1).fill('backoff')]);
  });
  it('back-off con distinto % son bloques distintos; volver a normal deja el ejercicio uniforme', () => {
    let we = aplicar(BASE, cambiarSerie(BASE, 2, { tipo: 'backoff', bajadaPct: 15 }));
    expect(seriesDe(we)[1]).toMatchObject({ tipo: 'backoff', bajadaPct: 15 });
    we = aplicar(we, cambiarSerie(we, 2, { tipo: undefined, bajadaPct: undefined }));
    expect(we.setGroups).toBeUndefined();
  });
  it('el atleta ve el tipo en cada fila', () => {
    const we = aplicar(BASE, cambiarSerie(BASE, 1, { tipo: 'top' }));
    expect(expandSetGroups(we).map(f => f.tipo ?? 'normal')[0]).toBe('top');
  });
});
