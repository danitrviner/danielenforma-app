import { describe, it, expect } from 'vitest';
import { addNotaRevision, cerrarNotaRevision, getNotasDeRevision } from './notas';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { hoyIsoLocal, addDays } from '../../utils/trainingWeek';
import type { NotaRevision, TaskItem } from '../../types';

const EMAIL = 'ana@x.com';
const HOY = hoyIsoLocal();
const nota = (n: Partial<NotaRevision>): NotaRevision => ({
  id: 'n1', athleteId: EMAIL, tipo: 'promesa', texto: 'Subirle hidratos el día de pierna', fecha: HOY, origen: 'coach',
  estado: 'abierta', createdAt: `${HOY}T08:00:00.000Z`, ...n,
});

let creadas: Omit<NotaRevision, 'id'>[] = [];
let cambios: Array<{ id: string; cambios: Partial<NotaRevision> }> = [];
function fuente(notas: NotaRevision[], tareas: TaskItem[] = []): void {
  creadas = []; cambios = [];
  usarFuenteDeDatos({
    getNotasRevision: async () => notas,
    getTasksForAthlete: async () => tareas,
    getExercises: async () => [{ id: 'ex1', name: 'Sentadilla' }],
    createNotaRevision: async (d: Omit<NotaRevision, 'id'>) => { creadas.push(d); return { ...d, id: 'nueva' }; },
    isLocalBypassActive: () => false,
    updateNotaRevision: async (id: string, c: Partial<NotaRevision>) => { cambios.push({ id, cambios: c }); },
  } as unknown as FuenteDeDatos);
}
const leer = (s: string) => JSON.parse(s) as Record<string, unknown>;

describe('get_notas_revision', () => {
  it('devuelve las tres listas', async () => {
    fuente(
      [nota({}), nota({ id: 'n2', tipo: 'proximo', texto: 'Preguntarle por el sueño' }), nota({ id: 'n3', estado: 'descartada' })],
      [{ id: 't1', athleteId: EMAIL, type: 'manual', title: 'Pésate tres días', status: 'pending', createdBy: 'coach', createdAt: `${HOY}T08:00:00.000Z`, veces: 3, vecesHechas: 1 }],
    );
    const r = leer(await getNotasDeRevision(EMAIL));
    expect(r.le_pedi).toEqual([{ id: 't1', titulo: 'Pésate tres días', estado: 'Lleva 1 de 3' }]);
    expect((r.prometi_cambiar as unknown[]).length).toBe(1);
    expect((r.para_el_proximo_clip as Array<{ id: string }>)[0].id).toBe('n2');
  });
});

describe('add_nota_revision', () => {
  it('apunta directa, sin propuesta, con origen asistente', async () => {
    fuente([]);
    const r = leer(await addNotaRevision(EMAIL, { tipo: 'proximo', texto: '  Mirar la 2.ª serie   de press ' }));
    expect(r.creada).toBe(true);
    expect(creadas[0]).toMatchObject({ athleteId: EMAIL, tipo: 'proximo', texto: 'Mirar la 2.ª serie de press', fecha: HOY, origen: 'asistente', estado: 'abierta' });
  });
  it('con clip, el origen es el clip', async () => {
    fuente([]);
    await addNotaRevision(EMAIL, { tipo: 'promesa', texto: 'Cambiar sentadilla por prensa', exercise_id: 'ex1', clip: { video_id: 'v1', t: 542.7 } });
    expect(creadas[0]).toMatchObject({ origen: 'clips', exerciseId: 'ex1', clip: { videoId: 'v1', t: 542 } });
  });
  it('no duplica una abierta ni acepta lo que no vale', async () => {
    fuente([nota({})]);
    expect(leer(await addNotaRevision(EMAIL, { tipo: 'promesa', texto: 'subirle hidratos el dia de pierna' })).creada).toBe(false);
    for (const mala of [
      { tipo: 'otra', texto: 'x' }, { tipo: 'promesa', texto: '' }, { tipo: 'promesa', texto: 'x'.repeat(161) },
      { tipo: 'promesa', texto: 'x', fecha: addDays(HOY, 1) }, { tipo: 'promesa', texto: 'x', exercise_id: 'nope' },
      { tipo: 'promesa', texto: 'x', clip: { video_id: '', t: 1 } },
    ]) {
      expect((leer(await addNotaRevision(EMAIL, mala)).issues as string[]).length, JSON.stringify(mala)).toBeGreaterThan(0);
    }
    expect(creadas).toEqual([]);
  });
});

describe('cerrar_nota_revision', () => {
  it('la marca hecha o la descarta', async () => {
    fuente([nota({})]);
    expect(leer(await cerrarNotaRevision(EMAIL, 'n1', false)).ok).toBe(true);
    expect(cambios[0]).toMatchObject({ id: 'n1', cambios: { estado: 'hecha' } });
    await cerrarNotaRevision(EMAIL, 'n1', true);
    expect(cambios[1].cambios.estado).toBe('descartada');
  });
  it('no cierra la de otro atleta ni una ya cerrada', async () => {
    fuente([nota({ estado: 'hecha' })]);
    expect(leer(await cerrarNotaRevision(EMAIL, 'nope', false)).ok).toBe(false);
    expect(leer(await cerrarNotaRevision(EMAIL, 'n1', false)).ok).toBe(false);
    expect(cambios).toEqual([]);
  });
});
