import type { Recipe } from '../types.js';
import type { OffProducto } from './productoOff.js';
import type { AlimentoCatalogo } from './catalogoAlimentos.js';
import { ingredientMatch, normalizeStr } from './foodPrefs.js';
import { dishType, type DishType } from './dishTypes.js';
import { minutosDeReceta, MAX_MIN_SOLO_RAPIDAS } from './tiempoDeReceta.js';
import { fotoDeReceta } from './fotoDeReceta.js';
import {
  VOCABULARIO, marcasDeArranque, patronesDeArranque, resultadoDeArranque,
  type AccionDePatron, type ArranqueGuardado, type PatronDeArranque, type RespuestaDeArranque,
} from './arranqueDeGustos.js';
import { nuevoCapricho, type CaprichoDelAtleta } from './caprichos.js';
import { RECOMENDACIONES, recomendacion, resumenDeRecomendaciones, type NivelDeRecom, type RecomId, type RecomendacionesDelAtleta } from './recomendacionesDeDani.js';

/* ═══════════════════════════════════════════════════════════════════════════
   El repaso de recetas del alta (12-2026, Dani)

   Dani: «cuando terminen de rellenar los alimentos que les gustan, que les
   salga el filtrado de recetas de manera obligatoria… segmentado en las
   comidas que haya seleccionado: para desayunar esto, para comer esto, para
   cenar esto… y que sirva para tener una visión mucho más profunda de las
   recetas que quieren y, sobre todo, de las que no».

   Es el arranque de gustos (arranqueDeGustos.ts) llevado al alta y crecido:

     · Hasta 80 platos, repartidos entre LAS COMIDAS QUE HACE, más una tanda
       corta de dulces. La muestra va pensada como test: cada tipo de plato
       sale varias veces en cada comida, para poder leer patrones por comida.
     · Se contesta una a una con cuatro botones: «No», «Con cambios» (me vale,
       pero sin…), «Vale» y «Siempre». Lo que quita en «Con cambios» también
       es dato.
     · Al acabar cada comida se le preguntan los patrones de ESA comida.
     · Si rechaza muchas seguidas, se para y se le pregunta el porqué: con
       8.900 recetas, sesenta «no» sueltos no arreglan su menú; el motivo sí.
     · Una comida con muy pocos platos aceptados avisa antes de seguir.

   El recetario tiene miles de recetas por comida: 80 respuestas no son un
   censo, valen por lo que dejan generalizar (alimentos, tipos de plato,
   tiempo). Por eso casi todo aquí va de sacar el porqué.

   Lógica pura: sin Firestore ni React. La pantalla es
   components/nutrition/repaso/RepasoDeRecetas.tsx.
   ═══════════════════════════════════════════════════════════════════════════ */

const mismo = (a: string, b: string) => { const x = normalizeStr(a); const y = normalizeStr(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };

/* ── Las tandas ────────────────────────────────────────────────────────────── */

export interface TandaDelRepaso {
  id: string;
  /** Franja 1–5; null en la tanda de dulces, que no es una comida. */
  slot: number | null;
  titulo: string;
  una: string;
  pregunta: string;
  /** Cuántos platos se enseñan. */
  n: number;
}

const DE_FRANJA: Record<number, { id: string; titulo: string; una: string; pregunta: string; peso: number }> = {
  1: { id: 'desayuno', titulo: 'Desayunos', una: 'Desayuno', pregunta: '¿Te lo desayunarías?', peso: 3.5 },
  2: { id: 'media', titulo: 'Media mañana', una: 'Media mañana', pregunta: '¿Te lo tomarías a media mañana?', peso: 2.5 },
  3: { id: 'comida', titulo: 'Comidas', una: 'Comida', pregunta: '¿Te lo comerías a mediodía?', peso: 5 },
  4: { id: 'merienda', titulo: 'Meriendas', una: 'Merienda', pregunta: '¿Te lo merendarías?', peso: 2.5 },
  5: { id: 'cena', titulo: 'Cenas', una: 'Cena', pregunta: '¿Te lo cenarías?', peso: 5 },
};

export const TOTAL_DEL_REPASO = 80;
export const DULCES_DEL_REPASO = 8;
export const MAX_POR_COMIDA = 24;
export const TANDA_DE_DULCES = 'dulce';
/** Sin comidas marcadas (alta antigua), las tres de siempre. */
const FRANJAS_POR_DEFECTO = [1, 3, 5];

/** Las tandas de un atleta según las comidas que hace. Las comidas principales
 *  pesan el doble que los tentempiés; nunca más de `MAX_POR_COMIDA` de una. */
export function tandasDelRepaso(franjas: readonly number[], total = TOTAL_DEL_REPASO): TandaDelRepaso[] {
  const validas = [...new Set(franjas.filter(f => DE_FRANJA[f]))].sort((a, b) => a - b);
  const suyas = validas.length > 0 ? validas : FRANJAS_POR_DEFECTO;
  const dulces = Math.min(DULCES_DEL_REPASO, Math.max(0, total));
  const resto = Math.max(0, total - dulces);
  const suma = suyas.reduce((s, f) => s + DE_FRANJA[f].peso, 0);
  const exacto = suyas.map(f => Math.min(MAX_POR_COMIDA, (resto * DE_FRANJA[f].peso) / suma));
  const n = exacto.map(Math.floor);
  // Lo que se pierde al redondear, a las que más decimal tenían (sin pasar el tope).
  let sobran = Math.round(exacto.reduce((s, x) => s + x, 0)) - n.reduce((s, x) => s + x, 0);
  for (const i of exacto.map((x, k) => ({ k, d: x - Math.floor(x) })).sort((a, b) => b.d - a.d).map(x => x.k)) {
    if (sobran <= 0) break;
    if (n[i] < MAX_POR_COMIDA) { n[i] += 1; sobran -= 1; }
  }
  const out: TandaDelRepaso[] = suyas.map((f, i) => {
    const d = DE_FRANJA[f];
    return { id: d.id, slot: f, titulo: d.titulo, una: d.una, pregunta: d.pregunta, n: n[i] };
  });
  if (dulces > 0) out.push({ id: TANDA_DE_DULCES, slot: null, titulo: 'Dulces', una: 'Dulce', pregunta: '¿Te apetecería de vez en cuando?', n: dulces });
  return out.filter(t => t.n > 0);
}

/** El recetario de cada tanda. `porFranja[0]` es la franja 1 (desayuno)… y
 *  `pasa` son los filtros duros del atleta. Los dulces salen de todas las franjas. */
export function poolsDelRepaso(
  tandas: readonly Pick<TandaDelRepaso, 'id' | 'slot'>[],
  porFranja: readonly (readonly Recipe[])[],
  pasa: (r: Recipe) => boolean,
): Record<string, Recipe[]> {
  const out: Record<string, Recipe[]> = {};
  for (const t of tandas) {
    const vistos = new Set<string>();
    const origen = t.slot != null ? (porFranja[t.slot - 1] ?? []) : porFranja.flat().filter(r => dishType(r) === 'dulce');
    out[t.id] = origen.filter(r => pasa(r) && (vistos.has(r.id) ? false : (vistos.add(r.id), true)));
  }
  return out;
}

/** ¿No ha cargado ningún plato? (recetario sin conexión). */
export function sinPlatos(pools: Readonly<Record<string, readonly unknown[]>>): boolean {
  return Object.values(pools).every(p => p.length === 0);
}

/* ── Elegir los platos ─────────────────────────────────────────────────────── */

export interface PrefsDelRepaso {
  liked: readonly string[];
  disliked: readonly string[];
  excludedDishTypes?: readonly string[];
  dislikedRecipeIds?: readonly string[];
  /** «Son muy elaboradas»: solo platos de hasta estos minutos. */
  maxMinutos?: number;
  /** «Prefiero platos sencillos»: pocos ingredientes. */
  sencillas?: boolean;
}

export interface PlatoDelRepaso {
  recipe: Recipe;
  tanda: string;
  /** Alimentos de los que le gustan que lleva este plato. */
  gustos: string[];
}

/** Como mucho, platos del mismo tipo en una comida: los justos para leer un patrón. */
export const MAX_DEL_MISMO_TIPO = 3;
/** «Sencilla»: hasta estos ingredientes. */
export const INGREDIENTES_DE_SENCILLA = 5;

const esSencilla = (r: Recipe) => (r.ingredientsText ?? []).length > 0 && (r.ingredientsText ?? []).length <= INGREDIENTES_DE_SENCILLA;
const esRapida = (r: Recipe, max: number) => { const m = minutosDeReceta(r); return m != null && m <= max; };

/**
 * Los platos de una tanda. `pool` ya viene con los filtros duros del atleta
 * (alergias, salud, tipo de dieta, tiempo de cocina y lo que el coach le
 * esconde). Aquí se quita lo que lleva algo que no quiere y se reparte como un
 * test: por rondas, un plato de cada tipo, alternando uno con algo que le gusta
 * y uno para descubrir, hasta `MAX_DEL_MISMO_TIPO` de cada tipo.
 */
export function elegirPlatos(
  tanda: Pick<TandaDelRepaso, 'id' | 'n'>,
  pool: readonly Recipe[],
  prefs: PrefsDelRepaso,
  opciones: { cuantos?: number; yaVistas?: ReadonlySet<string>; azar?: () => number } = {},
): PlatoDelRepaso[] {
  const cuantos = opciones.cuantos ?? tanda.n;
  if (cuantos <= 0) return [];
  const vistas = new Set(opciones.yaVistas ?? []);
  const fuera = new Set(prefs.dislikedRecipeIds ?? []);
  const tiposFuera = new Set(prefs.excludedDishTypes ?? []);
  const azar = opciones.azar;
  const unicas = new Set<string>();

  const aptas = pool
    .filter(r => (unicas.has(r.id) ? false : (unicas.add(r.id), true)))
    .filter(r => !vistas.has(r.id) && !fuera.has(r.id) && !tiposFuera.has(dishType(r)))
    .filter(r => !prefs.disliked.some(f => ingredientMatch(r, f)))
    .map(recipe => ({ recipe, tipo: dishType(recipe), gustos: prefs.liked.filter(f => ingredientMatch(recipe, f)), orden: azar ? azar() : 0 }))
    // Con foto primero (la tarjeta es la foto); después, el azar o el nombre.
    .sort((a, b) => Number(!!fotoDeReceta(b.recipe)) - Number(!!fotoDeReceta(a.recipe)) || a.orden - b.orden || a.recipe.name.localeCompare(b.recipe.name, 'es'));

  // Lo que pidió al parar («rápidas», «sencillas») va delante; si no llega para
  // llenar la tanda, se completa con lo demás en vez de dejarla corta.
  const pedido = (c: (typeof aptas)[number]) =>
    (prefs.maxMinutos == null || esRapida(c.recipe, prefs.maxMinutos)) && (!prefs.sencillas || esSencilla(c.recipe));
  const filtra = prefs.maxMinutos != null || !!prefs.sencillas;

  const elegidas: typeof aptas = [];
  const cogidas = new Set<string>();
  const porTipo = new Map<DishType, number>();
  const coger = (c: (typeof aptas)[number]) => {
    elegidas.push(c);
    cogidas.add(c.recipe.id);
    porTipo.set(c.tipo, (porTipo.get(c.tipo) ?? 0) + 1);
  };

  const llenar = (candidatas: typeof aptas) => {
    const tipos = [...new Set(candidatas.map(c => c.tipo))];
    for (let ronda = 0; ronda < MAX_DEL_MISMO_TIPO && elegidas.length < cuantos; ronda++) {
      // Rondas pares: mejor uno con algo que le gusta; impares: uno para descubrir.
      const conGusto = ronda % 2 === 0;
      for (const tipo of tipos) {
        if (elegidas.length >= cuantos) break;
        if ((porTipo.get(tipo) ?? 0) > ronda) continue;
        const libres = candidatas.filter(c => c.tipo === tipo && !cogidas.has(c.recipe.id));
        const c = libres.find(x => (x.gustos.length > 0) === conGusto) ?? libres[0];
        if (c) coger(c);
      }
    }
    // Si los tipos no dan para tanto (los dulces son todos «dulce»), lo que quede.
    for (const c of candidatas) {
      if (elegidas.length >= cuantos) break;
      if (!cogidas.has(c.recipe.id)) coger(c);
    }
  };

  if (filtra) llenar(aptas.filter(pedido));
  if (elegidas.length < cuantos) llenar(aptas);
  return elegidas.map(c => ({ recipe: c.recipe, tanda: tanda.id, gustos: c.gustos }));
}

/** La cola entera del repaso: los platos de todas las tandas, en orden. */
export function colaDelRepaso(
  tandas: readonly TandaDelRepaso[],
  pools: Readonly<Record<string, readonly Recipe[]>>,
  prefs: PrefsDelRepaso,
  opciones: { azar?: () => number } = {},
): PlatoDelRepaso[] {
  const vistas = new Set<string>();
  const out: PlatoDelRepaso[] = [];
  for (const t of tandas) {
    const platos = elegirPlatos(t, pools[t.id] ?? [], prefs, { yaVistas: vistas, azar: opciones.azar });
    for (const p of platos) vistas.add(p.recipe.id);
    out.push(...platos);
  }
  return out;
}

/** Tras «rechaza muchas»: vuelve a elegir lo que queda por ver (de una tanda o
 *  de todas) con lo que acaba de contar. Lo ya contestado no se toca. */
export function rehacerPendientes(
  cola: readonly PlatoDelRepaso[],
  contestadas: number,
  tandas: readonly TandaDelRepaso[],
  pools: Readonly<Record<string, readonly Recipe[]>>,
  prefs: PrefsDelRepaso,
  opciones: { soloTanda?: string; azar?: () => number } = {},
): PlatoDelRepaso[] {
  const hechas = cola.slice(0, contestadas);
  const pendientes = cola.slice(contestadas);
  const seRehace = (t: string) => !opciones.soloTanda || opciones.soloTanda === t;
  const vistas = new Set([...hechas, ...pendientes.filter(p => !seRehace(p.tanda))].map(p => p.recipe.id));
  const out = [...hechas];
  for (const t of tandas) {
    const suyas = pendientes.filter(p => p.tanda === t.id);
    if (suyas.length === 0) continue;
    if (!seRehace(t.id)) { out.push(...suyas); continue; }
    const nuevas = elegirPlatos(t, pools[t.id] ?? [], prefs, { cuantos: suyas.length, yaVistas: vistas, azar: opciones.azar });
    for (const p of nuevas) vistas.add(p.recipe.id);
    out.push(...nuevas);
  }
  return out;
}

/** «Ver 10 más» de una comida: entran justo donde va el atleta. */
export function masPlatos(
  cola: readonly PlatoDelRepaso[],
  contestadas: number,
  tanda: Pick<TandaDelRepaso, 'id' | 'n'>,
  pool: readonly Recipe[],
  prefs: PrefsDelRepaso,
  opciones: { cuantos?: number; azar?: () => number } = {},
): PlatoDelRepaso[] {
  const nuevas = elegirPlatos(tanda, pool, prefs, { cuantos: opciones.cuantos ?? MAS_PLATOS, yaVistas: new Set(cola.map(p => p.recipe.id)), azar: opciones.azar });
  return [...cola.slice(0, contestadas), ...nuevas, ...cola.slice(contestadas)];
}
export const MAS_PLATOS = 10;

/** «En esta comida siempre como lo mismo»: lo que quedaba de esa comida sobra. */
export function sinPendientesDe(cola: readonly PlatoDelRepaso[], contestadas: number, tanda: string): PlatoDelRepaso[] {
  return [...cola.slice(0, contestadas), ...cola.slice(contestadas).filter(p => p.tanda !== tanda)];
}

/* ── Las respuestas ────────────────────────────────────────────────────────── */

export type Voto = 'no' | 'cambios' | 'vale' | 'siempre';

export interface RespuestaDelRepaso {
  recipeId: string;
  tanda: string;
  voto: Voto;
  /** «Con cambios»: los ingredientes que le quitaría. */
  quita?: string[];
}

export const leVale = (r: Pick<RespuestaDelRepaso, 'voto'>) => r.voto !== 'no';

/** La respuesta como la entiende el arranque: «Con cambios» es un «vale». */
export function comoArranque(r: RespuestaDelRepaso): RespuestaDeArranque {
  return { recipeId: r.recipeId, gusta: leVale(r), ...(r.voto === 'siempre' ? { siempre: true } : {}) };
}

/** Ingredientes sin los que una receta sigue siendo la misma: no se ofrecen en «Con cambios». */
const DE_FONDO = ['sal', 'agua', 'pimienta', 'aceite de oliva', 'aceite', 'ajo en polvo', 'vinagre'];
export const MAX_INGREDIENTES_A_ELEGIR = 8;

/** Los ingredientes de una receta para «¿qué le quitarías?»: sin repetidos ni
 *  los de fondo (sal, agua…), salvo que no quede otra cosa. */
export function ingredientesDe(recipe: Pick<Recipe, 'ingredientsText'>): string[] {
  const vistos = new Set<string>();
  const todos = (recipe.ingredientsText ?? [])
    .map(i => i.name.trim())
    .filter(nombre => { const n = normalizeStr(nombre); if (!n || vistos.has(n)) return false; vistos.add(n); return true; });
  const conChicha = todos.filter(nombre => !DE_FONDO.includes(normalizeStr(nombre)));
  return (conChicha.length > 0 ? conChicha : todos).slice(0, MAX_INGREDIENTES_A_ELEGIR);
}

/** El alimento o la familia a la que pertenece un ingrediente tal como viene en
 *  la receta: «Lomos de salmón fresco» → Pescado azul (salmón…). Si no está en
 *  el vocabulario, el propio nombre. */
export function familiaDe(ingrediente: string): { nombre: string; alimentos: string[] } {
  const n = normalizeStr(ingrediente);
  // Primero lo fino (pescado azul) y luego lo general (pescado).
  const voc = [...VOCABULARIO].sort((a, b) => Number(!!b.dentroDe) - Number(!!a.dentroDe))
    .find(v => v.alimentos.some(a => n.includes(normalizeStr(a))));
  if (!voc) return { nombre: ingrediente.trim(), alimentos: [ingrediente.trim()] };
  // De la familia, solo el alimento que de verdad ha quitado: quitar salmón no es quitar el atún.
  const suyo = voc.alimentos.filter(a => n.includes(normalizeStr(a)));
  return { nombre: suyo[0].charAt(0).toUpperCase() + suyo[0].slice(1), alimentos: suyo };
}

export interface AlimentoSenalado { nombre: string; alimentos: string[]; veces: number }

/** Lo que ha quitado en «Con cambios» en dos platos o más: se le pregunta si lo
 *  quita del todo. */
export function quitadosRepetidos(respuestas: readonly RespuestaDelRepaso[], ya: { disliked: readonly string[] }, minimo = 2): AlimentoSenalado[] {
  const cuenta = new Map<string, AlimentoSenalado>();
  for (const r of respuestas) {
    const enEste = new Set<string>();
    for (const ing of r.quita ?? []) {
      const f = familiaDe(ing);
      const clave = normalizeStr(f.nombre);
      if (enEste.has(clave)) continue;
      enEste.add(clave);
      const antes = cuenta.get(clave);
      cuenta.set(clave, antes ? { ...antes, veces: antes.veces + 1 } : { ...f, veces: 1 });
    }
  }
  const yaNo = ya.disliked.map(normalizeStr);
  return [...cuenta.values()]
    .filter(a => a.veces >= minimo && !a.alimentos.every(x => yaNo.some(d => normalizeStr(x).includes(d) || d.includes(normalizeStr(x)))))
    .sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre, 'es'));
}

/* ── Cuando rechaza muchas ─────────────────────────────────────────────────── */

export const VENTANA_DE_RECHAZO = 8;
export const RECHAZOS_PARA_PARAR = 6;

/** ¿Toca parar y preguntar? Seis «no» en las últimas ocho de esta comida,
 *  contando solo desde la última vez que se paró. */
export function debeParar(deLaTanda: readonly RespuestaDelRepaso[], desde = 0): boolean {
  const recientes = deLaTanda.slice(desde).slice(-VENTANA_DE_RECHAZO);
  return recientes.filter(r => r.voto === 'no').length >= RECHAZOS_PARA_PARAR;
}

export type MotivoDeRechazo = 'ingredientes' | 'elaboradas' | 'sencillos' | 'lomismo' | 'cambiaria';

export const MOTIVOS_DE_RECHAZO: { id: MotivoDeRechazo; icono: string; titulo: string; hace: string }[] = [
  { id: 'ingredientes', icono: 'thumb_down', titulo: 'Llevan cosas que no me gustan', hace: 'Te pregunto cuáles y quito esos platos de golpe.' },
  { id: 'elaboradas', icono: 'schedule', titulo: 'Son muy elaboradas', hace: `Te enseño solo platos de menos de ${MAX_MIN_SOLO_RAPIDAS} minutos.` },
  { id: 'sencillos', icono: 'rice_bowl', titulo: 'Prefiero platos sencillos, de los de siempre', hace: 'Cambio a platos con pocos ingredientes.' },
  { id: 'lomismo', icono: 'repeat', titulo: 'En esta comida siempre como lo mismo', hace: 'Me lo escribes y tu entrenador te la monta a medida.' },
  { id: 'cambiaria', icono: 'swap_horiz', titulo: 'Me gustan, pero les cambiaría algo', hace: 'Entonces toca «Con cambios» y dime qué le quitarías.' },
];

export const MAX_ALIMENTOS_REPETIDOS = 6;

/** Los alimentos que se repiten en lo que ha rechazado y NO en lo que le vale:
 *  lo que seguramente explica los «no». */
export function alimentosRepetidos(
  rechazadas: readonly Recipe[],
  aceptadas: readonly Recipe[],
  ya: { disliked: readonly string[]; liked?: readonly string[] },
): AlimentoSenalado[] {
  const yaNo = ya.disliked.map(normalizeStr);
  // Lo que dijo que le gusta no explica sus «no»: que coincida es casualidad.
  const leGusta = (alimentos: readonly string[]) => (ya.liked ?? []).some(l => alimentos.some(a => mismo(l, a)));
  const lleva = (r: Recipe, alimentos: readonly string[]) => alimentos.some(a => ingredientMatch(r, a));
  const out: (AlimentoSenalado & { dentroDe?: string })[] = [];
  for (const voc of VOCABULARIO) {
    if (voc.alimentos.every(a => yaNo.some(d => normalizeStr(a).includes(d) || d.includes(normalizeStr(a))))) continue;
    if (leGusta(voc.alimentos)) continue;
    const veces = rechazadas.filter(r => lleva(r, voc.alimentos)).length;
    if (veces < 2 || veces <= aceptadas.filter(r => lleva(r, voc.alimentos)).length) continue;
    out.push({ nombre: voc.nombre, alimentos: voc.alimentos, veces, dentroDe: voc.dentroDe });
  }
  // Si el grupo general explica lo mismo que el fino, se queda el fino (quita menos).
  const sobra = new Set(out.filter(a => a.dentroDe).map(a => {
    const padre = out.find(p => p.nombre === a.dentroDe);
    return padre && padre.veces === a.veces ? padre.nombre : '';
  }));
  return out
    .filter(a => !sobra.has(a.nombre))
    .sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, MAX_ALIMENTOS_REPETIDOS)
    .map(({ dentroDe: _d, ...a }) => { void _d; return a; });
}

/** Cuántos platos del recetario se van al quitar unos alimentos. */
export function platosQueQuita(pools: Readonly<Record<string, readonly Recipe[]>>, alimentos: readonly string[]): number {
  if (alimentos.length === 0) return 0;
  const ids = new Set<string>();
  for (const pool of Object.values(pools)) for (const r of pool) if (alimentos.some(a => ingredientMatch(r, a))) ids.add(r.id);
  return ids.size;
}

/** Con menos de estos platos aceptados, una comida se repite demasiado. */
export const MIN_ACEPTADAS_POR_COMIDA = 5;

export function aceptadasEn(respuestas: readonly RespuestaDelRepaso[], tanda: string): number {
  return respuestas.filter(r => r.tanda === tanda && leVale(r)).length;
}

/* ── Los patrones de una comida ────────────────────────────────────────────── */

/** En una comida cada tipo sale dos o tres veces: basta con tres para preguntar. */
export const MIN_APARICIONES_POR_COMIDA = 3;
export const MAX_PREGUNTAS_POR_COMIDA = 2;

export function patronesDeTanda(
  platos: readonly PlatoDelRepaso[],
  respuestas: readonly RespuestaDelRepaso[],
  tanda: string,
  ya: { liked: readonly string[]; preferredDishTypes?: readonly string[]; quiereRapidas?: boolean },
): PatronDeArranque[] {
  const suyas = respuestas.filter(r => r.tanda === tanda);
  const ids = new Set(suyas.map(r => r.recipeId));
  return patronesDeArranque(
    platos.filter(p => p.tanda === tanda && ids.has(p.recipe.id)), suyas.map(comoArranque), ya,
    { minApariciones: MIN_APARICIONES_POR_COMIDA, maxPreguntas: MAX_PREGUNTAS_POR_COMIDA },
  );
}

/** La recomendación de Dani que toca cuando rechaza un patrón, si hay alguna. */
export function recomendacionDePatron(p: Pick<PatronDeArranque, 'sentido' | 'tipo' | 'tipoDePlato' | 'alimentos'>): RecomId | null {
  if (p.sentido !== 'no') return null;
  if (p.tipo === 'plato') return p.tipoDePlato === 'legumbre' ? 'legumbre' : p.tipoDePlato === 'ensalada' ? 'verdura' : null;
  if (p.tipo !== 'alimento' || !p.alimentos) return null;
  const suyos = p.alimentos.map(normalizeStr);
  const rec = RECOMENDACIONES.find(r => r.id !== 'carne' && r.alimentos.some(a => suyos.includes(normalizeStr(a))));
  return rec?.id ?? null;
}

export const FORMAS_DE_EMPEZAR = 3;

/** «Tres formas de empezar»: platos con ese alimento que no ha rechazado, de
 *  tipos distintos y, si puede ser, con foto y rápidos. */
export function formasDeEmpezar(
  pool: readonly Recipe[],
  de: { alimentos?: readonly string[]; tipoDePlato?: string },
  rechazadas: ReadonlySet<string>,
  noGustan: readonly string[],
  cuantas = FORMAS_DE_EMPEZAR,
): Recipe[] {
  const esDeEsto = (r: Recipe) => (de.alimentos?.some(a => ingredientMatch(r, a)) ?? false) || (!!de.tipoDePlato && dishType(r) === de.tipoDePlato);
  const propios = (de.alimentos ?? []).map(normalizeStr);
  // Lo que no quiere por otra cosa sigue fuera; el propio alimento, claro, no cuenta.
  const otrosNo = noGustan.filter(f => !propios.some(a => normalizeStr(f).includes(a) || a.includes(normalizeStr(f))));
  const candidatas = pool
    .filter(r => esDeEsto(r) && !rechazadas.has(r.id) && !otrosNo.some(f => ingredientMatch(r, f)))
    .sort((a, b) => Number(!!fotoDeReceta(b)) - Number(!!fotoDeReceta(a)) || (minutosDeReceta(a) ?? 99) - (minutosDeReceta(b) ?? 99) || a.name.localeCompare(b.name, 'es'));
  const out: Recipe[] = [];
  const tipos = new Set<string>();
  const formas = new Set<string>();
  // Dentro de «legumbre» todas son del mismo tipo: se varía por la primera palabra del plato.
  const forma = (r: Recipe) => normalizeStr(r.name).split(' ')[0];
  for (const r of candidatas) {
    if (out.length >= cuantas) break;
    if (tipos.has(dishType(r)) && formas.has(forma(r))) continue;
    if (formas.has(forma(r))) continue;
    tipos.add(dishType(r)); formas.add(forma(r)); out.push(r);
  }
  for (const r of candidatas) { if (out.length >= cuantas) break; if (!out.includes(r)) out.push(r); }
  return out;
}

/* ── Caprichos ─────────────────────────────────────────────────────────────── */

/** Un producto escaneado, como capricho de su lista (con sus kcal por ración). */
export function caprichoDeProducto(p: OffProducto, gramos: number, hoy: string, azar?: () => number): CaprichoDelAtleta | null {
  const alimento: AlimentoCatalogo = {
    id: `off-${p.c}`, nombre: p.n, estado: 'listo',
    porCien: { kcal: p.k, p: p.p, hc: p.h, g: p.g },
    ...(gramos > 0 ? { unidad: { nombre: 'ración', gramos: Math.round(gramos) } } : {}),
  };
  return nuevoCapricho({ nombre: [p.n, p.b].filter(Boolean).join(' · '), alimento }, hoy, azar);
}

/* ── El resultado ──────────────────────────────────────────────────────────── */

export type GustoDeFruta = 'gusta' | 'no';
/** Además de lo del arranque: «no en esta comida» (en otras sí). */
export type AccionDelRepaso = AccionDePatron | 'noEnEstaComida';

/** Una pregunta hecha al acabar una comida. `clave` = tanda + patrón. */
export interface PreguntaDelRepaso { clave: string; tanda: string; slot: number | null; patron: PatronDeArranque }

/** Todo lo que el atleta ha ido dejando en el repaso. */
export interface DatosDelRepaso {
  respuestas: readonly RespuestaDelRepaso[];
  preguntas: readonly PreguntaDelRepaso[];
  decisiones: Readonly<Record<string, AccionDelRepaso>>;
  /** Alimentos que marcó «no quiero» al parar o al repetir un cambio. */
  noQuiero: readonly string[];
  motivos: readonly MotivoDeRechazo[];
  /** Franja → lo que come siempre en esa comida. */
  comeSiempre: Readonly<Record<string, string>>;
  fruta: Readonly<Record<string, GustoDeFruta>>;
  /** Las frutas que se le enseñaron: la que deja sin marcar pierde la marca que tuviera. */
  frutasVistas?: readonly string[];
  caprichos: readonly CaprichoDelAtleta[];
  recomendaciones: RecomendacionesDelAtleta;
  /** Las recomendaciones que rechazó por el camino (al parar o en la nota de Dani). */
  rechazadas?: readonly RecomId[];
  /** Recetas de «las pruebo así»: pista suave a favor. */
  probar: readonly string[];
}

export interface ActualDelAtleta {
  recipeIds?: readonly string[];
  dislikedIds?: readonly string[];
  arranque?: ArranqueGuardado;
  likedFoods: readonly string[];
  dislikedFoods: readonly string[];
  preferredDishTypes?: readonly string[];
  excludedDishTypes?: readonly string[];
  quiereRapidas?: boolean;
}

export interface ResultadoDelRepaso {
  recipeIds: string[];
  dislikedIds: string[];
  arranque: ArranqueGuardado;
  likedFoods: string[];
  dislikedFoods: string[];
  preferredDishTypes: string[];
  excludedDishTypes: string[];
  quiereRapidas?: boolean;
  caprichos: CaprichoDelAtleta[];
  recomendaciones: Record<string, NivelDeRecom>;
}

const unicos = (xs: Iterable<string>) => [...new Set(xs)];
const MAX_LARGO_COME_SIEMPRE = 400;

/** Junta todo lo del repaso con lo que el atleta ya tenía guardado. */
export function resultadoDelRepaso(d: DatosDelRepaso, actual: ActualDelAtleta, hoy: string): ResultadoDelRepaso {
  // Manda lo último que dice: si en «Dani te recomienda» vuelve a activar algo
  // que había rechazado por el camino, ese rechazo se deshace.
  const reactivadas = (d.rechazadas ?? []).filter(id => { const n = d.recomendaciones[id]; return n === 'empezar' || n === 'objetivo'; });
  const esDeReactivada = (p: PatronDeArranque) => { const id = recomendacionDePatron(p); return !!id && reactivadas.includes(id); };
  const patronDe = new Map(d.preguntas.map(q => [q.clave, q.patron]));
  // Lo que ya sabe hacer el arranque: pistas suaves y patrones confirmados.
  const globales: Record<string, AccionDePatron> = {};
  for (const [clave, accion] of Object.entries(d.decisiones)) {
    if (accion === 'noEnEstaComida') continue;
    const p = patronDe.get(clave);
    globales[clave] = p && (accion === 'noQuiero' || accion === 'tipoExcluido') && esDeReactivada(p) ? 'nada' : accion;
  }
  const base = resultadoDeArranque(
    d.respuestas.map(comoArranque),
    d.preguntas.map(q => ({ ...q.patron, id: q.clave })),
    globales,
    {
      arranque: actual.arranque, likedFoods: actual.likedFoods, dislikedFoods: actual.dislikedFoods,
      preferredDishTypes: actual.preferredDishTypes, excludedDishTypes: actual.excludedDishTypes, quiereRapidas: actual.quiereRapidas,
    },
    hoy,
  );
  const marcas = marcasDeArranque(d.respuestas.map(comoArranque), { recipeIds: actual.recipeIds, dislikedIds: actual.dislikedIds });

  // Alimentos: lo que marcó al parar, y la fruta.
  let liked = base.likedFoods;
  let disliked = base.dislikedFoods;
  const vuelve = (a: string) => reactivadas.some(id => recomendacion(id).alimentos.some(x => mismo(x, a)));
  const quitar = [...d.noQuiero.filter(a => !vuelve(a)), ...Object.entries(d.fruta).filter(([, g]) => g === 'no').map(([f]) => f)];
  for (const a of quitar) {
    liked = liked.filter(l => !mismo(l, a));
    if (!disliked.some(x => normalizeStr(x) === normalizeStr(a))) disliked = [...disliked, a];
  }
  for (const f of d.frutasVistas ?? []) {
    if (d.fruta[f]) continue;
    liked = liked.filter(l => normalizeStr(l) !== normalizeStr(f));
    disliked = disliked.filter(x => normalizeStr(x) !== normalizeStr(f));
  }
  for (const [f, g] of Object.entries(d.fruta)) {
    if (g !== 'gusta') continue;
    disliked = disliked.filter(x => normalizeStr(x) !== normalizeStr(f));
    if (!liked.some(l => normalizeStr(l) === normalizeStr(f))) liked = [...liked, f];
  }

  // Lo que no quiere solo en una comida.
  const porComida: NonNullable<ArranqueGuardado['porComida']> = { ...(actual.arranque?.porComida ?? {}) };
  for (const q of d.preguntas) {
    if (d.decisiones[q.clave] !== 'noEnEstaComida' || q.slot == null) continue;
    const antes = porComida[String(q.slot)] ?? {};
    porComida[String(q.slot)] = q.patron.tipoDePlato
      ? { ...antes, noTipos: unicos([...(antes.noTipos ?? []), q.patron.tipoDePlato]) }
      : { ...antes, noAlimentos: unicos([...(antes.noAlimentos ?? []), ...(q.patron.alimentos ?? [])]) };
  }

  const contestadas = new Set(d.respuestas.map(r => r.recipeId));
  const cambios: Record<string, string[]> = Object.fromEntries(Object.entries(actual.arranque?.cambios ?? {}).filter(([id]) => !contestadas.has(id)));
  for (const r of d.respuestas) if (r.voto === 'cambios' && r.quita && r.quita.length > 0) cambios[r.recipeId] = [...r.quita];

  const comeSiempre: Record<string, string> = { ...(actual.arranque?.comeSiempre ?? {}) };
  for (const [slot, texto] of Object.entries(d.comeSiempre)) {
    const limpio = texto.trim().replace(/\s+/g, ' ').slice(0, MAX_LARGO_COME_SIEMPRE);
    if (limpio) comeSiempre[slot] = limpio; else delete comeSiempre[slot];
  }

  // «Las pruebo así» pesa a favor, salvo que luego las haya rechazado una a una.
  const noAhora = new Set(base.arranque.no);
  const si = unicos([...base.arranque.si, ...d.probar.filter(id => !noAhora.has(id))]);
  const motivos = unicos([...(actual.arranque?.motivos ?? []), ...d.motivos]);

  const arranque: ArranqueGuardado = {
    si, no: base.arranque.no, hechoEn: hoy, repasoEn: hoy,
    ...(Object.keys(cambios).length > 0 ? { cambios } : {}),
    ...(Object.keys(porComida).length > 0 ? { porComida } : {}),
    ...(Object.keys(comeSiempre).length > 0 ? { comeSiempre } : {}),
    ...(motivos.length > 0 ? { motivos } : {}),
  };

  const rapidas = d.motivos.includes('elaboradas') ? true : base.quiereRapidas;
  const recomendaciones: Record<string, NivelDeRecom> = {};
  for (const [id, nivel] of Object.entries(d.recomendaciones)) if (nivel) recomendaciones[id] = nivel;

  return {
    recipeIds: marcas.recipeIds, dislikedIds: marcas.dislikedIds, arranque,
    likedFoods: liked, dislikedFoods: disliked,
    preferredDishTypes: base.preferredDishTypes, excludedDishTypes: base.excludedDishTypes,
    ...(rapidas != null ? { quiereRapidas: rapidas } : {}),
    caprichos: [...d.caprichos],
    recomendaciones,
  };
}

/** ¿Tiene hecho el repaso completo? Quien solo hizo el arranque antiguo, no. */
export function repasoHecho(arranque: Pick<ArranqueGuardado, 'repasoEn'> | null | undefined): boolean {
  return !!arranque?.repasoEn;
}

/** «62 platos · 9 siempre · 31 valen · 6 con cambios · 16 no», para la ficha del coach. */
export function cuentaDeVotos(respuestas: readonly Pick<RespuestaDelRepaso, 'voto'>[]): Record<Voto, number> {
  const c: Record<Voto, number> = { no: 0, cambios: 0, vale: 0, siempre: 0 };
  for (const r of respuestas) c[r.voto] += 1;
  return c;
}

/* ── Lo que ve el coach ────────────────────────────────────────────────────── */

const COMIDA_DE_FRANJA: Record<string, string> = { '1': 'Desayuno', '2': 'Media mañana', '3': 'Comida', '4': 'Merienda', '5': 'Cena' };

export interface ResumenParaElCoach {
  hechoEn: string;
  /** «62 le valen · 18 no · 4 de siempre · 3 con cambios». */
  cuenta: string;
  /** Lo que el coach tiene que hacer a mano: sale destacado. */
  aMano: { comida: string; texto: string }[];
  /** Por qué rechazaba tantas, con sus palabras. */
  motivos: string[];
  /** «Cena: sin legumbres, sin ensaladas». */
  porComida: string[];
  recomendaciones: { si: string[]; no: string[] };
}

/**
 * El repaso del atleta, resumido para el coach. `null` si aún no lo ha hecho.
 * Pura: no lee nada. `tipoDePlato` traduce el id del tipo a su nombre.
 */
export function resumenParaElCoach(
  favoritos: { recipeIds?: readonly string[]; arranque?: ArranqueGuardado } | null | undefined,
  recomendaciones: RecomendacionesDelAtleta | undefined,
  tipoDePlato: (id: string) => string = id => id,
): ResumenParaElCoach | null {
  const a = favoritos?.arranque;
  if (!a?.repasoEn) return null;
  const siempre = (favoritos?.recipeIds ?? []).length;
  const conCambios = Object.keys(a.cambios ?? {}).length;
  const cuenta = [
    `${a.si.length} le valen`, `${a.no.length} no`,
    siempre > 0 ? `${siempre} de siempre` : '', conCambios > 0 ? `${conCambios} con cambios` : '',
  ].filter(Boolean).join(' · ');
  const orden = (x: [string, unknown], y: [string, unknown]) => x[0].localeCompare(y[0]);
  const aMano = Object.entries(a.comeSiempre ?? {}).filter(([, t]) => t.trim()).sort(orden)
    .map(([f, texto]) => ({ comida: COMIDA_DE_FRANJA[f] ?? `Comida ${f}`, texto: texto.trim() }));
  const motivos = (a.motivos ?? []).map(m => MOTIVOS_DE_RECHAZO.find(x => x.id === m)?.titulo).filter((t): t is string => !!t);
  const porComida = Object.entries(a.porComida ?? {}).sort(orden).flatMap(([f, v]) => {
    const cosas = [...(v.noAlimentos ?? []), ...(v.noTipos ?? []).map(tipoDePlato)].map(x => x.toLowerCase());
    return cosas.length ? [`${COMIDA_DE_FRANJA[f] ?? `Comida ${f}`}: sin ${cosas.join(', ')}`] : [];
  });
  return { hechoEn: a.repasoEn, cuenta, aMano, motivos, porComida, recomendaciones: resumenDeRecomendaciones(recomendaciones) };
}
