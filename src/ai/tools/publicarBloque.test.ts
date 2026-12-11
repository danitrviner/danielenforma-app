import { describe, it, expect, vi } from 'vitest';
import type { AiProposal, Mesocycle, Workout, WorkoutAssignment } from '../../types';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { proposePublishBlock } from './propuestas';
import { aplicarPropuesta, type LectorAplicacion } from '../../autopiloto/aplicarPropuesta';
import { fechasDelMesociclo } from '../../utils/asignacionMesociclo';

/* El circuito de publicar un bloque, de punta a punta: lo que la tool PROMETE
   en el resumen tiene que ser exactamente lo que `aplicarPropuesta` escribe al
   aprobar. El 08-12-2026 no lo era: prometía «48 entrenos» de un bloque ya
   publicado en el que no se creaba ninguno. */

const EMAIL = 'ana@x.com';
const PERFIL = { userId: 'u_ana', email: EMAIL, displayName: 'Ana Ruiz', role: 'client' };
const MESO = { id: 'm1', athleteId: EMAIL, number: 1, weeks: 4, startDate: '2026-12-07', objective: 'Hipertrofia', daysPerWeek: 2, groups: {} } as unknown as Mesocycle;
const SESIONES: Workout[] = [0, 1].map(i => ({ id: `w${i}`, ownerId: 'coach', name: `Día ${i + 1}`, mesocycleId: 'm1', dayIndex: i, exercises: [] }));
const TODAS = fechasDelMesociclo(MESO, 2).map((f, n): WorkoutAssignment => ({ id: `a${n}`, workoutId: SESIONES[f.dayIdx].id, athleteId: EMAIL, mesocycleId: 'm1', date: f.date, status: 'pending' }));

function montar(asignadas: WorkoutAssignment[], sesiones = SESIONES) {
  const creadas: Omit<AiProposal, 'id'>[] = [];
  const fuente = {
    getUserProfileByEmail: async () => PERFIL,
    getAllUserProfiles: async () => [PERFIL],
    getMesocycles: async () => [MESO],
    getWorkouts: async () => sesiones,
    getWorkoutAssignments: async () => asignadas,
    createAiProposal: vi.fn(async (d: Omit<AiProposal, 'id'>) => { creadas.push(d); return { ...d, id: 'p1' }; }),
    appendDossierFacts: async () => ({}),
    isLocalBypassActive: () => false,
    coachActual: () => ({ uid: 'coach', email: 'c@x.com' }),
  };
  usarFuenteDeDatos(fuente as unknown as FuenteDeDatos);
  const lector = {
    perfil: async () => PERFIL, rutinas: async () => sesiones, mesociclos: async () => [MESO], asignaciones: async () => asignadas,
  } as unknown as LectorAplicacion;
  return { creadas, lector };
}
const aprobar = (p: Omit<AiProposal, 'id'>, lector: LectorAplicacion) =>
  aplicarPropuesta({ ...p, id: 'p1' } as AiProposal, lector, { coachUid: 'coach', ahora: '2026-12-08T10:00:00.000Z' });

describe('propose_publish_block → aprobar', () => {
  it('un bloque sin publicar: el resumen cuenta lo mismo que se crea al aprobar', async () => {
    const { creadas, lector } = montar([]);
    const r = JSON.parse(await proposePublishBlock(EMAIL, undefined, 'porque sí', 'chat'));
    expect(r).toMatchObject({ proposalCreated: true, entrenosNuevos: 8, yaEstaban: 0 });
    expect(r.aviso).toBeUndefined();
    expect(creadas[0].summary).toContain('8 entrenos nuevos (2026-12-07 → ');
    const d = await aprobar(creadas[0], lector);
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(d.operaciones).toHaveLength(8);
      expect(d.operaciones.every(o => o.tipo === 'crearAsignacion' && o.asignacion.athleteId === EMAIL && o.asignacion.status === 'pending')).toBe(true);
    }
  });

  it('a medio publicar: propone solo lo que falta y avisa de que puede reponer lo quitado a mano', async () => {
    const { creadas, lector } = montar(TODAS.slice(0, 5));
    const r = JSON.parse(await proposePublishBlock(EMAIL, 'm1', '', 'chat'));
    expect(r).toMatchObject({ entrenosNuevos: 3, yaEstaban: 5 });
    expect(r.aviso).toContain('quitó o movió');
    expect(r.fechasNuevas).toEqual(TODAS.slice(5).map(a => a.date));
    const d = await aprobar(creadas[0], lector);
    expect(d.ok && d.operaciones.length).toBe(3);
  });

  it('ya publicado entero: no crea una propuesta que no haría nada', async () => {
    const { creadas } = montar(TODAS);
    const r = JSON.parse(await proposePublishBlock(EMAIL, 'm1', '', 'chat'));
    expect(r).toMatchObject({ proposalCreated: false, yaPublicado: true, entrenosEnElCalendario: 8 });
    expect(creadas).toHaveLength(0);
  });

  it('sin sesiones: la propuesta existe pero no se puede aplicar hasta aprobar las sesiones', async () => {
    const { creadas, lector } = montar([], []);
    const r = JSON.parse(await proposePublishBlock(EMAIL, 'm1', '', 'chat'));
    expect(r).toMatchObject({ proposalCreated: true, sesionesExistentes: 0 });
    expect(await aprobar(creadas[0], lector)).toEqual({ ok: false, motivo: expect.stringMatching(/todavía no tiene sesiones/) });
  });

  it('un mesociclo de otro atleta no se publica', async () => {
    const { creadas } = montar([]);
    const r = JSON.parse(await proposePublishBlock(EMAIL, 'ajeno', '', 'chat'));
    expect(r.valid).toBe(false);
    expect(creadas).toHaveLength(0);
  });
});
