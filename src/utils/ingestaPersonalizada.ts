import type { DietType, FoodCategory, Macros, MenuComplement, MenuDay, Recipe, WeekDay } from '../types.js';
import { nombreDeAlimento, type AlimentoCatalogo } from './catalogoAlimentos.js';
import { violatesHealthConditions } from './dietaryRestrictions.js';
import { ingredientMatch, violatesDietType } from './foodPrefs.js';
import { familiaDeExtra } from './extrasDelCatalogo.js';
import type { FrutaEnIngesta, MealSlotSpec } from './menuEngine.js';
import { idsDePaqueteEn, type PaqueteDeRecetas } from './seleccionDeRecetas.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Ingesta a medida en el generador de menús (11-2026)

   Dani: «para merendar, solo esto, esto o esto» y «un postre, algo dulce que
   se pueda programar». Dos cosas que el coach fija en cada ingesta:

   - De qué recetas tira: las de su lista (lo de siempre), solo unas que él
     elige, o las de un paquete. El menú rota entre ellas y «cambiar comida»
     no ofrece otras.
   - Un extra fijo además del plato (un alimento del catálogo), con su cantidad
     y los días que toca. Se descuenta del objetivo antes de elegir el plato,
     igual que la fruta obligatoria, y viaja como acompañamiento `fijo`.

   Se guarda por atleta en `athleteRecipeRules/{email}.ingestas`, junto a la
   fruta de cada comida, para que el menú automático y el cambio de comida del
   atleta lo respeten. Aquí solo vive la lógica pura.
   ═══════════════════════════════════════════════════════════════════════════ */

export const DIAS_SEMANA: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const INICIAL_DE_DIA: Record<WeekDay, string> = { mon: 'L', tue: 'M', wed: 'X', thu: 'J', fri: 'V', sat: 'S', sun: 'D' };
const NOMBRE_CORTO: Record<WeekDay, string> = { mon: 'lun', tue: 'mar', wed: 'mié', thu: 'jue', fri: 'vie', sat: 'sáb', sun: 'dom' };

export interface RecetaDeIngesta { id: string; nombre: string; foto?: string; kcal?: number }

/** Un paquete puesto en una comida, los días que diga el coach. */
export interface PaqueteEnIngesta {
  id: string;
  /** Días que toca. Ausente = todos. */
  dias?: WeekDay[];
}

/** De qué recetas tira una ingesta. Ausente = las de su lista. */
export interface RecetasDeIngesta {
  /** Solo estas (el menú rota entre ellas y «cambiar comida» no ofrece otras). */
  recetas?: RecetaDeIngesta[];
  /** Legado (antes del 12-2026): un solo paquete, todos los días. */
  paqueteId?: string;
  /** Varios paquetes, cada uno con sus días («rápidos de lunes a viernes, de
   *  finde el sábado y el domingo»). Un día sin paquete sale de su lista. */
  paquetes?: PaqueteEnIngesta[];
  /** Con paquetes, las recetas que se crea el atleta en su diario entran solas.
   *  Esto lo apaga. */
  sinLasSuyas?: boolean;
}

/** Algo fijo además del plato: «1 onza de chocolate de lunes a viernes». */
export interface ExtraFijo {
  /** Alimento del catálogo por 100 g. */
  alimentoId: string;
  nombre: string;
  porCien: { kcal: number; p: number; hc: number; g: number };
  /** Con medida casera: cuántas y cómo se llama. */
  piezas?: number;
  unidad?: string;
  gramosPorPieza?: number;
  /** Sin medida casera: en gramos. */
  gramos?: number;
  /** Días que toca. Ausente = todos los días con dieta. */
  dias?: WeekDay[];
}

export type ModoDeRecetas = 'lista' | 'estas' | 'paquete';

export function modoDeRecetas(r: RecetasDeIngesta | undefined): ModoDeRecetas {
  if (r?.paqueteId || r?.paquetes) return 'paquete';
  return r?.recetas ? 'estas' : 'lista';
}

/** Los paquetes de la comida, vengan del campo nuevo o del de antes. */
export function paquetesDeIngesta(r: RecetasDeIngesta | undefined): PaqueteEnIngesta[] {
  if (r?.paquetes) return r.paquetes;
  return r?.paqueteId ? [{ id: r.paqueteId }] : [];
}

const ENTRE_SEMANA: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
const FINDE: WeekDay[] = ['sat', 'sun'];
const mismosDias = (a: readonly WeekDay[], b: readonly WeekDay[]) => a.length === b.length && b.every(d => a.includes(d));

/** «» (todos), «L-V», «S-D» o las iniciales: lo que cabe en una ficha. */
export function etiquetaDeDias(dias: readonly WeekDay[] | undefined): string {
  if (!dias || mismosDias(dias, DIAS_SEMANA)) return '';
  if (mismosDias(dias, ENTRE_SEMANA)) return 'L-V';
  if (mismosDias(dias, FINDE)) return 'S-D';
  return DIAS_SEMANA.filter(d => dias.includes(d)).map(d => INICIAL_DE_DIA[d]).join(' ');
}

/** Pone o cambia un paquete en la comida (los siete días se guardan como «todos»). */
export function conPaqueteEnIngesta(r: RecetasDeIngesta | undefined, id: string, dias?: readonly WeekDay[]): RecetasDeIngesta {
  const uno: PaqueteEnIngesta = !dias || mismosDias(dias, DIAS_SEMANA) ? { id } : { id, dias: DIAS_SEMANA.filter(d => dias.includes(d)) };
  const actuales = paquetesDeIngesta(r);
  const paquetes = actuales.some(a => a.id === id) ? actuales.map(a => (a.id === id ? uno : a)) : [...actuales, uno];
  return { paquetes, ...(r?.sinLasSuyas ? { sinLasSuyas: true } : {}) };
}

export function sinPaqueteEnIngesta(r: RecetasDeIngesta | undefined, id: string): RecetasDeIngesta {
  return { paquetes: paquetesDeIngesta(r).filter(a => a.id !== id), ...(r?.sinLasSuyas ? { sinLasSuyas: true } : {}) };
}

const r5 = (n: number) => Math.round(n / 5) * 5;

export function gramosDeExtra(e: ExtraFijo): number {
  if (e.piezas != null && e.gramosPorPieza) return Math.round(e.piezas * e.gramosPorPieza);
  return e.gramos ?? 0;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function macrosDeExtraFijo(e: ExtraFijo): Macros {
  const f = gramosDeExtra(e) / 100;
  return { kcal: Math.round(e.porCien.kcal * f), p: r1(e.porCien.p * f), hc: r1(e.porCien.hc * f), g: r1(e.porCien.g * f) };
}

export function kcalDeExtra(e: ExtraFijo): number {
  return macrosDeExtraFijo(e).kcal;
}

/** El extra recién elegido del catálogo: una pieza si tiene medida casera; si
 *  no, la cantidad que ronda las 100 kcal (redondeada a 5 g). */
export function extraDeAlimento(a: AlimentoCatalogo): ExtraFijo {
  const { kcal, p, hc, g } = a.porCien;
  const base = { alimentoId: a.id, nombre: nombreDeAlimento(a), porCien: { kcal, p, hc, g } };
  if (a.unidad && a.unidad.gramos > 0) return { ...base, piezas: 1, unidad: a.unidad.nombre, gramosPorPieza: a.unidad.gramos };
  const gramos = kcal > 0 ? Math.max(5, r5((100 / kcal) * 100)) : 30;
  return { ...base, gramos };
}

/** Grupo del banco al que más se parece, para lo que todavía lee por grupos. */
function categoriaDe(porCien: ExtraFijo['porCien']): FoodCategory {
  const p = porCien.p * 4, hc = porCien.hc * 4, g = porCien.g * 9;
  return g >= p && g >= hc ? 'GRASA' : p >= hc ? 'PROT' : 'HC';
}

/** El extra como acompañamiento del menú: obligatorio (el reajuste del día no
 *  lo quita) y marcado `fijo` para distinguirlo de la fruta que pide el coach. */
export function complementoDeExtraFijo(e: ExtraFijo): MenuComplement {
  return {
    foodLabel: e.nombre,
    category: categoriaDe(e.porCien),
    quantity: 0,
    alimentoId: e.alimentoId,
    gramos: gramosDeExtra(e),
    ...(e.piezas != null ? { piezas: e.piezas, unidad: e.unidad ?? 'unidad' } : {}),
    macros: macrosDeExtraFijo(e),
    obligatoria: true,
    fijo: true,
  };
}

/** Paso con el que sube y baja la cantidad: medias piezas, o gramos según el peso. */
export function pasoDeExtra(e: ExtraFijo): number {
  if (e.piezas != null) return 0.5;
  const g = e.gramos ?? 0;
  return g < 20 ? 1 : g < 100 ? 5 : 10;
}

export function conCantidad(e: ExtraFijo, cantidad: number): ExtraFijo {
  if (e.piezas != null) return { ...e, piezas: Math.max(0.5, Math.round(cantidad * 2) / 2) };
  return { ...e, gramos: Math.max(1, Math.round(cantidad)) };
}

const fmt = (n: number) => n.toLocaleString('es-ES');
const FRACCION: Record<string, string> = { '0.5': '½', '1.5': '1½', '2.5': '2½' };

/** «1 onza de Chocolate negro 85 %», «30 g de Miel», «½ ración de Natillas». */
export function textoDeExtraFijo(e: ExtraFijo): string {
  if (e.piezas != null) {
    const n = FRACCION[String(e.piezas)] ?? fmt(e.piezas);
    return `${n} ${e.unidad ?? 'unidad'} de ${e.nombre}`;
  }
  return `${fmt(e.gramos ?? 0)} g de ${e.nombre}`;
}

/** ¿Toca el extra ese día? Sin días marcados, todos. */
export function tocaElDia(e: ExtraFijo, dia: WeekDay): boolean {
  return !e.dias || e.dias.includes(dia);
}

export function conDiaAlternado(e: ExtraFijo, dia: WeekDay, diasConDieta: readonly WeekDay[]): ExtraFijo {
  const actuales = e.dias ?? [...diasConDieta];
  const nuevos = actuales.includes(dia) ? actuales.filter(d => d !== dia) : [...actuales, dia];
  const ordenados = DIAS_SEMANA.filter(d => nuevos.includes(d));
  const todos = diasConDieta.length > 0 && diasConDieta.every(d => ordenados.includes(d));
  const { dias: _fuera, ...resto } = e;
  return todos ? resto : { ...resto, dias: ordenados };
}

/** «Todos los días», «De lun a vie», «Sáb y dom», «Lun, mié y vie», «Ningún día». */
export function textoDeDias(dias: readonly WeekDay[] | undefined, diasConDieta: readonly WeekDay[] = DIAS_SEMANA): string {
  const d = DIAS_SEMANA.filter(x => (dias ?? diasConDieta).includes(x) && diasConDieta.includes(x));
  if (d.length === 0) return 'Ningún día';
  if (d.length === diasConDieta.length) return 'Todos los días';
  const idx = d.map(x => DIAS_SEMANA.indexOf(x));
  const seguidos = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (seguidos && d.length >= 3) return `De ${NOMBRE_CORTO[d[0]]} a ${NOMBRE_CORTO[d[d.length - 1]]}`;
  const nombres = d.map(x => NOMBRE_CORTO[x]);
  return may(nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`);
}

/** «De su lista», «3 recetas a elegir», «Paquete Desayunos rápidos». */
export function resumenDeRecetas(r: RecetasDeIngesta | undefined, nombreDePaquete: (id: string) => string | undefined): string {
  const modo = modoDeRecetas(r);
  if (modo === 'paquete') {
    const puestos = paquetesDeIngesta(r);
    if (puestos.length === 0) return 'Sin paquetes';
    if (puestos.length > 1) return `${puestos.length} paquetes`;
    const dias = etiquetaDeDias(puestos[0].dias);
    return `Paquete ${nombreDePaquete(puestos[0].id) ?? ''}`.trim() + (dias ? ` (${dias})` : '');
  }
  if (modo === 'lista') return 'De su lista';
  const n = r!.recetas!.length;
  return n === 0 ? 'Sin recetas elegidas' : n === 1 ? 'Siempre la misma receta' : `${n} recetas a elegir`;
}

/** Lo que conviene saber antes de generar con una lista cerrada. `rotan` es
 *  falso con batch cooking o variedad 1–2: ahí sale la misma toda la semana. */
export function avisoDeRecetas(r: RecetasDeIngesta | undefined, diasConDieta: number, rotan = true): string | null {
  if (modoDeRecetas(r) !== 'estas') return null;
  const n = r!.recetas!.length;
  if (n === 0) return 'Elige al menos una receta; sin ninguna, esta comida sale de su lista.';
  if (n === 1) return `Comerá esto los ${diasConDieta} días.`;
  if (!rotan) return 'Con batch cooking o variedad 1–2 sale una sola de estas toda la semana.';
  if (n < diasConDieta) return `Rota entre estas ${n}: cada una sale ${Math.floor(diasConDieta / n)}–${Math.ceil(diasConDieta / n)} veces por semana.`;
  return null;
}

/** Para qué comida y qué días se pregunta, y las recetas que se ha creado él. */
export interface ContextoDeIngesta {
  /** Franja (1-5): de un paquete con reglas solo valen las de esa comida. */
  slot?: number;
  /** Días para los que se elige. Ausente = la semana entera (todos sus paquetes). */
  dias?: readonly WeekDay[];
  /** Recetas del atleta (su diario): entran con los paquetes salvo `sinLasSuyas`. */
  suyas?: readonly string[];
}

/** Paquetes que tocan esos días. Una tanda de varios días (batch cooking) se
 *  cocina una vez: valen los que cubren todos y, si ninguno, los que cubren alguno. */
function paquetesQueTocan(puestos: readonly PaqueteEnIngesta[], dias?: readonly WeekDay[]): readonly PaqueteEnIngesta[] {
  if (!dias?.length) return puestos;
  const todos = puestos.filter(a => !a.dias || dias.every(d => a.dias!.includes(d)));
  if (todos.length > 0 || dias.length === 1) return todos;
  return puestos.filter(a => dias.some(d => a.dias!.includes(d)));
}

/** Ids entre los que elige el generador en esa ingesta; null = sin cerrar (un
 *  día sin paquete, o con paquetes vacíos, sale de su lista). */
export function idsCerrados(
  r: RecetasDeIngesta | undefined, paquetes: readonly PaqueteDeRecetas[] = [], ctx: ContextoDeIngesta = {},
): string[] | null {
  const modo = modoDeRecetas(r);
  if (modo === 'lista') return null;
  if (modo === 'estas') {
    const ids = r!.recetas!.map(x => x.id);
    return ids.length > 0 ? ids : null;
  }
  const ids = new Set<string>();
  for (const a of paquetesQueTocan(paquetesDeIngesta(r), ctx.dias)) {
    const p = paquetes.find(x => x.id === a.id);
    if (p) for (const id of idsDePaqueteEn(p, ctx.slot)) ids.add(id);
  }
  if (ids.size === 0) return null;
  if (!r!.sinLasSuyas) for (const id of ctx.suyas ?? []) ids.add(id);
  return [...ids];
}

/* ── Recetas que chocan con el atleta (25-11) ──────────────────────────────── */

/** Lo del atleta que hay que mirar al elegir a mano las recetas de una comida. */
export interface GustosParaMarcar {
  /** Alimentos «no me gusta» de su ficha (`dislikedFoods`). */
  noGustan: readonly string[];
  alergias: readonly string[];
  condiciones?: readonly number[];
  dietType?: DietType;
  /** Recetas que marcó «no me gusta» (`RecipeFavorites.dislikedIds`). */
  recetasQueNo?: readonly string[];
}

export interface PegaDeReceta {
  /** Alergia, salud o tipo de dieta: el generador la quita aunque esté elegida. */
  grave: boolean;
  texto: string;
}

/** Por qué una receta no le va al atleta, o null si no hay nada. Dani (25-11):
 *  «si hay alguna receta con algún ingrediente que no le gusta, que salga en
 *  rojo». Las graves se dicen igual porque el motor las descarta en silencio
 *  (`rankCerradas`): el coach la elige y nunca sale. Lo que no le gusta, en
 *  cambio, sí sale si el coach la deja: es su decisión. */
export function pegaDeReceta(r: Recipe, g: GustosParaMarcar): PegaDeReceta | null {
  const alergias = g.alergias.filter(f => ingredientMatch(r, f));
  if (alergias.length > 0) return { grave: true, texto: `Alergia: ${alergias.join(', ')} · no saldrá en el menú` };
  if (violatesHealthConditions(r, g.condiciones)) return { grave: true, texto: 'No apta por su salud · no saldrá en el menú' };
  if (violatesDietType(r, g.dietType)) return { grave: true, texto: 'No va con su tipo de dieta · no saldrá en el menú' };
  const noGustan = g.noGustan.filter(f => ingredientMatch(r, f));
  if (noGustan.length > 0) return { grave: false, texto: `No le gusta: ${noGustan.join(', ')}` };
  if (g.recetasQueNo?.includes(r.id)) return { grave: false, texto: 'La marcó como «no me gusta»' };
  return null;
}

/* ── Lo que se guarda por atleta ───────────────────────────────────────────── */

export interface IngestaAMedida {
  fruta?: FrutaEnIngesta;
  frutas?: string[];
  recetas?: RecetasDeIngesta;
  /** Legado: un solo extra fijo. Lo nuevo es `extras` (varios que rotan); se
   *  sigue leyendo para los atletas configurados antes del 17-11-2026. */
  extra?: ExtraFijo;
  extras?: ExtraFijo[];
}
/** Por posición y franja (`claveDeIngesta`): si el atleta cambia de número de
 *  comidas, lo guardado para una comida que ya no existe deja de aplicarse. */
export type IngestasAMedida = Record<string, IngestaAMedida>;

export const claveDeIngesta = (sl: Pick<MealSlotSpec, 'slot'>, i: number): string => `${i}_${sl.slot}`;

/** Las recetas que el coach dejó para una comida de la DIETA del día (el
 *  diario), que no siempre tiene las mismas comidas que el menú: primero la
 *  misma posición y franja; si no, la única ingesta de esa franja con recetas.
 *  Con dos comidas de la misma franja y ninguna en esa posición no se adivina. */
export function recetasDeIngestaEnDieta(ingestas: IngestasAMedida | undefined, slot: number | undefined, i: number): RecetasDeIngesta | undefined {
  if (!ingestas || slot == null) return undefined;
  const exacta = ingestas[claveDeIngesta({ slot }, i)]?.recetas;
  if (exacta) return exacta;
  const deLaFranja = Object.entries(ingestas).filter(([clave, v]) => clave.endsWith(`_${slot}`) && !!v.recetas);
  return deLaFranja.length === 1 ? deLaFranja[0][1].recetas : undefined;
}

/** Lo que hay que guardar de las ingestas del editor (solo las que llevan algo). */
export function ingestasDeSlots(slots: readonly MealSlotSpec[]): IngestasAMedida {
  const out: IngestasAMedida = {};
  slots.forEach((sl, i) => {
    const una: IngestaAMedida = {
      ...(sl.fruta ? { fruta: sl.fruta } : {}),
      ...(sl.frutas?.length ? { frutas: sl.frutas } : {}),
      ...(sl.recetas ? { recetas: sl.recetas } : {}),
      ...(sl.extras?.length ? { extras: sl.extras } : sl.extra ? { extra: sl.extra } : {}),
    };
    if (Object.keys(una).length > 0) out[claveDeIngesta(sl, i)] = una;
  });
  return out;
}

/** Las ingestas del atleta con lo que el coach dejó guardado para cada una. */
export function conIngestasAMedida<T extends MealSlotSpec>(slots: T[], guardadas: IngestasAMedida | undefined): T[] {
  if (!guardadas) return slots;
  return slots.map((sl, i) => {
    const g = guardadas[claveDeIngesta(sl, i)];
    return g ? { ...sl, ...g } : sl;
  });
}

/* ── Qué frutas admite una ingesta ─────────────────────────────────────────── */

/** Las frutas del catálogo que pueden salir de postre, como las ve el coach. */
export function frutasDelCatalogo(catalogo: readonly AlimentoCatalogo[]): AlimentoCatalogo[] {
  return catalogo.filter(a => familiaDeExtra(a) === 'fruta').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** «Cualquier fruta», «Solo plátano», «3 frutas a elegir». */
export function resumenDeFrutas(frutas: readonly string[] | undefined, nombreDe: (id: string) => string | undefined): string {
  if (!frutas || frutas.length === 0) return 'Cualquier fruta';
  if (frutas.length === 1) return `Solo ${(nombreDe(frutas[0]) ?? 'una fruta').toLowerCase()}`;
  return `${frutas.length} frutas a elegir`;
}

export function conFrutaAlternada(frutas: readonly string[] | undefined, id: string): string[] {
  const actuales = frutas ?? [];
  return actuales.includes(id) ? actuales.filter(x => x !== id) : [...actuales, id];
}

/* ── Varios caprichos que rotan ────────────────────────────────────────────── */

/** Los extras fijos de la ingesta, vengan del campo nuevo o del de antes. */
export function extrasDeIngesta(sl: Pick<MealSlotSpec, 'extra' | 'extras'>): ExtraFijo[] {
  if (sl.extras?.length) return sl.extras;
  return sl.extra ? [sl.extra] : [];
}

/** El capricho que toca ese día: de los que van ese día, uno por turno. Así
 *  «chocolate, helado, natillas» no sale siempre el mismo (Dani, 17-11-2026). */
export function extraDelDia(sl: Pick<MealSlotSpec, 'extra' | 'extras'>, dia: WeekDay): ExtraFijo | null {
  const tocan = extrasDeIngesta(sl).filter(e => tocaElDia(e, dia));
  if (tocan.length === 0) return null;
  return tocan[DIAS_SEMANA.indexOf(dia) % tocan.length];
}

/** «1 onza de chocolate», «3 caprichos que van rotando». */
export function resumenDeExtras(sl: Pick<MealSlotSpec, 'extra' | 'extras'>, diasConDieta: readonly WeekDay[]): string {
  const lista = extrasDeIngesta(sl);
  if (lista.length === 0) return 'Sin extra fijo';
  if (lista.length === 1) return `${textoDeExtraFijo(lista[0])} · ${textoDeDias(lista[0].dias, diasConDieta).toLowerCase()}`;
  return `${lista.length} caprichos que rotan · ${textoDeDias(lista[0].dias, diasConDieta).toLowerCase()}`;
}

/* ── Menú ya hecho que no sigue lo «A medida» (02-12) ───────────────────────── */

/** Una comida de un menú ya hecho cuya receta no es de las que el coach cerró
 *  para esa ingesta. */
export interface ComidaFueraDeAMedida {
  day: WeekDay;
  mealIdx: number;
  slot: number;
}

/** Comidas del menú que se quedaron con una receta de fuera de su lista «A
 *  medida». Pasa cuando el coach cierra una ingesta DESPUÉS de hacer el menú:
 *  lo nuevo solo entra al generar o regenerar, y el menú publicado sigue con lo
 *  de antes (Dani, 02-12, caso David Macal). Solo cuentan las ingestas cerradas
 *  (receta elegida o paquete), no las de «solo fruta», y la comida tiene que
 *  ser de la misma franja que el hueco: si el reparto cambió, no se toca. */
export function comidasFueraDeAMedida(
  days: readonly Pick<MenuDay, 'day' | 'meals'>[],
  slots: readonly Pick<MealSlotSpec, 'slot' | 'recetas'>[],
  paquetes: readonly PaqueteDeRecetas[] = [],
  suyas: readonly string[] = [],
): ComidaFueraDeAMedida[] {
  const out: ComidaFueraDeAMedida[] = [];
  for (const d of days) {
    d.meals.forEach((m, i) => {
      const sl = slots[i];
      if (!sl || m.soloFruta || !m.recipeId || m.slot !== sl.slot) return;
      // Día a día: con paquetes por días, lo cerrado cambia de un día a otro.
      const ids = idsCerrados(sl.recetas, paquetes, { slot: sl.slot, dias: [d.day], suyas });
      if (ids && !ids.includes(m.recipeId)) out.push({ day: d.day, mealIdx: i, slot: m.slot });
    });
  }
  return out;
}

const NOMBRE_DE_FRANJA: Record<number, [string, string]> = {
  1: ['desayuno', 'desayunos'], 2: ['media mañana', 'medias mañanas'], 3: ['comida', 'comidas'],
  4: ['merienda', 'meriendas'], 5: ['cena', 'cenas'],
};

/** «3 desayunos y 1 cena»: lo que se cambiaría, en palabras. */
export function textoDeFueraDeAMedida(fuera: readonly ComidaFueraDeAMedida[]): string {
  const porFranja = new Map<number, number>();
  for (const f of fuera) porFranja.set(f.slot, (porFranja.get(f.slot) ?? 0) + 1);
  const partes = [...porFranja.entries()].sort((a, b) => a[0] - b[0]).map(([slot, n]) => {
    const [uno, varios] = NOMBRE_DE_FRANJA[slot] ?? ['comida', 'comidas'];
    return `${n} ${n === 1 ? uno : varios}`;
  });
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/* ── Perfiles: la semana entera, guardada (12-2026) ─────────────────────────── */

/** Qué paquetes lleva cada comida, con nombre, para aplicarlo a otro atleta
 *  de un toque («Sin tiempo entre semana»). Va por FRANJA (1-5), no por
 *  posición: sirve aunque el otro atleta haga otro número de comidas. Se guarda
 *  en `recipeAccess/global.perfiles`. */
export interface PerfilDeIngestas {
  id: string;
  nombre: string;
  nota?: string;
  porComida: Record<number, RecetasDeIngesta>;
}

/** Lo que un perfil guarda de una comida: solo sus paquetes. Las recetas
 *  elegidas a mano son de ese atleta y no viajan. */
function soloPaquetes(r: RecetasDeIngesta | undefined): RecetasDeIngesta | undefined {
  const puestos = paquetesDeIngesta(r);
  if (modoDeRecetas(r) !== 'paquete' || puestos.length === 0) return undefined;
  return { paquetes: puestos.map(a => (a.dias ? { id: a.id, dias: a.dias } : { id: a.id })), ...(r!.sinLasSuyas ? { sinLasSuyas: true } : {}) };
}

/** Los paquetes de las comidas del editor, como los guardaría un perfil. */
export function perfilDeSlots(slots: readonly Pick<MealSlotSpec, 'slot' | 'recetas'>[]): Record<number, RecetasDeIngesta> {
  const out: Record<number, RecetasDeIngesta> = {};
  for (const sl of slots) {
    const r = soloPaquetes(sl.recetas);
    if (r && !out[sl.slot]) out[sl.slot] = r;
  }
  return out;
}

/** Aplica un perfil: sustituye los paquetes de cada comida. Una comida que el
 *  perfil no nombra vuelve a su lista, salvo que tenga recetas elegidas a mano
 *  (esas son del atleta y se respetan). Porcentajes, fruta y extras no se tocan. */
export function aplicarPerfil<T extends Pick<MealSlotSpec, 'slot' | 'recetas'>>(slots: readonly T[], perfil: Pick<PerfilDeIngestas, 'porComida'>): T[] {
  return slots.map(sl => {
    const delPerfil = soloPaquetes(perfil.porComida[sl.slot]);
    if (delPerfil) return { ...sl, recetas: delPerfil };
    if (modoDeRecetas(sl.recetas) !== 'paquete') return sl;
    const { recetas: _fuera, ...resto } = sl;
    return resto as T;
  });
}

/** ¿Tiene ya las comidas tal cual las deja el perfil? */
export function perfilAplicado(slots: readonly Pick<MealSlotSpec, 'slot' | 'recetas'>[], perfil: Pick<PerfilDeIngestas, 'porComida'>): boolean {
  const limpio = (r: RecetasDeIngesta | undefined) => JSON.stringify(soloPaquetes(r) ?? null);
  return slots.every(sl => limpio(sl.recetas) === limpio(perfil.porComida[sl.slot]));
}

/** «Desayunos rápidos + Las de finde», o «Su lista»: una celda de la vista previa. */
export function celdaDePerfil(r: RecetasDeIngesta | undefined, dias: readonly WeekDay[], nombreDePaquete: (id: string) => string | undefined): string {
  const nombres = paquetesDeIngesta(r).filter(a => !a.dias || dias.some(d => a.dias!.includes(d))).map(a => nombreDePaquete(a.id) ?? 'Paquete borrado');
  return nombres.length > 0 ? nombres.join(' + ') : 'Su lista';
}

/** Id nuevo para un perfil: legible y sin colisiones. */
export function idDePerfil(nombre: string, existentes: readonly Pick<PerfilDeIngestas, 'id'>[]): string {
  const base = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'perfil';
  let id = base;
  for (let i = 2; existentes.some(p => p.id === id); i++) id = `${base}-${i}`;
  return id;
}
