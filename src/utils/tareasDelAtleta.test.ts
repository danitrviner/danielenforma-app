import { describe, it, expect } from 'vitest';
import {
  tareasVigentes, DIAS_CADUCIDAD_TAREA_DE_CICLO, tareasPedidas, tareasDeInicio, alMarcar, subtituloDeTarea,
} from './tareasDelAtleta';
import type { TaskItem } from '../types';

const HOY = '2026-10-28';
const tarea = (p: Partial<TaskItem>): TaskItem => ({
  id: 'x', athleteId: 'a@x.com', type: 'manual', title: 't', status: 'pending', createdBy: 'coach', createdAt: '', ...p,
});

describe('tareasVigentes', () => {
  it('una revisión vencida hace semanas caduca sola', () => {
    expect(tareasVigentes([tarea({ type: 'revision', dueDate: '2026-09-27' })], HOY)).toEqual([]);
  });
  it('una revisión de hace pocos días sigue', () => {
    const t = tarea({ type: 'revision', dueDate: '2026-10-25' });
    expect(tareasVigentes([t], HOY)).toEqual([t]);
  });
  it('justo en el límite todavía se enseña', () => {
    const t = tarea({ type: 'cuestionario', dueDate: `2026-10-${28 - DIAS_CADUCIDAD_TAREA_DE_CICLO}` });
    expect(tareasVigentes([t], HOY)).toEqual([t]);
  });
  it('las manuales del coach no caducan aunque estén vencidas', () => {
    const t = tarea({ type: 'manual', dueDate: '2026-08-01' });
    expect(tareasVigentes([t], HOY)).toEqual([t]);
  });
  it('las hechas no salen', () => {
    expect(tareasVigentes([tarea({ status: 'done' })], HOY)).toEqual([]);
  });
  it('sin fecha, una de ciclo se queda', () => {
    const t = tarea({ type: 'revision' });
    expect(tareasVigentes([t], HOY)).toEqual([t]);
  });
});

describe('tareasPedidas', () => {
  it('solo cuenta las que creó el coach', () => {
    const mia = tarea({ id: 'a' });
    const sistema = tarea({ id: 'b', createdBy: 'system' });
    expect(tareasPedidas([mia, sistema], HOY).pendientes).toEqual([mia]);
  });
  it('lo que genera el plan no es «pedido en la revisión», aunque lo firme el coach', () => {
    const mia = tarea({ id: 'a' });
    const delBloque = tarea({ id: 'b', type: 'revision', title: 'Revisión — bloque #1', dueDate: HOY });
    const fotos = tarea({ id: 'c', type: 'foto', title: 'Fotos de check-in — bloque #1' });
    const diaSenalado = tarea({ id: 'd', title: 'Competición', linkTab: 'training' });
    const hechaDelBloque = tarea({ id: 'e', type: 'cuestionario', status: 'done' });
    const r = tareasPedidas([mia, delBloque, fotos, diaSenalado, hechaDelBloque], HOY);
    expect(r.pendientes).toEqual([mia]);
    expect(r.hechas).toEqual([]);
  });
  it('las que tienen fecha van primero, por fecha; después las más nuevas', () => {
    const sinFecha = tarea({ id: 'a', createdAt: '2026-10-20T10:00:00Z' });
    const nueva = tarea({ id: 'b', createdAt: '2026-10-27T10:00:00Z' });
    const tarde = tarea({ id: 'c', dueDate: '2026-11-02' });
    const pronto = tarea({ id: 'd', dueDate: '2026-10-29' });
    expect(tareasPedidas([sinFecha, nueva, tarde, pronto], HOY).pendientes.map(t => t.id)).toEqual(['d', 'c', 'b', 'a']);
  });
  it('las hechas salen aparte, la última primero', () => {
    const antes = tarea({ id: 'a', status: 'done', doneAt: '2026-10-20T10:00:00Z' });
    const despues = tarea({ id: 'b', status: 'done', doneAt: '2026-10-27T10:00:00Z' });
    expect(tareasPedidas([antes, despues], HOY).hechas.map(t => t.id)).toEqual(['b', 'a']);
  });
});

describe('tareasDeInicio', () => {
  it('enseña las pendientes y las que se marcaron hoy, para poder desmarcar', () => {
    const pendiente = tarea({ id: 'a' });
    const hoyHecha = tarea({ id: 'b', status: 'done', doneAt: `${HOY}T09:00:00` });
    const ayerHecha = tarea({ id: 'c', status: 'done', doneAt: '2026-10-27T09:00:00' });
    expect(tareasDeInicio([pendiente, hoyHecha, ayerHecha], HOY).map(t => t.id)).toEqual(['a', 'b']);
  });
  it('sin nada pendiente ni hecho hoy, no hay tarjeta', () => {
    expect(tareasDeInicio([tarea({ status: 'done', doneAt: '2026-10-01T09:00:00' })], HOY)).toEqual([]);
  });
});

describe('alMarcar', () => {
  const AHORA = '2026-10-28T09:00:00.000Z';
  it('una tarea normal pasa a hecha, firmada por el atleta', () => {
    expect(alMarcar(tarea({}), AHORA)).toEqual({ status: 'done', doneAt: AHORA, doneBy: 'atleta' });
  });
  it('una de varias veces suma una y sigue pendiente', () => {
    expect(alMarcar(tarea({ veces: 3, vecesHechas: 1 }), AHORA)).toEqual({ vecesHechas: 2 });
  });
  it('la última vez la cierra', () => {
    expect(alMarcar(tarea({ veces: 3, vecesHechas: 2 }), AHORA)).toEqual({ vecesHechas: 3, status: 'done', doneAt: AHORA, doneBy: 'atleta' });
  });
  it('desmarcar una hecha la reabre', () => {
    expect(alMarcar(tarea({ status: 'done' }), AHORA)).toEqual({ status: 'pending' });
  });
  it('desmarcar una de varias veces quita la última', () => {
    expect(alMarcar(tarea({ status: 'done', veces: 3, vecesHechas: 3 }), AHORA)).toEqual({ status: 'pending', vecesHechas: 2 });
  });
});

describe('subtituloDeTarea', () => {
  it('lo que lleva de varias veces va delante', () => {
    expect(subtituloDeTarea(tarea({ veces: 3, vecesHechas: 1, detalle: 'en ayunas' }), HOY)).toBe('Llevas 1 de 3 · en ayunas');
  });
  it('sin detalle dice para cuándo', () => {
    expect(subtituloDeTarea(tarea({ dueDate: HOY }), HOY)).toBe('Para hoy');
    expect(subtituloDeTarea(tarea({ dueDate: '2026-10-29' }), HOY)).toBe('Para mañana');
    expect(subtituloDeTarea(tarea({ dueDate: '2026-10-27' }), HOY)).toBe('Se te pasó ayer');
  });
  it('una hecha dice cuándo se hizo', () => {
    expect(subtituloDeTarea(tarea({ status: 'done', doneAt: '2026-10-03T09:00:00' }), HOY)).toBe('Hecha el 3 oct');
  });
  it('sin nada que decir, nada', () => {
    expect(subtituloDeTarea(tarea({}), HOY)).toBeUndefined();
  });
});
