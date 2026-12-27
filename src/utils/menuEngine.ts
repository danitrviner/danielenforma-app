import { type ListaDeMenu } from './accesoARecetas.js';
import { complementoDeExtraFijo, extraDelDia, idsCerrados, modoDeRecetas, type ExtraFijo, type RecetasDeIngesta } from './ingestaPersonalizada.js';
import { aplicarSeleccion, type PaqueteDeRecetas, type SeleccionDeRecetas } from './seleccionDeRecetas.js';
import { recetasOcultas, type AmbitoDeRegla, type ReglaDeReceta } from './reglasDeReceta.js';
import {
  Recipe, MealItem, Diet, WeekDay, DietType, DietMode, FoodCategory, Macros, NutritionProgram,
  MenuDay, MenuMeal, MenuComplement, MenuRacionExtra, HungerProfile, AjusteDeReceta,
} from '../types.js';
import { round2 } from './exchangeHelpers.js';
import { ingredientesEscalables } from './escalarIngrediente.js';
import { superaElTiempo } from './tiempoDeReceta.js';
import { slotPercents } from './slotWeights.js';
import { ingredientMatch, violatesDietType } from './foodPrefs.js';
import { violatesHealthConditions } from './dietaryRestrictions.js';
import { ajustarReceta, sePuedeAjustar } from './ajusteDeReceta.js';
import type { IngredienteVinculado } from '../types.js';
import { simpleComplementsFor, encajaEnCategoria } from './menuComplements.js';
import { dishType, DishType } from './dishTypes.js';
import { fotoDeReceta } from './fotoDeReceta.js';
import { kcalDeGramos, MACROS_CERO, redondearMacros, restarMacros, sinNegativos, sumarMacros, escalarMacros } from './macros.js';
import { intercambiosDeMacros, macrosDeIntercambios, objetivoDeDieta } from './macrosLegado.js';
import {
  macrosDeLaComida, macrosDelPlato, macrosDeRaciones, macrosDeRacionesExtra, macrosDeAcompanamientos, macrosDeAcompanamiento,
  objetivoDeLaComida, objetivoDelDiaDeMenu, macrosDelDiaDeMenu,
} from './menuMacros.js';
import { ajustesDeLaSemana, aplicarAjustes, semanaDelPrograma, gramosDeMantenimiento } from './semanasNutricion.js';
import { hoyIsoLocal } from './trainingWeek.js';
import { gustoPorTipo, sustitucionesPara, type SenalesDeCambios } from './gustosDelAtleta.js';
import type { IngredienteEscalable } from './escalarIngrediente.js';
import { alimentosParaExtras, elegirExtras, esExtraDelCatalogo, recortarExtra, type CandidatoAExtra } from './extrasDelCatalogo.js';
import type { AlimentoCatalogo } from './catalogoAlimentos.js';
import { normalizeStr } from './foodPrefs.js';
import type { RecomendacionesDelAtleta } from './recomendacionesDeDani.js';
import {
  ajustesPorDensidad, alimentoVetadoEnLaComida, anotarExtras, anotarReceta, bonoDeCuotas, cambioAIntegral, cambiosDePlato,
  crearSeguimiento, densidadDeReceta, empezarDia, esLegumbre, faltaFrutaHoy, perfilDeReceta, pideMasEstaSemana, terminarDia, vetadaEnLaComida,
  PARTE_DE_LEGUMBRE_EN_VOLUMEN, type FaseDeMenu, type PorComida, type SeguimientoDeCuotas,
} from './repasoEnElMenu.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Generador de menús semanales por recetas, en kcal y gramos (10-2026)

   Reescrito sobre el de intercambios (Dani, 26-10-2026). Lo que hace es lo
   mismo —elegir un plato por comida, escalarlo, completar con más ración de la
   propia receta o con un acompañamiento, y cuadrar el DÍA—, pero:

     · Mide en gramos de proteína, hidratos y grasa y en kcal. El objetivo del
       día es el de la dieta en kcal (`objetivoDeDieta`), con los ajustes de la
       semana ya aplicados.
     · Usa los gramos EXACTOS de cada receta. El motor anterior usaba los
       intercambios del índice, redondeados a enteros: una receta de 352 kcal
       contaba como 300, y escalada ×4 el error pasaba de 200 kcal por comida.
     · Las kcal de cada comida son las de la receta, no las de sus intercambios.
     · Cuenta los intercambios mixtos del cupo de las dietas viejas (antes el
       objetivo los perdía y esos días salían cortos).
     · La tolerancia del día mira también cada macro, no solo el total: un día
       con 300 kcal de grasa de más y 300 de hidratos de menos ya no pasa por
       «cuadrado».
     · «Desactualizado» compara contra las dietas con los ajustes de la semana
       del menú (antes saltaba en falso en cualquier semana con ajustes).

   Cómo se mide el error: en kcal de cada macro (P y HC a 4 kcal/g, grasa a 9),
   con más peso en la macro de la que menos pide la comida —es la que hay que
   cuidar—. Las preferencias (favoritas, variedad…) se expresan en esas mismas
   kcal, así que se comparan con el error nutricional en la misma escala.

   Acompañamientos y raciones extra van en RACIONES del banco (utils/menuMacros).
   ═══════════════════════════════════════════════════════════════════════════ */

// Raciones a las que se puede servir una receta. El recetario está construido
// en torno a platos de 400 kcal y una comida de un atleta de 2.600 kcal ronda
// las 1.000: hasta ×4 llega el 91 % de las recetas (Dani, 2026-09-05: "si la
// comida es de 600 kcal, buscamos recetas de 600 o que se puedan multiplicar").
export const MENU_SCALES = [
  0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4,
] as const;
/* Topes de escala por tamaño del plato (revisión 26-10-2026, criterio CR7): en
   el banco salían 375 comidas a media ración (193 por debajo de 200 kcal:
   «media tostada», «medio muffin») y 313 a ×3,5-×4 (platos de 1.100-1.900
   kcal). Un plato pequeño no se sirve a menos de ¾; uno grande no pasa de ×3:
   mejor otra receta o un acompañamiento que multiplicar el mismo plato. */
const KCAL_PLATO_PEQUENO = 250;
const ESCALA_MIN_PLATO_PEQUENO = 0.75;
const KCAL_PLATO_GRANDE = 450;
const ESCALA_MAX_PLATO_GRANDE = 3;
/** Escalas a las que se prefiere servir una receta de `baseKcal` por ración. */
export function escalasPermitidas(baseKcal: number): readonly number[] {
  return MENU_SCALES.filter(s =>
    (baseKcal >= KCAL_PLATO_PEQUENO || s >= ESCALA_MIN_PLATO_PEQUENO)
    && (baseKcal <= KCAL_PLATO_GRANDE || s <= ESCALA_MAX_PLATO_GRANDE));
}
/** Si con las escalas preferidas no hay encaje, se admite cualquier escala
 *  (Dani, 2026-09-05: antes que dejar la comida vacía, se multiplica) pero con
 *  este castigo en el encaje, para que gane cualquier plato que sí quepa. */
const CASTIGO_ESCALA_EXTREMA = 150;
/* Palancas (ajuste por alimento, N-06): cada alimento se mueve como mucho un
   30 % sobre su ración ya escalada, y el aceite no sube más de 10 g. Con el
   rango entero (½-2×) salían 405 comidas con el arroz recortado a la mitad y
   191 con 30 g o más de aceite. */
const PALANCA_PCT = 0.3;
const ACEITE_MAX_EXTRA_G = 10;

/* Fidelidad de la receta (Dani, 27-10-2026: «bajar los copos de avena y
   mantener las claras no es buena idea, cambia la composición de la tortita y
   sale una papilla»). Las recetas de masa —avena y tortitas, bizcochos y
   dulces, tortillas y revueltos— solo se MULTIPLICAN enteras: ni palancas ni
   más ración de un ingrediente suelto. Lo que les falte se cierra con extras
   (fruta) y con la proteína del plato que sí la admite (pollo, legumbre…). */
const TIPOS_SIN_PALANCAS: ReadonlySet<DishType> = new Set<DishType>(['avena', 'dulce', 'tortilla']);
/** ¿Se puede tocar esta receta ingrediente a ingrediente, o solo entera? */
export function admitePalancas(recipe: Recipe): boolean {
  return !TIPOS_SIN_PALANCAS.has(dishType(recipe));
}
/* «Prefiero que una receta sea fiel a la original y que no esté multiplicada»:
   cada paso de 0,25 que la ración se aleja de ×1 cuesta esto en kcal de error.
   Entre un plato que encaja tal cual y otro que hay que servir ×2,5, gana el
   primero aunque cuadre algo peor; la fruta cierra la diferencia. Es
   preferencia, no filtro: si solo llega multiplicando, se multiplica. */
const CASTIGO_POR_PASO_DE_ESCALA = 40;
/** Aceites y grasas puras: casi toda su energía es grasa. */
const esGrasaPura = (i: { porCien?: { g: number; kcal: number } }) => !!i.porCien && i.porCien.g >= 90;
const WEEK_DAYS: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const KCAL_G = { p: 4, hc: 4, g: 9 } as const;
type Macro = keyof typeof KCAL_G;
const MACROS: Macro[] = ['hc', 'p', 'g'];

// ── Encaje ──
/** Las preferencias solo ordenan dentro de esta banda de error sobre el mejor
 *  encaje: 50 kcal o el 15 % de la comida, lo que sea mayor. */
const BANDA_MINIMA_KCAL = 50;
const BANDA_PCT = 0.15;
/** Lo que no encaja queda siempre al final, por mucha preferencia que tenga. */
const FUERA_DE_BANDA = 1e6;
/** Peso por macro: suelo de lo que pide y techo del peso (ver `pesosPorMacro`). */
const MACRO_MINIMO_KCAL = 50;
const PESO_MAXIMO = 4;
/** Por debajo de esto, excluir los "no me gusta" dejaría la franja sin recetas. */
const MIN_RECETAS_PARA_EXCLUIR = 5;

// ── Preferencias, en kcal de error equivalentes ──
const BONO_FAVORITA = 300;
/** Favorita del coach (Biblioteca › Recetas): para todos los atletas, algo
 *  menos que una del propio atleta. Se suman si es de los dos. */
const BONO_FAVORITA_COACH = 200;
/** Azar entre las recetas que cuadran bien (Dani, 11-2026: «siempre me sale la
 *  misma»). Sin él gana siempre la que mejor clava las kcal. Menos que una
 *  favorita, para que las preferencias sigan pesando. */
const AZAR_EN_BANDA = 200;
const BONO_TIPO_PREFERIDO = 150;
const CASTIGO_NO_GUSTA = 200;
const BONO_GUSTA = 50;
const BONO_TUPPER = 50;
const BONO_RAPIDAS = 150;
const CASTIGO_BATCH_SIN_TUPPER = 400;
const CASTIGO_REPETIDA = 500;
const CASTIGO_TIPO_REPETIDO = 200;
/* Lo aprendido de sus menús (utils/gustosDelAtleta.ts). Una receta quitada dos
   veces con «Intercambiar» pesa como una anti-favorita; una que eligió él, algo
   menos que una favorita. El gusto por tipo de plato (favoritas, «no me gusta»
   y cambios juntos) mueve a TODAS las recetas de ese tipo: «si le ha gustado
   una, que le dé más variantes de ese tipo». */
const CASTIGO_CAMBIADA = 150;
const MAX_VECES_CAMBIADA = 3;
const BONO_ELEGIDA = 100;
const MAX_VECES_ELEGIDA = 2;
const BONO_POR_GUSTO_DE_TIPO = 75;
/* Arranque de gustos (40 recetas «sí / no», 11-2026): un «me la comería» pesa
   como una receta elegida al intercambiar; un «no es para mí», como una
   quitada. Ni fuerza ni excluye: para eso están favoritas y «no me gusta». */
const BONO_ARRANQUE_SI = 100;
const CASTIGO_ARRANQUE_NO = 150;

// ── Comodín (raciones extra y acompañamientos) ──
/** Tope de acompañamientos de UNA comida. Un plato admite un acompañamiento y
 *  un postre; más ya es una lista de la compra (Dani, 2026-09-05). */
const MAX_ACOMPANAMIENTOS_POR_COMIDA = 2;
/** Y cuántas kcal pueden sumar entre todos: el comodín ayuda a cuadrar, no es
 *  media comida colgando del plato. */
const MAX_KCAL_ACOMPANAMIENTOS = 300;
/** Tope de acompañamientos en el DÍA: sin él, cinco comidas al tope sumaban
 *  924 kcal de acompañamientos en un día (revisión 26-10-2026, A7). */
const MAX_KCAL_ACOMPANAMIENTOS_DIA = 400;
/** Lo lejos que puede quedarse una receta del objetivo de su franja (a su
 *  ración máxima) y aun así valer: justo lo que el comodín puede cerrar. */
const MARGEN_COMODIN_KCAL = MAX_KCAL_ACOMPANAMIENTOS;
/** Tope de ingredientes distintos de la receta a los que subir la ración. */
const MAX_RACIONES_EXTRA_POR_COMIDA = 2;
/** Mínimos en raciones del banco: por debajo salían consejos que nadie sigue
 *  ("+3 g de aceite", "un cuarto de plátano"). */
const MIN_RACION_EXTRA = 0.5;
const MIN_COMPLEMENTO = 0.5;
/** Tope de raciones de UN mismo acompañamiento. */
const MAX_RACIONES_POR_COMPLEMENTO = 2;
const MAX_COMPLEMENTOS_POR_MACRO = 3;
/** Las raciones del banco van de 0,25 en 0,25. */
const PASO_RACION = 0.25;

// ── Tolerancias del día ──
/** Un día se da por cuadrado si el total no se sale más de esto… */
const TOLERANCIA_DIA_KCAL = 100;
/** …y ninguna macro más de esto (o del 20 % de lo que pide esa macro). */
const TOLERANCIA_MACRO_KCAL = 100;
const TOLERANCIA_MACRO_PCT = 0.2;
/** Con la semana ya pasada más de esto, el día sale sin acompañamientos. */
const MARGEN_SEMANA_KCAL = 50;

export interface MealSlotSpec {
  slot: number;   // intakeType 1-5
  name: string;
  pct: number;    // % of the day's budget for this slot
  needsTupper?: boolean;
  /** Lo que pide el coach en esa ingesta (11-2026): «mas» = plato + una pieza
   *  de fruta obligatoria; «solo» = solo fruta, sin receta. */
  fruta?: FrutaEnIngesta;
  /** De qué recetas tira esta ingesta (ingestaPersonalizada.ts). Ausente = su lista. */
  recetas?: RecetasDeIngesta;
  /** Qué frutas admite el coach en esa ingesta (ids del catálogo). Ausente o
   *  vacío = cualquiera. Solo cuenta con «plato + fruta» y «solo fruta». */
  frutas?: string[];
  /** Algo fijo además del plato, los días que diga el coach. `extra` es el
   *  legado (uno solo); `extras` son varios que van rotando. */
  extra?: ExtraFijo;
  extras?: ExtraFijo[];
}

export type FrutaEnIngesta = 'mas' | 'solo';

export interface GeneratorPrefs {
  allergies: string[];
  /** Filtro DURO por condición de salud (celiaquía, intolerancias, embarazo…).
   *  Códigos del recetario, ver `utils/dietaryRestrictions.ts`. Una receta que
   *  no lleva el dato tampoco sale: ver `violatesHealthConditions`. */
  conditions?: number[];
  disliked: string[];
  liked: string[];
  dietType?: DietType;
  cookingMaxTime?: number;
  /** Adelanta las Rápidas aunque tenga tiempo de sobra. */
  quiereRapidas?: boolean;
  variety: number; // 1 (monotone) - 5 (max variety)
  favoriteRecipeIds?: string[];  // strong bonus — surface these much more
  /** Favoritas del coach (`recipeAccess/global.favoritas`): bono para todos. */
  favoritasDelCoach?: string[];
  /** Fuente de azar (p. ej. `Math.random`) para que cada «Generar» salga
   *  distinto. Sin ella el orden es fijo (tests, cambios de comida). */
  azar?: () => number;
  dislikedRecipeIds?: string[];  // hard-excluded ("no me gusta")
  preferredDishTypes?: DishType[]; // strong bonus for these dish types
  excludedDishTypes?: DishType[];  // hard-excluded dish types
  /** Recetas que el COACH esconde a este atleta, en todos o en algunos días. */
  recetasOcultas?: ReglaDeReceta[];
  /** Lista de recetas con las que el coach quiere trabajar con este atleta
   *  (utils/accesoARecetas.ts). Ausente = todas. Solo afecta al menú y a los cambios. */
  listaMenu?: ListaDeMenu;
  /** Qué recetas usa el generador con cada dieta (seleccionDeRecetas.ts). Gana a
   *  `listaMenu` en las dietas que tienen filtro. */
  seleccion?: SeleccionDeRecetas;
  /** Paquetes del coach a los que puede apuntar `seleccion`. */
  paquetes?: PaqueteDeRecetas[];
  /** Lo que el atleta ha cambiado en sus menús (`senalesDeCambios`): recetas
   *  que quita, que elige y alimentos que sustituye siempre. */
  cambios?: SenalesDeCambios;
  /** Frutas DISTINTAS como mucho en la semana (`ReglasDeReceta.topeDeFrutas`). */
  topeDeFrutas?: number;
  /** Mes (1-12) para el que se genera; por defecto el de hoy. Lo fijan los
   *  tests, para que la fruta de temporada no dependa del día que corran. */
  mes?: number;
  /** Lo que contestó en el arranque de gustos y en el repaso del alta
   *  (`RecipeFavorites.arranque`). `si`/`no` son pista suave; del repaso salen
   *  `cambios` (receta → ingredientes que le quitaría), `porComida` (lo que no
   *  quiere solo en una franja) y `comeSiempre` (comidas que monta el coach a
   *  mano: el motor no las toca, las avisa `avisosDelRepaso`). */
  arranque?: {
    si: readonly string[];
    no: readonly string[];
    cambios?: Readonly<Record<string, readonly string[]>>;
    porComida?: PorComida;
    comeSiempre?: Readonly<Record<string, string>>;
  };
  /** Las recomendaciones de Dani que aceptó (`AthleteNutritionConfig.recomendaciones`):
   *  de aquí salen las cuotas de la semana (repasoEnElMenu.ts). Con «no», nada. */
  recomendaciones?: RecomendacionesDelAtleta | Partial<Record<string, 'no' | 'empezar' | 'objetivo'>>;
  /** Fase del Road map para la que se genera (`faseDelMenu`): en volumen, platos
   *  más densos y la legumbre a media ración; en definición, menos densos. */
  fase?: FaseDeMenu;
  /** Franjas en las que el ATLETA quiere solo sus favoritas
   *  (`RecipeFavorites.soloFavoritasEn`). Lo que cierre el coach manda. */
  soloFavoritasEn?: readonly number[];
  /** Recetas que se ha creado el atleta en su diario: entran solas en las
   *  comidas con paquetes (`RecetasDeIngesta.sinLasSuyas` lo apaga). */
  recetasDelAtleta?: readonly string[];
}

// ─── Meal slots from anamnesis ──────────────────────────────────────────────

const SLOT_NAME: Record<number, string> = {
  1: 'Desayuno', 2: 'Media mañana', 3: 'Comida', 4: 'Merienda', 5: 'Cena',
};

/** Franjas de ingesta (1-5) que usa cada número de comidas. La sexta comida
 *  —la recena— repite la franja 5: solo hay cinco tipos de ingesta y son las
 *  recetas de cena las que le sirven. `slotWeights` reparte el peso de la franja
 *  entre las dos para que la noche no se lleve el doble. */
const SLOTS_POR_CONTEO: Record<ConteoComidas, number[]> = {
  3: [1, 3, 5],
  4: [1, 2, 3, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 5],
};

/** Nombre de cada comida cuando se repite la franja (la 2ª de la 5 es recena). */
const NOMBRES_POR_CONTEO: Partial<Record<ConteoComidas, string[]>> = {
  6: ['Desayuno', 'Media mañana', 'Comida', 'Merienda', 'Cena', 'Recena'],
};

export type ConteoComidas = 3 | 4 | 5 | 6;
export const CONTEOS_COMIDAS: ConteoComidas[] = [3, 4, 5, 6];

function slotsPorConteo(count: ConteoComidas, hungerProfile?: HungerProfile): MealSlotSpec[] {
  const nums = SLOTS_POR_CONTEO[count];
  const pcts = slotPercents(nums, hungerProfile);
  const nombres = NOMBRES_POR_CONTEO[count];
  return nums.map((slot, i) => ({ slot, name: nombres?.[i] ?? SLOT_NAME[slot], pct: pcts[i] }));
}

/** Reparto de referencia sin perfil de hambre. Se conserva como export porque
 *  `mealDistribution.resolveSlots` lo usa para deducir la franja de una dieta
 *  vieja que no trae `slot`; ahí solo importan los números de franja. */
export const FALLBACK_SLOTS: Record<ConteoComidas, MealSlotSpec[]> = {
  3: slotsPorConteo(3),
  4: slotsPorConteo(4),
  5: slotsPorConteo(5),
  6: slotsPorConteo(6),
};

// Prefers the athlete's own anamnesis meals (name + needsTupper preserved);
// falls back to a generic preset when onboarding is missing or incomplete.
//
// El reparto sale de `utils/slotWeights.ts`, el MISMO que usa la dieta de
// intercambios del entrenador, y hace caso al perfil de hambre del atleta. Antes
// eran porcentajes fijos escritos aquí a mano (20/10/40/30) que no coincidían
// con los de la dieta (20/10/38/10/27) y que ignoraban por completo la pregunta
// de "¿cuándo tienes más hambre?": el atleta decía que cenaba fuerte, lo veía
// aplicado en su dieta, y el menú de recetas le seguía plantando un desayunazo.
//
// `hungerProfile` se lee del PERFIL del atleta (AthleteNutritionConfig, o su
// ficha de iniciación como valor de partida), nunca de la dieta que el
// entrenador tenga abierta: retocar a mano los intercambios de una dieta no debe
// reescribir el menú, y cambiar el menú se hace desde la ficha o desde
// Perfil > Preferencias (Dani, 2026-09-05).
export function slotsFromOnboarding(
  ob: { mealCount?: number; meals?: { intakeType: number; name: string; needsTupper: boolean }[] } | null,
  hungerProfile?: HungerProfile,
  /** Lo que el atleta haya cambiado en Perfil > Preferencias
   *  (`AthleteNutritionConfig.mealCount`). Manda sobre la ficha de alta, igual
   *  que `dietType` y `cookingMaxTime`, que ya se leían así en las prefs.
   *
   *  Sin este parámetro, el panel guardaba el cambio y el generador seguía
   *  leyendo solo la ficha: el atleta pedía cinco comidas, veía su elección
   *  guardada, y el menú le llegaba con cuatro. Es un parámetro explícito y no
   *  una lectura interna para que quien llame tenga que decidir a propósito qué
   *  manda. */
  mealCountOverride?: number,
): MealSlotSpec[] {
  const pedidas = mealCountOverride ?? ob?.mealCount;
  const count: ConteoComidas = CONTEOS_COMIDAS.includes(pedidas as ConteoComidas)
    ? (pedidas as ConteoComidas) : 4;
  if (ob?.meals && ob.meals.length === count) {
    const pcts = slotPercents(ob.meals.map(m => m.intakeType), hungerProfile);
    return ob.meals.map((m, i) => ({
      slot: m.intakeType, name: m.name, pct: pcts[i], needsTupper: m.needsTupper,
    }));
  }
  return slotsPorConteo(count, hungerProfile);
}

// Recipes from the imported recetario carry a reliable intakeTypes tag; builder recipes (coach/athlete)
// don't — RecipeBuilderScreen only offers free-form category tags. So a builder
// recipe is eligible for any slot unless explicitly tagged "Desayuno"/"Cena".
// Shared by the coach's generator/editor and the athlete's swap picker so both
// build recipe pools the same way.
export function recipeMatchesSlot(recipe: Recipe, slot: number): boolean {
  if (recipe.intakeTypes && recipe.intakeTypes.length > 0) return recipe.intakeTypes.includes(slot);
  if (recipe.categories?.includes('Desayuno')) return slot === 1;
  if (recipe.categories?.includes('Cena')) return slot === 5;
  return true;
}


export interface MenuCandidate {
  recipe: Recipe;
  scale: number;
  /** Ajuste por ingredientes (receta vinculada): gramos FINALES de cada uno,
   *  ya con la escala aplicada. */
  ajuste?: AjusteDeReceta;
  /** kcal y gramos del plato a esa escala. */
  macros: Macros;
  score: number; // lower is better
  /** Plato de legumbre en volumen: va a media ración (elegido para la mitad de
   *  lo que pide la comida; el resto lo cubren las demás). */
  mediaRacion?: boolean;
}

// ─── Vectores ────────────────────────────────────────────────────────────────

const VACIO: Macros = { ...MACROS_CERO };

/** kcal que aporta cada macro (no el total de la etiqueta). */
function kcalDeMacro(m: Macros, macro: Macro): number {
  return m[macro] * KCAL_G[macro];
}

/** El objetivo de un vector de gramos: las kcal salen de los gramos. */
function conKcal(m: { p: number; hc: number; g: number }): Macros {
  return { kcal: kcalDeGramos(m), p: m.p, hc: m.hc, g: m.g };
}

/** Reparte unos gramos por pesos con suma EXACTA, al gramo (mayor resto). */
function repartirGramos(total: number, pesos: number[]): number[] {
  const n = pesos.length;
  if (n === 0) return [];
  const unidades = Math.round(total);
  const suma = pesos.reduce((s, w) => s + w, 0);
  if (unidades <= 0) return pesos.map(() => 0);
  const exactos = suma > 0 ? pesos.map(w => (unidades * w) / suma) : pesos.map(() => unidades / n);
  const out = exactos.map(Math.floor);
  let resto = unidades - out.reduce((s, v) => s + v, 0);
  const orden = exactos.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; resto > 0; k++, resto--) out[orden[k % n].i] += 1;
  return out;
}

// Reparte el objetivo del día entre las franjas por su peso (`sl.pct`), macro a
// macro y con suma exacta al gramo.
export function slotTargets(objetivoDia: Macros, slots: MealSlotSpec[]): Macros[] {
  const pesos = slots.map(sl => sl.pct);
  const p = repartirGramos(objetivoDia.p, pesos);
  const hc = repartirGramos(objetivoDia.hc, pesos);
  const g = repartirGramos(objetivoDia.g, pesos);
  return slots.map((_, i) => conKcal({ p: p[i], hc: hc[i], g: g[i] }));
}

// ─── Receta → kcal y gramos ──────────────────────────────────────────────────

const basePorReceta = new WeakMap<Recipe, Map<DietMode, Macros | null>>();

/**
 * kcal y gramos de una ración de la receta. Por orden de confianza: los gramos
 * del recetario (`macros`, exactos), los ingredientes del constructor en el
 * modo de dieta del atleta (por sus raciones del banco) y, en recetas viejas,
 * sus intercambios. Null si no hay de dónde sacarlo.
 */
export function macrosBaseDeReceta(recipe: Recipe, mode: DietMode = 'OMNIVORO'): Macros | null {
  let porModo = basePorReceta.get(recipe);
  if (!porModo) { porModo = new Map(); basePorReceta.set(recipe, porModo); }
  if (porModo.has(mode)) return porModo.get(mode)!;
  let m: Macros | null = null;
  const mac = recipe.macros;
  if (mac && (mac.prot || mac.carb || mac.fat)) {
    const g = { p: mac.prot ?? 0, hc: mac.carb ?? 0, g: mac.fat ?? 0 };
    m = { kcal: recipe.kcal && recipe.kcal > 0 ? recipe.kcal : kcalDeGramos(g), ...g };
  } else if ((recipe.ingredients ?? []).length > 0) {
    const relevantes = recipe.ingredients.filter(i => i.mode === mode);
    const usar = relevantes.length > 0 ? relevantes : recipe.ingredients;
    const v: Partial<Record<FoodCategory, number>> = {};
    for (const ing of usar) v[ing.category] = (v[ing.category] ?? 0) + (ing.quantity ?? 0);
    m = macrosDeIntercambios(v);
  } else if (recipe.exchanges) {
    m = macrosDeIntercambios(recipe.exchanges);
  }
  if (m && m.kcal <= 0) m = null;
  porModo.set(mode, m);
  return m;
}

/** Lo que suma una comida: el plato, la ración extra de sus ingredientes y los
 *  acompañamientos. Exportado porque la pantalla del atleta lo recalcula cada
 *  vez que se toca algo. */
export function totalConExtras(
  plato: Macros,
  complements: MenuComplement[],
  raciones?: MenuRacionExtra[],
): Macros {
  return sumarMacros(plato, macrosDeAcompanamientos(complements), macrosDeRacionesExtra(raciones));
}

// ─── Escala y encaje ─────────────────────────────────────────────────────────

/** Peso de cada macro en el error: la media de lo que pide la comida entre lo
 *  que pide esa macro. Cuanto menos pide una macro, más caro desviarse en ella
 *  (pasarse 40 g de grasa en una dieta de 70 es mucho peor que 40 g de
 *  hidratos en una de 300). El suelo evita dividir por casi cero. */
function pesosPorMacro(objetivo: Macros): Record<Macro, number> {
  const kc = MACROS.map(m => kcalDeMacro(objetivo, m));
  const media = kc.reduce((s, v) => s + v, 0) / 3;
  if (media <= 0) return { p: 1, hc: 1, g: 1 };
  const peso = (v: number) => Math.min(PESO_MAXIMO, media / Math.max(v, MACRO_MINIMO_KCAL));
  return { hc: peso(kc[0]), p: peso(kc[1]), g: peso(kc[2]) };
}

/** Error ponderado, en kcal, entre lo puesto y el objetivo. */
function errorPonderado(objetivo: Macros, puesto: Macros, pesos = pesosPorMacro(objetivo)): number {
  return round2(MACROS.reduce((s, m) => s + pesos[m] * Math.abs(kcalDeMacro(objetivo, m) - kcalDeMacro(puesto, m)), 0));
}

/**
 * La mejor escala de MENU_SCALES para acercar la receta al objetivo. Null si ni
 * a su ración máxima se acerca lo bastante (le faltan más kcal de las que puede
 * cerrar el comodín) o si a media ración ya se pasa: lo que sobra no lo quita
 * nadie. Las recetas base vinculadas (N-06) se ajustan ingrediente a
 * ingrediente en vez de escalarse.
 */
export function bestScaleFit(
  recipe: Recipe, target: Macros, mode: DietMode = 'OMNIVORO',
): { scale: number; macros: Macros; score: number; ajuste?: AjusteDeReceta } | null {
  if (target.kcal <= 0) return null;
  const base = macrosBaseDeReceta(recipe, mode);
  if (!base) return null;
  const preferidas = escalasPermitidas(base.kcal);
  const conEscalas = (escalas: readonly number[]) => {
    const vinculados = recipe.vinculo?.ingredientes;
    if (sePuedeAjustar(vinculados) && admitePalancas(recipe)) {
      const ajustada = mejorEscalaAjustada(recipe, vinculados, target, base, escalas);
      if (ajustada) return ajustada;
      // Ni moviendo sus alimentos encaja: se escala entera, como cualquier otra.
    }
    return mejorEscalaEntera(base, target, escalas);
  };
  const mejor = conEscalas(preferidas);
  if (mejor || preferidas.length === MENU_SCALES.length) return mejor;
  const extrema = conEscalas(MENU_SCALES);
  return extrema ? { ...extrema, score: extrema.score + CASTIGO_ESCALA_EXTREMA } : null;
}

function mejorEscalaEntera(base: Macros, target: Macros, escalas: readonly number[]): { scale: number; macros: Macros; score: number } | null {
  const ideal = target.kcal / base.kcal;
  if (ideal < escalas[0]) return null;
  const maxima = escalas[escalas.length - 1];
  if (ideal > maxima && base.kcal * maxima < target.kcal - MARGEN_COMODIN_KCAL) return null;

  const pesos = pesosPorMacro(target);
  let mejor: { scale: number; macros: Macros; score: number } | null = null;
  for (const scale of escalas) {
    const macros = redondearMacros(escalarMacros(base, scale));
    const score = errorPonderado(target, macros, pesos);
    if (!mejor || score < mejor.score) mejor = { scale, macros, score };
  }
  return mejor;
}

/** Un ingrediente vinculado a la escala `scale`, con su palanca acotada a
 *  ±30 % de esa ración (y el aceite, a +10 g) sin salirse del rango del vínculo. */
function palancaAcotada(i: IngredienteVinculado, scale: number): IngredienteVinculado {
  const gramos = i.gramos * scale;
  if (i.fijo || !i.palanca) return { ...i, gramos, min: gramos, max: gramos };
  let min = Math.max(i.min * scale, gramos * (1 - PALANCA_PCT));
  let max = Math.min(i.max * scale, gramos * (1 + PALANCA_PCT));
  if (esGrasaPura(i)) max = Math.min(max, gramos + ACEITE_MAX_EXTRA_G);
  min = Math.min(min, gramos);
  max = Math.max(max, gramos);
  return { ...i, gramos, min, max };
}

/** Macros de una receta vinculada con los gramos finales de cada ingrediente. */
function macrosDeGramosVinculados(ings: IngredienteVinculado[], gramos: { n: number; gramos: number }[]): Macros {
  const porN = new Map(gramos.map(g => [g.n, g.gramos]));
  const t = { p: 0, hc: 0, g: 0 };
  for (const i of ings) {
    if (!i.porCien || !i.alimentoId) continue;
    const f = (porN.get(i.n) ?? i.gramos) / 100;
    t.p += i.porCien.p * f; t.hc += i.porCien.hc * f; t.g += i.porCien.g * f;
  }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { kcal: kcalDeGramos(t), p: r1(t.p), hc: r1(t.hc), g: r1(t.g) };
}

/* Escala + ajuste por alimento (Dani, 26-10-2026: «que solo se escale el
   arroz, o solo el pollo»). Primero la ración entera a las escalas cercanas a
   la que haría falta; dentro de cada una, los alimentos que se pueden mover
   (palancas) dentro de su rango para clavar los macros. Gana la que mejor
   cuadra, y a igualdad la que menos alimentos toca. Los gramos del ajuste son
   ya los finales (con la escala aplicada). */
function mejorEscalaAjustada(
  recipe: Recipe, vinculados: NonNullable<Recipe['vinculo']>['ingredientes'], target: Macros, base: Macros,
  escalas: readonly number[] = escalasPermitidas(base.kcal),
): { scale: number; macros: Macros; score: number; ajuste: AjusteDeReceta } | null {
  const ideal = target.kcal / base.kcal;
  const nombres = (recipe.ingredientsText ?? []).map(i => i.name);
  const pesos = pesosPorMacro(target);
  let mejor: { scale: number; macros: Macros; score: number; ajuste: AjusteDeReceta; orden: number } | null = null;
  for (const scale of escalas) {
    if (Math.abs(scale - ideal) > 0.5) continue;
    const escalados = vinculados.map(i => palancaAcotada(i, scale));
    const r = ajustarReceta(escalados, { p: target.p, hc: target.hc, g: target.g }, nombres);
    if (!r.encaja) continue;
    // Los gramos que se enseñan son enteros: los macros se calculan de ESOS
    // gramos, no de los decimales del ajuste (B1: 4-5 kcal de diferencia).
    const gramos = r.gramos.map(g => ({ n: g.n, gramos: Math.round(g.gramos) }));
    const macros = macrosDeGramosVinculados(escalados, gramos);
    const score = errorPonderado(target, macros, pesos);
    // A igualdad, la que menos alimentos toca y la escala más cercana a la ideal.
    const orden = score + r.cambios.length * 5 + Math.abs(scale - ideal) * 10;
    if (!mejor || orden < mejor.orden) {
      const cambios = r.cambios.map(c => ({ ...c, antes: Math.round(c.antes), despues: Math.round(c.despues) }));
      mejor = { scale, macros, score, ajuste: { gramos, cambios }, orden };
    }
  }
  return mejor ? { scale: mejor.scale, macros: mejor.macros, score: mejor.score, ajuste: mejor.ajuste } : null;
}

export interface RankOptions {
  /** Días a los que sirve la elección: una receta escondida en cualquiera de ellos no sale. */
  dias?: WeekDay[];
  /** Para qué se elige: por defecto el menú generado; los cambios de comida pasan `cambios`. */
  ambito?: AmbitoDeRegla;
  /** Dieta del día: decide qué filtros de `prefs.seleccion` mandan. */
  dietId?: string | null;
  needsTupper?: boolean;
  /** Se está eligiendo para cocinar una vez y comer durante la semana. Distinto
   *  de `needsTupper`, que solo dice que ESA comida se la lleva de casa: aquí
   *  TODO se cocina por adelantado, así que un plato que solo esté bueno recién
   *  hecho es mala elección aunque encaje de kcal. */
  batch?: boolean;
  mode?: DietMode;
  // Dish types already placed (per day and/or week) with how many times — used to
  // penalize serving the same *kind* of meal repeatedly (the "always a batido" fix).
  usedDishTypes?: ReadonlyMap<DishType, number>;
  /** Ingesta con recetas cerradas por el coach (`cerradasDe`): solo estas, y
   *  aunque no cuadren de kcal (a la escala más cercana). Solo si ninguna puede
   *  salir (alergia, salud, tipo de dieta, o no están en la muestra) se elige
   *  como siempre. */
  soloEstas?: RecetasCerradas;
  /** Interno: el pool ya son las recetas de sus paquetes (`soloEstas.dePaquetes`).
   *  No se le aplica la lista del menú, los filtros por dieta ni el tope de tiempo. */
  deUnPaquete?: boolean;
  /** Veces que ha salido ya cada receta cerrada esta semana: así rotan. */
  veces?: ReadonlyMap<string, number>;
  /** Franja (1-5) para la que se elige: aplica lo que el atleta no quiere SOLO
   *  en esa comida (`arranque.porComida`) y las cuotas que van por franja. */
  franja?: number;
  /** Cuotas de la semana (recomendaciones de Dani): empujan los platos que faltan. */
  cuotas?: SeguimientoDeCuotas | null;
  /** Es la última comida del día: lo que este plato deje sin cubrir ya no lo
   *  recoge ninguna otra (ver la media ración de legumbre en volumen). */
  ultimaDelDia?: boolean;
}

/**
 * Los filtros duros que no dependen del día ni de la lista del coach, para
 * aplicarlos ANTES de recortar la franja a 300 recetas (A7, 26-10-2026): con
 * vegano quedaban 20-40 recetas de las 300 y un 32 % de los días salían fuera
 * de tolerancia. El tiempo de cocina entra solo si no manda la selección por
 * dieta (`prefs.seleccion`), que puede traer el suyo.
 */
export interface PrefsDeFiltroDuro {
  allergies: string[];
  conditions?: readonly number[];
  dietType?: DietType;
  cookingMaxTime?: number;
  seleccion?: SeleccionDeRecetas;
}
export function filtroDuro(prefs: PrefsDeFiltroDuro): (r: Recipe) => boolean {
  const conTiempoPropio = !!prefs.seleccion;
  return r =>
    !prefs.allergies.some(f => ingredientMatch(r, f)) &&
    !violatesHealthConditions(r, prefs.conditions) &&
    !violatesDietType(r, prefs.dietType) &&
    !superaElTiempo(r, conTiempoPropio ? undefined : prefs.cookingMaxTime);
}

/** Una vez servida pesa más que cualquier diferencia de encaje: en una lista
 *  cerrada manda la rotación. */
const CASTIGO_POR_VEZ_CERRADA = 1e5;
/** Cerrada que ni a la escala más extrema cuadra: sale igual (la eligió el
 *  coach), pero solo si ninguna de las suyas cuadra, aunque ya se haya servido. */
const CASTIGO_CERRADA_SIN_ENCAJE = 1e7;

/** La escala más cercana a la que haría falta, sin topes. Solo para las
 *  cerradas: antes, si ninguna cuadraba, la comida salía de la lista general
 *  (Dani, 25-11: «si pongo una comida a medida, eso tiene prioridad sobre todo»). */
function encajeForzado(recipe: Recipe, target: Macros, mode: DietMode): { scale: number; macros: Macros; score: number; ajuste?: AjusteDeReceta } | null {
  const base = macrosBaseDeReceta(recipe, mode);
  if (!base || base.kcal <= 0) return null;
  const ideal = target.kcal > 0 ? target.kcal / base.kcal : 0;
  const scale = MENU_SCALES.reduce<number>((mejor, s) => (Math.abs(s - ideal) < Math.abs(mejor - ideal) ? s : mejor), MENU_SCALES[0]);
  const macros = redondearMacros(escalarMacros(base, scale));
  return { scale, macros, score: CASTIGO_CERRADA_SIN_ENCAJE + errorPonderado(target, macros) };
}

/** Recetas entre las que elige una ingesta. `dePaquetes`: salen de paquetes
 *  del coach (12-2026), que valen para cualquier atleta; no las eligió una a
 *  una para este, así que dentro de ellas se siguen respetando sus gustos. */
export type RecetasCerradas = ReadonlySet<string> & { readonly dePaquetes?: boolean };

export function recetasCerradas(ids: readonly string[], dePaquetes = false): RecetasCerradas {
  const cerradas: Set<string> & { dePaquetes?: boolean } = new Set(ids);
  if (dePaquetes) cerradas.dePaquetes = true;
  return cerradas;
}

/** Recetas entre las que elige esa ingesta: las que cerró el coach y, si él
 *  no cerró nada, las favoritas del atleta cuando pidió «solo las que yo
 *  elija» en esa franja (12-2026). De las suyas se quitan las que marcó «no»
 *  y las que el coach le esconde; si no le queda ninguna, la comida sale como
 *  siempre. Van todas sus favoritas: `rankCerradas` solo coge las de la franja. */
export function cerradasDe(
  slot: Pick<MealSlotSpec, 'recetas'> & { slot?: number },
  prefs: Pick<GeneratorPrefs, 'paquetes'> & Partial<Pick<GeneratorPrefs, 'soloFavoritasEn' | 'favoriteRecipeIds' | 'dislikedRecipeIds' | 'recetasOcultas' | 'recetasDelAtleta'>>,
  /** Días para los que se elige: con paquetes por días, lo cerrado cambia de
   *  un día a otro. Ausente = todos sus paquetes. */
  dias?: readonly WeekDay[],
): RecetasCerradas | undefined {
  const ids = idsCerrados(slot.recetas, prefs.paquetes, { slot: slot.slot, dias, suyas: prefs.recetasDelAtleta });
  if (ids) return recetasCerradas(ids, modoDeRecetas(slot.recetas) === 'paquete');
  if (slot.slot == null || !prefs.soloFavoritasEn?.includes(slot.slot)) return undefined;
  const no = new Set(prefs.dislikedRecipeIds ?? []);
  const ocultas = recetasOcultas(prefs.recetasOcultas, 'menu');
  const suyas = (prefs.favoriteRecipeIds ?? []).filter(id => !no.has(id) && !ocultas.has(id));
  return suyas.length > 0 ? new Set(suyas) : undefined;
}

// Ingesta con recetas cerradas (ingestaPersonalizada.ts): solo esas, y solo se
// les aplica lo que no es negociable (alergias, salud, tipo de dieta). Ni la
// lista del menú, ni los gustos, ni el tiempo: las ha elegido el coach. Rotan:
// gana la que menos veces ha salido y, a igualdad, la que mejor encaja.
function rankCerradas(pool: Recipe[], target: Macros, prefs: GeneratorPrefs, usedIds: ReadonlySet<string>, opts: RankOptions): MenuCandidate[] {
  const mode = opts.mode ?? 'OMNIVORO';
  const vistas = new Set<string>();
  const out: MenuCandidate[] = [];
  for (const recipe of pool) {
    if (!opts.soloEstas!.has(recipe.id) || vistas.has(recipe.id)) continue;
    vistas.add(recipe.id);
    if (prefs.allergies.some(f => ingredientMatch(recipe, f))
      || violatesHealthConditions(recipe, prefs.conditions)
      || violatesDietType(recipe, prefs.dietType)) continue;
    const fit = bestScaleFit(recipe, target, mode) ?? encajeForzado(recipe, target, mode);
    if (!fit) continue;
    const veces = opts.veces?.get(recipe.id) ?? (usedIds.has(recipe.id) ? 1 : 0);
    const score = fit.score + CASTIGO_POR_VEZ_CERRADA * veces + (prefs.azar ? AZAR_EN_BANDA * prefs.azar() : 0);
    out.push({ recipe, scale: fit.scale, macros: fit.macros, score, ...(fit.ajuste ? { ajuste: fit.ajuste } : {}) });
  }
  return out.sort((a, b) => a.score - b.score);
}

// Filtros duros (nunca salen): alergias, condiciones de salud, tipo de dieta,
// tiempo de cocina, recetas «no me gusta», tipos de plato excluidos y los
// ALIMENTOS «no me gusta» (con reserva si dejaran la franja sin recetas).
// Señales blandas (solo ordenan, dentro de la banda de buen encaje):
// favoritas, tipos de plato preferidos, alimentos que le gustan, tupper,
// repetición de receta y de tipo de plato.
export function rankCandidates(
  pool: Recipe[],
  target: Macros,
  prefs: GeneratorPrefs,
  usedIds: ReadonlySet<string>,
  opts: RankOptions = {},
): MenuCandidate[] {
  if (opts.soloEstas && opts.soloEstas.size > 0) {
    // De paquetes: se elige como siempre (sus gustos, lo que no quiere, la
    // variedad), pero solo entre las recetas de sus paquetes. Un paquete por
    // reglas puede llevar cientos, y ninguna se eligió pensando en él. Solo si
    // así no queda ninguna se fuerza, igual que con las elegidas a mano.
    if (opts.soloEstas.dePaquetes) {
      const vistas = new Set<string>();
      const dentro = pool.filter(r => opts.soloEstas!.has(r.id) && !vistas.has(r.id) && !!vistas.add(r.id));
      const conSusGustos = rankCandidates(dentro, target, prefs, usedIds, { ...opts, soloEstas: undefined, deUnPaquete: true });
      if (conSusGustos.length > 0) return conSusGustos;
    }
    const cerradas = rankCerradas(pool, target, prefs, usedIds, opts);
    if (cerradas.length > 0) return cerradas;
  }
  const mode = opts.mode ?? 'OMNIVORO';
  const disliked = new Set(prefs.dislikedRecipeIds ?? []);
  const favorites = new Set(prefs.favoriteRecipeIds ?? []);
  const delCoach = new Set(prefs.favoritasDelCoach ?? []);
  const excludedDish = new Set(prefs.excludedDishTypes ?? []);
  const preferredDish = new Set(prefs.preferredDishTypes ?? []);
  const evitadas = prefs.cambios?.evitadas ?? {};
  const elegidas = prefs.cambios?.elegidas ?? {};
  // Se mide sobre la franja entera, con las «no me gusta» aún dentro: son
  // justo las que dicen qué tipos no quiere.
  const arranqueSi = new Set(prefs.arranque?.si ?? []);
  const arranqueNo = new Set(prefs.arranque?.no ?? []);
  const gustoDeTipo = gustoPorTipo(pool, { favoritas: favorites, noGustan: disliked, cambios: prefs.cambios, arranque: prefs.arranque });

  const ocultasPorElCoach = recetasOcultas(prefs.recetasOcultas, opts.ambito ?? 'menu', opts.dias);
  const { pool: delaLista, conTiempo } = opts.deUnPaquete
    ? { pool, conTiempo: true }
    : aplicarSeleccion(pool, prefs, { dietId: opts.dietId, dias: opts.dias, ambito: opts.ambito });
  const permitidas = delaLista.filter(r =>
    !disliked.has(r.id) &&
    !ocultasPorElCoach.has(r.id) &&
    !excludedDish.has(dishType(r)) &&
    !prefs.allergies.some(f => ingredientMatch(r, f)) &&
    !violatesHealthConditions(r, prefs.conditions) &&
    !violatesDietType(r, prefs.dietType) &&
    !superaElTiempo(r, conTiempo ? undefined : prefs.cookingMaxTime),
  );
  // «No en esta comida» (repaso del alta): lo que no quiere de cena aunque sí
  // de comida. Con la misma reserva que los alimentos «no me gusta».
  const porComida = prefs.arranque?.porComida;
  const sinVetadas = porComida ? permitidas.filter(r => !vetadaEnLaComida(r, porComida, opts.franja)) : permitidas;
  const deLaComida = sinVetadas.length >= MIN_RECETAS_PARA_EXCLUIR ? sinVetadas : permitidas;
  // Los alimentos «no me gusta» se EXCLUYEN; solo si dejaran la franja casi
  // vacía se vuelven a admitir, al final de la lista.
  const sinNoDeseados = deLaComida.filter(r => !prefs.disliked.some(f => ingredientMatch(r, f)));
  const safe = sinNoDeseados.length >= MIN_RECETAS_PARA_EXCLUIR ? sinNoDeseados : deLaComida;

  // Primero el encaje puro de cada receta, sin preferencias: una receta que ni
  // a su ración máxima llega queda eliminada (no se estira el comodín).
  // En volumen la legumbre va a media ración. Solo al generar (un cambio de
  // plato del atleta sustituye una comida entera) y solo si después quedan
  // comidas que se repartan la otra mitad: en la última del día no habría quién.
  const mediaLegumbre = prefs.fase === 'volumen' && (opts.ambito ?? 'menu') === 'menu' && !opts.ultimaDelDia;
  type ConEncaje = { recipe: Recipe; fit: NonNullable<ReturnType<typeof bestScaleFit>>; mediaRacion: boolean };
  const conEncaje: ConEncaje[] = safe
    .map(recipe => encajeDelPlato(recipe, target, mode, mediaLegumbre))
    .filter((c): c is ConEncaje => c.fit != null);
  if (conEncaje.length === 0) return [];
  const porDensidad = prefs.fase
    ? ajustesPorDensidad(conEncaje.map(c => ({ id: c.recipe.id, densidad: densidadDeReceta(c.recipe, macrosBaseDeReceta(c.recipe, mode)?.kcal) })), prefs.fase)
    : null;

  // La banda se mide desde la mejor receta AÚN NO USADA: si se midiera desde
  // una ya servida (p. ej. una receta base que se ajusta y clava el objetivo),
  // todo lo demás quedaría fuera de banda y la repetida ganaría siempre pese a
  // su castigo.
  const frescas = conEncaje.filter(c => !usedIds.has(c.recipe.id));
  const mejorEncaje = Math.min(...(frescas.length > 0 ? frescas : conEncaje).map(c => c.fit.score));
  const limite = mejorEncaje + Math.max(BANDA_MINIMA_KCAL, target.kcal * BANDA_PCT);

  const scored: MenuCandidate[] = [];
  for (const { recipe, fit, mediaRacion } of conEncaje) {
    let score = fit.score;
    if (porDensidad) {
      const d = porDensidad.get(recipe.id) ?? 0;
      // En volumen la legumbre no se quita: no se la castiga por poco densa.
      score += d > 0 && prefs.fase === 'volumen' && perfilDeReceta(recipe).legumbre ? 0 : d;
    }
    if (opts.cuotas) score -= bonoDeCuotas(opts.cuotas, perfilDeReceta(recipe), opts.franja);
    const dt = dishType(recipe);
    if (favorites.has(recipe.id)) score -= BONO_FAVORITA;
    if (delCoach.has(recipe.id)) score -= BONO_FAVORITA_COACH;
    if (preferredDish.has(dt)) score -= BONO_TIPO_PREFERIDO;
    score -= BONO_POR_GUSTO_DE_TIPO * (gustoDeTipo.get(dt) ?? 0);
    score += CASTIGO_CAMBIADA * Math.min(MAX_VECES_CAMBIADA, evitadas[recipe.id] ?? 0);
    score -= BONO_ELEGIDA * Math.min(MAX_VECES_ELEGIDA, elegidas[recipe.id] ?? 0);
    if (arranqueSi.has(recipe.id)) score -= BONO_ARRANQUE_SI;
    if (arranqueNo.has(recipe.id)) score += CASTIGO_ARRANQUE_NO;
    // La media ración (legumbre en volumen) paga la fidelidad como si fuera
    // entera: servirse a la mitad no la hace «más fiel» que a los demás platos.
    const escalaDeComida = mediaRacion ? fit.scale / PARTE_DE_LEGUMBRE_EN_VOLUMEN : fit.scale;
    score += CASTIGO_POR_PASO_DE_ESCALA * Math.round(Math.abs(escalaDeComida - 1) / 0.25);
    if (prefs.disliked.some(f => ingredientMatch(recipe, f))) score += CASTIGO_NO_GUSTA;
    if (prefs.liked.some(f => ingredientMatch(recipe, f))) score -= BONO_GUSTA;
    if (opts.needsTupper && recipe.tupper) score -= BONO_TUPPER;
    if (prefs.quiereRapidas && !conTiempo && recipe.basica) score -= BONO_RAPIDAS;
    if (opts.batch && !recipe.tupper) score += CASTIGO_BATCH_SIN_TUPPER;
    if (usedIds.has(recipe.id)) score += CASTIGO_REPETIDA;
    const dishReuse = opts.usedDishTypes?.get(dt) ?? 0;
    // «Otra vez legumbre» no se castiga mientras la cuota de la semana la pida.
    if (dishReuse > 0 && !(dt === 'legumbre' && pideMasEstaSemana(opts.cuotas, 'legumbre'))) score += CASTIGO_TIPO_REPETIDO * dishReuse;
    if (fit.score > limite) score += FUERA_DE_BANDA;
    else if (prefs.azar) score += AZAR_EN_BANDA * prefs.azar();
    scored.push({ recipe, scale: fit.scale, macros: fit.macros, score, ...(fit.ajuste ? { ajuste: fit.ajuste } : {}), ...(mediaRacion ? { mediaRacion: true } : {}) });
  }
  return scored.sort((a, b) => a.score - b.score);
}

/** El encaje de un plato en una comida. Con `mediaLegumbre` (volumen), un plato
 *  de legumbre se encaja en la MITAD de lo que pide la comida: llena mucho para
 *  las kcal que da, y en volumen lo que cuesta es comer. Si ni así cabe (comida
 *  pequeña), se encaja entero como cualquier otro. */
function encajeDelPlato(recipe: Recipe, target: Macros, mode: DietMode, mediaLegumbre: boolean): { recipe: Recipe; fit: ReturnType<typeof bestScaleFit>; mediaRacion: boolean } {
  if (mediaLegumbre && perfilDeReceta(recipe).legumbre) {
    const mitad = conKcal({ p: target.p * PARTE_DE_LEGUMBRE_EN_VOLUMEN, hc: target.hc * PARTE_DE_LEGUMBRE_EN_VOLUMEN, g: target.g * PARTE_DE_LEGUMBRE_EN_VOLUMEN });
    const fit = bestScaleFit(recipe, mitad, mode);
    // El error se mide contra media comida: se pasa a la escala de la comida
    // entera para compararlo con los demás platos (si no, la legumbre «cuadra»
    // siempre mejor y sale el triple).
    if (fit) return { recipe, fit: { ...fit, score: round2(fit.score / PARTE_DE_LEGUMBRE_EN_VOLUMEN) }, mediaRacion: true };
  }
  return { recipe, fit: bestScaleFit(recipe, target, mode), mediaRacion: false };
}

// ─── Raciones y acompañamientos ──────────────────────────────────────────────

/** A qué macro se imputa un alimento de esa categoría (los mixtos, a la suya). */
function macroDe(category: FoodCategory): Macro {
  if (category === 'HC' || category === 'MIX_HC') return 'hc';
  if (category === 'GRASA' || category === 'MIX_GRASA') return 'g';
  return 'p';
}

/** ¿Un alimento de `origen` aporta a la macro `destino`? */
function aportaA(origen: FoodCategory, destino: Macro): boolean {
  return macrosDeRaciones(origen, 1)[destino] > 0;
}

/** Cuántas raciones de esa categoría caben en el hueco, contando TODO lo que
 *  aporta (un mixto arrastra proteína). A la baja, en pasos de 0,25: pasarse es
 *  peor que quedarse corto, lo que sobra no lo quita nadie. */
function cabenRaciones(category: FoodCategory, hueco: Macros): number {
  const una = macrosDeRaciones(category, 1);
  let tope = Infinity;
  for (const m of MACROS) if (una[m] > 0) tope = Math.min(tope, hueco[m] / una[m]);
  if (!Number.isFinite(tope)) return 0;
  return Math.max(0, Math.floor(tope / PASO_RACION + 1e-9) * PASO_RACION);
}

// Cierra lo que falta (nunca recorta un exceso) con alimentos sencillos del
// banco, en raciones de 0,25. Se llena un alimento hasta 2 raciones antes de
// pasar a otro, y el orden es fijo (mismo menú, mismos extras).
export function fillComplements(
  gap: Macros, foods: MealItem[], mode: DietMode, conditions?: readonly number[],
): MenuComplement[] {
  const simple = simpleComplementsFor(foods, conditions).filter(f => f.mode === mode);
  const result: MenuComplement[] = [];
  let hueco = sinNegativos(gap);
  const CAT_DE: Record<Macro, 'HC' | 'PROT' | 'GRASA'> = { hc: 'HC', p: 'PROT', g: 'GRASA' };
  for (const m of MACROS) {
    const candidates = simple.filter(f => encajaEnCategoria(f, CAT_DE[m]));
    if (candidates.length === 0) continue;
    const usados = new Set<string>();
    for (let n = 0; n < MAX_COMPLEMENTOS_POR_MACRO; n++) {
      const frescos = candidates.filter(f => !usados.has(f.label));
      const food = frescos.length > 0 ? frescos[0] : candidates[n % candidates.length];
      // Lo que cabe de ese alimento SIN pasarse en ninguna macro…
      const caben = cabenRaciones(food.category, hueco);
      // …acotado a lo que de verdad falta de la macro que se está cerrando.
      const faltan = Math.floor((hueco[m] / macrosDeRaciones(food.category, 1)[m]) / PASO_RACION + 1e-9) * PASO_RACION;
      const qty = Math.min(MAX_RACIONES_POR_COMPLEMENTO, caben, faltan);
      if (qty < MIN_COMPLEMENTO) break;
      usados.add(food.label);
      result.push({ foodLabel: food.label, category: food.category, quantity: round2(qty) });
      hueco = sinNegativos(restarMacros(hueco, macrosDeRaciones(food.category, qty)));
    }
  }
  return result;
}

/** ¿El día sale sin acompañamientos porque la semana ya va sobrada? Lo que
 *  manda es el balance de la SEMANA (Dani, 07-09-2026). */
export function sinExtrasPorLaSemana(balanceSemanaKcal: number): boolean {
  return balanceSemanaKcal > MARGEN_SEMANA_KCAL;
}

/** Lo que un día lleva de más (+) o de menos (−) respecto a su objetivo, en kcal. */
export function desviacionDelDia(dia: MenuDay): number {
  return Math.round(macrosDelDiaDeMenu(dia).kcal - objetivoDelDiaDeMenu(dia).kcal);
}

function recetasDe(pools: Record<number, Recipe[]>): Map<string, Recipe> {
  const m = new Map<string, Recipe>();
  for (const lista of Object.values(pools)) for (const r of lista) m.set(r.id, r);
  return m;
}

/* Antes que colgarle un alimento suelto al plato, se mira si la receta ya lleva
   algo de esa macro que se pueda servir en más cantidad: al arroz con pollo al
   que le faltan hidratos se le echa más arroz, no dos tostadas. Los mixtos
   (legumbre, tofu) entran mientras su arrastre de proteína quepa. */
function subirRaciones(
  candidatos: readonly IngredienteEscalable[],
  hueco: Macros,
): { raciones: MenuRacionExtra[]; restante: Macros } {
  let restante = sinNegativos(hueco);
  const raciones: MenuRacionExtra[] = [];
  if (candidatos.length === 0) return { raciones, restante };

  for (const m of MACROS) {
    if (raciones.length >= MAX_RACIONES_EXTRA_POR_COMIDA) break;
    const ing = candidatos.find(c => !raciones.some(r => r.ingrediente === c.nombreEnReceta) && aportaA(c.category, m) && macroDe(c.category) === m)
      ?? candidatos.find(c => !raciones.some(r => r.ingrediente === c.nombreEnReceta) && aportaA(c.category, m));
    if (!ing) continue;
    const cantidad = cabenRaciones(ing.category, restante);
    if (cantidad < MIN_RACION_EXTRA) continue;
    raciones.push({
      ingrediente: ing.nombreEnReceta,
      nombre: ing.nombre,
      category: ing.category,
      quantity: cantidad,
      gramos: Math.round(ing.gramosPorIntercambio * cantidad),
    });
    restante = sinNegativos(restarMacros(restante, macrosDeRaciones(ing.category, cantidad)));
  }
  return { raciones, restante };
}

/** El comodín, acotado: como mucho dos piezas y 300 kcal entre todas. Lo que
 *  no quepa NO se tapa: ese plato no era el adecuado para esa comida. */
function acotarAcompanamientos(propuestos: MenuComplement[], topeKcal = MAX_KCAL_ACOMPANAMIENTOS): MenuComplement[] {
  const out: MenuComplement[] = [];
  let kcal = 0;
  const tope = Math.min(MAX_KCAL_ACOMPANAMIENTOS, topeKcal);
  for (const c of propuestos) {
    if (out.length >= MAX_ACOMPANAMIENTOS_POR_COMIDA) break;
    if (esExtraDelCatalogo(c)) {
      // Un extra del catálogo va en piezas: entra entero o no entra.
      if (kcal + c.macros!.kcal > tope) break;
      out.push(c);
      kcal += c.macros!.kcal;
      continue;
    }
    const porRacion = macrosDeRaciones(c.category, 1).kcal;
    const cabe = Math.floor(Math.min(c.quantity, (tope - kcal) / porRacion) / PASO_RACION + 1e-9) * PASO_RACION;
    if (cabe < PASO_RACION) break;
    out.push(cabe === c.quantity ? c : { ...c, quantity: round2(cabe) });
    kcal += porRacion * cabe;
  }
  return out;
}

/* ─── Extras del catálogo (28-10-2026) ─────────────────────────────────────
   Con el catálogo de alimentos a mano, los acompañamientos salen de ahí en
   gramos reales y piezas (utils/extrasDelCatalogo.ts). Sin catálogo (tests,
   sin red) se sigue con el banco de intercambios. */
export interface ExtrasDelCatalogo {
  candidatos: CandidatoAExtra[];
  /** Veces que lleva servido cada alimento en lo que va de semana. Se muta: así
   *  el menú no repite siempre la misma fruta (Dani, 17-11-2026). */
  veces: Map<string, number>;
  /** Frutas distintas como mucho en la semana (`GeneratorPrefs.topeDeFrutas`). */
  topeDeFrutas?: number;
}

/** Lo que hace falta de las preferencias para elegir extras (una interfaz, no
 *  un `Pick`: el comprobador de iconos lee los literales de tipo). */
export interface PrefsDeExtras {
  liked: readonly string[];
  disliked: readonly string[];
  allergies: readonly string[];
  conditions?: readonly number[];
  dietType?: DietType;
  /** Lo que el atleta ha hecho con sus menús: de aquí salen los extras que se
   *  pone él (`extrasElegidos`), que le salen más veces. */
  cambios?: Pick<SenalesDeCambios, 'extrasElegidos'>;
  /** Frutas distintas como mucho en la semana. Ausente = sin tope. */
  topeDeFrutas?: number;
  /** Mes (1-12) para el que se genera; por defecto el de hoy. Solo los tests
   *  lo fijan: así la fruta de temporada no depende del día que se ejecuten. */
  mes?: number;
}

/** Los alimentos del catálogo que pueden ser extra de este atleta. Null si no hay catálogo o no sale ninguno. */
export function prepararExtras(
  catalogo: readonly AlimentoCatalogo[] | undefined,
  prefs: PrefsDeExtras,
  /** Contador de la SEMANA (lo crea `generateWeek`): sin él, cada día empieza
   *  de cero y vuelve a salir la misma fruta todos los días. */
  veces?: Map<string, number>,
): ExtrasDelCatalogo | null {
  if (!catalogo || catalogo.length === 0) return null;
  const candidatos = alimentosParaExtras(catalogo, {
    liked: prefs.liked, disliked: prefs.disliked, allergies: prefs.allergies, conditions: prefs.conditions, dietType: prefs.dietType,
    elegidos: prefs.cambios?.extrasElegidos, mes: prefs.mes,
  });
  return candidatos.length > 0 ? { candidatos, veces: veces ?? new Map(), ...(prefs.topeDeFrutas ? { topeDeFrutas: prefs.topeDeFrutas } : {}) } : null;
}

/** Más ración del mismo ingrediente se suma a la que ya había, no se duplica la línea. */
function fusionarRaciones(existentes: MenuRacionExtra[] | undefined, nuevas: MenuRacionExtra[]): MenuRacionExtra[] {
  const out = [...(existentes ?? [])];
  for (const n of nuevas) {
    const i = out.findIndex(r => r.ingrediente === n.ingrediente);
    if (i === -1) out.push(n);
    else out[i] = { ...out[i], quantity: round2(out[i].quantity + n.quantity), gramos: out[i].gramos + n.gramos };
  }
  return out;
}

/** Lo que le falta a UNA comida para llegar a su objetivo (nunca negativo). */
function huecoDeComida(meal: MenuMeal, objetivo: Macros): Macros {
  return sinNegativos(restarMacros(objetivo, macrosDeLaComida(meal)));
}

/** kcal de la comida: las de la receta y las de sus extras. */
function kcalDeLaComida(meal: MenuMeal): number {
  return Math.round(macrosDeLaComida(meal).kcal);
}

/** Los campos en intercambios que siguen leyendo los binarios viejos. */
function intercambiosDe(m: Macros) {
  const v = intercambiosDeMacros(m);
  return { HC: v.HC, PROT: v.PROT, GRASA: v.GRASA };
}

// ─── Día ─────────────────────────────────────────────────────────────────────

function emptyMeal(id: string, slot: MealSlotSpec): MenuMeal {
  return {
    id, slot: slot.slot, name: slot.name, recipeId: '', recipeName: 'Sin receta disponible', scale: 1,
    exch: { HC: 0, PROT: 0, GRASA: 0 }, macros: { ...VACIO }, kcal: 0, complements: [],
  };
}

// ─── Fruta obligatoria por ingesta (11-2026) ─────────────────────────────────

/** Para el banco de intercambios, cuando no hay catálogo por 100 g. */
const ES_FRUTA = /manzana|pera\b|pl[aá]tano|mandarina|kiwi|naranja|fruta|fresa|melocot[oó]n|uva|pi[ñn]a|sand[ií]a|mel[oó]n|ar[aá]ndano|cereza|mango|papaya|ciruela|albaricoque|higo|frambuesa|nectarina/i;
/** Hidratos de la pieza de postre que se le reserva al plato en «plato + fruta». */
const HC_FRUTA_DE_POSTRE = 20;
/** Piezas distintas como mucho en una ingesta de «solo fruta». */
const MAX_FRUTAS_SOLO = 3;

/** Fruta para tapar `hueco`, en hasta `cuantas` piezas distintas. Con catálogo
 *  en piezas exactas; sin él, en raciones del banco. Vacío si no hay fruta que quepa. */
export function frutaParaComida(
  hueco: Macros, cuantas: number, extras: ExtrasDelCatalogo | null,
  foods: MealItem[], mode: DietMode, conditions?: readonly number[],
  /** Las frutas que el coach admite en esa ingesta (`MealSlotSpec.frutas`).
   *  Vacío = las que haya. Si ninguna de las suyas cabe, se cae a todas: más
   *  vale una fruta distinta que ninguna. */
  soloEstas?: readonly string[],
): MenuComplement[] {
  const todas = extras?.candidatos.filter(c => c.familia === 'fruta') ?? [];
  const suyas = soloEstas && soloEstas.length > 0 ? todas.filter(c => soloEstas.includes(c.a.id)) : todas;
  const frutas = suyas.length > 0 ? suyas : todas;
  if (frutas.length === 0) {
    const delBanco = foods.filter(f => ES_FRUTA.test(f.label));
    return fillComplements(hueco, delBanco, mode, conditions).slice(0, cuantas).map(c => ({ ...c, obligatoria: true }));
  }
  const out: MenuComplement[] = [];
  const usadas = new Set<string>();
  let resto = sinNegativos(hueco);
  for (let n = 0; n < cuantas; n++) {
    const [c] = elegirExtras(resto, frutas.filter(f => !usadas.has(f.a.id)), 1, { veces: extras?.veces, topeDeFrutas: extras?.topeDeFrutas });
    if (!c) break;
    out.push({ ...c, obligatoria: true });
    usadas.add(c.alimentoId!);
    resto = sinNegativos(restarMacros(resto, c.macros!));
  }
  return out;
}

/** La pieza de postre de «plato + fruta»: lo que quepa hasta ~20 g de hidratos. */
function postreDeFruta(objetivo: Macros, extras: ExtrasDelCatalogo | null, foods: MealItem[], mode: DietMode, conditions?: readonly number[], frutas?: readonly string[]): MenuComplement[] {
  const hueco = conKcal({ p: objetivo.p, hc: Math.min(objetivo.hc, HC_FRUTA_DE_POSTRE), g: objetivo.g });
  return frutaParaComida(hueco, 1, extras, foods, mode, conditions, frutas);
}

/** El extra fijo del coach para esa ingesta, si toca ese día. Con varios
 *  caprichos, el que le toca el turno (ingestaPersonalizada.ts). */
export function extraFijoDelDia(slot: Pick<MealSlotSpec, 'extra' | 'extras' | 'fruta'>, day: WeekDay): MenuComplement[] {
  if (slot.fruta === 'solo') return [];
  const extra = extraDelDia(slot, day);
  return extra ? [complementoDeExtraFijo(extra)] : [];
}

/** Lo que la ingesta lleva sí o sí además del plato: la fruta de postre y el
 *  extra fijo de ese día. El plato se elige para lo que dejan. */
function fijosDeLaIngesta(
  slot: MealSlotSpec, day: WeekDay, objetivo: Macros, extras: ExtrasDelCatalogo | null,
  foods: MealItem[], mode: DietMode, conditions?: readonly number[],
): MenuComplement[] {
  const extra = extraFijoDelDia(slot, day);
  const fruta = slot.fruta === 'mas' ? postreDeFruta(sinLaFruta(objetivo, extra), extras, foods, mode, conditions, slot.frutas) : [];
  return [...fruta, ...extra];
}

/** Lo que le queda al plato después de la fruta obligatoria. */
export function sinLaFruta(objetivo: Macros, fruta: MenuComplement[]): Macros {
  return fruta.length > 0 ? conKcal(sinNegativos(restarMacros(objetivo, macrosDeAcompanamientos(fruta)))) : objetivo;
}

/** Ingesta de «solo fruta»: sin receta, la fruta como acompañamiento. */
function comidaDeFruta(id: string, slot: MealSlotSpec, fruta: MenuComplement[]): MenuMeal {
  const meal: MenuMeal = { ...emptyMeal(id, slot), recipeName: 'Fruta', soloFruta: true, complements: fruta };
  meal.kcal = kcalDeLaComida(meal);
  return meal;
}

/** Plato elegido con su fruta obligatoria de postre al lado. */
function conPostre(meal: MenuMeal, postre: MenuComplement[]): MenuMeal {
  if (postre.length === 0) return meal;
  meal.complements = [...postre, ...meal.complements];
  meal.kcal = kcalDeLaComida(meal);
  return meal;
}

/** Lo que el plato necesita saber del atleta para salir «a su manera». */
type PrefsDePlato = Pick<GeneratorPrefs, 'cambios' | 'arranque' | 'liked' | 'disliked' | 'allergies'>;

function buildMeal(
  id: string, slot: MealSlotSpec, recipe: Recipe, scale: number, macrosDelFit: Macros, ajuste?: AjusteDeReceta,
  prefs?: PrefsDePlato,
  extra: { mediaRacion?: boolean; integral?: { from: string; to: string }[] | null } = {},
): MenuMeal {
  // Los alimentos que el atleta cambia siempre (leche → bebida de avena) ya
  // van cambiados: equivalencia aproximada, los macros no se tocan.
  const deSiempre = sustitucionesPara(recipe, prefs?.cambios?.sustituciones) ?? [];
  // «Con cambios» del repaso: esta receta le vale sin esos ingredientes. Lo
  // gordo sale con sustituto; lo que se quita sin más resta sus macros (si la
  // receta los trae), y el cierre del día lo compensa.
  const delRepaso = cambiosDePlato(recipe, prefs?.arranque?.cambios?.[recipe.id], prefs);
  const quitados = new Set((delRepaso?.sin ?? []).map(normalizeStr));
  // Manda lo que dijo de ESTA receta; después, lo que cambia siempre; lo integral, al final.
  const ingredientSwaps: { from: string; to: string }[] = [];
  for (const s of [...(delRepaso?.swaps ?? []), ...deSiempre, ...(extra.integral ?? [])]) {
    if (!quitados.has(normalizeStr(s.from)) && !ingredientSwaps.some(x => x.from === s.from)) ingredientSwaps.push(s);
  }
  const macros = delRepaso?.menos ? redondearMacros(sinNegativos(restarMacros(macrosDelFit, escalarMacros(delRepaso.menos, scale)))) : macrosDelFit;
  const meal: MenuMeal = {
    id, slot: slot.slot, name: slot.name,
    recipeId: recipe.id, recipeName: recipe.name,
    recipeImage: fotoDeReceta(recipe),
    scale, macros, exch: intercambiosDe(macros), kcal: 0, complements: [],
    ...(ajuste ? { ajuste } : {}),
    ...(ingredientSwaps.length > 0 ? { ingredientSwaps } : {}),
    ...(delRepaso?.sin.length ? { sinIngredientes: delRepaso.sin } : {}),
    ...(extra.mediaRacion ? { mediaRacion: true } : {}),
  };
  meal.kcal = kcalDeLaComida(meal);
  return meal;
}

function diaVacio(day: WeekDay): MenuDay {
  return { day, dietId: null, target: { HC: 0, PROT: 0, GRASA: 0 }, objetivo: { ...VACIO }, meals: [] };
}

// Cierre común de la generación: reparte lo que le falta al DÍA entre las
// comidas, en dos pasos (Dani, 27-10-2026):
//
//   1. Más ración del propio plato. Lo que falta de cada macro va a las comidas
//      cuyo plato YA lleva algo de esa macro que se sirve en más cantidad —y
//      que admite tocarse (`admitePalancas`)—, aunque esa comida fuera bien de
//      por sí: «que ahí se haga la ingesta de proteína y se suba un poco la
//      carne». Las tortitas se quedan como están.
//   2. Lo que nadie absorbe se cierra con acompañamientos (fruta, pan, yogur)
//      en las comidas que se han quedado cortas, en proporción a lo cortas que
//      estén. Son los extras que el atleta ve como líneas aparte. Con catálogo
//      van en piezas exactas (28-10-2026): lo que una pieza no cubre se
//      ARRASTRA a la comida siguiente («los 30 g de plátano que no entran pasan
//      a la comida o a la cena»), y lo que sobra tras la última vuelve al plato
//      que admite más ración.
function finalizeDay(
  day: WeekDay, diet: Diet, target: Macros, targets: Macros[],
  meals: MenuMeal[], foods: MealItem[], mode: DietMode,
  recetasPorId?: Map<string, Recipe>,
  conditions?: readonly number[],
  balanceSemanaKcal = 0,
  extras: ExtrasDelCatalogo | null = null,
  /** Comidas de tanda (batch): su ración es la misma toda la semana, así que
   *  ni se les sube la ración ni llevan extras. Lo que falte lo cubren las demás. */
  fijas?: readonly boolean[],
  /** Lo del repaso que toca a los extras: la fruta que falta hoy (cuotas) y lo
   *  que no quiere en una comida concreta. */
  repaso: { cuotas?: SeguimientoDeCuotas | null; porComida?: PorComida } = {},
): MenuDay {
  const puesto = sumarMacros(...meals.map(macrosDeLaComida));
  const restanteDelDia = sinNegativos(restarMacros(target, puesto));
  const cero = () => ({ p: 0, hc: 0, g: 0 });

  // Paso 1: qué comidas pueden absorber cada macro con su propio plato.
  const escalables: IngredienteEscalable[][] = meals.map((meal, i) => {
    if (fijas?.[i]) return [];
    const receta = recetasPorId?.get(meal.recipeId) ?? null;
    const todos = receta && admitePalancas(receta) ? ingredientesEscalables(receta.ingredientsText, foods, mode) : [];
    // No se sube lo que el atleta le quita al plato, ni la legumbre que va a
    // media ración (volumen): lo que falte va en lo demás.
    const quitados = meal.sinIngredientes;
    return quitados?.length || meal.mediaRacion
      ? todos.filter(c => !quitados?.includes(c.nombreEnReceta) && !(meal.mediaRacion && esLegumbre(c.nombreEnReceta)))
      : todos;
  });
  const paraRaciones = meals.map(cero);
  for (const m of MACROS) {
    const pesos = escalables.map(cs => (cs.some(c => aportaA(c.category, m)) ? 1 : 0));
    if (pesos.reduce((s, v) => s + v, 0) <= 0) continue;
    repartirGramos(restanteDelDia[m], pesos).forEach((v, i) => { paraRaciones[i][m] = v; });
  }
  const absorbido = meals.map(cero);
  meals.forEach((meal, i) => {
    const { raciones, restante } = subirRaciones(escalables[i], conKcal(paraRaciones[i]));
    if (raciones.length > 0) meal.racionesExtra = raciones;
    for (const m of MACROS) absorbido[i][m] = Math.max(0, paraRaciones[i][m] - restante[m]);
  });

  // Paso 2: lo que sigue faltando al día, entre las comidas cortas.
  const sobrante = sinNegativos(restarMacros(restanteDelDia, conKcal(sumarMacros(...absorbido.map(conKcal)))));
  const huecos = meals.map((meal, i) => (targets[i] && !fijas?.[i] ? huecoDeComida(meal, targets[i]) : { ...VACIO }));
  const paraExtras = meals.map(cero);
  for (const m of MACROS) {
    const pesos = huecos.map(h => h[m]);
    if (pesos.reduce((s, v) => s + v, 0) <= 0) continue;
    repartirGramos(sobrante[m], pesos).forEach((v, i) => { paraExtras[i][m] = v; });
  }

  let kcalAcompDia = 0;
  const conExtras = !sinExtrasPorLaSemana(balanceSemanaKcal);
  // Los extras que valen para ESA comida: sin lo que no quiere en ella y, si
  // al día le falta fruta (cuota), sin pan mientras haya fruta que ofrecer.
  const candidatosDe = (meal: MenuMeal): CandidatoAExtra[] => {
    let c = extras?.candidatos ?? [];
    if (repaso.porComida) {
      const sinVetados = c.filter(x => !alimentoVetadoEnLaComida(x.a.nombre, repaso.porComida, meal.slot));
      if (sinVetados.length > 0) c = sinVetados;
    }
    if (faltaFrutaHoy(repaso.cuotas) && c.some(x => x.familia === 'fruta' && !x.fuera)) c = c.filter(x => x.familia !== 'pan');
    return c;
  };
  // Lo que una comida no llega a cubrir con sus piezas pasa a la siguiente.
  let arrastre: Macros = { ...VACIO };
  meals.forEach((meal, i) => {
    const quiere = conKcal({ p: paraExtras[i].p + arrastre.p, hc: paraExtras[i].hc + arrastre.hc, g: paraExtras[i].g + arrastre.g });
    // Lo que esta comida debería sumar: su plato, su ración extra y lo que el
    // día le asigna en extras (con lo arrastrado de la anterior, que es donde
    // se ha colocado). Se guarda porque es el tope de los extras que edita el
    // atleta (`topeDeExtra`, `acotarExtrasDeComida`).
    const objetivoComida = redondearMacros(sumarMacros(macrosDeLaComida(meal), quiere));
    meal.objetivoMacros = objetivoComida;
    meal.objetivo = intercambiosDe(objetivoComida);
    let puesto: Macros = { ...VACIO };
    if (conExtras) {
      const propuestos = extras
        ? elegirExtras(quiere, candidatosDe(meal), MAX_ACOMPANAMIENTOS_POR_COMIDA, { veces: extras.veces, topeDeFrutas: extras.topeDeFrutas })
        : fillComplements(quiere, foods, mode, conditions);
      const nuevos = acotarAcompanamientos(propuestos, MAX_KCAL_ACOMPANAMIENTOS_DIA - kcalAcompDia);
      meal.complements.push(...nuevos);
      if (repaso.cuotas) anotarExtras(repaso.cuotas, nuevos);
      puesto = macrosDeAcompanamientos(nuevos);
      kcalAcompDia += puesto.kcal;
    }
    arrastre = extras ? sinNegativos(restarMacros(quiere, puesto)) : { ...VACIO };
  });
  // Lo que sobra tras la última comida vuelve al plato que admite más ración,
  // empezando por la cena. Lo que ni así entra se deja: son los picos que no
  // llegan a media ración.
  if (extras && arrastre.kcal > 0) {
    for (let i = meals.length - 1; i >= 0 && arrastre.kcal > 0; i--) {
      if (escalables[i].length === 0) continue;
      const { raciones, restante } = subirRaciones(escalables[i], arrastre);
      if (raciones.length === 0) continue;
      meals[i].racionesExtra = fusionarRaciones(meals[i].racionesExtra, raciones);
      arrastre = restante;
    }
  }
  for (const meal of meals) meal.kcal = kcalDeLaComida(meal);
  return { day, dietId: diet.id, dietName: diet.name, target: intercambiosDe(target), objetivo: redondearMacros(target), meals };
}

export interface ReajustarDiaArgs {
  dia: MenuDay;
  diet: Diet;
  slots: MealSlotSpec[];
  foods: MealItem[];
  mode?: DietMode;
  recetasPorId?: Map<string, Recipe>;
  conditions?: readonly number[];
  /** Catálogo por 100 g: con él los extras salen en piezas exactas. */
  catalogo?: readonly AlimentoCatalogo[];
  /** Gustos y filtros del atleta para elegir esos extras. */
  prefs?: PrefsDeExtras;
}

/**
 * Vuelve a cuadrar un día cuyos platos han cambiado (el coach pulsó «otra
 * receta»): no vuelve a elegir recetas, solo rehace raciones extra y
 * acompañamientos contra el objetivo del día, con el mismo cierre que la
 * generación. Sin balance de semana: es un día suelto tocado a mano.
 */
export function reajustarDia(args: ReajustarDiaArgs): MenuDay {
  const { dia, diet, slots, foods, recetasPorId, conditions } = args;
  const mode = args.mode ?? 'OMNIVORO';
  const target = objetivoDeDieta(diet);
  const targets = slotTargets(target, slots);
  const meals: MenuMeal[] = dia.meals.map(m => ({
    ...m,
    macros: macrosDelPlato(m),
    racionesExtra: undefined,
    // La fruta que pidió el coach se queda; los extras de cuadrar se rehacen.
    complements: (m.complements ?? []).filter(c => c.obligatoria || c.delCoach),
  }));
  const extras = prepararExtras(args.catalogo, args.prefs ?? { liked: [], disliked: [], allergies: [], conditions });
  return finalizeDay(dia.day, diet, target, targets, meals, foods, mode, recetasPorId, conditions, 0, extras, meals.map(m => !!m.soloFruta));
}

export interface GenerateDayArgs {
  day: WeekDay;
  diet: Diet | null; // null = día libre, sin comidas
  slots: MealSlotSpec[];
  pools: Record<number, Recipe[]>; // recetas candidatas por franja (intakeType)
  foods: MealItem[];
  prefs: GeneratorPrefs;
  usedIds: Set<string>; // se muta: variedad de recetas entre días
  usedDishTypes?: Map<DishType, number>; // se muta: variedad de tipos de plato
  mode?: DietMode;
  /** kcal de más (+) o de menos (−) de los días ya generados de la semana. */
  balanceSemana?: number;
  /** Catálogo por 100 g: con él los extras salen en piezas exactas (28-10-2026). */
  catalogo?: readonly AlimentoCatalogo[];
  /** Se muta: veces que ha salido cada receta de una ingesta cerrada (rotación). */
  vecesCerradas?: Map<string, number>;
  /** Se muta: veces que lleva servido cada extra del catálogo esta semana. */
  vecesExtras?: Map<string, number>;
  /** Se muta: lo que lleva la semana de cada cuota (recomendaciones de Dani).
   *  Quien llama abre y cierra el día (`empezarDia` / `terminarDia`). */
  cuotas?: SeguimientoDeCuotas | null;
}

function bumpDishType(map: Map<DishType, number>, dt: DishType): void {
  map.set(dt, (map.get(dt) ?? 0) + 1);
}

export function generateDay(args: GenerateDayArgs): MenuDay {
  const { day, diet, slots, pools, foods, prefs, usedIds } = args;
  const mode = args.mode ?? 'OMNIVORO';
  const dishTypes = args.usedDishTypes ?? new Map<DishType, number>();
  if (!diet) return diaVacio(day);

  const target = objetivoDeDieta(diet);
  const targets = slotTargets(target, slots);

  // Franja a franja, recalculando lo que QUEDA del día: el pico que deja una
  // comida (la escala va de 0,25 en 0,25) lo absorbe la siguiente en vez de
  // sumarse. Nunca por debajo de cero.
  const extras = prepararExtras(args.catalogo, prefs, args.vecesExtras);
  const cuotas = args.cuotas ?? null;
  let restante: Macros = { ...target };
  const meals: MenuMeal[] = slots.map((slot, i) => {
    const disponible = sinNegativos(restante);
    const objetivoFranja = slotTargets(conKcal(disponible), slots.slice(i))[0] ?? targets[i];
    const id = `${day}_m${i + 1}`;
    if (cuotas) cuotas.pendientesHoy = slots.slice(i).map(s => s.slot);
    if (slot.fruta === 'solo') {
      const meal = comidaDeFruta(id, slot, frutaParaComida(objetivoFranja, MAX_FRUTAS_SOLO, extras, foods, mode, prefs.conditions, slot.frutas));
      if (cuotas) anotarExtras(cuotas, meal.complements);
      restante = restarMacros(restante, macrosDeLaComida(meal));
      return meal;
    }
    const postre = fijosDeLaIngesta(slot, day, objetivoFranja, extras, foods, mode, prefs.conditions);
    if (cuotas) anotarExtras(cuotas, postre);
    const soloEstas = cerradasDe(slot, prefs, [day]);
    const ranked = rankCandidates(pools[slot.slot] ?? [], sinLaFruta(objetivoFranja, postre), prefs, usedIds, {
      needsTupper: slot.needsTupper, mode, usedDishTypes: dishTypes, dias: [day], dietId: diet.id,
      soloEstas, veces: args.vecesCerradas, franja: slot.slot, cuotas, ultimaDelDia: i === slots.length - 1,
    });
    const pick = ranked[0];
    restante = restarMacros(restante, macrosDeAcompanamientos(postre));
    if (!pick) return conPostre(emptyMeal(id, slot), postre);
    usedIds.add(pick.recipe.id);
    if (soloEstas?.has(pick.recipe.id)) args.vecesCerradas?.set(pick.recipe.id, (args.vecesCerradas.get(pick.recipe.id) ?? 0) + 1);
    bumpDishType(dishTypes, dishType(pick.recipe));
    const meal = platoConCuotas(id, slot, pick, prefs, cuotas);
    // Lo que de verdad suma el plato (puede llevar un ingrediente de menos).
    restante = restarMacros(restante, macrosDelPlato(meal));
    return conPostre(meal, postre);
  });

  // La ingesta de solo fruta no lleva ración extra ni más acompañamientos.
  const cerradas = slots.map(sl => sl.fruta === 'solo');
  return finalizeDay(day, diet, target, targets, meals, foods, mode, recetasDe(pools), prefs.conditions, args.balanceSemana ?? 0, extras, cerradas,
    { cuotas, porComida: prefs.arranque?.porComida });
}

/** Monta el plato elegido y lo apunta en las cuotas: si al día le falta lo
 *  integral y el plato lleva pan, arroz o pasta blancos, salen integrales. */
function platoConCuotas(id: string, slot: MealSlotSpec, pick: MenuCandidate, prefs: GeneratorPrefs, cuotas: SeguimientoDeCuotas | null): MenuMeal {
  const perfil = cuotas ? perfilDeReceta(pick.recipe) : null;
  const integral = perfil ? cambioAIntegral(cuotas, perfil, [...prefs.disliked, ...prefs.allergies]) : null;
  const meal = buildMeal(id, slot, pick.recipe, pick.scale, pick.macros, pick.ajuste, prefs, { mediaRacion: pick.mediaRacion, integral });
  if (cuotas && perfil) {
    const integralPorCambio = !!integral && (meal.ingredientSwaps ?? []).some(s => integral.some(c => c.from === s.from && c.to === s.to));
    anotarReceta(cuotas, perfil, slot.slot, { integralPorCambio });
  }
  return meal;
}

// ─── Semana ──────────────────────────────────────────────────────────────────

export interface GenerateWeekArgs {
  schedule: Partial<Record<WeekDay, string | null>>;
  diets: Diet[];
  slots: MealSlotSpec[];
  pools: Record<number, Recipe[]>;
  foods: MealItem[];
  prefs: GeneratorPrefs;
  mode?: DietMode;
  batch?: boolean; // batch cooking: una receta por franja para toda la semana
  /** Catálogo por 100 g: con él los extras salen en piezas exactas (28-10-2026). */
  catalogo?: readonly AlimentoCatalogo[];
}

function media(vs: Macros[]): Macros {
  if (vs.length === 0) return { ...VACIO };
  return escalarMacros(sumarMacros(...vs), 1 / vs.length);
}

/** Franja que se cocina en la tanda: la que se lleva en táper, la comida y la cena. */
export function esFranjaDeTanda(slot: MealSlotSpec): boolean {
  return !!slot.needsTupper || slot.slot === 3 || slot.slot === 5;
}

// Batch cooking: UNA receta por franja para toda la semana (elegida contra la
// media de los objetivos de esa franja).
//
// Las franjas de tanda (`esFranjaDeTanda`) llevan además la MISMA ración todos
// los días: se cocina el domingo y se reparte en táperes iguales, así que no
// tiene sentido que el martes pida 180 g y el miércoles 140 g (Dani,
// 29-10-2026). Lo que el día pida de más o de menos lo absorben las demás
// comidas, que se reescalan cada día contra lo que les queda, y la semana
// cuadra en el diario por cupo semanal (utils/cupoSemanal.ts). Si la receta no
// encaja con la media, esa franja vuelve a ajustarse día a día.
function generateWeekBatch(args: GenerateWeekArgs): MenuDay[] {
  const { schedule, diets, slots, pools, foods, prefs } = args;
  const mode = args.mode ?? 'OMNIVORO';
  const dietsById = new Map(diets.map(d => [d.id, d]));
  const scheduledDiets = WEEK_DAYS
    .map(day => (schedule[day] ? dietsById.get(schedule[day]!) ?? null : null))
    .filter((d): d is Diet => d != null);
  const diasDeLaTanda = WEEK_DAYS.filter(d => !!schedule[d]);
  const idsDeLaTanda = new Set(scheduledDiets.map(d => d.id));
  const dietaDeLaTanda = idsDeLaTanda.size === 1 ? [...idsDeLaTanda][0] : null;

  const repTargets = slots.map((_, i) => media(scheduledDiets.map(d => slotTargets(objetivoDeDieta(d), slots)[i])));
  const usedAcrossSlots = new Set<string>();
  // Cuotas: la tanda es UN día que se repite toda la semana, así que cada
  // plato elegido cuenta por todos los días de la tanda.
  const cuotas = crearSeguimiento(prefs.recomendaciones, { dias: diasDeLaTanda.length, dietType: prefs.dietType });
  if (cuotas) empezarDia(cuotas, diasDeLaTanda.length);
  /** Cómo sale el plato de cada franja: a media ración (legumbre en volumen) y con qué cambios a integral. */
  const delPlato: { mediaRacion?: boolean; integral?: { from: string; to: string }[] | null }[] = slots.map(() => ({}));
  const slotRecipe: (Recipe | null)[] = slots.map((slot, i) => {
    if (slot.fruta === 'solo') return null;
    if (cuotas) cuotas.pendientesHoy = slots.slice(i).map(s => s.slot);
    const ranked = rankCandidates(pools[slot.slot] ?? [], repTargets[i], prefs, usedAcrossSlots, { needsTupper: slot.needsTupper, batch: true, mode, dias: diasDeLaTanda, dietId: dietaDeLaTanda, soloEstas: cerradasDe(slot, prefs, diasDeLaTanda), franja: slot.slot, cuotas, ultimaDelDia: i === slots.length - 1 });
    const pick = ranked[0] ?? null;
    if (!pick) return null;
    usedAcrossSlots.add(pick.recipe.id);
    const perfil = cuotas ? perfilDeReceta(pick.recipe) : null;
    const integral = perfil ? cambioAIntegral(cuotas, perfil, [...prefs.disliked, ...prefs.allergies]) : null;
    delPlato[i] = { mediaRacion: pick.mediaRacion, integral };
    if (cuotas && perfil) anotarReceta(cuotas, perfil, slot.slot, { integralPorCambio: !!integral });
    return pick.recipe;
  });
  if (cuotas) terminarDia(cuotas);
  /** El encaje del plato fijo de la franja `i` en `objetivo`, con su media ración si le toca. */
  const encajar = (i: number, objetivo: Macros) => encajeDelPlato(slotRecipe[i]!, objetivo, mode, !!delPlato[i].mediaRacion).fit;
  const racionFija = slots.map((slot, i) => (slotRecipe[i] && esFranjaDeTanda(slot) ? encajar(i, repTargets[i]) : null));
  const fijas = racionFija.map(f => f != null);
  const flexibles = slots.filter((_, i) => !fijas[i]);
  const extras = prepararExtras(args.catalogo, prefs);
  // Ni ración ni extras: las de tanda (misma ración toda la semana) y las de solo fruta.
  const cerradas = slots.map((sl, i) => fijas[i] || sl.fruta === 'solo');

  let balanceSemana = 0;
  return WEEK_DAYS.map(day => {
    const dietId = schedule[day] ?? null;
    const diet = dietId ? dietsById.get(dietId) ?? null : null;
    if (!diet) return diaVacio(day);
    const target = objetivoDeDieta(diet);
    const delDia = slotTargets(target, slots);

    // Primero lo fijo; lo que queda del día, entre las franjas que se ajustan.
    const fijasDelDia: (MenuMeal | null)[] = slots.map((slot, i) => {
      const fit = racionFija[i];
      return fit ? buildMeal(`${day}_m${i + 1}`, slot, slotRecipe[i]!, fit.scale, fit.macros, fit.ajuste, prefs, delPlato[i]) : null;
    });
    const puestoFijo = sumarMacros(...fijasDelDia.filter((m): m is MenuMeal => m != null).map(macrosDeLaComida));
    const paraFlexibles = flexibles.length > 0 ? slotTargets(sinNegativos(restarMacros(target, puestoFijo)), flexibles) : [];
    let k = 0;
    const targets = slots.map((_, i) => (fijas[i] ? macrosDeLaComida(fijasDelDia[i]!) : (fijas.some(Boolean) ? paraFlexibles[k++] : delDia[i])));

    const meals: MenuMeal[] = slots.map((slot, i) => {
      const id = `${day}_m${i + 1}`;
      if (slot.fruta === 'solo') return comidaDeFruta(id, slot, frutaParaComida(targets[i], MAX_FRUTAS_SOLO, extras, foods, mode, prefs.conditions, slot.frutas));
      // La de tanda lleva su ración de siempre; la fruta de postre va aparte.
      const postre = fijosDeLaIngesta(slot, day, targets[i], extras, foods, mode, prefs.conditions);
      const fija = fijasDelDia[i];
      if (fija) return conPostre(fija, postre);
      const paraElPlato = sinLaFruta(targets[i], postre);
      const fixed = slotRecipe[i];
      if (fixed) {
        const fit = encajar(i, paraElPlato);
        if (fit) return conPostre(buildMeal(id, slot, fixed, fit.scale, fit.macros, fit.ajuste, prefs, delPlato[i]), postre);
      }
      const ranked = rankCandidates(pools[slot.slot] ?? [], paraElPlato, prefs, new Set(), { needsTupper: slot.needsTupper, batch: true, mode, dias: [day], dietId: diet.id, soloEstas: cerradasDe(slot, prefs, [day]), franja: slot.slot });
      const pick = ranked[0];
      return conPostre(pick ? buildMeal(id, slot, pick.recipe, pick.scale, pick.macros, pick.ajuste, prefs, { mediaRacion: pick.mediaRacion }) : emptyMeal(id, slot), postre);
    });
    const generado = finalizeDay(day, diet, target, targets, meals, foods, mode, recetasDe(pools), prefs.conditions, balanceSemana, extras, cerradas,
      { porComida: prefs.arranque?.porComida });
    balanceSemana += desviacionDelDia(generado);
    return generado;
  });
}

// Variedad (prefs.variety):
//  1-2  monótono  — un día por dieta, clonado a todos los días con esa dieta.
//  3    equilibrado — sin repetir receta dentro de la misma dieta.
//  4-5  máxima    — sin repetir receta en toda la semana.
// args.batch manda sobre la variedad (ver generateWeekBatch).
export function generateWeek(args: GenerateWeekArgs): MenuDay[] {
  if (args.batch) return generateWeekBatch(args);
  const { schedule, diets, slots, pools, foods, prefs } = args;
  const mode = args.mode ?? 'OMNIVORO';
  const dietsById = new Map(diets.map(d => [d.id, d]));
  const globalUsed = new Set<string>();
  const perDietUsed = new Map<string, Set<string>>();
  const perDietTemplate = new Map<string, MenuDay>();
  const globalDishTypes = new Map<DishType, number>();
  const perDietDishTypes = new Map<string, Map<DishType, number>>();
  const vecesCerradas = new Map<string, number>();
  // Un solo contador de extras para toda la semana: si cada día empezara de
  // cero, la misma pieza de fruta ganaría los siete días.
  const vecesExtras = new Map<string, number>();
  // Qué ingestas llevan extra fijo cada día: el postre puede tocar solo algunos.
  const patronDeFijos = (d: WeekDay) => slots.map(sl => (extraFijoDelDia(sl, d).length > 0 ? '1' : '0')).join('');
  const cuantosFijos = (d: WeekDay) => slots.filter(sl => extraFijoDelDia(sl, d).length > 0).length;

  // El balance de la semana decide si un día lleva acompañamientos.
  let balanceSemana = 0;
  const conBalance = (dia: MenuDay): MenuDay => { balanceSemana += desviacionDelDia(dia); return dia; };
  // Cuotas de la semana (recomendaciones de Dani que aceptó en el repaso).
  const diasDe = (dietId: string) => WEEK_DAYS.filter(d => schedule[d] === dietId).length;
  const cuotas = crearSeguimiento(prefs.recomendaciones, {
    dias: WEEK_DAYS.filter(d => !!schedule[d] && dietsById.has(schedule[d]!)).length, dietType: prefs.dietType,
  });
  /** Genera un día apuntándolo en las cuotas. `peso` = días a los que sirve
   *  (una plantilla que se repite cuenta por todos los suyos). */
  const conCuotas = (peso: number, generar: () => MenuDay): MenuDay => {
    if (!cuotas) return generar();
    empezarDia(cuotas, peso);
    const dia = generar();
    terminarDia(cuotas);
    return dia;
  };

  return WEEK_DAYS.map(day => {
    const dietId = schedule[day] ?? null;
    const diet = dietId ? dietsById.get(dietId) ?? null : null;
    if (!diet) return diaVacio(day);
    if (prefs.variety <= 2) {
      let template = perDietTemplate.get(diet.id);
      if (!template) {
        // La plantilla se hace con el día que más extras fijos lleva: a los
        // demás se les rellena lo que el extra deja libre; al revés habría que
        // quitarle plato a un día ya hecho.
        const modelo = WEEK_DAYS.filter(d => schedule[d] === diet.id).reduce((mejor, d) => (cuantosFijos(d) > cuantosFijos(mejor) ? d : mejor), day);
        template = conCuotas(diasDe(diet.id), () => generateDay({ day: modelo, diet, slots, pools, foods, prefs, usedIds: new Set(), mode, balanceSemana, catalogo: args.catalogo, vecesCerradas, vecesExtras, cuotas }));
        perDietTemplate.set(diet.id, template);
      }
      const clon: MenuDay = { ...template, day, meals: template.meals.map((m, i) => ({ ...m, id: `${day}_m${i + 1}` })) };
      if (patronDeFijos(day) === patronDeFijos(template.day)) return conBalance(clon);
      // Mismos platos, pero lo fijo es lo de ESTE día: se vuelve a cuadrar.
      const conLoDeHoy: MenuDay = {
        ...clon,
        meals: clon.meals.map((m, i) => ({ ...m, complements: [...m.complements.filter(c => !c.fijo), ...(slots[i] ? extraFijoDelDia(slots[i], day) : [])] })),
      };
      return conBalance(reajustarDia({ dia: conLoDeHoy, diet, slots, foods, mode, recetasPorId: recetasDe(pools), conditions: prefs.conditions, catalogo: args.catalogo, prefs }));
    }
    if (prefs.variety === 3) {
      const usedIds = perDietUsed.get(diet.id) ?? new Set<string>();
      perDietUsed.set(diet.id, usedIds);
      const usedDishTypes = perDietDishTypes.get(diet.id) ?? new Map<DishType, number>();
      perDietDishTypes.set(diet.id, usedDishTypes);
      return conBalance(conCuotas(1, () => generateDay({ day, diet, slots, pools, foods, prefs, usedIds, usedDishTypes, mode, balanceSemana, catalogo: args.catalogo, vecesCerradas, vecesExtras, cuotas })));
    }
    return conBalance(conCuotas(1, () => generateDay({ day, diet, slots, pools, foods, prefs, usedIds: globalUsed, usedDishTypes: globalDishTypes, mode, balanceSemana, catalogo: args.catalogo, vecesCerradas, vecesExtras, cuotas })));
  });
}

// ─── Tolerancia ──────────────────────────────────────────────────────────────

/** kcal de más (+) o de menos (−) del día. */
export function dayGlobalDeviation(day: MenuDay): number {
  return desviacionDelDia(day);
}

/** ¿El día está cuadrado? El total a ±100 kcal y cada macro a ±100 kcal (o
 *  ±20 % de lo que pide esa macro, lo que sea mayor). */
export function isDayWithinTolerance(day: MenuDay): boolean {
  if (day.meals.length === 0) return true;
  const objetivo = objetivoDelDiaDeMenu(day);
  const puesto = macrosDelDiaDeMenu(day);
  if (Math.abs(puesto.kcal - objetivo.kcal) > TOLERANCIA_DIA_KCAL) return false;
  return MACROS.every(m => Math.abs(kcalDeMacro(puesto, m) - kcalDeMacro(objetivo, m))
    <= Math.max(TOLERANCIA_MACRO_KCAL, kcalDeMacro(objetivo, m) * TOLERANCIA_MACRO_PCT));
}

// ─── Cambiar un plato (atleta) ───────────────────────────────────────────────

export type SwapFit = 'exacto' | 'aproximado';

export interface SwapCandidate extends MenuCandidate {
  fit: SwapFit;
  /** Raciones extra que le tocan a ESTA receta si se acepta el cambio. */
  raciones: MenuRacionExtra[];
  /** Cómo quedaría el día (puesto − objetivo), en kcal y gramos. */
  drift: Macros;
  /** Lo mismo en kcal totales. */
  driftTotal: number;
}

// Hasta dónde puede moverse el DÍA al aceptar un cambio: el total y cada macro.
const SWAP_TOTAL_EXACTO_KCAL = 100;
const SWAP_TOTAL_APROX_KCAL = 200;
const SWAP_MACRO_MIN_EXACTO_KCAL = 100;
const SWAP_MACRO_MIN_APROX_KCAL = 150;
const SWAP_MACRO_PCT_EXACTO = 0.15;
const SWAP_MACRO_PCT_APROX = 0.25;

/**
 * Alternativas para el PLATO de una comida que, aceptadas, no dejan el día peor
 * de lo que ya estaba (por signo, en el total y en cada macro). Los
 * acompañamientos se quedan; las raciones extra van con el plato, así que la
 * receta nueva recibe las suyas. Todas las que encajan, en dos niveles
 * ('exacto' / 'aproximado') y repartidas por tipo de plato en ronda.
 */
export function findSwapAlternatives(
  day: MenuDay,
  mealId: string,
  pool: Recipe[],
  prefs: GeneratorPrefs,
  count = Infinity,
  mode: DietMode = 'OMNIVORO',
  foods: MealItem[] = [],
  /** Recetas cerradas de esa ingesta (`cerradasDe`): el atleta solo ve esas. */
  soloEstas?: RecetasCerradas,
): SwapCandidate[] {
  const meal = day.meals.find(m => m.id === mealId);
  if (!meal) return [];
  const objetivoDia = objetivoDelDiaDeMenu(day);
  const plato = macrosDelPlato(meal);
  const acompanamientos = macrosDeAcompanamientos(meal.complements);
  const objetivoDeLaComidaAhora = macrosDeLaComida(meal);
  const otras = sumarMacros(acompanamientos, ...day.meals.filter(m => m.id !== mealId).map(macrosDeLaComida));
  // Una comida sin plato apunta a lo que le falta al día, no a cero. Con
  // plato, se busca contra lo que la comida DEBERÍA sumar (su objetivo menos
  // los acompañamientos), no contra el plato actual: si no, se replicaba el
  // desencaje del plato que se sustituye (B2, 26-10-2026).
  const platoVacio = !meal.recipeId || plato.kcal < 25;
  const objetivoPlato = platoVacio ? conKcal(sinNegativos(restarMacros(objetivoDia, otras)))
    : meal.objetivoMacros ? conKcal(sinNegativos(restarMacros(meal.objetivoMacros, acompanamientos)))
    : plato;
  const usedIds = new Set(day.meals.filter(m => m.id !== mealId).map(m => m.recipeId));

  // Cómo está el día AHORA: un cambio no puede dejarlo peor de lo que ya estaba.
  const actual = macrosDelDiaDeMenu(day);
  const desvio = restarMacros(actual, objetivoDia);
  const tol = (min: number, pct: number) => Object.fromEntries(MACROS.map(m => [m, Math.max(min, kcalDeMacro(objetivoDia, m) * pct)])) as Record<Macro, number>;
  const tolExacto = tol(SWAP_MACRO_MIN_EXACTO_KCAL, SWAP_MACRO_PCT_EXACTO);
  const tolAprox = tol(SWAP_MACRO_MIN_APROX_KCAL, SWAP_MACRO_PCT_APROX);
  const exceso = (valor: number, yaHabia: number): number =>
    valor >= 0 ? Math.max(0, valor - Math.max(0, yaHabia)) : Math.max(0, -valor - Math.max(0, -yaHabia));

  const graded: SwapCandidate[] = [];
  for (const c of rankCandidates(pool, objetivoPlato, prefs, usedIds, { mode, dias: [day.day], ambito: 'cambios', dietId: day.dietId, soloEstas, franja: meal.slot })) {
    const hueco = sinNegativos(restarMacros(objetivoDeLaComidaAhora, sumarMacros(c.macros, acompanamientos)));
    const escalables = admitePalancas(c.recipe) ? ingredientesEscalables(c.recipe.ingredientsText, foods, mode) : [];
    const { raciones } = subirRaciones(escalables, hueco);
    const aporta = sumarMacros(c.macros, macrosDeRacionesExtra(raciones));
    const drift = redondearMacros(restarMacros(sumarMacros(otras, aporta), objetivoDia));
    const driftTotal = Math.round(drift.kcal);
    const dentro = (topeTotal: number, topeMacro: Record<Macro, number>) =>
      exceso(driftTotal, desvio.kcal) <= topeTotal
      && MACROS.every(m => exceso(kcalDeMacro(drift, m), kcalDeMacro(desvio, m)) <= topeMacro[m]);
    if (dentro(SWAP_TOTAL_EXACTO_KCAL, tolExacto)) graded.push({ ...c, fit: 'exacto', drift, driftTotal, raciones });
    else if (dentro(SWAP_TOTAL_APROX_KCAL, tolAprox)) graded.push({ ...c, fit: 'aproximado', drift, driftTotal, raciones });
  }

  const porRondas = (cands: SwapCandidate[]): SwapCandidate[] => {
    const groups = new Map<DishType, SwapCandidate[]>();
    for (const c of cands) {
      const dt = dishType(c.recipe);
      const g = groups.get(dt);
      if (g) g.push(c); else groups.set(dt, [c]);
    }
    const queues = [...groups.values()].sort((a, b) => a[0].score - b[0].score);
    const out: SwapCandidate[] = [];
    let anyLeft = true;
    for (let round = 0; anyLeft; round++) {
      anyLeft = false;
      for (const q of queues) {
        if (round >= q.length) continue;
        anyLeft = true;
        out.push(q[round]);
      }
    }
    return out;
  };
  const ordenadas = [
    ...porRondas(graded.filter(c => c.fit === 'exacto')),
    ...porRondas(graded.filter(c => c.fit === 'aproximado')),
  ];
  return count === Infinity ? ordenadas : ordenadas.slice(0, count);
}

// ─── Batch-cooking plan ──────────────────────────────────────────────────────

export interface BatchRecipeEntry {
  recipeId: string;
  recipeName: string;
  recipeImage?: string;
  totalScale: number;   // sum of scales across the week (≈ servings to cook)
  servings: number;     // totalScale rounded to a whole number of portions
  occurrences: { day: WeekDay; mealName: string; scale: number }[];
}

// Consolidated "cook once for the week" view: groups every meal of the week by
// recipe and sums how much of each you need to prep. Works on any menu (even
// non-batch), but it's most useful — and shortest — for batch-generated ones.
export function buildBatchPlan(days: MenuDay[]): BatchRecipeEntry[] {
  const byRecipe = new Map<string, BatchRecipeEntry>();
  for (const day of days) {
    for (const meal of day.meals) {
      if (!meal.recipeId) continue;
      const entry = byRecipe.get(meal.recipeId) ?? {
        recipeId: meal.recipeId, recipeName: meal.recipeName, recipeImage: meal.recipeImage,
        totalScale: 0, servings: 0, occurrences: [],
      };
      entry.totalScale = round2(entry.totalScale + meal.scale);
      entry.occurrences.push({ day: day.day, mealName: meal.name, scale: meal.scale });
      byRecipe.set(meal.recipeId, entry);
    }
  }
  const list = Array.from(byRecipe.values());
  // Hacia arriba, no al más cercano: esto es cuánto hay que COCINAR el domingo.
  // Redondeando a la baja, una semana que suma 2,25 raciones decía «cocina 2» y
  // el atleta se quedaba sin comida el último día — que es justo el día en que
  // se abandona el menú. Pasarse sobran las sobras; quedarse corto rompe el plan.
  for (const e of list) e.servings = Math.max(1, Math.ceil(e.totalScale));
  return list.sort((a, b) => b.totalScale - a.totalScale);
}

// ─── Menú desactualizado ─────────────────────────────────────────────────────

/**
 * ¿Ha cambiado algo desde que se generó? El calendario (otra dieta ese día) o
 * el objetivo de la dieta. Se compara contra la dieta CON los ajustes de la
 * semana del menú (`program` + `menu.semanaPrograma`): el menú se generó así, y
 * comparar con la dieta pelada lo marcaba «desactualizado» en cualquier semana
 * con ajustes aunque no hubiera cambiado nada.
 */
export function isMenuStale(
  menu: { days: MenuDay[]; semanaPrograma?: number },
  schedule: Partial<Record<WeekDay, string | null>>,
  diets: Diet[],
  program?: NutritionProgram | null,
): boolean {
  const dietsById = new Map(diets.map(d => [d.id, d]));
  const semana = menu.semanaPrograma ?? (program ? semanaDelPrograma(program, hoyIsoLocal()) : undefined);
  const mantenimiento = program && semana != null ? (program.semanasMantenimiento ?? []).includes(semana) : false;
  const ajustes = program && semana != null ? ajustesDeLaSemana(program, semana) : [];
  for (const day of menu.days) {
    const currentDietId = schedule[day.day] ?? null;
    if (currentDietId !== day.dietId) return true;
    if (!currentDietId) continue;
    const diet = dietsById.get(currentDietId);
    if (!diet) return true;
    const ahora = objetivoDeDieta(ajustes.length > 0 || mantenimiento ? aplicarAjustes(diet, ajustes, { mantenimiento, mantenimientoG: gramosDeMantenimiento(program) }) : diet);
    const entonces = objetivoDelDiaDeMenu(day);
    if (MACROS.some(m => Math.abs(ahora[m] - entonces[m]) > 1)) return true;
  }
  return false;
}

// ─── Tope de extras ──────────────────────────────────────────────────────────

/* El extra RELLENA lo que falta, no añade por encima (Dani, auditoría §6). El
 * tope sale del objetivo de la comida guardado al generar; en menús anteriores
 * a 09-2026 no hay y NO se recorta (clampar sobre una suposición se comería
 * extras legítimos). */

/** Cuántas raciones de `category` caben todavía como extra en esta comida.
 *  `Infinity` si la comida no trae objetivo guardado. `excluirComplemento` es el
 *  índice del extra que se está midiendo (que no cuente contra sí mismo). */
export function topeDeExtra(
  meal: MenuMeal,
  category: FoodCategory,
  excluirComplemento?: number,
): number {
  const objetivo = objetivoDeLaComida(meal);
  if (!objetivo) return Infinity;
  const sinEse: MenuMeal = excluirComplemento == null ? meal : {
    ...meal,
    complements: meal.complements.filter((_, i) => i !== excluirComplemento),
  };
  return cabenRaciones(category, huecoDeComida(sinEse, objetivo));
}

/** Lo que le queda a la comida para su objetivo sin contar el extra `excluirComplemento`
 *  (el que se está cambiando). Null en menús muy viejos sin objetivo: entonces cabe todo. */
export function huecoParaExtra(meal: MenuMeal, excluirComplemento?: number): Macros | null {
  const objetivo = objetivoDeLaComida(meal);
  if (!objetivo) return null;
  const sinEse: MenuMeal = excluirComplemento == null ? meal : {
    ...meal,
    complements: meal.complements.filter((_, i) => i !== excluirComplemento),
  };
  return huecoDeComida(sinEse, objetivo);
}

/**
 * Recorta los extras de una comida a lo que de verdad cabe. Pura e idempotente:
 * una comida que ya cabe se devuelve TAL CUAL (misma referencia). Se aplica al
 * escribir el menú (`updateWeeklyMenu`), el único paso por el que pasan todas
 * las ediciones del atleta y del coach.
 */
export function acotarExtrasDeComida(meal: MenuMeal): { meal: MenuMeal; recortado: boolean } {
  const objetivo = objetivoDeLaComida(meal);
  if (!objetivo) return { meal, recortado: false };
  let recortado = false;
  let acumulado: MenuMeal = { ...meal, complements: [], racionesExtra: [] };

  const raciones: MenuRacionExtra[] = [];
  for (const r of meal.racionesExtra ?? []) {
    const cabe = Math.min(r.quantity, cabenRaciones(r.category, huecoDeComida(acumulado, objetivo)));
    if (cabe < PASO_RACION) { recortado = true; continue; }
    const ajustada = cabe === r.quantity ? r
      : { ...r, quantity: round2(cabe), gramos: Math.round((r.gramos / r.quantity) * cabe) };
    if (ajustada !== r) recortado = true;
    raciones.push(ajustada);
    acumulado = { ...acumulado, racionesExtra: raciones };
  }
  const complementos: MenuComplement[] = [];
  for (const c of meal.complements) {
    if (esExtraDelCatalogo(c)) {
      // En piezas: se baja de media en media hasta que cabe; si ni la mínima cabe, fuera.
      const ajustado = recortarExtra(huecoDeComida(acumulado, objetivo), c);
      if (!ajustado) { recortado = true; continue; }
      if (ajustado !== c) recortado = true;
      complementos.push(ajustado);
      acumulado = { ...acumulado, complements: complementos };
      continue;
    }
    const cabe = Math.min(c.quantity, cabenRaciones(c.category, huecoDeComida(acumulado, objetivo)));
    if (cabe < PASO_RACION) { recortado = true; continue; }
    const ajustado = cabe === c.quantity ? c : { ...c, quantity: round2(cabe) };
    if (ajustado !== c) recortado = true;
    complementos.push(ajustado);
    acumulado = { ...acumulado, complements: complementos };
  }
  if (!recortado) return { meal, recortado: false };
  const recortada: MenuMeal = {
    ...meal,
    complements: complementos,
    ...(meal.racionesExtra ? { racionesExtra: raciones } : {}),
  };
  return { meal: { ...recortada, kcal: kcalDeLaComida(recortada) }, recortado: true };
}
