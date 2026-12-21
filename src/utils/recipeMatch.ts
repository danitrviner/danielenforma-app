import type { Recipe, BudgetVec, DietType, FoodCategory, WeekDay, Macros } from '../types.js';
import { macrosDeReceta } from './macrosDeReceta.js';
import { type ListaDeMenu } from './accesoARecetas.js';
import { aplicarSeleccion, type PaqueteDeRecetas, type SeleccionDeRecetas } from './seleccionDeRecetas.js';
import { recetasOcultas, type AmbitoDeRegla, type ReglaDeReceta } from './reglasDeReceta.js';
import { superaElTiempo } from './tiempoDeReceta.js';
import { ingredientMatch, violatesDietType } from './foodPrefs.js';
import { violatesHealthConditions } from './dietaryRestrictions.js';
import { normalizarTexto } from './busqueda.js';
import { dishType, DishType } from './dishTypes.js';
import { GRAMS_PER_EXCHANGE } from './nutritionConstants.js';
import { snapExchanges } from './exchangeRounding.js';

// Generic L1 distance between a target and an actual macro/exchange vector.
// Shared by menuEngine's recipe ranking (HC/PROT/GRASA exchange fit) and the
// "Cambiar comida" recipe swap — same math, two vector shapes, hence the
// generic Record<string, number> signature.
export function fitScore(target: Record<string, number>, actual: Record<string, number>): number {
  return Object.keys(target).reduce((sum, key) => sum + Math.abs((target[key] ?? 0) - (actual[key] ?? 0)), 0);
}

const EMPTY: BudgetVec = { HC: 0, PROT: 0, GRASA: 0 };

/**
 * Intercambios de una receta, venga de donde venga.
 *
 * Tres orígenes distintos en la app y ninguno estaba unificado:
 *  1. Recetario importado → campo `exchanges` ya calculado.
 *  2. Recetas del constructor (coach/atleta) → lista `ingredients` con categoría
 *     y cantidad, incluyendo las mixtas (MIX_HC = ½PROT+½HC).
 *  3. Recetas antiguas sin ninguna de las dos → se derivan de los gramos.
 */
export function recipeExchanges(recipe: Recipe): BudgetVec {
  if (recipe.exchanges) {
    return { HC: recipe.exchanges.HC ?? 0, PROT: recipe.exchanges.PROT ?? 0, GRASA: recipe.exchanges.GRASA ?? 0 };
  }

  const ingredients = recipe.ingredients ?? [];
  if (ingredients.length > 0) {
    const v = { ...EMPTY };
    for (const ing of ingredients) {
      const qty = ing.quantity ?? 0;
      const cat: FoodCategory = ing.category;
      if (cat === 'MIX_HC')          { v.HC    += qty * 0.5; v.PROT += qty * 0.5; }
      else if (cat === 'MIX_GRASA')  { v.GRASA += qty * 0.5; v.PROT += qty * 0.5; }
      else if (cat === 'HC' || cat === 'PROT' || cat === 'GRASA') { v[cat] += qty; }
    }
    return snapExchanges(v);
  }

  if (recipe.macros) {
    const quarter = (n: number) => Math.round(n / 0.25) * 0.25;
    return snapExchanges({
      HC:    quarter((recipe.macros.carb ?? 0) / GRAMS_PER_EXCHANGE.HC),
      PROT:  quarter((recipe.macros.prot ?? 0) / GRAMS_PER_EXCHANGE.PROT),
      GRASA: quarter((recipe.macros.fat  ?? 0) / GRAMS_PER_EXCHANGE.GRASA),
    });
  }

  return EMPTY;
}

/** Preferencias y restricciones del atleta que condicionan qué se le puede ofrecer. */
export interface AlternativePrefs {
  /** Filtro DURO. Una receta con un ingrediente que coincida nunca se ofrece. */
  allergies?: string[];
  /** Filtro DURO por condición de salud (celiaquía, intolerancias, embarazo…).
   *  Códigos del recetario, ver `utils/dietaryRestrictions.ts`. */
  conditions?: number[];
  /** Filtro duro: recetas que el atleta marcó "no me gusta". */
  dislikedRecipeIds?: string[];
  /** Filtro duro: tipos de plato que el atleta excluyó de su menú. */
  excludedDishTypes?: DishType[];
  /** Filtro duro: vegano/vegetariano. */
  dietType?: DietType;
  /** Filtro duro: minutos máximos de cocina. */
  cookingMaxTime?: number;
  /** Señal blanda: penaliza (no excluye) alimentos que no le gustan. */
  dislikedFoods?: string[];
  /** Señal blanda: prima alimentos que sí le gustan. */
  likedFoods?: string[];
  /** Señal blanda: prima sus recetas favoritas. */
  favoriteRecipeIds?: string[];
  /** Señal blanda: prima las favoritas del coach (Biblioteca › Recetas). */
  favoritasDelCoach?: string[];
  /** Señal blanda: prima los tipos de plato que prefiere. */
  preferredDishTypes?: DishType[];
  /** Señal blanda: prima las Rápidas (pidió recetas de supervivencia). */
  quiereRapidas?: boolean;
  /** Filtro duro: recetas que el COACH esconde a este atleta (todos o algunos días). */
  recetasOcultas?: ReglaDeReceta[];
  /** Recetas con las que el coach trabaja con este atleta; ausente = todas. */
  listaMenu?: ListaDeMenu;
  /** Filtros del coach por dieta (seleccionDeRecetas.ts); ganan a `listaMenu`. */
  seleccion?: SeleccionDeRecetas;
  paquetes?: PaqueteDeRecetas[];
}

export interface AlternativeOptions {
  prefs?: AlternativePrefs;
  /**
   * Desviación máxima admitida en kcal, en centenas (0,5 = 50 kcal, el valor
   * por defecto). Se mantiene la escala de cuando se medía en intercambios.
   */
  maxTotalDrift?: number;
  /** Momento del día (intakeType 1-5). Si se pasa, solo recetas aptas para ese momento. */
  intakeType?: number;
  /** Cuántas devolver. Por defecto 30. */
  limit?: number;
  /** Repartir el resultado entre tipos de plato distintos. Por defecto sí. */
  diversify?: boolean;
  /** Día(s) al que sirve la alternativa; sin él, solo cuentan las reglas de «todos los días». */
  dias?: WeekDay[];
  /** Dónde se ofrecen: por defecto «cambios» (cambiar comida); el recetario pasa `recetario`. */
  ambito?: AmbitoDeRegla;
  /** Dieta del día: decide qué filtros de `prefs.seleccion` mandan. */
  dietId?: string | null;
  /** Texto de búsqueda libre sobre el nombre. */
  search?: string;
  /** Las recetas que el coach cerró para esa comida: solo se ofrecen esas, y
   *  todas (sin margen de kcal ni filtros de gusto: las eligió él). Alergias,
   *  salud y tipo de dieta siguen mandando, como en el menú (`rankCerradas`). */
  soloEstas?: ReadonlySet<string>;
  /** Solo recetas aptas para tupper. */
  onlyTupper?: boolean;
}

export interface RecipeAlternative {
  recipe: Recipe;
  dishType: DishType;
  /** Sus kcal y gramos (utils/macrosDeReceta.ts). */
  macros: Macros;
  /** Diferencia absoluta de kcal respecto a la receta origen. */
  kcalDrift: number;
  /** Menor es mejor. */
  score: number;
}

function matchesIntake(recipe: Recipe, intakeType?: number): boolean {
  if (intakeType == null) return true;
  if (recipe.intakeTypes && recipe.intakeTypes.length > 0) return recipe.intakeTypes.includes(intakeType);
  if (recipe.categories?.includes('Desayuno')) return intakeType === 1;
  if (recipe.categories?.includes('Cena')) return intakeType === 5;
  return true;
}

const norm = normalizarTexto;   // ver utils/busqueda: un solo criterio para toda la app

/**
 * Busca recetas que puedan sustituir a `source` sin romper la dieta del atleta.
 *
 * Sustituye a la antigua `findSimilarRecipes`, que emparejaba por ±10% de kcal y
 * ordenaba por *reparto porcentual* de macros. Eso tenía tres problemas graves:
 *
 *  1. No miraba alergias ni preferencias: podía ofrecer un plato con un alérgeno.
 *  2. Ordenar por reparto porcentual hace que a un batido solo se parezcan otros
 *     batidos (mismo perfil hiper-carbohidratado), así que la lista salía toda
 *     del mismo tipo — la queja de "solo me ofrece batidos".
 *  3. El % de macros no significa nada en el sistema de intercambios del coach.
 *
 * Ahora empareja por el TOTAL de intercambios, que es lo que de verdad tiene que
 * cuadrar (1 intercambio ≈ 100 kcal en los tres macros), y reparte el resultado
 * entre tipos de plato para que el atleta vea opciones genuinamente distintas.
 */
export function findRecipeAlternatives(
  source: Recipe,
  pool: Recipe[],
  options: AlternativeOptions = {},
): RecipeAlternative[] {
  const {
    prefs = {},
    maxTotalDrift = 0.5,
    intakeType,
    limit = 30,
    diversify = true,
    search,
    onlyTupper,
    dias,
    ambito = 'cambios',
    dietId,
    soloEstas,
  } = options;

  // 10-2026: se empareja por kcal y gramos. Mismas proporciones que antes con
  // intercambios: el margen por defecto (½ intercambio) son 50 kcal, y el
  // desglose pesa cada macro por lo que valía un intercambio de ella.
  const sourceM = macrosDeReceta(source);
  if (sourceM.kcal <= 0) return [];
  const maxKcalDrift = maxTotalDrift * 100;

  const disliked = new Set(prefs.dislikedRecipeIds ?? []);
  const favorites = new Set(prefs.favoriteRecipeIds ?? []);
  const delCoach = new Set(prefs.favoritasDelCoach ?? []);
  const excludedDish = new Set(prefs.excludedDishTypes ?? []);
  const preferredDish = new Set(prefs.preferredDishTypes ?? []);
  const allergies = prefs.allergies ?? [];
  const ocultasPorElCoach = recetasOcultas(prefs.recetasOcultas, ambito, dias);
  const nSearch = search ? norm(search) : null;

  const scored: RecipeAlternative[] = [];

  const { pool: enLista, conTiempo } = soloEstas
    ? { pool: pool.filter(r => soloEstas.has(r.id)), conTiempo: true }
    : aplicarSeleccion(pool, prefs, { dietId, dias, ambito });
  for (const r of enLista) {
    if (r.id === source.id) continue;

    if (soloEstas) {
      if (allergies.some(f => ingredientMatch(r, f)) || violatesHealthConditions(r, prefs.conditions) || violatesDietType(r, prefs.dietType)) continue;
      if (nSearch && !norm(r.name).includes(nSearch)) continue;
      const m = macrosDeReceta(r);
      if (m.kcal <= 0) continue;
      const kcalDrift = Math.abs(m.kcal - sourceM.kcal);
      scored.push({ recipe: r, dishType: dishType(r), macros: m, kcalDrift, score: kcalDrift / 100 - (favorites.has(r.id) ? 3 : 0) });
      continue;
    }

    // ── Filtros duros ────────────────────────────────────────────────────────
    // Las alergias van primero y no las relaja ninguna opción: ofrecer un
    // alérgeno es el único fallo de este buscador que puede hacer daño de verdad.
    if (allergies.some(f => ingredientMatch(r, f))) continue;
    if (violatesHealthConditions(r, prefs.conditions)) continue;
    if (disliked.has(r.id)) continue;
    if (ocultasPorElCoach.has(r.id)) continue;
    if (violatesDietType(r, prefs.dietType)) continue;
    if (superaElTiempo(r, conTiempo ? undefined : prefs.cookingMaxTime)) continue;
    if (!matchesIntake(r, intakeType)) continue;
    if (onlyTupper && !r.tupper) continue;
    if (nSearch && !norm(r.name).includes(nSearch)) continue;

    const dt = dishType(r);
    if (excludedDish.has(dt)) continue;

    const m = macrosDeReceta(r);
    if (m.kcal <= 0) continue;

    const kcalDrift = Math.abs(m.kcal - sourceM.kcal);
    // Con un término de búsqueda no se descarta por tamaño: el atleta que
    // escribe el nombre de un plato quiere ESE plato, y la lista sigue
    // ordenada por parecido, así que lo equivalente sale primero igual.
    if (!nSearch && kcalDrift > maxKcalDrift + 1e-9) continue;

    // ── Puntuación ───────────────────────────────────────────────────────────
    // El total pesa 4× el reparto: dar las mismas calorías es el objetivo, que
    // además coincida el desglose HC/PROT/GRASA es un extra deseable.
    let score = (kcalDrift / 100) * 4
      + Math.abs(m.p - sourceM.p) / 25 + Math.abs(m.hc - sourceM.hc) / 25 + Math.abs(m.g - sourceM.g) / 11;
    if (favorites.has(r.id)) score -= 3;
    if (delCoach.has(r.id)) score -= 2;
    if (preferredDish.has(dt)) score -= 1.5;
    if (prefs.quiereRapidas && !conTiempo && r.basica) score -= 1.5;
    if ((prefs.likedFoods ?? []).some(f => ingredientMatch(r, f))) score -= 0.5;
    if ((prefs.dislikedFoods ?? []).some(f => ingredientMatch(r, f))) score += 2;

    scored.push({ recipe: r, dishType: dt, macros: m, kcalDrift, score });
  }

  scored.sort((a, b) => a.score - b.score || a.recipe.name.localeCompare(b.recipe.name));
  return diversify ? roundRobinByDishType(scored, limit) : scored.slice(0, limit);
}

/**
 * Reparte el resultado entre tipos de plato en ronda: el mejor batido, la mejor
 * tostada, la mejor ensalada, y vuelta a empezar.
 *
 * `findSwapAlternatives` de menuEngine hace algo parecido pero solo con los
 * primeros: coge uno de cada tipo y luego rellena por puntuación, así que a
 * partir del sexto vuelve a ser monotemático. Con 30 resultados eso se nota, y
 * es justo la parte de la lista donde el atleta busca cuando no le apetece nada
 * de lo primero. La ronda mantiene la variedad hasta el final.
 */
function roundRobinByDishType(sorted: RecipeAlternative[], limit: number): RecipeAlternative[] {
  const groups = new Map<DishType, RecipeAlternative[]>();
  for (const c of sorted) {
    const g = groups.get(c.dishType);
    if (g) g.push(c); else groups.set(c.dishType, [c]);
  }
  // Orden de los grupos por su mejor candidato, para que la primera opción de la
  // lista siga siendo la mejor de todas.
  const queues = [...groups.values()].sort((a, b) => a[0].score - b[0].score);

  const out: RecipeAlternative[] = [];
  let anyLeft = true;
  for (let round = 0; anyLeft && out.length < limit; round++) {
    anyLeft = false;
    for (const q of queues) {
      if (round >= q.length) continue;
      anyLeft = true;
      out.push(q[round]);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** Cuántas alternativas hay por tipo de plato — para las pestañas del selector. */
export function groupByDishType(alts: RecipeAlternative[]): { type: DishType; count: number }[] {
  const counts = new Map<DishType, number>();
  for (const a of alts) counts.set(a.dishType, (counts.get(a.dishType) ?? 0) + 1);
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}
