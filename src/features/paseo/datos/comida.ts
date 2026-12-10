import type { Macros, MenuComplement, MenuDay, MenuMeal, Recipe, WeekDay, WeeklyMenu } from '../../../types';
import type { AlimentoCatalogo } from '../../../utils/catalogoAlimentos';
import { macrosDeLaComida } from '../../../utils/menuMacros';
import { redondearMacros, sumarMacros } from '../../../utils/macros';
import { OWNER_RECETARIO } from '../../../db/recetasHidratacion';
import { EMAIL, HOY } from './atleta';
import { DIETA } from './nutricion';

/* El menú semanal, las recetas y el catálogo de alimentos del atleta de
   ejemplo. Las recetas van «vinculadas al catálogo» (con los valores por 100 g
   de cada ingrediente): es lo que deja subir y bajar sus gramos y ver cómo se
   recalculan las calorías, que es justo lo que el paseo quiere enseñar. */

type PorCien = [kcal: number, p: number, hc: number, g: number, palanca?: 'proteina' | 'hc' | 'grasa'];

const receta = (
  id: string, name: string, kcal: number, p: number, hc: number, g: number, minutos: number, franjas: number[],
  ingredientes: [string, number][], pasos: string[], porCien: PorCien[],
): Recipe => ({
  id, ownerId: OWNER_RECETARIO, name, categories: [], ingredients: [], extras: [], steps: [], kcal, cookingTime: minutos,
  intakeTypes: franjas, macros: { carb: hc, prot: p, fat: g },
  vinculo: {
    calculadoEn: HOY,
    ingredientes: ingredientes.map(([, q], n) => ({
      n, alimentoId: `pz_${id}_${n}`, gramos: q, min: Math.round(q * 0.5), max: q * 2,
      porCien: { kcal: porCien[n][0], p: porCien[n][1], hc: porCien[n][2], g: porCien[n][3] },
      ...(porCien[n][4] ? { palanca: porCien[n][4] } : {}),
    })),
  },
  ingredientsText: ingredientes.map(([n, q]) => ({ name: n, quantity: q })),
  stepsText: pasos.map((description, i) => ({ position: i + 1, description })),
}) as unknown as Recipe;

export const RECETAS: Recipe[] = [
  receta('pz_r_des', 'Tostadas con huevo revuelto y aguacate', 430, 24, 38, 20, 10, [1],
    [['Pan integral', 80], ['Huevo', 120], ['Aguacate', 50], ['Aceite de oliva', 5]],
    ['Tuesta el pan.', 'Haz el revuelto a fuego suave con el aceite.', 'Monta la tostada con el aguacate chafado y el huevo encima.'],
    [[250, 9, 45, 3, 'hc'], [150, 13, 1, 11, 'proteina'], [160, 2, 9, 15, 'grasa'], [900, 0, 0, 100]]),
  receta('pz_r_com', 'Arroz con pollo y verduras', 690, 52, 82, 16, 25, [3, 5],
    [['Arroz basmati', 90], ['Pechuga de pollo', 180], ['Pimiento rojo', 80], ['Calabacín', 100], ['Aceite de oliva', 10]],
    ['Cuece el arroz.', 'Saltea el pollo en dados con las verduras.', 'Mézclalo todo y sirve.'],
    [[350, 8, 77, 1, 'hc'], [110, 23, 0, 2, 'proteina'], [30, 1, 6, 0.3], [17, 1.2, 3, 0.3], [900, 0, 0, 100, 'grasa']]),
  receta('pz_r_mer', 'Yogur griego con nueces', 250, 20, 14, 13, 2, [2, 4],
    [['Yogur griego natural', 250], ['Nueces', 15]],
    ['Sirve el yogur con las nueces por encima.'],
    [[62, 7, 4, 2, 'proteina'], [650, 15, 4, 65, 'grasa']]),
  receta('pz_r_cen', 'Salmón con patata y brócoli', 610, 40, 45, 30, 25, [3, 5],
    [['Salmón', 160], ['Patata', 250], ['Brócoli', 150], ['Aceite de oliva', 5]],
    ['Cuece la patata y el brócoli.', 'Marca el salmón a la plancha, tres minutos por lado.', 'Sirve con un hilo de aceite.'],
    [[200, 20, 0, 13, 'proteina'], [80, 2, 17, 0.1, 'hc'], [34, 2.8, 4, 0.4], [900, 0, 0, 100, 'grasa']]),
  receta('pz_r_pasta', 'Pasta con atún y tomate', 700, 50, 82, 18, 15, [3, 5],
    [['Pasta', 100], ['Atún al natural', 160], ['Tomate triturado', 150], ['Aceite de oliva', 10]],
    ['Cuece la pasta.', 'Mezcla con el atún y el tomate.'],
    [[350, 12, 72, 1.5, 'hc'], [110, 25, 0, 1, 'proteina'], [30, 1.5, 5, 0.2], [900, 0, 0, 100, 'grasa']]),
];

/* El recetario de ejemplo: las cinco de arriba, con todo su detalle, y un
   surtido por franja para que «Descubrir» tenga con qué llenar sus filas. */
const plato = (franja: number) => ([name, ...ings]: string[], i: number): Recipe => ({
  id: `pz_q${franja}_${i}`, ownerId: OWNER_RECETARIO, name, categories: [], ingredients: [], extras: [], steps: [],
  kcal: 320 + (i % 5) * 70, cookingTime: [10, 15, 20, 25, 35][i % 5], intakeTypes: [franja],
  macros: { carb: 30 + (i % 6) * 9, prot: 22 + (i % 4) * 8, fat: 9 + (i % 3) * 6 },
  ingredientsText: ings.map(n => ({ name: n, quantity: 100 })),
  stepsText: [{ position: 1, description: 'Prepara los ingredientes.' }, { position: 2, description: 'Cocina y sirve.' }],
}) as unknown as Recipe;

export const RECETARIO: Recipe[] = [
  ...RECETAS,
  ...[
    ['Gachas de avena con plátano', 'Avena', 'Leche', 'Plátano'], ['Tortitas de avena y claras', 'Avena', 'Claras', 'Plátano'],
    ['Yogur griego con frutos rojos', 'Yogur griego', 'Fresa', 'Arándano'], ['Tostada de jamón y tomate', 'Pan', 'Jamón serrano', 'Tomate'],
    ['Tortilla francesa con pan', 'Huevo', 'Pan'], ['Porridge de chocolate', 'Avena', 'Cacao', 'Leche'],
  ].map(plato(1)),
  ...[
    ['Batido de proteínas con plátano', 'Proteína en polvo', 'Plátano', 'Leche'], ['Fruta con queso fresco', 'Manzana', 'Queso fresco'],
    ['Sándwich de atún', 'Pan de molde', 'Atún'], ['Tortitas de arroz con crema de cacahuete', 'Tortitas de arroz', 'Crema de cacahuete'],
  ].map(plato(2)),
  ...[
    ['Lentejas estofadas con verduras', 'Lentejas', 'Zanahoria'], ['Merluza en salsa verde', 'Merluza', 'Guisantes'],
    ['Garbanzos con espinacas', 'Garbanzos', 'Espinacas'], ['Pasta boloñesa', 'Pasta', 'Ternera picada', 'Tomate'],
    ['Wok de pollo con arroz', 'Pollo', 'Arroz', 'Pimiento'], ['Pollo al curry con arroz', 'Pollo', 'Arroz', 'Leche de coco'],
    ['Fajitas de pollo', 'Pollo', 'Tortilla de trigo', 'Pimiento'], ['Ensalada de atún y patata', 'Atún', 'Patata', 'Lechuga'],
  ].map(plato(3)),
  // Merienda también: «Encajan en tu…» propone para la PRÓXIMA comida según la
  // hora, y sin recetas de esa franja la fila no sale (se vio a las 16:00).
  ...[
    ['Bocadillo de pavo y queso fresco', 'Pan', 'Pavo', 'Queso fresco'], ['Bowl de yogur, avena y fruta', 'Yogur', 'Avena', 'Plátano'],
    ['Tostada de atún y tomate', 'Pan', 'Atún', 'Tomate'], ['Batido de leche, plátano y avena', 'Leche', 'Plátano', 'Avena'],
  ].map(plato(4)),
  ...[
    ['Tortilla de calabacín con ensalada', 'Huevo', 'Calabacín'], ['Merluza al vapor con verduras', 'Merluza', 'Brócoli'],
    ['Pechuga de pollo con boniato', 'Pechuga de pollo', 'Boniato'], ['Revuelto de gambas y espárragos', 'Huevo', 'Gambas', 'Espárragos'],
    ['Crema de verduras con pollo', 'Calabacín', 'Pollo'], ['Dorada al horno con patata', 'Dorada', 'Patata'],
  ].map(plato(5)),
];

const PLATANO: MenuComplement = {
  foodLabel: 'Plátano', category: 'HC', quantity: 0, alimentoId: 'platano', gramos: 120, piezas: 1, unidad: 'unidad',
  macros: { kcal: 107, p: 1.3, hc: 24, g: 0.4 },
} as MenuComplement;

const DIAS: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const HOY_DIA = DIAS[(new Date(`${HOY}T12:00:00`).getDay() + 6) % 7];

function comida(d: WeekDay, n: number, slot: number, name: string, r: Recipe, complements: MenuComplement[] = []): MenuMeal {
  const macros: Macros = { kcal: r.kcal!, p: r.macros!.prot, hc: r.macros!.carb, g: r.macros!.fat };
  const meal = {
    id: `${d}_m${n}`, slot, name, recipeId: r.id, recipeName: r.name, scale: 1,
    macros, exch: { HC: 0, PROT: 0, GRASA: 0 }, kcal: 0, complements,
  } as MenuMeal;
  const total = redondearMacros(macrosDeLaComida(meal));
  return { ...meal, kcal: total.kcal, objetivoMacros: total };
}

function diaDe(d: WeekDay): MenuDay {
  const meals = [
    comida(d, 1, 1, 'Desayuno', RECETAS[0]),
    // El mismo plato todos los días: el paso del paseo que señala la comida
    // de HOY tiene que encontrarla sea el día de la semana que sea.
    comida(d, 2, 3, 'Comida', RECETAS[1]),
    comida(d, 3, 4, 'Merienda', RECETAS[2], [PLATANO]),
    comida(d, 4, 5, 'Cena', RECETAS[3]),
  ];
  return {
    day: d, dietId: DIETA.id, dietName: DIETA.name, target: { HC: 0, PROT: 0, GRASA: 0 },
    objetivo: redondearMacros(sumarMacros(...meals.map(macrosDeLaComida))), meals,
  } as MenuDay;
}

export const MENU: WeeklyMenu = {
  id: 'pz_menu', athleteId: EMAIL, status: 'published', name: 'Tu menú de esta semana', createdAt: HOY, publishedAt: HOY,
  varietyLevel: 1, days: DIAS.map(d => diaDe(d)), swapHistory: [],
} as WeeklyMenu;

const alimento = (id: string, nombre: string, kcal: number, p: number, hc: number, g: number, unidad?: [string, number], estado?: string): AlimentoCatalogo => ({
  id, nombre, ...(estado ? { estado } : {}), porCien: { kcal, p, hc, g }, fuente: 'BEDCA',
  ...(unidad ? { unidad: { nombre: unidad[0], gramos: unidad[1] } } : {}),
}) as AlimentoCatalogo;

export const CATALOGO: AlimentoCatalogo[] = [
  alimento('arroz', 'Arroz blanco', 130, 2.7, 28, 0.3, undefined, 'cocido'),
  alimento('pollo', 'Pechuga de pollo', 110, 23, 0, 2, undefined, 'crudo'),
  alimento('platano', 'Plátano', 94, 1.2, 20, 0.3, ['unidad mediana', 120]),
  alimento('huevo', 'Huevo', 150, 13, 1, 11, ['huevo', 60]),
  alimento('pan', 'Pan integral', 250, 9, 45, 3, ['rebanada', 30]),
  alimento('yogur', 'Yogur griego natural', 97, 9, 4, 5, ['yogur', 125]),
  alimento('avena', 'Copos de avena', 375, 13, 60, 7),
  alimento('aove', 'Aceite de oliva virgen extra', 900, 0, 0, 100, ['cucharada', 10]),
  alimento('salmon', 'Salmón', 182, 20, 0, 11, undefined, 'crudo'),
  alimento('patata', 'Patata', 77, 2, 17, 0.1, undefined, 'cocida'),
  alimento('manzana', 'Manzana', 52, 0.3, 12, 0.2, ['unidad', 180]),
  alimento('nueces', 'Nueces', 654, 15, 7, 65, ['puñado', 20]),
];
