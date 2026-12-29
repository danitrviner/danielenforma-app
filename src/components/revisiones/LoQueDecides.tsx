import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AiProposal, AiProposalPayload, Questionnaire, QuestionnaireResponse, RespuestaRevisionProposalPayload, UserProfile } from '../../types';
import type { FilaSemana } from '../../utils/semanaDeRevisiones';
import { ordenarPropuestasPorPlan } from '../../utils/ordenPropuestas';
import { llegaAlAtleta, loQueLeLlega } from '../../utils/alcanceDePropuesta';
import { nombreDeTrato } from '../../utils/nombreDeTrato';
import { fechaCorta } from '../../utils/trainingWeek';
import { useToast } from '../../hooks/useToast';
import ProposalCard from '../ai/ProposalCard';
import { useProposalActions, type ProposalActions } from '../ai/useProposalActions';
import RespuestaCoachBox from '../revision/RespuestaCoachBox';
import { Badge, Button, Card } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Lo que decides (29-12-2026) — la zona derecha de la ficha de Revisiones.

   Todo lo que necesita tu sí para un cliente, junto: los cambios que el
   asistente dejó propuestos, tu respuesta a su revisión y el salto al
   siguiente. Reglas que esta zona no rompe:

     · Nada le llega al atleta sin aprobar ESA cosa: no hay «aprobar todo».
     · Cada cambio dice si al aprobarlo le llega un mensaje, y enseña el texto
       literal que recibiría — la tarjeta sola enseña el resumen del asistente.
     · La respuesta se firma aparte de los cambios.

   Esta zona es SOLO tuya: al presentar (la ficha se graba para el atleta) no
   se pinta. Y ni así nombra al asistente: son «cambios propuestos» y
   «borrador preparado».

   Aprobar, editar y descartar son los de siempre (`useProposalActions` →
   `aplicarPropuesta`): esta pantalla no escribe nada por su cuenta.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  /* Sin `@types/react` TS no excluye `key` por su cuenta (como en Badge). */
  key?: React.Key;
  athlete: UserProfile;
  fila: FilaSemana;
  /** Las propuestas pendientes de este cliente. */
  propuestas: AiProposal[];
  questionnaires: Questionnaire[];
  /** El siguiente cliente con la revisión sin contestar, o null. */
  siguiente: UserProfile | null;
  onSiguiente: () => void;
  onRespuestaGuardada: (r: QuestionnaireResponse) => void;
  /** Botón a la derecha del rótulo (en tres zonas, «Presentar»). */
  accion?: React.ReactNode;
}

function Titulo({ children, nota, cuenta }: { children: React.ReactNode; nota: string; cuenta?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="font-sans text-title-s font-bold text-ink">{children}</h3>
        <p className="font-sans text-caption text-ink-2">{nota}</p>
      </div>
      {cuenta && <span className="font-mono text-caption text-ink-3 whitespace-nowrap">{cuenta}</span>}
    </div>
  );
}

/** Un cambio propuesto, con su aviso de alcance encima de la tarjeta de siempre. */
function Cambio({ p, edits, setEdits, acciones }: {
  p: AiProposal;
  edits: Record<string, AiProposalPayload>;
  setEdits: React.Dispatch<React.SetStateAction<Record<string, AiProposalPayload>>>;
  acciones: ProposalActions;
  key?: React.Key;
}) {
  const llega = llegaAlAtleta(p);
  const texto = loQueLeLlega(p);
  return (
    <li className="space-y-1.5">
      <Badge tone={llega ? 'data' : 'neutral'} icon={llega ? 'send' : undefined}>
        {llega ? 'Le llega al aprobar' : 'Sin mensaje al atleta'}
      </Badge>
      {texto.length > 0 && (
        <div className="rounded-control border border-hairline bg-surface px-3 py-2">
          <p className="font-mono text-caption uppercase tracking-[.08em] text-ink-3">Lo que recibe</p>
          <ul className="m-0 p-0 list-none space-y-1">
            {texto.map((t, i) => <li key={i} className="font-sans text-label text-ink whitespace-pre-wrap text-pretty">{t}</li>)}
          </ul>
        </div>
      )}
      <ProposalCard
        proposal={p}
        payload={edits[p.id] ?? p.payload}
        editada={!!edits[p.id]}
        onChangePayload={nuevo => setEdits(prev => ({ ...prev, [p.id]: nuevo }))}
        onDescartarEdicion={() => setEdits(prev => { const { [p.id]: _q, ...resto } = prev; return resto; })}
        acciones={acciones}
        conComentarios
      />
    </li>
  );
}

/** El borrador de respuesta que dejó el asistente: se lee, se retoca y se firma.
 *  En pantalla es «borrador preparado», sin nombrar quién lo preparó. */
function BorradorDelAsistente({ p, nombre, acciones }: { p: AiProposal; nombre: string; acciones: ProposalActions; key?: React.Key }) {
  const { showToast } = useToast();
  const original = (p.payload as RespuestaRevisionProposalPayload).texto ?? '';
  const [texto, setTexto] = useState(original);
  const [copiado, setCopiado] = useState(false);
  const ocupada = acciones.reviewingId === p.id;
  const editado = texto.trim() !== original.trim();

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      showToast('No he podido copiar: selecciona el texto a mano.');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label htmlFor={`borrador-${p.id}`} className="flex-1 font-sans text-label font-bold text-ink">Borrador preparado</label>
        <span className="font-mono text-caption uppercase tracking-wider text-ink-3">{editado ? 'Editado por ti' : 'Edítalo y firma'}</span>
      </div>
      {p.rationale && <p className="font-sans text-caption text-ink-2 italic">{p.rationale}</p>}
      <textarea
        id={`borrador-${p.id}`}
        value={texto}
        onChange={e => setTexto(e.target.value)}
        rows={8}
        className="w-full bg-raised border border-control-line rounded-control p-3 text-label text-ink focus:ring-1 focus:ring-accent focus:outline-none resize-y font-sans"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="s" variant="ghost" icon={copiado ? 'check' : 'content_copy'} onClick={copiar} disabled={!texto.trim()}>
          {copiado ? 'Copiado' : 'Copiar para WhatsApp'}
        </Button>
        <Button size="s" variant="ghost" disabled={ocupada} onClick={() => void acciones.rechazar(p)}>Descartar</Button>
        <span className="flex-1" />
        <Button
          size="s" iconTrailing="send" loading={ocupada} loadingLabel="Enviando" disabled={!texto.trim() || ocupada}
          onClick={() => void acciones.aprobar(p, editado ? { ...(p.payload as RespuestaRevisionProposalPayload), texto: texto.trim() } : undefined)}
        >
          Firmar y enviar
        </Button>
      </div>
      <p className="font-sans text-caption text-ink-3">Al firmar, {nombre || 'el atleta'} lo ve en su app como respuesta tuya.</p>
    </div>
  );
}

export default function LoQueDecides({
  athlete, fila, propuestas, questionnaires, siguiente, onSiguiente, onRespuestaGuardada, accion,
}: Props) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, AiProposalPayload>>({});
  const [escribirYo, setEscribirYo] = useState(false);
  const nombre = nombreDeTrato(athlete);

  const acciones = useProposalActions({
    onError: msg => setError(msg || null),
    onAprobada: id => {
      setEdits(prev => { const { [id]: _q, ...resto } = prev; return resto; });
      // Firmar el borrador escribe en la respuesta del cuestionario: la lista
      // y la ficha tienen que verla contestada sin recargar.
      queryClient.invalidateQueries({ queryKey: ['responsesByQuestionnaireIds'] });
      queryClient.invalidateQueries({ queryKey: ['responsesForAthlete', athlete.email] });
    },
  });

  const { cambios, borrador } = useMemo(() => {
    const idPrincipal = fila.principal?.id;
    const esBorrador = (p: AiProposal) =>
      p.kind === 'respuestaRevision' && !!idPrincipal && (p.payload as RespuestaRevisionProposalPayload).responseId === idPrincipal;
    const ordenadas = ordenarPropuestasPorPlan(propuestas);
    return { cambios: ordenadas.filter(p => !esBorrador(p)), borrador: ordenadas.find(esBorrador) ?? null };
  }, [propuestas, fila.principal]);

  const principal = fila.principal;
  const respondida = !!principal?.respuestaCoach;
  const plantilla = principal ? questionnaires.find(q => q.id === principal.questionnaireId) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-caption text-ink-3 uppercase tracking-[.1em]">Lo que decides</p>
        {accion}
      </div>

      {error && (
        <div role="alert" className="bg-danger/10 border border-danger/30 text-danger rounded-surface px-4 py-3 text-label">{error}</div>
      )}

      <section className="space-y-3" aria-label="Cambios propuestos">
        <Titulo
          nota="Nada le llega hasta que lo apruebas, uno a uno."
          cuenta={cambios.length > 0 ? `${cambios.length} por decidir` : undefined}
        >
          Cambios propuestos
        </Titulo>
        {cambios.length === 0 ? (
          <p className="rounded-surface border border-dashed border-hairline px-4 py-3 font-sans text-body-s text-ink-3">
            No hay cambios pendientes para {nombre || 'este cliente'}.
          </p>
        ) : (
          <ul className="m-0 p-0 list-none space-y-4">
            {cambios.map(p => <Cambio key={p.id} p={p} edits={edits} setEdits={setEdits} acciones={acciones} />)}
          </ul>
        )}
      </section>

      <Card
        title="Tu respuesta"
        subtitle={principal
          ? `A su revisión del ${fechaCorta(principal.submittedAt.slice(0, 10), { dia: true })}${plantilla ? ` · ${plantilla.title}` : ''}`
          : undefined}
        className="flex flex-col gap-3"
      >
        {!principal ? (
          <p className="font-sans text-body-s text-ink-3">
            {nombre || 'Este cliente'} no ha enviado la revisión de esta semana: no hay nada que contestar todavía.
          </p>
        ) : (
          <>
            {borrador && !respondida && <BorradorDelAsistente key={borrador.id} p={borrador} nombre={nombre} acciones={acciones} />}
            {borrador && respondida && (
              <div className="rounded-control border border-warning/30 bg-warning/8 px-3 py-2 space-y-1.5">
                <p className="font-sans text-caption text-ink-2">
                  Ya está contestada y queda un borrador preparado sin usar. Descártalo para que no se firme por error.
                </p>
                <Button size="s" variant="ghost" disabled={acciones.reviewingId === borrador.id} onClick={() => void acciones.rechazar(borrador)}>
                  Descartar el borrador
                </Button>
              </div>
            )}
            {borrador && !respondida && !escribirYo ? (
              <button type="button" onClick={() => setEscribirYo(true)} className="self-start font-sans text-caption text-ink-3 underline hover:text-ink">
                Prefiero escribirla yo, en tres bloques
              </button>
            ) : (
              <RespuestaCoachBox
                key={principal.id}
                respuesta={principal}
                questionnaire={plantilla}
                athlete={athlete}
                onGuardada={onRespuestaGuardada}
              />
            )}
          </>
        )}
      </Card>

      <div className="flex items-center gap-2">
        <span className="flex-1 font-sans text-caption text-ink-3">
          {siguiente ? '' : 'No queda nadie más por contestar.'}
        </span>
        {siguiente && (
          <Button iconTrailing="arrow_forward" onClick={onSiguiente}>
            Siguiente: {nombreDeTrato(siguiente) || siguiente.displayName}
          </Button>
        )}
      </div>
    </div>
  );
}
