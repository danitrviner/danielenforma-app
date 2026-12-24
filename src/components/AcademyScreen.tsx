import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserProfile, AcademyCourse, AcademyLesson } from '../types';
import { getAllCourses, getAllLessons, getAcademyProgress, markLessonComplete, getAcademyAccess } from '../dbService';
import { evaluateUnlockRule } from '../utils/academyUnlock';
import { addRoadmapMilestone } from '../utils/roadmapMilestones';
import LessonPlayer from './academy/LessonPlayer';
import IndiceAcademia, { CursoResuelto } from './academy/IndiceAcademia';
import FichaCurso from './academy/FichaCurso';
import { cursosDelAtleta, esPrimerosPasos, reglaEfectiva } from '../utils/academyPrimerosPasos';
import { siguienteLeccion } from '../utils/academyContinuar';
import { progresoRecalculado } from '../utils/academyAdmin';
import { Skeleton } from './ui';
import { EmptyState, PageHeader } from './ui';

interface Props {
  profile: UserProfile;
}

export default function AcademyScreen({ profile }: Props) {
  const queryClient = useQueryClient();
  const [openCourseId, setOpenCourseId] = useState<string | null>(null);
  const [openLessonId, setOpenLessonId] = useState<string | null>(null);

  const { data: access, isPending: loadingAccess } = useQuery({
    queryKey: ['academyAccess', profile.email],
    queryFn: () => getAcademyAccess(profile.email),
  });
  const { data: courses = [], isPending: loadingCourses } = useQuery({
    queryKey: ['academyCourses'],
    queryFn: getAllCourses,
  });
  const { data: lessons = [], isPending: loadingLessons } = useQuery({
    queryKey: ['academyLessons'],
    queryFn: getAllLessons,
  });
  const { data: progress, isPending: loadingProgress } = useQuery({
    queryKey: ['academyProgress', profile.email],
    queryFn: () => getAcademyProgress(profile.email),
  });

  const loading = loadingAccess || loadingCourses || loadingLessons || loadingProgress;

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full rounded-surface" />
        <Skeleton className="h-32 w-full rounded-surface" />
      </div>
    );
  }

  // Primeros pasos (los cursos «iniciales») lo ve todo el mundo, con o sin
  // acceso del coach y sin candado. El resto, lo que el coach haya abierto.
  const publishedCourses = cursosDelAtleta(access, courses);
  if (publishedCourses.length === 0 && !access?.enabled) {
    return <EmptyState icon="lock" title="Training Lab aún no disponible" description="Tu entrenador todavía no te ha dado acceso a Training Lab." />;
  }
  // El % de cada curso se recalcula con las lecciones que hay ahora: si el coach
  // añade una a un curso terminado, deja de verse al 100 % al abrirlo.
  const progressSafe = progresoRecalculado(progress ?? { athleteId: profile.email, completed: {}, courseProgress: {} }, courses, lessons);
  const courseTitleById = (id: string) => courses.find(c => c.id === id)?.title ?? '';
  const leccionesDe = (courseId: string) => lessons.filter(l => l.courseId === courseId).sort((x, y) => x.order - y.order);
  const desbloqueo = (c: AcademyCourse, l?: AcademyLesson) =>
    evaluateUnlockRule(reglaEfectiva(c, l), { profile, progress: progressSafe }, courseTitleById);
  const resolver = (c: AcademyCourse): CursoResuelto => {
    const delCurso = leccionesDe(c.id);
    return {
      curso: c, lecciones: delCurso,
      pct: progressSafe.courseProgress[c.id] ?? 0,
      hechas: delCurso.filter(l => progressSafe.completed[l.id]).length,
      ...desbloqueo(c),
    };
  };

  const openCourse = openCourseId ? publishedCourses.find(c => c.id === openCourseId) : null;
  const courseLessons = openCourse ? leccionesDe(openCourse.id) : [];
  const openLesson = openLessonId ? courseLessons.find(l => l.id === openLessonId) : null;

  const handleCompleteLesson = async (lesson: AcademyLesson) => {
    if (!openCourse) return;
    const courseLessonIds = courseLessons.map(l => l.id);
    const updated = await markLessonComplete(profile.email, lesson.id, openCourse.id, courseLessonIds);
    queryClient.setQueryData(['academyProgress', profile.email], updated);
    /* Aquí se recargaba el perfil para que se viera subir el XP de la lección.
       Sin XP, el perfil no cambia al completar una lección: la única marca de
       progreso es `academyProgress`, que ya se acaba de escribir arriba. */
    const justCompletedCourse = updated.courseProgress[openCourse.id] === 100 && progressSafe.courseProgress[openCourse.id] !== 100;
    if (justCompletedCourse) {
      addRoadmapMilestone(profile.email, `milestone_course_${openCourse.id}`, `Completaste el curso "${openCourse.title}"`)
        .catch(err => console.warn('addRoadmapMilestone (course) failed:', err));
    }
  };

  // ── DETALLE DE LECCIÓN ──────────────────────────────────────────────────
  if (openLesson && openCourse) {
    const done = !!progressSafe.completed[openLesson.id];
    const lessonIndex = courseLessons.findIndex(l => l.id === openLesson.id);
    const nextLesson = courseLessons[lessonIndex + 1];

    return (
      <LessonPlayer
        lesson={openLesson}
        course={openCourse}
        courseLessons={courseLessons}
        done={done}
        completedLessonIds={new Set(Object.keys(progressSafe.completed))}
        nextLesson={nextLesson}
        onBack={() => setOpenLessonId(null)}
        onComplete={() => handleCompleteLesson(openLesson)}
        onOpenLesson={id => setOpenLessonId(id)}
      />
    );
  }

  // ── DETALLE DE CURSO (lista de lecciones) ───────────────────────────────
  if (openCourse) {
    return (
      <FichaCurso
        curso={resolver(openCourse)}
        lecciones={courseLessons.map(l => ({ leccion: l, hecha: !!progressSafe.completed[l.id], ...desbloqueo(openCourse, l) }))}
        onBack={() => setOpenCourseId(null)}
        onAbrirLeccion={id => setOpenLessonId(id)}
      />
    );
  }

  // ── PORTADA ──────────────────────────────────────────────────────────────
  const resueltos = publishedCourses.map(resolver);
  // Por dónde iba. Solo entre los cursos que puede abrir de verdad: empujar a
  // uno con candado sería ofrecerle una puerta cerrada.
  const continuar = siguienteLeccion(progressSafe, resueltos.filter(r => r.unlocked).map(r => r.curso), lessons);

  return (
    <div className="pantalla space-y-6">
      <PageHeader title="Training Lab" subtitle="Formación — entrenamiento, nutrición y más" />
      <IndiceAcademia
        primerosPasos={resueltos.find(r => esPrimerosPasos(r.curso)) ?? null}
        cursos={resueltos.filter(r => !esPrimerosPasos(r.curso))}
        completed={progressSafe.completed}
        continuar={continuar}
        soloPrimerosPasos={!access?.enabled}
        onAbrirCurso={setOpenCourseId}
        onAbrirLeccion={(courseId, lessonId) => { setOpenCourseId(courseId); setOpenLessonId(lessonId); }}
      />
    </div>
  );
}
