// El recetario común y los alimentos propios de cada atleta (12-2026).
//
// Hasta aquí el asistente solo veía `get_food_library` (el banco por raciones)
// y las recetas que cada atleta se creó. No podía buscar en el recetario de
// Dani, ni corregir una receta, ni saber qué alimentos se ha guardado un
// atleta para colocarlos en su dieta.
//
// Editar NO escribe: crea una propuesta que Dani aprueba. Una receta importada
// vive en el índice empaquetado dentro de la app, así que su edición se
// superpone (`utils/recetarioVigente.ts`); una del coach es un documento suyo.
import { coachActual, createAiProposal, getAlimentosPersonales, getCatalogoAlimentos, getFavoritasDelCoach, getLimpiezaRecetario, getPaquetesDeRecetas, getRecetaPorId, getRecetario, getRecetasDeAtleta } from './datos.js';
import { paqueteDestino } from '../../utils/paquetesDeRecetas.js';
import { leerQueComprar, lineasDeCompra } from '../../utils/queComprar.js';
import { findProfile, toResult } from './comunes.js';
import { coincide, normalizar, paginar } from './comida.js';
import { macrosDeReceta } from '../../utils/macrosDeReceta.js';
import { grupoDeReceta, GRUPOS_DE_RECETA } from '../../utils/grupoDeReceta.js';
import { minutosDeReceta } from '../../utils/tiempoDeReceta.js';
import { nombreDeAlimento, type AlimentoCatalogo } from '../../utils/catalogoAlimentos.js';
import { calcularIngredientes, candidatosDe, emparejarRevisado, esIngredienteQueNoCuenta, propuestaDeRango } from '../../utils/recetaVinculada.js';
import { calcularAlimento, etiquetaDeBanco, TEXTO_DE_AVISO } from '../../utils/alimentoDesdeMacros.js';
import { parseBaseGrams } from '../../utils/conversionNutricional.js';
import { OWNER_RECETARIO_TODOS } from '../../db/recetasHidratacion.js';
import type { IngredienteVinculado, MealItem, Recipe, RecetaProposalPayload } from '../../types.js';

export const RECETAS_POR_PAGINA = 20;
const COMIDAS = ['', 'desayuno', 'media mañana', 'comida', 'merienda', 'cena'];

const esDelRecetario = (r: Pick<Recipe, 'ownerId'>): boolean => OWNER_RECETARIO_TODOS.includes(r.ownerId);

/** Los ingredientes de una receta, con gramos siempre que se sepan. */
export function ingredientesDe(r: Recipe): string[] {
  const vinculados = (r.vinculo?.ingredientes ?? []).filter(i => i.gramos > 0);
  if (vinculados.length > 0) {
    return vinculados.map(i => `${Math.round(i.gramos)} g ${r.ingredientsText?.[i.n]?.name ?? r.ingredients?.[i.n]?.foodLabel ?? 'ingrediente'}`);
  }
  if (r.ingredientsText?.length) return r.ingredientsText.map(i => (i.quantity > 0 ? `${Math.round(i.quantity)} g ${i.name}` : i.name));
  return (r.ingredients ?? []).map(i => `${i.quantity} × ${i.foodLabel}`);
}

export interface FichaDeReceta {
  id: string;
  nombre: string;
  origen: string;
  fuente?: string;
  grupo: string;
  kcal: number; p: number; hc: number; g: number;
  ingredientes: string[];
  etiquetas: string[];
}

export function fichaDeReceta(r: Recipe, favoritas: ReadonlySet<string>, editadas: ReadonlySet<string>): FichaDeReceta {
  const m = macrosDeReceta(r);
  const minutos = minutosDeReceta(r);
  const etiquetas = [
    favoritas.has(r.id) ? 'favorita tuya' : '',
    editadas.has(r.id) ? 'editada por ti' : '',
    r.basica ? 'básica' : '',
    minutos != null ? `${minutos} min` : '',
    r.tupper ? 'tupper' : '',
    ...(r.intakeTypes ?? []).map(n => COMIDAS[n]).filter(Boolean),
  ].filter(Boolean);
  return {
    id: r.id, nombre: r.name, origen: esDelRecetario(r) ? 'recetario' : r.puestaPorCoach ? 'privada (se la dejó Dani)' : r.ownerId === coachActual().uid ? 'tuya' : 'del atleta',
    ...(r.fuente ? { fuente: r.fuente } : {}), grupo: grupoDeReceta(r),
    kcal: Math.round(m.kcal), p: Math.round(m.p), hc: Math.round(m.hc), g: Math.round(m.g),
    ingredientes: ingredientesDe(r), etiquetas,
  };
}

export interface FiltroDeRecetario { texto?: string; grupo?: string; comida?: unknown; solo_favoritas?: unknown; id?: string; pagina?: unknown; athlete_email?: string }

/** El recetario común (lo que ve la app) más las recetas que Dani ha creado él. */
export async function recetarioEntero(): Promise<Recipe[]> {
  const [comun, tuyas] = await Promise.all([getRecetario(), getRecetasDeAtleta(coachActual().uid)]);
  return [...tuyas, ...comun];
}

export async function getRecetarioInfo(f: FiltroDeRecetario): Promise<string> {
  // Con atleta: solo SUS platos (los que se creó él y los que le dejó Dani).
  const atleta = f.athlete_email ? await findProfile(f.athlete_email) : null;
  if (f.athlete_email && !atleta) return toResult({ error: `No existe ningún cliente con email ${f.athlete_email}` });
  const [todas, favoritasLista, limpieza] = await Promise.all([atleta ? getRecetasDeAtleta(atleta.userId) : recetarioEntero(), getFavoritasDelCoach(), getLimpiezaRecetario()]);
  const favoritas = new Set(favoritasLista);
  const editadas = new Set(Object.entries(limpieza.ediciones ?? {}).filter(([, e]) => !!e).map(([id]) => id));

  if (f.id) {
    const enLista = todas.find(r => r.id === f.id);
    // La ficha entera (cantidades y pasos) está en el documento, no en el índice.
    const completa = (await getRecetaPorId(f.id)) ?? enLista;
    if (!completa) return toResult({ error: `No hay ninguna receta con id ${f.id}` });
    const receta = enLista ? { ...completa, ...enLista, stepsText: completa.stepsText, steps: completa.steps?.length ? completa.steps : enLista.steps } : completa;
    return toResult({
      receta: {
        ...fichaDeReceta(receta, favoritas, editadas),
        pasos: (receta.stepsText ?? []).map(p => p.description).concat(receta.stepsText?.length ? [] : receta.steps ?? []),
        ...(receta.queComprar?.length ? { que_comprar: lineasDeCompra(receta.queComprar) } : {}),
      },
      note: 'kcal y gramos de proteína (p), hidratos (hc) y grasa (g) de UNA ración. Para cambiarla: propose_receta_update con este id.',
    });
  }

  const grupo = (f.grupo ?? '').trim();
  if (grupo && !GRUPOS_DE_RECETA.some(g => coincide(g, grupo))) {
    return toResult({ error: `No conozco el grupo «${grupo}».`, grupos: GRUPOS_DE_RECETA });
  }
  const comida = Number(f.comida);
  const texto = (f.texto ?? '').trim();
  const lista = todas.filter(r =>
    (!texto || coincide(`${r.name} ${(r.ingredientsText ?? []).map(i => i.name).join(' ')} ${(r.ingredients ?? []).map(i => i.foodLabel).join(' ')}`, texto))
    && (!grupo || coincide(grupoDeReceta(r), grupo))
    && (!(comida >= 1 && comida <= 5) || (r.intakeTypes ?? []).includes(comida))
    && (f.solo_favoritas !== true || favoritas.has(r.id)));
  // Lo tuyo y tus favoritas, delante; dentro, por nombre.
  const peso = (r: Recipe) => (esDelRecetario(r) ? 0 : 2) + (favoritas.has(r.id) ? 1 : 0);
  lista.sort((a, b) => peso(b) - peso(a) || a.name.localeCompare(b.name, 'es'));
  const { trozo, pagina, paginas } = paginar(lista, f.pagina, RECETAS_POR_PAGINA);
  return toResult({
    total: todas.length, coinciden: lista.length, pagina, paginas,
    recetas: trozo.map(r => fichaDeReceta(r, favoritas, editadas)),
    ...(paginas > pagina ? { siguiente: `Hay más: repite con pagina=${pagina + 1}.` } : {}),
    note: (atleta ? 'Solo los platos de este atleta: los que se creó él («del atleta») y los que le dejó Dani («privada»). Nadie más los ve.' : 'El recetario común que ven los atletas (sin las retiradas) más las recetas que Dani ha creado («tuya»).') + ' kcal y gramos de proteína (p), hidratos (hc) y grasa (g) de UNA ración. Con «id» sale la ficha entera, con pasos.',
  });
}

// ── Proponer una receta ──────────────────────────────────────────────────────

type Por100g = { kcal?: unknown; p?: unknown; hc?: unknown; g?: unknown };
/** Del catálogo (`alimento`) o libre (`nombre` + `por100g`, p. ej. de una etiqueta). */
export interface IngredientePropuesto { alimento?: string; nombre?: string; por100g?: Por100g; gramos: number }
export interface RecetaPropuesta {
  id?: string; nombre?: string; ingredientes?: IngredientePropuesto[]; comidas?: unknown; pasos?: unknown; favorita?: unknown;
  /** Plato preparado, sin desglosar: lo que pone su etiqueta para UNA ración. */
  macros_por_racion?: Por100g; gramos_racion?: unknown;
  /** De dónde sale («Wetaca»). */
  origen?: unknown;
  /** Id o nombre del paquete en el que entra al aprobarla (si no existe, se crea). */
  paquete?: unknown;
  /** Apartado «Qué comprar»: [{ producto, marcas: [{ super, nombre }], mirar }]. Vacío lo quita. */
  que_comprar?: unknown;
}

/** Valores por 100 g escritos a mano: los tres macros entre 0 y 100 y que no sumen más de 100. */
function leerPor100g(v: Por100g | undefined): { kcal: number; p: number; hc: number; g: number } | null {
  if (!v || ![v.p, v.hc, v.g].every(x => esNumero(x) && x >= 0 && x <= 100)) return null;
  const [p, hc, g] = [v.p as number, v.hc as number, v.g as number];
  if (p + hc + g > 100.5) return null;
  const kcal = esNumero(v.kcal) && v.kcal > 0 ? v.kcal : p * 4 + hc * 4 + g * 9;
  return { kcal: Math.round(kcal * 10) / 10, p, hc, g };
}

const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Busca cada ingrediente en el catálogo por 100 g. Devuelve el vínculo o los problemas. */
export function vincularIngredientes(ingredientes: IngredientePropuesto[], catalogo: AlimentoCatalogo[]):
  { ok: true; vinculo: IngredienteVinculado[]; nombres: string[] } | { ok: false; issues: string[] } {
  const issues: string[] = [];
  const vinculo: IngredienteVinculado[] = [];
  const nombres: string[] = [];
  const porId = new Map(catalogo.map(a => [a.id, a]));
  const porNombre = new Map(catalogo.map(a => [normalizar(nombreDeAlimento(a)), a]));
  ingredientes.forEach((ing, n) => {
    const nombre = (ing?.alimento ?? ing?.nombre ?? '').trim();
    if (!nombre || !esNumero(ing.gramos) || ing.gramos <= 0 || ing.gramos > 2000) {
      issues.push(`ingredientes[${n}]: hace falta { alimento, gramos } o { nombre, por100g, gramos }, con gramos entre 1 y 2000 (recibido: ${JSON.stringify(ing)})`);
      return;
    }
    const gramos = Math.round(ing.gramos);
    if (ing.por100g !== undefined) {
      // Ingrediente libre: no está en el catálogo, vale lo que diga su etiqueta.
      const porCien = leerPor100g(ing.por100g);
      if (!porCien) { issues.push(`ingredientes[${n}] («${nombre}»): por100g necesita p, hc y g en gramos por 100 g, que no sumen más de 100.`); return; }
      vinculo.push({ n, alimentoId: `libre_${n}`, gramos, min: gramos, max: gramos, fijo: true, porCien });
      nombres.push(nombre);
      return;
    }
    if (esIngredienteQueNoCuenta(nombre)) {
      vinculo.push({ n, alimentoId: null, gramos, min: gramos, max: gramos, fijo: true });
      nombres.push(nombre);
      return;
    }
    const exacto = porId.get(nombre) ?? porNombre.get(normalizar(nombre));
    const hallado = exacto ?? (() => { const e = emparejarRevisado(nombre, catalogo); return e.confianza === 'alta' ? e.alimento : undefined; })();
    if (!hallado) {
      const candidatos = candidatosDe(nombre, catalogo).slice(0, 5).map(c => `${nombreDeAlimento(c.alimento)} [${c.alimento.id}]`);
      issues.push(candidatos.length
        ? `No sé con seguridad qué alimento es «${nombre}». Repite poniendo en «alimento» uno de estos (el nombre tal cual o el id entre corchetes): ${candidatos.join(' · ')}`
        : `«${nombre}» no está en el catálogo de alimentos: usa otro nombre más genérico.`);
      return;
    }
    const { kcal, p, hc, g } = hallado.porCien;
    vinculo.push({ n, alimentoId: hallado.id, gramos, ...propuestaDeRango(gramos, hallado), porCien: { kcal, p, hc, g } });
    nombres.push(nombreDeAlimento(hallado));
  });
  return issues.length ? { ok: false, issues } : { ok: true, vinculo, nombres };
}

const lineaDeMacros = (m: { kcal: number; p: number; hc: number; g: number }): string =>
  `${Math.round(m.kcal)} kcal · P ${Math.round(m.p)} · HC ${Math.round(m.hc)} · G ${Math.round(m.g)}`;

export async function proposeRecetaUpdate(input: RecetaPropuesta, rationale: string, chatId: string, soloPara?: string): Promise<string> {
  const issues: string[] = [];
  const coach = coachActual();
  // Con atleta, el plato es SUYO (`ownerId` = su UID): solo lo ve él y no entra
  // en el menú de nadie más. Es como la app ya separa las recetas de cada uno.
  const atleta = soloPara ? await findProfile(soloPara) : null;
  if (soloPara && !atleta) return toResult({ valid: false, issues: [`No existe ningún cliente con email ${soloPara}`] });
  let previa: Recipe | null = null;
  let origen: RecetaProposalPayload['origen'] = 'nueva';
  if (input.id) {
    const delIndice = (await getRecetario()).find(r => r.id === input.id);
    previa = delIndice ?? (await getRecetaPorId(input.id));
    if (!previa) return toResult({ valid: false, issues: [`No hay ninguna receta con id ${input.id}: búscala con get_recetario.`] });
    if (esDelRecetario(previa)) origen = 'recetario';
    else if (previa.ownerId === coach.uid || (atleta && previa.ownerId === atleta.userId)) origen = 'coach';
    else return toResult({ valid: false, issues: ['Esa receta es de un atleta, no del recetario: para cambiarla pasa su athlete_email.'] });
    if (atleta && previa.ownerId !== atleta.userId) return toResult({ valid: false, issues: [`Esa receta no es de ${atleta.displayName ?? soloPara}. Para dejarle una copia solo a él, crea una nueva (sin id) con athlete_email.`] });
  }
  const fuente = typeof input.origen === 'string' ? input.origen.trim() : '';
  const escrito = (input.nombre ?? previa?.name ?? '').trim();
  if (!escrito) issues.push('Falta «nombre».');
  // El origen va delante del nombre: así se ve en todas las pantallas sin tocar ninguna.
  const nombre = fuente && escrito && !normalizar(escrito).includes(normalizar(fuente)) ? `${fuente} · ${escrito}` : escrito;
  const plato = input.macros_por_racion;
  if (plato !== undefined) {
    const gramos = Number(input.gramos_racion);
    const [p, hc, g] = [plato.p, plato.hc, plato.g];
    if (origen === 'recetario') issues.push('macros_por_racion es para platos tuyos o de un atleta, no para una receta del recetario común.');
    else if (Array.isArray(input.ingredientes) && input.ingredientes.length > 0) issues.push('Usa «ingredientes» o «macros_por_racion», no los dos.');
    else if (!(gramos > 0 && gramos <= 3000) || ![p, hc, g].every(x => esNumero(x) && x >= 0) || (p as number) + (hc as number) + (g as number) > gramos) {
      issues.push('macros_por_racion necesita p, hc y g en gramos de UNA ración y «gramos_racion» (lo que pesa el plato), sin que los macros sumen más que el peso.');
    } else {
      // Un plato entero es un único ingrediente libre que pesa la ración: así el
      // diario lo apunta con sus gramos y sus macros de etiqueta, sin estimar.
      const kcal = esNumero(plato.kcal) && plato.kcal > 0 ? plato.kcal : (p as number) * 4 + (hc as number) * 4 + (g as number) * 9;
      const por = (x: number) => Math.round((x / gramos) * 1000) / 10;
      input = { ...input, ingredientes: [{ nombre: escrito, gramos, por100g: { kcal: por(kcal), p: por(p as number), hc: por(hc as number), g: por(g as number) } }] };
    }
  }
  const hayIngredientes = Array.isArray(input.ingredientes) && input.ingredientes.length > 0;
  if (!input.id && !hayIngredientes && plato === undefined) issues.push('Una receta nueva necesita «ingredientes» ([{ alimento, gramos }] del catálogo o [{ nombre, por100g, gramos }] libres) o «macros_por_racion» con «gramos_racion».');
  if (atleta && input.favorita !== undefined) issues.push('«favorita» es para tus recetas y las del recetario, no para el plato de un atleta.');
  const comidas = Array.isArray(input.comidas) ? [...new Set(input.comidas.map(Number))].sort() : undefined;
  if (comidas && !comidas.every(n => Number.isInteger(n) && n >= 1 && n <= 5)) issues.push('«comidas» son números del 1 al 5 (1 desayuno, 2 media mañana, 3 comida, 4 merienda, 5 cena).');
  const pasos = Array.isArray(input.pasos) ? input.pasos.filter((x): x is string => typeof x === 'string' && !!x.trim()) : undefined;
  let compra: ReturnType<typeof leerQueComprar> | null = null;
  if (input.que_comprar !== undefined) {
    compra = leerQueComprar(input.que_comprar);
    if (compra.ok === false) issues.push(...compra.issues);
  }
  const favorita = typeof input.favorita === 'boolean' ? input.favorita : undefined;
  const clavePaquete = typeof input.paquete === 'string' ? input.paquete.trim() : '';
  if (clavePaquete && atleta) issues.push('«paquete» es para tus recetas y las del recetario, no para el plato de un atleta.');

  const campos: RecetaProposalPayload['campos'] = { name: nombre };
  const avisos: string[] = [];
  let despues: { kcal: number; p: number; hc: number; g: number } | null = null;
  let ingredientesNuevos: string[] = [];
  if (hayIngredientes) {
    const v = vincularIngredientes(input.ingredientes!, await getCatalogoAlimentos());
    if (v.ok === false) issues.push(...v.issues);
    else {
      const sinPeso = v.vinculo.filter(i => i.alimentoId !== null);
      const total = calcularIngredientes(sinPeso, new Map(sinPeso.map(i => [i.alimentoId!, { id: i.alimentoId!, nombre: '', porCien: i.porCien! }])));
      if (total.ok === false || total.kcal <= 0) issues.push('Con esos ingredientes la receta no suma calorías.');
      else {
        despues = total;
        campos.vinculo = { ingredientes: v.vinculo, calculadoEn: new Date().toISOString() };
        campos.ingredientsText = input.ingredientes!.map((ing, n) => ({ name: v.nombres[n], quantity: Math.round(ing.gramos) }));
        campos.macros = { carb: total.hc, prot: total.p, fat: total.g };
        campos.kcal = total.kcal;
        campos.weight = v.vinculo.reduce((s, i) => s + i.gramos, 0);
        ingredientesNuevos = campos.ingredientsText.map(i => `${i.quantity} g ${i.name}`);
      }
    }
  }
  if (issues.length) return toResult({ valid: false, issues, note: 'Corrige esto y vuelve a llamar a propose_receta_update.' });

  if (comidas) {
    if (origen === 'recetario') avisos.push('Para qué comidas vale una receta del recetario se cambia en Biblioteca › Recetas: aquí no se toca.');
    else campos.intakeTypes = comidas;
  }
  if (pasos?.length) {
    if (origen === 'recetario') avisos.push('Los pasos de una receta del recetario no se cambian desde aquí.');
    else campos.stepsText = pasos.map((description, i) => ({ position: i + 1, description }));
  }
  if (compra?.ok) {
    if (origen === 'recetario') avisos.push('«Qué comprar» no se cambia en una receta del recetario común.');
    else if (JSON.stringify(compra.productos) !== JSON.stringify(previa?.queComprar ?? [])) campos.queComprar = compra.productos;
  }
  if (fuente && fuente !== previa?.fuente) {
    if (origen === 'recetario') avisos.push('El origen no se cambia en una receta del recetario común.');
    else campos.fuente = fuente;
  }
  if (atleta && !previa) campos.puestaPorCoach = true;
  const cambiaAlgo = hayIngredientes || !previa || nombre !== previa.name || campos.intakeTypes || campos.stepsText || campos.queComprar || campos.fuente;
  let destino = clavePaquete && !atleta ? paqueteDestino(await getPaquetesDeRecetas(), clavePaquete) : null;
  if (destino && !destino.nuevo && input.id && (await getPaquetesDeRecetas()).find(p => p.id === destino!.id)?.recipeIds.includes(input.id)) {
    avisos.push(`Ya estaba en el paquete «${destino.nombre}».`);
    destino = null;
  }
  if (!cambiaAlgo && favorita === undefined && !destino) return toResult({ valid: false, issues: ['La propuesta no cambia nada de la receta.'] });

  const cambios: string[] = [];
  if (previa && nombre !== previa.name) cambios.push(`Nombre: ${previa.name} → ${nombre}`);
  if (despues) {
    cambios.push(previa ? `Una ración: ${lineaDeMacros(macrosDeReceta(previa))} → ${lineaDeMacros(despues)}` : `Una ración: ${lineaDeMacros(despues)}`);
    if (previa) cambios.push(`Antes: ${ingredientesDe(previa).join(', ') || 'sin cantidades'}`);
    cambios.push(`${previa ? 'Después' : 'Ingredientes'}: ${ingredientesNuevos.join(', ')}`);
  }
  if (campos.queComprar) cambios.push(campos.queComprar.length ? `Qué comprar: ${campos.queComprar.map(p => p.producto).join(', ')}` : 'Se quita el apartado «Qué comprar»');
  if (destino) cambios.push(`Entra en el paquete «${destino.nombre}»${destino.nuevo ? ' (paquete nuevo)' : ''}`);
  if (favorita !== undefined) cambios.push(favorita ? 'Pasa a ser favorita tuya: el generador de menús la adelanta' : 'Deja de ser favorita tuya');
  if (atleta) {
    const quien = atleta.displayName ?? soloPara;
    if (!previa) cambios.unshift(`Plato solo para ${quien}${fuente ? ` · origen: ${fuente}` : ''}`);
    avisos.push(`Solo lo ve ${quien}: le sale en «Mis recetas», en el buscador de su diario y puede entrar en su menú. No entra en el menú ni en el recetario de nadie más. Queda como receta suya: él puede editarla o borrarla.`);
    if (plato !== undefined) avisos.push('Va como plato entero con los macros de su etiqueta. El menú semanal puede servirlo a otra ración (×0,75, ×1,25…) para cuadrar la comida.');
  } else if (origen !== 'recetario') avisos.push('Las recetas tuyas entran en el generador de menús y en el editor de menú semanal; los atletas no las ven en su pestaña Recetario.');
  else if (cambiaAlgo) avisos.push('La edición se ve en las apps que tengan la versión publicada con este cambio; las instalaciones viejas siguen viendo la receta original.');

  const payload: RecetaProposalPayload = {
    origen, ...(input.id ? { recetaId: input.id } : {}),
    campos: cambiaAlgo ? campos : { name: nombre },
    ...(favorita !== undefined ? { favorita } : {}),
    ...(atleta && !previa ? { ownerUid: atleta.userId } : {}),
    ...(destino ? { paquete: { id: destino.id, nombre: destino.nombre } } : {}),
  };
  const summary = `Receta «${nombre}»${previa ? ' (edición)' : ' (nueva)'}${despues ? ` · ${lineaDeMacros(despues)}` : ''}${favorita ? ' · favorita' : ''}${destino ? ` · paquete ${destino.nombre}` : ''}`;
  const proposal = await createAiProposal({
    athleteId: atleta ? atleta.email : coach.email, kind: 'receta', status: 'proposed', chatId, summary: atleta ? `${summary} · solo para ${atleta.displayName ?? soloPara}` : summary, rationale: rationale || '',
    payload, cambios, ...(input.id ? { baseEntityId: input.id } : {}), createdAt: new Date().toISOString(),
  });
  return toResult({
    proposalCreated: true, proposalId: proposal.id, receta: nombre,
    ...(despues ? { unaRacion: { kcal: despues.kcal, p: despues.p, hc: despues.hc, g: despues.g }, ingredientes: ingredientesNuevos } : {}),
    cambios, ...(avisos.length ? { avisos } : {}),
    note: 'Propuesta creada: no cambia nada hasta que Dani la apruebe, y se puede deshacer.',
  });
}

// ── Alimentos propios del atleta ─────────────────────────────────────────────

export interface AlimentoResumido {
  id: string; nombre: string; grupo: string; gramosPorRacion: number | null;
  por100g: { kcal: number; p: number; hc: number; g: number } | null;
}

export function resumirAlimento(f: MealItem): AlimentoResumido {
  return {
    id: f.id, nombre: f.label, grupo: f.category,
    gramosPorRacion: f.gramosPorIntercambio ?? parseBaseGrams(f.label) ?? null,
    por100g: f.porCien ? { kcal: f.porCien.kcal, p: f.porCien.prot, hc: f.porCien.hc, g: f.porCien.grasa } : null,
  };
}

export async function getAlimentosAtleta(email: string, texto?: string): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const todos = await getAlimentosPersonales(email);
  const filtro = (texto ?? '').trim();
  const lista = todos.filter(f => !filtro || coincide(f.label, filtro)).sort((a, b) => a.label.localeCompare(b.label, 'es'));
  return toResult({
    total: todos.length, ...(filtro ? { buscado: filtro, coinciden: lista.length } : {}),
    alimentos: lista.map(resumirAlimento),
    note: 'Alimentos que el atleta se ha guardado él. «por100g» es lo que pone la etiqueta (kcal y gramos de proteína, hidratos y grasa); null = no la guardó y solo se puede colocar por raciones. Para ponerlo en su dieta: propose_diet_update con { alimento_propio_id, gramos }.',
  });
}

export interface AlimentoPropuesto { nombre?: string; por100g?: { kcal?: unknown; p?: unknown; hc?: unknown; g?: unknown }; unidad?: unknown }

export async function proposeAlimentoAtleta(email: string, input: AlimentoPropuesto, rationale: string, chatId: string): Promise<string> {
  const perfil = await findProfile(email);
  if (!perfil) return toResult({ error: `No existe ningún cliente con email ${email}` });
  const issues: string[] = [];
  const nombre = (input.nombre ?? '').trim();
  if (!nombre) issues.push('Falta «nombre» (como lo buscaría el atleta: «Pan de centeno Hacendado»).');
  const { p, hc, g } = input.por100g ?? {};
  if (![p, hc, g].every(v => esNumero(v) && v >= 0 && v <= 100)) {
    issues.push(`por100g necesita p, hc y g en gramos por 100 g, entre 0 y 100 (recibido: ${JSON.stringify(input.por100g)})`);
  } else if ((p as number) + (hc as number) + (g as number) > 100.5) {
    issues.push('Proteína, hidratos y grasa suman más de 100 g por 100 g: revisa la etiqueta (¿son datos por ración?).');
  }
  if (issues.length) return toResult({ valid: false, issues, note: 'Corrige esto y vuelve a llamar a propose_alimento_atleta.' });

  const macros = { hc: hc as number, prot: p as number, grasa: g as number };
  const declaradas = input.por100g?.kcal;
  const kcal = esNumero(declaradas) && declaradas > 0 ? declaradas : macros.prot * 4 + macros.hc * 4 + macros.grasa * 9;
  const calculo = calcularAlimento({ kcal, ...macros });
  if (calculo.avisos.includes('sin-datos') || !(calculo.gramosPorIntercambio > 0)) {
    return toResult({ valid: false, issues: ['Con esos datos el alimento no aporta nada: no hay ración que calcular.'] });
  }
  const unidad = input.unidad === 'ml' ? 'ml' : 'g';
  const alimento: Omit<MealItem, 'id'> = {
    mode: 'OMNIVORO', category: calculo.category, label: etiquetaDeBanco(nombre, calculo.gramosPorIntercambio, unidad),
    porCien: { kcal: Math.round(kcal), ...macros }, gramosPorIntercambio: calculo.gramosPorIntercambio,
  };
  const actuales = await getAlimentosPersonales(email);
  const gemelo = actuales.find(f => f.label.trim().toLowerCase() === alimento.label.trim().toLowerCase());
  if (gemelo) return toResult({ proposalCreated: false, yaExiste: true, alimento: resumirAlimento(gemelo), note: 'Ya tiene ese alimento guardado: úsalo con su id.' });

  const summary = `Alimento propio «${nombre}» · por 100 ${unidad}: ${Math.round(kcal)} kcal · P ${macros.prot} · HC ${macros.hc} · G ${macros.grasa}`;
  const proposal = await createAiProposal({
    athleteId: email, kind: 'alimentoAtleta', status: 'proposed', chatId, summary, rationale: rationale || '',
    payload: { alimento }, cambios: [`Se añade a sus alimentos: ${alimento.label}`], createdAt: new Date().toISOString(),
  });
  const avisos = calculo.avisos.map(a => TEXTO_DE_AVISO[a]);
  return toResult({
    proposalCreated: true, proposalId: proposal.id, etiqueta: alimento.label, grupo: alimento.category,
    por100g: { kcal: Math.round(kcal), p: macros.prot, hc: macros.hc, g: macros.grasa },
    ...(avisos.length ? { avisos } : {}),
    note: `Propuesta creada: el alimento aparece en su buscador cuando Dani la apruebe. Si además quieres colocarlo YA en una dieta, no hace falta esperar: en propose_diet_update usa { producto: { nombre, por100g }, gramos }.`,
  });
}
