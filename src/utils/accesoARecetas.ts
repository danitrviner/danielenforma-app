/* ═══════════════════════════════════════════════════════════════════════════
   Con qué recetas trabaja cada atleta (N-03)

   Dos decisiones del coach, separadas:

   1. LISTA DEL MENÚ: las recetas que el generador de menús y los cambios de
      comida pueden usar. Hay una lista global (`recipeAccess/global`) y cada
      atleta puede tener la suya (`athleteRecipeRules/{email}.listaMenu`).
      Prioridad: atleta > global > todas. Sin ninguna lista, se usan todas.
   2. RECETARIO: si el atleta navega todas las recetas o solo las que el coach
      le recomienda. Cómo se exploran no cambia, solo cuántas hay dentro.

   Aquí solo vive la lógica pura; los documentos están en db/recipes.ts.
   ═══════════════════════════════════════════════════════════════════════════ */

import type { PaqueteDeRecetas } from './seleccionDeRecetas.js';
import type { PerfilDeIngestas } from './ingestaPersonalizada.js';

export type ModoRecetario = 'todas' | 'recomendadas';

/** Lista con la que trabaja el generador: ids concretos, o `'rapidas'` (las
 *  recetas marcadas `basica`), que es lo que se usa mientras el coach no haya
 *  editado ninguna lista. */
export type ListaDeMenu = string[] | 'rapidas';

/** Documento global `recipeAccess/global`. */
export interface AccesoGlobalARecetas {
  /** Recetas con las que se trabaja por defecto. Ausente = las Rápidas. */
  listaMenu?: string[];
  /** Paquetes de recetas del coach, para usar con cualquier atleta (seleccionDeRecetas.ts). */
  paquetes?: PaqueteDeRecetas[];
  /** Favoritas del coach (Biblioteca › Recetas, 11-2026): el generador las
   *  adelanta para todos los atletas y entran aunque no estén en la lista. */
  favoritas?: string[];
  /** Semanas enteras guardadas para aplicarlas a otro atleta (paquetesDeRecetas.ts). */
  perfiles?: PerfilDeIngestas[];
  updatedAt?: string;
}

/** Por debajo de este número de recetas, la lista se ignora: un menú sin
 *  opciones es peor que un menú con más variedad de la pedida. */
export const MIN_RECETAS_DE_LISTA = 5;

/** El plan de un atleta como cambios sobre la plantilla (11-2026). */
export interface AjustesDeLista {
  mas?: string[];
  menos?: string[];
}

/**
 * Lista que manda para un atleta: la suya entera si existe (las de antes), si
 * no la global con sus ajustes (lo añadido y lo quitado), si no las Rápidas.
 * Una lista vacía cuenta como «no hay lista»: dejar al atleta sin ninguna
 * receta no es una decisión, es un descuido. Sobre las Rápidas no hay ajustes:
 * con ellas de plantilla, el plan propio se guarda entero.
 */
export function listaDeMenuVigente(
  personal: string[] | undefined, global: string[] | undefined, ajustes?: AjustesDeLista,
): ListaDeMenu {
  if (personal && personal.length > 0) return personal;
  if (global && global.length > 0) return aplicarAjustes(global, ajustes);
  return 'rapidas';
}

/** La plantilla con lo añadido y sin lo quitado. */
export function aplicarAjustes(base: string[], ajustes?: AjustesDeLista): string[] {
  if (!ajustes?.mas?.length && !ajustes?.menos?.length) return base;
  const fuera = new Set(ajustes.menos ?? []);
  const out = base.filter(id => !fuera.has(id));
  const ya = new Set(out);
  for (const id of ajustes.mas ?? []) if (!ya.has(id)) { out.push(id); ya.add(id); }
  return out.length > 0 ? out : base;
}

/** Lo que cambia un plan respecto a la plantilla. */
export function ajustesEntre(plantilla: ReadonlySet<string>, plan: ReadonlySet<string>): Required<AjustesDeLista> {
  return {
    mas: [...plan].filter(id => !plantilla.has(id)),
    menos: [...plantilla].filter(id => !plan.has(id)),
  };
}

/** Modo del recetario del atleta. Sin dato, todas. */
export function modoRecetarioVigente(modo: ModoRecetario | undefined): ModoRecetario {
  return modo === 'recomendadas' ? 'recomendadas' : 'todas';
}

/**
 * Deja en el pool solo las recetas de la lista (y las de `siempre`: las
 * favoritas del coach). Si la lista no existe, o dejaría menos de
 * `MIN_RECETAS_DE_LISTA`, devuelve el pool tal cual.
 */
export function filtrarPorLista<T extends { id: string; basica?: boolean }>(
  pool: T[], lista: ListaDeMenu | undefined, siempre: readonly string[] = [],
): T[] {
  if (!lista || lista.length === 0) return pool;
  const ids = lista === 'rapidas' ? null : new Set(lista);
  const fijas = new Set(siempre);
  const dentro = pool.filter(r => fijas.has(r.id) || (ids ? ids.has(r.id) : r.basica === true));
  return dentro.length >= MIN_RECETAS_DE_LISTA ? dentro : pool;
}

/** ¿Está en «En su plan»? Sin el respaldo de `filtrarPorLista` (que devuelve
 *  todo si la lista se queda corta): aquí se pregunta por la receta, no por la franja. */
export function estaEnSuPlan(r: { id: string; basica?: boolean }, lista: ListaDeMenu | undefined): boolean {
  if (!lista || lista.length === 0) return true;
  return lista === 'rapidas' ? r.basica === true : lista.includes(r.id);
}

/**
 * ¿Entra esta receta en el recetario del atleta? En modo «recomendadas» solo
 * las que el coach le recomienda; sin ninguna recomendada no se oculta nada
 * (un recetario vacío parece un fallo, no una decisión).
 */
export function entraEnRecetario(
  recipeId: string, modo: ModoRecetario, recomendadas: readonly string[],
): boolean {
  if (modo !== 'recomendadas' || recomendadas.length === 0) return true;
  return recomendadas.includes(recipeId);
}

/** ¿Está esta receta en la lista del menú? Con las Rápidas, las `basica`. */
export function estaEnLaLista(r: { id: string; basica?: boolean }, lista: ListaDeMenu): boolean {
  return lista === 'rapidas' ? r.basica === true : lista.includes(r.id);
}
