import type { Recipe, RecipeFavorites, WeekDay, WeeklyMenu } from '../types.js';
import { ingredientMatch, normalizeStr } from './foodPrefs.js';
import { fotoDeReceta } from './fotoDeReceta.js';
import { motivoDeGusto } from './arranqueDeGustos.js';
import { DIAS_SEMANA, claveDeIngesta, idsCerrados, type IngestasAMedida } from './ingestaPersonalizada.js';
import type { MealSlotSpec } from './menuEngine.js';
import type { PaqueteDeRecetas } from './seleccionDeRecetas.js';

/* ═══════════════════════════════════════════════════════════════════════════
   «Personalizar mi menú» del atleta (12-2026, Dani)

   Dani: «un apartado donde el cliente pueda personalizar al máximo su menú…
   ver todas las recetas e ir seleccionando las que quiero que estén o las que
   no; en desayuno solo quiero que esté esto».

   No hay datos nuevos salvo uno. Cada receta tiene tres estados que YA existían:

     · siempre → corazón (`RecipeFavorites.recipeIds`): entra siempre en su menú.
     · vale    → sin marcar: el generador la usa cuando encaja.
     · no      → «no me gusta» (`RecipeFavorites.dislikedIds`): no sale nunca.

   Lo nuevo es el modo por comida, «solo las que yo elija»
   (`RecipeFavorites.soloFavoritasEn`, por franja): en esa comida el generador
   tira solo de sus corazones (`cerradasDe` en menuEngine).

   Manda el coach: una comida que él cerró «A medida» no se toca desde aquí, y
   alergias, salud y tipo de dieta ya vienen quitadas del recetario que se le
   enseña.

   Se trabaja sobre un borrador (`Personalizacion`) y se guarda de una vez.
   Lógica pura: sin Firestore ni React.
   ═══════════════════════════════════════════════════════════════════════════ */

export type EstadoDeReceta = 'siempre' | 'vale' | 'no';

/** Lo que el atleta está dejando, antes de guardar. */
export interface Personalizacion {
  siempre: string[];
  no: string[];
  /** Franjas (1–5) en las que solo quiere sus corazones. */
  soloEn: number[];
  /** Alimentos «no me gusta» (`OnboardingData.dislikedFoods`). */
  noGustan: string[];
}

export function personalizacionDe(
  favs: Pick<RecipeFavorites, 'recipeIds' | 'dislikedIds' | 'soloFavoritasEn'> | null | undefined,
  noGustan: readonly string[] | undefined,
): Personalizacion {
  return {
    siempre: [...(favs?.recipeIds ?? [])],
    no: [...(favs?.dislikedIds ?? [])],
    soloEn: [...(favs?.soloFavoritasEn ?? [])],
    noGustan: [...(noGustan ?? [])],
  };
}

/** Los favoritos con lo del borrador. El resto del documento no se toca. */
export function favoritosCon(favs: RecipeFavorites, p: Personalizacion): RecipeFavorites {
  const { soloFavoritasEn: _antes, ...resto } = favs;
  return { ...resto, recipeIds: p.siempre, dislikedIds: p.no, ...(p.soloEn.length > 0 ? { soloFavoritasEn: p.soloEn } : {}) };
}

const mismos = (a: readonly (string | number)[], b: readonly (string | number)[]) =>
  a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

export function hayCambios(a: Personalizacion, b: Personalizacion): boolean {
  return !mismos(a.siempre, b.siempre) || !mismos(a.no, b.no) || !mismos(a.soloEn, b.soloEn) || !mismos(a.noGustan, b.noGustan);
}

export function estadoDe(p: Pick<Personalizacion, 'siempre' | 'no'>, id: string): EstadoDeReceta {
  return p.siempre.includes(id) ? 'siempre' : p.no.includes(id) ? 'no' : 'vale';
}

/** Corazón y «no» se excluyen: una receta está en un solo estado. */
export function conEstado(p: Personalizacion, id: string, estado: EstadoDeReceta): Personalizacion {
  const siempre = p.siempre.filter(x => x !== id);
  const no = p.no.filter(x => x !== id);
  if (estado === 'siempre') siempre.push(id);
  if (estado === 'no') no.push(id);
  return { ...p, siempre, no };
}

export function conSoloFavoritas(p: Personalizacion, slot: number, solo: boolean): Personalizacion {
  const sin = p.soloEn.filter(s => s !== slot);
  return { ...p, soloEn: solo ? [...sin, slot].sort((a, b) => a - b) : sin };
}

/** Añade o quita un alimento de «no me gusta». Ni vacíos ni repetidos (sin
 *  mirar mayúsculas ni tildes). */
export function conAlimento(p: Personalizacion, alimento: string, noGusta: boolean): Personalizacion {
  const limpio = alimento.trim();
  const n = normalizeStr(limpio);
  if (!n) return p;
  const sin = p.noGustan.filter(a => normalizeStr(a) !== n);
  return { ...p, noGustan: noGusta ? [...sin, limpio] : sin };
}

/** El primer alimento «no me gusta» que lleva la receta, o null. */
export function alimentoQueNoGusta(r: Recipe, noGustan: readonly string[]): string | null {
  return noGustan.find(a => ingredientMatch(r, a)) ?? null;
}

/* ── Las comidas del atleta ────────────────────────────────────────────────── */

export interface ComidaDelAtleta {
  clave: string;
  slot: number;
  nombre: string;
  /** Recetas entre las que elige si el coach la cerró «A medida»; null si no. */
  cerradas: string[] | null;
}

/** Sus comidas, con lo que el coach haya cerrado en cada una. */
export function comidasDelAtleta(
  slots: readonly Pick<MealSlotSpec, 'slot' | 'name'>[],
  ingestas: IngestasAMedida | undefined,
  paquetes: readonly PaqueteDeRecetas[] = [],
): ComidaDelAtleta[] {
  return slots.map((sl, i) => {
    const clave = claveDeIngesta(sl, i);
    return { clave, slot: sl.slot, nombre: sl.name, cerradas: idsCerrados(ingestas?.[clave]?.recetas, paquetes, { slot: sl.slot }) };
  });
}

/* ── La lista de una comida ────────────────────────────────────────────────── */

export interface FilaDeReceta {
  receta: Recipe;
  /** Como queda: si lleva un alimento que no le gusta, «no» aunque no la marcara. */
  estado: EstadoDeReceta;
  /** El alimento «no me gusta» que la saca del menú (no se puede marcar). */
  lleva: string | null;
}

export interface ListaDeComida { siempre: FilaDeReceta[]; valen: FilaDeReceta[]; no: FilaDeReceta[] }

const porNombre = (a: FilaDeReceta, b: FilaDeReceta) => a.receta.name.localeCompare(b.receta.name, 'es');

/** Las recetas de una comida repartidas en sus tres grupos, por nombre. */
export function listaDeComida(pool: readonly Recipe[], p: Personalizacion): ListaDeComida {
  const out: ListaDeComida = { siempre: [], valen: [], no: [] };
  const vistas = new Set<string>();
  for (const receta of pool) {
    if (vistas.has(receta.id)) continue;
    vistas.add(receta.id);
    const lleva = alimentoQueNoGusta(receta, p.noGustan);
    const estado = lleva ? 'no' : estadoDe(p, receta.id);
    out[estado === 'vale' ? 'valen' : estado].push({ receta, estado, lleva });
  }
  out.siempre.sort(porNombre);
  out.valen.sort(porNombre);
  // Las que quita un alimento van al final: no las ha descartado una a una.
  out.no.sort((a, b) => Number(!!a.lleva) - Number(!!b.lleva) || porNombre(a, b));
  return out;
}

/** Cuántas recetas del recetario quita cada alimento que no le gusta. */
export function recetasQueQuita(pools: readonly (readonly Recipe[])[], alimento: string): number {
  const ids = new Set<string>();
  for (const pool of pools) for (const r of pool) if (ingredientMatch(r, alimento)) ids.add(r.id);
  return ids.size;
}

/** Lo que conviene saber con «solo las que yo elija», según cuántas tiene. */
export function avisoDeSolo(nombre: string, cuantas: number): string {
  const comida = nombre.toLowerCase();
  if (cuantas === 0) return `Marca alguna con el corazón. Sin ninguna, ${comida} sale como siempre.`;
  if (cuantas === 1) return `Con una sola, en ${comida} comerás lo mismo todos los días.`;
  return `En ${comida} solo saldrán las ${cuantas} que tienes con corazón.`;
}

/** «9 fijas · 3 que no quieres», para la fila de entrada en «Mi menú». */
export function resumenDePersonalizacion(favs: Pick<RecipeFavorites, 'recipeIds' | 'dislikedIds'> | null | undefined): string {
  const si = favs?.recipeIds.length ?? 0;
  const no = favs?.dislikedIds?.length ?? 0;
  if (si === 0 && no === 0) return 'Elige qué recetas quieres en cada comida';
  return `${si} ${si === 1 ? 'receta fija' : 'recetas fijas'} · ${no} que no quieres`;
}

/* ── Sugerencias y repaso una a una ────────────────────────────────────────── */

/** Lo que ya se sabe de sus gustos, para proponerle recetas. */
export interface SenalesDeGusto {
  /** Alimentos que le gustan (`likedFoods`). */
  gustan: readonly string[];
  /** Recetas a las que dijo «me la comería» en el arranque de gustos. */
  arranqueSi?: readonly string[];
  /** Recetas que ha elegido al cambiar de plato (recetaId → veces). */
  elegidas?: Readonly<Record<string, number>>;
}

export interface Sugerencia { receta: Recipe; motivo: string }

function motivoDe(r: Recipe, s: SenalesDeGusto): string | null {
  if ((s.elegidas?.[r.id] ?? 0) > 0) return 'La eliges al cambiar de plato';
  if (s.arranqueSi?.includes(r.id)) return 'Dijiste que te la comerías';
  return motivoDeGusto(s.gustan.filter(a => ingredientMatch(r, a)));
}

/** «Te pueden gustar»: recetas que todavía no ha marcado y de las que hay un
 *  motivo que decirle. Primero las que ha elegido él, luego las del arranque. */
export function sugerenciasDe(pool: readonly Recipe[], p: Personalizacion, s: SenalesDeGusto, max = 6): Sugerencia[] {
  const peso = (r: Recipe) => ((s.elegidas?.[r.id] ?? 0) > 0 ? 0 : s.arranqueSi?.includes(r.id) ? 1 : 2);
  return listaDeComida(pool, p).valen
    .map(f => ({ receta: f.receta, motivo: motivoDe(f.receta, s) }))
    .filter((x): x is Sugerencia => x.motivo != null)
    .sort((a, b) => peso(a.receta) - peso(b.receta) || Number(!!fotoDeReceta(b.receta)) - Number(!!fotoDeReceta(a.receta)))
    .slice(0, max);
}

export const RECETAS_POR_REPASO = 10;

/** La siguiente tanda del repaso una a una: recetas sin marcar que no ha visto
 *  en esta sesión. Primero las sugeridas, luego las que tienen foto. */
export function tandaDeRepaso(
  pool: readonly Recipe[], p: Personalizacion, vistas: ReadonlySet<string>, s: SenalesDeGusto, cuantas = RECETAS_POR_REPASO,
): Recipe[] {
  const pendientes = listaDeComida(pool, p).valen.map(f => f.receta).filter(r => !vistas.has(r.id));
  const conMotivo = (r: Recipe) => Number(motivoDe(r, s) != null);
  return pendientes
    .map((r, i) => ({ r, i }))
    .sort((a, b) => conMotivo(b.r) - conMotivo(a.r) || Number(!!fotoDeReceta(b.r)) - Number(!!fotoDeReceta(a.r)) || a.i - b.i)
    .slice(0, cuantas)
    .map(x => x.r);
}

/* ── «Rehacer lo que me queda» ─────────────────────────────────────────────── */

export interface ComidaQueNoEncaja {
  day: WeekDay;
  mealId: string;
  /** Por qué: la marcó «no», lleva algo que no le gusta, o no es de sus corazones. */
  motivo: 'no' | 'alimento' | 'solo';
}

export interface ParaRehacer {
  /** Desde qué día se mira (hoy): lo de antes ya pasó. */
  desde: WeekDay;
  /** Comidas ya hechas, como `${dia}_${mealId}`. */
  hechas: ReadonlySet<string>;
  /** La receta de una comida, para mirar sus ingredientes; sin ella no se juzga el alimento. */
  recetaDe: (id: string) => Recipe | undefined;
  /** ¿Cerró el coach esa comida «A medida»? Entonces no se toca. */
  cerradaPorElCoach: (slot: number, posicion: number) => boolean;
  /** Cuántos corazones tiene para esa franja: sin ninguno, «solo» no aplica. */
  suyasEn: (slot: number) => number;
}

/** Las comidas del menú publicado que, con lo que acaba de guardar, ya no
 *  saldrían: de hoy en adelante y sin tocar lo ya hecho, lo que cerró el coach
 *  ni los táperes de un menú de tanda. */
export function comidasQueNoEncajan(menu: Pick<WeeklyMenu, 'days' | 'batchCooking'>, p: Personalizacion, o: ParaRehacer): ComidaQueNoEncaja[] {
  const out: ComidaQueNoEncaja[] = [];
  const desde = DIAS_SEMANA.indexOf(o.desde);
  for (const dia of menu.days) {
    if (DIAS_SEMANA.indexOf(dia.day) < desde) continue;
    dia.meals.forEach((m, i) => {
      if (!m.recipeId || m.soloFruta) return;
      if (o.hechas.has(`${dia.day}_${m.id}`)) return;
      if (menu.batchCooking && (m.slot === 3 || m.slot === 5)) return;
      if (o.cerradaPorElCoach(m.slot, i)) return;
      const receta = o.recetaDe(m.recipeId);
      const motivo: ComidaQueNoEncaja['motivo'] | null =
        p.no.includes(m.recipeId) ? 'no'
          : receta && alimentoQueNoGusta(receta, p.noGustan) ? 'alimento'
            : p.soloEn.includes(m.slot) && !p.siempre.includes(m.recipeId) && o.suyasEn(m.slot) > 0 ? 'solo'
              : null;
      if (motivo) out.push({ day: dia.day, mealId: m.id, motivo });
    });
  }
  return out;
}
