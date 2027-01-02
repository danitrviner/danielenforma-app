import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getAllCourses, getAllLessons, getAcademyProgress, markLessonComplete } from '../dbService';
import { videosDeArranque, type VideoDeArranque } from '../utils/academyPrimerosPasos';

/* Los vídeos de Primeros pasos para la sala de espera. Mismas claves de caché
   que AcademyScreen: lo que marque aquí como visto ya sale visto en Training Lab
   cuando se le abra la app. */
export function useVideosDeArranque(email: string) {
  const queryClient = useQueryClient();
  const { data: courses = [] } = useQuery({ queryKey: ['academyCourses'], queryFn: getAllCourses });
  const { data: lessons = [] } = useQuery({ queryKey: ['academyLessons'], queryFn: getAllLessons });
  const { data: progress, isPending } = useQuery({
    queryKey: ['academyProgress', email],
    queryFn: () => getAcademyProgress(email),
  });

  // Hasta saber qué ha visto ya, nada: si no, saldrían un instante como pendientes.
  const videos = isPending ? [] : videosDeArranque(courses, lessons, progress);

  /* A diferencia de Training Lab, aquí NO se apunta el hito «Completaste el
     curso» en el Road map: se guarda reescribiendo el documento entero, y este
     es justo el rato en el que el coach está montando ese Road map. */
  const marcarVisto = async (v: VideoDeArranque) => {
    const delCurso = videos.filter(x => x.curso.id === v.curso.id).map(x => x.leccion.id);
    queryClient.setQueryData(['academyProgress', email], await markLessonComplete(email, v.leccion.id, v.curso.id, delCurso));
  };

  return { videos, marcarVisto };
}
