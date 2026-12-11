import { describe, it, expect } from 'vitest';
import type { Mesocycle, Workout } from '../types';
import { sesionesDeMesociclo, offsetsDelMesociclo, fechasDelMesociclo, cicloDiasDeMeso, asignacionesQueFaltan } from './asignacionMesociclo';

function w(id: string, name: string, mesocycleId?: string, dayIndex?: number): Workout {
  return { id, ownerId: 'coach', name, exercises: [], mesocycleId, dayIndex };
}

const MESO_BASE: Mesocycle = {
  id: 'm1',
  athleteId: 'atleta@enforma.com',
  number: 2,
  weeks: 4,
  startDate: '2026-09-07', // lunes
  objective: 'Hipertrofia',
  daysPerWeek: 3,
  groups: {} as Mesocycle['groups'],
};

describe('sesionesDeMesociclo · el orden lo manda dayIndex', () => {
  it('ordena por dayIndex aunque Firestore las devuelva al revés', () => {
    const workouts = [
      w('c', 'Full body · Ander · Meso 2', 'm1', 2),
      w('a', 'Full body · Ander · Meso 2', 'm1', 0),
      w('b', 'Full body · Ander · Meso 2', 'm1', 1),
    ];
    expect(sesionesDeMesociclo(workouts, 'm1').map(x => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('tres sesiones con el MISMO nombre siguen siendo tres', () => {
    // El agrupado por nombre las fundía en una: un full body de 3 días perdía
    // dos sesiones enteras.
    const workouts = [
      w('a', 'Full body · Ander · Meso 2', 'm1', 0),
      w('b', 'Full body · Ander · Meso 2', 'm1', 1),
      w('c', 'Full body · Ander · Meso 2', 'm1', 2),
    ];
    expect(sesionesDeMesociclo(workouts, 'm1')).toHaveLength(3);
  });

  it('ignora las rutinas de otros mesociclos y las de biblioteca', () => {
    const workouts = [
      w('a', 'Torso', 'm1', 0),
      w('x', 'Otro meso', 'm2', 0),
      w('lib', 'Rutina suelta'),
    ];
    expect(sesionesDeMesociclo(workouts, 'm1').map(x => x.id)).toEqual(['a']);
  });

  it('las rutinas antiguas sin dayIndex conservan el orden de lectura', () => {
    const workouts = [w('a', 'Día 1 – Meso #2', 'm1'), w('b', 'Día 2 – Meso #2', 'm1')];
    expect(sesionesDeMesociclo(workouts, 'm1').map(x => x.id)).toEqual(['a', 'b']);
  });
});

describe('offsetsDelMesociclo', () => {
  it('un calendario a mano manda, y se devuelve ordenado', () => {
    // El coach pulsa los días en cualquier orden; la sesión 1 tiene que ser
    // la que cae antes, no la primera que tocó.
    const meso = { ...MESO_BASE, customOffsets: [4, 0, 2] };
    expect(offsetsDelMesociclo(meso)).toEqual([0, 2, 4]);
  });

  it('un calendario a mano que ya no cuadra con las sesiones se ignora', () => {
    // Se cae al automático — que para una semana de 4 sesiones es L, M, J, V.
    const meso = { ...MESO_BASE, daysPerWeek: 4, customOffsets: [0, 2, 4] };
    expect(offsetsDelMesociclo(meso)).toEqual([0, 1, 3, 4]);
  });
});

describe('cicloDiasDeMeso · el reparto manda sobre un cycleDays desincronizado', () => {
  it('sin reparto ni cycleDays, la vuelta es la semana', () => {
    expect(cicloDiasDeMeso({ daysPerWeek: 3 })).toBe(7);
  });

  it('sin reparto, un cycleDays rotativo legítimo se respeta', () => {
    expect(cicloDiasDeMeso({ daysPerWeek: 3, cycleDays: 5 })).toBe(5);
  });

  it('con un reparto semanal de la lista, un cycleDays que quedó en 6 NO lo convierte en rotativo', () => {
    // Es el bug real: elegir el split de 6 días dejó `cycleDays: 6`, y al tocar
    // el calendario el split se limpió a medias. La vuelta tiene que seguir
    // durando 7 días (6 sesiones + 1 descanso), no 6.
    expect(cicloDiasDeMeso({
      daysPerWeek: 6,
      cycleDays: 6,
      splitId: '6-empujes-tiron-pierna-hombro-x2',
    })).toBe(7);
  });

  it('un splitId que ya no existe cae al cálculo de siempre', () => {
    expect(cicloDiasDeMeso({ daysPerWeek: 6, cycleDays: 6, splitId: 'inventado' })).toBe(6);
  });
});

describe('fechasDelMesociclo · no se desplaza por el calendario con un split semanal', () => {
  it('6 sesiones lunes-sábado con cycleDays:6 obsoleto: la vuelta 2 empieza el lunes siguiente', () => {
    const meso: Mesocycle = {
      ...MESO_BASE,
      weeks: 2,
      daysPerWeek: 6,
      cycleDays: 6,
      splitId: '6-empujes-tiron-pierna-hombro-x2',
      customOffsets: [0, 1, 2, 3, 4, 5],
    };
    const fechas = fechasDelMesociclo(meso, 6);
    // Vuelta 1: lun 7 → sáb 12. Vuelta 2 arranca el lun 14, no el dom 13.
    expect(fechas.slice(0, 6).map(f => f.date)).toEqual([
      '2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11', '2026-09-12',
    ]);
    expect(fechas[6].date).toBe('2026-09-14');
    // Ningún entreno cae en domingo.
    expect(fechas.some(f => new Date(f.date + 'T00:00:00').getDay() === 0)).toBe(false);
  });
});

describe('fechasDelMesociclo', () => {
  it('la sesión 1 cae siempre antes que la 2 dentro de la misma vuelta', () => {
    const meso = { ...MESO_BASE, weeks: 1, customOffsets: [0, 2, 4] };
    const fechas = fechasDelMesociclo(meso, 3);
    expect(fechas.map(f => f.date)).toEqual(['2026-09-07', '2026-09-09', '2026-09-11']);
  });

  it('empezando en lunes, un L-X-V cae en lunes, miércoles y viernes', () => {
    const meso = { ...MESO_BASE, weeks: 1, customOffsets: [0, 2, 4] };
    const dias = fechasDelMesociclo(meso, 3).map(f => new Date(f.date + 'T00:00:00').getDay());
    expect(dias).toEqual([1, 3, 5]);
  });

  it('repite el microciclo una vez por vuelta', () => {
    const meso = { ...MESO_BASE, weeks: 4, customOffsets: [0, 2, 4] };
    const fechas = fechasDelMesociclo(meso, 3);
    expect(fechas).toHaveLength(12);
    expect(fechas[3].date).toBe('2026-09-14'); // el lunes siguiente
  });

  it('manda el número de sesiones REALES, no daysPerWeek', () => {
    // El coach subió a 4 sesiones pero solo hay 3 rutinas generadas: asignar
    // una cuarta fecha dejaría un hueco apuntando a nada.
    const meso = { ...MESO_BASE, weeks: 1, daysPerWeek: 4 };
    expect(fechasDelMesociclo(meso, 3)).toHaveLength(3);
  });
});

describe('asignacionesQueFaltan · lo que publicar crearía ahora', () => {
  const sesiones = [w('a', 'A', 'm1', 0), w('b', 'B', 'm1', 1), w('c', 'C', 'm1', 2)];
  const todas = fechasDelMesociclo(MESO_BASE, 3);

  it('sin nada publicado faltan todas: una por sesión y vuelta', () => {
    const faltan = asignacionesQueFaltan(MESO_BASE, sesiones, []);
    expect(faltan).toHaveLength(todas.length);
    expect(faltan[0]).toMatchObject({ workoutId: 'a', date: '2026-09-07', vuelta: 1 });
  });

  it('con todo publicado no falta ninguna', () => {
    const ya = todas.map(f => ({ workoutId: sesiones[f.dayIdx].id, date: f.date, mesocycleId: 'm1' }));
    expect(asignacionesQueFaltan(MESO_BASE, sesiones, ya)).toEqual([]);
  });

  it('solo cuentan como ocupadas las de ESTE bloque, misma sesión y misma fecha', () => {
    const ya = [
      { workoutId: 'a', date: '2026-09-07', mesocycleId: 'm1' },
      { workoutId: 'b', date: todas[1].date, mesocycleId: 'otro' },
      { workoutId: 'c', date: '2026-09-08', mesocycleId: 'm1' }, // movida a mano: su fecha original sigue libre
    ];
    const faltan = asignacionesQueFaltan(MESO_BASE, sesiones, ya);
    expect(faltan).toHaveLength(todas.length - 1);
    expect(faltan.some(f => f.workoutId === 'a' && f.date === '2026-09-07')).toBe(false);
  });
});
