import React from 'react';
import type { MenuMeal } from '../../../types';
import { Icon } from '../../ui';
import { enListaNi } from './piezas';

/* ─────────────────────────────────────────────────────────────────────────
   Lo que el repaso le hace a un plato del menú, dicho al atleta: «Con
   cambios» (va sin el ingrediente que quitó) y la media ración de legumbre en
   volumen. Sin esto ve media ración de lentejas y cree que es un error.

   Dani eligió la versión A, «etiquetas sobre la foto» (10-12-2026), de tres
   para la tarjeta de «Mi menú»; B (una línea con el porqué) y C (nada en la
   tarjeta) se borraron. Dentro de la receta se ve siempre (ingrediente
   tachado y nota).
   ───────────────────────────────────────────────────────────────────────── */

type Plato = Pick<MenuMeal, 'sinIngredientes' | 'mediaRacion'>;

/** «Sin fresa ni rábanos», o null si no le quitó nada. */
export function textoSin(meal: Plato): string | null {
  const sin = meal.sinIngredientes ?? [];
  return sin.length > 0 ? `Sin ${enListaNi(sin)}` : null;
}

/** Sobre la foto de la tarjeta, arriba a la izquierda. */
export function EtiquetasDelPlato({ meal }: { meal: Plato }) {
  const sin = textoSin(meal);
  if (!sin && !meal.mediaRacion) return null;
  const ficha = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-chip bg-veil/70 font-sans text-caption font-bold text-on-veil';
  return (
    <span className="absolute top-2 left-2 right-2 flex flex-wrap gap-1 text-left">
      {sin && <span className={ficha}><Icon name="tune" size="s" />{sin}</span>}
      {meal.mediaRacion && <span className={ficha}>Media ración</span>}
    </span>
  );
}

/** La media ración de legumbre, explicada (ficha de la receta). */
export function NotaDeMediaRacion() {
  return (
    <p className="flex items-start gap-1.5 font-sans text-caption text-ink-2">
      <Icon name="info" size="s" className="text-accent-ink flex-shrink-0 mt-0.5" />
      <span><span className="font-bold text-ink">Media ración, a propósito:</span> estás en volumen y la legumbre llena mucho. Lo demás del día lo compensa.</span>
    </p>
  );
}
