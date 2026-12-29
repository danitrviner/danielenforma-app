import type {
  AiProposal, MensajeAtletaProposalPayload, RespuestaRevisionProposalPayload, ResumenTecnicoProposalPayload, TareasAtletaProposalPayload,
} from '../types.js';
import { avisoAlAprobar } from '../autopiloto/avisoAlAprobar.js';

/* ¿Aprobar esta propuesta le pone algo delante al atleta en el momento?
 *
 * Lo que la ficha de Revisiones enseña junto a cada cambio, para que aprobar
 * con un toque no mande nada por sorpresa. Son las mismas propuestas que
 * avisan al aprobarse (`avisoAlAprobar`: respuesta a la revisión, mensaje,
 * tareas nuevas, correcciones técnicas) más el feedback de un check-in.
 *
 * `false` NO significa «el atleta no lo ve»: una dieta o un bloque nuevos
 * cambian su plan y los verá al abrir la app. Significa que no le llega un
 * mensaje. */
export function llegaAlAtleta(p: Pick<AiProposal, 'id' | 'kind' | 'athleteId' | 'payload'>): boolean {
  if (p.kind === 'checkinFeedback') return true;
  return avisoAlAprobar(p, '') !== null;
}

/** El texto literal que recibiría el atleta, para leerlo ANTES de aprobar: la
 *  tarjeta de una propuesta enseña el resumen que escribió el asistente, no lo
 *  que se manda. Vacío si no le llega nada. */
export function loQueLeLlega(p: Pick<AiProposal, 'kind' | 'payload'>): string[] {
  const limpio = (xs: (string | undefined)[]) => xs.map(x => x?.trim() ?? '').filter(Boolean);
  switch (p.kind) {
    case 'respuestaRevision': return limpio([(p.payload as RespuestaRevisionProposalPayload).texto]);
    case 'mensajeAtleta': return limpio([(p.payload as MensajeAtletaProposalPayload).texto]);
    case 'tareasAtleta':
      return limpio(((p.payload as TareasAtletaProposalPayload).nuevas ?? []).map(t => (t.detalle?.trim() ? `${t.title} — ${t.detalle.trim()}` : t.title)));
    case 'resumenTecnico': {
      const { exerciseName, claves } = p.payload as ResumenTecnicoProposalPayload;
      return limpio((claves ?? []).map(c => (exerciseName ? `${exerciseName}: ${c}` : c)));
    }
    default: return [];
  }
}
