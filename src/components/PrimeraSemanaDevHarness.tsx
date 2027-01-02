import React, { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AcademyCourse, AcademyLesson, MensajeCoach, UserProfile } from '../types';
import { pesoUltimoKey } from '../hooks/useAthleteWeight';
import { addDays, hoyIsoLocal } from '../utils/trainingWeek';
import PlanInPreparationCard from './PlanInPreparationCard';
import PrimeraSemanaCard from './home/PrimeraSemanaCard';
import { claveMensajesAtleta } from './home/LoUltimoDeDani';

/* Banco de pruebas de la primera semana (29-10) — `/dev/primera-semana`:
   la sala de espera con fecha comprometida y el mensaje «he leído tu alta»,
   y la lista «Tu primera semana» en Inicio (día 3, un paso hecho). */

const HOY = hoyIsoLocal();
const EMAIL = 'dev.atleta@example.com';
const base: UserProfile = { userId: 'uid_dev', email: EMAIL, displayName: 'David Macías', role: 'client', avatarUrl: '', level: 0, currentStreak: 0, maxStreak: 0, initialWeight: 0, targetWeight: 0, actualWeight: 0, createdAt: `${addDays(HOY, -1)}T10:00:00.000Z` };
const ESPERANDO: UserProfile = { ...base, planPrometidoPara: addDays(HOY, 2) };
const CON_PLAN: UserProfile = { ...base, planPublishedAt: `${addDays(HOY, -2)}T10:00:00.000Z` };
const MENSAJES: MensajeCoach[] = [{
  id: 'alta_leida', athleteId: EMAIL, tipo: 'implantacion', autor: 'coach', estado: 'aprobado', fecha: HOY, creadoEn: '', firmadoEn: '',
  texto: 'He leído tu alta, David. Lo del hombro lo tengo en cuenta y empezamos con 4 días, como me has dicho. El jueves tienes el plan.',
}];

/* El curso real de Primeros pasos, para los vídeos de la sala de espera. */
const CURSO_PP: AcademyCourse = { id: 'pp', order: 0, title: 'Primeros pasos: cómo usar la app', category: 'entrenamiento', description: '', published: true, inicial: true, unlockRule: { type: 'immediate' }, lessonCount: 4 };
const LECCIONES_PP: AcademyLesson[] = ([
  ['Presentación', 'LjMoYBjIYnU', 215, 'Qué es la app, cómo está organizada y qué vas a encontrar en cada pestaña.'],
  ['Entrenamiento', 'Qllly6ytJng', 1051, 'Cómo registrar tus entrenos: kilos, repeticiones, RIR, descansos y todas las técnicas.'],
  ['Alimentación', 'YMqaLjCo1MA', 893, 'Tu diario, tu objetivo del día, cómo añadir alimentos y cómo usar las recetas.'],
  ['Ajustes', 'PRTbYZ5lTqE', 361, 'Tu perfil, tus preferencias y cómo dejar la app a tu gusto.'],
] as const).map(([title, videoId, durationSec, description], order) => ({ id: `pp${order}`, courseId: 'pp', order, title, videoProvider: 'youtube', videoId, durationSec, description }));

/** Para la galería de variantes. */
export const FIXTURE_PRIMERA_SEMANA = {
  esperando: ESPERANDO, conPlan: CON_PLAN,
  /** `vistos`: cuántos vídeos de Primeros pasos lleva ya vistos. */
  sembrar(c: QueryClient, vistos = 0) {
    c.setQueryData(['academyCourses'], [CURSO_PP]);
    c.setQueryData(['academyLessons'], LECCIONES_PP);
    c.setQueryData(['academyProgress', EMAIL], { athleteId: EMAIL, courseProgress: {}, completed: Object.fromEntries(LECCIONES_PP.slice(0, vistos).map(l => [l.id, HOY])) });
    c.setQueryData(['progressPhotos', EMAIL], []);
    c.setQueryData(pesoUltimoKey(EMAIL), null);
    c.setQueryData(claveMensajesAtleta(EMAIL, addDays(HOY, -29)), MENSAJES);
  },
};

export default function PrimeraSemanaDevHarness() {
  const client = useMemo(() => {
    const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    c.setQueryData(['progressPhotos', EMAIL], []);
    c.setQueryData(pesoUltimoKey(EMAIL), null);
    c.setQueryData(claveMensajesAtleta(EMAIL, addDays(HOY, -29)), MENSAJES);
    return c;
  }, []);
  return (
    <QueryClientProvider client={client}>
      <div className="min-h-screen bg-bg text-ink p-4">
        <div className="max-w-sm mx-auto space-y-6">
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">/dev/primera-semana — datos de mentira</p>
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">Día 0 · sala de espera</p>
          <PlanInPreparationCard profile={ESPERANDO} onNavigate={() => undefined} />
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">Día 3 · Inicio</p>
          <PrimeraSemanaCard
            profile={CON_PLAN}
            assignments={[{ date: addDays(HOY, -1), status: 'completed' }, { date: HOY, status: 'pending' }]}
            pesos={[]}
            respuestas={[]}
            onNavigate={() => undefined}
          />
        </div>
      </div>
    </QueryClientProvider>
  );
}
