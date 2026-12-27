import React, { useState } from 'react';
import { AcademyCategory, AcademyLesson } from '../../types';
import { miniaturaDeVideo } from '../../utils/academyPrimerosPasos';
import { Icon } from '../ui';
import PortadaCurso from './PortadaCurso';

/* La miniatura 16:9 de una lección: el fotograma del vídeo (YouTube lo sirve
   sin clave) con el estado encima. Sin fotograma —Vimeo, o un vídeo borrado—
   cae a la portada generada de la categoría, que nunca falla. */

export type EstadoLeccion = 'pendiente' | 'hecha' | 'bloqueada' | 'actual';

type Props = {
  leccion: Pick<AcademyLesson, 'videoProvider' | 'videoId' | 'durationSec' | 'title'>;
  category: AcademyCategory;
  estado?: EstadoLeccion;
  /** Número de orden, pintado arriba a la izquierda. */
  numero?: number;
  className?: string;
};

export default function MiniaturaLeccion({ leccion, category, estado = 'pendiente', numero, className = '' }: Props) {
  const [rota, setRota] = useState(false);
  const src = rota ? undefined : miniaturaDeVideo(leccion);
  const min = leccion.durationSec ? Math.max(1, Math.round(leccion.durationSec / 60)) : null;

  return (
    <div className={`relative aspect-video overflow-hidden rounded-control bg-inset ${className}`}>
      {src ? (
        <img
          src={src} alt="" loading="lazy" onError={() => setRota(true)}
          className={`h-full w-full object-cover ${estado === 'bloqueada' ? 'grayscale opacity-40' : estado === 'hecha' ? 'opacity-60' : ''}`}
        />
      ) : (
        <PortadaCurso category={category} title={leccion.title} alto="h-full" className={estado === 'bloqueada' ? 'grayscale opacity-40' : ''} />
      )}
      {numero != null && (
        <span className="absolute left-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-[4px] bg-veil/70 px-1 font-mono text-caption font-bold text-on-veil backdrop-blur-sm">
          {numero}
        </span>
      )}
      {min != null && estado !== 'bloqueada' && estado !== 'hecha' && (
        <span className="absolute bottom-1.5 right-1.5 rounded-[4px] bg-veil/70 px-1.5 py-0.5 font-mono text-caption text-on-veil backdrop-blur-sm">
          {min} min
        </span>
      )}
      <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
        {estado === 'hecha' && (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-success text-on-fill"><Icon name="check" size="m" /></span>
        )}
        {estado === 'bloqueada' && (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-veil/70 text-on-veil-2"><Icon name="lock" size="s" /></span>
        )}
        {estado === 'actual' && (
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-veil/60 text-on-veil backdrop-blur-sm"><Icon name="play_arrow" size="l" filled /></span>
        )}
      </span>
    </div>
  );
}
