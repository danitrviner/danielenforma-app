import { useReglasDeReceta, useListaDeMenu, useSeleccionDeRecetas, useIngestasAMedida, useTopeDeFrutas, reglasDeRecetaKey, accesoGlobalKey } from '../hooks/useReglasDeReceta';
import { comidasFueraDeAMedida, conIngestasAMedida, idsCerrados, ingestasDeSlots, textoDeFueraDeAMedida, type GustosParaMarcar } from '../utils/ingestaPersonalizada';
import AvisoAMedida from './AvisoAMedida';
import { useToast } from '../hooks/useToast';
import { recetasFijasDelMenu, tambienEnLaMuestra } from '../utils/seleccionDeRecetas';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccesoGlobalARecetas } from '../utils/accesoARecetas';
import { useRecetasDelAtleta, cargarRecetasDelAtleta, favoritasConLasSuyas } from '../hooks/useRecetasDelAtleta';
import {
  OnboardingData, Diet, AthleteDietConfig, AthleteNutritionConfig, Recipe, RecipeFavorites,
  MealItem, WeeklyMenu, MenuDay, WeekDay, FoodCategory, DietMode,
  Macros, MenuMeal,
} from '../types';
import { queryRecetasForGenerator, getRecipes, getRecipeById, createRecipe, getFoodItems, createWeeklyMenu, updateWeeklyMenu, publishWeeklyMenu, getRecipeFavorites, getNutritionProgram, getWeeklyMenusForAthlete, saveReglasDeReceta, saveAccesoGlobalARecetas } from '../dbService';
import { senalesDeCambios, type SenalesDeCambios } from '../utils/gustosDelAtleta';
import { semanaDelPrograma, totalSemanas, ajustesDeLaSemana, aplicarAjustes, kcalDeDieta, gramosDeMantenimiento } from '../utils/semanasNutricion';
import { hoyIsoLocal } from '../utils/trainingWeek';
import {
  slotsFromOnboarding, generateWeek, generateDay, isDayWithinTolerance,
  dayGlobalDeviation, rankCandidates, slotTargets, recipeMatchesSlot,
  buildBatchPlan, reajustarDia, MealSlotSpec, GeneratorPrefs, MenuCandidate, filtroDuro, sinLaFruta, cerradasDe,
  bestScaleFit,
} from '../utils/menuEngine';
import { athleteConditions } from '../utils/dietaryRestrictions';
import { dietTypeVigente } from '../utils/foodPrefs';
import { intercambiosDeMacros } from '../utils/macrosLegado';
import { macrosDelPlato, objetivoDelDiaDeMenu } from '../utils/menuMacros';
import { faseDelMenu, comidasPorMontar, cumplimientoDeCuotas, ingestaMontada } from '../utils/repasoEnElMenu';
import CuotasDelRepaso from './nutrition/repaso/CuotasDelRepaso';
import { textoSin } from './nutrition/repaso/RepasoEnElPlato';
import { macrosDeReceta } from '../utils/macrosDeReceta';
import { coincideBusqueda } from '../utils/busqueda';
import { esExtraDelCatalogo, textoDeExtra } from '../utils/extrasDelCatalogo';
import { getCatalogoAlimentos } from '../dbService';
import type { AlimentoCatalogo } from '../utils/catalogoAlimentos';
import { buildShoppingList } from '../utils/menuShoppingList';
import { DISH_TYPES, DishType } from '../utils/dishTypes';
import { Icon, Button, Input, Select, SearchField } from './ui';
import { fotoDeReceta } from '../utils/fotoDeReceta';
import FotoDeReceta from './FotoDeReceta';
import PaquetesDelGenerador from './PaquetesDelGenerador';
import IngestasDelMenu from './IngestasDelMenu';
import PlatoDelMenuCoach, { type AlcanceDeGuardado } from './menu/PlatoDelMenuCoach';
import { comoPautadoDelCoach, recetaDelPlato } from '../utils/platoDelCoach';
import { recetasDelAtletaKey } from '../hooks/useRecetasDelAtleta';
import { pautadoDe } from '../utils/reajusteDelAtleta';
const WEEK_DAYS: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WEEK_DAY_FULL: Record<WeekDay, string> = {
  mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo',
};

const CAT_LABEL: Record<FoodCategory, string> = { HC: 'HC', PROT: 'PROT', GRASA: 'GRASA', MIX_HC: 'MIX·HC', MIX_GRASA: 'MIX·GRASA' };

interface Props {
  athleteEmail: string;
  /** UID del atleta: sus recetas propias (las del diario) entran como favoritas. */
  athleteUid?: string;
  /** UID del coach — el dueño de las recetas del constructor que puede usar el
   *  menú. Sin él, `getRecipes` traía las de todo el mundo (ver db/recipes). */
  coachId: string;
  onboarding: OnboardingData | null;
  diets: Diet[];
  dietConfig: AthleteDietConfig | null;
  nutritionConfig: AthleteNutritionConfig | null;
  initialMenu?: WeeklyMenu;
  onSaved: (menu: WeeklyMenu) => void;
  onCancel: () => void;
}

type Step = 'config' | 'generating' | 'review';

/** «P 32 · HC 60 · G 14 g». */
function fmtMacros(m: Macros): string {
  const parts: string[] = [];
  if (m.p > 0) parts.push(`P ${Math.round(m.p)}`);
  if (m.hc > 0) parts.push(`HC ${Math.round(m.hc)}`);
  if (m.g > 0) parts.push(`G ${Math.round(m.g)}`);
  return parts.length > 0 ? `${parts.join(' · ')} g` : '—';
}

/** El plato en intercambios, para los binarios viejos. */
function exchDe(m: Macros) {
  const v = intercambiosDeMacros(m);
  return { HC: v.HC, PROT: v.PROT, GRASA: v.GRASA };
}

function devBadge(day: MenuDay): { label: string; cls: string } {
  if (day.meals.length === 0) return { label: 'Libre', cls: 'text-ink-3 bg-raised border-hairline' };
  // Una comida sin receta significa que NINGÚN plato del recetario llega a ese
  // objetivo, ni multiplicado por cuatro. No es un error a tapar: es la señal de
  // que hace falta una receta más alta en calorías para esa franja, y por eso se
  // enseña antes que la desviación (Dani, 2026-09-05).
  const sinReceta = day.meals.filter(m => !m.recipeId && !m.soloFruta).length;
  if (sinReceta > 0) {
    return {
      label: sinReceta === 1 ? 'Falta 1 receta' : `Faltan ${sinReceta} recetas`,
      cls: 'text-danger bg-danger/10 border-danger/20',
    };
  }
  const dev = dayGlobalDeviation(day);
  const ok = isDayWithinTolerance(day);
  const cls = ok ? 'text-success bg-success/10 border-success/20' : 'text-danger bg-danger/10 border-danger/20';
  const label = Math.abs(dev) < 10 ? 'Ajustado' : `${dev > 0 ? '+' : ''}${dev} kcal`;
  return { label, cls };
}

export default function WeeklyMenuEditor({ athleteEmail, athleteUid, coachId, onboarding, diets, dietConfig, nutritionConfig, initialMenu, onSaved, onCancel }: Props) {
  const today = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });

  const [step, setStep] = useState<Step>(initialMenu ? 'review' : 'config');
  const [name, setName] = useState(initialMenu?.name ?? `Menú semanal · ${today}`);
  // El reparto de partida hace caso a cuándo tiene más hambre el atleta (lo que
  // contestó en su ficha o corrigió en Perfil > Preferencias), igual que ya hacía
  // su dieta de intercambios. Sigue siendo editable a mano aquí abajo.
  // Lo que el coach dejó fijado en cada ingesta de este atleta (fruta, recetas
  // cerradas, extra fijo) se vuelve a poner encima del reparto de partida.
  const ingestasGuardadas = useIngestasAMedida(athleteEmail);
  // Frutas distintas como mucho por semana: la compra no se llena de fruta que
  // se estropea. Es del atleta, no de este menú; se guarda al generar.
  const topeGuardado = useTopeDeFrutas(athleteEmail);
  const [topeDeFrutas, setTopeDeFrutas] = useState<number | undefined>(topeGuardado);
  useEffect(() => { setTopeDeFrutas(topeGuardado); }, [topeGuardado]);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [slots, setSlots] = useState<MealSlotSpec[]>(
    () => conIngestasAMedida(slotsFromOnboarding(onboarding, nutritionConfig?.hungerProfile, nutritionConfig?.mealCount), ingestasGuardadas),
  );
  // La semilla de arriba se calcula UNA vez, al montar. La ficha y la config del
  // atleta llegan por consulta, así que si el editor se abre antes de que estén
  // el reparto se quedaría con el genérico de cuatro comidas para siempre. Esto
  // vuelve a sembrarlo cuando llegan — pero solo mientras el entrenador no haya
  // tocado los porcentajes a mano, que es lo único que no se puede pisar.
  const slotsTocados = useRef(false);
  useEffect(() => {
    if (slotsTocados.current) return;
    setSlots(conIngestasAMedida(slotsFromOnboarding(onboarding, nutritionConfig?.hungerProfile, nutritionConfig?.mealCount), ingestasGuardadas));
  }, [onboarding, nutritionConfig?.hungerProfile, nutritionConfig?.mealCount, ingestasGuardadas]);
  // El MISMO modo que usa la pantalla del atleta (`MyMenuScreen`). Antes aquí se
  // caía al 'OMNIVORO' por defecto del generador: si el entrenador tenía
  // habilitado otro banco, el menú se generaba con alimentos de un modo y el
  // atleta veía los extras de otro.
  const dietMode: DietMode = nutritionConfig?.enabledModes?.[0] ?? 'OMNIVORO';
  const [variety, setVariety] = useState(initialMenu?.varietyLevel ?? nutritionConfig?.menuVariety ?? onboarding?.menuVariety ?? 3);
  const [batch, setBatch] = useState<boolean>(initialMenu?.batchCooking ?? nutritionConfig?.batchCookingPreferred ?? onboarding?.batchCookingPreferred ?? false);
  const [genPhase, setGenPhase] = useState('');
  const [menu, setMenu] = useState<WeeklyMenu | null>(initialMenu ?? null);
  const [saving, setSaving] = useState(false);
  const [expandedDay, setExpandedDay] = useState<WeekDay | null>(WEEK_DAYS.find(d => (dietConfig?.weeklySchedule?.[d]) != null) ?? 'mon');
  const [pickerFor, setPickerFor] = useState<{ day: WeekDay; mealId: string } | null>(null);
  const [pickerCandidates, setPickerCandidates] = useState<MenuCandidate[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  /* Buscar una receta CONCRETA para esa comida (Dani, 18-11-2026: «no puedo
     meter una receta nueva a mitad de semana»). Las candidatas de arriba son
     las que mejor cuadran; esto es el recetario entero de la franja, con lo
     que se movería el día si la eliges. */
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerPool, setPickerPool] = useState<Recipe[]>([]);
  const [pickerObjetivo, setPickerObjetivo] = useState<Macros | null>(null);
  const [showPrep, setShowPrep] = useState(false);

  // Athlete's recipe favorites/dislikes + dish-type preferences feed the generator
  // and swap picker. Dish prefs are prefilled from the athlete's config; the coach
  // can adjust them here for this generation without changing the athlete's choice.
  // Shared 'recipeFavorites' cache key (same as MyMenuScreen/RecipesScreen).
  const { data: favoritesData } = useQuery({
    queryKey: ['recipeFavorites', athleteEmail],
    queryFn: () => getRecipeFavorites(athleteEmail),
  });
  const favorites = useMemo<RecipeFavorites>(
    () => favoritesData
      ? { ...favoritesData, dislikedIds: favoritesData.dislikedIds ?? [] }
      : { athleteId: athleteEmail, recipeIds: [], dislikedIds: [] },
    [favoritesData, athleteEmail],
  );
  // Lo que el atleta ha hecho con sus menús anteriores (recetas que quita,
  // alimentos que sustituye siempre). Sin lectura, se genera sin esa señal.
  const { data: menusAnteriores } = useQuery({
    queryKey: ['weeklyMenus', athleteEmail],
    queryFn: () => getWeeklyMenusForAthlete(athleteEmail),
  });
  const cambios = useMemo(() => (menusAnteriores ? senalesDeCambios(menusAnteriores) : undefined), [menusAnteriores]);
  const [preferredDish, setPreferredDish] = useState<string[]>(nutritionConfig?.preferredDishTypes ?? onboarding?.preferredDishTypes ?? []);
  const [excludedDish, setExcludedDish] = useState<string[]>(nutritionConfig?.excludedDishTypes ?? onboarding?.excludedDishTypes ?? []);

  // Lazily-populated caches so editing an existing draft doesn't need a fresh
  // full generation, only the pools touched by "cambiar receta"/"regenerar".
  const [pools, setPools] = useState<Record<number, Recipe[]>>({});
  const [builderRecipes, setBuilderRecipes] = useState<Recipe[] | null>(null);
  const [foods, setFoods] = useState<MealItem[] | null>(null);

  // Periodización: el menú se genera con las dietas tal y como quedan en la
  // semana elegida (−1 hidrato en la cena desde la S5, mantenimiento…).
  const { data: programa = null } = useQuery({
    queryKey: ['nutritionProgram', athleteEmail],
    queryFn: () => getNutritionProgram(athleteEmail).catch(() => null),
  });
  const totalSem = programa ? totalSemanas(programa) : 0;
  const [semanaMenu, setSemanaMenu] = useState<number | null>(initialMenu?.semanaPrograma ?? null);
  const semanaElegida = programa && totalSem > 0
    ? Math.min(totalSem, semanaMenu ?? semanaDelPrograma(programa, hoyIsoLocal()))
    : null;
  const dietasDeLaSemana = useMemo(() => {
    if (!programa || semanaElegida == null) return diets;
    const ajustes = ajustesDeLaSemana(programa, semanaElegida);
    const mantenimiento = (programa.semanasMantenimiento ?? []).includes(semanaElegida);
    if (ajustes.length === 0 && !mantenimiento) return diets;
    return diets.map(d => aplicarAjustes(d, ajustes, { mantenimiento, mantenimientoG: gramosDeMantenimiento(programa) }));
  }, [diets, programa, semanaElegida]);

  const schedule = dietConfig?.weeklySchedule ?? {};
  const scheduledCount = WEEK_DAYS.filter(d => schedule[d]).length;
  const pctSum = slots.reduce((s, sl) => s + sl.pct, 0);
  // kcal de un día tipo (la primera dieta programada), para la ingesta a medida.
  const dietaTipo = dietasDeLaSemana.find(d => d.id === WEEK_DAYS.map(x => schedule[x]).find(Boolean));
  const kcalDelDiaTipo = dietaTipo ? kcalDeDieta(dietaTipo) : null;

  const recetasOcultas = useReglasDeReceta(athleteEmail);
  const recetasDelAtleta = useRecetasDelAtleta(athleteUid);
  const listaMenu = useListaDeMenu(athleteEmail);
  const { seleccion, paquetes, paquetesGuardados, perfiles, favoritasDelCoach } = useSeleccionDeRecetas(athleteEmail);
  /* Paquetes y perfiles son del coach, para todos sus atletas (`recipeAccess/global`):
     se guardan al momento, no al generar. Si falla, se deshace y se avisa. */
  const guardarGlobal = async (cambio: Pick<AccesoGlobalARecetas, 'paquetes' | 'perfiles'>, siFalla: string) => {
    const previo = queryClient.getQueryData(accesoGlobalKey);
    queryClient.setQueryData(accesoGlobalKey, (p: object | undefined) => ({ ...p, ...cambio }));
    try {
      await saveAccesoGlobalARecetas(cambio);
    } catch {
      queryClient.setQueryData(accesoGlobalKey, previo);
      showToast(siFalla);
    }
  };
  const prefs: GeneratorPrefs = useMemo(() => ({
    allergies: onboarding?.allergies ?? [],
    conditions: athleteConditions(onboarding),
    disliked: onboarding?.dislikedFoods ?? [],
    liked: onboarding?.likedFoods ?? [],
    // Manda lo corregido por el atleta en su perfil, igual que `variety` y
    // `batch` arriba; la ficha de iniciación es el valor de partida.
    dietType: dietTypeVigente(nutritionConfig?.dietType, onboarding?.dietType),
    cookingMaxTime: nutritionConfig?.cookingMaxTime ?? onboarding?.cookingMaxTime,
    quiereRapidas: nutritionConfig?.quiereRapidas ?? onboarding?.quiereRapidas,
    variety,
    // Las que se ha creado él cuentan como favoritas y siempre en su plan.
    favoriteRecipeIds: favoritasConLasSuyas(favorites.recipeIds, recetasDelAtleta),
    recetasDelAtleta: recetasDelAtleta.map(r => r.id),
    arranque: favorites.arranque,
    // Lo que aceptó de las recomendaciones de Dani y la fase de la semana (densidad).
    recomendaciones: nutritionConfig?.recomendaciones,
    fase: faseDelMenu(programa, { semana: semanaElegida, hoy: hoyIsoLocal() }),
    soloFavoritasEn: favorites.soloFavoritasEn,
    dislikedRecipeIds: favorites.dislikedIds ?? [],
    preferredDishTypes: preferredDish as DishType[],
    excludedDishTypes: excludedDish as DishType[],
    recetasOcultas,
    listaMenu,
    seleccion,
    paquetes,
    favoritasDelCoach,
    // Cada «Generar» sale distinto (entre las recetas que cuadran bien).
    azar: Math.random,
    cambios,
    ...(topeDeFrutas ? { topeDeFrutas } : {}),
  }), [onboarding, nutritionConfig, variety, favorites, preferredDish, excludedDish, recetasOcultas, listaMenu, seleccion, paquetes, favoritasDelCoach, cambios, topeDeFrutas, recetasDelAtleta, programa, semanaElegida]);
  // Lo que no le gusta o no puede comer: al elegir recetas a mano salen en rojo.
  const gustosParaMarcar: GustosParaMarcar = useMemo(() => ({
    noGustan: prefs.disliked, alergias: prefs.allergies, condiciones: prefs.conditions,
    dietType: prefs.dietType, recetasQueNo: prefs.dislikedRecipeIds,
  }), [prefs.disliked, prefs.allergies, prefs.conditions, prefs.dietType, prefs.dislikedRecipeIds]);
  // El buscador de «A medida» parte de «En su plan» con sus filtros duros.
  const filtroDelAtleta = useMemo(() => filtroDuro(prefs), [prefs]);

  function cycleDishType(id: string) {
    if (preferredDish.includes(id)) { setPreferredDish(p => p.filter(x => x !== id)); setExcludedDish(e => [...e, id]); }
    else if (excludedDish.includes(id)) { setExcludedDish(e => e.filter(x => x !== id)); }
    else { setPreferredDish(p => [...p, id]); }
  }
  function dishState(id: string): 'pref' | 'excl' | 'neutral' {
    if (preferredDish.includes(id)) return 'pref';
    if (excludedDish.includes(id)) return 'excl';
    return 'neutral';
  }

  // Las recetas del ÍNDICE no traen las cantidades de los ingredientes (se
  // quitan a propósito para que quepa en el móvil), así que la lista de la
  // compra hecha solo con ellas salía sin pesos. Se piden enteras las del menú
  // —solo esas, una vez— igual que hace la pantalla del atleta.
  const idsDelMenu = useMemo(
    () => Array.from(new Set((menu?.days ?? []).flatMap(d => d.meals.map(m => m.recipeId).filter(Boolean)))),
    [menu],
  );
  const { data: recetasEnteras } = useQuery({
    queryKey: ['recipesFull', idsDelMenu],
    queryFn: async () => (await Promise.all(idsDelMenu.map(id => getRecipeById(id))))
      .filter((r): r is Recipe => !!r),
    enabled: idsDelMenu.length > 0,
    staleTime: Infinity,
  });

  // Búsqueda de recetas para la vista previa de preparación y la compra. La
  // receta entera pisa a la del índice cuando ya ha llegado.
  const recipesById = useMemo(() => {
    const map = new Map<string, Recipe>();
    for (const list of Object.values(pools) as Recipe[][]) for (const r of list) map.set(r.id, r);
    for (const r of builderRecipes ?? []) map.set(r.id, r);
    for (const r of recetasEnteras ?? []) map.set(r.id, r);
    return map;
  }, [pools, builderRecipes, recetasEnteras]);

  // Lo que el repaso pedía y este menú no da. Hasta que no están todas sus
  // recetas no se cuenta nada: faltando una, saldría «0 de 2» sin ser verdad.
  const delRepaso = useMemo(() => {
    if (!menu || idsDelMenu.some(id => !recipesById.has(id))) return null;
    return {
      porMontar: comidasPorMontar<MealSlotSpec>(favorites.arranque?.comeSiempre, slots, sl => ingestaMontada(sl)),
      cuotas: cumplimientoDeCuotas(menu.days, recipesById, nutritionConfig?.recomendaciones, prefs.dietType),
    };
  }, [menu, idsDelMenu, recipesById, favorites.arranque, slots, nutritionConfig?.recomendaciones, prefs.dietType]);

  const batchPlan = useMemo(() => (menu ? buildBatchPlan(menu.days) : []), [menu]);
  const shoppingList = useMemo(() => (menu ? buildShoppingList(menu.days, recipesById) : []), [menu, recipesById]);

  async function ensureBuilderRecipes(): Promise<Recipe[]> {
    if (builderRecipes) return builderRecipes;
    const list = await getRecipes({ ownerId: coachId });
    setBuilderRecipes(list);
    return list;
  }

  async function ensureFoods(): Promise<MealItem[]> {
    if (foods) return foods;
    const list = await getFoodItems();
    setFoods(list);
    return list;
  }

  // Catálogo por 100 g: los extras salen de aquí en piezas exactas (28-10-2026).
  // Misma clave que el Diario, así que suele estar ya en caché.
  const { data: catalogo = [] } = useQuery({ queryKey: ['catalogoAlimentos'], queryFn: getCatalogoAlimentos, staleTime: 60 * 60_000 });

  async function ensurePool(slot: number): Promise<Recipe[]> {
    // Las recetas a medida de esta comida entran siempre en la muestra, por id:
    // si no, podían quedarse fuera (al azar, por el tiempo de cocina o porque la
    // receta ya no está asignada a esta comida) y la comida salía de la lista.
    const fijas = slots.filter(sl => sl.slot === slot).flatMap(sl => idsCerrados(sl.recetas, paquetes, { slot: sl.slot }) ?? []);
    const cached = pools[slot];
    // Si desde la última vez se han elegido otras, se vuelve a hacer la muestra.
    if (cached && fijas.every(id => cached.some(r => r.id === id))) return cached;
    const cerradas = slots.flatMap(sl => idsCerrados(sl.recetas, paquetes, { slot: sl.slot }) ?? []);
    const [recetas, builder] = await Promise.all([queryRecetasForGenerator(slot, 300, listaMenu, tambienEnLaMuestra(seleccion, paquetes, [...recetasFijasDelMenu(prefs), ...cerradas]), filtroDuro(prefs), fijas), ensureBuilderRecipes()]);
    const suyas = await cargarRecetasDelAtleta(queryClient, athleteUid);
    const combined = [...recetas, ...builder.filter(r => recipeMatchesSlot(r, slot)), ...suyas.filter(r => recipeMatchesSlot(r, slot))];
    setPools(prev => ({ ...prev, [slot]: combined }));
    return combined;
  }

  /* La ingesta a medida es del atleta, no de este menú: se guarda al generar
     para que el menú automático y «cambiar comida» la respeten. Si falla, el
     menú se genera igual y se avisa. */
  const guardarIngestas = async () => {
    const ingestas = ingestasDeSlots(slots);
    const mismo = JSON.stringify(ingestas) === JSON.stringify(ingestasGuardadas ?? {}) && topeDeFrutas === topeGuardado;
    if (mismo) return;
    try {
      await saveReglasDeReceta({ athleteId: athleteEmail, ingestas, topeDeFrutas });
      queryClient.setQueryData(reglasDeRecetaKey(athleteEmail), (prev: object | undefined) => ({ ...prev, ingestas, topeDeFrutas }));
    } catch {
      showToast('El menú se ha generado, pero no se pudo guardar la configuración de las comidas para los próximos.');
    }
  };

  const handleGenerate = async () => {
    setStep('generating');
    void guardarIngestas();
    setGenPhase('Cargando recetas y alimentos…');
    const uniqueSlots = Array.from(new Set<number>(slots.map(s => s.slot)));
    const nextPools: Record<number, Recipe[]> = {};
    for (const s of uniqueSlots) {
      setGenPhase(`Buscando recetas para ${slots.find(sl => sl.slot === s)?.name ?? 'la ingesta'}…`);
      nextPools[s] = await ensurePool(s);
    }
    const foodList = await ensureFoods();
    setGenPhase('Generando el menú de la semana…');
    // Por si sus recetas aún no habían llegado al montar: cuentan como favoritas.
    const suyas = await cargarRecetasDelAtleta(queryClient, athleteUid);
    const prefsDeHoy = { ...prefs, favoriteRecipeIds: favoritasConLasSuyas(prefs.favoriteRecipeIds, suyas), recetasDelAtleta: suyas.map(r => r.id) };
    const days = generateWeek({ schedule, diets: dietasDeLaSemana, slots, pools: nextPools, foods: foodList, prefs: prefsDeHoy, batch, mode: dietMode, catalogo });
    const draft: Omit<WeeklyMenu, 'id'> = {
      athleteId: athleteEmail,
      status: 'draft',
      name: name.trim() || 'Menú semanal',
      createdAt: new Date().toISOString(),
      varietyLevel: variety,
      batchCooking: batch,
      days,
      swapHistory: [],
      ...(semanaElegida != null ? { semanaPrograma: semanaElegida } : {}),
    };
    const saved = await createWeeklyMenu(draft);
    setMenu(saved);
    setStep('review');
  };

  // Con el estado anterior y no con el de este render: al cambiar varias comidas
  // seguidas («Cambiarlas» del aviso A medida) cada una pisaba la anterior.
  const updateDay = (day: WeekDay, next: MenuDay) => {
    setMenu(prev => (prev ? { ...prev, days: prev.days.map(d => (d.day === day ? next : d)) } : prev));
  };

  const handleRegenerateDay = async (day: WeekDay) => {
    if (!menu) return;
    const dietId = schedule[day] ?? null;
    const diet = dietId ? diets.find(d => d.id === dietId) ?? null : null;
    const usedSlots = Array.from(new Set<number>(slots.map(s => s.slot)));
    for (const s of usedSlots) await ensurePool(s);
    const foodList = await ensureFoods();
    const nextDay = generateDay({ day, diet, slots, pools, foods: foodList, prefs, usedIds: new Set(), mode: dietMode, catalogo });
    updateDay(day, nextDay);
  };

  const handleRegenerateMeal = async (day: WeekDay, mealIdx: number) => {
    const menuDay = menu?.days.find(d => d.day === day);
    if (!menuDay) return;
    const next = await diaConOtraReceta(menuDay, mealIdx);
    if (next) updateDay(day, next);
  };

  /* El día con otra receta en esa comida (y el resto recuadrado), o null si no
     hay ninguna. `veces`: cuántas veces lleva ya cada receta cerrada en la
     semana, para que al cambiar varias de golpe roten en vez de repetirse. */
  const diaConOtraReceta = async (menuDay: MenuDay, mealIdx: number, veces?: ReadonlyMap<string, number>): Promise<MenuDay | null> => {
    const day = menuDay.day;
    const slot = slots[mealIdx];
    if (!slot || menuDay.meals[mealIdx]?.soloFruta) return null; // la de solo fruta no tiene receta que cambiar
    const pool = await ensurePool(slot.slot);
    const targets = slotTargets(objetivoDelDiaDeMenu(menuDay), slots);
    const usedIds = new Set<string>(menuDay.meals.filter((_, i) => i !== mealIdx).map(m => m.recipeId));
    usedIds.add(menuDay.meals[mealIdx]?.recipeId ?? ''); // force a different pick than the current one
    // La fruta obligatoria de esa comida se queda y el plato nuevo se elige para lo que deja.
    const fruta = (menuDay.meals[mealIdx]?.complements ?? []).filter(c => c.obligatoria);
    const ranked = rankCandidates(pool, sinLaFruta(targets[mealIdx], fruta), prefs, usedIds, { needsTupper: slot.needsTupper, dias: [day], dietId: menuDay.dietId, soloEstas: cerradasDe(slot, prefs, [day]), veces });
    const pick = ranked[0];
    if (!pick) return null;
    const nextMeals = [...menuDay.meals];
    nextMeals[mealIdx] = {
      ...nextMeals[mealIdx],
      recipeId: pick.recipe.id, recipeName: pick.recipe.name,
      recipeImage: fotoDeReceta(pick.recipe),
      scale: pick.scale, macros: pick.macros, exch: exchDe(pick.macros), complements: fruta,
      ajuste: pick.ajuste,
      // Las raciones extra eran de la receta ANTERIOR ("+45g de arroz" con un
      // plato que ya no lleva arroz), y las kcal se quedaban con las del plato
      // viejo. Al cambiar de receta se caen las dos cosas y se recalcula.
      racionesExtra: undefined,
      ajusteDelCoach: undefined,
      kcal: Math.round(pick.macros.kcal),
    };

    // Y el DÍA entero se vuelve a cuadrar. Cambiar un plato descuadra el día:
    // las raciones extra y los acompañamientos del resto de comidas estaban
    // calculados para completar el plato viejo. Sin esto, un menú de 2.100 kcal
    // se iba a 1.850 o a 2.400 y nadie lo decía — el coach lo publicaba
    // pensando que seguía cuadrado. Las recetas NO se vuelven a elegir: solo se
    // rehace lo derivado.
    return diaReajustado(menuDay, nextMeals, pick.recipe);
  };

  /* Vuelve a cuadrar el día tras cambiar un plato. Con la dieta DE LA SEMANA
     (con sus ajustes), que es con la que se generó: con la dieta pelada, un día
     de una semana con «−20 g de hidratos» se reajustaba a su objetivo de antes. */
  const reajustarYGuardar = async (day: WeekDay, menuDay: MenuDay, nextMeals: MenuMeal[], receta: Recipe) => {
    updateDay(day, await diaReajustado(menuDay, nextMeals, receta));
  };

  const diaReajustado = async (menuDay: MenuDay, nextMeals: MenuMeal[], receta: Recipe): Promise<MenuDay> => {
    const dietDelDia = menuDay.dietId
      ? (dietasDeLaSemana.find(d => d.id === menuDay.dietId) ?? diets.find(d => d.id === menuDay.dietId))
      : null;
    if (!dietDelDia) return { ...menuDay, meals: nextMeals };
    const foodList = await ensureFoods();
    const recetas = new Map<string, Recipe>(recipesById);
    recetas.set(receta.id, receta);
    return reajustarDia({
      dia: { ...menuDay, meals: nextMeals },
      diet: dietDelDia,
      slots,
      foods: foodList,
      mode: dietMode,
      recetasPorId: recetas,
      conditions: prefs.conditions,
      catalogo,
      prefs,
    });
  };

  /* ── Menú hecho antes de cerrar una comida «A medida» (02-12) ──────────────
     Lo cerrado solo entra al generar o regenerar: un menú ya publicado sigue con
     las recetas de antes. Al abrirlo se pregunta si se cambian. */
  // Solo lo que el menú ya traía al abrirlo: una receta de fuera que el coach
  // pone a mano después es decisión suya y no se le vuelve a preguntar. Un menú
  // recién generado ya sale con lo «A medida».
  const fueraDeAMedida = useMemo(() => {
    if (!menu || !initialMenu) return [];
    return comidasFueraDeAMedida(menu.days, slots, prefs.paquetes, prefs.recetasDelAtleta).filter(f =>
      initialMenu.days.find(d => d.day === f.day)?.meals[f.mealIdx]?.recipeId
        === menu.days.find(d => d.day === f.day)?.meals[f.mealIdx]?.recipeId);
  }, [menu, initialMenu, slots, prefs.paquetes, prefs.recetasDelAtleta]);
  const [avisoAMedida, setAvisoAMedida] = useState<'abierto' | 'cambiando' | 'cerrado'>('abierto');
  const cambiarFueraDeAMedida = async () => {
    if (!menu || fueraDeAMedida.length === 0) return;
    setAvisoAMedida('cambiando');
    try {
      // Lo que ya sale de la lista cuenta para la rotación.
      const veces = new Map<string, number>();
      for (const d of menu.days) d.meals.forEach((m, i) => {
        const slot = slots[i];
        if (slot && cerradasDe(slot, prefs, [d.day])?.has(m.recipeId)) veces.set(m.recipeId, (veces.get(m.recipeId) ?? 0) + 1);
      });
      const nuevos = new Map<WeekDay, MenuDay>();
      let cambiadas = 0;
      for (const f of fueraDeAMedida) {
        const base = nuevos.get(f.day) ?? menu.days.find(d => d.day === f.day);
        if (!base) continue;
        const next = await diaConOtraReceta(base, f.mealIdx, veces);
        if (!next) continue;
        nuevos.set(f.day, next);
        const id = next.meals[f.mealIdx].recipeId;
        veces.set(id, (veces.get(id) ?? 0) + 1);
        cambiadas++;
      }
      setMenu(prev => (prev ? { ...prev, days: prev.days.map(d => nuevos.get(d.day) ?? d) } : prev));
      if (cambiadas === 0) showToast('Ninguna receta de la lista encaja en esas comidas: cámbialas a mano.');
      else showToast(`${cambiadas === 1 ? 'Cambiada 1 comida' : `Cambiadas ${cambiadas} comidas`}. Guarda para que le llegue${cambiadas === 1 ? '' : 'n'}.`, 'success');
    } finally {
      setAvisoAMedida('cerrado');
    }
  };

  /* ── Abrir un plato y editarlo (12-2026) ─────────────────────────────────── */
  const [platoAbierto, setPlatoAbierto] = useState<{ day: WeekDay; mealId: string } | null>(null);
  const mismoPlatoQue = (a: MenuMeal, b: MenuMeal) =>
    a.recipeId === b.recipeId && pautadoDe(a).scale === pautadoDe(b).scale && !a.mezcla;
  const guardarPlato = (day: WeekDay, original: MenuMeal, prueba: MenuMeal, alcance: AlcanceDeGuardado) => {
    const plato = comoPautadoDelCoach(prueba);
    setMenu(prev => (prev ? {
      ...prev,
      days: prev.days.map(d => {
        if (d.day !== day && alcance !== 'semana') return d;
        let toca = false;
        const meals = d.meals.map(m => {
          if (d.day === day && m.id === original.id) { toca = true; return plato; }
          if (alcance === 'semana' && d.day !== day && mismoPlatoQue(m, original)) {
            toca = true;
            return { ...plato, id: m.id, name: m.name, slot: m.slot, objetivo: m.objetivo, objetivoMacros: m.objetivoMacros };
          }
          return m;
        });
        return toca ? { ...d, meals } : d;
      }),
    } : prev));
    setPlatoAbierto(null);
    showToast(alcance === 'semana' ? 'Plato cambiado en todos los días que lo lleva. Guarda para que le llegue.' : 'Plato cambiado. Guarda para que le llegue.', 'success');
  };
  /* El plato, con los gramos que deja el coach, entre las recetas del atleta:
     entra en sus menús como «las suyas» (favoritasConLasSuyas). */
  const guardarComoPlatoSuyo = async (prueba: MenuMeal, nombre: string) => {
    const receta = recipesById.get(prueba.recipeId);
    const datos = receta && athleteUid ? recetaDelPlato(receta, comoPautadoDelCoach(prueba), nombre, athleteUid) : null;
    if (!datos || !athleteUid) { showToast('Esta receta no se puede guardar como plato suyo.'); return; }
    try {
      await createRecipe(datos);
      await queryClient.invalidateQueries({ queryKey: recetasDelAtletaKey(athleteUid) });
      showToast(`«${datos.name}» guardado entre sus platos.`, 'success');
    } catch {
      showToast('No se ha podido guardar el plato. Inténtalo otra vez.');
    }
  };

  const openPicker = async (day: WeekDay, mealId: string, mealIdx: number) => {
    setPickerFor({ day, mealId });
    setPickerLoading(true);
    setPickerQuery('');
    setPickerPool([]);
    setPickerObjetivo(null);
    const menuDay = menu?.days.find(d => d.day === day);
    const slot = slots[mealIdx];
    if (menuDay && slot) {
      const pool = await ensurePool(slot.slot);
      const targets = slotTargets(objetivoDelDiaDeMenu(menuDay), slots);
      const usedIds = new Set<string>(menuDay.meals.map(m => m.recipeId));
      const fruta = (menuDay.meals[mealIdx]?.complements ?? []).filter(c => c.obligatoria);
      const objetivo = sinLaFruta(targets[mealIdx], fruta);
      const ranked = rankCandidates(pool, objetivo, prefs, usedIds, { needsTupper: slot.needsTupper, dias: [day], dietId: menuDay.dietId, soloEstas: cerradasDe(slot, prefs, [day]) });
      setPickerCandidates(ranked.slice(0, 12));
      setPickerObjetivo(objetivo);
      setPickerLoading(false);
      // El recetario ENTERO de la franja llega después: las candidatas ya están
      // en pantalla y el buscador se enciende cuando termina.
      const [enteras, builder] = await Promise.all([queryRecetasForGenerator(slot.slot, Infinity), ensureBuilderRecipes()]);
      setPickerPool([...enteras, ...builder.filter(r => recipeMatchesSlot(r, slot.slot))]);
      return;
    }
    setPickerLoading(false);
  };

  /* Lo que sale al buscar por nombre: cualquier receta de la franja, con su
     mejor ración y lo que movería el día. Una que no cuadre ni a ración doble
     también se puede poner: va a ración 1 y el día lo dice. */
  const buscadas: { c: MenuCandidate; desvio: number }[] = useMemo(() => {
    const q = pickerQuery.trim();
    if (q.length < 2 || !pickerObjetivo) return [];
    const yaPuestas = new Set(pickerCandidates.map(c => c.recipe.id));
    return pickerPool
      .filter(r => coincideBusqueda(r.name, q))
      .slice(0, 30)
      .map(r => {
        const fit = bestScaleFit(r, pickerObjetivo, dietMode);
        const macros = fit?.macros ?? macrosDeReceta(r);
        const c: MenuCandidate = { recipe: r, scale: fit?.scale ?? 1, macros, score: 0, ...(fit?.ajuste ? { ajuste: fit.ajuste } : {}) };
        return { c, desvio: Math.round(macros.kcal - pickerObjetivo.kcal) };
      })
      .sort((a, b) => Math.abs(a.desvio) - Math.abs(b.desvio) || Number(yaPuestas.has(b.c.recipe.id)) - Number(yaPuestas.has(a.c.recipe.id)));
  }, [pickerQuery, pickerPool, pickerObjetivo, pickerCandidates, dietMode]);

  const pickCandidate = (day: WeekDay, mealIdx: number, c: MenuCandidate) => {
    const menuDay = menu?.days.find(d => d.day === day);
    if (!menuDay) return;
    const nextMeals = [...menuDay.meals];
    nextMeals[mealIdx] = {
      ...nextMeals[mealIdx],
      recipeId: c.recipe.id, recipeName: c.recipe.name,
      recipeImage: fotoDeReceta(c.recipe),
      scale: c.scale, macros: c.macros, exch: exchDe(c.macros),
      // Elegir un plato a mano en una de «solo fruta» la convierte en comida normal.
      complements: nextMeals[mealIdx].soloFruta ? [] : (nextMeals[mealIdx].complements ?? []).filter(x => x.obligatoria),
      soloFruta: undefined,
      ajuste: c.ajuste,
      racionesExtra: undefined,
      ajusteDelCoach: undefined,
      kcal: Math.round(c.macros.kcal),
    };
    setPickerFor(null);
    // Elegir a mano también descuadra el día: se vuelve a cuadrar igual que con
    // «otra receta» (antes se quedaba descuadrado sin decirlo).
    void reajustarYGuardar(day, menuDay, nextMeals, c.recipe);
  };

  const handleSaveDraft = async () => {
    if (!menu) return;
    setSaving(true);
    try {
      await updateWeeklyMenu(menu.id, { name: menu.name, days: menu.days, varietyLevel: variety, batchCooking: batch });
      onSaved(menu);
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!menu) return;
    setSaving(true);
    try {
      await updateWeeklyMenu(menu.id, { name: menu.name, days: menu.days, varietyLevel: variety, batchCooking: batch });
      await publishWeeklyMenu({ ...menu, varietyLevel: variety, batchCooking: batch });
      // Queda publicado también aquí: si el editor sigue abierto, el pie pasa a
      // «Guardar cambios» y no vuelve a ofrecer publicarlo.
      setMenu({ ...menu, status: 'published' });
      onSaved({ ...menu, status: 'published' });
    } finally {
      setSaving(false);
    }
  };

  // ── RENDER: Config ────────────────────────────────────────────────────────

  if (step === 'config') {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={onCancel} className="text-ink-2 hover:text-ink transition-colors">
            <Icon name="arrow_back" size="s" />
          </button>
          <div>
            <h2 className="font-sans font-bold text-title-l text-ink">Generar menú semanal</h2>
            <p className="text-ink-2 text-label font-sans">Las recetas son la base — con las kcal y macros pautados para cada día</p>
          </div>
        </div>

        <PaquetesDelGenerador athleteEmail={athleteEmail} />

        {scheduledCount === 0 ? (
          <div className="bg-warning/10 border border-warning/20 rounded-surface p-4 flex items-start gap-2">
            <Icon name="warning" size="m" className="text-warning" />
            <p className="font-sans text-caption text-warning">
              Este atleta no tiene ningún día programado en "Programación semanal". Asigna al menos una dieta a un día antes de generar el menú.
            </p>
          </div>
        ) : (
          <div className="bg-surface border border-hairline rounded-surface p-4">
            <p className="font-sans text-caption text-ink-3 uppercase mb-3">Programación semanal (fuente de los puntos)</p>
            <div className="grid grid-cols-7 gap-2">
              {WEEK_DAYS.map(day => {
                const dietId = schedule[day];
                const diet = dietId ? diets.find(d => d.id === dietId) : null;
                return (
                  <div key={day} className="text-center">
                    <span className="block font-mono text-caption text-ink-2 uppercase">{WEEK_DAY_FULL[day].slice(0, 3)}</span>
                    <span className={`block font-sans text-caption mt-1 ${diet ? 'text-accent-ink' : 'text-ink-3'}`}>
                      {diet ? diet.name : 'Libre'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <Input
          label="Nombre del menú"
          value={name}
          onChange={setName}
        />

        {programa && semanaElegida != null && (
          <div className="space-y-1">
            <Select
              label="Semana de la periodización"
              value={String(semanaElegida)}
              onChange={v => setSemanaMenu(Number(v))}
              options={Array.from({ length: totalSem }, (_, i) => ({ value: String(i + 1), label: `Semana ${i + 1}` }))}
            />
            <p className="font-sans text-caption text-ink-3">
              Se genera con las dietas como quedan esa semana
              {dietasDeLaSemana !== diets
                ? ` (con sus ajustes: ${dietasDeLaSemana.map(d => `${d.name} ${kcalDeDieta(d).toLocaleString('es-ES')} kcal`).join(' · ')})`
                : ' (esa semana no tiene ajustes)'}.
            </p>
          </div>
        )}

        <IngestasDelMenu
          slots={slots}
          onChange={next => { slotsTocados.current = true; setSlots(next); }}
          paquetes={paquetes}
          paquetesGuardados={paquetesGuardados}
          onGuardarPaquetes={lista => void guardarGlobal({ paquetes: lista }, 'No se pudo guardar el paquete. Inténtalo otra vez.')}
          perfiles={perfiles}
          onGuardarPerfiles={lista => void guardarGlobal({ perfiles: lista }, 'No se pudo guardar el perfil. Inténtalo otra vez.')}
          catalogo={catalogo}
          kcalDelDia={kcalDelDiaTipo}
          diasConDieta={WEEK_DAYS.filter(d => schedule[d])}
          rotan={!batch && variety > 2}
          caprichosDelAtleta={onboarding?.caprichos ?? []}
          gustos={gustosParaMarcar}
          listaDelAtleta={listaMenu}
          filtroDelAtleta={filtroDelAtleta}
          recetasDelAtleta={recetasDelAtleta}
        />

        {/* Batch cooking — supersedes variety when on */}
        <button
          onClick={() => setBatch(b => !b)}
          className={`w-full flex items-center gap-3 p-4 rounded-control border text-left transition-[color,background-color,border-color,opacity,transform,box-shadow] ${batch ? 'bg-surface border-accent-press ring-1 ring-inset ring-accent-press' : 'bg-surface border-hairline hover:border-strong'}`}
        >
          <span className={`w-5 h-5 rounded-control flex-shrink-0 border-2 flex items-center justify-center transition-colors ${batch ? 'bg-accent border-accent' : 'border-hairline'}`}>
            {batch && <Icon name="check" size="s" className="text-on-accent" />}
          </span>
          <span className="flex-1">
            <span className="flex items-center gap-2 font-sans font-bold text-body-s text-ink">
              <Icon name="inventory_2" size="m" className="text-accent-ink" />
              Batch cooking
            </span>
            <span className="block font-sans text-caption text-ink-2 ">
              Una sola receta por comida para toda la semana, portada por día. El atleta cocina de golpe y se lo reparte.
            </span>
          </span>
        </button>

        <div className={batch ? 'opacity-40 pointer-events-none' : ''}>
          <span className="block font-sans text-caption text-ink-2 uppercase mb-2">
            Variedad — cuánto se repiten las recetas entre días
          </span>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map(v => (
              <button
                key={v}
                onClick={() => setVariety(v)}
                className={`flex-1 py-3 rounded-control font-mono font-bold text-body-s transition-[color,background-color,border-color,opacity,transform,box-shadow] ${variety === v ? 'bg-accent text-on-accent' : 'bg-surface border border-hairline text-ink-2 hover:text-ink'}`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="flex justify-between mt-1">
            <span className="font-mono text-caption text-ink-3">{batch ? 'En batch cooking se minimizan las recetas' : 'Monótono (repite)'}</span>
            <span className="font-mono text-caption text-ink-3">Máxima variedad</span>
          </div>
        </div>

        {/* Frutas distintas por semana (17-11-2026): la fruta rota sola, pero
            cinco frutas distintas en una semana es compra que se estropea. */}
        <div>
          <span className="block font-sans text-caption text-ink-2 uppercase mb-2">Frutas distintas por semana</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Frutas distintas por semana">
            {[2, 3, 5, undefined].map(n => {
              const activo = topeDeFrutas === n;
              return (
                <button
                  key={n ?? 'sin'}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => setTopeDeFrutas(n)}
                  className={`flex-1 py-3 rounded-control font-mono font-bold text-body-s transition-[color,background-color,border-color,opacity,transform,box-shadow] ${activo ? 'bg-accent text-on-accent' : 'bg-surface border border-hairline text-ink-2 hover:text-ink'}`}
                >
                  {n ?? 'Sin tope'}
                </button>
              );
            })}
          </div>
          <p className="font-sans text-caption text-ink-3 mt-1">
            {topeDeFrutas
              ? `Como mucho ${topeDeFrutas} frutas distintas en la semana: el resto de días repiten las que ya están.`
              : 'Va variando la fruta sin límite. Más variedad, pero más compra.'}
          </p>
        </div>

        {/* Lo que el atleta se pone él en sus menús: ya le sale más a menudo. */}
        <LoQueSePoneEl cambios={cambios} catalogo={catalogo} />

        {/* Dish-type filter — prefilled from the athlete's preference */}
        <div>
          <span className="block font-mono text-caption text-ink-2 uppercase mb-2">Tipos de plato</span>
          <p className="font-sans text-caption text-ink-3 mb-2">
            Prellenado con lo que eligió el atleta. Toca: neutral → <span className="text-accent-ink">priorizar</span> → <span className="text-danger">excluir</span>.
          </p>
          <div className="flex flex-wrap gap-2">
            {DISH_TYPES.filter(dt => dt.id !== 'otro').map(dt => {
              const st = dishState(dt.id);
              const cls = st === 'pref'
                ? 'bg-accent border-accent text-on-accent'
                : st === 'excl'
                  ? 'bg-danger/15 border-danger/40 text-danger line-through'
                  : 'bg-surface border-hairline text-ink-2 hover:text-ink';
              return (
                <button
                  key={dt.id}
                  onClick={() => cycleDishType(dt.id)}
                  className={`flex items-center gap-1 px-3 py-2 rounded-control border font-mono text-caption font-bold transition-[color,background-color,border-color,opacity,transform,box-shadow] ${cls}`}
                >
                  <Icon name={dt.icon} size="s" />
                  {dt.label}
                </button>
              );
            })}
          </div>
        </div>

        {pctSum !== 100 && (
          <p className="font-mono text-caption text-danger -mt-2">La distribución debe sumar 100% (llevas {pctSum}%).</p>
        )}
        <div className="flex gap-3">
          <Button
            onClick={handleGenerate}
            disabled={pctSum !== 100 || scheduledCount === 0}
            variant="primary"
            icon="auto_awesome"
            fullWidth
          >
            Generar menú
          </Button>
          <Button onClick={onCancel} variant="secondary">
            Cancelar
          </Button>
        </div>
      </div>
    );
  }

  // ── RENDER: Generating ───────────────────────────────────────────────────

  if (step === 'generating') {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-4">
        <Icon name="progress_activity" size="xl" className="text-accent-ink animate-spin" />
        <p className="font-mono text-body-s text-ink">{genPhase}</p>
        <p className="font-sans text-caption text-ink-3">Repartiendo recetas por comida y ajustando escalas…</p>
      </div>
    );
  }

  // ── RENDER: Review ────────────────────────────────────────────────────────

  if (!menu) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={onCancel} className="text-ink-2 hover:text-ink transition-colors">
          <Icon name="arrow_back" size="s" />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="font-sans font-bold text-title-l text-ink truncate flex items-center gap-2">
            {menu.name}
            {menu.batchCooking && (
              <span className="flex-shrink-0 flex items-center gap-1 text-caption font-mono font-bold uppercase text-accent-ink bg-accent/10 border border-accent/25 px-2 rounded-control">
                <Icon name="inventory_2" size="s" />batch
              </span>
            )}
          </h2>
          <p className="text-ink-2 text-label font-mono">
            {menu.status === 'published' ? 'Publicado — lo que cambies le llega al guardar' : 'Borrador — revisa antes de publicar'}
          </p>
        </div>
      </div>

      {/* Prep / shopping preview */}
      <div className="bg-surface border border-hairline rounded-surface overflow-hidden">
        <button
          onClick={() => setShowPrep(v => !v)}
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-field transition-colors"
        >
          <span className="flex items-center gap-2 font-sans font-bold text-body-s text-ink">
            <Icon name={menu.batchCooking ? 'inventory_2' : 'shopping_cart'} size="m" className="text-accent-ink" />
            {menu.batchCooking ? 'Cocina de la semana + lista de la compra' : 'Lista de la compra'}
          </span>
          <Icon name={showPrep ? 'expand_less' : 'expand_more'} size="m" className="text-ink-2" />
        </button>
        {showPrep && (
          <div className="px-4 pb-4 space-y-4">
            {menu.batchCooking && batchPlan.length > 0 && (
              <div>
                <p className="font-sans text-caption text-ink-3 uppercase mb-2">Cocina de una vez</p>
                <div className="space-y-2">
                  {batchPlan.map(e => (
                    <div key={e.recipeId} className="flex items-center justify-between gap-2 bg-bg border border-hairline rounded-surface px-3 py-2">
                      <span className="font-sans text-label text-ink truncate">{e.recipeName}</span>
                      <span className="font-mono text-caption text-accent-ink flex-shrink-0">≈{e.servings} {e.servings === 1 ? 'ración' : 'raciones'} · ×{e.totalScale}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="font-sans text-caption text-ink-3 uppercase mb-2">Ingredientes de la semana</p>
              {shoppingList.length === 0 ? (
                <p className="font-sans text-caption text-ink-3">Regenera el menú para calcular los ingredientes.</p>
              ) : (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {shoppingList.map((item, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 border-b border-hairline py-1">
                      <span className="font-sans text-caption text-ink-2 truncate">{item.name}</span>
                      <span className="font-mono text-caption text-ink flex-shrink-0">{item.display}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {delRepaso && <CuotasDelRepaso cuotas={delRepaso.cuotas} porMontar={delRepaso.porMontar} />}

      {avisoAMedida !== 'cerrado' && fueraDeAMedida.length > 0 && (
        <AvisoAMedida
          texto={textoDeFueraDeAMedida(fueraDeAMedida)}
          cuantas={fueraDeAMedida.length}
          cambiando={avisoAMedida === 'cambiando'}
          onCambiar={() => void cambiarFueraDeAMedida()}
          onDejar={() => setAvisoAMedida('cerrado')}
        />
      )}

      <div className="space-y-3">
        {menu.days.map(day => {
          const badge = devBadge(day);
          const expanded = expandedDay === day.day;
          return (
            <div key={day.day} className="bg-surface border border-hairline rounded-surface overflow-hidden">
              <button
                onClick={() => setExpandedDay(expanded ? null : day.day)}
                className="w-full flex items-center justify-between px-4 py-3 bg-bg hover:bg-field transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Icon name={expanded ? 'expand_less' : 'expand_more'} size="m" className="text-ink-2" />
                  <span className="font-sans font-bold text-body-s text-ink">{WEEK_DAY_FULL[day.day]}</span>
                  <span className="font-mono text-caption text-ink-3">{day.dietName ?? 'Libre'}</span>
                </div>
                <span className={`text-caption font-sans font-bold uppercase px-2 rounded-control border ${badge.cls}`}>{badge.label}</span>
              </button>

              {expanded && (
                <div className="p-4 space-y-3">
                  {day.meals.length === 0 ? (
                    <p className="font-sans text-label text-ink-3 text-center py-4">Día libre — sin dieta asignada, sin comidas generadas.</p>
                  ) : (
                    <>
                      <div className="flex justify-end">
                        <button
                          onClick={() => handleRegenerateDay(day.day)}
                          className="flex items-center gap-2 text-caption font-mono text-data hover:text-ink transition-colors"
                        >
                          <Icon name="refresh" size="s" />
                          Regenerar día completo
                        </button>
                      </div>
                      {day.meals.map((meal, mealIdx) => (
                        <div key={meal.id} className="bg-bg border border-hairline rounded-surface p-3">
                          <div
                            className={`flex items-start gap-3 ${!meal.soloFruta && meal.recipeId ? 'cursor-pointer' : ''}`}
                            {...(!meal.soloFruta && meal.recipeId ? {
                              role: 'button', tabIndex: 0, title: 'Editar plato',
                              onClick: () => { setPickerFor(null); setPlatoAbierto({ day: day.day, mealId: meal.id }); },
                              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') { setPickerFor(null); setPlatoAbierto({ day: day.day, mealId: meal.id }); } },
                            } : {})}
                          >
                            <div className="w-12 h-12 rounded-surface overflow-hidden flex-shrink-0 bg-raised border border-hairline">
                              <FotoDeReceta
                                src={meal.recipeImage}
                                alt={meal.recipeName}
                                className="w-full h-full object-cover"
                                fallback={<div className="w-full h-full flex items-center justify-center"><Icon name={meal.soloFruta ? 'nutrition' : 'skillet'} size="l" className="text-ink-3" /></div>}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-sans text-caption text-ink-3 uppercase">{meal.name}</span>
                                {meal.scale !== 1 && <span className="font-mono text-caption text-accent-ink">×{meal.scale}</span>}
                              </div>
                              <p className="font-sans font-bold text-body-s text-ink leading-tight truncate">{meal.recipeName}</p>
                              <p className="font-mono text-caption text-ink-2 ">{meal.soloFruta ? 'Solo fruta' : fmtMacros(macrosDelPlato(meal))} · {meal.kcal} kcal</p>
                              {/* Lo que el repaso le hace al plato: que el coach no lo tome por un error. */}
                              {(textoSin(meal) || meal.mediaRacion || meal.ajusteDelCoach) && (
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {textoSin(meal) && <span className="text-caption font-mono text-ink-2 bg-raised border border-hairline px-2 rounded-control">{textoSin(meal)}</span>}
                                  {meal.ajusteDelCoach && <span className="text-caption font-mono text-accent-ink bg-accent/10 border border-accent/25 px-2 rounded-control">Retocado por ti</span>}
                                  {meal.mediaRacion && <span className="text-caption font-mono text-ink-2 bg-raised border border-hairline px-2 rounded-control">Media ración (volumen)</span>}
                                </div>
                              )}
                              {meal.complements.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {meal.complements.map((c, ci) => (
                                    <span key={ci} className="text-caption font-mono text-ink-2 bg-raised border border-hairline px-2 rounded-control">
                                      {esExtraDelCatalogo(c) ? `+ ${textoDeExtra(c)} · ${c.macros!.kcal} kcal` : `+${c.quantity} ${CAT_LABEL[c.category]} · ${c.foodLabel}`}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 mt-3">
                            {!meal.soloFruta && meal.recipeId && (
                              <button
                                onClick={() => { setPickerFor(null); setPlatoAbierto({ day: day.day, mealId: meal.id }); }}
                                className="flex items-center gap-1 text-caption font-mono text-data hover:text-ink transition-colors"
                              >
                                <Icon name="edit" size="s" />
                                Editar plato
                              </button>
                            )}
                            <button
                              onClick={() => { setPlatoAbierto(null); void openPicker(day.day, meal.id, mealIdx); }}
                              className="flex items-center gap-1 text-caption font-mono text-data hover:text-ink transition-colors"
                            >
                              <Icon name="swap_horiz" size="s" />
                              {meal.soloFruta ? 'Poner un plato' : 'Cambiar receta'}
                            </button>
                            {!meal.soloFruta && (
                              <button
                                onClick={() => handleRegenerateMeal(day.day, mealIdx)}
                                className="flex items-center gap-1 text-caption font-mono text-ink-2 hover:text-ink transition-colors"
                              >
                                <Icon name="refresh" size="s" />
                                Regenerar comida
                              </button>
                            )}
                          </div>

                          {pickerFor?.day === day.day && pickerFor.mealId === meal.id && (
                            <div className="mt-3 border-t border-hairline pt-2 space-y-2">
                              <SearchField
                                label="Buscar una receta para esta comida"
                                placeholder={pickerPool.length > 0 ? 'Buscar en todo el recetario…' : 'Cargando el recetario…'}
                                value={pickerQuery}
                                onChange={setPickerQuery}
                                onCancel={() => setPickerQuery('')}
                              />
                              <div className="max-h-56 overflow-y-auto space-y-1">
                                {pickerQuery.trim().length >= 2 ? (
                                  buscadas.length === 0 ? (
                                    <p className="font-sans text-caption text-ink-3 text-center py-3">
                                      {pickerPool.length === 0 ? 'Cargando el recetario…' : 'Ninguna receta con ese nombre para esta comida.'}
                                    </p>
                                  ) : (
                                    buscadas.map(({ c, desvio }) => (
                                      <button
                                        key={c.recipe.id}
                                        onClick={() => pickCandidate(day.day, mealIdx, c)}
                                        className="w-full flex items-center gap-3 px-2 py-2 text-left hover:bg-raised rounded-control transition-colors"
                                      >
                                        <div className="w-7 h-7 rounded-control overflow-hidden flex-shrink-0 bg-raised">
                                          <FotoDeReceta src={fotoDeReceta(c.recipe)} alt="" className="w-full h-full object-cover" fallback={null} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <p className="font-sans text-label text-ink truncate">{c.recipe.name}</p>
                                          <p className="font-mono text-caption text-ink-3">×{c.scale} · {Math.round(c.macros.kcal)} kcal · {fmtMacros(c.macros)}</p>
                                        </div>
                                        <span className={`flex-shrink-0 font-mono text-caption ${Math.abs(desvio) <= 50 ? 'text-success' : Math.abs(desvio) <= 150 ? 'text-ink-2' : 'text-danger'}`}>
                                          {Math.abs(desvio) <= 50 ? 'cuadra' : `${desvio > 0 ? '+' : ''}${desvio} kcal`}
                                        </span>
                                      </button>
                                    ))
                                  )
                                ) : pickerLoading ? (
                                  <p className="font-sans text-caption text-ink-3 text-center py-3">Buscando candidatas…</p>
                                ) : pickerCandidates.length === 0 ? (
                                  <p className="font-sans text-caption text-ink-3 text-center py-3">Sin alternativas disponibles para esta ingesta. Búscala por nombre arriba.</p>
                                ) : (
                                  pickerCandidates.map((c, ci) => (
                                    <button
                                      key={ci}
                                      onClick={() => pickCandidate(day.day, mealIdx, c)}
                                      className="w-full flex items-center gap-3 px-2 py-2 text-left hover:bg-raised rounded-control transition-colors"
                                    >
                                      <div className="w-7 h-7 rounded-control overflow-hidden flex-shrink-0 bg-raised">
                                        <FotoDeReceta src={fotoDeReceta(c.recipe)} alt="" className="w-full h-full object-cover" fallback={null} />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <p className="font-sans text-label text-ink truncate">{c.recipe.name}</p>
                                        <p className="font-mono text-caption text-ink-3">×{c.scale} · {Math.round(c.macros.kcal)} kcal · {fmtMacros(c.macros)}</p>
                                      </div>
                                    </button>
                                  ))
                                )}
                              </div>
                              {pickerQuery.trim().length >= 2 && buscadas.length > 0 && (
                                <p className="font-sans text-caption text-ink-3">
                                  Al ponerla se vuelve a cuadrar el día con lo que queda; el aviso de arriba dice cómo queda.
                                </p>
                              )}
                            </div>
                          )}

                          {platoAbierto?.day === day.day && platoAbierto.mealId === meal.id && (
                            <React.Fragment key={meal.id}><PlatoDelMenuCoach
                              dia={day}
                              meal={meal}
                              recipe={recipesById.get(meal.recipeId)}
                              catalogo={catalogo}
                              nombreDelDia={WEEK_DAY_FULL[day.day]}
                              otrosDias={menu.days.filter(d => d.day !== day.day && d.meals.some(m => mismoPlatoQue(m, meal))).length}
                              onGuardar={(plato, alcance) => guardarPlato(day.day, meal, plato, alcance)}
                              onComoPlatoSuyo={athleteUid ? guardarComoPlatoSuyo : undefined}
                              onClose={() => setPlatoAbierto(null)}
                            /></React.Fragment>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Un menú ya publicado se retoca a mitad de semana: se guarda encima y el
          atleta lo ve, sin tener que generar otro (Dani, 18-11-2026). */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2 pb-6">
        {menu.status === 'published' ? (
          <Button onClick={handleSaveDraft} loading={saving} variant="primary" icon="save" fullWidth>
            Guardar cambios
          </Button>
        ) : (
          <>
            <Button onClick={handlePublish} loading={saving} variant="primary" icon="publish" fullWidth>
              Publicar menú
            </Button>
            <Button onClick={handleSaveDraft} disabled={saving} variant="secondary" icon="save" fullWidth>
              Guardar borrador
            </Button>
          </>
        )}
        <Button onClick={onCancel} variant="secondary">
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/* ── Lo que el atleta cambia por su cuenta ─────────────────────────────────── */

/** Los extras que se pone ÉL en sus menús (`senalesDeCambios.extrasElegidos`):
 *  el coach se entera sin preguntar y sabe por qué le salen más a menudo. */
function LoQueSePoneEl({ cambios, catalogo }: { cambios: SenalesDeCambios | undefined; catalogo: readonly AlimentoCatalogo[] }) {
  const suyos = Object.entries(cambios?.extrasElegidos ?? {})
    .sort((a, b) => (b[1] as number) - (a[1] as number))
    .slice(0, 5)
    .map(([id, veces]) => ({ nombre: catalogo.find(a => a.id === id)?.nombre ?? id, veces }));
  if (suyos.length === 0) return null;
  return (
    <div className="bg-surface border border-hairline rounded-surface p-4 space-y-1">
      <p className="font-sans text-caption text-ink-3 uppercase flex items-center gap-1.5">
        <Icon name="swap_horiz" size="s" className="text-accent-ink" />
        Lo que se pone él
      </p>
      <p className="font-sans text-caption text-ink-2">
        {suyos.map(x => `${x.nombre} (${x.veces} ${x.veces === 1 ? 'vez' : 'veces'})`).join(' · ')}
      </p>
      <p className="font-sans text-caption text-ink-3">
        Ya le salen más a menudo en los menús nuevos. Para fijarlos, ponlos como extra de la comida.
      </p>
    </div>
  );
}
