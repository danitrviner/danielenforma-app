// Lo que el atleta COME de verdad (08-12-2026): sus recetas propias y lo que
// ha ido apuntando en su diario. `get_food_library` solo enseña el banco común,
// así que al revisar a un cliente el asistente no podía leer sus «tostadas con
// frambuesa» ni saber si alguna vez registró una hamburguesa de pollo.
//
// Las dos salidas van MASTICADAS y cortas: se leen por Telegram.
import { getDietCompletionLogsForAthlete, getDietsForAthlete, getRecetasDeAtleta } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { comidasDelDia } from '../../utils/diaDeDieta.js';
import { macrosDeLinea, macrosDeIntercambios } from '../../utils/macrosLegado.js';
import { pesoDeItem } from '../../utils/conversionNutricional.js';
import { ingredientesEditables, macrosConGramos, nombreCorto } from '../../utils/editarRecetaPropia.js';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek.js';
import type { Diet, DietCompletionLog, DietItem, Recipe } from '../../types.js';

const MAX_RECETAS = 30;
const MAX_GRUPOS = 15;
const MAX_VECES = 3;
export const DIAS_POR_DEFECTO = 90;
export const DIAS_MAXIMO = 365;

/** Minúsculas y sin tildes: «Frambuésa» encuentra «frambuesa». */
export const normalizar = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Todas las palabras del texto buscado tienen que estar, en cualquier orden. */
export function coincide(donde: string, buscado: string): boolean {
  const pajar = normalizar(donde);
  return normalizar(buscado).split(/\s+/).filter(Boolean).every(p => pajar.includes(p));
}

// ── Recetas propias ──────────────────────────────────────────────────────────

export interface RecetaResumida {
  id: string;
  nombre: string;
  kcal: number | null;
  proteina_g: number | null;
  hidratos_g: number | null;
  grasa_g: number | null;
  ingredientes: string[];
}

/** Una receta del atleta en una línea de macros y otra de ingredientes. */
export function resumirReceta(r: Recipe): RecetaResumida {
  const pesables = ingredientesEditables(r);
  const ingredientes = pesables.length > 0
    ? pesables.map(i => `${Math.round(i.gramos)} g ${i.nombre}`)
    : r.ingredientsText?.length
      ? r.ingredientsText.map(i => (i.quantity > 0 ? `${Math.round(i.quantity)} g ${i.name}` : i.name))
      : (r.ingredients ?? []).map(i => `${i.quantity} × ${nombreCorto(i.foodLabel)}`);

  // Las mismas kcal con las que la receta entra en el diario; si no se puede
  // desglosar, lo que guardó la app; y si es vieja, sus intercambios.
  let m = pesables.length > 0 ? macrosConGramos(r, {}) : null;
  if (!m || m.kcal <= 0) {
    if (r.macros) m = { kcal: r.kcal ?? r.macros.prot * 4 + r.macros.carb * 4 + r.macros.fat * 9, p: r.macros.prot, hc: r.macros.carb, g: r.macros.fat };
    else if (r.exchanges) m = { ...macrosDeIntercambios(r.exchanges), ...(r.kcal ? { kcal: r.kcal } : {}) };
    else m = null;
  }
  const red = (n: number | undefined) => (n == null ? null : Math.round(n));
  return { id: r.id, nombre: r.name, kcal: red(m?.kcal), proteina_g: red(m?.p), hidratos_g: red(m?.hc), grasa_g: red(m?.g), ingredientes };
}

export async function getRecetasAtleta(email: string, buscar?: string): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const todas = await getRecetasDeAtleta(perfil.userId);
  const filtro = (buscar ?? '').trim();
  const lista = todas
    .filter(r => !filtro || coincide(`${r.name} ${(r.ingredients ?? []).map(i => i.foodLabel).join(' ')} ${(r.ingredientsText ?? []).map(i => i.name).join(' ')}`, filtro))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return toResult({
    total: todas.length,
    ...(filtro ? { buscado: filtro, coinciden: lista.length } : {}),
    recetas: lista.slice(0, MAX_RECETAS).map(resumirReceta),
    ...(lista.length > MAX_RECETAS ? { aviso: `Se enseñan ${MAX_RECETAS} de ${lista.length}: afina con «buscar».` } : {}),
    note: 'Recetas que el atleta se ha creado él en la app (no el recetario común). Gramos y macros de UNA ración tal y como la guardó. Para saber cuándo las come: buscar_en_diario.',
  });
}

// ── El diario ────────────────────────────────────────────────────────────────

export interface Apunte {
  fecha: string;
  comida: string;
  /** Nombre con el que se agrupa: el plato si viene de una receta, si no el alimento. */
  nombre: string;
  gramos: number | null;
  kcal: number;
  /** `false` = estaba en el plan del día pero no lo marcó como comido. */
  comido: boolean;
}

const nombreDeLinea = (item: DietItem): string => {
  const corto = nombreCorto(item.foodLabel) || item.foodLabel;
  return item.marca ? `${corto} (${item.marca})` : corto;
};

/**
 * Las líneas de un día, una por alimento (o una por plato si se apuntó una
 * receta desglosada: sus ingredientes se suman bajo el nombre del plato).
 * `nombreDeReceta` resuelve las recetas enteras apuntadas con `originRecipeId`.
 */
export function apuntesDelDia(log: DietCompletionLog, diets: Diet[], nombreDeReceta: (id: string) => string | undefined): Apunte[] {
  const marcados = new Set(log.doneItemIds ?? []);
  const salida: Apunte[] = [];
  const platos = new Map<string, Apunte>();
  for (const [i, comida] of comidasDelDia(log, diets).entries()) {
    comida.items.forEach((item, j) => {
      const comido = marcados.has(`${comida.id}_${j}`) || marcados.has(`${i}_${j}`);
      const kcal = macrosDeLinea(item).kcal;
      const gramos = item.gramos ?? pesoDeItem(item).gramos;
      const sumarAlPlato = (plato: string, clave: string): void => {
        const previo = platos.get(clave);
        if (previo) { previo.kcal += kcal; previo.gramos = previo.gramos != null && gramos != null ? previo.gramos + gramos : null; }
        else { const nuevo: Apunte = { fecha: log.date, comida: comida.name, nombre: plato, gramos, kcal, comido }; platos.set(clave, nuevo); salida.push(nuevo); }
      };
      const plato = item.receta?.nombre ?? (item.originRecipeId ? nombreDeReceta(item.originRecipeId) : undefined);
      if (plato) {
        sumarAlPlato(plato, `${comida.id}|${plato}|${comido}`);
        // El ingrediente también cuenta por sí mismo: «¿ha comido frambuesa?»
        // tiene que encontrar la de sus tostadas.
        salida.push({ fecha: log.date, comida: comida.name, nombre: `${nombreDeLinea(item)} · en ${plato}`, gramos, kcal, comido });
        return;
      }
      // Una receta del recetario común apuntada entera: una línea por categoría
      // (HC, PROT, GRASA) con el nombre del plato repetido. Es UN plato.
      if (item.originRecipeId) {
        sumarAlPlato(item.foodLabel.trim(), `${comida.id}|${item.originRecipeId}|${item.foodLabel}|${comido}`);
        return;
      }
      // Segunda línea de un mismo producto (yogur = PROT + GRASA): ya contado.
      if (item.lineaId && item.nutrientes === undefined) return;
      salida.push({ fecha: log.date, comida: comida.name, nombre: nombreDeLinea(item), gramos, kcal, comido });
    });
  }
  return salida;
}

export interface GrupoDeApuntes {
  alimento: string;
  veces: number;
  primera: string;
  ultima: string;
  /** Las últimas veces, de la más reciente a la más antigua. */
  ultimas: string[];
  sinMarcar?: number;
}

/** Agrupa por nombre; solo cuenta como «vez» lo marcado como comido. */
export function agruparApuntes(apuntes: Apunte[]): GrupoDeApuntes[] {
  const porNombre = new Map<string, Apunte[]>();
  for (const a of apuntes) {
    const clave = normalizar(a.nombre);
    porNombre.set(clave, [...(porNombre.get(clave) ?? []), a]);
  }
  const grupos: GrupoDeApuntes[] = [];
  for (const lista of porNombre.values()) {
    const comidos = lista.filter(a => a.comido).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const sinMarcar = lista.length - comidos.length;
    const base = comidos.length > 0 ? comidos : [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha));
    grupos.push({
      alimento: lista[0].nombre,
      veces: comidos.length,
      primera: base[base.length - 1].fecha,
      ultima: base[0].fecha,
      ultimas: base.slice(0, MAX_VECES).map(a => `${a.fecha} ${a.comida}: ${a.gramos != null ? `${Math.round(a.gramos)} g` : '¿g?'} · ${Math.round(a.kcal)} kcal`),
      ...(sinMarcar > 0 ? { sinMarcar } : {}),
    });
  }
  return grupos.sort((a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima));
}

export function diasValidos(crudo: unknown): number {
  const n = Number(crudo);
  if (!Number.isFinite(n) || n <= 0) return DIAS_POR_DEFECTO;
  return Math.min(DIAS_MAXIMO, Math.round(n));
}

export async function buscarEnDiario(email: string, texto: string | undefined, dias: unknown): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const ventana = diasValidos(dias);
  const desde = addDays(hoyIsoLocal(), -(ventana - 1));
  const [logs, diets, recetas] = await Promise.all([
    getDietCompletionLogsForAthlete(email, desde), getDietsForAthlete(email), getRecetasDeAtleta(perfil.userId),
  ]);
  const nombres = new Map(recetas.map(r => [r.id, r.name]));
  const apuntes = logs.flatMap(l => apuntesDelDia(l, diets, id => nombres.get(id)));
  const buscado = (texto ?? '').trim();
  const grupos = agruparApuntes(buscado ? apuntes.filter(a => coincide(a.nombre, buscado)) : apuntes.filter(a => !a.nombre.includes(' · en ')));
  const diasConRegistro = new Set(apuntes.filter(a => a.comido).map(a => a.fecha)).size;
  return toResult({
    ventana: { desde, hasta: hoyIsoLocal(), dias: ventana, diasConRegistro },
    ...(buscado ? { buscado, encontrado: grupos.some(g => g.veces > 0) } : { masRegistrados: true }),
    // Sin texto es un vistazo general: sobra el detalle de cada vez.
    alimentos: grupos.slice(0, MAX_GRUPOS).map(g => (buscado ? g : { alimento: g.alimento, veces: g.veces, ultima: g.ultima })),
    ...(grupos.length > MAX_GRUPOS ? { aviso: `Hay ${grupos.length} alimentos distintos: se enseñan ${MAX_GRUPOS}. Afina el texto.` } : {}),
    note: 'Sale del diario de comidas del atleta. «veces» cuenta solo lo marcado como comido; «sinMarcar» estaba en el plan del día y no lo tildó. Sin «texto» devuelve lo que más registra. Un plato de receta sale con su nombre y cada ingrediente como «X · en <plato>».',
  });
}
