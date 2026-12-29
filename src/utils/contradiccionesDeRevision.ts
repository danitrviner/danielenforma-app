import type { NoCuadra, NotaRevision, Questionnaire, QuestionnaireResponse } from '../types.js';
import { fechaCorta } from './trainingWeek.js';
import { diasEntre } from './preparacionDeRevision.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Lo que no cuadra y se puede calcular (29-12-2026)

   «No cuadra» junta lo que dice el atleta (o lo que dijo Dani) con lo que hay
   en la app. La mayoría lo escribe quien prepara la revisión, porque sale de
   leer el chat y el vídeo. Estas dos salen solas de los datos:

     1. Dice que ha cumplido los entrenos y la app tiene menos (o al revés).
     2. Una promesa de Dani («prometí cambiar…») que sigue abierta una
        revisión después.

   Puro. No acusa: dice las dos cosas y deja la lectura a Dani (lo normal en
   la primera es una sesión sin registrar).
   ═══════════════════════════════════════════════════════════════════════════ */

export interface NoCuadraCalculado extends NoCuadra { id: string }

const SENAL_ENTRENOS = 'adherencia.entrenos';
/** Una promesa abierta empieza a no cuadrar cuando ya ha pasado otra revisión. */
export const DIAS_PARA_PROMESA_VIEJA = 7;
const MAXIMO_DE_PROMESAS = 3;

/** Lo que contestó a «¿cuánto has cumplido con los entrenos?», de 0 (nada) a 1 (todo). */
export function cumplimientoQueDice(
  respuesta: QuestionnaireResponse | null | undefined, questionnaires: readonly Questionnaire[],
): { valor: number; maximo: number; fraccion: number } | null {
  if (!respuesta) return null;
  const preguntas = questionnaires.find(q => q.id === respuesta.questionnaireId)?.questions ?? questionnaires.flatMap(q => q.questions);
  const pregunta = preguntas.find(p => p.signalKey === SENAL_ENTRENOS && respuesta.answers.some(a => a.questionId === p.id));
  if (!pregunta) return null;
  const valor = Number(respuesta.answers.find(a => a.questionId === pregunta.id)?.value);
  const minimo = pregunta.scaleMin ?? 1;
  const maximo = pregunta.scaleMax ?? 10;
  if (!Number.isFinite(valor) || maximo <= minimo || valor < minimo || valor > maximo) return null;
  return { valor, maximo, fraccion: (valor - minimo) / (maximo - minimo) };
}

export function contradiccionesDeRevision(o: {
  hoy: string;
  /** La respuesta de esta revisión, si la ha enviado. */
  respuesta?: QuestionnaireResponse | null;
  questionnaires: readonly Questionnaire[];
  /** Sesiones registradas y las que tocaban en la semana de la revisión. */
  sesiones?: { hechas: number; tocaban: number | null } | null;
  notas?: readonly NotaRevision[];
}): NoCuadraCalculado[] {
  const out: NoCuadraCalculado[] = [];

  const dice = cumplimientoQueDice(o.respuesta, o.questionnaires);
  const s = o.sesiones;
  if (dice && s && s.tocaban != null && s.tocaban > 0) {
    const hay = `la app tiene ${s.hechas} de ${s.tocaban} ${s.tocaban === 1 ? 'sesión' : 'sesiones'}`;
    const nota = `Marcó ${dice.valor} de ${dice.maximo} en «cumplimiento de entrenos».`;
    const faltan = s.tocaban - s.hechas;
    if (dice.fraccion >= 1 && faltan > 0) {
      out.push({ id: 'entrenos_de_mas', dice: 'Dice que ha cumplido todos los entrenos', hay, nota: `${nota} Lo normal es una sesión sin registrar.` });
    } else if (dice.fraccion >= 0.75 && s.hechas / s.tocaban < 0.6) {
      out.push({ id: 'entrenos_de_mas', dice: 'Dice que ha cumplido casi todos los entrenos', hay, nota: `${nota} O no las registra o no las hace.` });
    } else if (dice.fraccion <= 0.25 && faltan <= 0) {
      out.push({ id: 'entrenos_de_menos', dice: 'Dice que casi no ha cumplido con los entrenos', hay, nota: `${nota} Puede que hable de cómo le salieron, no de si fue.` });
    }
  }

  const viejas = (o.notas ?? [])
    .filter(n => n.tipo === 'promesa' && n.estado === 'abierta' && diasEntre(n.fecha, o.hoy) >= DIAS_PARA_PROMESA_VIEJA)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, MAXIMO_DE_PROMESAS);
  for (const n of viejas) {
    const dias = diasEntre(n.fecha, o.hoy);
    out.push({
      id: `promesa_${n.id}`,
      dice: `Prometiste «${n.texto}» el ${fechaCorta(n.fecha)}`,
      hay: `sigue abierta ${dias} días después`,
      ...(n.origen === 'clips' ? { nota: 'Lo dijiste en el vídeo: si ya está hecho, márcala; si no, es lo primero.' } : {}),
    });
  }
  return out;
}
