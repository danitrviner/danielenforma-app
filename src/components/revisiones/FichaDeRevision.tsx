import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PreparacionRevision, Questionnaire, QuestionnaireResponse, ResumenWhatsapp, UltimoClip, UserProfile, WeightCheckIn } from '../../types';
import {
  getWorkoutAssignments, getWorkoutLogs, getMesocycles, getExercises, seedExercisesIfEmpty,
  getProgressPhotos, getResponsesForAthlete, getNotasRevision,
} from '../../dbService';
import { useAthleteWeight } from '../../hooks/useAthleteWeight';
import { leerSexo } from '../../utils/athleteProfileSignals';
import { mesoActivo, type PeriodoRevision } from '../../utils/revisionCoach';
import { construirTitulares } from '../../utils/titularesRevision';
import { hayAlgoQueContar } from '../../utils/revisionDeLaSemana';
import { hoyIsoLocal } from '../../utils/trainingWeek';
import type { HubTab } from '../ClientHub';
import { useSemanaDeRevision } from '../revision/useSemanaDeRevision';
import RevisionCabecera from '../revision/RevisionCabecera';
import VistazoDeLaSemana from '../revision/VistazoDeLaSemana';
import LoQueMeContaste from '../revision/LoQueMeContaste';
import ClientRevisionPanel from '../revision/ClientRevisionPanel';
import { notasRevisionKey } from '../revision/NotasDeRevision';
import { contradiccionesDeRevision } from '../../utils/contradiccionesDeRevision';
import TitularesDeRevision, { titularesParaElAtleta } from './TitularesDeRevision';
import { LoQuePide, SinDatosDe, TarjetaClip, TarjetaNoCuadra, TarjetaVeredicto, TarjetaWhatsapp } from './PreparacionDeRevision';
import { Button, Card, Icon, Skeleton } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Lo que hay (29-12-2026) — la zona central de la ficha de Revisiones.

   Lo que se mira para decidir, en el orden del guion de la revisión: cabecera,
   veredicto, la semana de un vistazo, los titulares del motor (subidos desde
   la sección 18), lo que contó en el cuestionario (con lo que pide arriba),
   su WhatsApp, tu último vídeo y lo que no cuadra. Los números son los de
   Cliente › Revisión: los calcula el mismo hook (`useSemanaDeRevision`).

   El veredicto, lo que pide, WhatsApp, el vídeo y «no cuadra» salen de la
   preparación guardada (`preparacionesRevision`) y son SOLO tuyos: al
   presentar no se montan. Dos de las filas de «no cuadra» se calculan aquí
   (`contradiccionesDeRevision`), haya preparación o no.

   «El detalle» son las secciones de siempre de esa pantalla, tal cual
   (`ClientRevisionPanel` con `soloDetalle`); se montan solo al abrirlo, que
   es cuando se pagan sus lecturas.

   Las consultas llevan las claves del Hub del cliente: abrir aquí a alguien
   deja su ficha en caché y al revés.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  /* Sin `@types/react` TS no excluye `key` por su cuenta (como en Badge). */
  key?: React.Key;
  athlete: UserProfile;
  coachId: string;
  /** Todos los check-ins que tiene la app cargados; aquí se filtran los suyos. */
  checkins: WeightCheckIn[];
  questionnaires: Questionnaire[];
  detalleAbierto: boolean;
  onAlternarDetalle: () => void;
  onIrAlCliente: (tab?: HubTab) => void;
  /** La zona «Lo que decides». La coloca la ficha porque su sitio depende del
   *  ancho: columna propia en tres zonas; tras el resumen y antes del detalle
   *  (que es largo) en una sola columna. */
  decisiones: React.ReactNode;
  /** La lista de la semana, solo en tres zonas: su presencia es lo que las pide. */
  lista?: React.ReactNode;
  /** Modo presentación: esta pantalla se graba para el atleta. Fuera la lista
   *  (son otros clientes), lo que decides, lo que es solo tuyo y los botones. */
  presentando: boolean;
  /** Lo preparado para este cliente. Todo puede faltar: «sin preparar». */
  preparacion: PreparacionDeLaFicha;
  /** La respuesta de esta revisión (la que se contesta), si la ha enviado. */
  respuesta: QuestionnaireResponse | null;
}

export interface PreparacionDeLaFicha {
  /** La del ciclo que se revisa: veredicto, lo que pide, no cuadra. */
  delCiclo: PreparacionRevision | null;
  /** El último resumen de WhatsApp que se conoce, sea del ciclo que sea. */
  whatsapp: ResumenWhatsapp | null;
  clip: UltimoClip | null;
  onWhatsappVisto: () => void;
  /** Lanza la preparación de este cliente. Sin ella no hay botón. */
  onPreparar?: () => void;
}

/** Los datos del cliente que en su ficha carga el Hub. */
function useDatosDelCliente(athlete: UserProfile, conFotos: boolean) {
  const email = athlete.email;
  const { data: assignments = [] } = useQuery({
    queryKey: ['workoutAssignments', athlete.userId],
    queryFn: () => getWorkoutAssignments({ uid: athlete.userId, email }),
  });
  const { data: logs = [], isPending: cargandoLogs } = useQuery({ queryKey: ['workoutLogs', email], queryFn: () => getWorkoutLogs(email) });
  const { data: mesocycles = [], isPending: cargandoMesos } = useQuery({ queryKey: ['mesocycles', email], queryFn: () => getMesocycles(email) });
  const { data: exercises = [], isPending: cargandoEjercicios } = useQuery({
    queryKey: ['exercises'],
    queryFn: () => seedExercisesIfEmpty().then(getExercises),
  });
  const { data: responses = [], isPending: cargandoRespuestas } = useQuery({
    queryKey: ['responsesForAthlete', email],
    queryFn: () => getResponsesForAthlete(email),
  });
  // Tus notas («prometí cambiar»): misma clave que el detalle. Si no se pueden
  // leer, la ficha sale igual, sin esa parte.
  const { data: notas = [] } = useQuery({ queryKey: notasRevisionKey(email), queryFn: () => getNotasRevision(email) });
  // Las fotos solo las enseña el detalle.
  const { data: photos = [] } = useQuery({ queryKey: ['progressPhotos', email], queryFn: () => getProgressPhotos(email), enabled: conFotos });
  const { logs: bodyweightLogs } = useAthleteWeight(email);
  return {
    assignments, logs, mesocycles, exercises, responses, photos, bodyweightLogs, notas,
    cargando: cargandoLogs || cargandoMesos || cargandoEjercicios || cargandoRespuestas,
  };
}

/** Pegado bajo la cabecera de la app, con su propio scroll si no cabe. */
const ZONA_PEGADA = 'sticky top-[calc(var(--header-h)+1.5rem)] max-h-[calc(100dvh-var(--header-h)-3rem)] overflow-y-auto';

/* Dónde va cada pieza. En tres zonas: lista | resumen | decisiones, y el
   detalle DEBAJO, a todo el ancho, que es el ancho para el que están hechas
   sus tablas. El detalle va fuera de la rejilla a propósito: Chrome no limita
   un `sticky` a su celda sino a la rejilla entera, y dentro de ella las dos
   columnas pegadas se quedarían flotando encima del detalle. */
function Disposicion({ lista, nombre, resumen, decisiones, pie, detalle, presentando }: {
  lista?: React.ReactNode; nombre: string; presentando: boolean;
  resumen: React.ReactNode; decisiones: React.ReactNode; pie?: React.ReactNode; detalle?: React.ReactNode;
}) {
  if (presentando) {
    // El resumen, centrado y agrandado como el resto de la Revisión al grabar.
    // El detalle va fuera: trae su propio agrandado y dos seguidos se multiplican.
    return (
      <div className="space-y-8">
        <div className="pantalla revision-presentando mx-auto max-w-3xl space-y-6">{resumen}</div>
        {detalle}
      </div>
    );
  }
  if (!lista) {
    // Un fragmento: cada tarjeta es hija directa de la `.pantalla` de fuera y
    // entra con su escalón.
    return <>{resumen}{decisiones}{pie}{detalle}</>;
  }
  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 grid-cols-[208px_minmax(0,1fr)_360px] 2xl:grid-cols-[232px_minmax(0,1fr)_400px]">
        <aside className={`space-y-3 ${ZONA_PEGADA}`} aria-label="La semana">{lista}</aside>
        <section className="pantalla min-w-0 space-y-6" aria-label={`Revisión de ${nombre}`}>{resumen}{pie}</section>
        <aside className={ZONA_PEGADA} aria-label="Lo que decides">{decisiones}</aside>
      </div>
      {detalle}
    </div>
  );
}

export default function FichaDeRevision(props: Props) {
  const datos = useDatosDelCliente(props.athlete, props.detalleAbierto);
  if (datos.cargando) {
    return (
      <Disposicion
        lista={props.lista}
        presentando={props.presentando}
        nombre={props.athlete.displayName}
        decisiones={props.decisiones}
        resumen={
          <div className="space-y-6" aria-busy="true" aria-label="Cargando la revisión">
            <Skeleton className="h-36 w-full rounded-surface" />
            <Skeleton className="h-64 w-full rounded-surface" />
            <Skeleton className="h-40 w-full rounded-surface" />
          </div>
        }
      />
    );
  }
  // Con todo cargado: el periodo por defecto (el bloque en curso) se decide
  // sabiendo ya qué bloques tiene, y no con la lista vacía de la primera pasada.
  return <FichaCargada {...props} datos={datos} />;
}

function FichaCargada({
  athlete, checkins, questionnaires, detalleAbierto, onAlternarDetalle, onIrAlCliente, decisiones, lista, presentando, datos,
  preparacion, respuesta,
}: Props & { datos: ReturnType<typeof useDatosDelCliente> }) {
  const hoy = hoyIsoLocal();
  const { assignments, logs, mesocycles, exercises, responses, photos, bodyweightLogs, notas } = datos;

  const suyos = useMemo(
    () => checkins.filter(c => c.userId === athlete.userId || c.email.toLowerCase() === athlete.email.toLowerCase()),
    [checkins, athlete.userId, athlete.email],
  );
  const sexo = useMemo(() => leerSexo(responses, questionnaires), [responses, questionnaires]);

  // La misma ventana con la que abre Cliente › Revisión y con la que trabaja
  // el asistente (`get_revision_engine`): el bloque en curso o, sin él, 7 días.
  const periodo = useMemo<PeriodoRevision>(() => {
    const activo = mesoActivo(mesocycles, hoy);
    return activo ? { tipo: 'meso', mesoId: activo.id } : { tipo: '7d' };
  }, [mesocycles, hoy]);

  const { revision, ventana, informe, peso, faseActiva, comida, vistazo, contado } = useSemanaDeRevision({
    athlete, logs, exercises, mesocycles, bodyweightLogs, checkins: suyos, questionnaires, responses, assignments, periodo, hoy,
  });
  const { titulares } = useMemo(
    () => construirTitulares({ revision, comida, peso, athleteName: athlete.displayName }),
    [revision, comida, peso, athlete.displayName],
  );

  const noCuadraCalculado = useMemo(
    () => contradiccionesDeRevision({ hoy, respuesta, questionnaires, sesiones: vistazo.sesiones, notas }),
    [hoy, respuesta, questionnaires, vistazo.sesiones, notas],
  );
  const faltan = [
    ...(preparacion.whatsapp ? [] : ['su WhatsApp']),
    ...(preparacion.clip ? [] : ['tu último vídeo']),
  ];

  return (
    <Disposicion
      lista={lista}
      presentando={presentando}
      nombre={athlete.displayName}
      decisiones={decisiones}
      resumen={
        <>
          <RevisionCabecera
            athlete={athlete}
            ventana={ventana}
            informe={informe}
            peso={peso}
            faseNutricional={faseActiva?.name ?? null}
            pesoObjetivo={athlete.targetWeight}
          />

          {!presentando && <TarjetaVeredicto prep={preparacion.delCiclo} hoy={hoy} onPreparar={preparacion.onPreparar} />}

          <Card title={presentando ? 'Tu semana de un vistazo' : 'La semana de un vistazo'} className="flex flex-col gap-3">
            <VistazoDeLaSemana vistazo={vistazo} />
          </Card>

          {presentando ? (
            titularesParaElAtleta(titulares).length > 0 && (
              <Card title="Lo más importante" className="flex flex-col gap-3">
                <TitularesDeRevision titulares={titulares} paraAtleta />
              </Card>
            )
          ) : (
            <Card
              title="Titulares"
              subtitle={`Lo que sale de los números, ordenado por lo que cambia una decisión · ${ventana.etiqueta.toLowerCase()} ${ventana.etiquetaComparacion}`}
              className="flex flex-col gap-3"
            >
              <TitularesDeRevision titulares={titulares} />
            </Card>
          )}

          {hayAlgoQueContar(contado) ? (
            <Card title={presentando ? 'Lo que me contaste' : 'Su cuestionario'} className="flex flex-col gap-3">
              {!presentando && <LoQuePide frases={preparacion.delCiclo?.loQuePide ?? []} />}
              <LoQueMeContaste contado={contado} />
            </Card>
          ) : !presentando && (
            <Card title="Su cuestionario" className="flex flex-col gap-3">
              <LoQuePide frases={preparacion.delCiclo?.loQuePide ?? []} />
              <p className="font-sans text-body-s text-ink-3">No ha contado nada en el cuestionario de esta semana.</p>
            </Card>
          )}

          {!presentando && (
            <>
              {preparacion.whatsapp && (
                <TarjetaWhatsapp athlete={athlete} resumen={preparacion.whatsapp} hoy={hoy} onVistos={preparacion.onWhatsappVisto} />
              )}
              {preparacion.clip && <TarjetaClip clip={preparacion.clip} notas={notas} hoy={hoy} />}
              <TarjetaNoCuadra guardadas={preparacion.delCiclo?.noCuadra ?? []} calculadas={noCuadraCalculado} />
              <SinDatosDe faltan={faltan} />
            </>
          )}
        </>
      }
      pie={
        <div className="flex flex-wrap items-stretch gap-3">
          <button
            type="button"
            onClick={onAlternarDetalle}
            aria-expanded={detalleAbierto}
            className="fila-pulsable flex min-w-0 flex-1 basis-64 items-center gap-3 rounded-surface border border-hairline bg-surface px-4 py-3 text-left"
          >
            <Icon name={detalleAbierto ? 'unfold_less' : 'unfold_more'} size="m" className="text-ink-3 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-label font-bold text-ink">{detalleAbierto ? 'Ocultar el detalle' : 'El detalle'}</span>
              <span className="block font-sans text-caption text-ink-2">
                Las secciones de siempre, tal cual: ejercicio a ejercicio, patrones, estímulo, cardio, qué ha comido, cuerpo, retos y tus notas.
              </span>
            </span>
          </button>
          <Button variant="ghost" icon="open_in_new" onClick={() => onIrAlCliente()}>Abrir su ficha</Button>
        </div>
      }
      detalle={detalleAbierto ? (
        <ClientRevisionPanel
          athlete={athlete}
          logs={logs}
          exercises={exercises}
          mesocycles={mesocycles}
          photos={photos}
          bodyweightLogs={bodyweightLogs}
          sexo={sexo}
          checkins={suyos}
          questionnaires={questionnaires}
          responses={responses}
          assignments={assignments}
          onGoToTab={tab => onIrAlCliente(tab)}
          soloDetalle
        />
      ) : undefined}
    />
  );
}
