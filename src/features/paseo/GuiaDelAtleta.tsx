import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { UserProfile } from '../../types';
import { PaginaDePreguntas } from '../../components/PreguntasFrecuentes';
import { usePaseoDelAtleta } from './usePaseoDelAtleta';

/* Las dos rutas de ayuda del atleta que ya tiene plan: `/preguntas` (las
   preguntas frecuentes) y `/paseo` (el paseo por la app). Se llega desde
   Perfil › Ajustes › Soporte.

   App.tsx las pinta EN VEZ de la aplicación, no dentro: mientras el paseo está
   abierto no puede haber otra pantalla montada (PaseoPorLaApp.tsx). Quien
   todavía está en la sala de espera no pasa por aquí: allí las dos cosas las
   lleva PlanEnEsperaScreen. */

const VUELTA = '/profile?tab=ajustes';

interface Props {
  profile: UserProfile;
  pantalla: 'paseo' | 'preguntas';
  onProfileChanged: (cambios: Partial<UserProfile>) => void;
}

export default function GuiaDelAtleta({ profile, pantalla, onProfileChanged }: Props) {
  const navigate = useNavigate();
  const { paseo, abrir, estado, abierto } = usePaseoDelAtleta(profile, onProfileChanged, pantalla === 'paseo');

  // En `/paseo`, cerrar el paseo es volver a Ajustes. El efecto del gancho que
  // guarda el progreso está declarado antes que este, así que corre primero.
  useEffect(() => {
    if (pantalla === 'paseo' && !abierto) navigate(VUELTA, { replace: true });
  }, [pantalla, abierto, navigate]);

  if (paseo) return paseo;
  if (pantalla === 'paseo') return <div className="min-h-screen bg-bg" />;
  return <PaginaDePreguntas onVolver={() => navigate(VUELTA)} onPaseo={abrir} estadoDelPaseo={estado} />;
}
