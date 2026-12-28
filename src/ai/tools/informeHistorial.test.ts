import { describe, expect, it } from 'vitest';
import type { Exercise, Mesocycle, WorkoutLog } from '../../types';
import { mediasMensuales, mesociclosDelHistorial, progresionPorEjercicio, seriesPorGrupoYSemana } from './informeHistorial';

const exercises = [
  { id: 'banca', name: 'Press banca', muscleGroup: 'Pecho' },
  { id: 'remo', name: 'Remo', muscleGroup: 'Espalda' },
] as unknown as Exercise[];

let n = 0;
const log = (date: string, entries: Record<string, [number, number][]>, extra: Partial<WorkoutLog> = {}): WorkoutLog => ({
  id: `l${n++}`, athleteId: 'a@b.c', workoutId: 'w', assignmentId: 'as', date, completedAt: date,
  entries: Object.entries(entries).map(([exerciseId, sets]) => ({ exerciseId, sets: sets.map(([weight, repsDone]) => ({ weight, repsDone, rir: 2 })) })),
  ...extra,
} as WorkoutLog);

describe('informe de historial', () => {
  it('cuenta las series por grupo en la semana que empieza en lunes', () => {
    const r = seriesPorGrupoYSemana([
      log('2026-12-07', { banca: [[80, 8], [80, 8], [80, 7]] }),          // lunes
      log('2026-12-10', { banca: [[80, 8]], remo: [[60, 10], [60, 10]] }), // jueves, misma semana
      log('2026-12-14', { remo: [[62, 10]] }),
    ], exercises);
    expect(r).toEqual([
      { semana: '2026-12-07', sesiones: 2, series: { Pecho: 4, Espalda: 2 } },
      { semana: '2026-12-14', sesiones: 1, series: { Espalda: 1 } },
    ]);
  });

  it('compara la mejor serie de la primera sesión con la de la última, sin las de fuera', () => {
    const r = progresionPorEjercicio([
      log('2026-12-14', { banca: [[85, 8]] }),
      log('2026-12-07', { banca: [[80, 8], [80, 6]] }),
      log('2026-12-21', { banca: [[120, 8]] }, { fuera: true }),
    ], exercises);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ejercicio: 'Press banca', grupo: 'Pecho', sesiones: 2, primera: { fecha: '2026-12-07', kg: 80, reps: 8 }, ultima: { fecha: '2026-12-14', kg: 85 } });
    expect(r[0].cambioPct).toBeGreaterThan(0);
  });

  it('ordena los mesociclos, les pone estado y marca los que se solapan', () => {
    const meso = (id: string, number: number, startDate: string, weeks: number) => ({ id, number, startDate, weeks, objective: '', groups: {} }) as unknown as Mesocycle;
    const r = mesociclosDelHistorial(
      [meso('m3', 3, '2026-12-14', 4), meso('m1', 1, '2026-09-07', 4), meso('m2', 2, '2026-12-07', 4)],
      [log('2026-12-15', { banca: [[80, 8]] }, { mesocycleId: 'm3' })], '2026-12-20');
    expect(r.map(m => [m.numero, m.estado, m.seSolapaCon, m.sesionesRegistradas])).toEqual([
      [1, 'terminado', [], 0], [2, 'en curso', [3], 0], [3, 'en curso', [2], 1],
    ]);
  });

  it('saca la media de lo comido por mes, solo con los días registrados', () => {
    expect(mediasMensuales([
      { fecha: '2026-11-30', comido: { kcal: 2000, p: 150, hc: 200, g: 60 } },
      { fecha: '2026-12-01', comido: { kcal: 2400, p: 160, hc: 260, g: 70 } },
      { fecha: '2026-12-02', comido: { kcal: 2600, p: 180, hc: 300, g: 80 } },
    ])).toEqual([
      { mes: '2026-11', dias: 1, kcal: 2000, proteina_g: 150, hidratos_g: 200, grasa_g: 60 },
      { mes: '2026-12', dias: 2, kcal: 2500, proteina_g: 170, hidratos_g: 280, grasa_g: 75 },
    ]);
  });
});
