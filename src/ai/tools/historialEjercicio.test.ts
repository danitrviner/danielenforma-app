import { describe, it, expect } from 'vitest';
import { buscarEjercicios, sesionesDeEjercicios } from './historialEjercicio';
import type { WorkoutLog } from '../../types';

const catalogo = [
  { id: 'dom', name: 'Dominadas' },
  { id: 'domL', name: 'Dominadas lastradas' },
  { id: 'jal', name: 'Jalón al pecho' },
];

const log = (date: string, entries: WorkoutLog['entries']): WorkoutLog =>
  ({ id: date, athleteId: 'a@b.c', workoutId: 'w', assignmentId: 'x', date, completedAt: `${date}T10:00:00Z`, entries });
const s = (weight: number, repsDone: number, extra = {}) => ({ weight, repsDone, rir: 2, ...extra });

describe('buscarEjercicios', () => {
  it('el nombre exacto gana, sin caja ni acentos', () => {
    expect(buscarEjercicios(catalogo, '  DOMINADAS ').map(e => e.id)).toEqual(['dom']);
    expect(buscarEjercicios(catalogo, 'jalon al pecho').map(e => e.id)).toEqual(['jal']);
  });
  it('si no hay exacto, los que contienen todas las palabras', () => {
    expect(buscarEjercicios(catalogo, 'lastradas').map(e => e.id)).toEqual(['domL']);
    expect(buscarEjercicios(catalogo, 'sentadilla')).toEqual([]);
  });
});

describe('sesionesDeEjercicios', () => {
  const nombres = new Map(catalogo.map(e => [e.id, e.name]));
  const logs = [
    log('2026-12-01', [{ exerciseId: 'dom', sets: [s(0, 8), s(0, 7, { alFallo: true })] }]),
    log('2026-12-08', [
      { exerciseId: 'dom', sets: [s(5, 6), s(5, 6), s(0, 4, { segmento: true, segmentoDe: 2 })], note: 'Mejor agarre' },
      { exerciseId: 'jal', sets: [s(60, 10)] },
    ]),
    log('2026-12-15', [{ exerciseId: 'jal', cambioDe: 'dom', sets: [s(55, 12)] }]),
  ];

  it('sesión a sesión, la más reciente primero, con series, segmentos y nota', () => {
    const r = sesionesDeEjercicios(logs, new Set(['dom']), nombres);
    expect(r.map(x => x.fecha)).toEqual(['2026-12-15', '2026-12-08', '2026-12-01']);
    expect(r[1]).toMatchObject({
      ejercicio: 'Dominadas', series: [{ kg: 5, reps: 6, rir: 2 }, { kg: 5, reps: 6, rir: 2 }],
      segmentos: [{ kg: 0, reps: 4, trasLaSerie: 2 }], mejorSerie: { kg: 5, reps: 6 }, nota: 'Mejor agarre',
    });
    expect(r[2].series[1].rir).toBe('fallo');
    expect(r[0].cambiadoPor).toBe('Pautado Dominadas; hizo Jalón al pecho');
  });

  it('desde recorta por fecha', () => {
    expect(sesionesDeEjercicios(logs, new Set(['dom']), nombres, '2026-12-05').map(x => x.fecha)).toEqual(['2026-12-15', '2026-12-08']);
  });
});
