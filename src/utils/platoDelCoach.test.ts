import { describe, expect, it } from 'vitest';
import type { MenuMeal, Recipe } from '../types';
import { comoPautadoDelCoach, recetaDelPlato } from './platoDelCoach';
import { aLoPautado, conIngrediente, conRacion, ingredientesDeReceta, ingredientesVariables, racionDe } from './reajusteDelAtleta';
import { macrosDeLaComida, objetivoDeLaComida } from './menuMacros';
import { acotarExtrasDeComida } from './menuEngine';

const RECETA = {
  id: 'r1', ownerId: 'x', name: 'Arroz con pollo', categories: [], ingredients: [], extras: [], steps: [],
  ingredientsText: [{ name: 'Arroz', quantity: 80 }, { name: 'Pollo', quantity: 150 }, { name: 'Sal', quantity: 1 }],
  vinculo: { ingredientes: [
    { n: 0, alimentoId: 'arroz', gramos: 80, min: 40, max: 160, palanca: 'hc', porCien: { kcal: 350, p: 7, hc: 78, g: 1 } },
    { n: 1, alimentoId: 'pollo', gramos: 150, min: 100, max: 300, palanca: 'proteina', porCien: { kcal: 110, p: 23, hc: 0, g: 2 } },
    { n: 2, alimentoId: null, gramos: 1, min: 1, max: 1 },
  ] },
} as unknown as Recipe;
const MACROS = { kcal: 445, p: 40.1, hc: 62.4, g: 3.8 };
const PLATO = {
  id: 'm1', slot: 3, name: 'Comida', recipeId: 'r1', recipeName: 'Arroz con pollo', scale: 1, kcal: 445,
  macros: MACROS, exch: { HC: 2.5, PROT: 1.5, GRASA: 0.5 }, objetivoMacros: MACROS, complements: [],
} as unknown as MenuMeal;
const r = ingredientesDeReceta(RECETA)!;
const PLATANO = { foodLabel: 'Plátano', category: 'HC', quantity: 0, alimentoId: 'platano', gramos: 100, macros: { kcal: 89, p: 1, hc: 23, g: 0 } } as MenuMeal['complements'][number];

describe('comoPautadoDelCoach', () => {
  it('lo que deja el coach es lo pautado: sin mezcla ni marca del atleta, y con los gramos nuevos', () => {
    const tocado = conIngrediente(PLATO, r, 0, 100);
    const guardado = comoPautadoDelCoach(tocado);
    expect(guardado.pautado).toBeUndefined();
    expect(guardado.mezcla).toBeUndefined();
    expect(guardado.racionDelAtleta).toBeUndefined();
    expect(guardado.ajusteDelCoach).toBe(true);
    expect(ingredientesVariables(guardado, r).find(v => v.n === 0)).toMatchObject({ gramos: 100, pautado: 100 });
    expect(guardado.macros!.kcal).toBeCloseTo(445 + 70, 0);
    // «Volver a lo pautado» ya no deshace lo del coach.
    expect(aLoPautado(guardado)).toBe(guardado);
  });

  it('con otra ración, los gramos van a esa ración', () => {
    const guardado = comoPautadoDelCoach(conRacion(conIngrediente(PLATO, r, 0, 100), 1.5));
    expect(racionDe(guardado)).toBe(1.5);
    expect(ingredientesVariables(guardado, r).map(v => v.gramos)).toEqual([150, 225]);
  });

  it('el objetivo de la comida pasa a ser lo que suma: no se recortan los extras que pone', () => {
    const guardado = comoPautadoDelCoach({ ...PLATO, complements: [PLATANO] });
    expect(objetivoDeLaComida(guardado)!.kcal).toBe(Math.ceil(macrosDeLaComida(guardado).kcal));
    expect(guardado.kcal).toBe(534);
    expect(acotarExtrasDeComida(guardado).recortado).toBe(false);
  });
});

describe('recetaDelPlato', () => {
  it('guarda el plato como receta del atleta con los gramos servidos', () => {
    const plato = comoPautadoDelCoach(conRacion(conIngrediente(PLATO, r, 0, 100), 1.5));
    const receta = recetaDelPlato(RECETA, plato, 'Arroz con pollo de Ana', 'u_ana')!;
    expect(receta).toMatchObject({ name: 'Arroz con pollo de Ana', ownerId: 'u_ana', puestaPorCoach: true, intakeTypes: [3] });
    expect((receta as { id?: string }).id).toBeUndefined();
    expect(receta.ingredientsText!.map(i => i.quantity)).toEqual([150, 225, 1]);
    expect(receta.vinculo!.ingredientes.map(i => i.gramos)).toEqual([150, 225, 1]);
    expect(receta.kcal).toBe(Math.round(350 * 1.5 + 110 * 2.25));
  });

  it('sin ingredientes enlazados no hay receta que guardar', () => {
    expect(recetaDelPlato({ ...RECETA, vinculo: undefined }, PLATO, 'x', 'u')).toBeNull();
  });
});
