import type { BodyweightLog } from '../types.js';
import { addDays } from './trainingWeek.js';
import { pesoRepresentativo } from './verificacionObjetivo.js';

/* ═══════════════════════════════════════════════════════════════════════════
   El peso del que sale el plan (29-12-2026)

   La proyección de una fase arranca del peso con el que el atleta la empezó.
   Hasta hoy ese peso solo se leía de los pesajes de los 7 primeros días de la
   fase: quien no se pesó justo esa semana se quedaba SIN proyección —la hoja
   salía con las semanas en blanco aunque el plan estuviera creado y hubiera
   decenas de pesajes alrededor—. Pasaba con 5 de los 17 atletas con plan.

   Un plan creado se traza siempre. Si falta el pesaje de la primera semana se
   usa, por este orden, lo más parecido a «lo que pesaba al empezar»:
     1 · los pesajes de la primera semana (lo de siempre);
     2 · el último pesaje de las dos semanas anteriores (el que vio el coach
         al montar el plan);
     3 · el primer pesaje de las dos semanas siguientes;
     4 · el peso del alta;
     5 · el pesaje más cercano al inicio, esté donde esté.
   ═══════════════════════════════════════════════════════════════════════════ */

export type OrigenDelArranque = 'primera-semana' | 'antes' | 'despues' | 'alta' | 'cercano';

type Pesaje = Pick<BodyweightLog, 'date' | 'weight'>;

/** Cuánto antes o después del inicio se acepta un pesaje como «el del arranque». */
export const DIAS_DE_MARGEN_ARRANQUE = 14;

const dias = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86_400_000);
const entre = (pesos: readonly Pesaje[], desde: string, hasta: string) =>
  pesos.filter(w => w.date >= desde && w.date <= hasta && w.weight > 0).map(w => w.weight);

export function pesoDeArranque(p: {
  pesos: readonly Pesaje[];
  /** Primer día de la fase. */
  desde: string;
  /** Peso del alta (o el del perfil). 0 o ausente = no se sabe. */
  pesoAlta?: number | null;
}): { peso: number; origen: OrigenDelArranque } | null {
  const { pesos, desde } = p;
  const validos = pesos.filter(w => w.weight > 0);

  const primera = entre(validos, desde, addDays(desde, 6));
  if (primera.length) return { peso: pesoRepresentativo(primera), origen: 'primera-semana' };

  // El último de antes: con los de sus 7 días, para que un pesaje raro no mande solo.
  const antes = validos.filter(w => w.date < desde && w.date >= addDays(desde, -DIAS_DE_MARGEN_ARRANQUE))
    .sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (antes) return { peso: pesoRepresentativo(entre(validos, addDays(antes.date, -6), antes.date)), origen: 'antes' };

  const despues = validos.filter(w => w.date > addDays(desde, 6) && w.date <= addDays(desde, 6 + DIAS_DE_MARGEN_ARRANQUE))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (despues) return { peso: pesoRepresentativo(entre(validos, despues.date, addDays(despues.date, 6))), origen: 'despues' };

  if (p.pesoAlta != null && p.pesoAlta > 0) return { peso: p.pesoAlta, origen: 'alta' };

  const cercano = [...validos].sort((a, b) => Math.abs(dias(desde, a.date)) - Math.abs(dias(desde, b.date)))[0];
  return cercano ? { peso: cercano.weight, origen: 'cercano' } : null;
}
