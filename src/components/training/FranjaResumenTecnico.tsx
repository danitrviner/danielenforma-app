import React, { useState } from 'react';
import { CLAVES_A_LA_VISTA, type ResumenTecnico } from '../../utils/resumenTecnico';

/* Resumen técnico (15-12-2026): las correcciones de Dani a este atleta en este
   ejercicio, bajo la cabecera y siempre a la vista. Tres, y «ver todas».
   `nombre` solo en la pareja alterna, donde hay dos ejercicios en la tarjeta. */
export default function FranjaResumenTecnico({ resumen, nombre }: { resumen: ResumenTecnico; nombre?: string }) {
  const [todas, setTodas] = useState(false);
  const total = resumen.claves.length;
  const visibles = todas ? resumen.claves : resumen.claves.slice(0, CLAVES_A_LA_VISTA);
  return (
    <div className="px-4 py-3 bg-accent/6 border-b border-accent-line space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-mono text-caption uppercase tracking-wider text-accent-ink">
          Resumen técnico{nombre ? ` · ${nombre}` : ''}
        </p>
        {resumen.etiqueta && <p className="font-mono text-caption text-ink-3">{resumen.etiqueta}</p>}
      </div>
      <ul className="m-0 p-0 list-none space-y-1.5">
        {visibles.map(c => (
          <li key={c.id} className="flex items-start gap-2">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" style={{ marginTop: 7 }} aria-hidden="true" />
            <p className="font-sans text-body-s text-ink text-pretty">{c.texto}</p>
          </li>
        ))}
      </ul>
      {total > CLAVES_A_LA_VISTA && (
        <button
          type="button" aria-expanded={todas} onClick={() => setTodas(v => !v)}
          className="zona-tactil font-mono text-caption uppercase tracking-wider text-accent-ink active:scale-95 transition-transform"
        >
          {todas ? 'Ver menos' : `Ver todas (${total})`}
        </button>
      )}
    </div>
  );
}
