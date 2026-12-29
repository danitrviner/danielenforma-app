import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AiProposal, QuestionnaireResponse, WeightCheckIn } from '../../types';
import { getAllUserProfilesOrThrow, getAiProposalsPorEstado } from '../../dbService';
import { useRespuestasDeLaBandeja, claveRespuestasDeBandeja } from '../../hooks/useRevisionesSinLeer';
import { atletasActivos } from '../../utils/atletas';
import { semanaDeRevisiones, resumenDeLaSemana, siguientePorContestar } from '../../utils/semanaDeRevisiones';
import { nombreDeTrato } from '../../utils/nombreDeTrato';
import { fechaCorta, getWeekStart, hoyIsoLocal } from '../../utils/trainingWeek';
import type { HubTab } from '../ClientHub';
import { Button, EmptyState, Icon, PageHeader, Skeleton, useAnchoMinimo } from '../ui';
import { useModoPresentacion } from '../../hooks/useModoPresentacion';
import { OPEN_AI_PANEL_EVENT, type OpenAiPanelDetail } from '../../ai/events';
import { tareaPorId } from '../../ai/tareas';
import { preparacionDelCiclo, sinVerEnElChat, ultimoClip, ultimoWhatsapp } from '../../utils/preparacionDeRevision';
import { usePreparaciones } from './usePreparaciones';
import ListaDeLaSemana from './ListaDeLaSemana';
import FichaDeRevision from './FichaDeRevision';
import LoQueDecides from './LoQueDecides';

/* ═══════════════════════════════════════════════════════════════════════════
   Revisiones — la semana y la ficha en tres zonas (29-12-2026, variante B)

   Hasta ahora una revisión se hacía saltando entre cuatro pantallas: el menú
   Revisiones (a quién), Cliente › Revisión (los números), Cliente ›
   Revisiones › Recibidas (contestar) y Propuestas (aprobar). Esto las junta:

     · Sin cliente abierto: la lista de la semana, por día de revisión.
     · Con cliente abierto y pantalla ancha: lista | lo que hay | lo que decides.
     · En pantalla estrecha: una sola columna, en ese mismo orden (variante A).

   Lo que se prepara de cada revisión (veredicto, lo que pide, no cuadra, lo
   que solo decides tú, WhatsApp y tu último vídeo) se lee de
   `preparacionesRevision` en UNA consulta para toda la semana. Si no hay
   nada guardado, la ficha lo dice («sin preparar») y enseña lo de siempre
   (ver docs/revisiones-rediseno.md).

   La ficha se GRABA para el atleta (Dani, 29-12): con «Presentar» (tecla P)
   se queda en lo que se le enseña —cabecera, su semana, lo que se le dice y
   lo que contó— y desaparecen la lista (son otros clientes), lo que decides,
   los titulares que son solo tuyos y los botones. Es el mismo modo que el de
   Cliente › Revisión: el detalle de debajo entra y sale con él.

   No sabe de rutas: recibe el cliente abierto y avisa cuando hay que cambiarlo
   (`RevisionesScreen` lo cuelga de la URL; el banco de pruebas, de un estado).
   ═══════════════════════════════════════════════════════════════════════════ */

/** A partir de este ancho de VENTANA caben las tres zonas: la barra lateral
 *  (280) y el relleno de la página se comen 344 px, así que a 1440 quedan
 *  1096 → 208 + 480 + 360. Por debajo, una columna. */
const ANCHO_TRES_ZONAS = 1440;

interface Props {
  coachId: string;
  checkins: WeightCheckIn[];
  /** Email del cliente abierto, o null para ver solo la lista. */
  seleccion: string | null;
  onSeleccionar: (email: string | null) => void;
  onIrAlCliente: (email: string, tab?: HubTab) => void;
  onAbrirBandeja: () => void;
}

export default function RevisionesSemana({ coachId, checkins, seleccion, onSeleccionar, onIrAlCliente, onAbrirBandeja }: Props) {
  const queryClient = useQueryClient();
  const hoy = hoyIsoLocal();
  const tresZonas = useAnchoMinimo(ANCHO_TRES_ZONAS);
  const ancha = useAnchoMinimo(640);
  const { presentando, alternar: alternarPresentacion } = useModoPresentacion();
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  // El detalle es de un cliente: al cambiar de cliente se vuelve a plegar.
  useEffect(() => { setDetalleAbierto(false); }, [seleccion]);

  const { data: perfiles = [], isPending: cargandoPerfiles } = useQuery({ queryKey: ['userProfiles'], queryFn: getAllUserProfilesOrThrow });
  const atletas = useMemo(() => atletasActivos(perfiles), [perfiles]);
  const { questionnaires, questionnaireIds, responses, desde, loading: cargandoRespuestas } = useRespuestasDeLaBandeja(coachId, true);
  // La misma clave y la misma lectura que la pantalla de Propuestas.
  const { data: propuestas = [] } = useQuery({
    queryKey: ['aiProposalsPendientes'],
    queryFn: (): Promise<AiProposal[]> => getAiProposalsPorEstado(['proposed']),
  });

  const { preparaciones, whatsappVisto, asuntoHecho } = usePreparaciones(hoy);

  const dias = useMemo(
    () => semanaDeRevisiones({ hoy, atletas, responses, questionnaires, propuestas }),
    [hoy, atletas, responses, questionnaires, propuestas],
  );
  const resumen = useMemo(() => resumenDeLaSemana(dias), [dias]);
  const filas = useMemo(() => dias.flatMap(d => d.filas), [dias]);
  const fila = seleccion ? filas.find(f => f.atleta.email.toLowerCase() === seleccion.toLowerCase()) ?? null : null;
  const primero = filas.find(f => f.estado === 'por_contestar' || f.estado === 'borrador') ?? null;
  const emailSiguiente = fila ? siguientePorContestar(dias, fila.atleta.email) : null;
  const siguiente = emailSiguiente ? filas.find(f => f.atleta.email === emailSiguiente)?.atleta ?? null : null;
  const suyas = useMemo(
    () => (fila ? propuestas.filter(p => p.status === 'proposed' && p.athleteId.toLowerCase() === fila.atleta.email.toLowerCase()) : []),
    [propuestas, fila],
  );

  // Lo que la lista dice de cada fila sin abrirla: vídeos y audios sin ver, y
  // si su revisión ya está preparada.
  const extras = useMemo(() => {
    const sinVer: Record<string, { videos: number; audios: number }> = {};
    const preparadas = new Set<string>();
    for (const f of filas) {
      const pendiente = sinVerEnElChat(ultimoWhatsapp(preparaciones, f.atleta.email)?.resumen);
      if (pendiente) sinVer[f.atleta.email] = pendiente;
      if ((preparacionDelCiclo(preparaciones, f.atleta.email, f.ciclo)?.veredicto?.length ?? 0) > 0) preparadas.add(f.atleta.email);
    }
    return { sinVer, preparadas };
  }, [filas, preparaciones]);

  // Lo preparado para el cliente abierto.
  const prepDelCiclo = fila ? preparacionDelCiclo(preparaciones, fila.atleta.email, fila.ciclo) : null;
  const whatsapp = fila ? ultimoWhatsapp(preparaciones, fila.atleta.email) : null;
  const clip = fila ? ultimoClip(preparaciones, fila.atleta.email) : null;
  /* «Preparar»: el mismo guion que el botón «Preparar la revisión» del
     asistente, lanzado sobre este cliente. Lo que salga son propuestas (pasan
     por tu sí) y la preparación guardada. */
  const preparar = () => {
    const tarea = tareaPorId('revision');
    if (!tarea || !fila) return;
    window.dispatchEvent(new CustomEvent<OpenAiPanelDetail>(OPEN_AI_PANEL_EVENT, {
      detail: { prompt: tarea.prompt(fila.atleta.displayName, fila.atleta.email), enviar: true },
    }));
  };

  /* La respuesta firmada se pinta al momento en las dos cachés que la enseñan:
     la bandeja (esta lista) y el historial del cliente (su ficha). */
  const alGuardarRespuesta = (nueva: QuestionnaireResponse) => {
    const poner = (prev?: QuestionnaireResponse[]) => prev?.map(r => (r.id === nueva.id ? nueva : r));
    queryClient.setQueryData<QuestionnaireResponse[]>(claveRespuestasDeBandeja(questionnaireIds, desde), poner);
    queryClient.setQueryData<QuestionnaireResponse[]>(['responsesForAthlete', nueva.athleteId], poner);
  };

  const cargando = cargandoPerfiles || cargandoRespuestas;
  const semana = `Semana del ${fechaCorta(getWeekStart(hoy))}`;
  const cuenta = `${resumen.enviadas} de ${resumen.clientes} han enviado · ${resumen.porContestar} por contestar`;

  if (cargando) {
    return (
      <div className="pantalla space-y-6" aria-busy="true">
        <PageHeader title="Revisiones" subtitle={semana} />
        <Skeleton className="h-48 w-full rounded-surface" />
        <Skeleton className="h-40 w-full rounded-surface" />
      </div>
    );
  }

  // ── Solo la lista ─────────────────────────────────────────────────────────
  if (!seleccion) {
    const acciones = (
      <>
        <Button variant="ghost" icon="inbox" onClick={onAbrirBandeja}>Respuestas sueltas</Button>
        {primero && (
          <Button icon="play_arrow" onClick={() => onSeleccionar(primero.atleta.email)}>
            Empezar por {nombreDeTrato(primero.atleta) || primero.atleta.displayName}
          </Button>
        )}
      </>
    );
    return (
      <div className="pantalla space-y-6">
        {/* En el móvil los dos botones no caben junto al título ni en una fila
            propia de la cabecera (no encoge): bajan a su renglón y se parten. */}
        <PageHeader title="Revisiones" subtitle={`${semana} · ${cuenta}`} action={ancha ? acciones : undefined} />
        {!ancha && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
        {filas.length === 0 ? (
          <div className="border border-dashed border-hairline rounded-surface">
            <EmptyState
              icon="event"
              title="Nadie tiene revisión esta semana"
              description="Aquí salen tus clientes activos, por su día de revisión. Los que están en pausa no aparecen."
            />
          </div>
        ) : (
          <ListaDeLaSemana dias={dias} onAbrir={onSeleccionar} sinVer={extras.sinVer} preparadas={extras.preparadas} />
        )}
      </div>
    );
  }

  // ── Un cliente que no está en la lista (en pausa, de baja, enlace viejo) ──
  if (!fila) {
    return (
      <div className="pantalla space-y-6">
        <PageHeader title="Revisiones" subtitle={semana} onBack={() => onSeleccionar(null)} />
        <div className="border border-dashed border-hairline rounded-surface">
          <EmptyState
            icon="event"
            title="Este cliente no tiene revisión esta semana"
            description="Puede que esté en pausa o que ya no esté activo. Su historial sigue en su ficha."
          />
        </div>
        <Button variant="secondary" icon="open_in_new" onClick={() => onIrAlCliente(seleccion)}>Abrir su ficha</Button>
      </div>
    );
  }

  // Desaparece al encenderse, como el de Cliente › Revisión: no sale en el vídeo.
  const botonPresentar = (
    <Button variant="ghost" size="s" onClick={alternarPresentacion} aria-pressed={presentando}>
      <Icon name="slideshow" size="s" />
      Presentar
    </Button>
  );
  const decisiones = (
    <LoQueDecides
      key={fila.atleta.email}
      athlete={fila.atleta}
      fila={fila}
      propuestas={suyas}
      questionnaires={questionnaires}
      siguiente={siguiente}
      onSiguiente={() => { if (siguiente) onSeleccionar(siguiente.email); }}
      onRespuestaGuardada={alGuardarRespuesta}
      accion={tresZonas ? botonPresentar : undefined}
      asuntosSoloTu={prepDelCiclo?.soloTu}
      onAsuntoSoloTu={(titulo, hecho) => { if (prepDelCiclo) void asuntoHecho(prepDelCiclo.id, titulo, hecho); }}
    />
  );
  // ── Tres zonas ────────────────────────────────────────────────────────────
  const lista = tresZonas && !presentando ? (
    <>
      <div>
        <button type="button" onClick={() => onSeleccionar(null)} className="font-sans text-label font-bold text-ink hover:text-accent-ink text-left">
          {semana}
        </button>
        <p className="font-mono text-caption text-ink-3">{cuenta}</p>
      </div>
      <ListaDeLaSemana dias={dias} seleccion={fila.atleta.email} onAbrir={onSeleccionar} sinVer={extras.sinVer} preparadas={extras.preparadas} compacta />
    </>
  ) : undefined;
  const ficha = (
    <FichaDeRevision
      key={fila.atleta.email}
      athlete={fila.atleta}
      coachId={coachId}
      checkins={checkins}
      questionnaires={questionnaires}
      detalleAbierto={detalleAbierto}
      onAlternarDetalle={() => setDetalleAbierto(v => !v)}
      onIrAlCliente={tab => onIrAlCliente(fila.atleta.email, tab)}
      decisiones={decisiones}
      lista={lista}
      presentando={presentando}
      respuesta={fila.principal}
      preparacion={{
        delCiclo: prepDelCiclo,
        whatsapp: whatsapp?.resumen ?? null,
        clip,
        onWhatsappVisto: () => { if (whatsapp) void whatsappVisto(whatsapp.preparacionId); },
        onPreparar: preparar,
      }}
    />
  );
  if (presentando) {
    return (
      <div className="space-y-4">
        <p className="font-mono text-caption text-ink-3 text-right">Modo presentación · P o Esc para salir</p>
        {ficha}
      </div>
    );
  }
  if (tresZonas) return ficha;

  // ── Una columna (móvil y pantallas estrechas) ─────────────────────────────
  return (
    <div className="pantalla space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" icon="arrow_back" onClick={() => onSeleccionar(null)}>Revisiones</Button>
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-caption text-ink-3">{cuenta}</span>
          {botonPresentar}
        </span>
      </div>
      {ficha}
    </div>
  );
}
