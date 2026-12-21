import type { CambioDePaquete, Recipe } from '../types.js';
import { dishType, dishTypeLabel, type DishType } from './dishTypes.js';
import { normalizeStr } from './foodPrefs.js';
import { listaDeMenuVigente } from './accesoARecetas.js';
import { recipeMatchesSlot } from './menuEngine.js';
import { idDePaquete, llevaAlimento, type PaqueteDeRecetas, type ReglasDePaquete, type Sabor } from './seleccionDeRecetas.js';
import { minutosDeReceta, superaElTiempo } from './tiempoDeReceta.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Paquetes de recetas por comida (12-2026)

   Dani: «desayunos rápidos, desayunos dulces, comidas rápidas, meriendas…
   varios paquetes al mismo cliente». Un paquete es de una o varias comidas y
   se llena de dos maneras:

   - A mano: lleva las recetas que el coach mete, una a una (lo de siempre).
   - Por reglas: el coach describe cómo son (hasta 5 minutos, dulces, con
     leche, sin huevo…) y entran solas, también las que se suban después. Puede
     FIJAR alguna que no cumpla y QUITAR alguna que sí.

   Las reglas tiran de todo el recetario (miles de recetas). Con `soloLista`
   el paquete se queda en la lista del menú del coach, que es lo que ha
   revisado: sin eso, «desayunos dulces» son 2.800 recetas y no 70.

   De un paquete con reglas se guardan las reglas, las fijadas (`recipeIds`) y
   las quitadas; la lista sale de cruzarlas con el recetario al leerlo
   (`resolverPaquetes`). Quien consume paquetes (generador, cambiar comida,
   menú automático) los recibe ya resueltos y sigue leyendo `recipeIds`.

   Aquí solo vive la lógica pura. Se guardan en `recipeAccess/global.paquetes`.
   ═══════════════════════════════════════════════════════════════════════════ */

export const COMIDAS_DE_PAQUETE = [1, 2, 3, 4, 5] as const;
export const NOMBRE_DE_COMIDA: Record<number, string> = { 1: 'Desayuno', 2: 'Media mañana', 3: 'Comida', 4: 'Merienda', 5: 'Cena' };
/** Topes de tiempo que se ofrecen al coach. */
export const TOPES_DE_MINUTOS = [5, 10, 20, 30] as const;

/* ── Dulce o salado ────────────────────────────────────────────────────────── */

const PLATOS_DULCES = new Set<DishType>(['batido', 'avena', 'yogur', 'dulce']);
const PLATOS_SALADOS = new Set<DishType>(['tortilla', 'ensalada', 'sopa', 'arroz', 'pasta', 'legumbre', 'pescado', 'carne']);
const SENAL_DULCE = ['mermelada', 'miel', 'cacao', 'chocolate', 'canela', 'sirope', 'azucar', 'edulcorante', 'vainilla', 'platano', 'fresa',
  'arandano', 'frambuesa', 'manzana', 'pera', 'melocoton', 'mango', 'pina', 'datil', 'pasas', 'compota', 'galleta', 'cereales', 'muesli',
  'granola', 'crema de cacahuete', 'proteina en polvo', 'whey', 'dulce de leche', 'nocilla', 'nutella'];
const SENAL_SALADA = ['jamon', 'pavo', 'pollo', 'atun', 'salmon', 'huevo', 'queso', 'tomate', 'aguacate', 'aceite de oliva', 'lechuga',
  'cebolla', 'ajo', 'pimiento', 'sal ', 'salsa', 'mayonesa', 'mostaza', 'bacon', 'chorizo', 'lomo', 'ternera', 'hummus', 'espinaca',
  'champinon', 'calabacin', 'anchoa', 'sardina', 'gamba'];

/** Dulce o salado. El recetario no trae el dato: se estima por el tipo de
 *  plato y, en lo ambiguo (tostadas, «otros»), por lo que lleva. Si falla con
 *  alguna, el coach la fija o la quita del paquete a mano. */
export function saborDeReceta(r: Recipe): Sabor {
  const tipo = dishType(r);
  if (PLATOS_DULCES.has(tipo)) return 'dulce';
  if (PLATOS_SALADOS.has(tipo)) return 'salado';
  const texto = ` ${normalizeStr(r.name)} ${(r.ingredientsText ?? []).map(i => normalizeStr(i.name)).join(' ')} `;
  const cuenta = (senales: string[]) => senales.filter(s => texto.includes(s)).length;
  return cuenta(SENAL_DULCE) > cuenta(SENAL_SALADA) ? 'dulce' : 'salado';
}

/* ── Reglas ────────────────────────────────────────────────────────────────── */

export function reglasVacias(g: ReglasDePaquete | undefined): boolean {
  return !g || (g.maxMin == null && !g.tupper && !g.sabor && !g.platos?.length && !g.con?.length && !g.sin?.length && !g.soloLista);
}

/** Quita lo vacío para no guardar `false`, `undefined` ni listas vacías. */
export function limpiarReglas(g: ReglasDePaquete): ReglasDePaquete {
  const r: ReglasDePaquete = {};
  if (g.maxMin != null) r.maxMin = g.maxMin;
  if (g.tupper) r.tupper = true;
  if (g.sabor) r.sabor = g.sabor;
  if (g.platos?.length) r.platos = [...new Set(g.platos)];
  if (g.con?.length) r.con = [...new Set(g.con)];
  if (g.sin?.length) r.sin = [...new Set(g.sin)];
  if (g.soloLista) r.soloLista = true;
  return r;
}

/** Las recetas de la lista del menú del coach: la suya (`recipeAccess/global`)
 *  o, mientras no tenga, las Rápidas. Es contra lo que se mide `soloLista`. */
export function idsDeLaLista(recetario: readonly Recipe[], listaGlobal: readonly string[] | undefined): ReadonlySet<string> {
  const lista = listaDeMenuVigente(undefined, listaGlobal ? [...listaGlobal] : undefined);
  return new Set(lista === 'rapidas' ? recetario.filter(r => r.basica === true).map(r => r.id) : lista);
}

/** ¿Cumple la receta las reglas? Con tope de tiempo, la que no trae minutos no
 *  entra (en un paquete «hasta 5 minutos» no cabe un «no se sabe»), y por
 *  debajo de 15 solo valen minutos de verdad, no estimados (`superaElTiempo`).
 *  `soloLista` se mide contra `lista`; si no se da, no se puede saber y no filtra. */
export function cumpleReglas(r: Recipe, g: ReglasDePaquete, lista?: ReadonlySet<string>): boolean {
  if (g.soloLista && lista && !lista.has(r.id)) return false;
  if (g.maxMin != null && (minutosDeReceta(r) == null || superaElTiempo(r, g.maxMin))) return false;
  if (g.tupper && !r.tupper) return false;
  if (g.platos?.length && !g.platos.includes(dishType(r))) return false;
  if (g.con?.length && !g.con.some(a => llevaAlimento(r, a))) return false;
  if (g.sin?.some(a => llevaAlimento(r, a))) return false;
  if (g.sabor && saborDeReceta(r) !== g.sabor) return false;
  return true;
}

const esDeSusComidas = (r: Recipe, comidas: readonly number[] | undefined) => !comidas?.length || comidas.some(c => recipeMatchesSlot(r, c));

/** Las recetas que lleva el paquete, mirando el recetario. A mano: las suyas,
 *  en su orden. Con reglas: primero las fijadas, luego las que cumplen y son
 *  de sus comidas, menos las quitadas. */
export function recetasDePaquete(
  p: PaqueteDeRecetas, recetario: readonly Recipe[], porId?: ReadonlyMap<string, Recipe>, lista?: ReadonlySet<string>,
): Recipe[] {
  const indice = porId ?? new Map(recetario.map(r => [r.id, r]));
  const propias = p.recipeIds.map(id => indice.get(id)).filter((r): r is Recipe => !!r);
  if (!p.reglas) return propias;
  const fijadas = new Set(p.recipeIds);
  const quitadas = new Set(p.quitadas ?? []);
  const reglas = p.reglas;
  return [...propias, ...recetario.filter(r => !fijadas.has(r.id) && !quitadas.has(r.id) && esDeSusComidas(r, p.comidas) && cumpleReglas(r, reglas, lista))];
}

/** El paquete con su lista ya hecha, para el generador. Los a mano no cambian.
 *  De uno con reglas sale `recipeIds` (todas) y `porComida` (las de cada
 *  franja; las fijadas valen para todas: las puso el coach). */
export function resolverPaquete(
  p: PaqueteDeRecetas, recetario: readonly Recipe[], porId?: ReadonlyMap<string, Recipe>, lista?: ReadonlySet<string>,
): PaqueteDeRecetas {
  if (!p.reglas) return p;
  const recetas = recetasDePaquete(p, recetario, porId, lista);
  const fijadas = new Set(p.recipeIds);
  // Una fijada que ya no está en el recetario se conserva: puede ser de otro índice.
  const recipeIds = [...new Set([...p.recipeIds, ...recetas.map(r => r.id)])];
  const porComida: Record<number, string[]> = {};
  for (const c of p.comidas?.length ? p.comidas : COMIDAS_DE_PAQUETE) {
    porComida[c] = [...new Set([...p.recipeIds, ...recetas.filter(r => fijadas.has(r.id) || recipeMatchesSlot(r, c)).map(r => r.id)])];
  }
  return { ...p, recipeIds, porComida };
}

export const hayPaquetesConReglas = (paquetes: readonly PaqueteDeRecetas[]): boolean => paquetes.some(p => !!p.reglas);

/** Todos los paquetes, resueltos contra el recetario (solo platos, sin
 *  suplementos ni alimentos sueltos: quien llama se lo da ya filtrado).
 *  `listaGlobal` es la lista del menú del coach tal cual está guardada
 *  (`recipeAccess/global.listaMenu`): la usan los paquetes con `soloLista`. */
export function resolverPaquetes(
  paquetes: readonly PaqueteDeRecetas[], recetario: readonly Recipe[], listaGlobal?: readonly string[],
): PaqueteDeRecetas[] {
  if (!hayPaquetesConReglas(paquetes)) return paquetes as PaqueteDeRecetas[];
  const porId = new Map(recetario.map(r => [r.id, r]));
  const lista = paquetes.some(p => p.reglas?.soloLista) ? idsDeLaLista(recetario, listaGlobal) : undefined;
  return paquetes.map(p => resolverPaquete(p, recetario, porId, lista));
}

/** Lo que se guarda de un paquete: nunca la lista resuelta ni `porComida`. */
export function paqueteParaGuardar(p: {
  id: string; nombre: string; comidas: readonly number[]; porReglas: boolean;
  reglas: ReglasDePaquete; recipeIds: readonly string[]; quitadas: readonly string[];
}): PaqueteDeRecetas {
  const comidas = COMIDAS_DE_PAQUETE.filter(c => p.comidas.includes(c));
  const base: PaqueteDeRecetas = { id: p.id, nombre: p.nombre.trim(), recipeIds: [...new Set(p.recipeIds)], ...(comidas.length ? { comidas } : {}) };
  if (!p.porReglas) return base;
  const quitadas = [...new Set(p.quitadas)].filter(id => !base.recipeIds.includes(id));
  return { ...base, reglas: limpiarReglas(p.reglas), ...(quitadas.length ? { quitadas } : {}) };
}

/** «Hasta 5 min · dulce · con leche · sin huevo», o «Cualquier receta de sus comidas». */
export function resumenDeReglas(g: ReglasDePaquete | undefined): string {
  if (reglasVacias(g)) return 'Cualquier receta de sus comidas';
  const partes: string[] = [];
  if (g!.soloLista) partes.push('de tu lista');
  if (g!.maxMin != null) partes.push(`hasta ${g!.maxMin} min`);
  if (g!.tupper) partes.push('de tupper');
  if (g!.sabor) partes.push(g!.sabor);
  if (g!.platos?.length) partes.push(g!.platos.map(d => dishTypeLabel(d)).join(', ').toLowerCase());
  if (g!.con?.length) partes.push(`con ${g!.con.join(', ').toLowerCase()}`);
  if (g!.sin?.length) partes.push(`sin ${g!.sin.join(', ').toLowerCase()}`);
  const texto = partes.join(' · ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** «Desayuno y merienda», o «Cualquier comida». */
export function comidasDePaquete(p: Pick<PaqueteDeRecetas, 'comidas'>): string {
  const nombres = COMIDAS_DE_PAQUETE.filter(c => p.comidas?.includes(c)).map(c => NOMBRE_DE_COMIDA[c]);
  if (nombres.length === 0) return 'Cualquier comida';
  const texto = nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
  return texto.charAt(0) + texto.slice(1).toLowerCase();
}

/** ¿Se ofrece este paquete para esa comida? Los que no dicen comida, en todas. */
export function esDeLaComida(p: Pick<PaqueteDeRecetas, 'comidas'>, slot: number): boolean {
  return !p.comidas?.length || p.comidas.includes(slot);
}

/** Mete o saca una receta del paquete desde fuera del editor (la ficha de la
 *  receta). `dentro` = si ahora mismo la lleva. En uno con reglas, sacarla la
 *  apunta como quitada (si no, volvería a entrar sola) y meterla la fija. */
export function alternarEnPaquete(p: PaqueteDeRecetas, recetaId: string, dentro: boolean): PaqueteDeRecetas {
  const { porComida: _fuera, ...guardado } = p;
  if (!p.reglas) {
    return { ...guardado, recipeIds: p.recipeIds.includes(recetaId) ? p.recipeIds.filter(id => id !== recetaId) : [...p.recipeIds, recetaId] };
  }
  const quitadas = (p.quitadas ?? []).filter(id => id !== recetaId);
  const { quitadas: _antes, ...sinQuitadas } = guardado;
  if (dentro) return { ...sinQuitadas, recipeIds: p.recipeIds.filter(id => id !== recetaId), quitadas: [...quitadas, recetaId] };
  return { ...sinQuitadas, recipeIds: [...p.recipeIds, recetaId], ...(quitadas.length ? { quitadas } : {}) };
}

/* ── Cambios desde el asistente (21-12-2026) ──────────────────────────────── */

/** Aplica un cambio del asistente a la lista de paquetes GUARDADA (sin
 *  resolver). Añadir mete la receta en las fijadas (y la saca de las quitadas);
 *  quitar la saca de las fijadas y, en un paquete con reglas, la apunta en las
 *  quitadas para que no vuelva a entrar sola. Sin paquete con ese id, lo crea. */
export function aplicarCambioDePaquete(paquetes: readonly PaqueteDeRecetas[], c: CambioDePaquete): PaqueteDeRecetas[] {
  const anadir = [...new Set(c.anadir ?? [])];
  const quitar = new Set((c.quitar ?? []).filter(id => !anadir.includes(id)));
  const previo = paquetes.find(p => p.id === c.id);
  if (!previo) {
    const nuevo: PaqueteDeRecetas = { id: c.id, nombre: c.nombre?.trim() || c.id, recipeIds: anadir, ...(c.comidas?.length ? { comidas: c.comidas } : {}) };
    return [...paquetes, nuevo];
  }
  const recipeIds = [...new Set([...previo.recipeIds.filter(id => !quitar.has(id)), ...anadir])];
  const quitadas = previo.reglas
    ? [...new Set([...(previo.quitadas ?? []).filter(id => !anadir.includes(id)), ...quitar])]
    : previo.quitadas;
  const { porComida: _soloEnMemoria, ...guardable } = previo;
  const cambiado: PaqueteDeRecetas = {
    ...guardable, recipeIds,
    ...(c.nombre?.trim() ? { nombre: c.nombre.trim() } : {}),
    ...(c.comidas ? { comidas: c.comidas } : {}),
    ...(quitadas?.length ? { quitadas } : {}),
  };
  if (c.comidas && !c.comidas.length) delete cambiado.comidas;
  if (!quitadas?.length) delete cambiado.quitadas;
  return paquetes.map(p => (p.id === c.id ? cambiado : p));
}

/** El paquete por id o por nombre (sin tildes ni mayúsculas). */
export function buscarPaquete(paquetes: readonly PaqueteDeRecetas[], clave: string): PaqueteDeRecetas | undefined {
  const n = normalizeStr(clave.trim());
  return paquetes.find(p => p.id === clave.trim()) ?? paquetes.find(p => normalizeStr(p.nombre.trim()) === n);
}

/** Adónde va «paquete» de una receta propuesta: el que existe con ese id o
 *  nombre, o uno nuevo con ese nombre. */
export function paqueteDestino(paquetes: readonly PaqueteDeRecetas[], clave: string): { id: string; nombre: string; nuevo: boolean } {
  const p = buscarPaquete(paquetes, clave);
  return p ? { id: p.id, nombre: p.nombre, nuevo: false } : { id: idDePaquete(clave, paquetes), nombre: clave.trim(), nuevo: true };
}
