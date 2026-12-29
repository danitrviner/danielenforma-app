import React, { useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AiProposal, QuestionnaireResponse, UserProfile } from '../types';
import { claveRespuestasDeBandeja, clavePlantillasDelCoach, desdeDeLaBandeja } from '../hooks/useRevisionesSinLeer';
import { bodyweightForAthleteKey } from '../hooks/useAthleteWeight';
import { addDays, hoyIsoLocal } from '../utils/trainingWeek';
import { FIXTURE_REVISION_COACH, sembrarRevisionCoach } from './RevisionCoachDevHarness';
import RevisionesSemana from './revisiones/RevisionesSemana';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas de Revisiones (29-12-2026) — `/dev/revisiones`.

   Sin sesión de coach en desarrollo: la lista y la ficha se siembran en la
   caché. El primer cliente es el fixture entero de `/dev/revision-coach` (con
   él se ve la ficha con números de verdad); los demás solo tienen lo justo
   para salir en la lista y abrirse sin pedir nada a Firestore.

   Aprobar, firmar y descartar SÍ intentan escribir y fallan por permisos: lo
   que se comprueba aquí es la pantalla. `?cliente=<email>` abre uno directo.
   ═══════════════════════════════════════════════════════════════════════════ */

const HOY = hoyIsoLocal();
const COACH = 'dev-coach';
const { perfil: GONZALO, logs, ejercicios, cuestionario, respuestas, checkins } = FIXTURE_REVISION_COACH;

const DIA_HOY = new Date(`${HOY}T00:00:00`).getDay();
const MANANA = (DIA_HOY + 1) % 7;

const perfil = (email: string, nombre: string, p: Partial<UserProfile> = {}): UserProfile => ({
  userId: `uid_${email}`, email, displayName: nombre, role: 'client', avatarUrl: '', level: 1, currentStreak: 3, maxStreak: 9,
  initialWeight: 0, targetWeight: 0, actualWeight: 0,
  planStartDate: addDays(HOY, -60), createdAt: `${addDays(HOY, -62)}T10:00:00.000Z`,
  diaRevision: DIA_HOY,
  ...p,
} as UserProfile);

// Los de hoy y los de mañana, para ver los dos grupos sea el día que sea.
const ATLETAS: UserProfile[] = [
  { ...GONZALO, diaRevision: DIA_HOY, planStartDate: addDays(HOY, -60) } as UserProfile,
  perfil('javier@example.com', 'Javier Vergara'),
  perfil('pedro@example.com', 'Pedro Bonares'),
  perfil('ander@example.com', 'Ander Novo'),
  perfil('daniel@example.com', 'Daniel Briz', { diaRevision: MANANA }),
  perfil('marco@example.com', 'Marco Delgado', { diaRevision: MANANA }),
  perfil('roberto@example.com', 'Roberto Cortés', { diaRevision: MANANA }),
];

const resp = (id: string, email: string, hace: number, answers: QuestionnaireResponse['answers'], extra: Partial<QuestionnaireResponse> = {}): QuestionnaireResponse => ({
  id, questionnaireId: cuestionario.id, assignmentId: 'as_semanal', athleteId: email,
  submittedAt: `${addDays(HOY, -hace)}T19:12:00.000Z`, answers, ...extra,
});
const BASE = [
  { questionId: 'q1', value: 7 }, { questionId: 'q2', value: 7 }, { questionId: 'q3', value: 4 },
  { questionId: 'q4', value: 3 }, { questionId: 'q5', value: 3 }, { questionId: 'q6', value: 4 },
];
// Dos ciclos anteriores contestados: nadie sale «en riesgo» solo por el fixture.
const viejas = (email: string) => [resp(`v1_${email}`, email, 8, BASE), resp(`v2_${email}`, email, 15, BASE)];

const RESPUESTAS_SEMANA: QuestionnaireResponse[] = [
  // Gonzalo: la de esta semana, con agujetas altas en cuádriceps y texto libre.
  resp('r_gonzalo', GONZALO.email, 1, [
    { questionId: 'q1', value: 8 }, { questionId: 'q2', value: 9 }, { questionId: 'q3', value: 4 },
    { questionId: 'q4', value: 3 }, { questionId: 'q5', value: 3 }, { questionId: 'q6', value: 9 },
    { questionId: 'q7', value: 'El jueves salí reventado de pierna, el resto bien. La rodilla derecha me molestó en la última serie de sentadilla.' },
  ]),
  ...respuestas,
  resp('r_javier', 'javier@example.com', 1, [...BASE, { questionId: 'q3', value: 9 }]),
  ...viejas('javier@example.com'),
  resp('r_pedro', 'pedro@example.com', 1, BASE, {
    reviewedAt: `${HOY}T08:30:00.000Z`,
    respuestaCoach: { texto: 'Buena semana, Pedro. Seguimos igual.', enviadaEn: `${HOY}T08:30:00.000Z`, canal: 'app', bloques: { comoHaIdo: 'Buena semana, Pedro.', queCambia: 'Nada: seguimos igual.', queEspero: 'Que repitas las cuatro sesiones.' } },
  }),
  ...viejas('pedro@example.com'),
  // Ander no ha enviado nada en tres ciclos: riesgo de abandono.
  resp('r_daniel', 'daniel@example.com', 0, BASE),
  ...viejas('daniel@example.com'),
  resp('r_marco', 'marco@example.com', 0, BASE),
  ...viejas('marco@example.com'),
  ...viejas('roberto@example.com'),
];

const prop = (id: string, athleteId: string, p: Partial<AiProposal>): AiProposal => ({
  id, athleteId, kind: 'weekPlan', status: 'proposed', chatId: 'c_dev', summary: '', rationale: '', payload: {} as never,
  createdAt: `${addDays(HOY, -1)}T20:00:00.000Z`, ...p,
} as AiProposal);

const PROPUESTAS: AiProposal[] = [
  prop('p_plan', GONZALO.email, {
    kind: 'weekPlan',
    summary: 'Press banca: 30 s más de descanso entre series desde la semana que viene',
    rationale: 'La 2.ª serie se cae al 78 % de la 1.ª en 3 de las últimas 4 sesiones y descansa unos 95 s.',
    cambios: ['Press banca · descanso 90 s → 120 s'],
    payload: { mesocycleName: 'Bloque 2', cambios: [{ workoutId: 'w1', exerciseId: 'e1', ejercicio: 'Press banca', semana: 4, restSeconds: 120 }] } as never,
    expediente: { datos: 'Series registradas del bloque', huecos: 'No sé si el descanso apuntado es el real', preguntas: [], esperado: 'Que la 2.ª serie aguante al menos el 90 % de la 1.ª' },
  }),
  prop('p_tareas', GONZALO.email, {
    kind: 'tareasAtleta',
    summary: 'Pedirle un vídeo de la sentadilla, de lado',
    rationale: 'Cuenta una molestia en la rodilla derecha en la última serie.',
    payload: { nuevas: [{ title: 'Mándame un vídeo de la sentadilla, de lado', detalle: 'La última serie, con el peso de trabajo' }], cerrar: [], origen: 'asistente' } as never,
  }),
  prop('p_resp', GONZALO.email, {
    kind: 'respuestaRevision',
    summary: 'Respuesta a su revisión',
    rationale: 'Solo usa los titulares que se le pueden decir y lo que él mismo contó.',
    payload: {
      responseId: 'r_gonzalo',
      texto: 'Gonzalo, buena semana: cuatro de cuatro y las elevaciones laterales siguen subiendo.\n\nEn el press banca la segunda serie se te queda corta: descansa dos minutos enteros entre series antes de tocar el peso.\n\nLo de la rodilla quiero verlo: mándame un vídeo de la sentadilla de lado, la última serie. Hasta entonces no subas carga ahí.',
    } as never,
  }),
  prop('p_javier', 'javier@example.com', {
    kind: 'mensajeAtleta', summary: 'Mensaje por el estrés alto de esta semana', rationale: 'Marca estrés 9/10.',
    payload: { texto: 'Javi, he visto que la semana ha sido dura fuera del gimnasio. Esta semana quita la última serie de cada ejercicio y me cuentas.', motivo: 'otro' } as never,
  }),
];

/** Lo mínimo para que la ficha de un cliente «vacío» se abra sin salir a Firestore. */
function sembrarVacio(qc: QueryClient, a: UserProfile, suyas: QuestionnaireResponse[]) {
  const e = a.email;
  qc.setQueryData(['workoutAssignments', a.userId], []);
  qc.setQueryData(['workoutLogs', e], []);
  qc.setQueryData(['mesocycles', e], []);
  qc.setQueryData(['responsesForAthlete', e], suyas);
  qc.setQueryData(['progressPhotos', e], []);
  qc.setQueryData(bodyweightForAthleteKey(e), []);
  qc.setQueryData(['nutritionProgram', e], null);
  qc.setQueryData(['dietsForAthlete', e], []);
  qc.setQueryData(['dietCompletionLogsForAthlete', e], []);
  for (let d = 0; d <= 90; d++) qc.setQueryData(['dietCompletionLogsForAthlete', e, addDays(HOY, -d)], []);
  qc.setQueryData(['stepsForAthlete', e], []);
  qc.setQueryData(['athleteNutritionConfig', e], null);
  qc.setQueryData(['assignmentsForAthlete', e], []);
}

export default function RevisionesDevHarness() {
  const [seleccion, setSeleccion] = useState<string | null>(() => new URLSearchParams(window.location.search).get('cliente'));

  const client = useMemo(() => {
    const qc = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnMount: false, refetchOnWindowFocus: false } },
    });
    sembrarRevisionCoach(qc);
    qc.setQueryData(['userProfiles'], ATLETAS);
    qc.setQueryData(clavePlantillasDelCoach(COACH), [cuestionario]);
    qc.setQueryData(claveRespuestasDeBandeja([cuestionario.id], desdeDeLaBandeja()), RESPUESTAS_SEMANA);
    qc.setQueryData(['aiProposalsPendientes'], PROPUESTAS);
    // Lo que en la ficha del cliente carga el Hub.
    qc.setQueryData(['exercises'], ejercicios);
    qc.setQueryData(['workoutAssignments', GONZALO.userId], []);
    qc.setQueryData(['workoutLogs', GONZALO.email], logs);
    qc.setQueryData(['responsesForAthlete', GONZALO.email], RESPUESTAS_SEMANA.filter(r => r.athleteId === GONZALO.email));
    for (const a of ATLETAS.slice(1)) sembrarVacio(qc, a, RESPUESTAS_SEMANA.filter(r => r.athleteId === a.email));
    return qc;
  }, []);

  return (
    <QueryClientProvider client={client}>
      {/* Los márgenes del <main> de la app, barra lateral incluida: las tres
          zonas se ven aquí con el ancho que tendrán de verdad. */}
      <div className="min-h-screen bg-bg text-ink flex">
        <div className="flex-1 min-w-0 overflow-x-clip md:ml-[var(--sidebar-w)] p-4 md:p-8 max-w-7xl mx-auto w-full">
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest mb-3">/dev/revisiones — datos de mentira</p>
          <RevisionesSemana
            coachId={COACH}
            checkins={checkins}
            seleccion={seleccion}
            onSeleccionar={setSeleccion}
            onIrAlCliente={(email, tab) => console.info('[harness] ir al cliente', email, tab)}
            onAbrirBandeja={() => console.info('[harness] abrir la bandeja')}
          />
        </div>
      </div>
    </QueryClientProvider>
  );
}
