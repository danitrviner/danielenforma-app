import { describe, it, expect } from 'vitest';
import { avisoDeTareasDeHoy, avisoDeTareasNuevas, recordatoriosDeHoy, tareasQueVencenHoy } from './avisosDeTareas';
import type { TaskItem } from '../types';

const AHORA = '2026-12-14T07:00:00.000Z';
const HOY = '2026-12-14';
const tarea = (t: Partial<TaskItem>): TaskItem => ({
  id: 't1', athleteId: 'ana@x.com', type: 'manual', title: 'Mándame el vídeo de sentadilla', status: 'pending',
  createdBy: 'coach', createdAt: '2026-12-10T10:00:00.000Z', dueDate: HOY, ...t,
});

describe('avisoDeTareasNuevas', () => {
  it('una sola tarea: título en singular y la tarea en el cuerpo', () => {
    const a = avisoDeTareasNuevas('ana@x.com', ['  Pésate tres días  '], 'notif_tarea_t1', AHORA)!;
    expect(a.clave).toBe('notif_tarea_t1');
    expect(a.aviso).toEqual({
      recipientEmail: 'ana@x.com', type: 'tarea_revision', title: 'Dani te ha pedido una cosa',
      body: 'Pésate tres días', link: 'home', createdAt: AHORA, read: false,
    });
  });
  it('varias: las cuenta y las junta, sin pasarse de largo', () => {
    const a = avisoDeTareasNuevas('ana@x.com', ['Uno', 'Dos', 'x'.repeat(200)], 'k', AHORA)!;
    expect(a.aviso.title).toBe('Dani te ha pedido 3 cosas');
    expect(a.aviso.body.startsWith('Uno · Dos · ')).toBe(true);
    expect(a.aviso.body.length).toBeLessThanOrEqual(120);
  });
  it('sin tareas o sin atleta no hay aviso', () => {
    expect(avisoDeTareasNuevas('ana@x.com', ['  '], 'k', AHORA)).toBeNull();
    expect(avisoDeTareasNuevas('', ['Uno'], 'k', AHORA)).toBeNull();
  });
});

describe('recordatorio de la mañana', () => {
  it('solo cuentan las pendientes de Dani que vencen hoy', () => {
    const lista = [
      tarea({ id: 'a' }),
      tarea({ id: 'b', status: 'done' }),
      tarea({ id: 'c', dueDate: '2026-12-15' }),
      tarea({ id: 'd', createdBy: 'system' }),
      tarea({ id: 'e', dueDate: undefined }),
      tarea({ id: 'f', type: 'revision', title: 'Revisión — bloque #1' }),
      tarea({ id: 'g', linkTab: 'training', title: 'Competición' }),
    ];
    expect(tareasQueVencenHoy(lista, HOY).map(t => t.id)).toEqual(['a']);
  });
  it('una: el título es la tarea; la clave lleva atleta y día para no repetirse', () => {
    const a = avisoDeTareasDeHoy('ana@x.com', [tarea({})], HOY, AHORA)!;
    expect(a.clave).toBe('notif_tareas_hoy_ana@x.com_2026-12-14');
    expect(a.aviso.title).toBe('Hoy toca: Mándame el vídeo de sentadilla');
    expect(a.aviso.type).toBe('tarea_revision');
    expect(a.aviso.link).toBe('home');
  });
  it('varias del mismo atleta salen en un solo aviso', () => {
    const a = avisoDeTareasDeHoy('ana@x.com', [tarea({ id: 'a', title: 'Uno' }), tarea({ id: 'b', title: 'Dos' })], HOY, AHORA)!;
    expect(a.aviso.title).toBe('Hoy tienes 2 cosas que te pidió Dani');
    expect(a.aviso.body).toBe('Uno · Dos');
  });
  it('un aviso por atleta; quien no tiene nada para hoy no recibe nada', () => {
    const plan = recordatoriosDeHoy([
      tarea({ id: 'a' }), tarea({ id: 'b', title: 'Otra' }),
      tarea({ id: 'c', athleteId: 'luis@x.com' }),
      tarea({ id: 'd', athleteId: 'eva@x.com', status: 'done' }),
    ], HOY, AHORA);
    expect(plan.map(p => p.aviso.recipientEmail).sort()).toEqual(['ana@x.com', 'luis@x.com']);
  });
  it('nunca dice «IA» ni «asistente»', () => {
    const textos = [avisoDeTareasNuevas('a@x.com', ['Uno'], 'k', AHORA)!, avisoDeTareasDeHoy('a@x.com', [tarea({})], HOY, AHORA)!]
      .map(a => `${a.aviso.title} ${a.aviso.body}`).join(' ');
    expect(textos).not.toMatch(/\bIA\b|asistente/i);
  });
});
