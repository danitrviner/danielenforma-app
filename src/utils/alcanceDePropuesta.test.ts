import { describe, it, expect } from 'vitest';
import { llegaAlAtleta, loQueLeLlega } from './alcanceDePropuesta';
import type { AiProposal } from '../types';

const p = (kind: AiProposal['kind'], payload: unknown) => ({ id: 'p', athleteId: 'a@x', kind, payload }) as never;

describe('llegaAlAtleta', () => {
  it('la respuesta, el mensaje y las tareas nuevas le llegan', () => {
    expect(llegaAlAtleta(p('respuestaRevision', { responseId: 'r', texto: 'Buena semana' }))).toBe(true);
    expect(llegaAlAtleta(p('mensajeAtleta', { texto: 'Esta semana cambio la prensa' }))).toBe(true);
    expect(llegaAlAtleta(p('tareasAtleta', { nuevas: [{ title: 'Mándame vídeo' }] }))).toBe(true);
    expect(llegaAlAtleta(p('checkinFeedback', {}))).toBe(true);
  });
  it('dar una tarea por hecha, una dieta o la ficha no le mandan nada', () => {
    expect(llegaAlAtleta(p('tareasAtleta', { nuevas: [], hechas: ['t1'] }))).toBe(false);
    expect(llegaAlAtleta(p('diet', {}))).toBe(false);
    expect(llegaAlAtleta(p('dossier', {}))).toBe(false);
  });
});

describe('loQueLeLlega', () => {
  it('el texto literal de cada tipo', () => {
    expect(loQueLeLlega(p('mensajeAtleta', { texto: ' Esta semana cambio la prensa ' }))).toEqual(['Esta semana cambio la prensa']);
    expect(loQueLeLlega(p('tareasAtleta', { nuevas: [{ title: 'Mándame vídeo', detalle: 'de lado' }, { title: 'Pésate' }] })))
      .toEqual(['Mándame vídeo — de lado', 'Pésate']);
    expect(loQueLeLlega(p('resumenTecnico', { exerciseName: 'Sentadilla', claves: ['Rodillas fuera'] }))).toEqual(['Sentadilla: Rodillas fuera']);
  });
  it('nada para lo que no manda mensaje', () => {
    expect(loQueLeLlega(p('diet', {}))).toEqual([]);
  });
});
