// Validación de payloads propuestos por la IA antes de crear un AiProposal.
// Si algo no cuadra, el ejecutor de la tool devuelve estos issues como
// tool_result de error para que el modelo se autocorrija — nunca llega una
// propuesta rota a la tarjeta de revisión de Dani.
import { FoodCategory, DietItem, Macros, MealItem, MuscleGroup, MuscleGroupConfig, MUSCLE_LABELS, Recipe } from '../types.js';
import type { AlimentoCatalogo } from '../utils/catalogoAlimentos.js';
import { itemsDeAlimentoPorGramos } from '../utils/gramosDeAlimento.js';
import { itemsDeProducto } from '../utils/productoAIntercambios.js';
import { recetaDesglosada } from '../utils/recetaDesglosada.js';
import { CATS, BUDGET_CATS } from '../utils/exchangeHelpers.js';
import { SYSTEM_FOODS } from '../nutricion_seed_en_forma.js';
import { parseBaseGrams } from '../utils/conversionNutricional.js';
import { macrosDesdeGramos, redondearMacros } from '../utils/macros.js';
import { macrosDeLineas, objetivoDeDieta } from '../utils/macrosLegado.js';
import { SERIES_POR_DIA_TOPE } from '../utils/volumeSuggestion.js';
import { CAMBIO_KCAL } from '../utils/reglaDeKcal.js';

export interface ValidationIssue { field: string; message: string }

/**
 * Los alimentos del catálogo del sistema. NO son todos los que valen: Dani
 * añade los suyos al banco (`foodItems`), y esos están en Firestore, adonde
 * este módulo no puede ir ni debe.
 *
 * Por eso `validateDietPayload` acepta alimentos extra: quien la llama sabe
 * leer el banco del coach y le pasa la unión. Sin eso, el asistente proponía
 * un alimento que Dani tiene creado, el validador lo rechazaba por
 * «no reconocido» y el modelo se quedaba dando vueltas buscando un sinónimo
 * del sistema para algo que ya existía.
 */
type AlimentoDelBanco = Pick<MealItem, 'label' | 'category' | 'gramosPorIntercambio'> & Partial<Pick<MealItem, 'id' | 'mode' | 'personal' | 'porCien'>>;
const SYSTEM_FOOD_BY_LABEL = new Map<string, AlimentoDelBanco>(SYSTEM_FOODS.map(f => [f.label, f]));

/* Dietas en kcal y gramos (10-2026). El asistente pauta el OBJETIVO del día en
 * gramos de proteína, hidratos y grasa —las kcal salen solas, 4/4/9— y, si
 * Dani se lo pide, alimentos por gramos (o por raciones los que van sin pesar).
 * Un cupo en intercambios (`budget`) aún puede llegar de un chat empezado
 * antes del cambio: se lee con las equivalencias de siempre. */

/** El objetivo del día, tal y como lo manda el asistente. */
export interface ObjetivoPropuesto { proteina_g: number; hidratos_g: number; grasa_g: number; kcal?: number }

/** Un alimento de una comida propuesta. `category`/`quantity` son el formato
 *  viejo (intercambios): `quantity` se lee como raciones. */
export interface ItemPropuesto {
  /** Uno de los cuatro: etiqueta del banco, alimento propio del atleta, receta
   *  o un producto suelto con lo que pone su etiqueta. */
  foodLabel?: string;
  alimento_propio_id?: string;
  receta_id?: string;
  producto?: { nombre: string; por100g: { kcal?: number; p: number; hc: number; g: number } };
  gramos?: number;
  raciones?: number;
  category?: FoodCategory;
  quantity?: number;
}

export interface DietUpdatePayload {
  objetivo?: ObjetivoPropuesto;
  budget?: Partial<Record<FoodCategory, number>>;
  meals?: { name: string; items: ItemPropuesto[] }[];
}

export interface DietaLeida {
  issues: ValidationIssue[];
  /** El objetivo en kcal y gramos; null si no se pudo leer. */
  objetivo: Macros | null;
  /** Las comidas con sus alimentos ya como líneas de dieta. */
  meals: { name: string; items: DietItem[] }[];
  /** Lo que suman las comidas, con los macros reales de lo colocado. */
  puesto?: Macros;
  /** Cosas que no impiden la propuesta pero hay que decir. */
  avisos: string[];
}

/** Lo que hace falta para colocar alimentos propios y recetas (12-2026). */
export interface ExtrasDeDieta {
  /** Recetas que la propuesta nombra por id: del atleta, del coach o del recetario. */
  recetas?: Recipe[];
  catalogo?: AlimentoCatalogo[];
}

/** Por debajo o por encima de esto, el objetivo es casi seguro un error. */
const KCAL_MIN = 600;
const KCAL_MAX = 7000;
/** Lo que pueden separarse las kcal que manda el modelo de las de sus gramos. */
const TOLERANCIA_KCAL_DECLARADAS = 0.05;
/** Lo que pueden separarse las comidas del objetivo, por macro: el 10 % o 10 g
 *  (5 g en grasa), lo que sea mayor. */
const TOLERANCIA_COMIDAS = { p: 10, hc: 10, g: 5 } as const;

const numeroValido = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function leerObjetivo(payload: DietUpdatePayload, issues: ValidationIssue[]): Macros | null {
  const o = payload.objetivo;
  if (o) {
    const campos = [['proteina_g', o.proteina_g], ['hidratos_g', o.hidratos_g], ['grasa_g', o.grasa_g]] as const;
    for (const [campo, v] of campos) {
      if (!numeroValido(v)) issues.push({ field: `objetivo.${campo}`, message: `objetivo.${campo} debe ser un número ≥ 0 en gramos (recibido: ${JSON.stringify(v)})` });
    }
    if (issues.length) return null;
    const m = macrosDesdeGramos(Math.round(o.proteina_g), Math.round(o.hidratos_g), Math.round(o.grasa_g));
    if (m.kcal < KCAL_MIN || m.kcal > KCAL_MAX) {
      issues.push({ field: 'objetivo', message: `P ${m.p} g · HC ${m.hc} g · G ${m.g} g son ${m.kcal} kcal: fuera de lo razonable (${KCAL_MIN}-${KCAL_MAX})` });
    }
    if (o.kcal !== undefined) {
      if (!numeroValido(o.kcal)) {
        issues.push({ field: 'objetivo.kcal', message: `objetivo.kcal debe ser un número (recibido: ${JSON.stringify(o.kcal)})` });
      } else if (Math.abs(o.kcal - m.kcal) > m.kcal * TOLERANCIA_KCAL_DECLARADAS) {
        issues.push({
          field: 'objetivo.kcal',
          message: `objetivo.kcal=${o.kcal} no cuadra con los gramos: P×4 + HC×4 + G×9 = ${m.kcal} kcal. Ajusta los gramos o quita kcal (se calcula sola).`,
        });
      }
    }
    return m;
  }
  if (payload.budget) {
    for (const cat of BUDGET_CATS) {
      const v = payload.budget[cat];
      if (!numeroValido(v)) issues.push({ field: `budget.${cat}`, message: `budget.${cat} debe ser un número ≥ 0 (recibido: ${JSON.stringify(v)})` });
    }
    return issues.length ? null : objetivoDeDieta({ budget: { HC: 0, PROT: 0, GRASA: 0, MIX_HC: 0, MIX_GRASA: 0, ...payload.budget } });
  }
  issues.push({ field: 'objetivo', message: 'Falta objetivo: { proteina_g, hidratos_g, grasa_g } del día, en gramos' });
  return null;
}

/**
 * Lee una dieta propuesta: su objetivo en kcal y gramos y sus comidas como
 * líneas de dieta, con los problemas que haya. Sin comidas vale: el asistente
 * propone el OBJETIVO y los alimentos los coloca Dani en el editor de dietas.
 */
export function leerDietaPropuesta(
  payload: DietUpdatePayload,
  /** Alimentos del banco del coach (o sus etiquetas), además de los del sistema. */
  bancoDelCoach?: Iterable<AlimentoDelBanco | string>,
  extras: ExtrasDeDieta = {},
): DietaLeida {
  const issues: ValidationIssue[] = [];
  const avisos: string[] = [];
  let n = 0;
  const semilla = Date.now().toString(36);
  const nuevoLineaId = () => `ln_${semilla}_p${n++}`;
  const propios = new Map<string, AlimentoDelBanco>();
  const recetas = new Map((extras.recetas ?? []).map(r => [r.id, r]));
  const objetivo = leerObjetivo(payload, issues);

  const banco = new Map(SYSTEM_FOOD_BY_LABEL);
  const soloEtiquetas = new Set<string>();
  for (const f of bancoDelCoach ?? []) {
    if (typeof f === 'string') soloEtiquetas.add(f);
    else if (f.label) { banco.set(f.label, f); if (f.personal && f.id) propios.set(f.id, f); }
  }
  /** Un alimento propio con etiqueta: sus kcal y gramos reales, no una estimación. */
  const lineasDePropio = (food: AlimentoDelBanco, gramos: number): DietItem[] => itemsDeAlimentoPorGramos(
    { id: food.id ?? '', mode: food.mode ?? 'OMNIVORO', category: food.category, label: food.label, porCien: food.porCien, gramosPorIntercambio: food.gramosPorIntercambio, personal: true },
    gramos, nuevoLineaId(),
  );

  if (payload.meals !== undefined && !Array.isArray(payload.meals)) {
    issues.push({ field: 'meals', message: 'meals debe ser una lista (o no venir)' });
  }

  const meals = (Array.isArray(payload.meals) ? payload.meals : []).map(meal => {
    if (!meal.name?.trim()) issues.push({ field: 'meals[].name', message: 'Cada comida necesita un nombre' });
    const items: DietItem[] = [];
    for (const item of meal.items ?? []) {
      const formas = [item.foodLabel, item.alimento_propio_id, item.receta_id, item.producto].filter(v => v !== undefined && v !== '').length;
      if (formas !== 1) {
        issues.push({ field: 'item', message: `Cada alimento lleva UNA de estas: foodLabel, alimento_propio_id, receta_id o producto (recibido: ${JSON.stringify(item)})` });
        continue;
      }
      if (item.receta_id) {
        const receta = recetas.get(item.receta_id);
        if (!receta) {
          issues.push({ field: 'item.receta_id', message: `No encuentro la receta "${item.receta_id}": usa el id de get_recetas_atleta o get_recetario` });
          continue;
        }
        const raciones = item.raciones ?? 1;
        if (!numeroValido(raciones) || raciones <= 0 || raciones > 4) {
          issues.push({ field: 'item.raciones', message: `Raciones inválidas en la receta "${receta.name}" (${JSON.stringify(item.raciones)}): entre 0,25 y 4` });
          continue;
        }
        if (item.gramos !== undefined) {
          issues.push({ field: 'item.gramos', message: `Una receta va por raciones, no por gramos ("${receta.name}")` });
          continue;
        }
        const d = recetaDesglosada(receta, { catalogo: extras.catalogo, nuevoLineaId, factor: raciones });
        if (d.items.length === 0) {
          issues.push({ field: 'item.receta_id', message: `La receta "${receta.name}" no tiene cantidades ni macros con los que colocarla` });
          continue;
        }
        if (!d.desglosada) avisos.push(`«${receta.name}» entra como plato entero, con macros aproximados: no tiene ingredientes pesados.`);
        items.push(...d.items);
        continue;
      }
      if (item.producto) {
        const { nombre, por100g } = item.producto;
        const numeros = [por100g?.p, por100g?.hc, por100g?.g];
        if (!nombre?.trim() || !numeros.every(v => numeroValido(v) && v <= 100) || (por100g.p + por100g.hc + por100g.g) > 100.5) {
          issues.push({ field: 'item.producto', message: `producto necesita nombre y por100g { p, hc, g } en gramos por 100 g, que no sumen más de 100 (recibido: ${JSON.stringify(item.producto)})` });
          continue;
        }
        if (!numeroValido(item.gramos) || item.gramos <= 0) {
          issues.push({ field: 'item.gramos', message: `Faltan los gramos de "${nombre}"` });
          continue;
        }
        const kcal = numeroValido(por100g.kcal) && por100g.kcal > 0 ? por100g.kcal : por100g.p * 4 + por100g.hc * 4 + por100g.g * 9;
        const r = itemsDeProducto({ nombre: nombre.trim(), gramos: item.gramos, lineaId: nuevoLineaId(), origen: { tipo: 'personal' }, porCien: { kcal, p: por100g.p, hc: por100g.hc, g: por100g.g } });
        if (r.items.length === 0) {
          issues.push({ field: 'item.producto', message: `"${nombre}" no aporta nada con esos datos` });
          continue;
        }
        items.push(...r.items);
        continue;
      }
      if (item.alimento_propio_id) {
        const propio = propios.get(item.alimento_propio_id);
        if (!propio) {
          issues.push({ field: 'item.alimento_propio_id', message: `El atleta no tiene ningún alimento propio con id "${item.alimento_propio_id}": míralo en get_alimentos_atleta` });
          continue;
        }
        if (propio.porCien && numeroValido(item.gramos) && item.gramos > 0) { items.push(...lineasDePropio(propio, item.gramos)); continue; }
        // Sin etiqueta guardada (o por raciones): como cualquier alimento del banco.
        item.foodLabel = propio.label;
      }
      const etiqueta = item.foodLabel ?? '';
      const food = banco.get(etiqueta);
      if (food?.personal && food.porCien && numeroValido(item.gramos) && item.gramos > 0) { items.push(...lineasDePropio(food, item.gramos)); continue; }
      if (!food && !soloEtiquetas.has(etiqueta)) {
        issues.push({
          field: 'item.foodLabel',
          message: `Alimento no reconocido: "${etiqueta}" — usa get_food_library para ver las etiquetas exactas válidas`,
        });
        continue;
      }
      const category = food?.category ?? item.category;
      if (!category || !CATS.includes(category)) {
        issues.push({ field: 'item.category', message: `No sé de qué grupo es "${etiqueta}"` });
        continue;
      }
      const base = parseBaseGrams(etiqueta) ?? food?.gramosPorIntercambio ?? null;
      let raciones: number;
      if (item.gramos !== undefined) {
        if (!numeroValido(item.gramos) || item.gramos <= 0) {
          issues.push({ field: 'item.gramos', message: `Gramos inválidos en "${etiqueta}" (${JSON.stringify(item.gramos)})` });
          continue;
        }
        if (!base) {
          issues.push({ field: 'item.gramos', message: `"${etiqueta}" va sin pesar: indica raciones en vez de gramos` });
          continue;
        }
        raciones = item.gramos / base;
      } else {
        const r = item.raciones ?? item.quantity;
        if (!numeroValido(r) || r <= 0) {
          issues.push({ field: 'item.gramos', message: `Falta la cantidad de "${etiqueta}": gramos (o raciones si va sin pesar)` });
          continue;
        }
        raciones = r;
      }
      items.push({
        category,
        foodLabel: etiqueta,
        quantity: Math.round(raciones * 100) / 100,
        ...(base ? { baseGrams: base } : {}),
      });
    }
    return { name: meal.name, items };
  });

  // Coherencia: lo que suman las comidas debe cuadrar con el objetivo.
  const lineas = meals.flatMap(m => m.items);
  const puesto = lineas.length > 0 ? redondearMacros(macrosDeLineas(lineas)) : undefined;
  if (issues.length === 0 && objetivo && puesto) {
    const fuera = (['p', 'hc', 'g'] as const).filter(k =>
      Math.abs(puesto[k] - objetivo[k]) > Math.max(TOLERANCIA_COMIDAS[k], objetivo[k] * 0.1));
    if (fuera.length) {
      issues.push({
        field: 'meals',
        message: `Las comidas suman P ${Math.round(puesto.p)} g · HC ${Math.round(puesto.hc)} g · G ${Math.round(puesto.g)} g (${Math.round(puesto.kcal)} kcal) y el objetivo es P ${objetivo.p} g · HC ${objetivo.hc} g · G ${objetivo.g} g (${objetivo.kcal} kcal): deben cuadrar (ajusta el objetivo o los gramos)`,
      });
    }
  }

  return { issues, objetivo, meals, avisos, ...(puesto ? { puesto } : {}) };
}

export function validateDietPayload(
  payload: DietUpdatePayload,
  bancoDelCoach?: Iterable<AlimentoDelBanco | string>,
): ValidationIssue[] {
  return leerDietaPropuesta(payload, bancoDelCoach).issues;
}

// ── Mesociclos ──────────────────────────────────────────────────────────────

const VALID_MUSCLE_GROUPS = new Set(Object.keys(MUSCLE_LABELS) as MuscleGroup[]);
const MAX_SERIES_PER_GROUP = 25; // tope semanal por grupo (heatmap del MesocycleManager)
// Tope de series semanales totales, en función de los días que entrena. Estaba
// en 12 y rechazaba repartos perfectamente normales: con 8-12 series por
// músculo y sesión (criterio de Dani), un torso que toca 3 músculos ya son
// ~30. Subido a 25 por sesión el 2026-09-02 — sigue bloqueando por encima,
// que es lo que evita que un error del modelo cuele 200 series.
//
// Desde el 17-11-2026 es la MISMA constante que el sugeridor de volumen
// (`SERIES_POR_DIA_TOPE`, 23 por sesión, cifra de Dani del 23-08). Con dos
// números, el asistente podía proponer un bloque de 24-25 series por sesión
// que el validador daba por bueno y que «Sugerir volumen» recortaba en cuanto
// se abría: dos motores de la misma app diciendo cosas distintas del mismo
// bloque. El aviso de la Distribución (días × 12) es otra cosa —solo avisa— y
// se queda como está (decisión de Dani).
const SERIES_PER_DAY_SOFT_CAP = SERIES_POR_DIA_TOPE;

export interface MesocycleProposalPayload {
  weeks: number;
  daysPerWeek: number;
  objective: string;
  groups: Partial<Record<MuscleGroup, { series: number; priority?: MuscleGroupConfig['priority'] }>>;
}

/** El bloque estándar de Dani (doctrina §11). Si el asistente no dice semanas,
 *  son estas; en septiembre proponía 4-8 y Dani alargaba a 12 en 6 de 12. */
export const SEMANAS_POR_DEFECTO = 12;
/** Por debajo de esto el bloque es raro y hay que justificarlo. */
export const SEMANAS_MINIMAS_SIN_AVISO = 8;

/**
 * Avisos de un mesociclo que PASA la validación: no bloquean la propuesta,
 * vuelven al modelo en el resultado para que diga por qué, y Dani los ve en el
 * `rationale`. Es la diferencia entre «rechazado» y «raro».
 */
export function avisosDeMesociclo(payload: MesocycleProposalPayload): string[] {
  const avisos: string[] = [];
  if (Number.isInteger(payload.weeks) && payload.weeks < SEMANAS_MINIMAS_SIN_AVISO) {
    avisos.push(`Bloque de ${payload.weeks} semanas: el estándar de Dani son ${SEMANAS_POR_DEFECTO} (doctrina §11) y en septiembre alargó a 12 seis bloques cortos. Si es corto a propósito, dilo en rationale.`);
  }
  const conSeries = Object.entries(payload.groups ?? {}).filter(([, g]) => (g?.series ?? 0) > 0).length;
  if (conSeries >= 14) {
    avisos.push(`${conSeries} grupos con series: Dani suele trabajar 9-10 y deja a cero deltoide anterior y posterior, glúteo, gemelo y core cuando ya reciben trabajo indirecto. Mira LO QUE DANI CORRIGE A MANO antes de repartir a todos.`);
  }
  return avisos;
}

export function validateMesocyclePayload(payload: MesocycleProposalPayload): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // Hasta 24 (20-12-2026): Dani monta bloques largos (21 semanas a Daniel B.).
  if (!Number.isInteger(payload.weeks) || payload.weeks < 1 || payload.weeks > 24) {
    issues.push({ field: 'weeks', message: `weeks debe ser un entero entre 1 y 24 (recibido: ${JSON.stringify(payload.weeks)})` });
  }
  // Hasta 14: por encima de 7 el mesociclo deja de ser semanal y pasa a ser un
  // ciclo largo que se repite cada N días (ver diasDeCiclo en utils/progression).
  // 14 es el ciclo de dos semanas de la calculadora de frecuencias («y media»).
  if (!Number.isInteger(payload.daysPerWeek) || payload.daysPerWeek < 1 || payload.daysPerWeek > 14) {
    issues.push({ field: 'daysPerWeek', message: `daysPerWeek debe ser un entero entre 1 y 14 (recibido: ${JSON.stringify(payload.daysPerWeek)})` });
  }
  if (!payload.objective?.trim()) {
    issues.push({ field: 'objective', message: 'objective (objetivo del mesociclo) es obligatorio' });
  }

  const entries = Object.entries(payload.groups ?? {}) as [string, { series: number; priority?: string }][];
  if (entries.length === 0) {
    issues.push({ field: 'groups', message: 'groups necesita al menos un grupo muscular con series > 0' });
  }

  let totalSeries = 0;
  for (const [group, cfg] of entries) {
    if (!VALID_MUSCLE_GROUPS.has(group as MuscleGroup)) {
      issues.push({ field: 'groups', message: `Grupo muscular inválido "${group}" — válidos: ${[...VALID_MUSCLE_GROUPS].join(', ')}` });
      continue;
    }
    const s = cfg?.series;
    if (typeof s !== 'number' || !Number.isFinite(s) || s < 0 || s > MAX_SERIES_PER_GROUP) {
      issues.push({ field: `groups.${group}.series`, message: `series de "${group}" debe estar entre 0 y ${MAX_SERIES_PER_GROUP} (recibido: ${JSON.stringify(s)})` });
    } else {
      totalSeries += s;
    }
    // Cuatro niveles (17-11-2026): alta = especializar, media = desarrollar,
    // baja = mantener (la mitad), ignorar = 0 series y fuera del bloque.
    // Cuántos grupos van en alta NO se valida aquí, a propósito (Dani,
    // 18-11-2026: «con 4 que avise, pero que me permita hacer lo que quiera»):
    // de más zonas prioritarias de lo normal se avisa al leer el bloque
    // (`leerBloqueDelAsistente`), sin rechazar la propuesta.
    if (cfg?.priority && !['alta', 'media', 'baja', 'ignorar'].includes(cfg.priority)) {
      issues.push({ field: `groups.${group}.priority`, message: `priority de "${group}" debe ser alta, media, baja o ignorar` });
    } else if (cfg?.priority === 'ignorar' && typeof s === 'number' && s > 0) {
      issues.push({ field: `groups.${group}.series`, message: `"${group}" está en ignorar: sus series tienen que ser 0 (recibido: ${s}). Si quieres trabajarlo poco, ponlo en baja (mantener).` });
    }
  }

  // Sanidad de volumen: series totales imposibles de repartir en los días.
  if (issues.length === 0 && payload.daysPerWeek > 0) {
    const cap = payload.daysPerWeek * SERIES_PER_DAY_SOFT_CAP;
    if (totalSeries > cap) {
      issues.push({
        field: 'groups',
        message: `Volumen total ${totalSeries} series/semana supera lo razonable para ${payload.daysPerWeek} días (máx ≈ ${cap}). Reduce series o sube daysPerWeek.`,
      });
    }
  }

  return issues;
}

// ── Periodización nutricional ───────────────────────────────────────────────
// Cada fase va enlazada a una dieta: o una que ya existe (dietId) o una que se
// crea al aprobar (diet). Una fase sin dieta enlazada no le enseña nada al
// atleta, y una dieta que no cuadra con su presupuesto se cuela hasta que
// alguien la abre — mejor rechazarla aquí, con el motivo, para que el modelo
// se corrija solo.

export interface NutritionPhaseInput {
  name?: unknown;
  weeks?: unknown;
  diet_id?: unknown;
  diet?: unknown;
}

export function validateNutritionPhases(
  fases: NutritionPhaseInput[], dietIdsDelAtleta: string[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!Array.isArray(fases) || fases.length === 0) {
    return [{ field: 'phases', message: 'La periodización necesita al menos una fase' }];
  }

  const ids = new Set(dietIdsDelAtleta);
  fases.forEach((f, i) => {
    const donde = typeof f.name === 'string' && f.name.trim() ? `"${f.name.trim()}"` : `${i + 1}`;
    if (typeof f.name !== 'string' || !f.name.trim()) {
      issues.push({ field: `phases[${i}].name`, message: `Fase ${donde}: falta el nombre` });
    }
    const semanas = Number(f.weeks);
    if (!Number.isFinite(semanas) || semanas <= 0 || semanas > 52) {
      issues.push({ field: `phases[${i}].weeks`, message: `Fase ${donde}: weeks debe ser un número entre 1 y 52 (recibido: ${JSON.stringify(f.weeks)})` });
    }

    const tieneId = typeof f.diet_id === 'string' && f.diet_id.length > 0;
    const tieneDieta = !!f.diet && typeof f.diet === 'object';
    if (!tieneId && !tieneDieta) {
      issues.push({ field: `phases[${i}].diet`, message: `Fase ${donde}: necesita diet_id (una dieta que ya existe) o diet (la dieta nueva de esta fase)` });
    }
    if (tieneId && tieneDieta) {
      issues.push({ field: `phases[${i}].diet`, message: `Fase ${donde}: manda diet_id o diet, no las dos` });
    }
    if (tieneId && !ids.has(f.diet_id as string)) {
      issues.push({ field: `phases[${i}].diet_id`, message: `Fase ${donde}: la dieta ${f.diet_id} no es de este atleta` });
    }
    if (tieneDieta) {
      const d = f.diet as { name?: unknown; objetivo?: unknown; budget?: unknown; meals?: unknown };
      if (typeof d.name !== 'string' || !d.name.trim() || (!d.objetivo && !d.budget)) {
        issues.push({ field: `phases[${i}].diet`, message: `Fase ${donde}: la dieta necesita name y objetivo` });
      } else {
        for (const issue of validateDietPayload(d as DietUpdatePayload)) {
          issues.push({ field: `phases[${i}].diet.${issue.field}`, message: `Fase ${donde}: ${issue.message}` });
        }
      }
    }
  });
  return issues;
}

// ── Sesiones de un mesociclo (los días con sus ejercicios) ───────────────────
// Es la propuesta con más superficie de error de todas: un nombre de ejercicio
// que no existe, un RIR de 9, 40 series en un día. Nada de eso puede llegar a
// la tarjeta de revisión, así que se valida aquí y el modelo se corrige solo
// con los issues de vuelta.

export interface WorkoutDayInput {
  day_index?: unknown;
  name?: unknown;
  exercises?: unknown;
}

export interface WorkoutExerciseInput {
  exercise?: unknown;
  sets?: unknown;
  reps?: unknown;
  rir?: unknown;
  rest_seconds?: unknown;
  notes?: unknown;
  /** 'myoreps' | 'dropset' | 'amrap' | 'ninguna'. Sin ella, se conserva la que tenía. */
  tecnica?: unknown;
  /** 'ultima' | 'todas' | número(s) de serie. */
  tecnica_series?: unknown;
}

/** Las técnicas que el asistente puede poner en una sesión; 'ninguna' la quita. */
export const TECNICAS_DEL_ASISTENTE = ['myoreps', 'dropset', 'amrap', 'ninguna'] as const;

const MAX_SETS_POR_EJERCICIO = 10;
const MAX_SERIES_POR_SESION = 40;

/** Normaliza para comparar nombres de ejercicio: sin acentos, sin dobles
 *  espacios, en minúsculas. "Press Banca " y "press banca" son el mismo. */
export function claveDeEjercicio(nombre: string): string {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function validateWorkoutDays(
  dias: WorkoutDayInput[],
  catalogo: { id: string; name: string }[],
  daysPerWeek: number,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!Array.isArray(dias) || dias.length === 0) {
    return [{ field: 'days', message: 'days necesita al menos una sesión' }];
  }

  const porNombre = new Map(catalogo.map(e => [claveDeEjercicio(e.name), e]));
  const vistos = new Set<number>();

  dias.forEach((dia, i) => {
    const idx = Number(dia.day_index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= daysPerWeek) {
      issues.push({ field: `days[${i}].day_index`, message: `day_index debe ser un entero entre 0 y ${daysPerWeek - 1} (el mesociclo tiene ${daysPerWeek} sesiones por ciclo); recibido ${JSON.stringify(dia.day_index)}` });
    } else if (vistos.has(idx)) {
      issues.push({ field: `days[${i}].day_index`, message: `day_index ${idx} repetido — una sesión por día` });
    } else {
      vistos.add(idx);
    }

    const ejercicios = Array.isArray(dia.exercises) ? (dia.exercises as WorkoutExerciseInput[]) : [];
    if (ejercicios.length === 0) {
      issues.push({ field: `days[${i}].exercises`, message: `La sesión ${idx} no tiene ejercicios` });
    }

    let seriesDelDia = 0;
    ejercicios.forEach((ex, j) => {
      const donde = `days[${i}].exercises[${j}]`;
      const nombre = typeof ex.exercise === 'string' ? ex.exercise.trim() : '';
      if (!nombre) {
        issues.push({ field: `${donde}.exercise`, message: 'Falta el nombre del ejercicio' });
      } else if (!porNombre.has(claveDeEjercicio(nombre))) {
        // Sugerir por prefijo ahorra una vuelta entera del modelo.
        const pista = catalogo
          .filter(e => claveDeEjercicio(e.name).includes(claveDeEjercicio(nombre).split(' ')[0]))
          .slice(0, 5)
          .map(e => e.name);
        issues.push({
          field: `${donde}.exercise`,
          message: `"${nombre}" no está en el catálogo${pista.length ? ` — ¿querías decir ${pista.join(' / ')}?` : ''}. Usa get_exercise_library para los nombres exactos.`,
        });
      }

      const sets = Number(ex.sets);
      if (!Number.isInteger(sets) || sets < 1 || sets > MAX_SETS_POR_EJERCICIO) {
        issues.push({ field: `${donde}.sets`, message: `sets debe ser un entero entre 1 y ${MAX_SETS_POR_EJERCICIO} (recibido: ${JSON.stringify(ex.sets)})` });
      } else {
        seriesDelDia += sets;
      }

      if (typeof ex.reps !== 'string' || !ex.reps.trim()) {
        issues.push({ field: `${donde}.reps`, message: 'reps es obligatorio — un rango ("8-10"), un número ("12") o "AMRAP"' });
      }

      const rir = Number(ex.rir);
      if (!Number.isFinite(rir) || rir < 0 || rir > 5) {
        issues.push({ field: `${donde}.rir`, message: `rir debe estar entre 0 y 5 (recibido: ${JSON.stringify(ex.rir)})` });
      }

      if (ex.rest_seconds !== undefined) {
        const rest = Number(ex.rest_seconds);
        if (!Number.isFinite(rest) || rest < 0 || rest > 600) {
          issues.push({ field: `${donde}.rest_seconds`, message: `rest_seconds debe estar entre 0 y 600 (recibido: ${JSON.stringify(ex.rest_seconds)})` });
        }
      }

      if (ex.tecnica !== undefined && !(TECNICAS_DEL_ASISTENTE as readonly unknown[]).includes(ex.tecnica)) {
        issues.push({ field: `${donde}.tecnica`, message: `tecnica debe ser ${TECNICAS_DEL_ASISTENTE.join(', ')} (recibido: ${JSON.stringify(ex.tecnica)}). El fallo va en el RIR, no como técnica.` });
      }
      if (ex.tecnica_series !== undefined) {
        const s = ex.tecnica_series;
        const ok = s === 'ultima' || s === 'todas'
          || (Array.isArray(s) && s.length > 0 && s.every(n => Number.isInteger(n) && n >= 1 && n <= (Number.isInteger(sets) ? sets : MAX_SETS_POR_EJERCICIO)));
        if (!ok) issues.push({ field: `${donde}.tecnica_series`, message: `tecnica_series debe ser "ultima", "todas" o números de serie entre 1 y ${Number.isInteger(sets) ? sets : MAX_SETS_POR_EJERCICIO} (recibido: ${JSON.stringify(s)})` });
      }
    });

    if (seriesDelDia > MAX_SERIES_POR_SESION) {
      issues.push({ field: `days[${i}].exercises`, message: `La sesión ${idx} suma ${seriesDelDia} series — por encima de ${MAX_SERIES_POR_SESION} no es una sesión, es un error` });
    }
  });

  return issues;
}

// ── Escalera de niveles ─────────────────────────────────────────────────────
// La escalera la ve el atleta como su progresión ("Club" → "Hombre Sano" → …),
// así que un criterio mal formado no es un dato feo: es un nivel que no se
// desbloquea nunca o que se desbloquea solo.

const KINDS_CRITERIO = ['peso_perdido_kg', 'sentadilla_xbw', 'pasos_media_diaria', 'manual'];

export interface LadderLevelInput {
  name?: unknown;
  icon?: unknown;
  criteria?: unknown;
}

export interface LadderCriterionInput {
  kind?: unknown;
  label?: unknown;
  target_value?: unknown;
  exercise_name_match?: unknown;
}

export function validateLevelLadder(niveles: LadderLevelInput[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!Array.isArray(niveles) || niveles.length < 2) {
    return [{ field: 'levels', message: 'Una escalera necesita al menos 2 niveles — si no, no es una escalera' }];
  }
  if (niveles.length > 8) {
    issues.push({ field: 'levels', message: `${niveles.length} niveles es demasiado: el atleta deja de verle el final. Máximo 8.` });
  }

  const nombres = new Set<string>();
  niveles.forEach((n, i) => {
    const nombre = typeof n.name === 'string' ? n.name.trim() : '';
    if (!nombre) issues.push({ field: `levels[${i}].name`, message: 'Cada nivel necesita nombre — lo lee el atleta' });
    else if (nombres.has(nombre.toLowerCase())) issues.push({ field: `levels[${i}].name`, message: `Nivel "${nombre}" repetido` });
    else nombres.add(nombre.toLowerCase());

    const criterios = Array.isArray(n.criteria) ? (n.criteria as LadderCriterionInput[]) : [];
    if (criterios.length === 0) {
      issues.push({ field: `levels[${i}].criteria`, message: `El nivel "${nombre || i}" no tiene criterios: se desbloquearía solo` });
    }
    criterios.forEach((c, j) => {
      const donde = `levels[${i}].criteria[${j}]`;
      const kind = typeof c.kind === 'string' ? c.kind : '';
      if (!KINDS_CRITERIO.includes(kind)) {
        issues.push({ field: `${donde}.kind`, message: `kind inválido "${kind}" — válidos: ${KINDS_CRITERIO.join(', ')}` });
      }
      if (typeof c.label !== 'string' || !c.label.trim()) {
        issues.push({ field: `${donde}.label`, message: 'label es obligatorio — es la frase que lee el atleta ("10 dominadas estrictas")' });
      }
      if (kind !== 'manual') {
        const v = Number(c.target_value);
        if (!Number.isFinite(v) || v <= 0) {
          issues.push({ field: `${donde}.target_value`, message: `target_value es obligatorio y positivo para kind "${kind}" (recibido: ${JSON.stringify(c.target_value)})` });
        }
      }
      if (kind === 'sentadilla_xbw' && (typeof c.exercise_name_match !== 'string' || !c.exercise_name_match.trim())) {
        issues.push({ field: `${donde}.exercise_name_match`, message: 'exercise_name_match es obligatorio con kind "sentadilla_xbw" — el trozo del nombre del ejercicio contra el que se mide (ej. "sentadilla")' });
      }
    });
  });

  return issues;
}

// ── Objetivo nutricional frente al criterio de Dani (28-10-2026) ─────────────
// Hasta aquí una dieta solo tenía que caer entre 600 y 7.000 kcal. Las 29
// dietas que el asistente propuso en septiembre iban de 1,1 a 2,9 g/kg de
// proteína, una llevaba la grasa a 0,4 g/kg (13 % de las kcal) y dos pasaban de
// −800 kcal frente al alta. Dani decidió el 28-10 que en proteína manda el
// alta (2 g/kg): el rango bueno es 1,6-2,2, y 2,0-2,4 en déficit profundo. Lo
// que está fuera de lo razonable se RECHAZA (vuelve al modelo como issue); lo
// que es discutible vuelve como AVISO y acaba en el rationale.

/** Lo que hace falta saber del atleta para hablar en g/kg y en déficit real.
 *  Cualquier campo puede faltar: entonces esa comprobación no se hace. */
export interface ContextoNutricional {
  pesoKg?: number | null;
  /** Gasto estimado (Mifflin del alta) o medido (gasto real). */
  mantenimientoKcal?: number | null;
  /** Objetivo de la fase, si se sabe: abre o cierra el techo de déficit. */
  objetivoFase?: string | null;
}

export const PROTEINA_G_KG = { rechazoMin: 1.2, avisoMin: 1.6, avisoMax: 2.6 } as const;
export const GRASA = { rechazoGKg: 0.5, avisoGKg: 0.6, avisoGKgDeficit: 0.8, rechazoPct: 0.15, avisoPct: 0.2 } as const;
/** Techo de déficit de la doctrina (§6); se abre solo en pérdida acelerada. */
export const DEFICIT_MAX_KCAL = 700;
export const DEFICIT_RECHAZO_KCAL = 1000;
export const SUPERAVIT_AVISO_KCAL = 500;
export const KCAL_SUELO_AVISO = 1400;

const d1 = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');

export function revisarObjetivoNutricional(
  objetivo: Macros, contexto: ContextoNutricional = {},
): { issues: ValidationIssue[]; avisos: string[] } {
  const issues: ValidationIssue[] = [];
  const avisos: string[] = [];
  const peso = contexto.pesoKg && contexto.pesoKg > 0 ? contexto.pesoKg : null;
  const fase = contexto.objetivoFase ?? null;
  const enDeficit = fase === 'deficit' || fase === 'deficit_acelerado';

  if (peso) {
    const pGKg = objetivo.p / peso;
    if (pGKg < PROTEINA_G_KG.rechazoMin) {
      issues.push({ field: 'objetivo.proteina_g', message: `Proteína ${d1(pGKg)} g/kg (${objetivo.p} g para ${d1(peso)} kg): por debajo de ${d1(PROTEINA_G_KG.rechazoMin)} g/kg no se acepta. El criterio de Dani es 1,6-2,2 g/kg (2,0-2,4 en déficit profundo).` });
    } else if (pGKg < PROTEINA_G_KG.avisoMin) {
      avisos.push(`Proteína ${d1(pGKg)} g/kg: por debajo del rango de Dani (1,6-2,2 g/kg). Sube proteína o di por qué.`);
    } else if (pGKg > PROTEINA_G_KG.avisoMax) {
      avisos.push(`Proteína ${d1(pGKg)} g/kg: por encima de 2,6 g/kg no aporta más músculo y quita hidratos (doctrina §7: en déficit el hidrato pesa más). Baja proteína y sube hidratos.`);
    }

    const gGKg = objetivo.g / peso;
    const gPct = objetivo.kcal > 0 ? (objetivo.g * 9) / objetivo.kcal : 0;
    if (gGKg < GRASA.rechazoGKg || gPct < GRASA.rechazoPct) {
      issues.push({ field: 'objetivo.grasa_g', message: `Grasa ${d1(gGKg)} g/kg y ${Math.round(gPct * 100)} % de las kcal: por debajo de ${d1(GRASA.rechazoGKg)} g/kg o del 15 % no se acepta (doctrina §7: en torno a 0,6 g/kg y nunca menos del 15-20 %).` });
    } else if (gGKg < (enDeficit ? GRASA.avisoGKgDeficit : GRASA.avisoGKg) || gPct < GRASA.avisoPct) {
      avisos.push(`Grasa ${d1(gGKg)} g/kg (${Math.round(gPct * 100)} % kcal): justa. Doctrina: ~0,6 g/kg, 0,8 en déficit, y 15-20 % de las kcal como suelo.`);
    }
  }

  const mant = contexto.mantenimientoKcal && contexto.mantenimientoKcal > 0 ? contexto.mantenimientoKcal : null;
  if (mant) {
    const deficit = mant - objetivo.kcal;
    if (deficit > DEFICIT_RECHAZO_KCAL && fase !== 'deficit_acelerado') {
      issues.push({ field: 'objetivo', message: `${objetivo.kcal} kcal son ${Math.round(deficit)} por debajo del gasto estimado (${mant}): más de ${DEFICIT_RECHAZO_KCAL} solo en una fase de pérdida acelerada abierta por Dani (objetivo "deficit_acelerado"). Sube kcal o márcala así con su motivo.` });
    } else if (deficit > DEFICIT_MAX_KCAL && fase !== 'deficit_acelerado') {
      avisos.push(`Déficit de ${Math.round(deficit)} kcal frente al gasto estimado (${mant}): el techo de la doctrina (§6) son ${DEFICIT_MAX_KCAL} salvo pérdida acelerada en alguien con mucha grasa. Justifícalo o súbelas.`);
    } else if (-deficit > SUPERAVIT_AVISO_KCAL) {
      avisos.push(`Superávit de ${Math.round(-deficit)} kcal frente al gasto estimado (${mant}): la doctrina (§5) pone +200-500. Lo que pase del ritmo de 150-300 g/semana es grasa.`);
    }
  }
  if (objetivo.kcal < KCAL_SUELO_AVISO) {
    avisos.push(`${objetivo.kcal} kcal: por debajo de ${KCAL_SUELO_AVISO} nadie baja por un ajuste; solo con un motivo clínico o un atleta muy pequeño.`);
  }
  return { issues, avisos };
}

/* ── Tocar las calorías de una dieta que ya lleva (29-12-2026) ────────────────
   La regla de Dani para un ajuste, que hasta ahora solo estaba escrita en el
   protocolo de quien prepara la revisión: las kcal se tocan solo si en las
   dos últimas semanas ha cumplido al menos el 70 % (cambiar un plan que no se
   sigue es no cambiar nada), en pasos de 50 y nunca más de 400 de golpe.

   Las cifras viven en `utils/reglaDeKcal.ts` (también las lee la pantalla). */
export { CAMBIO_KCAL };

/** Lo que da `computeAdherenceRate` con una ventana de 14 días. */
export interface AdherenciaDeDosSemanas { avgPct: number; daysWithBudget: number; windowDays: number }

export function revisarCambioDeCalorias(o: {
  kcalAntes: number; kcalDespues: number;
  /** `null` = no se ha podido leer: esa parte no se comprueba. */
  adherencia: AdherenciaDeDosSemanas | null;
  /** Lleva menos de dos semanas de plan: no hay dos semanas que medir. */
  recienLlegado?: boolean;
}): { cambia: boolean; issues: ValidationIssue[]; avisos: string[] } {
  const issues: ValidationIssue[] = [];
  const avisos: string[] = [];
  const delta = Math.round(o.kcalDespues - o.kcalAntes);
  const tamano = Math.abs(delta);
  if (tamano <= CAMBIO_KCAL.holgura) return { cambia: false, issues, avisos };
  const cambio = `${Math.round(o.kcalAntes)} → ${Math.round(o.kcalDespues)} kcal (${delta > 0 ? '+' : '−'}${tamano})`;

  const a = o.adherencia;
  if (a) {
    if (a.daysWithBudget === 0) {
      const texto = `No ha registrado ningún día con objetivo en las dos últimas semanas: no hay adherencia que medir.`;
      if (o.recienLlegado) avisos.push(`${texto} Lleva menos de dos semanas de plan; el cambio (${cambio}) se propone igual, dilo en el porqué.`);
      else issues.push({ field: 'objetivo', message: `${texto} Sin eso las kcal no se tocan (${cambio}): cambiar un plan que no se sigue es no cambiar nada. Pregúntale qué pasa con el registro, o deja la decisión a Dani con add_coach_task.` });
    } else if (a.avgPct < CAMBIO_KCAL.adherenciaMinPct) {
      issues.push({ field: 'objetivo', message: `Adherencia de las dos últimas semanas: ${a.avgPct} % (${a.daysWithBudget} de ${a.windowDays} días registrados). Por debajo del ${CAMBIO_KCAL.adherenciaMinPct} % las kcal no se tocan (${cambio}): cambiar un plan que no se sigue es no cambiar nada.` });
    } else if (a.daysWithBudget < CAMBIO_KCAL.diasParaFiarse) {
      avisos.push(`La adherencia del ${a.avgPct} % sale de solo ${a.daysWithBudget} de ${a.windowDays} días registrados: dilo en el porqué.`);
    }
  }

  if (tamano > CAMBIO_KCAL.maximo + CAMBIO_KCAL.holgura) {
    issues.push({ field: 'objetivo', message: `Cambio de ${tamano} kcal de golpe (${cambio}): nunca más de ${CAMBIO_KCAL.maximo}. Haz el primer paso ahora y deja el resto para la siguiente revisión.` });
  }
  const pasos = Math.round(tamano / CAMBIO_KCAL.paso);
  const desvio = Math.abs(tamano - pasos * CAMBIO_KCAL.paso);
  if (pasos === 0 || desvio > CAMBIO_KCAL.holgura) {
    const abajo = Math.floor(tamano / CAMBIO_KCAL.paso) * CAMBIO_KCAL.paso;
    const arriba = abajo + CAMBIO_KCAL.paso;
    issues.push({ field: 'objetivo', message: `Cambio de ${tamano} kcal (${cambio}): las kcal van en pasos de ${CAMBIO_KCAL.paso}. Que sea de ${abajo > 0 ? `${abajo} o de ${arriba}` : arriba}.` });
  }
  return { cambia: true, issues, avisos };
}
