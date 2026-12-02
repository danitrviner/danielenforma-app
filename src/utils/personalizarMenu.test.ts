import { describe, it, expect } from 'vitest';
import type { MenuDay, MenuMeal, Recipe, RecipeFavorites, WeekDay } from '../types';
import { cerradasDe } from './menuEngine';
import {
  alimentoQueNoGusta, avisoDeSolo, comidasDelAtleta, comidasQueNoEncajan, conAlimento, conEstado, conSoloFavoritas,
  estadoDe, favoritosCon, hayCambios, listaDeComida, personalizacionDe, recetasQueQuita, resumenDePersonalizacion,
  sugerenciasDe, tandaDeRepaso, type Personalizacion,
} from './personalizarMenu';

const receta = (id: string, name: string, ingredientes: string[]): Recipe => ({
  id, ownerId: 'x', name, categories: [], ingredients: [], extras: [], steps: [], kcal: 400,
  ingredientsText: ingredientes.map(i => ({ name: i, quantity: 100 })),
} as unknown as Recipe);

const tortitas = receta('tortitas', 'Tortitas de avena', ['Avena', 'Plátano', 'Huevo']);
const tostada = receta('tostada', 'Tostada de atún', ['Pan', 'Atún al natural']);
const yogur = receta('yogur', 'Yogur con granola', ['Yogur griego', 'Granola']);
const porridge = receta('porridge', 'Porridge de cacao', ['Avena', 'Cacao']);
const DESAYUNOS = [tortitas, tostada, yogur, porridge];

const vacia: Personalizacion = { siempre: [], no: [], soloEn: [], noGustan: [] };

describe('estados de una receta', () => {
  it('corazón y «no» se excluyen', () => {
    let p = conEstado(vacia, 'tortitas', 'siempre');
    expect(estadoDe(p, 'tortitas')).toBe('siempre');
    p = conEstado(p, 'tortitas', 'no');
    expect(p.siempre).toEqual([]);
    expect(estadoDe(p, 'tortitas')).toBe('no');
    expect(estadoDe(conEstado(p, 'tortitas', 'vale'), 'tortitas')).toBe('vale');
  });

  it('sale del documento de favoritos y vuelve sin tocar el resto', () => {
    const favs: RecipeFavorites = { athleteId: 'a@b.c', recipeIds: ['tortitas'], dislikedIds: ['yogur'], arranque: { si: ['x'], no: [], hechoEn: '2026-11-20' } as RecipeFavorites['arranque'] };
    const p = conSoloFavoritas(conEstado(personalizacionDe(favs, ['atún']), 'porridge', 'siempre'), 1, true);
    const fuera = favoritosCon(favs, p);
    expect(fuera.recipeIds).toEqual(['tortitas', 'porridge']);
    expect(fuera.dislikedIds).toEqual(['yogur']);
    expect(fuera.soloFavoritasEn).toEqual([1]);
    expect(fuera.arranque).toBe(favs.arranque);
    // Sin ninguna franja, el campo no se guarda.
    expect('soloFavoritasEn' in favoritosCon(fuera, conSoloFavoritas(p, 1, false))).toBe(false);
  });

  it('sabe si hay algo que guardar', () => {
    const p = personalizacionDe({ recipeIds: ['a', 'b'], dislikedIds: [] }, ['atún']);
    expect(hayCambios(p, { ...p, siempre: ['b', 'a'] })).toBe(false);
    expect(hayCambios(p, conEstado(p, 'a', 'vale'))).toBe(true);
    expect(hayCambios(p, conAlimento(p, 'Coliflor', true))).toBe(true);
  });
});

describe('alimentos que no le gustan', () => {
  it('no repite ni guarda vacíos, sin mirar tildes ni mayúsculas', () => {
    const p = conAlimento(conAlimento(vacia, ' Atún ', true), 'atun', true);
    expect(p.noGustan).toEqual(['atun']);
    expect(conAlimento(p, '  ', true)).toBe(p);
    expect(conAlimento(p, 'ATÚN', false).noGustan).toEqual([]);
  });

  it('manda la receta al grupo «no» aunque tenga corazón, y dice qué lleva', () => {
    const p: Personalizacion = { ...vacia, siempre: ['tortitas', 'tostada'], no: ['yogur'], noGustan: ['atún'] };
    expect(alimentoQueNoGusta(tostada, p.noGustan)).toBe('atún');
    const lista = listaDeComida(DESAYUNOS, p);
    expect(lista.siempre.map(f => f.receta.id)).toEqual(['tortitas']);
    expect(lista.valen.map(f => f.receta.id)).toEqual(['porridge']);
    // Primero la que descartó ella; al final, la que quita el alimento.
    expect(lista.no.map(f => [f.receta.id, f.lleva])).toEqual([['yogur', null], ['tostada', 'atún']]);
    expect(recetasQueQuita([DESAYUNOS, [tostada]], 'atún')).toBe(1);
  });
});

describe('comidas y textos', () => {
  it('marca las que cerró el coach', () => {
    const slots = [{ slot: 1, name: 'Desayuno' }, { slot: 4, name: 'Merienda' }];
    const comidas = comidasDelAtleta(slots, { '1_4': { recetas: { recetas: [{ id: 'yogur', nombre: 'Yogur' }] } } });
    expect(comidas.map(c => [c.nombre, c.cerradas])).toEqual([['Desayuno', null], ['Merienda', ['yogur']]]);
  });

  it('avisa según cuántas tiene con corazón', () => {
    expect(avisoDeSolo('Desayuno', 0)).toContain('sale como siempre');
    expect(avisoDeSolo('Desayuno', 1)).toContain('lo mismo todos los días');
    expect(avisoDeSolo('Desayuno', 3)).toBe('En desayuno solo saldrán las 3 que tienes con corazón.');
    expect(resumenDePersonalizacion({ recipeIds: ['a'], dislikedIds: ['b', 'c'] })).toBe('1 receta fija · 2 que no quieres');
    expect(resumenDePersonalizacion(null)).toBe('Elige qué recetas quieres en cada comida');
  });
});

describe('sugerencias y repaso', () => {
  const senales = { gustan: ['avena'], arranqueSi: ['yogur'], elegidas: { porridge: 2 } };

  it('propone solo lo que no ha marcado, con su motivo', () => {
    const p = conEstado(vacia, 'tortitas', 'siempre');
    const s = sugerenciasDe(DESAYUNOS, p, senales);
    expect(s.map(x => x.receta.id)).toEqual(['porridge', 'yogur']);
    expect(s[0].motivo).toBe('La eliges al cambiar de plato');
    expect(s[1].motivo).toBe('Dijiste que te la comerías');
    expect(sugerenciasDe(DESAYUNOS, vacia, { gustan: ['avena'] }).map(x => x.motivo)).toEqual(['Lleva avena, que te gusta', 'Lleva avena, que te gusta']);
  });

  it('el repaso no repite lo visto ni enseña lo que lleva algo que no quiere', () => {
    const p = conAlimento(vacia, 'atún', true);
    expect(tandaDeRepaso(DESAYUNOS, p, new Set(['porridge']), senales).map(r => r.id)).toEqual(['tortitas', 'yogur']);
    expect(tandaDeRepaso(DESAYUNOS, p, new Set(), senales, 1).map(r => r.id)).toEqual(['porridge']);
  });
});

describe('«rehacer lo que me queda»', () => {
  const comida = (dia: WeekDay, n: number, slot: number, r: Recipe): MenuMeal =>
    ({ id: `${dia}_m${n}`, slot, name: '', recipeId: r.id, recipeName: r.name, scale: 1, kcal: 400, complements: [] } as unknown as MenuMeal);
  const dia = (d: WeekDay, des: Recipe, mer: Recipe): MenuDay => ({ day: d, meals: [comida(d, 1, 1, des), comida(d, 2, 4, mer)] } as unknown as MenuDay);
  const menu = { days: [dia('mon', yogur, tostada), dia('tue', yogur, tostada), dia('wed', tortitas, porridge)] };
  const porId = new Map(DESAYUNOS.map(r => [r.id, r]));
  const base = { desde: 'tue' as WeekDay, hechas: new Set<string>(), recetaDe: (id: string) => porId.get(id), cerradaPorElCoach: () => false, suyasEn: () => 1 };

  it('solo de hoy en adelante, y dice por qué', () => {
    const p: Personalizacion = { siempre: ['tortitas'], no: ['yogur'], soloEn: [], noGustan: ['atún'] };
    expect(comidasQueNoEncajan(menu, p, base)).toEqual([
      { day: 'tue', mealId: 'tue_m1', motivo: 'no' },
      { day: 'tue', mealId: 'tue_m2', motivo: 'alimento' },
    ]);
  });

  it('no toca lo hecho, lo que cerró el coach ni los táperes de la tanda', () => {
    const p: Personalizacion = { siempre: [], no: ['yogur', 'tostada'], soloEn: [], noGustan: [] };
    expect(comidasQueNoEncajan(menu, p, { ...base, hechas: new Set(['tue_tue_m1']) }).map(c => c.mealId)).toEqual(['tue_m2']);
    expect(comidasQueNoEncajan(menu, p, { ...base, cerradaPorElCoach: slot => slot === 4 }).map(c => c.mealId)).toEqual(['tue_m1']);
    const tanda = { batchCooking: true, days: [{ day: 'tue', meals: [comida('tue', 1, 3, yogur), comida('tue', 2, 4, yogur)] } as unknown as MenuDay] };
    expect(comidasQueNoEncajan(tanda, p, base).map(c => c.mealId)).toEqual(['tue_m2']);
  });

  it('con «solo las que yo elija» cambia lo que no es de sus corazones, si tiene alguno', () => {
    const p: Personalizacion = { siempre: ['tortitas'], no: [], soloEn: [1], noGustan: [] };
    expect(comidasQueNoEncajan(menu, p, base)).toEqual([{ day: 'tue', mealId: 'tue_m1', motivo: 'solo' }]);
    expect(comidasQueNoEncajan(menu, p, { ...base, suyasEn: () => 0 })).toEqual([]);
  });
});

describe('cerradasDe con «solo las que yo elija» del atleta', () => {
  const prefs = { paquetes: [], soloFavoritasEn: [1], favoriteRecipeIds: ['tortitas', 'yogur', 'oculta'], dislikedRecipeIds: ['yogur'], recetasOcultas: [{ recipeId: 'oculta' }] as never };

  it('en su franja tira de sus favoritas, menos las «no» y las que le esconde el coach', () => {
    expect([...(cerradasDe({ slot: 1 }, prefs) ?? [])]).toEqual(['tortitas']);
    expect(cerradasDe({ slot: 3 }, prefs)).toBeUndefined();
  });

  it('manda lo que cierre el coach, y sin favoritas la comida sale como siempre', () => {
    expect([...(cerradasDe({ slot: 1, recetas: { recetas: [{ id: 'porridge', nombre: 'Porridge' }] } }, prefs) ?? [])]).toEqual(['porridge']);
    expect(cerradasDe({ slot: 1 }, { ...prefs, favoriteRecipeIds: ['yogur'] })).toBeUndefined();
  });
});
