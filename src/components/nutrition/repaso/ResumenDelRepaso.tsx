import React from 'react';
import type { RecipeFavorites } from '../../../types';
import type { CaprichoDelAtleta } from '../../../utils/caprichos';
import type { RecomendacionesDelAtleta } from '../../../utils/recomendacionesDeDani';
import { resumenParaElCoach } from '../../../utils/repasoDeRecetas';
import { DISH_TYPES } from '../../../utils/dishTypes';
import { fechaCorta } from '../../../utils/trainingWeek';
import { Icon } from '../../ui';

/* ─────────────────────────────────────────────────────────────────────────
   El repaso de platos del atleta, resumido para el coach (Cliente › Dietas ›
   Recetas del atleta). Lo primero, lo que tiene que hacer a mano: las comidas
   en las que «siempre come lo mismo». Después, lo que aceptó y rechazó de las
   recomendaciones: manda el atleta, pero el coach lo ve (12-2026, Dani).
   ───────────────────────────────────────────────────────────────────────── */

const tipoDePlato = (id: string) => DISH_TYPES.find(t => t.id === id)?.label ?? id;

const Fila: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <span className="w-full sm:w-36 flex-shrink-0 font-mono text-caption text-ink-3">{titulo}</span>
    <span className="flex-1 min-w-0 font-sans text-caption text-ink-2">{children}</span>
  </div>
);

export default function ResumenDelRepaso({ favoritos, recomendaciones, caprichos }: {
  favoritos: RecipeFavorites | null | undefined;
  recomendaciones: RecomendacionesDelAtleta | undefined;
  caprichos: readonly CaprichoDelAtleta[] | undefined;
}) {
  if (favoritos === undefined) return null; // cargando
  const r = resumenParaElCoach(favoritos, recomendaciones, tipoDePlato);
  if (!r) {
    return (
      <div className="bg-surface border border-hairline rounded-surface px-3 py-2 flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-caption uppercase text-ink-2 mr-1">Su repaso de platos</span>
        <span className="font-sans text-caption text-ink-3">Sin hacer. La app se lo pide al abrir «Mi menú».</span>
      </div>
    );
  }
  const susCaprichos = (caprichos ?? []).map(c => c.nombre);
  return (
    <div className="bg-surface border border-hairline rounded-surface px-3 py-2 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-caption uppercase text-ink-2 mr-1">Su repaso de platos</span>
        <span className="font-mono text-caption text-ink">{r.cuenta}</span>
        <span className="flex-1" />
        <span className="font-mono text-caption text-ink-3">{fechaCorta(r.hechoEn, { anio: true })}</span>
      </div>
      {r.aMano.length > 0 && (
        <div className="p-2.5 rounded-control border border-warning/40 bg-warning/10 space-y-1.5">
          <p className="flex items-center gap-1.5 font-sans text-caption font-bold text-ink">
            <Icon name="edit_note" size="s" className="text-warning" />
            Te toca montarlo a mano: come siempre lo mismo
          </p>
          {r.aMano.map(c => (
            <p key={c.comida} className="font-sans text-caption text-ink-2"><span className="font-bold text-ink">{c.comida}:</span> {c.texto}</p>
          ))}
        </div>
      )}
      {(r.recomendaciones.si.length > 0 || r.recomendaciones.no.length > 0 || r.porComida.length > 0 || r.motivos.length > 0 || susCaprichos.length > 0) && (
        <div className="pt-2 border-t border-hairline space-y-1.5">
          {r.recomendaciones.si.length > 0 && <Fila titulo="Ha aceptado">{r.recomendaciones.si.join(' · ')}</Fila>}
          {r.recomendaciones.no.length > 0 && <Fila titulo="No quiere"><span className="text-warning">{r.recomendaciones.no.join(' · ')}</span></Fila>}
          {r.porComida.length > 0 && <Fila titulo="Por comida">{r.porComida.join(' · ')}</Fila>}
          {r.motivos.length > 0 && <Fila titulo="Rechazaba muchas">{r.motivos.map(m => `«${m}»`).join(' · ')}</Fila>}
          {susCaprichos.length > 0 && <Fila titulo="Caprichos">{susCaprichos.join(' · ')}</Fila>}
        </div>
      )}
    </div>
  );
}
