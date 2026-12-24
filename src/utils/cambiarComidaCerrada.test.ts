import { describe, it, expect } from 'vitest';
import { findRecipeAlternatives } from './recipeMatch';
import { recetasDeIngestaEnDieta, type IngestasAMedida } from './ingestaPersonalizada';
import type { Recipe } from '../types';

/* «Cambiar comida» del diario con la lista que cerró el coach (Dani, 12-2026):
   solo esas, y todas, aunque no se parezcan en calorías a la que se cambia. */

const receta = (id: string, kcal: number, extra: Partial<Recipe> = {}): Recipe => ({
  id, ownerId: 'recetas', name: `Plato ${id}`, categories: [], ingredients: [], extras: [], steps: [],
  kcal, macros: { prot: kcal * 0.075, carb: kcal * 0.1, fat: kcal * 0.033 }, intakeTypes: [3], ...extra,
} as Recipe);

const origen = receta('origen', 600);
const pool = [origen, receta('a', 610), receta('b', 300), receta('c', 900, { intakeTypes: [1] }), receta('fuera', 600)];

describe('findRecipeAlternatives · soloEstas', () => {
  it('sin lista cerrada, lo de siempre: las parecidas en calorías', () => {
    const ids = findRecipeAlternatives(origen, pool, { intakeType: 3 }).map(a => a.recipe.id).sort();
    expect(ids).toEqual(['a', 'fuera']);
  });

  it('con lista cerrada salen todas las del coach y ninguna más, sin margen de kcal ni de franja', () => {
    const ids = findRecipeAlternatives(origen, pool, { intakeType: 3, soloEstas: new Set(['a', 'b', 'c', 'origen']) }).map(a => a.recipe.id);
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('una alergia sigue mandando aunque el coach la haya dejado', () => {
    const conGamba = receta('g', 600, { ingredientsText: [{ name: 'Gambas', quantity: 100 }] } as Partial<Recipe>);
    const r = findRecipeAlternatives(origen, [...pool, conGamba], { soloEstas: new Set(['a', 'g']), prefs: { allergies: ['gambas'] } });
    expect(r.map(a => a.recipe.id)).toEqual(['a']);
  });

  it('la búsqueda filtra dentro de la lista, no la abre', () => {
    const r = findRecipeAlternatives(origen, pool, { soloEstas: new Set(['a', 'b']), search: 'fuera' });
    expect(r).toEqual([]);
  });
});

describe('recetasDeIngestaEnDieta', () => {
  const lista = (id: string) => ({ recetas: { recetas: [{ id, nombre: id }] } });
  const ingestas: IngestasAMedida = { '0_1': { fruta: 'mas' }, '1_3': lista('comida'), '2_5': lista('cena') };

  it('misma posición y franja', () => {
    expect(recetasDeIngestaEnDieta(ingestas, 3, 1)?.recetas?.[0].id).toBe('comida');
  });
  it('si la dieta tiene otra numeración, la única ingesta de esa franja', () => {
    expect(recetasDeIngestaEnDieta(ingestas, 5, 4)?.recetas?.[0].id).toBe('cena');
  });
  it('una comida sin lista, o sin franja, no se cierra', () => {
    expect(recetasDeIngestaEnDieta(ingestas, 1, 0)).toBeUndefined();
    expect(recetasDeIngestaEnDieta(ingestas, undefined, 1)).toBeUndefined();
    expect(recetasDeIngestaEnDieta(undefined, 3, 1)).toBeUndefined();
  });
  it('con dos comidas de la misma franja y ninguna en esa posición, no se adivina', () => {
    expect(recetasDeIngestaEnDieta({ '1_3': lista('x'), '2_3': lista('y') }, 3, 5)).toBeUndefined();
  });
});
