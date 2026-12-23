import { describe, it, expect } from 'vitest';
import type { AiProposal } from '../types';
import { avisoAlAprobar } from './avisoAlAprobar';

const AHORA = '2026-12-08T10:00:00.000Z';
const p = (kind: AiProposal['kind'], payload: unknown): Pick<AiProposal, 'id' | 'kind' | 'athleteId' | 'payload'> =>
  ({ id: 'prop1', kind, athleteId: 'ana@x.com', payload: payload as AiProposal['payload'] });

describe('avisoAlAprobar', () => {
  it('la respuesta a una revisión avisa como cuando Dani la firma a mano', () => {
    const a = avisoAlAprobar(p('respuestaRevision', { responseId: 'r9', texto: '  Buena semana, sube 2,5 kg en sentadilla.  ' }), AHORA)!;
    expect(a.clave).toBe(`notif_rc_r9_${AHORA}`);
    expect(a.aviso).toEqual({
      recipientEmail: 'ana@x.com', type: 'revision_respondida', title: 'Dani ha revisado tu semana',
      body: 'Buena semana, sube 2,5 kg en sentadilla.', link: 'checkin', createdAt: AHORA, read: false,
    });
  });

  it('un mensaje al atleta avisa con la clave del mensaje que se crea', () => {
    const a = avisoAlAprobar(p('mensajeAtleta', { texto: 'x'.repeat(300), motivo: 'otro' }), AHORA)!;
    expect(a.clave).toBe('notif_mc_propuesta_prop1');
    expect(a.aviso.type).toBe('coach_mensaje');
    expect(a.aviso.title).toBe('Dani te ha escrito');
    expect(a.aviso.link).toBe('home');
    expect(a.aviso.body).toHaveLength(120);
  });

  it('las tareas que Dani le pide avisan una vez por propuesta, y solo si hay nuevas', () => {
    const a = avisoAlAprobar(p('tareasAtleta', { nuevas: [{ title: 'Pésate tres días' }, { title: 'Mándame el vídeo' }], cerrar: [], origen: 'asistente' }), AHORA)!;
    expect(a.clave).toBe('notif_tareas_propuesta_prop1');
    expect(a.aviso).toEqual({
      recipientEmail: 'ana@x.com', type: 'tarea_revision', title: 'Dani te ha pedido 2 cosas',
      body: 'Pésate tres días · Mándame el vídeo', link: 'home', createdAt: AHORA, read: false,
      detalle: ['Pésate tres días', 'Mándame el vídeo'],
    });
    expect(avisoAlAprobar(p('tareasAtleta', { nuevas: [], cerrar: [{ taskId: 't1', title: 'x' }], origen: 'asistente' }), AHORA)).toBeNull();
  });

  it('el resto de propuestas no avisan', () => {
    for (const kind of ['diet', 'mesocycle', 'publishBlock', 'weekPlan', 'nutritionProgram', 'dossier', 'workoutDays', 'setupConfig', 'checkinFeedback'] as const) {
      expect(avisoAlAprobar(p(kind, { texto: 'hola', responseId: 'r' }), AHORA), kind).toBeNull();
    }
  });

  it('sin texto no hay aviso que mandar', () => {
    expect(avisoAlAprobar(p('mensajeAtleta', { texto: '   ', motivo: 'otro' }), AHORA)).toBeNull();
    expect(avisoAlAprobar(p('respuestaRevision', { responseId: '', texto: 'hola' }), AHORA)).toBeNull();
  });

  it('nunca dice «IA» en lo que ve el atleta', () => {
    const a = avisoAlAprobar(p('mensajeAtleta', { texto: 'Hola', motivo: 'otro' }), AHORA)!;
    expect(`${a.aviso.title} ${a.aviso.body}`).not.toMatch(/\bIA\b|asistente/i);
  });
});
