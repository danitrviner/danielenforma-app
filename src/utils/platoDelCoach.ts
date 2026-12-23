import type { MenuMeal, Recipe } from '../types.js';
import { intercambiosDeMacros } from './macrosLegado.js';
import { macrosDeLaComida } from './menuMacros.js';
import { ingredientesDeReceta, ingredientesVariables } from './reajusteDelAtleta.js';
import { recetaAjustada } from './ajusteDeReceta.js';

/* ═══════════════════════════════════════════════════════════════════════════
   El plato que el coach retoca a mano en un menú (12-2026)

   El coach abre un plato, mueve gramos, ración y extras con la misma lógica
   que el atleta (`reajusteDelAtleta`). La diferencia está al guardar: lo que
   deja el coach ES lo pautado. No queda como «mezcla del atleta» sobre el plato
   del generador, sino como el plato de partida: «volver a lo pautado» vuelve a
   esto, y el objetivo de la comida pasa a ser lo que suma (si no, la capa de
   escritura recortaría los extras que acaba de poner).
   ═══════════════════════════════════════════════════════════════════════════ */

const techo1 = (n: number) => Math.ceil(n * 10 - 1e-9) / 10;

/** El plato de prueba del coach, convertido en lo pautado de esa comida. */
export function comoPautadoDelCoach(meal: MenuMeal): MenuMeal {
  const { pautado: _p, mezcla: _m, racionDelAtleta: _r, ...resto } = meal;
  void _p; void _m; void _r;
  const t = macrosDeLaComida(resto);
  const objetivoMacros = { kcal: Math.ceil(t.kcal), p: techo1(t.p), hc: techo1(t.hc), g: techo1(t.g) };
  const o = intercambiosDeMacros(objetivoMacros);
  return {
    ...resto,
    kcal: Math.round(t.kcal),
    objetivoMacros,
    objetivo: { HC: o.HC, PROT: o.PROT, GRASA: o.GRASA },
    ajusteDelCoach: true,
  };
}

/** La receta de ese plato tal como se sirve (gramos del coach, a ración 1),
 *  para guardarla entre los platos del atleta. null si la receta no tiene los
 *  ingredientes enlazados al catálogo: no se sabría qué gramos lleva. */
export function recetaDelPlato(recipe: Recipe, meal: MenuMeal, nombre: string, ownerUid: string): Omit<Recipe, 'id'> | null {
  const r = ingredientesDeReceta(recipe);
  if (!r || !recipe.vinculo) return null;
  const gramos = ingredientesVariables(meal, r).map(v => ({ n: v.n, gramos: v.gramos }));
  const porN = new Map(gramos.map(g => [g.n, g.gramos]));
  const { id: _id, ...ajustada } = recetaAjustada(recipe, gramos);
  void _id;
  return {
    ...ajustada,
    name: nombre.trim() || recipe.name,
    ownerId: ownerUid,
    puestaPorCoach: true,
    intakeTypes: [meal.slot],
    vinculo: {
      ...recipe.vinculo,
      ingredientes: recipe.vinculo.ingredientes.map(i => {
        const g = porN.get(i.n);
        return g === undefined ? i : { ...i, gramos: g, min: Math.min(i.min, g), max: Math.max(i.max, g) };
      }),
    },
  };
}
