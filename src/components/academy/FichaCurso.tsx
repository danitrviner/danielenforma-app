import React from 'react';
import { AcademyLesson } from '../../types';
import { miniaturaDeVideo, minutosDeCurso } from '../../utils/academyPrimerosPasos';
import { Button, Icon, ProgressBar } from '../ui';
import PortadaCurso from './PortadaCurso';
import MiniaturaLeccion from './MiniaturaLeccion';
import { CATEGORY_LABEL, CursoResuelto } from './IndiceAcademia';

/* La ficha de un curso: portada, progreso y sus lecciones con el fotograma de
   cada vídeo. Antes las lecciones eran filas de texto con un icono de play. */

export interface LeccionResuelta { leccion: AcademyLesson; hecha: boolean; unlocked: boolean; reason?: string }

type Props = {
  curso: CursoResuelto;
  lecciones: LeccionResuelta[];
  onBack: () => void;
  onAbrirLeccion: (lessonId: string) => void;
};

export default function FichaCurso({ curso: c, lecciones, onBack, onAbrirLeccion }: Props) {
  const siguiente = lecciones.find(l => !l.hecha && l.unlocked);
  const m = minutosDeCurso(c.lecciones);
  return (
    <div className="pantalla space-y-5">
      <Button variant="ghost" size="s" onClick={onBack} icon="arrow_back">Training Lab</Button>
      <div className="relative overflow-hidden rounded-surface border border-hairline">
        <PortadaCurso category={c.curso.category} coverImageUrl={c.curso.coverImageUrl} fotograma={miniaturaDeVideo(c.lecciones[0], true)} title={c.curso.title} grande alto="h-52 sm:h-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-veil/90 via-veil/30 to-transparent" aria-hidden="true" />
        <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-5">
          <span className="font-mono text-caption uppercase tracking-widest text-on-veil-2">
            {c.curso.inicial ? 'Empieza por aquí' : CATEGORY_LABEL[c.curso.category]}
          </span>
          <h2 className="font-sans font-bold text-title-l text-on-veil">{c.curso.title}</h2>
          <p className="font-mono text-caption text-on-veil-2 mt-1">
            {lecciones.length} {lecciones.length === 1 ? 'lección' : 'lecciones'}{m > 0 && ` · ${m} min`}
          </p>
        </div>
      </div>
      {c.curso.description && <p className="font-sans text-body-s text-ink-2">{c.curso.description}</p>}
      {lecciones.length > 0 && (
        <div className="space-y-1.5">
          <ProgressBar value={c.pct} label={`Progreso de ${c.curso.title}, ${c.pct}%`} />
          <p className="font-mono text-caption text-ink-4">{c.hechas} de {lecciones.length} lecciones · {c.pct} %</p>
        </div>
      )}
      {siguiente && (
        <Button onClick={() => onAbrirLeccion(siguiente.leccion.id)} icon="play_arrow" className="w-full">
          {c.hechas === 0 ? 'Empezar' : 'Continuar'}: {siguiente.leccion.title}
        </Button>
      )}
      <ul className="space-y-2">
        {lecciones.map(({ leccion: l, hecha, unlocked, reason }, i) => (
          <li key={l.id}>
            <button
              type="button"
              disabled={!unlocked}
              onClick={() => onAbrirLeccion(l.id)}
              className={`flex w-full items-center gap-3 rounded-surface border bg-surface p-2.5 text-left transition-colors disabled:cursor-not-allowed ${
                l.id === siguiente?.leccion.id ? 'border-accent-line' : 'border-hairline hover:border-strong disabled:hover:border-hairline'
              }`}
            >
              <MiniaturaLeccion leccion={l} category={c.curso.category} estado={!unlocked ? 'bloqueada' : hecha ? 'hecha' : 'pendiente'} className="w-28 flex-none sm:w-36" />
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-caption text-ink-4">Lección {i + 1}</span>
                <span className={`block font-sans font-bold text-body-s line-clamp-2 ${hecha ? 'text-ink-3' : 'text-ink'}`}>{l.title}</span>
                <span className="block font-sans text-label text-ink-3 line-clamp-2">{!unlocked ? reason : l.description}</span>
              </span>
              {unlocked && <Icon name="chevron_right" size="m" className="flex-none text-ink-4" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
