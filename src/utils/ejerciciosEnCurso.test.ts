import { describe, it, expect } from 'vitest';
import { ejerciciosEnCurso } from './ejerciciosEnCurso';

describe('ejerciciosEnCurso', () => {
  const rutinas = [
    { id: 'w1', name: 'Torso', exercises: [{ exerciseId: 'press' }, { exerciseId: 'remo' }] },
    { id: 'w2', name: 'Pierna', exercises: [{ exerciseId: 'sent' }, { exerciseId: 'press' }] },
    { id: 'w3', name: 'Vieja', exercises: [{ exerciseId: 'curl' }] },
  ];
  const ejercicios = [{ id: 'press', name: 'Press banca' }, { id: 'remo', name: 'Remo' }, { id: 'sent', name: 'Sentadilla' }];

  it('solo las rutinas de ±14 días, sin repetir ejercicio', () => {
    const r = ejerciciosEnCurso([
      { workoutId: 'w1', date: '2026-12-10' }, { workoutId: 'w2', date: '2026-12-20' }, { workoutId: 'w3', date: '2026-10-01' },
    ], rutinas, ejercicios, '2026-12-15');
    expect(r).toEqual([
      { exerciseId: 'press', nombre: 'Press banca', dia: 'Torso' },
      { exerciseId: 'remo', nombre: 'Remo', dia: 'Torso' },
      { exerciseId: 'sent', nombre: 'Sentadilla', dia: 'Pierna' },
    ]);
  });

  it('sin asignaciones, nada', () => {
    expect(ejerciciosEnCurso([], rutinas, ejercicios, '2026-12-15')).toEqual([]);
  });
});
