import type { AcademyAccess, AcademyCourse, AcademyLesson, AcademyProgress, UnlockRule } from '../types.js';
import { cursosVisibles } from './academyAdmin.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Primeros pasos: el curso (o cursos) marcado como «inicial».

   Dani, 23-12: Primeros pasos lo ve TODO el mundo. No espera a que el coach dé
   acceso a Training Lab, no depende de la lista de cursos abiertos y no tiene
   candado por días: es lo que hace falta el día 0. El resto de cursos siguen
   abriéndose a mano, como hasta ahora.
   ═══════════════════════════════════════════════════════════════════════════ */

export const esPrimerosPasos = (c: Pick<AcademyCourse, 'inicial'>): boolean => c.inicial === true;

/** Los cursos publicados que ve el atleta: los que le abrió el coach MÁS los iniciales, que van siempre. */
export function cursosDelAtleta(
  access: Pick<AcademyAccess, 'enabled' | 'grantedCourses'> | null | undefined,
  courses: readonly AcademyCourse[],
): AcademyCourse[] {
  const publicados = courses.filter(c => c.published);
  const abiertos = access?.enabled ? new Set(cursosVisibles(access, publicados).map(c => c.id)) : new Set<string>();
  return publicados
    .filter(c => esPrimerosPasos(c) || abiertos.has(c.id))
    .sort((a, b) => a.order - b.order);
}

export interface VideoDeArranque { curso: AcademyCourse; leccion: AcademyLesson; hecho: boolean }

/** Los vídeos de Primeros pasos en orden, para la sala de espera: los mismos que
 *  abren Training Lab. Un vídeo nuevo en ese curso sale aquí sin tocar código. */
export function videosDeArranque(
  courses: readonly AcademyCourse[],
  lessons: readonly AcademyLesson[],
  progress: Pick<AcademyProgress, 'completed'> | null | undefined,
): VideoDeArranque[] {
  return cursosDelAtleta(null, courses).flatMap(curso =>
    lessons
      .filter(l => l.courseId === curso.id)
      .sort((a, b) => a.order - b.order)
      .map(leccion => ({ curso, leccion, hecho: !!progress?.completed[leccion.id] })));
}

/** La regla de desbloqueo que cuenta: en Primeros pasos, ninguna (ni la del curso ni la de sus lecciones). */
export function reglaEfectiva(course: Pick<AcademyCourse, 'inicial' | 'unlockRule'>, lesson?: Pick<AcademyLesson, 'unlockRule'>): UnlockRule | undefined {
  if (esPrimerosPasos(course)) return undefined;
  return lesson?.unlockRule ?? course.unlockRule;
}

/** Minutos del curso sumando sus lecciones; 0 si ninguna trae duración. */
export const minutosDeCurso = (lecciones: readonly Pick<AcademyLesson, 'durationSec'>[]): number =>
  Math.round(lecciones.reduce((s, l) => s + (l.durationSec ?? 0), 0) / 60);

/** Miniatura del vídeo. Solo YouTube la sirve sin clave; con Vimeo no hay y se pinta la portada generada. */
export function miniaturaDeVideo(l: Pick<AcademyLesson, 'videoProvider' | 'videoId'> | undefined, grande = false): string | undefined {
  if (!l || l.videoProvider !== 'youtube' || !/^[\w-]{6,}$/.test(l.videoId)) return undefined;
  return `https://i.ytimg.com/vi/${l.videoId}/${grande ? 'maxresdefault' : 'mqdefault'}.jpg`;
}
