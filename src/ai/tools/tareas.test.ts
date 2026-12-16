import { describe, it, expect, beforeEach } from 'vitest';
import { getTareasAtleta, proposeTareasAtleta, validarTarea } from './tareas';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { hoyIsoLocal, addDays } from '../../utils/trainingWeek';
import type { AiProposal, TareasAtletaProposalPayload, TaskItem } from '../../types';

const EMAIL = 'ana@x.com';
const HOY = hoyIsoLocal();
const tarea = (t: Partial<TaskItem>): TaskItem => ({
  id: 't1', athleteId: EMAIL, type: 'manual', title: 'Mándame un vídeo de la sentadilla', status: 'pending',
  createdBy: 'coach', createdAt: `${HOY}T08:00:00.000Z`, ...t,
});

let creadas: Omit<AiProposal, 'id'>[] = [];
function fuente(tareas: TaskItem[]): void {
  creadas = [];
  usarFuenteDeDatos({
    getTasksForAthlete: async () => tareas,
    getExercises: async () => [{ id: 'ex1', name: 'Sentadilla' }],
    createAiProposal: async (d: Omit<AiProposal, 'id'>) => { creadas.push(d); return { ...d, id: 'prop1' }; },
    isLocalBypassActive: () => false,
  } as unknown as FuenteDeDatos);
}
const leer = (s: string) => JSON.parse(s) as Record<string, unknown>;

describe('validarTarea', () => {
  const sin = new Set<string>();
  it('limpia espacios y deja solo lo que viene', () => {
    const r = validarTarea({ titulo: '  Pésate   tres días ', veces: 3, fecha_tope: HOY }, 1, HOY, sin, sin);
    expect(r).toEqual({ tarea: { title: 'Pésate tres días', veces: 3, dueDate: HOY } });
  });
  it('«veces: 1» es una tarea normal', () => {
    expect(validarTarea({ titulo: 'Uno', veces: 1 }, 1, HOY, sin, sin)).toEqual({ tarea: { title: 'Uno' } });
  });
  it('rechaza lo que el atleta no debe leer o no se puede cumplir', () => {
    const malas = [
      { titulo: '' }, { titulo: 'x'.repeat(91) }, { titulo: 'Lo dice el asistente' }, { titulo: 'Uno', detalle: 'según la IA' },
      { titulo: 'Uno', fecha_tope: addDays(HOY, -1) }, { titulo: 'Uno', fecha_tope: 'mañana' }, { titulo: 'Uno', veces: 40 },
      { titulo: 'Uno', exercise_id: 'nope' }, { titulo: 'Uno', clip: { video_id: '', t: 3 } },
    ];
    for (const m of malas) expect('issues' in validarTarea(m, 1, HOY, new Set(['ex1']), sin), JSON.stringify(m)).toBe(true);
  });
  it('no deja pedir dos veces lo mismo, aunque cambien tildes o mayúsculas', () => {
    const r = validarTarea({ titulo: 'MANDAME un video de la sentadilla' }, 1, HOY, sin, new Set(['mandame un video de la sentadilla']));
    expect('issues' in r).toBe(true);
  });
});

describe('propose_tareas_atleta', () => {
  beforeEach(() => fuente([tarea({}), tarea({ id: 't2', title: 'Fotos de frente', status: 'done' }), tarea({ id: 't3', title: 'Aviso de la app', createdBy: 'system' })]));

  it('crea UNA propuesta con las nuevas y las que se dan por hechas', async () => {
    const r = leer(await proposeTareasAtleta(EMAIL, {
      tareas: [{ titulo: 'Pésate tres días esta semana', veces: 3 }, { titulo: 'Sube el tempo en el press', clip: { video_id: 'v9', t: 62.4 }, exercise_id: 'ex1' }],
      cerrar: ['t1'],
    }, 'lo dijo en el clip', 'chat1'));
    expect(r.proposalCreated).toBe(true);
    expect(creadas).toHaveLength(1);
    const p = creadas[0];
    expect(p.kind).toBe('tareasAtleta');
    expect(p.status).toBe('proposed');
    expect(p.payload as TareasAtletaProposalPayload).toEqual({
      nuevas: [{ title: 'Pésate tres días esta semana', veces: 3 }, { title: 'Sube el tempo en el press', exerciseId: 'ex1', clip: { videoId: 'v9', t: 62 } }],
      cerrar: [{ taskId: 't1', title: 'Mándame un vídeo de la sentadilla' }],
      fechaRevision: HOY, origen: 'clips',
    });
    expect(p.paraAtleta).toBe('Pésate tres días esta semana\nSube el tempo en el press');
    expect(p.cambios).toHaveLength(3);
  });

  it('no propone nada si algo falla: ni una tarea de las buenas', async () => {
    const r = leer(await proposeTareasAtleta(EMAIL, { tareas: [{ titulo: 'Buena' }, { titulo: '' }] }, '', 'c'));
    expect(r.valid).toBe(false);
    expect(creadas).toHaveLength(0);
  });

  it('solo se cierran las pendientes que pidió Dani', async () => {
    for (const id of ['t2', 't3', 'nope']) {
      const r = leer(await proposeTareasAtleta(EMAIL, { cerrar: [id] }, '', 'c'));
      expect(r.valid, id).toBe(false);
    }
    expect(creadas).toHaveLength(0);
  });

  it('sin tareas ni cierres, o con más de 8, no hay propuesta', async () => {
    expect(leer(await proposeTareasAtleta(EMAIL, {}, '', 'c')).valid).toBe(false);
    const muchas = Array.from({ length: 9 }, (_, i) => ({ titulo: `Tarea ${i}` }));
    expect(leer(await proposeTareasAtleta(EMAIL, { tareas: muchas }, '', 'c')).valid).toBe(false);
  });

  it('sin vídeo, el origen es el asistente', async () => {
    await proposeTareasAtleta(EMAIL, { tareas: [{ titulo: 'Camina 20 minutos después de comer' }] }, '', 'c');
    expect((creadas[0].payload as TareasAtletaProposalPayload).origen).toBe('asistente');
  });
});

describe('get_tareas_atleta', () => {
  it('trae lo que pidió Dani, pendientes y hechas, sin los avisos de la app', async () => {
    fuente([
      tarea({ dueDate: addDays(HOY, -2) }),
      tarea({ id: 't2', title: 'Pésate', veces: 3, vecesHechas: 1 }),
      tarea({ id: 't3', title: 'Fotos', status: 'done', doneAt: `${HOY}T09:00:00.000Z`, doneBy: 'atleta' }),
      tarea({ id: 't4', title: 'Aviso de la app', createdBy: 'system' }),
    ]);
    const r = leer(await getTareasAtleta(EMAIL)) as { pendientes: Record<string, unknown>[]; hechas: Record<string, unknown>[] };
    expect(r.pendientes.map(t => t.id)).toEqual(['t1', 't2']);
    expect(r.pendientes[0].vencida).toBe(true);
    expect(r.pendientes[1]).toMatchObject({ veces: 3, lleva: 1 });
    expect(r.hechas).toEqual([expect.objectContaining({ id: 't3', hecha_el: HOY, marcada_por: 'atleta' })]);
  });
});
