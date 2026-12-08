import { describe, it, expect } from 'vitest';
import type { Exercise } from '../types';
import { alternativasDeEjercicio, zonaDeGrupo } from './alternativasDeEjercicio';

const ej = (id: string, muscleGroup: string, equipment: string[] = [], type = 'fuerza') =>
  ({ id, name: id, muscleGroup, equipment, type }) as unknown as Exercise;

describe('alternativasDeEjercicio (sin catálogo CDG)', () => {
  const remo = ej('remo-maq', 'dorsal', ['Máquina']);
  const todos = [remo, ej('remo-manc', 'dorsal', ['Mancuernas']), ej('jalon', 'dorsal', ['Polea']),
    ej('press', 'pecho'), ej('cinta', 'dorsal', [], 'cardio')];

  it('mismo grupo, de fuerza y sin el propio', () => {
    const r = alternativasDeEjercicio({ original: remo, ejercicios: todos });
    expect(r.alternativas.map(a => a.e.id)).toEqual(['remo-manc', 'jalon']);
    expect(r.original).toBeNull();
  });
  it('filtra por el material del atleta', () => {
    const r = alternativasDeEjercicio({ original: remo, ejercicios: todos, material: ['mancuernas'] });
    expect(r.alternativas.map(a => a.e.id)).toEqual(['remo-manc']);
  });
  it('respeta el máximo', () => {
    expect(alternativasDeEjercicio({ original: remo, ejercicios: todos, max: 1 }).alternativas).toHaveLength(1);
  });
  it('sin grupo muscular no hay equivalentes', () => {
    expect(alternativasDeEjercicio({ original: ej('x', undefined as unknown as string), ejercicios: todos }).alternativas).toEqual([]);
  });
});

describe('zonaDeGrupo', () => {
  it('sin grupo no hay zona', () => {
    expect(zonaDeGrupo(undefined)).toBeUndefined();
  });
});
