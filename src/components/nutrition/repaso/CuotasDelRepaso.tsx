import React from 'react';
import type { AvisoDeComida, CumplimientoDeCuota } from '../../../utils/repasoEnElMenu';
import { Icon } from '../../ui';

/* ─────────────────────────────────────────────────────────────────────────
   Lo que el atleta aceptó en su repaso y lo que este menú le da de verdad
   (editor de menú del coach). Las cuotas empujan al generador, no obligan: si
   un plato no cuadra de kcal no entra, y el coach tiene que verlo aquí.

   Dani eligió la versión C, «tabla con barras» (10-12-2026), de tres: lo que
   pidió y lo que lleva, siempre a la vista. A (aviso solo cuando falta algo) y
   B (fichas) se borraron.
   ───────────────────────────────────────────────────────────────────────── */

interface Props {
  cuotas: readonly CumplimientoDeCuota[];
  /** Comidas en las que dijo «siempre como lo mismo» y siguen sin montar a medida. */
  porMontar: readonly AvisoDeComida[];
}

const unidad = (c: CumplimientoDeCuota) => (c.periodo === 'dia' ? 'días' : c.de === 1 ? 'vez' : 'veces');

export default function CuotasDelRepaso({ cuotas, porMontar }: Props) {
  if (cuotas.length === 0 && porMontar.length === 0) return null;

  return (
    <div className="rounded-surface border border-hairline bg-surface p-4 space-y-3">
      <div>
        <p className="font-sans font-bold text-body-s text-ink">Lo que aceptó en su repaso</p>
        <p className="font-sans text-caption text-ink-2">El generador lo busca, pero no mete un plato que no cuadre de calorías.</p>
      </div>
      {porMontar.map(c => (
        <div key={`m${c.franja}`} className="flex items-start gap-2 p-2.5 rounded-control border border-warning/40 bg-warning/10">
          <Icon name="edit_note" size="s" className="text-warning flex-shrink-0 mt-0.5" />
          <p className="font-sans text-caption text-ink-2">
            <span className="font-bold text-ink">{c.comida}:</span> dijo que siempre come «{c.texto}». Móntala a medida.
          </p>
        </div>
      ))}
      <ul className="space-y-2.5">
        {cuotas.map(c => (
          <li key={c.id} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 font-sans text-label text-ink">
                <span className="font-bold">{c.titulo}</span> <span className="text-ink-3">· {c.pide}</span>
              </span>
              <span className={`flex-shrink-0 font-mono text-caption ${c.cumple ? 'text-success' : 'text-warning'}`}>{c.hecho} de {c.de} {unidad(c)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-raised overflow-hidden" aria-hidden>
              <div className={`h-full rounded-full ${c.cumple ? 'bg-success' : 'bg-warning'}`} style={{ width: `${Math.min(100, c.de > 0 ? (c.hecho / c.de) * 100 : 0)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
