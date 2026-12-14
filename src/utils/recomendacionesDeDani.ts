import type { DietType } from '../types.js';
import { normalizeStr } from './foodPrefs.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Las recomendaciones de Dani (12-2026)

   Dani: «más legumbres, más fibra, menos carne… que venga incluido en el
   repaso. Que se le diga tanto el progresivo como el objetivo final, que lo
   valore él y lo pueda elegir. Si dice que no, manda el atleta».

   Cada recomendación tiene uno o dos niveles: «para empezar» (suave) y
   «objetivo» (donde debería acabar). El atleta elige nivel o «no», y el coach
   lo ve en su ficha. Se guarda en `AthleteNutritionConfig.recomendaciones`.

   De dónde salen las cifras (bóveda, Nutricion/fibra-y-legumbres-… y
   saciedad-en-la-practica-…): fibra ≥ 30 g/día repartida en «5 piezas»
   (legumbre, verdura, fruta entera, cereal integral, frutos secos); legumbre
   empezando en 2-3 veces por semana y subiendo. El recetario no trae gramos de
   fibra, así que se trabaja por piezas, no por gramos.

   OJO: «menos carne» solo tiene el nivel de empezar, y así se queda: Dani
   decidió (10-12-2026) dejarla sin objetivo. No hay tope de carne en la
   bóveda y no se le enseña al atleta una cifra inventada.

   El generador todavía NO aplica estas cuotas (bloque de motores, pendiente):
   aquí solo se recogen y se enseñan.

   Lógica pura: sin Firestore ni React.
   ═══════════════════════════════════════════════════════════════════════════ */

export type RecomId = 'legumbre' | 'carne' | 'fruta' | 'verdura' | 'integral' | 'frutosSecos';
export type NivelDeRecom = 'no' | 'empezar' | 'objetivo';
export type RecomendacionesDelAtleta = Partial<Record<RecomId, NivelDeRecom>>;

export interface Recomendacion {
  id: RecomId;
  icono: string;
  titulo: string;
  /** «Dani · sobre las legumbres». */
  sobre: string;
  porque: string;
  empezar: string;
  /** Sin objetivo, la recomendación es de «sí o no». */
  objetivo?: string;
  /** Alimentos con los que se reconoce (para saber si el atleta ya los quitó). */
  alimentos: string[];
  /** Lo que Dani le dice a quien la está rechazando en el repaso. */
  nota: string;
}

export const RECOMENDACIONES: Recomendacion[] = [
  {
    id: 'legumbre', icono: 'grain', titulo: 'Legumbre', sobre: 'las legumbres',
    porque: 'Fibra y proteína en el mismo plato, y llena mucho.',
    empezar: '2-3 veces a la semana', objetivo: 'Casi a diario',
    alimentos: ['lenteja', 'garbanzo', 'alubia'],
    nota: 'Es de lo que más llena con menos calorías y de donde más fibra sacas. Si te sienta pesada suele ser por comer poca: se empieza con media ración y el cuerpo se acostumbra en un par de semanas.',
  },
  {
    id: 'carne', icono: 'swap_horiz', titulo: 'Menos carne', sobre: 'la carne',
    porque: 'Cambiar parte de la carne por legumbre o pescado.',
    empezar: 'Cambiar 1 ración a la semana',
    alimentos: ['ternera', 'vacuno', 'cerdo', 'lomo'],
    nota: 'No hace falta quitarla. Con cambiar una ración a la semana por legumbre o pescado ya comes más fibra y menos grasa saturada.',
  },
  {
    id: 'fruta', icono: 'nutrition', titulo: 'Fruta entera', sobre: 'la fruta',
    porque: 'Entera llena más que en zumo.',
    empezar: '2-3 piezas al día',
    alimentos: [],
    nota: 'La fruta entera llena bastante más que el zumo con las mismas calorías. Dos o tres piezas al día y ya tienes media fibra hecha.',
  },
  {
    id: 'verdura', icono: 'eco', titulo: 'Verdura', sobre: 'la verdura',
    porque: 'Medio plato de verdura: comes más cantidad con menos calorías.',
    empezar: 'En la comida y en la cena',
    alimentos: ['calabacín', 'berenjena', 'espinaca', 'brócoli', 'coliflor'],
    nota: 'La verdura es lo que te deja comer plato lleno sin pasarte de calorías. No tiene que ser ensalada: en crema, salteada o dentro del guiso cuenta igual.',
  },
  {
    id: 'integral', icono: 'bakery_dining', titulo: 'Integral', sobre: 'lo integral',
    porque: 'Pan, arroz o pasta integral en vez de blanco.',
    empezar: 'En 1-2 comidas al día',
    alimentos: [],
    nota: 'Mismo plato, más fibra. Empieza por el pan, que es donde menos se nota.',
  },
  {
    id: 'frutosSecos', icono: 'psychiatry', titulo: 'Frutos secos o semillas', sobre: 'los frutos secos',
    porque: 'Grasa con fibra. Medida, no a ojo.',
    empezar: 'Un puñado al día',
    alimentos: ['nuez', 'nueces', 'almendra', 'cacahuete', 'anacardo', 'avellana', 'pistacho'],
    nota: 'Un puñado al día, medido. Es la grasa que además te da fibra.',
  },
];

const POR_ID = new Map(RECOMENDACIONES.map(r => [r.id, r]));
export const recomendacion = (id: RecomId): Recomendacion => POR_ID.get(id)!;

/** Las que tienen sentido para su tipo de dieta: a quien no come carne no se le
 *  recomienda comer menos. */
export function recomendacionesPara(dietType: DietType | string | undefined): Recomendacion[] {
  const sinCarne = dietType === 'vegano' || dietType === 'vegetariano';
  return RECOMENDACIONES.filter(r => !(sinCarne && r.id === 'carne'));
}

/** Lo que significa un nivel, con sus palabras: «2-3 veces a la semana». */
export function textoDeNivel(r: Recomendacion, nivel: NivelDeRecom | undefined): string {
  if (!nivel || nivel === 'no') return 'No entra';
  return nivel === 'objetivo' && r.objetivo ? r.objetivo : r.empezar;
}

/** De dónde parte la pantalla: todo «para empezar», menos lo que ya dijo que no
 *  quiere (todos los alimentos de esa recomendación están en «no me gusta») y
 *  lo que rechazó expresamente en el repaso. Lo que ya tuviera elegido manda. */
export function recomendacionesDePartida(
  dietType: DietType | string | undefined,
  noGustan: readonly string[],
  rechazadas: readonly RecomId[] = [],
  ya: RecomendacionesDelAtleta = {},
): Record<string, NivelDeRecom> {
  const no = noGustan.map(normalizeStr).filter(Boolean);
  const quitado = (a: string) => { const n = normalizeStr(a); return no.some(x => x.includes(n) || n.includes(x)); };
  const out: Record<string, NivelDeRecom> = {};
  for (const r of recomendacionesPara(dietType)) {
    const todoFuera = r.id !== 'carne' && r.alimentos.length > 0 && r.alimentos.every(quitado);
    out[r.id] = ya[r.id] ?? (rechazadas.includes(r.id) || todoFuera ? 'no' : 'empezar');
  }
  return out;
}

/** «4 de 6 · legumbre 2-3 veces a la semana…», para la ficha del coach. */
export function resumenDeRecomendaciones(elegidas: RecomendacionesDelAtleta | undefined): { si: string[]; no: string[] } {
  const si: string[] = [];
  const no: string[] = [];
  for (const r of RECOMENDACIONES) {
    const nivel = elegidas?.[r.id];
    if (!nivel) continue;
    if (nivel === 'no') no.push(r.titulo);
    else si.push(`${r.titulo}: ${textoDeNivel(r, nivel).toLowerCase()}`);
  }
  return { si, no };
}
