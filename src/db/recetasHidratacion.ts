import { grupoDeReceta } from '../utils/grupoDeReceta.js';
import { Recipe } from '../types.js';
import { minutosDeReceta } from '../utils/tiempoDeReceta.js';

/**
 * `ownerId` del recetario importado (8.850 recetas). Es un centinela, no un UID
 * de Firebase: distingue las recetas del catálogo de las que escribe un coach o
 * un atleta, que llevan su UID.
 *
 * Hay DOS valores a propósito, y NO es temporal: es el estado definitivo.
 *
 * Cuando se quitó el nombre antiguo del código (2026-08-08), los ~8.850
 * documentos ya escritos en Firestore seguían llevándolo. Migrarlos era posible
 * —el `ownerId` es el único campo a cambiar— pero se decidió no hacerlo: son
 * 8.850 escrituras en producción para renombrar una etiqueta que nadie ve, y
 * aceptar los dos valores sale gratis. Unos pocos documentos llevan ya el valor
 * nuevo, de una prueba del mecanismo; por eso la lectura tiene que cubrir ambos
 * de todas formas.
 *
 * Las ESCRITURAS usan solo `OWNER_RECETARIO`, así que todo lo que entre de aquí
 * en adelante nace limpio. Las LECTURAS usan `OWNER_RECETARIO_TODOS`, y quitar
 * el valor heredado dejaría invisible el recetario entero: si alguien lo hace,
 * la biblioteca de recetas se queda vacía.
 *
 * `in` con dos valores no cambia los índices que hacen falta: Firestore lo
 * resuelve como la unión de dos consultas de igualdad.
 */
export const OWNER_RECETARIO = 'recetas';
const OWNER_RECETARIO_LEGACY = 'indya';
export const OWNER_RECETARIO_TODOS = [OWNER_RECETARIO, OWNER_RECETARIO_LEGACY];

/**
 * Repone los campos que el documento de Firestore sí tiene pero que no vale la
 * pena guardar 8.850 veces en el fichero: o son constantes, o se derivan de otro
 * campo. Guardarlos costaría cientos de KB en cada instalación para no decir
 * nada nuevo.
 *
 * Vive en su propio fichero, sin importar nada de `../firebase`, a propósito:
 * `src/workers/recetasIndiceWorker.ts` la reutiliza dentro de un Web Worker, y
 * un Worker no tiene `window`/`document` — cualquier dependencia que los toque
 * en su inicialización (el SDK de Firebase lo hace) rompería el Worker entero
 * por una función que ni siquiera los necesita.
 */
/**
 * El recetario importado mete entre los «Platos salados / principales» un montón
 * de cosas que no son platos: agua, aloe vera, amilopectina, Anxistop, aceitunas,
 * aceite de oliva, barritas y geles de marca, proteína en polvo… No se cocinan y
 * no hay nada que leer en ellas, pero ocupaban sitio en la pestaña de principales.
 *
 * El primer intento (08-2026) fue una lista de nombres —creatina, glutamina,
 * beta-alanina…— y por eso se quedaron fuera el agua y compañía: son infinitas y
 * cada marca inventa la suya. La señal buena no está en el nombre sino en el
 * propio documento: una entrada que NO tiene ningún tipo de ingesta asignado y
 * que lleva como mucho un ingrediente no es un plato, es un producto o un
 * alimento suelto. Son 673 de 8.850, y con esa regla salen todas de una vez sin
 * mantener ninguna lista.
 *
 * La lista de nombres se conserva igualmente: pilla al suplemento puro que sí
 * viene con tipo de ingesta puesto, que la regla estructural dejaría pasar.
 *
 * OJO al tocar el umbral de ingredientes: hay platos de verdad con un solo
 * ingrediente (una pieza de fruta), pero esos SÍ traen tipo de ingesta, así que
 * las dos condiciones tienen que cumplirse a la vez.
 */
const CAT_SUPLEMENTOS = 'Suplementos deportivos';
const CAT_NO_PLATOS = 'Alimentos y suplementos';
/** ¿Es un plato que se cocina? Fuera los suplementos y los alimentos sueltos
 *  (agua, aceite, una barrita de marca): están en el recetario para que el
 *  coach los pueda poner en un plan, pero no se «descubren». */
export function esPlatoDelRecetario(r: Pick<Recipe, 'categoria'>): boolean {
  return r.categoria !== CAT_SUPLEMENTOS && r.categoria !== CAT_NO_PLATOS;
}

const RE_SUPLEMENTO_PURO = /\b(creatina|glutamina|beta[\s-]?alanina|citrulina|arginina|taurina|bcaa|hmb)\b|^cafeina\b/;

export function esSuplementoPuroPorNombre(nombre: string | undefined | null): boolean {
  if (!nombre) return false;
  const n = nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
  return RE_SUPLEMENTO_PURO.test(n);
}

/**
 * Producto o alimento suelto, no un plato: sin tipo de ingesta y con un
 * ingrediente como mucho. Ver el comentario de arriba para el porqué.
 */
export function noEsUnPlato(r: Pick<Recipe, 'intakeTypes' | 'ingredientsText'>): boolean {
  return (r.intakeTypes ?? []).length === 0 && (r.ingredientsText ?? []).length <= 1;
}

/** Pestaña del recetario que no es una `categoria`: agrupa los platos de
 *  «supervivencia» (rápidos de verdad, pocos ingredientes, de supermercado) de
 *  cualquier categoría. Ver `Recipe.basica`. Solo entran las que hicimos con
 *  minutos reales: el resto del recetario guarda un índice 1-4, y los atletas
 *  ya se quejaban de que sus «~10 min» no lo eran (06-10). */
export const CAT_BASICAS = 'Rápidas';

/** Subfiltro de la pestaña Rápidas: tope de minutos ('5', '10', '15'),
 *  'tupper', o '' para todas. */
export type FiltroRapidas = '' | '5' | '10' | '15' | 'tupper';

export const FILTROS_RAPIDAS: { value: FiltroRapidas; label: string }[] = [
  { value: '',       label: 'Cualquier tiempo' },
  { value: '5',      label: 'Inmediatas (≤5 min)' },
  { value: '10',     label: 'Hasta 10 min' },
  { value: '15',     label: 'Hasta 15 min' },
  { value: 'tupper', label: 'Para tupper' },
];

/** `true` si la receta pasa el subfiltro de Rápidas. Sin minutos no pasa un
 *  tope: en esta pestaña prometer «inmediata» sin dato sería mentir. */
export function encajaRapidas(r: Pick<Recipe, 'cookingTime' | 'tupper'>, filtro?: FiltroRapidas | null): boolean {
  if (!filtro) return true;
  if (filtro === 'tupper') return r.tupper === true;
  const min = minutosDeReceta(r);
  return min != null && min <= Number(filtro);
}

/** `true` si la receta va en la pestaña `cat` del recetario ('Todas' o vacío =
 *  todas). `cat` es uno de los grupos finos (utils/grupoDeReceta.ts) o, por
 *  compatibilidad, una de las cuatro categorías de origen. `rapidas` solo
 *  cuenta dentro de la pestaña Rápidas. */
export function encajaCategoria(
  r: Pick<Recipe, 'categoria' | 'basica' | 'cookingTime' | 'tupper'> & { name?: string },
  cat?: string | null,
  rapidas?: FiltroRapidas | null,
): boolean {
  if (!cat || cat === 'Todas') return true;
  if (cat === CAT_BASICAS) return r.basica === true && encajaRapidas(r, rapidas);
  return grupoDeReceta(r) === cat || r.categoria === cat;
}

/** Valores por 100 g de los alimentos del índice: id → [kcal, p, hc, g]. */
export type AlimentosDelIndice = Record<string, [number, number, number, number]>;
/** Un ingrediente vinculado en el índice: [n, alimento, gramos, min, max, palanca]. */
type TuplaDeVinculo = [number, string | null, number, number, number, 'p' | 'h' | 'g' | 0];

const PALANCA_LARGA = { p: 'proteina', h: 'hc', g: 'grasa' } as const;

/** El vínculo compacto del índice (ver generarIndiceRecetas.mjs) en su forma normal. */
export function vinculoDeIndice(vin: TuplaDeVinculo[], alimentos: AlimentosDelIndice = {}): NonNullable<Recipe['vinculo']> {
  return {
    calculadoEn: '',
    ingredientes: vin.map(([n, alimentoId, gramos, min, max, pal]) => {
      const v = alimentoId ? alimentos[alimentoId] : undefined;
      return {
        n, alimentoId, gramos, min, max,
        ...(pal ? { palanca: PALANCA_LARGA[pal] } : { fijo: true }),
        ...(v ? { porCien: { kcal: v[0], p: v[1], hc: v[2], g: v[3] } } : {}),
      };
    }),
  };
}

export function hidratarEntradaIndice(entrada: Recipe & { vin?: TuplaDeVinculo[] }, alimentos?: AlimentosDelIndice): Recipe {
  const { vin, ...r } = entrada;
  const categoria = noEsUnPlato(r)
    ? CAT_NO_PLATOS
    : esSuplementoPuroPorNombre(r.name) ? CAT_SUPLEMENTOS : r.categoria;
  return {
    ...r,
    ownerId: OWNER_RECETARIO,
    categoria,
    // `categoria` es el campo real; `categories` es el array heredado con el que
    // filtran las pantallas antiguas y el motor de menús.
    categories: categoria ? [categoria] : [],
    // Vacíos en el documento real: una receta del recetario trae `ingredientsText`
    // y `stepsText`, no la estructura de ingredientes del constructor.
    ingredients: [],
    extras: [],
    steps: [],
    ...(vin ? { vinculo: vinculoDeIndice(vin, alimentos) } : {}),
  } as Recipe;
}
