import type { Exercise, Workout, WorkoutAssignment, WorkoutEntryLog, WorkoutExercise, WorkoutLog, WorkoutSetLog } from '../../../types';
import { EMAIL, HOY, dia } from './atleta';

/* El entreno del atleta de ejemplo. La sesión de hoy lleva, a propósito, una
   técnica distinta en cada ejercicio (la misma «Sesión tutorial» de los vídeos
   del 30-10): es la única forma de enseñarlas todas en un solo recorrido. */

const ej = (id: string, name: string, muscleGroup: string): Exercise =>
  ({ id, ownerId: 'coach', name, primaryFocus: '', muscleGroup, type: 'fuerza' }) as Exercise;

export const EJERCICIOS: Exercise[] = [
  ej('pz_press', 'Press banca', 'pecho'),
  ej('pz_hack', 'Sentadilla hack', 'cuadriceps'),
  ej('pz_jalon', 'Jalón al pecho', 'dorsal'),
  ej('pz_laterales', 'Elevaciones laterales con mancuernas', 'deltoide_lat'),
  ej('pz_femoral', 'Curl femoral tumbado', 'isquios'),
  ej('pz_triceps', 'Extensión de tríceps en polea con cuerda', 'triceps'),
  ej('pz_remo', 'Remo en polea baja', 'dorsal'),
  ej('pz_prensa', 'Prensa inclinada', 'cuadriceps'),
  ej('pz_rumano', 'Peso muerto rumano', 'isquios'),
  ej('pz_curl', 'Curl de bíceps en polea', 'biceps'),
];

const conOrden = (lista: Omit<WorkoutExercise, 'order'>[]): WorkoutExercise[] =>
  lista.map((e, order) => ({ ...e, order }) as WorkoutExercise);

/** La sesión de hoy: una técnica por ejercicio. */
export const SESION_HOY: Workout = {
  id: 'pz_w_hoy', ownerId: 'coach', name: 'Torso · Sesión de ejemplo',
  exercises: conOrden([
    {
      exerciseId: 'pz_press', muscleGroup: 'pecho', sets: 3, reps: '6-8 / 10-12', rir: 1, restSeconds: 180,
      setGroups: [
        { label: 'Top set', sets: 1, reps: '6-8', rir: 1 },
        { label: 'Back-off', sets: 2, reps: '10-12', rir: 2 },
      ],
      warmupMode: 'auto', recordVideoSet: 1,
      notes: 'Escápulas atrás y abajo durante todo el recorrido. Baja en 2 segundos y toca el pecho sin rebotar.',
    },
    {
      exerciseId: 'pz_hack', muscleGroup: 'cuadriceps', sets: 3, reps: '8-10', rir: 2, restSeconds: 150,
      warmupMode: 'manual',
      manualWarmupSets: [{ weight: 40, reps: 10 }, { weight: 60, reps: 6 }, { weight: 70, reps: 3 }],
    },
    {
      exerciseId: 'pz_jalon', muscleGroup: 'dorsal', sets: 3, reps: '10-12', rir: 1, restSeconds: 120,
      technique: 'dropset',
      tecnicaAjustes: { series: 'ultima', dropset: { bajadas: 2, pctBajada: 25, hastaFallo: true } },
    },
    {
      exerciseId: 'pz_laterales', muscleGroup: 'deltoide_lat', sets: 2, reps: '12-15', rir: 1, restSeconds: 90,
      technique: 'myoreps',
      tecnicaAjustes: { series: 'ultima', myoreps: { repsActivacion: '12-15', miniSeries: '3-5', repsMini: '3-5', descansoSeg: 20 } },
    },
    {
      exerciseId: 'pz_femoral', muscleGroup: 'isquios', sets: 3, reps: '10-12', rir: 1, restSeconds: 90,
      technique: 'fallo', tecnicaAjustes: { series: 'ultima' },
    },
    {
      exerciseId: 'pz_triceps', muscleGroup: 'triceps', sets: 2, reps: '12-15', rir: 1, restSeconds: 75,
      technique: 'amrap', tecnicaAjustes: { series: 'ultima' },
    },
  ] as Omit<WorkoutExercise, 'order'>[]),
} as Workout;

const sencilla = (id: string, name: string, ejercicios: [string, string, number, string][]): Workout => ({
  id, ownerId: 'coach', name,
  exercises: conOrden(ejercicios.map(([exerciseId, muscleGroup, sets, reps]) =>
    ({ exerciseId, muscleGroup, sets, reps, rir: 2, restSeconds: 120 }) as Omit<WorkoutExercise, 'order'>)),
}) as Workout;

export const SESION_PIERNA = sencilla('pz_w_pierna', 'Pierna A', [
  ['pz_hack', 'cuadriceps', 3, '8-10'], ['pz_rumano', 'isquios', 3, '8-10'],
  ['pz_prensa', 'cuadriceps', 3, '10-12'], ['pz_femoral', 'isquios', 3, '10-12'],
]);
export const SESION_TORSO_B = sencilla('pz_w_torso_b', 'Torso B', [
  ['pz_remo', 'dorsal', 3, '8-10'], ['pz_press', 'pecho', 3, '8-10'],
  ['pz_laterales', 'deltoide_lat', 3, '12-15'], ['pz_curl', 'biceps', 3, '10-12'], ['pz_triceps', 'triceps', 3, '10-12'],
]);
export const SESION_PIERNA_B = sencilla('pz_w_pierna_b', 'Pierna B', [
  ['pz_prensa', 'cuadriceps', 4, '10-12'], ['pz_rumano', 'isquios', 3, '8-10'], ['pz_femoral', 'isquios', 3, '12-15'],
]);

export const SESIONES: Workout[] = [SESION_HOY, SESION_PIERNA, SESION_TORSO_B, SESION_PIERNA_B];

const asignacion = (id: string, workoutId: string, n: number, status: WorkoutAssignment['status'], note?: string): WorkoutAssignment =>
  ({ id, workoutId, athleteId: EMAIL, date: dia(n), status, ...(note ? { note } : {}) });

/** Orden cronológico. La de hoy lleva nota del día; la de antes de ayer se perdió. */
export const ASIGNACIONES: WorkoutAssignment[] = [
  asignacion('pz_a_ant', SESION_HOY.id, -7, 'completed'),
  asignacion('pz_a_1', SESION_PIERNA.id, -2, 'completed'),
  asignacion('pz_a_hoy', SESION_HOY.id, 0, 'pending',
    'Hoy toca la sesión completa: fíjate en las insignias de cada ejercicio, te dicen qué técnica lleva y en qué serie.'),
  asignacion('pz_a_3', SESION_PIERNA_B.id, 1, 'pending'),
  asignacion('pz_a_4', SESION_TORSO_B.id, 3, 'pending'),
];
export const ASIGNACION_HOY = ASIGNACIONES[2];

type Fila = [number, number, number, boolean?];
const series = (filas: Fila[]): WorkoutSetLog[] =>
  filas.map(([weight, repsDone, rir, alFallo]) => ({ weight, repsDone, rir, ...(alFallo ? { alFallo: true } : {}) }));
const segmentos = (tras: number, filas: [number, number][]): WorkoutSetLog[] =>
  filas.map(([weight, repsDone]) => ({ weight, repsDone, rir: 0, segmento: true, segmentoDe: tras }));

/** Lo que Marcos hizo en esta misma sesión hace una semana. */
export const VEZ_ANTERIOR: WorkoutEntryLog[] = [
  { exerciseId: 'pz_press', sets: series([[85, 7, 1], [70, 11, 2], [70, 10, 2]]) },
  {
    exerciseId: 'pz_hack', sets: series([[80, 9, 2], [80, 9, 2], [80, 8, 2]]),
    note: 'Me molestó un poco la rodilla izquierda en la última serie al bajar.',
    noteCoachSeen: true,
    noteReply: { text: 'Baja un pelín más despacio y pon los pies un dedo más arriba en la plataforma. Si sigue molestando, me lo dices en la revisión.', at: `${dia(-6)}T09:30:00.000Z` },
  },
  { exerciseId: 'pz_jalon', sets: [...series([[55, 12, 1], [55, 11, 1], [55, 10, 0]]), ...segmentos(3, [[42.5, 8], [32.5, 7]])] },
  { exerciseId: 'pz_laterales', sets: [...series([[9, 15, 1], [9, 14, 1]]), ...segmentos(2, [[9, 5], [9, 4], [9, 3]])] },
  { exerciseId: 'pz_femoral', sets: series([[30, 12, 1], [30, 11, 1], [30, 10, 0, true]]) },
  { exerciseId: 'pz_triceps', sets: series([[25, 15, 1], [25, 18, 0]]) },
] as WorkoutEntryLog[];

export const REGISTROS: WorkoutLog[] = [
  {
    id: 'pz_l_ant', athleteId: EMAIL, workoutId: SESION_HOY.id, assignmentId: 'pz_a_ant', date: dia(-7),
    startedAt: `${dia(-7)}T18:02:00.000Z`, completedAt: `${dia(-7)}T19:11:00.000Z`, duracionSeg: 69 * 60,
    entries: VEZ_ANTERIOR,
  },
  {
    id: 'pz_l_1', athleteId: EMAIL, workoutId: SESION_PIERNA.id, assignmentId: 'pz_a_1', date: dia(-2),
    startedAt: `${dia(-2)}T18:10:00.000Z`, completedAt: `${dia(-2)}T19:05:00.000Z`, duracionSeg: 55 * 60,
    entries: [
      { exerciseId: 'pz_hack', sets: series([[82.5, 9, 2], [82.5, 9, 2], [82.5, 8, 2]]) },
      { exerciseId: 'pz_rumano', sets: series([[90, 10, 2], [90, 9, 2], [90, 9, 2]]) },
      { exerciseId: 'pz_prensa', sets: series([[160, 12, 2], [160, 11, 2], [160, 10, 1]]) },
      { exerciseId: 'pz_femoral', sets: series([[30, 12, 2], [30, 12, 1], [30, 11, 1]]) },
    ],
  },
] as WorkoutLog[];

export { HOY };
