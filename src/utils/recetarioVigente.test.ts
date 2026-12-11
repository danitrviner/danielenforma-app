import { describe, it, expect } from 'vitest';
import { conEdicionesDelCoach } from './recetarioVigente';
import type { Recipe } from '../types';

const receta = (id: string, name: string): Recipe => ({ id, name, ownerId: 'recetas', kcal: 500 } as Recipe);

describe('conEdicionesDelCoach', () => {
  const lista = [receta('a', 'Albóndigas'), receta('b', 'Bol')];
  it('sin ediciones devuelve la misma lista (no copia 8.000 recetas)', () => {
    expect(conEdicionesDelCoach(lista, {})).toBe(lista);
    expect(conEdicionesDelCoach(lista, { ediciones: {} })).toBe(lista);
  });
  it('la edición de Dani manda sobre la receta importada y no toca las demás', () => {
    const r = conEdicionesDelCoach(lista, { ediciones: { a: { name: 'Albóndigas ligeras', kcal: 420, editadaEn: '2026-12-08' } } });
    expect(r[0]).toMatchObject({ id: 'a', name: 'Albóndigas ligeras', kcal: 420 });
    expect(r[1]).toBe(lista[1]);
  });
  it('una edición deshecha (null) deja la original', () => {
    expect(conEdicionesDelCoach(lista, { ediciones: { a: null } })[0]).toMatchObject({ name: 'Albóndigas', kcal: 500 });
  });
});
