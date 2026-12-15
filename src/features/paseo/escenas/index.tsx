import React from 'react';
import { pantallaDiferida } from '../../../utils/pantallaDiferida';
import type { WeightCheckIn } from '../../../types';
import type { EscenaPaseo } from '../tipos';
import { EMAIL, PERFIL, UID, dia } from '../datos/atleta';
import Marco from './Marco';

/* Las escenas del paseo: cada una, una pantalla real de la app con el atleta
   de ejemplo. Las pantallas se cargan a trozos, igual que en la app: el paseo
   no engorda el arranque de nadie que no lo abra. Y con la misma red que la app:
   si tras un despliegue el trozo ya no existe, recarga una vez (pantallaDiferida.ts). */

const HomeScreen = pantallaDiferida('Paseo_HomeScreen', () => import('../../../components/HomeScreen'));
const TrainingScreen = pantallaDiferida('Paseo_TrainingScreen', () => import('../../../components/TrainingScreen'));
const NutritionHubScreen = pantallaDiferida('Paseo_NutritionHubScreen', () => import('../../../components/NutritionHubScreen'));
const ProfileScreen = pantallaDiferida('Paseo_ProfileScreen', () => import('../../../components/ProfileScreen'));
const Sesion = pantallaDiferida('Paseo_Sesion', () => import('./Sesion'));

const nada = () => {};

// La revisión de esta semana, sin enviar todavía: en Inicio sale como tarea.
const REVISIONES: WeightCheckIn[] = [{
  id: 'pz_ck', userId: UID, email: EMAIL, timestamp: new Date(`${dia(-8)}T18:00:00`), dateStr: dia(-8),
  weight: 80.9, mood: '😊', adherence: 'Sí', notes: 'Buena semana.',
}];

export const ESCENAS: EscenaPaseo[] = [
  {
    id: 'inicio',
    montar: () => (
      <Marco activa="home">
        <HomeScreen profile={PERFIL} checkins={REVISIONES} onNavigate={nada} />
      </Marco>
    ),
  },
  ...([
    ['diario', []],
    ['diario-anadir', ['[aria-label="Añadir a Comida"]']],
    ['recetas', ['texto:=Recetas']],
    ['receta', ['texto:=Recetas', '[aria-label="Abrir Arroz con pollo y verduras"]']],
    ['mi-menu', ['texto:=Mi Menú']],
  ] as [string, string[]][]).map(([id, abrir]): EscenaPaseo => ({
    id,
    abrir,
    montar: () => (
      <Marco activa="nutrition">
        <NutritionHubScreen profile={PERFIL} />
      </Marco>
    ),
  })),
  ...(['resumen', 'revision', 'roadmap', 'preferencias', 'gimnasio', 'ajustes'] as const).map((pestana): EscenaPaseo => ({
    id: `perfil-${pestana}`,
    montar: () => (
      <Marco activa="profile" ruta={`/profile?tab=${pestana}`}>
        <ProfileScreen profile={PERFIL} isCoach={false} checkins={REVISIONES} onRefreshProfile={nada} onLogOut={nada} />
      </Marco>
    ),
  })),
  {
    id: 'revision-cuestionario',
    abrir: ['texto:=Continuar^button'],
    montar: () => (
      <Marco activa="profile" ruta="/profile?tab=revision">
        <ProfileScreen profile={PERFIL} isCoach={false} checkins={REVISIONES} onRefreshProfile={nada} onLogOut={nada} />
      </Marco>
    ),
  },
  {
    id: 'rutinas',
    montar: () => (
      <Marco activa="training">
        <TrainingScreen profile={PERFIL} />
      </Marco>
    ),
  },
  {
    id: 'progresion',
    abrir: ['texto:=Progresión'],
    montar: () => (
      <Marco activa="training">
        <TrainingScreen profile={PERFIL} />
      </Marco>
    ),
  },
  {
    id: 'sesion-descanso',
    abrir: ['[aria-label="Marcar serie como hecha"]'],
    montar: () => <Marco activa="training"><Sesion pagina={0} /></Marco>,
  },
  { id: 'sesion-cierre', montar: () => <Marco activa="training"><Sesion pagina={0} hechas={3} /></Marco> },
  { id: 'sesion-fin', montar: () => <Marco activa="training"><Sesion fin /></Marco> },
  ...[0, 1, 2, 3, 4, 5].map((pagina): EscenaPaseo => ({
    id: `sesion-${pagina + 1}`,
    montar: () => (
      <Marco activa="training">
        <Sesion pagina={pagina} />
      </Marco>
    ),
  })),
];
