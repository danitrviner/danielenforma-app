import { describe, it, expect } from 'vitest';
import { getResumenTecnico, proposeResumenTecnico } from './resumenTecnico';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { hoyIsoLocal } from '../../utils/trainingWeek';
import { notaConClaves } from '../../utils/resumenTecnico';
import type { AiProposal, ExercisePersonalNote, ResumenTecnicoProposalPayload } from '../../types';

const EMAIL = 'ana@x.com';
const HOY = hoyIsoLocal();
const guardada = (claves: string[]): ExercisePersonalNote => ({ id: `ex1_${EMAIL}`, ...notaConClaves('ex1', EMAIL, claves, HOY, 'AHORA') });

let creadas: Omit<AiProposal, 'id'>[] = [];
function fuente(notas: ExercisePersonalNote[] = []): void {
  creadas = [];
  usarFuenteDeDatos({
    getExerciseNotesForAthlete: async () => notas,
    getExercises: async () => [{ id: 'ex1', name: 'Press banca' }, { id: 'ex2', name: 'Sentadilla' }],
    getUserProfileByEmail: async () => ({ userId: 'u1', email: EMAIL, displayName: 'Ana' }),
    getAllUserProfiles: async () => [{ userId: 'u1', email: EMAIL, displayName: 'Ana' }],
    getWorkoutAssignments: async () => [{ id: 'a1', workoutId: 'w1', athleteId: EMAIL, date: HOY, status: 'pending' }],
    getWorkouts: async () => [{ id: 'w1', name: 'Torso', exercises: [{ exerciseId: 'ex1', order: 0, sets: 3, reps: '8' }] }],
    createAiProposal: async (d: Omit<AiProposal, 'id'>) => { creadas.push(d); return { ...d, id: 'prop1' }; },
    isLocalBypassActive: () => false,
  } as unknown as FuenteDeDatos);
}
const leer = (s: string) => JSON.parse(s) as Record<string, unknown>;

describe('get_resumen_tecnico', () => {
  it('devuelve lo que tiene y los ejercicios de ahora', async () => {
    fuente([guardada(['Codo a la cadera'])]);
    const r = leer(await getResumenTecnico(EMAIL));
    expect(r.resumenes).toEqual([{ exercise_id: 'ex1', ejercicio: 'Press banca', claves: ['Codo a la cadera'], revision: HOY }]);
    expect(r.ejercicios_de_ahora).toEqual([{ exercise_id: 'ex1', ejercicio: 'Press banca', dia: 'Torso' }]);
  });
});

describe('propose_resumen_tecnico', () => {
  it('crea la propuesta con las claves limpias', async () => {
    fuente();
    const r = leer(await proposeResumenTecnico(EMAIL, { exercise_id: 'ex1', claves: ['  Codo a   la cadera ', 'No bloquees arriba'] }, 'del clip', 'c1'));
    expect(r.proposalCreated).toBe(true);
    expect(creadas[0]).toMatchObject({ kind: 'resumenTecnico', athleteId: EMAIL, summary: 'Press banca: 2 correcciones técnicas' });
    expect(creadas[0].payload as ResumenTecnicoProposalPayload).toEqual({
      exerciseId: 'ex1', exerciseName: 'Press banca', claves: ['Codo a la cadera', 'No bloquees arriba'], fechaRevision: HOY,
    });
    expect(r.avisos).toBeUndefined();
  });

  it('guarda el tramo del clip y rechaza uno mal dado', async () => {
    fuente();
    await proposeResumenTecnico(EMAIL, { exercise_id: 'ex1', claves: ['Uno'], clip: { video_id: 'v1', start: 570.4, end: 618.2 } }, '', 'c1');
    expect((creadas[0].payload as ResumenTecnicoProposalPayload).clip).toEqual({ videoId: 'v1', start: 570, end: 619 });
    expect(leer(await proposeResumenTecnico(EMAIL, { exercise_id: 'ex1', claves: ['Dos'], clip: { video_id: 'v1', start: 50, end: 10 } }, '', 'c1')).valid).toBe(false);
  });

  it('avisa si no lo entrena ahora y si sustituye a las que tenía', async () => {
    fuente([{ ...guardada(['Vieja']), exerciseId: 'ex2' }]);
    const r = leer(await proposeResumenTecnico(EMAIL, { exercise_id: 'ex2', claves: ['Nueva'] }, '', 'c1'));
    expect((r.avisos as string[]).length).toBe(2);
    expect(r.cambios).toEqual(['Quita: Vieja', 'Nueva: Nueva']);
  });

  it('rechaza lo que no vale y no crea nada', async () => {
    fuente([guardada(['Igual'])]);
    for (const mala of [
      { exercise_id: 'nope', claves: ['x'] }, { exercise_id: 'ex1' }, { exercise_id: 'ex1', claves: ['x'.repeat(91)] },
      { exercise_id: 'ex1', claves: ['Uno', 'uno'] }, { exercise_id: 'ex1', claves: ['según el asistente'] },
      { exercise_id: 'ex1', claves: Array.from({ length: 13 }, (_, i) => `c${i}`) }, { exercise_id: 'ex1', claves: ['Igual'] },
      { exercise_id: 'ex2', claves: [] }, { exercise_id: 'ex1', claves: ['x'], fecha_revision: '2999-01-01' },
    ]) {
      expect(leer(await proposeResumenTecnico(EMAIL, mala, '', 'c1')).valid, JSON.stringify(mala).slice(0, 60)).toBe(false);
    }
    expect(creadas).toEqual([]);
  });

  it('lista vacía = quitar el resumen que tenía', async () => {
    fuente([guardada(['Vieja'])]);
    const r = leer(await proposeResumenTecnico(EMAIL, { exercise_id: 'ex1', claves: [] }, '', 'c1'));
    expect(r.proposalCreated).toBe(true);
    expect(creadas[0].summary).toBe('Press banca: quitar el resumen técnico');
  });
});
