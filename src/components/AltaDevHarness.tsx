import React from 'react';
import AthleteOnboardingWizard from './AthleteOnboardingWizard';
import type { UserProfile } from '../types';

/* El asistente de alta de verdad con un perfil de mentira — ruta `/dev/alta`,
   solo en desarrollo. Para ver el primer paso (nombre, apellidos, mote y
   teléfono) sin crear una cuenta. `?nombre=` simula el nombre que ya trae el
   perfil. Lo que se escribe va al almacenamiento local de este navegador. */
export default function AltaDevHarness() {
  const nombre = new URLSearchParams(location.search).get('nombre') ?? 'prueba.alta';
  const perfil = {
    userId: 'dev-alta', email: 'prueba.alta@enforma.app', displayName: nombre, role: 'client',
    avatarUrl: '', level: 0, currentStreak: 0, maxStreak: 0, initialWeight: 0, targetWeight: 0, actualWeight: 0,
  } as UserProfile;
  return <AthleteOnboardingWizard profile={perfil} onComplete={() => alert('Alta terminada')} onNombre={d => console.log('onNombre', d)} />;
}
