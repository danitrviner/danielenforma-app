import type { IngredienteVinculado, Macros, Palanca, Recipe } from '../types.js';
import type { AlimentoCatalogo } from './catalogoAlimentos.js';
import { nombreDeAlimento } from './catalogoAlimentos.js';
import { ajustarReceta } from './ajusteDeReceta.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Los platos de un cliente (12-2026)

   Dani: «que las recetas se adapten al cliente y no el cliente a las recetas».
   El cliente cuenta lo que come («leche con cereales y proteína»); eso se monta
   como un plato SUYO (`Recipe` con `ownerId` = su UID y `puestaPorCoach`), con
   cada ingrediente enlazado al catálogo y un papel:

     · fijo      → siempre esos gramos (el vaso de leche, la lata de atún)
     · se ajusta → el generador lo sube o baja para llegar a los gramos de esa
                   comida (el arroz, el pollo), entre un mínimo y un máximo

   Aquí va la forma editable del plato y su paso a receta. El ajuste a un
   objetivo es el de siempre (`ajusteDeReceta`).
   ═══════════════════════════════════════════════════════════════════════════ */

export interface IngredienteDelPlato {
  nombre: string;
  alimentoId: string;
  gramos: number;
  porCien: { kcal: number; p: number; hc: number; g: number };
  /** Se ajusta al objetivo de la comida; si no, va siempre con esos gramos. */
  ajustable: boolean;
  min: number;
  max: number;
}

export interface PlatoDelCliente {
  id?: string;
  nombre: string;
  /** 1 desayuno · 2 media mañana · 3 comida · 4 merienda · 5 cena. Vacío = cualquiera. */
  comidas: number[];
  ingredientes: IngredienteDelPlato[];
  /** Lo montó el coach (o el asistente) para él; si no, lo creó él en su diario. */
  delCoach: boolean;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const a5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** El macro que más pesa en ese alimento: es el que mueve cuando se ajusta. */
export function palancaDe(porCien: { p: number; hc: number; g: number }): Palanca {
  const e: [Palanca, number][] = [['proteina', porCien.p * 4], ['hc', porCien.hc * 4], ['grasa', porCien.g * 9]];
  return e.sort((a, b) => b[1] - a[1])[0][0];
}

/** ¿Es de los que se ajustan solos? Los que son casi todo de un macro (arroz, pollo, aceite). */
function ajustablePorDefecto(porCien: { p: number; hc: number; g: number }): boolean {
  const e = [porCien.p * 4, porCien.hc * 4, porCien.g * 9];
  const total = e[0] + e[1] + e[2];
  return total > 0 && Math.max(...e) / total >= 0.6;
}

export function rangoDe(gramos: number): { min: number; max: number } {
  return { min: Math.min(gramos, a5(gramos * 0.5)), max: Math.max(gramos, a5(gramos * 2)) };
}

export function ingredienteDe(a: AlimentoCatalogo, gramos: number): IngredienteDelPlato {
  const { kcal, p, hc, g } = a.porCien;
  return { nombre: nombreDeAlimento(a), alimentoId: a.id, gramos, porCien: { kcal, p, hc, g }, ajustable: ajustablePorDefecto(a.porCien), ...rangoDe(gramos) };
}

/** Poner otros gramos mueve también el rango, que va con ellos. */
export function conGramos(i: IngredienteDelPlato, gramos: number): IngredienteDelPlato {
  const g = Math.max(1, Math.round(gramos));
  return { ...i, gramos: g, ...rangoDe(g) };
}

export function totalDelPlato(ings: readonly Pick<IngredienteDelPlato, 'gramos' | 'porCien'>[]): Macros {
  let kcal = 0, p = 0, hc = 0, g = 0;
  for (const i of ings) {
    const f = i.gramos / 100;
    kcal += i.porCien.kcal * f; p += i.porCien.p * f; hc += i.porCien.hc * f; g += i.porCien.g * f;
  }
  return { kcal: Math.round(kcal), p: r1(p), hc: r1(hc), g: r1(g) };
}

function vinculoDe(plato: PlatoDelCliente): IngredienteVinculado[] {
  return plato.ingredientes.map((i, n) => (i.ajustable
    ? { n, alimentoId: i.alimentoId, gramos: i.gramos, min: Math.min(i.min, i.gramos), max: Math.max(i.max, i.gramos), palanca: palancaDe(i.porCien), porCien: i.porCien }
    : { n, alimentoId: i.alimentoId, gramos: i.gramos, min: i.gramos, max: i.gramos, fijo: true, porCien: i.porCien }));
}

export type CamposDelPlato = Pick<Recipe, 'name' | 'ingredientsText' | 'macros' | 'kcal' | 'weight' | 'intakeTypes' | 'vinculo'>;

/** Lo que el plato cambia de una receta: nombre, ingredientes, números y comidas.
 *  Es lo que se escribe al editar una que ya existe (lo demás —pasos, dueño— no se toca)
 *  y lo que se le pone a una propuesta del asistente retocada antes de aprobarla. */
export function camposDelPlato(plato: PlatoDelCliente, ahora = new Date()): CamposDelPlato {
  const t = totalDelPlato(plato.ingredientes);
  return {
    name: plato.nombre.trim(),
    ingredientsText: plato.ingredientes.map(i => ({ name: i.nombre, quantity: i.gramos })),
    macros: { carb: Math.round(t.hc), prot: Math.round(t.p), fat: Math.round(t.g) },
    kcal: t.kcal,
    weight: plato.ingredientes.reduce((s, i) => s + i.gramos, 0),
    // Vacío = cualquier comida. Va siempre, para que al editar se pueda desmarcar.
    intakeTypes: [...plato.comidas].sort((a, b) => a - b),
    vinculo: { ingredientes: vinculoDe(plato), calculadoEn: ahora.toISOString() },
  };
}

/** La receta que se guarda entre las del atleta cuando el plato es nuevo. */
export function recetaDelPlatoDelCliente(plato: PlatoDelCliente, ownerUid: string, ahora = new Date()): Omit<Recipe, 'id'> {
  return {
    ownerId: ownerUid,
    categories: [], ingredients: [], extras: [], steps: [],
    ...camposDelPlato(plato, ahora),
    ...(plato.delCoach ? { puestaPorCoach: true } : {}),
  };
}

/** Una receta del atleta, en forma editable. null si no trae cada ingrediente
 *  enlazado con sus valores por 100 g (las antiguas del diario sin gramos). */
export function platoDeReceta(r: Pick<Recipe, 'name'> & Partial<Pick<Recipe, 'id' | 'vinculo' | 'ingredientsText' | 'intakeTypes' | 'puestaPorCoach'>>): PlatoDelCliente | null {
  const ings = r.vinculo?.ingredientes;
  if (!ings || ings.length === 0) return null;
  const ingredientes: IngredienteDelPlato[] = [];
  for (const i of ings) {
    if (i.alimentoId === null) continue; // sal, agua: no cuentan
    if (!i.porCien) return null;
    ingredientes.push({
      nombre: r.ingredientsText?.[i.n]?.name ?? `Ingrediente ${i.n + 1}`,
      alimentoId: i.alimentoId, gramos: i.gramos, porCien: i.porCien,
      ajustable: !!i.palanca && !i.fijo, min: i.min, max: i.max,
    });
  }
  if (ingredientes.length === 0) return null;
  return { ...(r.id ? { id: r.id } : {}), nombre: r.name, comidas: [...(r.intakeTypes ?? [])], ingredientes, delCoach: !!r.puestaPorCoach };
}

export interface PlatoAdaptado {
  /** Gramos de cada ingrediente, en el orden del plato. */
  gramos: number[];
  total: Macros;
  /** Cada macro queda dentro de la tolerancia del objetivo. */
  encaja: boolean;
  /** Ningún ingrediente se ajusta: el plato va siempre igual. */
  rigido: boolean;
}

/** Cómo le queda ese plato en una comida con ese objetivo. */
export function adaptadoA(plato: PlatoDelCliente, objetivo: Pick<Macros, 'p' | 'hc' | 'g'>): PlatoAdaptado {
  const v = vinculoDe(plato);
  const res = ajustarReceta(v, objetivo, plato.ingredientes.map(i => i.nombre));
  const gramos = v.map(i => res.gramos.find(g => g.n === i.n)?.gramos ?? i.gramos);
  return {
    gramos,
    total: totalDelPlato(plato.ingredientes.map((i, n) => ({ gramos: gramos[n], porCien: i.porCien }))),
    encaja: res.encaja,
    rigido: !plato.ingredientes.some(i => i.ajustable),
  };
}

/** Lo que se le pide al asistente: sacar platos suyos de lo que cuenta el cliente. */
export function peticionDePlatos(a: {
  nombre: string; email: string;
  /** Lo que ha contado (el audio, ya en texto). */
  cuenta: string;
  /** Lo que dijo en su alta que come siempre, por comida. */
  alta?: { comida: string; dice: string }[];
  /** Los platos que ya tiene, para no repetirlos. */
  yaTiene?: string[];
}): string {
  const alta = (a.alta ?? []).filter(x => x.dice.trim());
  return [
    `${a.nombre} (${a.email}) me ha contado lo que come. Quiero que sus recetas se adapten a él: monta cada plato que nombra como plato PRIVADO suyo, con propose_receta_update y «athlete_email».`,
    'Un plato por cada cosa que dice que come, con su nombre tal como él lo llama, los ingredientes del catálogo con los gramos de una ración normal y «comidas» con la comida en la que lo toma. No inventes platos que no nombra ni le añadas ingredientes que no dice. Si falta un dato para montar uno (no sé qué cereales, qué pan), móntalo con lo más habitual y dímelo al final en una línea.',
    a.yaTiene?.length ? `Ya tiene estos platos suyos, no los repitas: ${a.yaTiene.join(', ')}.` : '',
    `Lo que me ha contado:\n«${a.cuenta.trim()}»`,
    alta.length ? `Y en su alta dijo que come siempre:\n${alta.map(x => `- ${x.comida}: «${x.dice.trim()}»`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}
