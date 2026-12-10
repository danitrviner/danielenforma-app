import React from 'react';
import type { Recipe } from '../../../types';
import { fotoDeReceta } from '../../../utils/fotoDeReceta';
import { minutosDeReceta } from '../../../utils/tiempoDeReceta';
import { motivoDeGusto } from '../../../utils/arranqueDeGustos';
import FotoDeReceta from '../../FotoDeReceta';
import { macrosDe } from '../ArranqueDeGustos';
import { Button, Icon } from '../../ui';

/* Piezas que comparten las pantallas del repaso de recetas (12-2026). El marco
   y el pie están calcados de los pasos del alta (`StepShell` y su pie), porque
   el repaso es un paso más de ese asistente. */

export function Marco({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 animate-[fadeSlideIn_.35s_ease]">
      <div>
        <h2 className="font-sans font-bold text-title-l text-ink tracking-tight">{titulo}</h2>
        {subtitulo && <p className="text-body-s text-ink-2 mt-1">{subtitulo}</p>}
      </div>
      {children}
    </div>
  );
}

export function Pie({ onAtras, siguiente = 'Siguiente', onSiguiente, bloqueado = false, guardando = false }: {
  onAtras?: () => void; siguiente?: string; onSiguiente: () => void; bloqueado?: boolean; guardando?: boolean;
}) {
  return (
    <div className="flex gap-3 pt-2">
      {onAtras && <Button variant="ghost" size="l" onClick={onAtras} disabled={guardando}>Atrás</Button>}
      <Button variant="primary" size="l" className="flex-1" onClick={onSiguiente} disabled={bloqueado} loading={guardando} loadingLabel="Guardando">{siguiente}</Button>
    </div>
  );
}

/** La tarjeta de un plato: foto, comida y minutos, nombre, macros y por qué le sale. */
export function Tarjeta({ recipe, etiqueta, gustos = [], baja = false }: { recipe: Recipe; etiqueta: string; gustos?: readonly string[]; baja?: boolean }) {
  const minutos = minutosDeReceta(recipe);
  const motivo = motivoDeGusto(gustos);
  return (
    <div className="bg-surface border border-hairline rounded-surface overflow-hidden">
      <div className={`relative w-full bg-raised ${baja ? 'aspect-[16/6]' : 'aspect-[16/10]'}`}>
        <FotoDeReceta
          src={fotoDeReceta(recipe)} alt={recipe.name} className="absolute inset-0 w-full h-full object-cover"
          fallback={<div className="absolute inset-0 flex items-center justify-center"><Icon name="restaurant" size="xl" className="text-ink-3" /></div>}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-veil/85 via-veil/15 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-3">
          <span className="font-sans text-caption text-on-veil-2 uppercase tracking-wider">{etiqueta}{minutos != null ? ` · ${minutos} min` : ''}</span>
          <p className="font-sans font-bold text-title-s text-on-veil leading-tight">{recipe.name}</p>
        </div>
      </div>
      <div className="p-3">
        <p className="font-mono text-caption text-ink-2">{macrosDe(recipe)}</p>
        {motivo && <p className="font-mono text-caption text-accent-ink mt-1">{motivo}</p>}
      </div>
    </div>
  );
}

/** Una pregunta con sus respuestas a un toque. */
export function Pregunta({ titulo, detalle, opciones, elegida, alElegir }: {
  titulo: string; detalle?: string; opciones: readonly string[]; elegida: number | undefined; alElegir: (i: number) => void;
}) {
  return (
    <div className="p-3 bg-bg border border-hairline rounded-control">
      <p className="font-sans text-body-s text-ink">{titulo}</p>
      {detalle && <p className="font-mono text-caption text-ink-3">{detalle}</p>}
      <div className="flex flex-wrap gap-1.5 mt-2">
        {opciones.map((o, i) => (
          <button
            key={o} type="button" onClick={() => alElegir(i)} aria-pressed={elegida === i}
            className={`px-3 py-2 rounded-control border font-sans text-label font-bold transition-colors ${elegida === i ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-strong text-ink-2 hover:text-ink'}`}
          >{o}</button>
        ))}
      </div>
    </div>
  );
}

/** «salmón», «salmón ni rábanos», «salmón, curry ni rábanos». */
export function enListaNi(nombres: readonly string[]): string {
  const xs = nombres.map(n => n.toLowerCase());
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ni ${xs[xs.length - 1]}`;
}

export const areaDeTexto = 'w-full bg-surface border border-hairline focus:border-accent/60 rounded-surface px-4 py-3 text-title-s text-ink placeholder-ink-2/40 outline-none resize-none transition-colors';

/** El recetario no ha cargado (sin conexión, casi siempre): sin platos no hay
 *  repaso, y darlo por hecho en blanco sería peor que no hacerlo. */
export function SinRecetario({ onReintentar, onAplazar, cargando = false }: { onReintentar: () => void; onAplazar?: () => void; cargando?: boolean }) {
  return (
    <Marco titulo="No se han podido cargar los platos" subtitulo="Suele ser la conexión. Vuelve a intentarlo en un momento.">
      <Button variant="primary" size="l" fullWidth onClick={onReintentar} loading={cargando} loadingLabel="Cargando">Reintentar</Button>
      {onAplazar && <button type="button" onClick={onAplazar} className="w-full font-sans text-caption text-ink-3 hover:text-ink">Hacerlo más tarde, desde «Mi menú»</button>}
    </Marco>
  );
}
