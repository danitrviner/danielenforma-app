/* El recetario que ve todo el mundo = el índice empaquetado + lo que el coach
   ha decidido encima (`recipeAccess/limpieza`). Funciones puras: las usa la app
   (db/recipes.ts) y las tools del asistente desde el servidor, que no puede
   importar el SDK de cliente. */
import type { Recipe } from '../types.js';
import type { TablaDeComidas } from './comidasPorTipo.js';

/** Lo que el coach ha cambiado de una receta del recetario (12-2026). Manda
 *  sobre el índice en todo: recetario, generador de menús y «Encajan en tu…».
 *  El índice va dentro de la app y no se puede reescribir sin publicar: por eso
 *  la edición vive aparte y se superpone al cargarlo. */
export interface EdicionDeReceta extends Partial<Pick<Recipe, 'name' | 'vinculo' | 'ingredientsText' | 'macros' | 'kcal' | 'weight' | 'exchanges'>> {
  editadaEn: string;
}

export interface LimpiezaRecetario {
  /** id → fecha ISO en que se retiró. */
  retiradas?: Record<string, string>;
  /** id → fecha ISO en que se revisó y se decidió mantener. */
  mantenidas?: Record<string, string>;
  /** id → comidas (1 desayuno … 5 cena) para las que el coach quiere esa receta,
   *  en lugar de las que trae el recetario (11-2026). Manda en todo: recetario,
   *  generador de menús y «Encajan en tu…». */
  comidas?: Record<string, number[]>;
  /** Qué tipo de plato va en cada comida (utils/comidasPorTipo.ts), la tabla
   *  entera. Ausente = lo recomendado. `comidas` manda sobre esto. */
  porTipo?: TablaDeComidas;
  /** id → edición del coach. `null` = se deshizo: vuelve a mandar el índice. */
  ediciones?: Record<string, EdicionDeReceta | null>;
  updatedAt?: string;
}

/** Quita del índice las retiradas. */
export function sinRetiradas(recetas: Recipe[], limpieza: LimpiezaRecetario): Recipe[] {
  const fuera = limpieza.retiradas ?? {};
  return Object.keys(fuera).length ? recetas.filter(r => !(r.id in fuera)) : recetas;
}

/** Pone las comidas que ha elegido el coach. */
export function conComidasDelCoach(recetas: Recipe[], limpieza: LimpiezaRecetario): Recipe[] {
  const comidas = limpieza.comidas ?? {};
  if (Object.keys(comidas).length === 0) return recetas;
  return recetas.map(r => (comidas[r.id] ? { ...r, intakeTypes: [...comidas[r.id]] } : r));
}

/** Pone lo que el coach ha editado (nombre, ingredientes, macros). Sin
 *  ediciones devuelve la MISMA lista: no cuesta nada mientras no se use. */
export function conEdicionesDelCoach(recetas: Recipe[], limpieza: LimpiezaRecetario): Recipe[] {
  const ediciones = limpieza.ediciones ?? {};
  if (!Object.values(ediciones).some(Boolean)) return recetas;
  return recetas.map(r => {
    const e = ediciones[r.id];
    if (!e) return r;
    const { editadaEn: _e, ...campos } = e;
    return { ...r, ...campos };
  });
}
