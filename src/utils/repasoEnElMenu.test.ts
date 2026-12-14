import { describe, expect, it } from 'vitest';
import type { Diet, MenuDay, MenuMeal, NutritionProgram, Recipe, WeekDay } from '../types';
import {
  ajustesPorDensidad, anotarReceta, avisosDelRepaso, bonoDeCuotas, cambioAIntegral, cambiosDePlato, comidasPorMontar,
  crearSeguimiento, cumplimientoDeCuotas, cuotasDe, densidadDeReceta, empezarDia, faseDelMenu, faseDeMenu, perfilDeReceta,
  terminarDia, vetadaEnLaComida, BONO_CUOTA, BONO_CUOTA_URGENTE, PESO_DENSIDAD,
} from './repasoEnElMenu';
import { findSwapAlternatives, generateDay, generateWeek, rankCandidates, type GeneratorPrefs, type MealSlotSpec } from './menuEngine';
import { macrosDelPlato } from './menuMacros';

/** Valores por 100 g para los vínculos de prueba. */
const POR_CIEN = { kcal: 100, p: 5, hc: 15, g: 2 };

/** Receta con ingredientes en gramos (como las vinculadas del recetario). */
function receta(id: string, name: string, ingredientes: [string, number][], extra: Partial<Recipe> = {}): Recipe {
  return {
    id, ownerId: 'recetas', name, categories: [], ingredients: [], extras: [], steps: [],
    kcal: 500, macros: { carb: 60, prot: 35, fat: 13 },
    ingredientsText: ingredientes.map(([n]) => ({ name: n })) as Recipe['ingredientsText'],
    vinculo: {
      calculadoEn: '2026-12-10',
      ingredientes: ingredientes.map(([, gramos], n) => ({ n, alimentoId: `a${n}`, gramos, min: gramos, max: gramos, fijo: true, porCien: POR_CIEN })),
    },
    ...extra,
  };
}

const LENTEJAS = receta('lentejas', 'Lentejas estofadas', [['Lentejas cocidas', 150], ['Zanahoria', 60], ['Cebolla', 40]]);
const GARBANZOS = receta('garbanzos', 'Garbanzos con espinacas', [['Garbanzo cocido envasado', 120], ['Espinaca', 100]]);
const ALUBIAS = receta('alubias', 'Alubias con verduras', [['Alubia blanca cocida', 130], ['Pimiento rojo', 90]]);
const TERNERA = receta('ternera', 'Ternera con patata', [['Lomo de ternera', 130], ['Patata', 200]]);
const POLLO = receta('pollo', 'Pollo con arroz', [['Pechuga de pollo', 120], ['Arroz', 60]]);
const SALMON = receta('salmon', 'Salmón con brócoli', [['Salmón', 130], ['Brócoli', 150], ['Rábanos', 20]]);
const TOSTADA = receta('tostada', 'Tostada con hummus', [['Pan blanco', 60], ['Hummus envasado', 25], ['Tomate', 50]]);

describe('perfilDeReceta: qué lleva un plato', () => {
  it('cuenta la legumbre que es una ración, no la cucharada de hummus ni los derivados', () => {
    expect(perfilDeReceta(LENTEJAS).legumbre).toBe(true);
    expect(perfilDeReceta(TOSTADA).legumbre).toBe(false);
    expect(perfilDeReceta(receta('h', 'Tortitas', [['Harina de garbanzo', 60]])).legumbre).toBe(false);
    // La judía verde es verdura, no legumbre.
    const judias = perfilDeReceta(receta('j', 'Judías con jamón', [['Judía verde', 150]]));
    expect(judias).toMatchObject({ legumbre: false, verdura: true });
  });

  it('carne roja es ternera o cerdo en ración; el pollo y el jamón de adorno no', () => {
    expect(perfilDeReceta(TERNERA).carne).toBe(true);
    expect(perfilDeReceta(POLLO).carne).toBe(false);
    expect(perfilDeReceta(receta('s', 'Sándwich', [['Jamón serrano', 30], ['Lomo embuchado extra', 80]])).carne).toBe(false);
    expect(perfilDeReceta(SALMON)).toMatchObject({ pescado: true, carne: false, verdura: true });
  });

  it('la verdura suma entre varias y los frutos secos piden un puñado', () => {
    expect(perfilDeReceta(LENTEJAS).verdura).toBe(true);   // 60 + 40
    expect(perfilDeReceta(TOSTADA).verdura).toBe(false);   // 50 g de tomate
    expect(perfilDeReceta(receta('n', 'Yogur con nueces', [['Yogur natural', 125], ['Nueces', 15]])).frutosSecos).toBe(true);
    expect(perfilDeReceta(receta('m', 'Puré', [['Patata', 200], ['Nuez moscada', 1]])).frutosSecos).toBe(false);
  });

  it('el pan, arroz y pasta blancos se pueden servir integrales; lo que ya lo es o no tiene versión, no', () => {
    expect(perfilDeReceta(TOSTADA).blancos).toEqual([{ from: 'Pan blanco', to: 'Pan integral' }]);
    expect(perfilDeReceta(POLLO).blancos).toEqual([{ from: 'Arroz', to: 'Arroz integral' }]);
    const yaIntegral = perfilDeReceta(receta('i', 'Tostada integral', [['Pan integral', 60], ['Pan sin gluten', 30], ['Fideos de arroz', 50]]));
    expect(yaIntegral).toMatchObject({ integral: true, blancos: [] });
    // Un postre no se pasa a integral.
    expect(perfilDeReceta(receta('d', 'Natillas caseras', [['Arroz', 40]])).blancos).toEqual([]);
  });

  it('sin gramos (recetas sin vincular) se fía del nombre', () => {
    const r: Recipe = { ...LENTEJAS, id: 'sin', vinculo: undefined };
    expect(perfilDeReceta(r).legumbre).toBe(true);
  });
});

describe('cuotasDe: lo que el atleta aceptó', () => {
  it('con «no» o sin contestar no hay cuota: manda el atleta', () => {
    expect(cuotasDe({ legumbre: 'no', fruta: 'no' })).toEqual([]);
    expect(cuotasDe(undefined)).toEqual([]);
    expect(crearSeguimiento({ legumbre: 'no' }, { dias: 7 })).toBeNull();
  });

  it('legumbre: 2-3 veces para empezar, 5-6 de objetivo', () => {
    expect(cuotasDe({ legumbre: 'empezar' })[0]).toMatchObject({ id: 'legumbre', periodo: 'semana', minimo: 2, ideal: 3 });
    expect(cuotasDe({ legumbre: 'objetivo' })[0]).toMatchObject({ minimo: 5, ideal: 6 });
  });

  it('«menos carne» es una comida más de legumbre o pescado, sobre las de legumbre', () => {
    expect(cuotasDe({ carne: 'empezar' })[0]).toMatchObject({ id: 'carne', minimo: 1, ideal: 1, franjas: [3, 5] });
    const conLegumbre = cuotasDe({ legumbre: 'empezar', carne: 'empezar' }).find(c => c.id === 'carne')!;
    expect(conLegumbre).toMatchObject({ minimo: 3, ideal: 4 });
    // A quien no come carne no se le pide comer menos.
    expect(cuotasDe({ carne: 'empezar' }, 'vegano')).toEqual([]);
  });

  it('un «objetivo» que la recomendación no tiene se queda en «empezar»', () => {
    expect(cuotasDe({ fruta: 'objetivo' })[0]).toMatchObject({ id: 'fruta', nivel: 'empezar', periodo: 'dia', minimo: 2 });
  });

  it('en una semana de cinco días no se piden seis de legumbre', () => {
    const seg = crearSeguimiento({ legumbre: 'objetivo' }, { dias: 5 })!;
    expect(seg.cuotas[0]).toMatchObject({ minimo: 5, ideal: 5 });
  });
});

describe('bonoDeCuotas: cuánto empuja cada plato', () => {
  it('solo empuja lo que cuenta para una cuota pendiente', () => {
    const seg = crearSeguimiento({ legumbre: 'empezar' }, { dias: 7 })!;
    empezarDia(seg);
    expect(bonoDeCuotas(seg, perfilDeReceta(POLLO), 3)).toBe(0);
    expect(bonoDeCuotas(seg, perfilDeReceta(LENTEJAS), 3)).toBeGreaterThanOrEqual(BONO_CUOTA);
  });

  it('una al día: con legumbre a mediodía, la cena ya no la empuja', () => {
    const seg = crearSeguimiento({ legumbre: 'empezar' }, { dias: 7 })!;
    empezarDia(seg);
    anotarReceta(seg, perfilDeReceta(LENTEJAS), 3);
    expect(bonoDeCuotas(seg, perfilDeReceta(GARBANZOS), 5)).toBe(0);
  });

  it('aprieta según se acaba la semana y se apaga al llegar', () => {
    const seg = crearSeguimiento({ legumbre: 'empezar' }, { dias: 7 })!;
    const bonos: number[] = [];
    for (let d = 0; d < 6; d++) { empezarDia(seg); bonos.push(bonoDeCuotas(seg, perfilDeReceta(LENTEJAS), 3)); terminarDia(seg); }
    // Sin ninguna servida, cada día pesa más; con dos días para un mínimo de dos, a tope.
    expect(bonos[1]).toBeGreaterThan(bonos[0]);
    expect(bonos[5]).toBe(BONO_CUOTA_URGENTE);
    const hecho = crearSeguimiento({ legumbre: 'empezar' }, { dias: 7 })!;
    for (let d = 0; d < 3; d++) { empezarDia(hecho); anotarReceta(hecho, perfilDeReceta(LENTEJAS), 3); terminarDia(hecho); }
    empezarDia(hecho);
    expect(bonoDeCuotas(hecho, perfilDeReceta(LENTEJAS), 3)).toBe(0);
  });

  it('la verdura solo cuenta en la comida y en la cena', () => {
    const seg = crearSeguimiento({ verdura: 'empezar' }, { dias: 7 })!;
    empezarDia(seg);
    expect(bonoDeCuotas(seg, perfilDeReceta(SALMON), 1)).toBe(0);
    expect(bonoDeCuotas(seg, perfilDeReceta(SALMON), 5)).toBe(BONO_CUOTA);
  });

  it('una plantilla que se repite toda la semana cuenta por todos sus días', () => {
    const seg = crearSeguimiento({ legumbre: 'empezar' }, { dias: 7 })!;
    empezarDia(seg, 7);
    anotarReceta(seg, perfilDeReceta(LENTEJAS), 3);
    expect(seg.semana.get('legumbre')).toBe(7);
  });
});

describe('cambioAIntegral', () => {
  it('pasa el pan blanco a integral mientras el día lo pida, y no a quien no lo quiere', () => {
    const seg = crearSeguimiento({ integral: 'empezar' }, { dias: 7 })!;
    empezarDia(seg);
    expect(cambioAIntegral(seg, perfilDeReceta(TOSTADA))).toEqual([{ from: 'Pan blanco', to: 'Pan integral' }]);
    expect(cambioAIntegral(seg, perfilDeReceta(TOSTADA), ['integral'])).toBeNull();
    expect(cambioAIntegral(null, perfilDeReceta(TOSTADA))).toBeNull();
    anotarReceta(seg, perfilDeReceta(TOSTADA), 1, { integralPorCambio: true });
    anotarReceta(seg, perfilDeReceta(POLLO), 3, { integralPorCambio: true });
    // 1-2 comidas al día: a la tercera ya no.
    expect(cambioAIntegral(seg, perfilDeReceta(TOSTADA))).toBeNull();
  });
});

describe('cambiosDePlato: «me vale, pero sin…»', () => {
  it('lo gordo sale con un sustituto de su familia; el adorno se quita y resta sus macros', () => {
    const c = cambiosDePlato(SALMON, ['Salmón', 'Rábanos'])!;
    expect(c.swaps).toEqual([{ from: 'Salmón', to: 'Atún' }]);
    expect(c.sin).toEqual(['Rábanos']);
    // 20 g de rábanos a 100 kcal / 100 g.
    expect(c.menos).toMatchObject({ kcal: 20, hc: 3 });
  });

  it('el sustituto nunca es algo que no quiere, y prefiere lo que le gusta', () => {
    expect(cambiosDePlato(SALMON, ['Salmón'], { disliked: ['atún'] })!.swaps[0].to).toBe('Caballa');
    expect(cambiosDePlato(SALMON, ['Salmón'], { liked: ['sardina'] })!.swaps[0].to).toBe('Sardina');
  });

  it('sin nada que quitar (o si ya no lo lleva) no hace nada', () => {
    expect(cambiosDePlato(SALMON, undefined)).toBeNull();
    expect(cambiosDePlato(SALMON, ['Cilantro'])).toBeNull();
  });
});

describe('vetadaEnLaComida: «no en esta comida»', () => {
  const porComida = { '5': { noAlimentos: ['lenteja', 'garbanzo'], noTipos: ['pasta'] } };
  it('quita el alimento y el tipo de plato solo en esa franja', () => {
    expect(vetadaEnLaComida(LENTEJAS, porComida, 5)).toBe(true);
    expect(vetadaEnLaComida(LENTEJAS, porComida, 3)).toBe(false);
    expect(vetadaEnLaComida(receta('p', 'Pasta con tomate', [['Pasta en seco', 80]]), porComida, 5)).toBe(true);
    expect(vetadaEnLaComida(POLLO, porComida, 5)).toBe(false);
    expect(vetadaEnLaComida(LENTEJAS, undefined, 5)).toBe(false);
  });
});

describe('densidad según la fase', () => {
  it('kcal por gramo, contando todo lo que lleva el plato', () => {
    expect(densidadDeReceta(LENTEJAS, 500)).toBeCloseTo(2, 5);   // 250 g
    expect(densidadDeReceta({ ...LENTEJAS, vinculo: undefined }, 500)).toBeNull();
    expect(densidadDeReceta({ ...LENTEJAS, vinculo: undefined, weight: 400 }, 500)).toBeCloseTo(1.25, 5);
  });

  it('en volumen gana lo denso; en definición, lo contrario; sin fase, nada', () => {
    const cs = [{ id: 'ligera', densidad: 0.6 }, { id: 'media', densidad: 1.2 }, { id: 'densa', densidad: 2 }, { id: 'sinDato', densidad: null }];
    const vol = ajustesPorDensidad(cs, 'volumen');
    expect(vol.get('densa')).toBe(-PESO_DENSIDAD);
    expect(vol.get('ligera')).toBe(PESO_DENSIDAD);
    expect(vol.get('media')).toBe(0);
    expect(vol.has('sinDato')).toBe(false);
    const def = ajustesPorDensidad(cs, 'definicion');
    expect(def.get('ligera')).toBe(-PESO_DENSIDAD);
    expect(ajustesPorDensidad(cs, undefined).size).toBe(0);
  });

  it('la fase sale del objetivo de la fase del Road map', () => {
    expect(faseDeMenu('volumen')).toBe('volumen');
    expect(faseDeMenu('deficit_acelerado')).toBe('definicion');
    expect(faseDeMenu('mantenimiento')).toBeUndefined();
    expect(faseDeMenu('salida_deficit')).toBeUndefined();
    const program = {
      startDate: '2026-11-02',
      phases: [{ name: 'Déficit', weeks: 4, objetivo: 'deficit' }, { name: 'Volumen', weeks: 8, objetivo: 'volumen' }],
    } as unknown as NutritionProgram;
    expect(faseDelMenu(program, { semana: 2, hoy: '2026-11-10' })).toBe('definicion');
    expect(faseDelMenu(program, { semana: 6, hoy: '2026-11-10' })).toBe('volumen');
    expect(faseDelMenu(program, { hoy: '2026-12-10' })).toBe('volumen');
    expect(faseDelMenu(null, { hoy: '2026-12-10' })).toBeUndefined();
  });
});

// ─── Con el motor ────────────────────────────────────────────────────────────

const prefsBase: GeneratorPrefs = { allergies: [], disliked: [], liked: [], variety: 3 };
/** 500 kcal: lo que suman las recetas de prueba a ×1 (60 HC, 35 P, 13 G). */
const objetivo500 = { kcal: 497, p: 35, hc: 60, g: 13 };
const dieta = (id: string, veces = 1): Diet => ({
  id, athleteId: 'a@x.com', name: 'Dieta', meals: [],
  budget: { HC: 0, PROT: 0, GRASA: 0, MIX_HC: 0, MIX_GRASA: 0 },
  objetivo: { kcal: 497 * veces, p: 35 * veces, hc: 60 * veces, g: 13 * veces },
} as unknown as Diet);
const SEMANA: Partial<Record<WeekDay, string>> = { mon: 'd', tue: 'd', wed: 'd', thu: 'd', fri: 'd', sat: 'd', sun: 'd' };
const COMIDA: MealSlotSpec[] = [{ slot: 3, name: 'Comida', pct: 100 }];
/** Siete platos sin legumbre (cada uno de un tipo, para que la variedad no
 *  decida) y tres de legumbre al final: sin cuota no sale ninguna. */
const POOL_COMIDA = [
  ...['Ensalada de pollo', 'Arroz con pollo', 'Pasta con pollo', 'Tortilla con pollo', 'Crema de pollo', 'Pollo asado', 'Tostada de pollo']
    .map((nombre, i) => receta(`pollo-${i}`, nombre, [['Pechuga de pollo', 120], ['Patata', 80]])),
  LENTEJAS, GARBANZOS, ALUBIAS,
];
const idsDeLegumbre = new Set(['lentejas', 'garbanzos', 'alubias']);
const legumbresDe = (days: MenuDay[]) => days.flatMap(d => d.meals).filter(m => idsDeLegumbre.has(m.recipeId)).length;
const semana = (prefs: Partial<GeneratorPrefs>, extra: { batch?: boolean; slots?: MealSlotSpec[]; pools?: Record<number, Recipe[]>; diets?: Diet[] } = {}) => generateWeek({
  schedule: SEMANA, diets: extra.diets ?? [dieta('d')], slots: extra.slots ?? COMIDA, pools: extra.pools ?? { 3: POOL_COMIDA },
  foods: [], prefs: { ...prefsBase, ...prefs }, batch: extra.batch,
});

describe('el generador cumple las cuotas de la semana', () => {
  it('sin recomendaciones (o con «no») el menú sale como siempre', () => {
    expect(legumbresDe(semana({}))).toBe(0);
    expect(legumbresDe(semana({ recomendaciones: { legumbre: 'no' } }))).toBe(0);
  });

  it('legumbre «para empezar»: 3 veces en la semana, no más', () => {
    const days = semana({ recomendaciones: { legumbre: 'empezar' } });
    expect(legumbresDe(days)).toBe(3);
    const c = cumplimientoDeCuotas(days, new Map(POOL_COMIDA.map(r => [r.id, r])), { legumbre: 'empezar' });
    expect(c[0]).toMatchObject({ id: 'legumbre', hecho: 3, de: 2, cumple: true, pide: '2-3 veces a la semana' });
  });

  it('legumbre «objetivo»: casi a diario, aunque haya que repetir plato', () => {
    expect(legumbresDe(semana({ recomendaciones: { legumbre: 'objetivo' } }))).toBeGreaterThanOrEqual(5);
  });

  it('una legumbre que no quiere no entra por la cuota', () => {
    const days = semana({ recomendaciones: { legumbre: 'empezar' }, dislikedRecipeIds: ['lentejas', 'garbanzos'], disliked: ['alubia'] });
    expect(legumbresDe(days)).toBe(0);
  });

  it('«menos carne»: entra una comida de pescado sin tocar nada más', () => {
    const pool = [...POOL_COMIDA.slice(0, 7), TERNERA, SALMON];
    const sin = semana({}, { pools: { 3: pool } });
    expect(sin.flatMap(d => d.meals).some(m => m.recipeId === 'salmon')).toBe(false);
    const con = semana({ recomendaciones: { carne: 'empezar' } }, { pools: { 3: pool } });
    expect(con.flatMap(d => d.meals).filter(m => m.recipeId === 'salmon')).toHaveLength(1);
  });

  it('integral: el pan blanco del plato sale integral, una o dos veces al día', () => {
    const slots: MealSlotSpec[] = [{ slot: 1, name: 'Desayuno', pct: 34 }, { slot: 3, name: 'Comida', pct: 33 }, { slot: 5, name: 'Cena', pct: 33 }];
    const pan = (id: string) => receta(id, `Bocadillo ${id}`, [['Pan blanco', 80], ['Pechuga de pavo', 60]]);
    const pools = { 1: [pan('p1')], 3: [pan('p3')], 5: [pan('p5')] };
    const [lunes] = semana({ recomendaciones: { integral: 'empezar' } }, { slots, pools, diets: [dieta('d', 3)] });
    const integrales = lunes.meals.filter(m => m.ingredientSwaps?.some(s => s.to === 'Pan integral'));
    expect(integrales).toHaveLength(2);
    expect(semana({}, { slots, pools, diets: [dieta('d', 3)] })[0].meals.every(m => !m.ingredientSwaps)).toBe(true);
  });

  it('con variedad 1 (el mismo día repetido) la plantilla cuenta por toda la semana', () => {
    const days = semana({ recomendaciones: { legumbre: 'empezar' }, variety: 1 });
    expect(legumbresDe(days)).toBe(7);
  });

  it('en batch cooking la cuota también elige el plato de la tanda', () => {
    const days = semana({ recomendaciones: { legumbre: 'empezar' } }, { batch: true });
    expect(legumbresDe(days)).toBe(7);
  });
});

describe('el generador respeta lo demás del repaso', () => {
  it('«no en esta comida»: fuera de la cena, pero no de la comida', () => {
    const pool = [LENTEJAS, ...['a', 'b', 'c', 'd', 'e'].map(x => receta(`p-${x}`, `Pollo ${x}`, [['Pechuga de pollo', 120]]))];
    const prefs: GeneratorPrefs = { ...prefsBase, favoriteRecipeIds: ['lentejas'], arranque: { si: [], no: [], porComida: { '5': { noAlimentos: ['lenteja'] } } } };
    expect(rankCandidates(pool, objetivo500, prefs, new Set(), { franja: 3 })[0].recipe.id).toBe('lentejas');
    const cena = rankCandidates(pool, objetivo500, prefs, new Set(), { franja: 5 });
    expect(cena.some(c => c.recipe.id === 'lentejas')).toBe(false);
    // Si dejara la comida sin recetas, se vuelve a admitir (como los «no me gusta»).
    expect(rankCandidates([LENTEJAS], objetivo500, prefs, new Set(), { franja: 5 })).toHaveLength(1);
  });

  it('«no en esta comida» también vale al cambiar de plato', () => {
    const meal: MenuMeal = { id: 'mon_m1', slot: 5, name: 'Cena', recipeId: 'x', recipeName: 'X', scale: 1, exch: { HC: 0, PROT: 0, GRASA: 0 }, macros: objetivo500, kcal: 497, complements: [] };
    const day: MenuDay = { day: 'mon', dietId: 'd', target: { HC: 0, PROT: 0, GRASA: 0 }, objetivo: objetivo500, meals: [meal] };
    const pool = [LENTEJAS, ...['a', 'b', 'c', 'd', 'e'].map(x => receta(`p-${x}`, `Pollo ${x}`, [['Pechuga de pollo', 120]]))];
    const prefs: GeneratorPrefs = { ...prefsBase, arranque: { si: [], no: [], porComida: { '5': { noTipos: ['legumbre'] } } } };
    expect(findSwapAlternatives(day, 'mon_m1', pool, prefs).some(c => c.recipe.id === 'lentejas')).toBe(false);
    expect(findSwapAlternatives(day, 'mon_m1', pool, prefsBase).some(c => c.recipe.id === 'lentejas')).toBe(true);
  });

  it('«con cambios»: el plato sale con el sustituto, sin el adorno y con sus macros de menos', () => {
    const prefs: GeneratorPrefs = { ...prefsBase, arranque: { si: ['salmon'], no: [], cambios: { salmon: ['Salmón', 'Rábanos'] } } };
    const dia = generateDay({ day: 'mon', diet: dieta('d'), slots: COMIDA, pools: { 3: [SALMON] }, foods: [], prefs, usedIds: new Set() });
    const [plato] = dia.meals;
    expect(plato.ingredientSwaps).toEqual([{ from: 'Salmón', to: 'Atún' }]);
    expect(plato.sinIngredientes).toEqual(['Rábanos']);
    expect(macrosDelPlato(plato).hc).toBe(57);   // 60 − 3 de los rábanos
    // A otro atleta la misma receta le sale entera.
    const normal = generateDay({ day: 'mon', diet: dieta('d'), slots: COMIDA, pools: { 3: [SALMON] }, foods: [], prefs: prefsBase, usedIds: new Set() });
    expect(normal.meals[0].sinIngredientes).toBeUndefined();
    expect(normal.meals[0].ingredientSwaps).toBeUndefined();
  });

  it('«siempre como lo mismo»: avisa de la comida que el coach aún no ha montado', () => {
    const slots = [{ slot: 1, name: 'Desayuno' }, { slot: 3, name: 'Comida' }];
    const comeSiempre = { '1': 'Tostadas con tomate y café', '4': 'Un yogur' };
    expect(comidasPorMontar(comeSiempre, slots)).toEqual([{ franja: 1, comida: 'Desayuno', texto: 'Tostadas con tomate y café' }]);
    // Si el coach ya la cerró a medida, no hay nada que avisar.
    expect(comidasPorMontar(comeSiempre, slots, sl => sl.slot === 1)).toEqual([]);
  });

  it('los avisos juntan lo que hay que montar a mano y las cuotas que no han salido', () => {
    const days = semana({});
    const avisos = avisosDelRepaso({
      days, recetasPorId: new Map(POOL_COMIDA.map(r => [r.id, r])), recomendaciones: { legumbre: 'empezar', fruta: 'no' },
      comeSiempre: { '3': 'Arroz con pollo' }, slots: COMIDA,
    });
    expect(avisos).toEqual([
      'Comida: dijo que siempre come «Arroz con pollo». Está rellena con recetas: móntala a medida.',
      'Legumbre: 0 de 2 veces esta semana (aceptó 2-3 veces a la semana).',
    ]);
    const cumplido = semana({ recomendaciones: { legumbre: 'empezar' } });
    expect(avisosDelRepaso({ days: cumplido, recetasPorId: new Map(POOL_COMIDA.map(r => [r.id, r])), recomendaciones: { legumbre: 'empezar' } })).toEqual([]);
  });
});

describe('el generador mira la fase', () => {
  // Mismos macros, distinto peso: la densa pesa 250 g; la ligera, 600.
  const DENSA = receta('densa', 'Pasta con pesto', [['Pasta en seco', 100], ['Pesto', 150]]);
  const LIGERA = receta('ligera', 'Crema de calabaza con pollo', [['Calabaza', 400], ['Pechuga de pollo', 200]]);
  const MEDIA = receta('media', 'Pollo con patata', [['Pechuga de pollo', 150], ['Patata', 250]]);

  it('en volumen prefiere el plato denso; en definición, el ligero; sin fase, el orden de siempre', () => {
    const pool = [MEDIA, LIGERA, DENSA];
    const primero = (fase?: GeneratorPrefs['fase']) => rankCandidates(pool, objetivo500, { ...prefsBase, fase }, new Set(), { franja: 3 })[0].recipe.id;
    expect(primero('volumen')).toBe('densa');
    expect(primero('definicion')).toBe('ligera');
    expect(primero()).toBe('media');
  });

  it('en volumen la legumbre va a media ración y lo que falta pasa a la cena', () => {
    const slots: MealSlotSpec[] = [{ slot: 3, name: 'Comida', pct: 50 }, { slot: 5, name: 'Cena', pct: 50 }];
    const pools = { 3: [LENTEJAS], 5: [MEDIA] };
    const dia = (fase?: GeneratorPrefs['fase']) => generateDay({
      day: 'mon', diet: dieta('d', 4), slots, pools, foods: [], prefs: { ...prefsBase, fase }, usedIds: new Set(),
    });
    const normal = dia();
    expect(normal.meals[0]).toMatchObject({ recipeId: 'lentejas', scale: 2 });
    expect(normal.meals[0].mediaRacion).toBeUndefined();
    const volumen = dia('volumen');
    expect(volumen.meals[0]).toMatchObject({ recipeId: 'lentejas', scale: 1, mediaRacion: true });
    // La cena recoge la otra mitad: el día sigue sumando lo mismo.
    expect(volumen.meals[1].scale).toBe(3);
    const kcal = (d: MenuDay) => d.meals.reduce((s, m) => s + m.kcal, 0);
    expect(kcal(volumen)).toBe(kcal(normal));
  });

  it('la media ración no aplica en la última comida del día (nadie recogería el resto) ni fuera de volumen', () => {
    const cena = rankCandidates([LENTEJAS], { kcal: 994, p: 70, hc: 120, g: 26 }, { ...prefsBase, fase: 'volumen' }, new Set(), { franja: 5, ultimaDelDia: true });
    expect(cena[0]).toMatchObject({ scale: 2 });
    expect(cena[0].mediaRacion).toBeUndefined();
    const definicion = rankCandidates([LENTEJAS], { kcal: 994, p: 70, hc: 120, g: 26 }, { ...prefsBase, fase: 'definicion' }, new Set(), { franja: 3 });
    expect(definicion[0].mediaRacion).toBeUndefined();
  });

  it('en volumen la legumbre no se quita: la cuota sigue saliendo, a media ración', () => {
    const slots: MealSlotSpec[] = [{ slot: 3, name: 'Comida', pct: 50 }, { slot: 5, name: 'Cena', pct: 50 }];
    const cenas = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(x => receta(`cena-${x}`, `Pollo ${x}`, [['Pechuga de pollo', 150], ['Patata', 250]]));
    const days = semana({ recomendaciones: { legumbre: 'empezar' }, fase: 'volumen' }, { slots, pools: { 3: POOL_COMIDA, 5: cenas }, diets: [dieta('d', 4)] });
    const deLegumbre = days.flatMap(d => d.meals).filter(m => idsDeLegumbre.has(m.recipeId));
    expect(deLegumbre).toHaveLength(3);
    expect(deLegumbre.every(m => m.mediaRacion)).toBe(true);
  });
});

describe('ingestaMontada', () => {
  it('una comida con recetas elegidas o solo fruta ya la montó el coach', async () => {
    const { ingestaMontada } = await import('./repasoEnElMenu');
    expect(ingestaMontada({})).toBe(false);
    expect(ingestaMontada({ fruta: 'mas' })).toBe(false);
    expect(ingestaMontada({ fruta: 'solo' })).toBe(true);
    expect(ingestaMontada({ recetas: { ids: ['a'] } })).toBe(true);
  });
});
