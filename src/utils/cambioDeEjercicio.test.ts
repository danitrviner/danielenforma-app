import { describe, it, expect } from 'vitest';
import type { Exercise, WorkoutExercise, WorkoutLog } from '../types';
import {
  AVISO_CAMBIOS, cambiarEjercicio, cambiosHechos, cambiosRepetidos, detalleDelSustituto, entradaDelPautado,
  reaplicarCambios, sustitutosOfrecidos, alternarSustituto, MAX_SUSTITUTOS,
} from './cambioDeEjercicio';
import { ejerciciosDeSesionHecha } from './sesionHecha';
import { resolverEjercicioDelMeso } from './progression';

const ejercicios = [
  { id: 'remo-maq', name: 'Remo en máquina', muscleGroup: 'dorsal', equipment: ['Máquina'] },
  { id: 'remo-manc', name: 'Remo con mancuerna', muscleGroup: 'dorsal', equipment: ['Mancuernas'] },
  { id: 'press', name: 'Press banca', muscleGroup: 'pecho' },
] as unknown as Exercise[];

const remo: WorkoutExercise = {
  exerciseId: 'remo-maq', order: 2, sets: 4, reps: '8-10', rir: 2, restSeconds: 120,
  technique: 'dropset', sustitutos: ['remo-manc'], recordVideoSet: 'all',
};

describe('cambiarEjercicio', () => {
  it('conserva la pauta entera y solo cambia el ejercicio (y su grupo)', () => {
    const r = cambiarEjercicio({ ...remo, muscleGroup: 'trapecio' }, ejercicios[1]);
    expect(r).toMatchObject({ exerciseId: 'remo-manc', muscleGroup: 'dorsal', order: 2, sets: 4, reps: '8-10', rir: 2, restSeconds: 120, technique: 'dropset' });
    // El sustituto no se encadena: el cambiado no ofrece otro.
    expect(r.sustitutos).toBeUndefined();
  });
});

describe('sustitutosOfrecidos', () => {
  it('en el orden del coach, solo los que existen, sin repetir ni el propio', () => {
    const r = sustitutosOfrecidos({ ...remo, sustitutos: ['no-existe', 'press', 'remo-maq', 'remo-manc', 'press'] }, ejercicios);
    expect(r.map(e => e.id)).toEqual(['press', 'remo-manc']);
    expect(sustitutosOfrecidos({ ...remo, sustitutos: undefined }, ejercicios)).toEqual([]);
  });
  it('como mucho MAX_SUSTITUTOS', () => {
    const muchos = Array.from({ length: 6 }, (_, i) => ({ id: `e${i}` })) as unknown as Exercise[];
    expect(sustitutosOfrecidos({ ...remo, sustitutos: muchos.map(e => e.id) }, muchos)).toHaveLength(MAX_SUSTITUTOS);
  });
});

describe('alternarSustituto', () => {
  it('añade al final, quita si ya está y vacía = sin campo', () => {
    expect(alternarSustituto(remo, 'press').sustitutos).toEqual(['remo-manc', 'press']);
    expect(alternarSustituto(remo, 'remo-manc').sustitutos).toBeUndefined();
    expect(alternarSustituto(remo, 'remo-maq').sustitutos).toEqual(['remo-manc']);
  });
  it('no pasa del tope', () => {
    const lleno = { ...remo, sustitutos: ['a', 'b', 'c'] };
    expect(alternarSustituto(lleno, 'd').sustitutos).toEqual(['a', 'b', 'c']);
  });
});

describe('reaplicarCambios (borrador)', () => {
  const press: WorkoutExercise = { exerciseId: 'press', order: 0, sets: 3, reps: '8', rir: 1, restSeconds: 90 };
  it('vuelve a cambiar lo que estaba cambiado y guarda el pautado', () => {
    const r = reaplicarCambios([press, remo], [null, { de: 'remo-maq', a: 'remo-manc' }], ejercicios);
    expect(r.ejercicios.map(e => e.exerciseId)).toEqual(['press', 'remo-manc']);
    expect(r.originales[1]?.exerciseId).toBe('remo-maq');
    expect(r.originales[0]).toBeUndefined();
  });
  it('vale cualquiera de las variantes, no solo la primera', () => {
    const r = reaplicarCambios([press, { ...remo, sustitutos: ['press', 'remo-manc'] }], [null, { de: 'remo-maq', a: 'remo-manc' }], ejercicios);
    expect(r.ejercicios[1].exerciseId).toBe('remo-manc');
  });
  it('descarta un cambio que ya no encaja (el coach quitó esa variante)', () => {
    const r = reaplicarCambios([press, { ...remo, sustitutos: ['press'] }], [null, { de: 'remo-maq', a: 'remo-manc' }], ejercicios);
    expect(r.ejercicios[1].exerciseId).toBe('remo-maq');
    expect(r.originales[1]).toBeUndefined();
  });
  it('sin cambios (borrador viejo) deja la sesión igual', () => {
    expect(reaplicarCambios([press, remo], undefined, ejercicios).ejercicios).toEqual([press, remo]);
  });
});

describe('entradaDelPautado', () => {
  it('encuentra la entrada del sustituto hecho en lugar del pautado', () => {
    const entries = [{ exerciseId: 'remo-manc', cambioDe: 'remo-maq' }, { exerciseId: 'press' }];
    expect(entradaDelPautado(entries, 'remo-maq')?.exerciseId).toBe('remo-manc');
    expect(entradaDelPautado(entries, 'press')?.exerciseId).toBe('press');
    expect(entradaDelPautado(entries, 'otro')).toBeUndefined();
  });
});

describe('detalleDelSustituto', () => {
  it('material y la mejor serie principal de la última vez', () => {
    expect(detalleDelSustituto(ejercicios[1], { sets: [
      { weight: 26, repsDone: 10, rir: 2 }, { weight: 28, repsDone: 9, rir: 1 }, { weight: 20, repsDone: 12, rir: 0, segmento: true },
    ] })).toBe('Mancuernas · 28 kg × 9 la última vez');
  });
  it('sin historial lo dice', () => {
    expect(detalleDelSustituto({ equipment: [] }, undefined)).toBe('Sin registro todavía');
  });
});

describe('cambiosRepetidos (aviso al coach)', () => {
  const log = (id: string, date: string, cambioDe?: string) => ({
    id, date, entries: [{ exerciseId: cambioDe ? 'remo-manc' : 'remo-maq', sets: [], ...(cambioDe ? { cambioDe } : {}) }],
  }) as unknown as WorkoutLog;
  const sesion = { date: '2026-12-08', entries: [{ cambioDe: 'remo-maq' }] };

  it(`avisa justo al llegar a ${AVISO_CAMBIOS.veces} cambios en ${AVISO_CAMBIOS.dias} días`, () => {
    const logs = [log('a', '2026-11-20', 'remo-maq'), log('b', '2026-12-01', 'remo-maq')];
    expect(cambiosRepetidos(logs, sesion)).toEqual([{ exerciseId: 'remo-maq', veces: 3 }]);
  });
  it('no avisa con menos, ni con cambios fuera de la ventana, ni otra vez al pasarse', () => {
    expect(cambiosRepetidos([log('a', '2026-12-01', 'remo-maq')], sesion)).toEqual([]);
    expect(cambiosRepetidos([log('a', '2026-11-01', 'remo-maq'), log('b', '2026-12-01', 'remo-maq')], sesion)).toEqual([]);
    const cuatro = [log('a', '2026-11-20', 'remo-maq'), log('b', '2026-11-25', 'remo-maq'), log('c', '2026-12-01', 'remo-maq')];
    expect(cambiosRepetidos(cuatro, sesion)).toEqual([]);
  });
  it('las sesiones sin cambio no cuentan', () => {
    expect(cambiosRepetidos([log('a', '2026-11-20'), log('b', '2026-12-01', 'remo-maq')], sesion)).toEqual([]);
  });
});

describe('sesión hecha con un cambio', () => {
  it('se pinta el sustituto en el sitio del pautado, con su pauta', () => {
    const rutina: WorkoutExercise[] = [
      { exerciseId: 'press', order: 0, sets: 3, reps: '8', rir: 1, restSeconds: 90 },
      remo,
    ];
    const r = ejerciciosDeSesionHecha(rutina, { entries: [
      { exerciseId: 'press', sets: [{ weight: 80, repsDone: 8, rir: 1 }] },
      { exerciseId: 'remo-manc', cambioDe: 'remo-maq', sets: [{ weight: 28, repsDone: 9, rir: 2 }] },
    ] });
    expect(r.map(e => e.exerciseId)).toEqual(['press', 'remo-manc']);
    expect(r[1]).toMatchObject({ sets: 4, reps: '8-10', technique: 'dropset' });
    expect(r[1].sustitutos).toBeUndefined();
  });
});

describe('el sustituto en el mesociclo', () => {
  it('se cae si una semana cambia el ejercicio', () => {
    const conCambio: WorkoutExercise = { ...remo, weeklyProgression: [{ atWeek: 3, cambios: { exerciseId: 'press' } }] };
    expect(resolverEjercicioDelMeso(conCambio, {}, 2).sustitutos).toEqual(['remo-manc']);
    expect(resolverEjercicioDelMeso(conCambio, {}, 3).sustitutos).toBeUndefined();
  });
});

describe('cambiosHechos', () => {
  const sesion = (date: string, entries: { exerciseId: string; cambioDe?: string }[]) =>
    ({ date, entries: entries.map(e => ({ ...e, sets: [] })) }) as unknown as WorkoutLog;
  const logs = [
    sesion('2026-12-01', [{ exerciseId: 'remo-manc', cambioDe: 'remo-maq' }, { exerciseId: 'press' }]),
    sesion('2026-12-08', [{ exerciseId: 'remo-manc', cambioDe: 'remo-maq' }]),
    sesion('2026-12-10', [{ exerciseId: 'fondos', cambioDe: 'press' }]),
    sesion('2026-12-20', [{ exerciseId: 'remo-manc', cambioDe: 'remo-maq' }]),
  ];

  it('agrupa por pautado → hecho, solo dentro de la ventana y con sus fechas', () => {
    expect(cambiosHechos(logs, '2026-12-01', '2026-12-14')).toEqual([
      { de: 'remo-maq', a: 'remo-manc', veces: 2, fechas: ['2026-12-01', '2026-12-08'] },
      { de: 'press', a: 'fondos', veces: 1, fechas: ['2026-12-10'] },
    ]);
  });

  it('sin cambios en la ventana no devuelve nada', () => {
    expect(cambiosHechos(logs, '2026-11-01', '2026-11-30')).toEqual([]);
    expect(cambiosHechos([sesion('2026-12-01', [{ exerciseId: 'press', cambioDe: 'press' }])], '2026-12-01', '2026-12-01')).toEqual([]);
  });
});
