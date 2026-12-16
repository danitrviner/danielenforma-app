import React, { useState } from 'react';
import Icon from '../ui/Icon';
import { CLAVES_A_LA_VISTA, duracionDelTramo, rangoDelTramo, urlDelTramo, type ResumenTecnico } from '../../utils/resumenTecnico';

const CLIPS_URL = (import.meta.env.VITE_CLIPS_URL as string | undefined) || undefined;

/* Resumen técnico (15-12-2026): las correcciones de Dani a este atleta en este
   ejercicio, bajo la cabecera y siempre a la vista. Tres, y «ver todas».
   Si la revisión guardó el tramo del vídeo, «Te lo explico en 48 s» lo abre
   aquí mismo; el reproductor no se carga hasta que se pulsa.
   `nombre` solo en la pareja alterna, donde hay dos ejercicios en la tarjeta. */
export default function FranjaResumenTecnico({ resumen, nombre }: { resumen: ResumenTecnico; nombre?: string }) {
  const [todas, setTodas] = useState(false);
  const [video, setVideo] = useState(false);
  const clip = resumen.clip;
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
      {(total > CLAVES_A_LA_VISTA || clip) && (
        <div className="-my-1 flex flex-wrap items-center justify-between gap-x-4">
          {clip && (
            <button
              type="button" aria-expanded={video} onClick={() => setVideo(v => !v)}
              className="inline-flex min-h-11 items-center gap-1 font-sans text-caption font-bold uppercase text-accent-ink active:scale-95 transition-transform"
            >
              <span className="inline-flex items-center gap-1 rounded-control border border-accent/30 px-2.5 py-1.5">
                <Icon name={video ? 'expand_less' : 'play_circle'} size="s" />
                {video ? 'Cerrar el vídeo' : `Te lo explico en ${duracionDelTramo(clip)}`}
              </span>
            </button>
          )}
          {total > CLAVES_A_LA_VISTA && (
            <button
              type="button" aria-expanded={todas} onClick={() => setTodas(v => !v)}
              className="min-h-11 font-mono text-caption uppercase tracking-wider text-accent-ink active:scale-95 transition-transform"
            >
              {todas ? 'Ver menos' : `Ver todas (${total})`}
            </button>
          )}
        </div>
      )}
      {clip && video && (
        <div className="space-y-1">
          <div className="relative aspect-video w-full overflow-hidden rounded-control bg-black">
            <iframe
              src={urlDelTramo(clip, CLIPS_URL)}
              title={`Dani te explica${nombre ? ` ${nombre}` : ' este ejercicio'}`}
              className="absolute inset-0 h-full w-full border-0"
              allow="autoplay; fullscreen; picture-in-picture" allowFullScreen
              referrerPolicy="no-referrer"
            />
          </div>
          <p className="font-mono text-caption text-ink-3">{rangoDelTramo(clip)} · del vídeo de tu revisión</p>
        </div>
      )}
    </div>
  );
}
