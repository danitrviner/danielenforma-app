import type { AiProposal, Questionnaire, QuestionnaireResponse, RespuestaRevisionProposalPayload, UserProfile } from '../types.js';
import { colaDeRevisiones, nombreDelDia, type FilaCola } from './colaDeRevisiones.js';
import { normalizarDiaRevision } from './cicloRevision.js';

/* ═══════════════════════════════════════════════════════════════════════════
   La semana de revisiones (29-12-2026)

   La lista del menú Revisiones: una fila por CLIENTE (no por respuesta),
   separadas por su día de revisión, con el estado de la respuesta de Dani.
   Se apoya en `colaDeRevisiones` para el ciclo, los avisos y la prioridad; aquí
   solo se agrupa por día y se cruza con lo que Dani ya contestó y con las
   propuestas pendientes.

   Puro: recibe atletas, respuestas, plantillas y propuestas ya leídos.
   ═══════════════════════════════════════════════════════════════════════════ */

/** `borrador`: el asistente dejó una respuesta preparada, pendiente de tu firma. */
export type EstadoRespuesta = 'sin_enviar' | 'por_contestar' | 'borrador' | 'respondida';

export interface FilaSemana extends FilaCola {
  /** Lo que envió en este ciclo, lo más reciente primero. */
  respuestas: QuestionnaireResponse[];
  /** La respuesta que se contesta (ver `principalDe`), o null si no ha enviado. */
  principal: QuestionnaireResponse | null;
  estado: EstadoRespuesta;
  /** Cambios pendientes de este cliente. El borrador de la respuesta no
   *  cuenta: ya lo dice el estado, y la ficha tampoco lo cuenta. */
  propuestas: number;
}

export interface DiaDeRevisiones {
  /** 0 = domingo … 6 = sábado. */
  dia: number;
  nombre: string;
  esHoy: boolean;
  filas: FilaSemana[];
}

type Propuesta = Pick<AiProposal, 'athleteId' | 'kind' | 'status' | 'payload'>;

const GRUPO: Record<EstadoRespuesta, number> = { por_contestar: 0, borrador: 0, sin_enviar: 1, respondida: 2 };

/** A cuál de los envíos del ciclo se contesta: el que ya tiene respuesta; si
 *  no, el que tiene un borrador preparado; si no, el más completo (el
 *  cuestionario de la semana gana a uno suelto de dos preguntas). */
function principalDe(delCiclo: QuestionnaireResponse[], conBorrador: Set<string>): QuestionnaireResponse | null {
  if (delCiclo.length === 0) return null;
  return delCiclo.find(r => !!r.respuestaCoach)
    ?? delCiclo.find(r => conBorrador.has(r.id))
    ?? [...delCiclo].sort((a, b) => b.answers.length - a.answers.length || b.submittedAt.localeCompare(a.submittedAt))[0];
}

export function semanaDeRevisiones(e: {
  hoy: string;
  atletas: UserProfile[];
  responses: QuestionnaireResponse[];
  questionnaires: Pick<Questionnaire, 'questions'>[];
  propuestas: Propuesta[];
}): DiaDeRevisiones[] {
  const diaHoy = new Date(e.hoy + 'T00:00:00').getDay();
  const cola = colaDeRevisiones({ hoy: e.hoy, atletas: e.atletas, responses: e.responses, questionnaires: e.questionnaires });

  const porAtleta = new Map<string, QuestionnaireResponse[]>();
  for (const r of e.responses) {
    const k = r.athleteId.toLowerCase();
    porAtleta.set(k, [...(porAtleta.get(k) ?? []), r]);
  }
  const pendientes = e.propuestas.filter(p => p.status === 'proposed');
  const propuestasDe = new Map<string, Propuesta[]>();
  for (const p of pendientes) {
    const k = p.athleteId.toLowerCase();
    propuestasDe.set(k, [...(propuestasDe.get(k) ?? []), p]);
  }

  const porDia = new Map<number, FilaSemana[]>();
  for (const fila of cola) {
    const email = fila.atleta.email.toLowerCase();
    const respuestas = (porAtleta.get(email) ?? [])
      .filter(r => r.submittedAt.slice(0, 10) >= fila.ciclo)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    const suyas = propuestasDe.get(email) ?? [];
    const idsDelCiclo = new Set(respuestas.map(r => r.id));
    const conBorrador = new Set(
      suyas.filter(p => p.kind === 'respuestaRevision')
        .map(p => (p.payload as RespuestaRevisionProposalPayload).responseId)
        .filter(id => idsDelCiclo.has(id)),
    );
    const principal = principalDe(respuestas, conBorrador);
    const estado: EstadoRespuesta = !principal ? 'sin_enviar'
      : principal.respuestaCoach ? 'respondida'
      : conBorrador.size > 0 ? 'borrador'
      : 'por_contestar';
    const dia = normalizarDiaRevision(fila.atleta.diaRevision);
    const cambios = suyas.filter(p =>
      !(p.kind === 'respuestaRevision' && (p.payload as RespuestaRevisionProposalPayload).responseId === principal?.id));
    porDia.set(dia, [...(porDia.get(dia) ?? []), { ...fila, respuestas, principal, estado, propuestas: cambios.length }]);
  }

  // Lunes primero (1…6, 0), y el día de hoy por delante de todos.
  const enSemana = (d: number) => (d + 6) % 7;
  return [...porDia.entries()]
    .sort(([a], [b]) => Number(b === diaHoy) - Number(a === diaHoy) || enSemana(a) - enSemana(b))
    .map(([dia, filas]) => ({
      dia, nombre: nombreDelDia(dia), esHoy: dia === diaHoy,
      // Primero lo que se puede contestar, luego quien no ha enviado y al
      // final lo ya respondido. `sort` es estable: dentro de cada grupo se
      // queda el orden de la cola (prioridad de los avisos).
      filas: [...filas].sort((x, y) => GRUPO[x.estado] - GRUPO[y.estado]),
    }));
}

export function resumenDeLaSemana(dias: DiaDeRevisiones[]): { clientes: number; enviadas: number; porContestar: number; respondidas: number } {
  const filas = dias.flatMap(d => d.filas);
  return {
    clientes: filas.length,
    enviadas: filas.filter(f => f.enviada).length,
    porContestar: filas.filter(f => f.estado === 'por_contestar' || f.estado === 'borrador').length,
    respondidas: filas.filter(f => f.estado === 'respondida').length,
  };
}

/** El siguiente cliente con la revisión enviada y sin contestar, en el orden de
 *  la pantalla y dando la vuelta. Null si no queda ninguno más. */
export function siguientePorContestar(dias: DiaDeRevisiones[], emailActual: string): string | null {
  const filas = dias.flatMap(d => d.filas);
  const actual = filas.findIndex(f => f.atleta.email.toLowerCase() === emailActual.toLowerCase());
  for (let i = 1; i <= filas.length; i++) {
    const f = filas[(actual + i) % filas.length];
    if (f.atleta.email.toLowerCase() === emailActual.toLowerCase()) continue;
    if (f.estado === 'por_contestar' || f.estado === 'borrador') return f.atleta.email;
  }
  return null;
}
