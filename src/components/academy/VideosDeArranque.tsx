import React from 'react';
import { minutosDeCurso, type VideoDeArranque } from '../../utils/academyPrimerosPasos';
import { Icon, ProgressBar } from '../ui';
import MiniaturaLeccion from './MiniaturaLeccion';

/* Los vídeos de Primeros pasos dentro de la sala de espera (02-01, Dani): el
   atleta los puede ver mientras se le monta el plan. Solo pinta; los datos los
   trae useVideosDeArranque. Bloque propio encima de «Mientras tanto» (Dani lo
   eligió entre tres). */

interface Props {
  videos: VideoDeArranque[];
  onAbrir: (lessonId: string) => void;
}

const min = (v: VideoDeArranque) => (v.leccion.durationSec ? `${Math.max(1, Math.round(v.leccion.durationSec / 60))} min` : null);

export default function VideosDeArranque({ videos, onAbrir }: Props) {
  if (videos.length === 0) return null;
  const hechos = videos.filter(v => v.hecho).length;
  const minutos = minutosDeCurso(videos.map(v => v.leccion));
  const pct = Math.round((hechos / videos.length) * 100);

  return (
    <div className="border-t border-hairline pt-4 space-y-1">
      <div className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <h3 className="font-sans text-title-s font-bold text-ink">Empieza por aquí</h3>
          <span className="flex-none font-mono text-caption text-ink-2">{hechos} de {videos.length}{minutos > 0 && ` · ${minutos} min`}</span>
        </div>
        <ProgressBar value={pct} label={`Vídeos vistos, ${pct}%`} />
      </div>
      <div className="divide-y divide-hairline">
        {videos.map(v => (
          <button key={v.leccion.id} type="button" onClick={() => onAbrir(v.leccion.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
            <MiniaturaLeccion leccion={{ ...v.leccion, durationSec: undefined }} category={v.curso.category} estado={v.hecho ? 'hecha' : 'actual'} className="w-24 flex-none" />
            <span className="min-w-0 flex-1">
              <span className={`block truncate font-sans text-title-s ${v.hecho ? 'text-ink-2' : 'text-ink'}`}>{v.leccion.title}</span>
              <span className={`block font-mono text-caption ${v.hecho ? 'text-success' : 'text-ink-2'}`}>{v.hecho ? 'Visto' : ['Vídeo', min(v)].filter(Boolean).join(' · ')}</span>
            </span>
            <Icon name="chevron_right" size="m" className="flex-none text-ink-3" />
          </button>
        ))}
      </div>
    </div>
  );
}
