import React, { useMemo } from 'react';
import type { DietType, OnboardingMeal } from '../../../types';
import { FOOD_GROUPS } from '../../../data/alimentos_anamnesis';
import { filtroDuro } from '../../../utils/menuEngine';
import { athleteConditions } from '../../../utils/dietaryRestrictions';
import { hoyIsoLocal } from '../../../utils/trainingWeek';
import { poolsDelRepaso, resultadoDelRepaso, sinPlatos, tandasDelRepaso, type ResultadoDelRepaso } from '../../../utils/repasoDeRecetas';
import { useRecetasDeArranque } from '../ArranqueDeGustos';
import { Icon } from '../../ui';
import RepasoDeRecetas from './RepasoDeRecetas';
import { SinRecetario } from './piezas';

/* El repaso de recetas dentro del alta (12-2026, Dani: «un paso intermedio…
   de manera obligatoria»). El documento de alta todavía no existe, así que
   todo sale de lo que el atleta lleva contestado en el asistente: sus comidas,
   alergias, salud, tipo de dieta, tiempo de cocina y gustos. El resultado
   vuelve al asistente, que lo guarda al final con el resto de la ficha. */

export const claveDelRepasoDelAlta = (email: string) => `enforma_repaso_alta_${email}`;

/** Las frutas que se preguntan: las mismas del paso de gustos. */
export const FRUTAS_DEL_REPASO: readonly string[] = FOOD_GROUPS.find(c => c.id === 'frutas')?.foods ?? [];

interface Props {
  email: string;
  meals: readonly OnboardingMeal[];
  allergies: readonly string[];
  healthConditions: readonly number[];
  dietType: DietType | undefined;
  cookingMaxTime: number | undefined;
  liked: readonly string[];
  disliked: readonly string[];
  preferredDishTypes: readonly string[];
  excludedDishTypes: readonly string[];
  quiereRapidas: boolean | undefined;
  onHecho: (r: ResultadoDelRepaso) => void;
  onAtras: () => void;
  /** El recetario no carga: sigue con el alta y lo hará luego desde «Mi menú». */
  onAplazar: () => void;
}

export default function RepasoDelAlta({
  email, meals, allergies, healthConditions, dietType, cookingMaxTime, liked, disliked, preferredDishTypes, excludedDishTypes, quiereRapidas, onHecho, onAtras, onAplazar,
}: Props) {
  const { data: porFranja, isPending, isFetching, refetch } = useRecetasDeArranque();
  const tandas = useMemo(() => tandasDelRepaso(meals.map(m => m.intakeType)), [meals]);
  const pools = useMemo(() => {
    if (!porFranja) return null;
    const pasa = filtroDuro({ allergies: [...allergies], conditions: athleteConditions({ healthConditions, allergies }), dietType, cookingMaxTime });
    return poolsDelRepaso(tandas, porFranja, pasa);
  }, [porFranja, tandas, allergies, healthConditions, dietType, cookingMaxTime]);
  const prefs = useMemo(
    () => ({ liked, disliked, preferredDishTypes, excludedDishTypes, quiereRapidas }),
    [liked, disliked, preferredDishTypes, excludedDishTypes, quiereRapidas],
  );

  if (isPending || !pools) {
    return <div className="flex items-center justify-center py-16"><Icon name="progress_activity" size="l" className="text-accent-ink animate-spin" /></div>;
  }

  if (sinPlatos(pools)) {
    return <SinRecetario onReintentar={() => void refetch()} onAplazar={onAplazar} cargando={isFetching} />;
  }

  return (
    <RepasoDeRecetas
      claveDeBorrador={claveDelRepasoDelAlta(email)}
      tandas={tandas}
      pools={pools}
      prefs={prefs}
      dietType={dietType}
      frutas={FRUTAS_DEL_REPASO}
      caprichos={[]}
      onAtras={onAtras}
      onTerminar={datos => onHecho(resultadoDelRepaso(datos, {
        likedFoods: liked, dislikedFoods: disliked, preferredDishTypes, excludedDishTypes, quiereRapidas,
      }, hoyIsoLocal()))}
    />
  );
}
