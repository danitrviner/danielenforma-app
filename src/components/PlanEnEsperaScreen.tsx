import React, { useEffect, useState } from 'react';
import { UserProfile, WeightCheckIn } from '../types';
import PlanInPreparationCard from './PlanInPreparationCard';
import CheckInScreen from './CheckInScreen';
import MiFichaCard from './MiFichaCard';
import { PaginaDePreguntas } from './PreguntasFrecuentes';
import { usePaseoDelAtleta } from '../features/paseo/usePaseoDelAtleta';
import { apuntarVisto, vecesVisto } from '../utils/avisosVistos';
import { useVideosDeArranque } from '../hooks/useVideosDeArranque';
import LessonPlayer from './academy/LessonPlayer';
import { signOut, auth } from '../firebase';
import { Icon, AtlasLogo, Wordmark } from './ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Sala de espera del atleta sin plan — bloqueo total (16-08).

   La tarea 8 del rastreo (14-08) ya resolvía el "valle de la muerte"
   post-onboarding ocultando Rutinas/Academia/Nutrición/Cardio de la barra
   de navegación, dejando Hoy (con PlanInPreparationCard) y Perfil. Dani
   pidió algo más contundente: mismo bloqueo total que el wizard de alta o
   el catálogo de gimnasio — SIN barra de navegación, una única pantalla a
   pantalla completa hasta que el coach publique el plan.

   Las dos acciones de "mientras tanto" (foto inicial, peso) y "ver mi
   anamnesis" seguían necesitando pantallas reales —CheckInScreen—, así que
   en vez de reconstruirlas aquí dentro, este componente es su propio
   mini-navegador: un `vista` local en vez de rutas de verdad (no hace falta
   más — solo hay tres sitios a los que ir, y todos vuelven al mismo punto).
   El Road map salió de aquí el 29-10 (Dani): sin plan no hay nada que ver.

   T7.a (18-08): "ver mi anamnesis" montaba el ProfileScreen COMPLETO, con sus
   cinco pestañas y el Sheet de Ajustes — un atleta bloqueado podía salir a
   media app desde ahí (Road map, Mi gimnasio…), rompiendo el bloqueo total
   que esta pantalla existe para garantizar. Ahora usa MiFichaCard a solas,
   el único bloque que "ver mi anamnesis" necesitaba de verdad, más un
   "Cerrar sesión" propio y discreto — la única salida real que hace falta
   ofrecer aquí, sin abrir Ajustes ni ninguna otra pestaña.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  profile: UserProfile;
  checkins: WeightCheckIn[];
  onLogOut: () => void;
  /** Para reflejar en el perfil en memoria lo que guarda el paseo. */
  onProfileChanged?: (cambios: Partial<UserProfile>) => void;
}

type Vista = 'espera' | 'checkin' | 'perfil' | 'preguntas';

/** Aviso de «solo una vez»: las preguntas frecuentes al terminar el onboarding. */
const AVISO_BIENVENIDA = 'bienvenida_preguntas';

export default function PlanEnEsperaScreen({ profile, checkins, onLogOut, onProfileChanged }: Props) {
  /* Recién terminado el onboarding, lo primero que ve no es la sala de espera
     sino las preguntas frecuentes, con el paseo por la app abajo (Dani, 02-12).
     Solo esa primera vez: después manda la sala de espera, que es donde ve
     cuándo tendrá el plan, y las preguntas quedan a un toque. */
  const [vista, setVista] = useState<Vista>(() => (vecesVisto(profile, AVISO_BIENVENIDA) === 0 ? 'preguntas' : 'espera'));
  useEffect(() => {
    if (vecesVisto(profile, AVISO_BIENVENIDA) === 0) apuntarVisto(profile, AVISO_BIENVENIDA, 1);
    // Una vez, al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* Los vídeos de Primeros pasos de Training Lab (02-01, Dani): se ven aquí
     mismo, sin abrirle la pestaña ni el resto de la app. */
  const { videos, marcarVisto } = useVideosDeArranque(profile.email);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [falloAlMarcar, setFalloAlMarcar] = useState(false);
  const video = videos.find(v => v.leccion.id === videoId);
  // Al pasar al siguiente se queda el scroll abajo, en el botón: se vuelve al vídeo.
  useEffect(() => { setFalloAlMarcar(false); if (videoId) window.scrollTo(0, 0); }, [videoId]);
  const { paseo, abrir: abrirPaseo, estado: estadoDelPaseo } = usePaseoDelAtleta(profile, onProfileChanged);

  const cerrarSesion = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('signOut falló; se cierra la sesión en local igualmente:', err);
    } finally {
      onLogOut();
    }
  };

  // El paseo ocupa la pantalla entera y sustituye a todo lo demás.
  if (paseo) return paseo;

  if (vista === 'preguntas') {
    return <PaginaDePreguntas onVolver={() => setVista('espera')} onPaseo={abrirPaseo} estadoDelPaseo={estadoDelPaseo} />;
  }

  if (video) {
    const delCurso = videos.filter(v => v.curso.id === video.curso.id);
    return (
      <div className="min-h-screen bg-bg">
        <div className="mx-auto max-w-lg px-4 pb-10 pt-[calc(0.75rem+var(--safe-top))]">
          <LessonPlayer
            key={video.leccion.id}
            lesson={video.leccion}
            course={video.curso}
            courseLessons={delCurso.map(v => v.leccion)}
            done={video.hecho}
            completedLessonIds={new Set(delCurso.filter(v => v.hecho).map(v => v.leccion.id))}
            nextLesson={delCurso[delCurso.indexOf(video) + 1]?.leccion}
            onBack={() => setVideoId(null)}
            onComplete={() => {
              setFalloAlMarcar(false);
              marcarVisto(video).catch(err => {
                console.error('No se pudo marcar el vídeo como visto:', err);
                setFalloAlMarcar(true);
              });
            }}
            onOpenLesson={setVideoId}
            textoVolver="Volver"
          />
          {falloAlMarcar && (
            <p role="alert" className="mt-3 text-center font-sans text-body-s text-danger">No se ha podido guardar. Prueba otra vez en un momento.</p>
          )}
        </div>
      </div>
    );
  }

  if (vista !== 'espera') {
    return (
      <div className="min-h-screen bg-bg">
        {/* pt: mismo motivo que el resto de cabeceras fijas de la app — sin
            reservar la safe area, "Volver" queda bajo la isla dinámica. */}
        <div className="sticky top-0 z-10 bg-bg/95 backdrop-blur-sm border-b border-hairline px-4 pt-[calc(0.75rem+var(--safe-top))] pb-3">
          <button
            type="button"
            onClick={() => setVista('espera')}
            className="flex items-center gap-2 font-sans text-label font-bold uppercase tracking-wider text-ink-2 hover:text-accent-ink transition-colors"
          >
            <Icon name="arrow_back" size="s" />
            Volver
          </button>
        </div>
        <div className="max-w-lg mx-auto p-4">
          {vista === 'checkin' && <CheckInScreen profile={profile} checkins={checkins} />}
          {vista === 'perfil' && (
            <div className="space-y-4">
              <MiFichaCard profile={profile} />
              <button
                type="button"
                onClick={cerrarSesion}
                className="w-full flex items-center justify-center gap-2 py-3 text-label font-sans font-bold text-danger"
              >
                <Icon name="logout" size="m" />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] bg-bg flex flex-col">
      <div className="flex-none w-full max-w-lg mx-auto px-6 pt-[calc(2rem+var(--safe-top))] pb-2">
        <div className="flex items-center gap-2">
          <AtlasLogo alt="En Forma" className="w-7 h-7 object-contain" />
          <Wordmark />
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto w-full max-w-lg mx-auto px-6 py-6">
        <PlanInPreparationCard
          profile={profile}
          onNavigate={tab => setVista(tab === 'checkin' ? 'checkin' : 'perfil')}
          onAbrirPreguntas={() => setVista('preguntas')}
          onAbrirPaseo={abrirPaseo}
          videos={videos}
          onAbrirVideo={setVideoId}
        />
      </div>
    </div>
  );
}
