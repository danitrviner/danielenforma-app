import { describe, it, expect } from 'vitest';
import type { Exercise, WorkoutExercise, WorkoutLog } from '../types';
import {
  AVISO_CAMBIOS, cambiarEjercicio, cambiosRepetidos, detalleDelSustituto, entradaDelPautado,
  reaplicarCambios, sustitutoOfrecido,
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
  technique: 'dropset', sustituto: 'remo-manc', recordVideoSet: 'all',
};

describe('cambiarEjercicio', () => {
  it('conserva la pauta entera y solo cambia el ejercicio (y su grupo)', () => {
    const r = cambiarEjercicio({ ...remo, muscleGroup: 'trapecio' }, ejercicios[1]);
    expect(r).toMatchObject({ exerciseId: 'remo-manc', muscleGroup: 'dorsal', order: 2, sets: 4, reps: '8-10', rir: 2, restSeconds: 120, technique: 'dropset' });
    // El sustituto no se encadena: el cambiado no ofrece otro.
    expect(r.sustituto).toBeUndefined();
  });
});

describe('sustitutoOfrecido', () => {
  it('solo si existe en el catálogo y no es el mismo ejercicio', () => {
    expect(sustitutoOfrecido(remo, ejercicios)?.id).toBe('remo-manc');
    expect(sustitutoOfrecido({ ...remo, sustituto: 'no-existe' }, ejercicios)).toBeUndefined();
    expect(sustitutoOfrecido({ ...remo, sustituto: 'remo-maq' }, ejercicios)).toBeUndefined();
    expect(sustitutoOfrecido({ ...remo, sustituto: undefined }, ejercicios)).toBeUndefined();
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
  it('descarta un cambio que ya no encaja (el coach cambió el sustituto)', () => {
    const r = reaplicarCambios([press, { ...remo, sustituto: 'press' }], [null, { de: 'remo-maq', a: 'remo-manc' }], ejercicios);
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
    expect(r[1].sustituto).toBeUndefined();
  });
});

describe('el sustituto en el mesociclo', () => {
  it('se cae si una semana cambia el ejercicio', () => {
    const conCambio: WorkoutExercise = { ...remo, weeklyProgression: [{ atWeek: 3, cambios: { exerciseId: 'press' } }] };
    expect(resolverEjercicioDelMeso(conCambio, {}, 2).sustituto).toBe('remo-manc');
    expect(resolverEjercicioDelMeso(conCambio, {}, 3).sustituto).toBeUndefined();
  });
});
