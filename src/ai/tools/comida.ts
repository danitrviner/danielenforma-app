// Lo que el atleta COME de verdad (08-12-2026): sus recetas propias y lo que
// ha ido apuntando en su diario. `get_food_library` solo enseña el banco común,
// así que al revisar a un cliente el asistente no podía leer sus «tostadas con
// frambuesa» ni saber si alguna vez registró una hamburguesa de pollo.
//
// Las dos salidas van MASTICADAS y cortas: se leen por Telegram.
import { getDietCompletionLogsForAthlete, getDietsForAthlete, getRecetasDeAtleta } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { comidasDelDia, cupoDelDia, lineasComidas, toleranciaDelDiaKcal } from '../../utils/diaDeDieta.js';
import { esLineaAproximada, macrosDeLinea, macrosDeLineas, macrosDeIntercambios, objetivoDelRegistro } from '../../utils/macrosLegado.js';
import { pesoDeItem } from '../../utils/conversionNutricional.js';
import { ingredientesEditables, macrosConGramos, nombreCorto } from '../../utils/editarRecetaPropia.js';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek.js';
import type { Diet, DietCompletionLog, DietItem, Macros, Recipe } from '../../types.js';

const MAX_RECETAS = 30;
/** Tamaño de página: nada se corta, se pide la siguiente con «pagina». */
export const GRUPOS_POR_PAGINA = 30;
export const ENTRADAS_POR_PAGINA = 40;
export const DIAS_RESUMEN_POR_DEFECTO = 14;
export const DIAS_RESUMEN_MAXIMO = 92;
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

/** kcal y gramos de una entrada. `null` = el producto no los declara: no es 0. */
export interface MacrosDeApunte { kcal: number | null; p: number | null; hc: number | null; g: number | null }

export interface IngredienteDeApunte extends MacrosDeApunte { nombre: string; gramos: number | null; aprox?: true }

export interface Apunte extends MacrosDeApunte {
  fecha: string;
  comida: string;
  /** Nombre con el que se agrupa: el plato si viene de una receta, si no el alimento. */
  nombre: string;
  gramos: number | null;
  /** `false` = estaba en el plan del día pero no lo marcó como comido. */
  comido: boolean;
  /** kcal y macros ESTIMADOS por raciones del banco (la línea no trae etiqueta). */
  aprox?: true;
  /** Algún ingrediente del plato no declara sus macros: el total se queda corto. */
  incompleto?: true;
  /** Plato de receta: sus ingredientes, cada uno con lo suyo. */
  ingredientes?: IngredienteDeApunte[];
  /** Esta entrada es un ingrediente de ese plato (ya va sumada en él). */
  enPlato?: string;
}

const nombreDeLinea = (item: DietItem): string => {
  const corto = nombreCorto(item.foodLabel) || item.foodLabel;
  return item.marca ? `${corto} (${item.marca})` : corto;
};

const SIN_DATOS: MacrosDeApunte = { kcal: null, p: null, hc: null, g: null };
const macrosDeItem = (item: DietItem): MacrosDeApunte => (item.nutrientes === null ? { ...SIN_DATOS } : macrosDeLinea(item));
const mas = (a: number | null, b: number | null): number | null => (a == null ? b : b == null ? a : a + b);
const r1 = (n: number | null): number | null => (n == null ? null : Math.round(n * 10) / 10);
const r0 = (n: number | null): number | null => (n == null ? null : Math.round(n));
const redondos = (m: MacrosDeApunte): MacrosDeApunte => ({ kcal: r0(m.kcal), p: r1(m.p), hc: r1(m.hc), g: r1(m.g) });

/**
 * Las líneas de un día, una por alimento (o una por plato si se apuntó una
 * receta: sus ingredientes se suman bajo el nombre del plato y además van
 * dentro, cada uno con sus macros).
 * `nombreDeReceta` resuelve las recetas enteras apuntadas con `originRecipeId`.
 */
export function apuntesDelDia(log: DietCompletionLog, diets: Diet[], nombreDeReceta: (id: string) => string | undefined): Apunte[] {
  const marcados = new Set(log.doneItemIds ?? []);
  const salida: Apunte[] = [];
  const platos = new Map<string, Apunte>();
  for (const [i, comida] of comidasDelDia(log, diets).entries()) {
    comida.items.forEach((item, j) => {
      const comido = marcados.has(`${comida.id}_${j}`) || marcados.has(`${i}_${j}`);
      const m = macrosDeItem(item);
      const aprox = esLineaAproximada(item);
      const gramos = item.gramos ?? pesoDeItem(item).gramos;
      const base = { fecha: log.date, comida: comida.name, gramos, ...m, comido, ...(aprox ? { aprox: true as const } : {}) };
      const sumarAlPlato = (plato: string, clave: string, ingrediente?: IngredienteDeApunte): void => {
        let p = platos.get(clave);
        if (!p) {
          p = { fecha: log.date, comida: comida.name, nombre: plato, gramos: 0, kcal: null, p: null, hc: null, g: null, comido, ingredientes: [] };
          platos.set(clave, p); salida.push(p);
        }
        p.kcal = mas(p.kcal, m.kcal); p.p = mas(p.p, m.p); p.hc = mas(p.hc, m.hc); p.g = mas(p.g, m.g);
        p.gramos = p.gramos != null && gramos != null ? p.gramos + gramos : null;
        if (aprox) p.aprox = true;
        if (item.nutrientes === null) p.incompleto = true;
        if (ingrediente) p.ingredientes!.push(ingrediente);
      };
      const plato = item.receta?.nombre ?? (item.originRecipeId ? nombreDeReceta(item.originRecipeId) : undefined);
      if (plato) {
        // Segunda línea de un mismo producto dentro del plato: ya contada.
        const repetida = !!item.lineaId && item.nutrientes === undefined;
        sumarAlPlato(plato, `${comida.id}|${plato}|${comido}`, repetida ? undefined : { nombre: nombreDeLinea(item), gramos, ...m, ...(aprox ? { aprox: true as const } : {}) });
        // El ingrediente también cuenta por sí mismo: «¿ha comido frambuesa?»
        // tiene que encontrar la de sus tostadas.
        if (!repetida) salida.push({ ...base, nombre: `${nombreDeLinea(item)} · en ${plato}`, enPlato: plato });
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
      salida.push({ ...base, nombre: nombreDeLinea(item) });
    });
  }
  // Un plato apuntado por categorías no trae ingredientes: sobra la lista vacía.
  for (const p of platos.values()) if (p.ingredientes?.length === 0) delete p.ingredientes;
  return salida;
}

export interface GrupoDeApuntes {
  alimento: string;
  veces: number;
  primera: string;
  ultima: string;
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

const esFecha = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Una entrada tal y como sale: gramos, kcal y P/HC/G de ESA entrada. */
function entradaDe(a: Apunte, conFecha: boolean): Record<string, unknown> {
  return {
    ...(conFecha ? { fecha: a.fecha, comida: a.comida } : {}),
    alimento: a.nombre,
    gramos: r0(a.gramos),
    ...redondos(a),
    ...(a.comido ? {} : { comido: false }),
    ...(a.aprox ? { aprox: true } : {}),
    ...(a.incompleto ? { incompleto: true } : {}),
    ...(a.ingredientes ? { ingredientes: a.ingredientes.map(i => ({ nombre: i.nombre, gramos: r0(i.gramos), ...redondos(i), ...(i.aprox ? { aprox: true } : {}) })) } : {}),
  };
}

/** Trozo `pagina` (desde 1) de una lista, con lo necesario para pedir el resto. */
export function paginar<T>(lista: T[], pagina: unknown, porPagina: number): { trozo: T[]; pagina: number; paginas: number } {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const n = Math.min(paginas, Math.max(1, Math.round(Number(pagina)) || 1));
  return { trozo: lista.slice((n - 1) * porPagina, n * porPagina), pagina: n, paginas };
}

const NOTA_MACROS = '«kcal», «p», «hc» y «g» son de ESA entrada (gramos de proteína, hidratos y grasa). null = el producto no declara el dato: no es 0, y hay que decirlo. «aprox» = estimado por raciones del banco, sin etiqueta.';

const objetivoDelDia = (log: DietCompletionLog, diets: Diet[]): Macros | null => {
  const o = objetivoDelRegistro(log) ?? macrosDeIntercambios(cupoDelDia(log, diets));
  return o.kcal > 0 ? o : null;
};
const macrosRedondos = (m: Macros): Macros => ({ kcal: Math.round(m.kcal), p: Math.round(m.p), hc: Math.round(m.hc), g: Math.round(m.g) });

export interface OpcionesDeDiario { texto?: string; dias?: unknown; fecha?: unknown; pagina?: unknown }

export async function buscarEnDiario(email: string, opciones: OpcionesDeDiario = {}): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  if (opciones.fecha !== undefined && opciones.fecha !== '' && !esFecha(opciones.fecha)) {
    return toResult({ error: `fecha debe ser YYYY-MM-DD (recibido: ${JSON.stringify(opciones.fecha)})` });
  }
  const unDia = esFecha(opciones.fecha) ? opciones.fecha : null;
  const ventana = diasValidos(opciones.dias);
  const desde = unDia ?? addDays(hoyIsoLocal(), -(ventana - 1));
  const [logs, diets, recetas] = await Promise.all([
    getDietCompletionLogsForAthlete(email, desde), getDietsForAthlete(email), getRecetasDeAtleta(perfil.userId),
  ]);
  const nombres = new Map(recetas.map(r => [r.id, r.name]));
  const nombreDe = (id: string) => nombres.get(id);

  // Un día entero: todo lo apuntado, comida a comida, con sus macros.
  if (unDia) {
    const log = logs.find(l => l.date === unDia);
    if (!log) return toResult({ fecha: unDia, registrado: false, note: 'Ese día no tiene diario.' });
    const apuntes = apuntesDelDia(log, diets, nombreDe).filter(a => !a.enPlato);
    const comidas = [...new Set(apuntes.map(a => a.comida))].map(c => ({ comida: c, entradas: apuntes.filter(a => a.comida === c).map(a => entradaDe(a, false)) }));
    const comidos = lineasComidas(log, diets);
    const sinDatos = comidos.filter(i => i.nutrientes === null).length;
    const objetivo = objetivoDelDia(log, diets);
    return toResult({
      fecha: unDia, registrado: comidos.length > 0,
      total: macrosRedondos(macrosDeLineas(comidos)),
      objetivo: objetivo ? macrosRedondos(objetivo) : null,
      ...(sinDatos > 0 ? { sinDatos: `${sinDatos} entrada(s) sin macros declarados: el total se queda corto.` } : {}),
      comidas,
      note: `«total» suma solo lo marcado como comido (lo que cuenta la app); «comido: false» estaba en el plan y no lo tildó. ${NOTA_MACROS}`,
    });
  }

  const apuntes = logs.flatMap(l => apuntesDelDia(l, diets, nombreDe));
  const buscado = (opciones.texto ?? '').trim();
  const diasConRegistro = new Set(apuntes.filter(a => a.comido).map(a => a.fecha)).size;
  const cabecera = { ventana: { desde, hasta: hoyIsoLocal(), dias: ventana, diasConRegistro } };

  if (!buscado) {
    const grupos = agruparApuntes(apuntes.filter(a => !a.enPlato));
    const { trozo, pagina, paginas } = paginar(grupos, opciones.pagina, GRUPOS_POR_PAGINA);
    return toResult({
      ...cabecera, masRegistrados: true, alimentosDistintos: grupos.length, pagina, paginas,
      alimentos: trozo.map(g => ({ alimento: g.alimento, veces: g.veces, ultima: g.ultima })),
      note: 'Lo que más registra, sin detalle. Con «texto» salen las entradas con gramos, kcal y P/HC/G; con «fecha», un día entero; los totales por día están en resumen_diario.',
    });
  }

  const hallados = apuntes.filter(a => coincide(a.nombre, buscado)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const grupos = agruparApuntes(hallados);
  const { trozo, pagina, paginas } = paginar(hallados, opciones.pagina, ENTRADAS_POR_PAGINA);
  return toResult({
    ...cabecera, buscado, encontrado: grupos.some(g => g.veces > 0),
    alimentos: grupos,
    entradasTotales: hallados.length, pagina, paginas,
    entradas: trozo.map(a => entradaDe(a, true)),
    ...(paginas > pagina ? { siguiente: `Hay más: repite con pagina=${pagina + 1}.` } : {}),
    note: `Sale del diario de comidas del atleta, de la más reciente a la más antigua. «veces» cuenta solo lo marcado como comido; «sinMarcar» estaba en el plan del día y no lo tildó. Un plato de receta sale con su nombre y sus «ingredientes» dentro; cada ingrediente sale además suelto como «X · en <plato>» (ya va sumado en el plato: no lo sumes dos veces). ${NOTA_MACROS}`,
  });
}

// ── Totales por día ──────────────────────────────────────────────────────────

export interface DiaDelResumen { fecha: string; comido: Macros; objetivo: Macros | null; sinDatos: number }

/** Lo comido cada día con registro (lo marcado, como lo cuenta la Revisión). */
export function diasDelResumen(logs: DietCompletionLog[], diets: Diet[]): DiaDelResumen[] {
  return logs
    .map(log => {
      const comidos = lineasComidas(log, diets);
      return comidos.length === 0 ? null : {
        fecha: log.date, comido: macrosDeLineas(comidos), objetivo: objetivoDelDia(log, diets),
        sinDatos: comidos.filter(i => i.nutrientes === null).length,
      };
    })
    .filter((d): d is DiaDelResumen => d !== null)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

const media = (ms: Macros[]): Macros | null => (ms.length === 0 ? null : macrosRedondos({
  kcal: ms.reduce((s, m) => s + m.kcal, 0) / ms.length, p: ms.reduce((s, m) => s + m.p, 0) / ms.length,
  hc: ms.reduce((s, m) => s + m.hc, 0) / ms.length, g: ms.reduce((s, m) => s + m.g, 0) / ms.length,
}));

export async function resumenDiario(email: string, desdeCrudo: unknown, hastaCrudo: unknown): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  for (const [campo, v] of [['desde', desdeCrudo], ['hasta', hastaCrudo]] as const) {
    if (v !== undefined && v !== '' && !esFecha(v)) return toResult({ error: `${campo} debe ser YYYY-MM-DD (recibido: ${JSON.stringify(v)})` });
  }
  const hoy = hoyIsoLocal();
  const hasta = esFecha(hastaCrudo) ? hastaCrudo : hoy;
  const desde = esFecha(desdeCrudo) ? desdeCrudo : addDays(hasta, -(DIAS_RESUMEN_POR_DEFECTO - 1));
  if (desde > hasta) return toResult({ error: `desde (${desde}) es posterior a hasta (${hasta})` });
  const fechas: string[] = [];
  for (let f = desde; f <= hasta; f = addDays(f, 1)) fechas.push(f);
  if (fechas.length > DIAS_RESUMEN_MAXIMO) {
    return toResult({ error: `El rango son ${fechas.length} días y el máximo son ${DIAS_RESUMEN_MAXIMO}: pídelo en tramos.` });
  }
  const [logs, diets] = await Promise.all([getDietCompletionLogsForAthlete(email, desde), getDietsForAthlete(email)]);
  const dias = diasDelResumen(logs.filter(l => l.date <= hasta), diets);
  const conRegistro = new Set(dias.map(d => d.fecha));
  const conObjetivo = dias.filter(d => d.objetivo);
  const enObjetivo = conObjetivo.filter(d => Math.abs(d.comido.kcal - d.objetivo!.kcal) <= toleranciaDelDiaKcal(d.objetivo!.kcal)).length;
  const sinDatos = dias.reduce((s, d) => s + d.sinDatos, 0);
  return toResult({
    rango: { desde, hasta, dias: fechas.length },
    diasConRegistro: dias.length,
    diasSinRegistro: fechas.filter(f => !conRegistro.has(f) && f <= hoy),
    media: media(dias.map(d => d.comido)),
    mediaObjetivo: media(conObjetivo.map(d => d.objetivo!)),
    ...(conObjetivo.length ? { diasEnObjetivo: `${enObjetivo} de ${conObjetivo.length} (±10 % o 100 kcal)` } : {}),
    ...(sinDatos > 0 ? { sinDatos: `${sinDatos} entrada(s) sin macros declarados en el rango: esos días se quedan cortos.` } : {}),
    porDia: dias.map(d => ({
      fecha: d.fecha, ...macrosRedondos(d.comido),
      objetivo: d.objetivo ? macrosRedondos(d.objetivo) : null,
      pct: d.objetivo ? Math.round((d.comido.kcal / d.objetivo.kcal) * 100) : null,
      ...(d.sinDatos ? { sinDatos: d.sinDatos } : {}),
    })),
    note: 'kcal y gramos de proteína (p), hidratos (hc) y grasa (g) de lo que marcó como comido cada día, frente al objetivo de ESE día. «media» es de los días con registro, no del rango entero. Las verduras libres no se registran. El detalle de un día: buscar_en_diario con «fecha».',
  });
}
