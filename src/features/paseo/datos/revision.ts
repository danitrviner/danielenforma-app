import type { BodyMeasurement, Questionnaire, QuestionnaireAssignment, QuestionnaireResponse } from '../../../types';
import { buildQuestionnaireFromPreset, presetPorTitulo, TITULO_TU_SEMANA } from '../../../data/questionnairePresets';
import { EMAIL, HOY, dia } from './atleta';

/* La revisión del atleta de ejemplo: el cuestionario oficial «Tu semana»
   abierto hoy y sin contestar, cinco semanas ya respondidas (la última, con mi
   respuesta en sus tres bloques) y unas medidas para que las gráficas tengan
   algo que pintar. */

/** El cuestionario de la semana, el de verdad: la plantilla oficial. */
export const TU_SEMANA: Questionnaire = {
  ...buildQuestionnaireFromPreset(presetPorTitulo(TITULO_TU_SEMANA)!, 'coach'),
  id: 'pz_q_semana',
} as Questionnaire;

/** Uno más sencillo, el que Marcos contestó las semanas anteriores. */
const ANTERIOR: Questionnaire = {
  id: 'pz_q_anterior', ownerId: 'coach', title: 'Revisión semanal',
  questions: [
    { id: 'pz_p1', label: '¿Cómo has dormido esta semana?', type: 'scale', required: true, scaleMin: 1, scaleMax: 10, scaleMinLabel: 'Fatal', scaleMaxLabel: 'De lujo' },
    { id: 'pz_p2', label: 'Energía en los entrenos', type: 'scale', required: true, scaleMin: 1, scaleMax: 10 },
    { id: 'pz_p3', label: '¿Algo que quieras contarme?', type: 'text', required: false },
  ],
} as Questionnaire;

export const CUESTIONARIOS: Questionnaire[] = [TU_SEMANA, ANTERIOR];

export const ASIGNACIONES_Q: QuestionnaireAssignment[] = [
  { id: 'pz_as_semana', questionnaireId: TU_SEMANA.id, athleteId: EMAIL, schedule: { type: 'once' }, startDate: HOY, active: true, createdAt: dia(-1) },
];

export const RESPUESTAS: QuestionnaireResponse[] = [35, 28, 21, 14, 7].map((d, i) => ({
  id: `pz_r_${i}`, questionnaireId: ANTERIOR.id, assignmentId: 'pz_as_anterior', athleteId: EMAIL,
  submittedAt: `${dia(-d)}T19:12:00.000Z`,
  answers: [
    { questionId: 'pz_p1', value: [5, 6, 6, 8, 7][i] },
    { questionId: 'pz_p2', value: [6, 7, 5, 8, 9][i] },
    { questionId: 'pz_p3', value: ['Semana liada en el trabajo.', 'Mejor.', 'Dormí mal el martes.', 'Todo bien.', 'Muy fino esta semana.'][i] },
  ],
  ...(i === 4 ? {
    respuestaCoach: {
      texto: '', enviadaEn: `${dia(-5)}T09:30:00.000Z`, canal: 'app' as const,
      bloques: {
        comoHaIdo: 'Buena semana, Marcos: 4 de 4 entrenos y el peso bajando 0,4 kg a la semana, justo el ritmo que buscamos. Lo de la rodilla en la sentadilla lo he leído.',
        queCambia: 'Esta semana subo una serie en jalón y te bajo 100 kcal los días que no entrenas. Lo demás, igual.',
        queEspero: 'Otra semana entre 80,1 y 80,9 kg y la sentadilla sin molestia. Si la rodilla sigue, me lo pones en la revisión.',
      },
    },
  } : {}),
})) as QuestionnaireResponse[];

export const MEDIDAS: BodyMeasurement[] = ([['cintura', 91], ['pecho', 101], ['cadera', 99], ['biceps_der_contraido', 36]] as const)
  .flatMap(([metricKey, base]) => [0, 1, 2].map(i => ({
    id: `pz_bm_${metricKey}_${i}`, athleteId: EMAIL, date: dia(-(70 - i * 28)),
    metricKey, value: Math.round((base - i * 0.9) * 10) / 10,
    unit: 'cm' as const, source: 'questionnaire' as const, createdAt: `${dia(-(70 - i * 28))}T09:00:00.000Z`,
  }))) as BodyMeasurement[];
