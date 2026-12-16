/* El aviso que recibe el ATLETA cuando se aprueba una propuesta (08-12-2026).

   Solo dos tipos de propuesta le escriben algo que tiene que leer ya: la
   respuesta a su revisión y un mensaje del coach. Son los mismos dos que avisan
   cuando Dani los manda a mano desde la app (`RespuestaCoachBox` →
   `revision_respondida`, `MensajesCoachPanel` → `coach_mensaje`), con el mismo
   título, el mismo enlace y la misma clave, así que firmar un mensaje a mano
   después de aprobarlo no suena dos veces.

   El resto de propuestas (dieta, bloque, calendario…) no avisan: el atleta las
   ve al abrir la app, y de los cambios que importan se entera por el mensaje
   que las acompaña.

   Puro: decide el aviso, no lo escribe ni lo manda. Lo usa el puente
   (`scripts/asistente.ts aprobar`). */
import type { AiProposal, AppNotification, MensajeAtletaProposalPayload, RespuestaRevisionProposalPayload } from '../types.js';
import { COACH_NOMBRE } from '../utils/coach.js';

export interface AvisoDeAprobacion {
  /** Id determinista del documento en `notifications`. */
  clave: string;
  aviso: Omit<AppNotification, 'id'>;
}

const CUERPO_MAX = 120;

export function avisoAlAprobar(p: Pick<AiProposal, 'id' | 'kind' | 'athleteId' | 'payload'>, ahora: string): AvisoDeAprobacion | null {
  if (p.kind === 'respuestaRevision') {
    const { responseId, texto } = p.payload as RespuestaRevisionProposalPayload;
    if (!responseId || !texto?.trim()) return null;
    return {
      clave: `notif_rc_${responseId}_${ahora}`,
      aviso: {
        recipientEmail: p.athleteId, type: 'revision_respondida', title: `${COACH_NOMBRE} ha revisado tu semana`,
        body: texto.trim().slice(0, CUERPO_MAX), link: 'checkin', createdAt: ahora, read: false,
      },
    };
  }
  if (p.kind === 'mensajeAtleta') {
    const { texto } = p.payload as MensajeAtletaProposalPayload;
    if (!texto?.trim()) return null;
    return {
      // Mismo id que el mensaje que crea `aplicarPropuesta` (`propuesta_<id>`).
      clave: `notif_mc_propuesta_${p.id}`,
      aviso: {
        recipientEmail: p.athleteId, type: 'coach_mensaje', title: `${COACH_NOMBRE} te ha escrito`,
        body: texto.trim().slice(0, CUERPO_MAX), link: 'home', createdAt: ahora, read: false,
      },
    };
  }
  return null;
}
