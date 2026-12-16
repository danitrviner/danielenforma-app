import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PaqueteDeRecetas, SeleccionDeRecetas } from '../utils/seleccionDeRecetas';
import { getReglasDeReceta, getAccesoGlobalARecetas, cargarIndiceRecetas } from '../db/recipes';
import { esPlatoDelRecetario } from '../db/recetasHidratacion';
import { hayPaquetesConReglas, resolverPaquetes } from '../utils/paquetesDeRecetas';
import { listaDeMenuVigente, modoRecetarioVigente, type ListaDeMenu, type ModoRecetario } from '../utils/accesoARecetas';
import type { ReglaDeReceta } from '../utils/reglasDeReceta';
import type { IngestasAMedida, PerfilDeIngestas } from '../utils/ingestaPersonalizada';
import { libertadVigente, type LibertadDelAtleta } from '../utils/libertadDelAtleta';

const SIN_REGLAS: ReglaDeReceta[] = [];
const SIN_RECOMENDADAS: string[] = [];

export const reglasDeRecetaKey = (email: string) => ['athleteRecipeRules', email] as const;

/**
 * Recetas que el coach ha escondido a este atleta (utils/reglasDeReceta.ts).
 * Mientras carga, o si falla, devuelve «ninguna»: nunca deja al atleta sin menú.
 * Misma clave en todas las pantallas, así que se lee una sola vez.
 */
export function useReglasDeReceta(email: string | undefined): ReglaDeReceta[] {
  const { data } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  return data?.reglas ?? SIN_REGLAS;
}

/**
 * Recetas que el coach le RECOMIENDA a este atleta: salen en una fila propia
 * arriba del recetario. Viajan en el mismo documento que las escondidas, así
 * que comparten la lectura: pedir las dos no cuesta una lectura más.
 */
export function useRecomendadasDelCoach(email: string | undefined): string[] {
  const { data } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  return data?.recomendadas ?? SIN_RECOMENDADAS;
}

export const accesoGlobalKey = ['recipeAccess', 'global'] as const;

/**
 * Recetas con las que el generador trabaja para este atleta (N-03): su lista
 * si el coach le ha hecho una, si no la global, si no las Rápidas.
 * Comparte la lectura de las reglas del atleta; la global es un documento más.
 */
export function useListaDeMenu(email: string | undefined): ListaDeMenu {
  const { data: reglas } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  const { data: global } = useQuery({
    queryKey: accesoGlobalKey,
    queryFn: getAccesoGlobalARecetas,
    staleTime: 5 * 60_000,
  });
  return listaDeMenuVigente(reglas?.listaMenu, global?.listaMenu, reglas?.ajustesMenu);
}

const SIN_PAQUETES: PaqueteDeRecetas[] = [];
const SIN_FAVORITAS: string[] = [];
const SIN_PERFILES: PerfilDeIngestas[] = [];

/**
 * Filtros del coach por dieta, sus paquetes (seleccionDeRecetas.ts) y sus
 * favoritas (Biblioteca › Recetas). Comparte
 * las dos lecturas de `useListaDeMenu`: no cuesta ninguna más.
 */
export function useSeleccionDeRecetas(email: string | undefined): {
  seleccion?: SeleccionDeRecetas;
  /** Ya resueltos: los que van por reglas traen su lista hecha (paquetesDeRecetas.ts). */
  paquetes: PaqueteDeRecetas[];
  /** Tal como están guardados: lo que hay que editar y volver a guardar. */
  paquetesGuardados: PaqueteDeRecetas[];
  perfiles: PerfilDeIngestas[];
  favoritasDelCoach: string[];
} {
  const { data: reglas } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  const { data: global } = useQuery({
    queryKey: accesoGlobalKey,
    queryFn: getAccesoGlobalARecetas,
    staleTime: 5 * 60_000,
  });
  const seleccion = reglas?.seleccion;
  const paquetesGuardados = global?.paquetes ?? SIN_PAQUETES;
  const perfiles = global?.perfiles ?? SIN_PERFILES;
  const favoritasDelCoach = global?.favoritas ?? SIN_FAVORITAS;
  // Los paquetes con reglas se llenan contra el recetario. El índice solo se
  // pide si hay alguno (misma clave que el resto de la app: una sola descarga).
  const conReglas = hayPaquetesConReglas(paquetesGuardados);
  const { data: indice } = useQuery({ queryKey: ['indiceRecetas'], queryFn: cargarIndiceRecetas, staleTime: Infinity, enabled: conReglas });
  const paquetes = useMemo(
    () => (conReglas && indice ? resolverPaquetes(paquetesGuardados, indice.filter(esPlatoDelRecetario), global?.listaMenu) : paquetesGuardados),
    [conReglas, indice, paquetesGuardados, global?.listaMenu],
  );
  return useMemo(
    () => ({ seleccion, paquetes, paquetesGuardados, perfiles, favoritasDelCoach }),
    [seleccion, paquetes, paquetesGuardados, perfiles, favoritasDelCoach],
  );
}

/** Qué navega el atleta en el recetario: todas, o solo las que le recomienda el coach. */
export function useModoRecetario(email: string | undefined): ModoRecetario {
  const { data } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  return modoRecetarioVigente(data?.recetario);
}

/**
 * Lo que el coach fijó en cada ingesta del menú de este atleta (fruta, recetas
 * cerradas, extra fijo). Mismo documento que las reglas: no cuesta otra lectura.
 * `undefined` mientras carga o si no hay nada guardado.
 */
export function useIngestasAMedida(email: string | undefined): IngestasAMedida | undefined {
  const { data } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  return data?.ingestas;
}

/**
 * Cuánto puede mover este atleta en su menú (utils/libertadDelAtleta.ts). Lo
 * pone el coach; mismo documento que las reglas. Mientras carga o si no hay
 * nada guardado, «Flexible».
 */
export function useLibertad(email: string | undefined): LibertadDelAtleta {
  const { data } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  return useMemo(() => libertadVigente(data?.libertad), [data?.libertad]);
}

/**
 * Frutas distintas como mucho por semana de menú, si el coach lo ha acotado.
 * Mismo documento que las reglas: no cuesta otra lectura.
 */
export function useTopeDeFrutas(email: string | undefined): number | undefined {
  const { data } = useQuery({
    queryKey: reglasDeRecetaKey(email ?? ''),
    queryFn: () => getReglasDeReceta(email!),
    enabled: !!email,
    staleTime: 5 * 60_000,
  });
  return data?.topeDeFrutas;
}
