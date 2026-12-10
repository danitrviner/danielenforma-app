import type { UserProfile } from '../../../types';
import { hoyIsoLocal, addDays } from '../../../utils/trainingWeek';
import { NOVEDADES } from '../../../data/novedades';

/* El atleta de ejemplo del paseo: Marcos, en definición, tercera semana de su
   bloque. Es el mismo personaje de los vídeos de «Primeros pasos», para que lo
   que el cliente ve aquí y lo que ve allí cuenten la misma historia.

   Nada de esto existe en Firestore: vive en la caché del paseo (sembrar.ts). */

export const HOY = hoyIsoLocal();
export const dia = (n: number) => addDays(HOY, n);
export const EMAIL = 'marcos@paseo.enforma';
export const UID = 'uid_paseo';

/** Lunes de la semana de hoy. */
export const LUNES = (() => {
  const d = new Date(`${HOY}T12:00:00`);
  return addDays(HOY, -((d.getDay() + 6) % 7));
})();

export const PERFIL = {
  userId: UID, email: EMAIL, displayName: 'Marcos', role: 'client', avatarUrl: '',
  level: 2, currentStreak: 6, maxStreak: 11,
  initialWeight: 84.2, targetWeight: 78, actualWeight: 80.4,
  createdAt: `${dia(-40)}T10:00:00.000Z`,
  planPublishedAt: `${dia(-36)}T10:00:00.000Z`,
  // Con las novedades ya vistas y el consentimiento dado no salta ninguna hoja
  // por su cuenta encima de Inicio.
  novedadesVistas: NOVEDADES[0]?.id,
  // Su día de revisión es dentro de tres: la revisión se le abre hoy, sea el
  // día de la semana que sea cuando alguien haga el paseo.
  diaRevision: (new Date(`${HOY}T12:00:00`).getDay() + 3) % 7,
  // Los avisos de «solo dos veces» ya vistos: tapaban lo que se quiere enseñar.
  avisosVistos: { coachmark_photos_upload_hint: 2 },
} as UserProfile;

/**
 * Borra lo que las pantallas del paseo dejan en el almacenamiento del
 * navegador (el borrador de la sesión, el descanso en curso…). Todo va con el
 * correo del atleta de ejemplo en la clave, así que no puede tocar nada del
 * atleta de verdad. Se llama antes de montar cada escena —si no, el descanso
 * que se enseña en un paso seguiría corriendo en el siguiente— y al salir.
 */
export function limpiarRastroDelPaseo(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const clave = localStorage.key(i);
      if (clave && clave.toLowerCase().includes(EMAIL)) localStorage.removeItem(clave);
    }
  } catch {
    // Sin almacenamiento (modo privado): no hay nada que limpiar.
  }
}
