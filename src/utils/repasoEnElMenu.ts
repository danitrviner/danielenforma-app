import type { DietType, Macros, MenuComplement, MenuDay, NutritionProgram, Recipe } from '../types.js';
import { normalizeStr } from './foodPrefs.js';
import { dishType } from './dishTypes.js';
import { substitutesFor } from './ingredientSubstitutions.js';
import { recomendacion, recomendacionesPara, textoDeNivel, type NivelDeRecom, type RecomId, type RecomendacionesDelAtleta } from './recomendacionesDeDani.js';
import { faseDeLaSemana, semanaDelPrograma } from './semanasNutricion.js';
import { objetivoDeFase } from './objetivoDeFase.js';
import type { ObjetivoCorporalTipo } from './verificacionObjetivo.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Lo que el repaso de platos le dice al generador de menús (12-2026)

   El repaso del alta (repasoDeRecetas.ts) deja guardadas cuatro cosas que el
   motor no leía. Aquí está la lógica pura de cada una; `menuEngine.ts` solo la
   llama.

     1. CUOTAS de las recomendaciones de Dani (`recomendaciones`): legumbre
        2-3 veces por semana → casi a diario, fruta, verdura, integral, frutos
        secos y «menos carne». El motor elegía comida a comida sin memoria de
        la semana; `SeguimientoDeCuotas` es esa memoria. Con «no», no hay
        cuota: manda el atleta.
     2. «CON CAMBIOS» (`arranque.cambios`): la receta le vale sin un
        ingrediente → sale con un sustituto de su familia o sin él.
     3. «NO EN ESTA COMIDA» (`arranque.porComida`) y «SIEMPRE COMO LO MISMO»
        (`arranque.comeSiempre`): lo primero filtra esa franja; lo segundo no
        lo puede montar el motor (es texto libre), así que AVISA al coach.
     4. DENSIDAD según la fase del Road map: en volumen, platos más densos
        (kcal por gramo); en definición, menos. En volumen la legumbre no se
        quita: baja a media ración.

   Las cuotas son PREFERENCIAS fuertes, no filtros: un plato que no cuadra de
   kcal no entra por ser de legumbre. Por eso `cumplimientoDeCuotas` cuenta lo
   que de verdad ha salido y `avisosDelRepaso` se lo dice al coach.

   El recetario no trae fibra: se trabaja por «piezas» (¿lleva este plato una
   ración de legumbre?), con los gramos de cada ingrediente cuando la receta
   los trae (8.000 de las 8.929 del índice).

   Lógica pura: sin Firestore ni React.
   ═══════════════════════════════════════════════════════════════════════════ */

// ─── Qué lleva una receta ────────────────────────────────────────────────────

/* Los nombres se comparan ya normalizados (sin tildes, en minúsculas). Medido
   contra el índice del recetario (12-2026): cada lista de «no» quita los
   derivados que llevan el nombre pero no son el alimento (harina de garbanzo,
   salsa de soja, bebida de avena, pipas de calabaza…). */
const LEGUMBRE = /lentej|garbanz|alubi|frijol|hummus|\bhabas?\b|judion|judias? (blanca|pinta|azuki|roja|negra)|edamame|legumbre/;
const NO_LEGUMBRE = /harina|salsa|bebida|yogur|brotes/;
const CARNE_ROJA = /ternera|vacuno|buey|cerdo|cordero|caballo|chorizo|bacon|beicon|panceta|salchich|morcilla|fuet|salami|costill|secreto|\blomo\b|carne|hamburguesa/;
const NO_CARNE_ROJA = /pollo|pavo|caldo|pan de|vegetal|vegan|soja|salmon|atun|merluza|bacalao|pescado|embuchado/;
const PESCADO = /salmon|atun|merluza|bacalao|lubina|dorada|sardina|caballa|boqueron|bonito|trucha|\brape\b|lenguado|pescad|gamba|langostino|mejillon|calamar|sepia|pulpo|emperador|panga|\bgallo\b|almeja|berberecho/;
const NO_PESCADO = /caldo|salsa/;
const VERDURA = /lechuga|espinaca|rucula|kale|acelga|\bcol\b|repollo|lombarda|tomate|pepino|zanahoria|apio|cebolla|puerro|pimiento|brocoli|coliflor|calabacin|berenjena|champinon|\bsetas?\b|alcachofa|esparrago|judias? verdes?|calabaza|canonigo|endibia|escarola|remolacha|nabo|rabano|guisante|verdura|menestra|pisto|ensalada|hinojo|pak choi|bimi|portobello|shiitake/;
const NO_VERDURA = /pipas|semillas|salsa|frito|concentrado|polvo|caldo|aceite|vinagre|zumo|cebollino|\bsecos?\b|deshidrat|ketchup|crema de|bebida/;
const FRUTA = /manzana|\bperas?\b|platano|mandarina|kiwi|naranja|fresa|melocoton|\buvas?\b|\bpina\b|sandia|\bmelon\b|arandano|cereza|mango|papaya|ciruela|albaricoque|\bhigos?\b|frambuesa|nectarina|\bmoras?\b|granada|pomelo|paraguayo|caqui|\bfrutas?\b/;
const NO_FRUTA = /zumo|mermelada|compota|bebida|yogur|sabor|deshidrat|\bpasas?\b|\bsec[oa]s?\b|sirope|vinagre|almibar|helado|gelatina|aroma|esencia|infusion|nectar\b/;
const INTEGRAL = /integral|centeno|espelta|avena|quinoa|salvado|multicereal|sarraceno|arroz salvaje/;
const NO_INTEGRAL = /bebida/;
const FRUTO_SECO = /\bnuez\b|nueces|almendra|anacardo|avellana|pistacho|cacahuete|pinones|semillas de|pipas de|\bchia\b|tahin|frutos secos/;
const NO_FRUTO_SECO = /moscada|bebida|aceite|harina|comino|cilantro|amapola|leche/;

/** Gramos a partir de los que un ingrediente cuenta como «una ración» de eso.
 *  Por debajo es un adorno: una cucharada de hummus no es comer legumbre. */
const MIN_G = { legumbre: 40, carne: 60, pescado: 50, verdura: 80, fruta: 80, integral: 25, frutosSecos: 10 } as const;

/** El pan, el arroz y la pasta blancos que tienen versión integral, y cómo se
 *  llama. Solo los nombres «pelados» del recetario: ni pan sin gluten, ni
 *  fideos de arroz, ni arroz basmati (que no es lo mismo en integral). */
const A_INTEGRAL: [RegExp, string][] = [
  [/^pan( blanco| de barra)?$/, 'Pan integral'],
  [/^pan de molde$/, 'Pan de molde integral'],
  [/^pan de pita$/, 'Pan de pita integral'],
  [/^pan tostado( blanco)?$/, 'Pan tostado integral'],
  [/^pan de hamburguesa$/, 'Pan de hamburguesa integral'],
  [/^arroz( blanco)?( \(en crudo\))?$/, 'Arroz integral'],
  [/^arroz( blanco)? cocido$/, 'Arroz integral cocido'],
  [/^(pasta|espaguetis?|macarrones|tallarines|fideos de trigo)( en seco| \(en crudo\))?$/, 'Pasta integral'],
];

const es = (si: RegExp, no: RegExp) => (nombre: string): boolean => { const n = normalizeStr(nombre); return si.test(n) && !no.test(n); };
/** ¿Ese ingrediente es legumbre? (lo usa el motor para no subirle la ración en volumen). */
export const esLegumbre = es(LEGUMBRE, NO_LEGUMBRE);
const esCarneRoja = es(CARNE_ROJA, NO_CARNE_ROJA);
const esPescado = es(PESCADO, NO_PESCADO);
const esVerdura = es(VERDURA, NO_VERDURA);
const esFruta = es(FRUTA, NO_FRUTA);
const esIntegral = es(INTEGRAL, NO_INTEGRAL);
const esFrutoSeco = es(FRUTO_SECO, NO_FRUTO_SECO);

/** La versión integral de ese ingrediente, o null si no la tiene. */
export function versionIntegral(nombre: string): string | null {
  const n = normalizeStr(nombre);
  return A_INTEGRAL.find(([re]) => re.test(n))?.[1] ?? null;
}

/** Gramos de un ingrediente por ración, por su posición: los del vínculo con el
 *  catálogo o la cantidad de la receta. Null si la receta no los trae (el
 *  índice solo lleva nombres en las ~900 sin vincular). */
function gramosDe(recipe: Recipe, n: number): number | null {
  const v = recipe.vinculo?.ingredientes.find(i => i.n === n);
  if (v) return v.gramos;
  const q = recipe.ingredientsText?.[n]?.quantity;
  return typeof q === 'number' && q > 0 ? q : null;
}

/** Lo que una receta aporta a las recomendaciones. */
export interface PerfilDeReceta {
  legumbre: boolean;
  /** Carne roja o procesada (el pollo y el pavo no cuentan). */
  carne: boolean;
  pescado: boolean;
  fruta: boolean;
  verdura: boolean;
  integral: boolean;
  frutosSecos: boolean;
  /** Pan, arroz o pasta blancos que se pueden servir en integral. */
  blancos: { from: string; to: string }[];
}

const perfiles = new WeakMap<Recipe, PerfilDeReceta>();

/** Qué lleva la receta, mirando sus ingredientes (y sus gramos, si los trae). */
export function perfilDeReceta(recipe: Recipe): PerfilDeReceta {
  const ya = perfiles.get(recipe);
  if (ya) return ya;
  const ings = recipe.ingredientsText ?? [];
  // Sin gramos, vale el nombre: mejor contar un plato de lentejas sin datos que no contarlo.
  const lleva = (pred: (n: string) => boolean, min: number) => ings.some((ing, n) => pred(ing.name) && (gramosDe(recipe, n) ?? min) >= min);
  // La verdura y la fruta suman entre varias (el pisto no lleva 80 g de nada).
  const suma = (pred: (n: string) => boolean, min: number) => {
    let total = 0; let sinDato = false;
    ings.forEach((ing, n) => { if (!pred(ing.name)) return; const g = gramosDe(recipe, n); if (g == null) sinDato = true; else total += g; });
    return total >= min || (sinDato && total === 0);
  };
  const tipo = dishType(recipe);
  const blancos = tipo === 'dulce' ? [] : ings.flatMap(ing => { const to = versionIntegral(ing.name); return to ? [{ from: ing.name, to }] : []; });
  const perfil: PerfilDeReceta = {
    legumbre: lleva(esLegumbre, MIN_G.legumbre) || (ings.length === 0 && tipo === 'legumbre'),
    carne: lleva(esCarneRoja, MIN_G.carne),
    pescado: lleva(esPescado, MIN_G.pescado),
    fruta: suma(esFruta, MIN_G.fruta),
    verdura: suma(esVerdura, MIN_G.verdura),
    integral: lleva(esIntegral, MIN_G.integral),
    frutosSecos: lleva(esFrutoSeco, MIN_G.frutosSecos),
    blancos,
  };
  perfiles.set(recipe, perfil);
  return perfil;
}

// ─── Cuotas ──────────────────────────────────────────────────────────────────

export interface Cuota {
  id: RecomId;
  nivel: Exclude<NivelDeRecom, 'no'>;
  /** Se cuenta por semana (legumbre, carne) o cada día (lo demás). */
  periodo: 'semana' | 'dia';
  /** Por debajo de esto no se ha cumplido. */
  minimo: number;
  /** Hasta aquí se sigue empujando. */
  ideal: number;
  /** Solo cuenta en estas franjas (verdura y «menos carne»: comida y cena). */
  franjas?: readonly number[];
}

const COMIDA_Y_CENA = [3, 5] as const;

/* Las cifras de cada nivel, en veces. Son la lectura literal de los textos de
   `RECOMENDACIONES` («2-3 veces a la semana» = mínimo 2, ideal 3):

     legumbre    empezar 2-3/semana · objetivo «casi a diario» = 5-6/semana
     carne       empezar: UNA comida o cena más a la semana de legumbre o
                 pescado en vez de carne roja (se suma a las de legumbre). No
                 hay tope de carne: Dani aún no lo ha dado.
     fruta       2 piezas al día (el «2-3» se queda en 2: la tercera se come
                 las kcal del plato)
     verdura     en la comida y en la cena
     integral    1-2 comidas al día
     frutosSecos un puñado al día */
const CIFRAS: Record<RecomId, Partial<Record<Exclude<NivelDeRecom, 'no'>, Pick<Cuota, 'periodo' | 'minimo' | 'ideal' | 'franjas'>>>> = {
  legumbre: { empezar: { periodo: 'semana', minimo: 2, ideal: 3 }, objetivo: { periodo: 'semana', minimo: 5, ideal: 6 } },
  carne: { empezar: { periodo: 'semana', minimo: 1, ideal: 1, franjas: COMIDA_Y_CENA } },
  fruta: { empezar: { periodo: 'dia', minimo: 2, ideal: 2 } },
  verdura: { empezar: { periodo: 'dia', minimo: 2, ideal: 2, franjas: COMIDA_Y_CENA } },
  integral: { empezar: { periodo: 'dia', minimo: 1, ideal: 2 } },
  frutosSecos: { empezar: { periodo: 'dia', minimo: 1, ideal: 1 } },
};

/** Las cuotas que el atleta ha aceptado. Lo que dijo que «no» (o no contestó)
 *  no genera cuota, y a quien no come carne no se le pide comer menos. */
export function cuotasDe(
  recomendaciones: RecomendacionesDelAtleta | Partial<Record<string, NivelDeRecom>> | null | undefined,
  dietType?: DietType | string,
): Cuota[] {
  if (!recomendaciones) return [];
  const elegidas = recomendaciones as Partial<Record<string, NivelDeRecom>>;
  const out: Cuota[] = [];
  for (const r of recomendacionesPara(dietType)) {
    const nivel = elegidas[r.id];
    if (!nivel || nivel === 'no') continue;
    // Un «objetivo» que la recomendación no tiene se queda en «empezar».
    const cifras = CIFRAS[r.id][nivel] ?? CIFRAS[r.id].empezar;
    if (cifras) out.push({ id: r.id, nivel: CIFRAS[r.id][nivel] ? nivel : 'empezar', ...cifras });
  }
  // «Menos carne» es UNA más sobre las de legumbre: si no, la legumbre que ya
  // pide su cuota la daría por cumplida sin cambiar nada.
  const legumbre = out.find(c => c.id === 'legumbre');
  return out.map(c => (c.id === 'carne' && legumbre ? { ...c, minimo: c.minimo + legumbre.minimo, ideal: c.ideal + legumbre.ideal } : c));
}

/** ¿Este plato cuenta para esa cuota en esa franja? */
function sirve(c: Cuota, p: PerfilDeReceta, franja: number | undefined): boolean {
  if (c.franjas && (franja == null || !c.franjas.includes(franja))) return false;
  switch (c.id) {
    case 'legumbre': return p.legumbre;
    case 'carne': return (p.legumbre || p.pescado) && !p.carne;
    case 'fruta': return p.fruta;
    case 'verdura': return p.verdura;
    // El pan blanco cuenta: se sirve integral (`cambioAIntegral`).
    case 'integral': return p.integral || p.blancos.length > 0;
    case 'frutosSecos': return p.frutosSecos;
  }
}

/** La memoria de la semana: lo que lleva cada cuota. Se muta al generar. */
export interface SeguimientoDeCuotas {
  cuotas: Cuota[];
  semana: Map<RecomId, number>;
  dia: Map<RecomId, number>;
  /** Días con dieta que quedan por generar, contando el que se está haciendo. */
  diasRestantes: number;
  /** A cuántos días sirve lo que se elige ahora: 1, o los que repiten la misma
   *  plantilla (variedad 1-2) o la misma tanda (batch cooking). */
  peso: number;
  /** Franjas que le quedan al día, contando la que se está eligiendo. */
  pendientesHoy: number[];
}

/** El seguimiento de una semana de `dias` días con dieta. Null si no hay cuotas. */
export function crearSeguimiento(
  recomendaciones: RecomendacionesDelAtleta | Partial<Record<string, NivelDeRecom>> | null | undefined,
  o: { dias: number; dietType?: DietType | string },
): SeguimientoDeCuotas | null {
  // En una semana de cinco días no se piden seis de legumbre.
  const cuotas = cuotasDe(recomendaciones, o.dietType).map(c => (c.periodo === 'semana'
    ? { ...c, minimo: Math.min(c.minimo, o.dias), ideal: Math.min(c.ideal, o.dias) } : c));
  if (cuotas.length === 0 || o.dias <= 0) return null;
  return { cuotas, semana: new Map(), dia: new Map(), diasRestantes: o.dias, peso: 1, pendientesHoy: [] };
}

/** Empieza un día: lo del día a cero. `peso` = días a los que sirve. */
export function empezarDia(seg: SeguimientoDeCuotas, peso = 1): void {
  seg.dia = new Map();
  seg.peso = Math.max(1, peso);
  seg.pendientesHoy = [];
}

/** Cierra el día: esos días ya no son oportunidades. */
export function terminarDia(seg: SeguimientoDeCuotas): void {
  seg.diasRestantes = Math.max(0, seg.diasRestantes - seg.peso);
}

/** Lo que pesa cumplir una cuota, en las mismas kcal de error que el resto de
 *  preferencias del motor: de entrada como un tipo de plato preferido largo
 *  (200); con la semana acabándose, más que repetir receta (500). */
export const BONO_CUOTA = 200;
export const BONO_CUOTA_URGENTE = 600;
/** Un plato que cumple varias a la vez no arrasa con todo lo demás. */
const BONO_CUOTAS_MAX = 800;

const llevaHoy = (seg: SeguimientoDeCuotas, id: RecomId) => seg.dia.get(id) ?? 0;

/** Cuánto ayuda este plato a las cuotas que faltan (se RESTA de su puntuación). */
export function bonoDeCuotas(seg: SeguimientoDeCuotas, perfil: PerfilDeReceta, franja: number | undefined): number {
  let bono = 0;
  for (const c of seg.cuotas) {
    if (!sirve(c, perfil, franja)) continue;
    if (c.periodo === 'dia') {
      if (llevaHoy(seg, c.id) < c.ideal) bono += BONO_CUOTA;
      continue;
    }
    // Semanal: una al día como mucho (lentejas a mediodía y garbanzos de cena, no).
    if (llevaHoy(seg, c.id) > 0) continue;
    const hecho = seg.semana.get(c.id) ?? 0;
    const falta = c.ideal - hecho;
    if (falta <= 0) continue;
    const dias = Math.max(1, seg.diasRestantes);
    // Si ya no quedan días de sobra para llegar al mínimo, es ahora o nunca.
    const urgencia = c.minimo - hecho >= dias ? 1 : Math.min(1, falta / dias);
    bono += BONO_CUOTA + (BONO_CUOTA_URGENTE - BONO_CUOTA) * urgencia;
  }
  return Math.min(bono, BONO_CUOTAS_MAX);
}

/** ¿La semana aún pide más de esa cuota? (para no castigar «otra vez legumbre»
 *  justo cuando es lo que se busca). */
export function pideMasEstaSemana(seg: SeguimientoDeCuotas | null | undefined, id: RecomId): boolean {
  const c = seg?.cuotas.find(x => x.id === id && x.periodo === 'semana');
  return !!c && (seg!.semana.get(id) ?? 0) < c.ideal;
}

/** Apunta un plato servido. `integralPorCambio`: su pan/arroz/pasta va integral. */
export function anotarReceta(seg: SeguimientoDeCuotas, perfil: PerfilDeReceta, franja: number | undefined, o: { integralPorCambio?: boolean } = {}): void {
  for (const c of seg.cuotas) {
    const cuenta = c.id === 'integral' ? (perfil.integral || !!o.integralPorCambio) : sirve(c, perfil, franja);
    if (!cuenta) continue;
    seg.dia.set(c.id, llevaHoy(seg, c.id) + 1);
    if (c.periodo === 'semana') seg.semana.set(c.id, (seg.semana.get(c.id) ?? 0) + seg.peso);
  }
}

/** Piezas de fruta y puñados de frutos secos de unos acompañamientos. */
export function aporteDeExtras(complements: readonly MenuComplement[]): { fruta: number; frutosSecos: number } {
  let fruta = 0; let frutosSecos = 0;
  for (const c of complements) {
    // «1½ plátano» es una pieza; «2 mandarinas», dos.
    if (esFruta(c.foodLabel)) fruta += Math.max(1, Math.floor(c.piezas ?? 1));
    else if (esFrutoSeco(c.foodLabel)) frutosSecos += 1;
  }
  return { fruta, frutosSecos };
}

/** Apunta la fruta y los frutos secos que van como acompañamiento. */
export function anotarExtras(seg: SeguimientoDeCuotas, complements: readonly MenuComplement[]): void {
  const a = aporteDeExtras(complements);
  for (const id of ['fruta', 'frutosSecos'] as const) {
    if (a[id] > 0 && seg.cuotas.some(c => c.id === id)) seg.dia.set(id, llevaHoy(seg, id) + a[id]);
  }
}

/** ¿Le falta fruta al día? Entonces el hueco de hidratos se tapa con fruta antes que con pan. */
export function faltaFrutaHoy(seg: SeguimientoDeCuotas | null | undefined): boolean {
  const c = seg?.cuotas.find(x => x.id === 'fruta');
  return !!c && llevaHoy(seg!, 'fruta') < c.ideal;
}

/**
 * El pan, arroz o pasta de este plato servidos en integral, si la cuota del día
 * aún lo pide y el plato no es ya integral. Es un cambio de alimento como los
 * que hace el atleta (leche → bebida de avena): equivalencia aproximada, los
 * macros no se tocan. Null si no toca o si no quiere lo integral.
 */
export function cambioAIntegral(
  seg: SeguimientoDeCuotas | null | undefined, perfil: PerfilDeReceta,
  noQuiere: readonly string[] = [],
): { from: string; to: string }[] | null {
  const c = seg?.cuotas.find(x => x.id === 'integral');
  if (!c || perfil.integral || perfil.blancos.length === 0 || llevaHoy(seg!, 'integral') >= c.ideal) return null;
  const no = noQuiere.map(normalizeStr).filter(Boolean);
  const cambios = perfil.blancos.filter(b => !no.some(x => normalizeStr(b.to).includes(x)));
  return cambios.length > 0 ? cambios : null;
}

// ─── Lo que ha salido de verdad ──────────────────────────────────────────────

export interface CumplimientoDeCuota {
  id: RecomId;
  titulo: string;
  /** Lo que eligió, con sus palabras: «2-3 veces a la semana». */
  pide: string;
  periodo: 'semana' | 'dia';
  /** Semanal: veces en la semana. Diaria: días que la cumplen. */
  hecho: number;
  /** Semanal: veces que hacen falta. Diaria: días con menú. */
  de: number;
  cumple: boolean;
  /** «Legumbre: 1 de 2 veces esta semana». */
  texto: string;
}

/**
 * Cuenta, sobre el menú ya generado (o retocado a mano), cuánto se cumple de
 * cada cuota. Es la verdad que se le enseña al coach: las cuotas empujan, no
 * obligan. Una receta que no esté en `recetasPorId` no cuenta.
 */
export function cumplimientoDeCuotas(
  days: readonly MenuDay[], recetasPorId: ReadonlyMap<string, Recipe>,
  recomendaciones: RecomendacionesDelAtleta | Partial<Record<string, NivelDeRecom>> | null | undefined,
  dietType?: DietType | string,
): CumplimientoDeCuota[] {
  const conMenu = days.filter(d => d.meals.length > 0);
  const seg = crearSeguimiento(recomendaciones, { dias: conMenu.length, dietType });
  if (!seg) return [];
  const diasQueCumplen = new Map<RecomId, number>();
  for (const dia of conMenu) {
    empezarDia(seg);
    for (const meal of dia.meals) {
      const receta = meal.recipeId ? recetasPorId.get(meal.recipeId) : undefined;
      if (receta) {
        const perfil = perfilDeReceta(receta);
        const integralPorCambio = (meal.ingredientSwaps ?? []).some(s => esIntegral(s.to) && !esIntegral(s.from));
        anotarReceta(seg, perfil, meal.slot, { integralPorCambio });
      }
      anotarExtras(seg, meal.complements ?? []);
    }
    // La verdura se pide «en la comida y en la cena»: si el día solo tiene una de las dos, vale con esa.
    for (const c of seg.cuotas) {
      if (c.periodo !== 'dia') continue;
      const tope = c.franjas ? dia.meals.filter(m => c.franjas!.includes(m.slot) && !m.soloFruta).length : Infinity;
      if (llevaHoy(seg, c.id) >= Math.min(c.minimo, tope)) diasQueCumplen.set(c.id, (diasQueCumplen.get(c.id) ?? 0) + 1);
    }
  }
  return seg.cuotas.map(c => {
    const r = recomendacion(c.id);
    const semanal = c.periodo === 'semana';
    const hecho = semanal ? seg.semana.get(c.id) ?? 0 : diasQueCumplen.get(c.id) ?? 0;
    const de = semanal ? c.minimo : conMenu.length;
    const cumple = hecho >= de;
    const texto = semanal
      ? `${r.titulo}: ${hecho} de ${de} ${c.id === 'carne' ? 'comidas o cenas de legumbre o pescado' : de === 1 ? 'vez' : 'veces'} esta semana`
      : `${r.titulo}: ${hecho} de ${de} días`;
    return { id: c.id, titulo: r.titulo, pide: textoDeNivel(r, c.nivel).toLowerCase(), periodo: c.periodo, hecho, de, cumple, texto };
  });
}

// ─── «Con cambios»: la receta sin lo que le quitaría ─────────────────────────

/** Por debajo de estos gramos, lo que quita es un adorno: se sirve sin él. */
const GRAMOS_DE_ADORNO = 30;

export interface CambiosDePlato {
  /** Ingredientes que salen cambiados por otro de su familia. */
  swaps: { from: string; to: string }[];
  /** Ingredientes que se quitan sin más. */
  sin: string[];
  /** Lo que restan del plato los que se quitan, POR RACIÓN (hay que escalarlo).
   *  Solo se sabe en recetas vinculadas al catálogo; si no, null y los macros
   *  del plato se quedan como están. */
  menos: Macros | null;
}

const contiene = (nombre: string, lista: readonly string[]) => { const n = normalizeStr(nombre); return lista.some(x => { const q = normalizeStr(x); return !!q && (n.includes(q) || q.includes(n)); }); };

/**
 * Lo que hay que hacerle a una receta que el atleta votó «Con cambios»
 * (`arranque.cambios[receta]`): lo gordo del plato (el salmón) se cambia por
 * otro de su familia que no haya dicho que no quiere; lo pequeño (los rábanos)
 * o lo que no tiene sustituto se quita. Null si no hay nada que hacer.
 */
export function cambiosDePlato(
  recipe: Recipe, quita: readonly string[] | undefined,
  gustos: { liked?: readonly string[]; disliked?: readonly string[]; allergies?: readonly string[] } = {},
): CambiosDePlato | null {
  if (!quita || quita.length === 0 || !recipe.ingredientsText?.length) return null;
  const fuera = [...quita, ...(gustos.disliked ?? []), ...(gustos.allergies ?? [])];
  const swaps: CambiosDePlato['swaps'] = [];
  const sin: string[] = [];
  const menos = { p: 0, hc: 0, g: 0, kcal: 0 };
  let seSabe = false;
  recipe.ingredientsText.forEach((ing, n) => {
    if (!quita.some(q => normalizeStr(q) === normalizeStr(ing.name))) return;
    const gramos = gramosDe(recipe, n);
    const opciones = gramos != null && gramos < GRAMOS_DE_ADORNO ? [] : substitutesFor(ing.name).filter(s => !contiene(s, fuera));
    const sustituto = opciones.find(s => contiene(s, gustos.liked ?? [])) ?? opciones[0];
    if (sustituto) { swaps.push({ from: ing.name, to: sustituto }); return; }
    sin.push(ing.name);
    const v = recipe.vinculo?.ingredientes.find(i => i.n === n);
    if (v?.porCien && v.alimentoId) {
      const f = v.gramos / 100;
      menos.p += v.porCien.p * f; menos.hc += v.porCien.hc * f; menos.g += v.porCien.g * f; menos.kcal += v.porCien.kcal * f;
      seSabe = true;
    }
  });
  if (swaps.length === 0 && sin.length === 0) return null;
  return { swaps, sin, menos: seSabe ? menos : null };
}

// ─── «No en esta comida» ─────────────────────────────────────────────────────

export type PorComida = Readonly<Record<string, { noAlimentos?: readonly string[]; noTipos?: readonly string[] }>>;

/** ¿El atleta dijo que NO quiere esta receta en esa comida (aunque en otras sí)? */
export function vetadaEnLaComida(recipe: Recipe, porComida: PorComida | undefined, franja: number | undefined): boolean {
  const v = franja != null ? porComida?.[String(franja)] : undefined;
  if (!v) return false;
  if (v.noTipos?.includes(dishType(recipe))) return true;
  const no = (v.noAlimentos ?? []).map(normalizeStr).filter(Boolean);
  return no.length > 0 && (recipe.ingredientsText ?? []).some(ing => { const n = normalizeStr(ing.name); return no.some(x => n.includes(x)); });
}

/** Lo mismo para un acompañamiento suelto (la fruta que no quiere de cena). */
export function alimentoVetadoEnLaComida(nombre: string, porComida: PorComida | undefined, franja: number | undefined): boolean {
  const no = franja != null ? porComida?.[String(franja)]?.noAlimentos : undefined;
  if (!no?.length) return false;
  const n = normalizeStr(nombre);
  return no.some(x => { const q = normalizeStr(x); return !!q && n.includes(q); });
}

// ─── Densidad según la fase ──────────────────────────────────────────────────

/** Lo que la fase del Road map le pide al menú. Mantenimiento, recomposición y
 *  salida de déficit no piden nada. */
export type FaseDeMenu = 'volumen' | 'definicion';

export function faseDeMenu(objetivo: ObjetivoCorporalTipo | null | undefined): FaseDeMenu | undefined {
  if (objetivo === 'volumen') return 'volumen';
  if (objetivo === 'deficit' || objetivo === 'deficit_acelerado') return 'definicion';
  return undefined;
}

/** La fase que rige una semana del programa (o la de `hoy` si no se dice cuál). */
export function faseDelMenu(program: NutritionProgram | null | undefined, o: { semana?: number | null; hoy?: string }): FaseDeMenu | undefined {
  if (!program?.phases?.length) return undefined;
  const semana = o.semana ?? (program.startDate && o.hoy ? semanaDelPrograma(program, o.hoy) : null);
  if (semana == null) return undefined;
  const f = faseDeLaSemana(program, semana);
  return f ? faseDeMenu(objetivoDeFase(program, f.indice)?.tipo) : undefined;
}

/** Peso mínimo para fiarse de la densidad (una receta de 20 g es un error de datos). */
const PESO_MINIMO_G = 50;

/** kcal por gramo de una ración. Null si no se sabe el peso. */
export function densidadDeReceta(recipe: Recipe, kcal: number | null | undefined): number | null {
  if (!kcal || kcal <= 0) return null;
  const peso = recipe.weight && recipe.weight > 0 ? recipe.weight
    // Todo lo que lleva, agua incluida: un caldo pesa aunque no sume kcal.
    : (recipe.vinculo?.ingredientes ?? []).reduce((s, i) => s + i.gramos, 0);
  return peso >= PESO_MINIMO_G ? kcal / peso : null;
}

/** Lo que pesa la densidad en los extremos: como un tipo de plato preferido. */
export const PESO_DENSIDAD = 150;

/**
 * Lo que la densidad de cada receta suma (+) o resta (−) a su puntuación, por
 * id. Se mide CONTRA LAS DEMÁS de esa comida (un desayuno no se compara con un
 * guiso): la más densa de la franja se lleva −150 en volumen y +150 en
 * definición, la mediana 0. Las que no traen peso, 0.
 */
export function ajustesPorDensidad(candidatas: readonly { id: string; densidad: number | null }[], fase: FaseDeMenu | undefined): Map<string, number> {
  const out = new Map<string, number>();
  if (!fase) return out;
  const conDato = candidatas.filter((c): c is { id: string; densidad: number } => c.densidad != null).sort((a, b) => a.densidad - b.densidad);
  if (conDato.length < 2) return out;
  const signo = fase === 'volumen' ? -1 : 1;
  // Las empatadas comparten puesto (el medio de su tramo).
  for (let i = 0; i < conDato.length;) {
    let j = i;
    while (j + 1 < conDato.length && conDato[j + 1].densidad === conDato[i].densidad) j++;
    const percentil = ((i + j) / 2) / (conDato.length - 1);
    for (let k = i; k <= j; k++) out.set(conDato[k].id, Math.round(signo * PESO_DENSIDAD * (2 * percentil - 1)) || 0);
    i = j + 1;
  }
  return out;
}

/** En volumen el plato de legumbre va a media ración: el plato se elige para
 *  la MITAD de lo que pide la comida y el resto lo cubren las demás. */
export const PARTE_DE_LEGUMBRE_EN_VOLUMEN = 0.5;

// ─── Avisos para el coach ────────────────────────────────────────────────────

const COMIDA_DE_FRANJA: Record<number, string> = { 1: 'Desayuno', 2: 'Media mañana', 3: 'Comida', 4: 'Merienda', 5: 'Cena' };

export interface AvisoDeComida { franja: number; comida: string; texto: string }

/**
 * Comidas en las que el atleta dijo «siempre como lo mismo» y que el coach aún
 * no ha montado a medida: el motor las ha rellenado con recetas como cualquier
 * otra, así que hay que avisar. `aMedida` dice si esa franja ya la cerró el
 * coach (recetas elegidas o solo fruta).
 */
export function comidasPorMontar<T extends { slot: number; name?: string }>(
  comeSiempre: Readonly<Record<string, string>> | undefined,
  slots: readonly T[],
  aMedida: (slot: T) => boolean = () => false,
): AvisoDeComida[] {
  const out: AvisoDeComida[] = [];
  const vistas = new Set<number>();
  for (const sl of slots) {
    const texto = comeSiempre?.[String(sl.slot)]?.trim();
    if (!texto || vistas.has(sl.slot) || aMedida(sl)) continue;
    vistas.add(sl.slot);
    out.push({ franja: sl.slot, comida: sl.name ?? COMIDA_DE_FRANJA[sl.slot] ?? `Comida ${sl.slot}`, texto });
  }
  return out;
}

/** «Desayuno: dijo que siempre come «…». Está rellena con recetas: móntala a medida.» */
export const fraseDeComidaPorMontar = (c: AvisoDeComida): string =>
  `${c.comida}: dijo que siempre come «${c.texto}». Está rellena con recetas: móntala a medida.`;

/** ¿Esa ingesta ya la montó el coach? (recetas elegidas o solo fruta). */
export const ingestaMontada = (sl: { recetas?: unknown; fruta?: string }): boolean => !!sl.recetas || sl.fruta === 'solo';

/** Todo lo que el coach tiene que saber de este menú por el repaso, en frases. */
export function avisosDelRepaso<T extends { slot: number; name?: string }>(a: {
  days: readonly MenuDay[];
  recetasPorId: ReadonlyMap<string, Recipe>;
  recomendaciones?: RecomendacionesDelAtleta | Partial<Record<string, NivelDeRecom>> | null;
  dietType?: DietType | string;
  comeSiempre?: Readonly<Record<string, string>>;
  slots?: readonly T[];
  aMedida?: (slot: T) => boolean;
}): string[] {
  const porMontar = comidasPorMontar(a.comeSiempre, a.slots ?? [], a.aMedida).map(fraseDeComidaPorMontar);
  const cuotas = cumplimientoDeCuotas(a.days, a.recetasPorId, a.recomendaciones, a.dietType)
    .filter(c => !c.cumple)
    .map(c => `${c.texto} (aceptó ${c.pide}).`);
  return [...porMontar, ...cuotas];
}
