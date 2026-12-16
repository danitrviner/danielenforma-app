import { describe, it, expect } from 'vitest';
import type { NotaRevision, TaskItem } from '../types';
import { alMarcarNota, columnasDeNotas, estadoDeTarea, limpiarTextoDeNota, origenDeNota } from './notasDeRevision';

const HOY = '2026-12-15';
const nota = (o: Partial<NotaRevision>): NotaRevision => ({
  id: 'n', athleteId: 'a@b.c', tipo: 'promesa', texto: 'x', fecha: '2026-12-05', origen: 'coach', estado: 'abierta',
  createdAt: '2026-12-05T10:00:00.000Z', ...o,
});
const tarea = (o: Partial<TaskItem>): TaskItem => ({
  id: 't', athleteId: 'a@b.c', type: 'manual', title: 'x', status: 'pending', createdBy: 'coach', createdAt: '2026-12-05T10:00:00.000Z', ...o,
});

describe('columnasDeNotas', () => {
  it('reparte por tipo, con lo abierto antes que lo cerrado', () => {
    const c = columnasDeNotas([
      nota({ id: 'h', estado: 'hecha', cerradaEn: '2026-12-10T09:00:00.000Z' }),
      nota({ id: 'a' }),
      nota({ id: 'p', tipo: 'proximo' }),
    ], [], HOY);
    expect(c.promesas.map(n => n.id)).toEqual(['a', 'h']);
    expect(c.proximo.map(n => n.id)).toEqual(['p']);
    expect(c.abiertas).toBe(2);
  });

  it('lo descartado y lo cerrado hace más de dos semanas no sale', () => {
    const c = columnasDeNotas([
      nota({ id: 'd', estado: 'descartada' }),
      nota({ id: 'v', estado: 'hecha', cerradaEn: '2026-11-20T09:00:00.000Z' }),
    ], [], HOY);
    expect(c.promesas).toEqual([]);
  });

  it('«le pedí» son las tareas que pidió Dani, no las del plan', () => {
    const c = columnasDeNotas([], [
      tarea({ id: 'pedida' }),
      tarea({ id: 'plan', type: 'revision', dueDate: HOY }),
      tarea({ id: 'hecha', status: 'done', doneAt: '2026-12-12T08:00:00.000Z' }),
      tarea({ id: 'vieja', status: 'done', doneAt: '2026-10-01T08:00:00.000Z' }),
    ], HOY);
    expect(c.pedi.map(t => t.id)).toEqual(['pedida', 'hecha']);
    expect(c.abiertas).toBe(1);
  });
});

describe('origen y estado', () => {
  it('dice de dónde salió', () => {
    expect(origenDeNota({ origen: 'clips', fecha: '2026-12-05', clip: { t: 460 } })).toEqual({ icono: 'videocam', texto: 'Clip 5 dic · 7:40' });
    expect(origenDeNota({ origen: 'asistente', fecha: '2026-12-06' }).texto).toBe('Telegram 6 dic');
    expect(origenDeNota({ fecha: '2026-12-08' }).texto).toBe('A mano 8 dic');
  });

  it('el estado de la tarea, visto por Dani', () => {
    expect(estadoDeTarea(tarea({ veces: 3, vecesHechas: 1 })).texto).toBe('Lleva 1 de 3');
    expect(estadoDeTarea(tarea({})).texto).toBe('Sin hacer');
    expect(estadoDeTarea(tarea({ status: 'done', doneAt: '2026-12-03T08:00:00.000Z' }))).toEqual({ texto: 'Hecha el 3 dic', hecha: true });
  });
});

describe('texto y marcar', () => {
  it('limpia espacios y rechaza vacío o demasiado largo', () => {
    expect(limpiarTextoDeNota('  Subirle   hidratos ')).toEqual({ texto: 'Subirle hidratos' });
    expect('error' in limpiarTextoDeNota('  ')).toBe(true);
    expect('error' in limpiarTextoDeNota('x'.repeat(161))).toBe(true);
  });

  it('marcar cierra con fecha y volver a tocar reabre', () => {
    expect(alMarcarNota(nota({}), 'AHORA')).toEqual({ estado: 'hecha', cerradaEn: 'AHORA' });
    expect(alMarcarNota(nota({ estado: 'hecha' }), 'AHORA')).toEqual({ estado: 'abierta' });
  });
});
