import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AiProposal, NotaRevision, TaskItem, TipoNotaRevision } from '../../types';
import { createNotaRevision, getAiProposalsForAthlete, getNotasRevision, getTasksForAthlete, updateNotaRevision } from '../../dbService';
import {
  alMarcarNota, cerradaEl, columnasDeNotas, estadoDeTarea, limpiarTextoDeNota, MAX_TEXTO_NOTA, nombreDeLista,
  origenDeNota, origenDeTarea,
} from '../../utils/notasDeRevision';
import { hoyIsoLocal } from '../../utils/trainingWeek';
import { useProposalActions } from '../ai/useProposalActions';
import { Button, Card, Icon } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Notas de revisión — Cliente › Revisión, solo coach (15-12-2026)

   Debajo de «Lo que pide decisión» y fuera en modo Presentar. Lo que salió de
   las revisiones, en tres listas: lo que Dani le pidió al atleta (sus tareas:
   las marca él, aquí solo se ven), lo que prometió cambiar y lo que quiere
   tratar en el próximo clip. Las dos últimas son privadas (`notasRevision`).

   Arriba, lo que el asistente ha dejado por aprobar para este atleta y le
   llegaría a él: tareas y mensajes. Se aprueba o descarta sin salir de aquí.
   ═══════════════════════════════════════════════════════════════════════════ */

export const notasRevisionKey = (email: string) => ['notasRevision', email] as const;

const TITULILLO = 'font-mono text-caption text-ink-3 uppercase tracking-[.08em]';
const FILA = 'py-2.5 first:pt-0 last:pb-0 flex items-start gap-2';
const HUECO_CASILLA: React.CSSProperties = { margin: '-6px 0 -6px -8px' };
const CAMPO = 'h-9 min-w-0 flex-1 rounded-control border border-control-line bg-raised px-3 font-sans text-label text-ink placeholder:text-ink-3 focus:outline-none focus:border-accent-line';

function Origen({ icono, texto }: { icono: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-caption text-ink-3 whitespace-nowrap">
      <Icon name={icono} size="s" />{texto}
    </span>
  );
}

const Vacio = ({ children }: { children: React.ReactNode }) => (
  <p className="font-sans text-label text-ink-3">{children}</p>
);

/** Qué le llegaría al atleta si se aprueba, en una línea. */
function paraQuien(p: AiProposal, nombre: string): string {
  if (p.kind === 'tareasAtleta') return `Tareas para ${nombre}`;
  return p.kind === 'resumenTecnico' ? `Correcciones para ${nombre}` : `Mensaje para ${nombre}`;
}

export interface VistaProps {
  nombre: string;
  hoy: string;
  notas: NotaRevision[];
  tareas: TaskItem[];
  porAprobar: AiProposal[];
  ocupadaId: string | null;
  error: string | null;
  guardando: boolean;
  onAprobar: (p: AiProposal) => void;
  onDescartar: (p: AiProposal) => void;
  onMarcar: (n: NotaRevision) => void;
  onAnadir: (tipo: TipoNotaRevision, texto: string) => Promise<boolean>;
}

function ListaDeNotas({ notas, vacio, onMarcar }: { notas: NotaRevision[]; vacio: string; onMarcar: (n: NotaRevision) => void }) {
  if (notas.length === 0) return <Vacio>{vacio}</Vacio>;
  return (
    <ul className="m-0 p-0 list-none divide-y divide-hairline">
      {notas.map(n => {
        const hecha = n.estado === 'hecha';
        return (
          <li key={n.id} className={FILA}>
            <button
              type="button" aria-pressed={hecha} aria-label={hecha ? 'Volver a abrir' : 'Marcar como hecha'}
              onClick={() => onMarcar(n)} style={HUECO_CASILLA}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-control active:scale-95 transition-transform ${hecha ? 'text-success' : 'text-ink-3 hover:text-ink'}`}
            >
              <Icon name={hecha ? 'check_circle' : 'radio_button_unchecked'} size="m" filled={hecha} />
            </button>
            <div className="min-w-0 flex-1">
              <p className={`font-sans text-label text-pretty ${hecha ? 'line-through text-ink-3' : 'text-ink'}`}>{n.texto}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Origen {...origenDeNota(n)} />
                {hecha && <span className="font-mono text-caption text-success">{cerradaEl(n)}</span>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function NotasDeRevisionVista({
  nombre, hoy, notas, tareas, porAprobar, ocupadaId, error, guardando, onAprobar, onDescartar, onMarcar, onAnadir,
}: VistaProps) {
  const columnas = useMemo(() => columnasDeNotas(notas, tareas, hoy), [notas, tareas, hoy]);
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState<TipoNotaRevision>('proximo');
  const [aviso, setAviso] = useState<string | null>(null);

  const anadir = async () => {
    const limpio = limpiarTextoDeNota(texto);
    if ('error' in limpio) { setAviso(limpio.error); return; }
    setAviso(null);
    if (await onAnadir(tipo, limpio.texto)) setTexto('');
  };

  return (
    <Card title="Notas de revisión" subtitle="Solo para ti: no sale al presentar.">
      <div className="space-y-4">
        {porAprobar.length > 0 && (
          <div className="rounded-control border border-accent-line bg-accent/6 p-3 space-y-2">
            <p className="font-mono text-caption uppercase tracking-[.08em] text-accent-ink">Por aprobar</p>
            <ul className="m-0 p-0 list-none space-y-2.5">
              {porAprobar.map(p => (
                <li key={p.id} className="flex items-start gap-2 flex-wrap sm:flex-nowrap">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                  <span className="min-w-0 flex-1 font-sans text-label text-ink text-pretty">
                    <span className="font-bold">{paraQuien(p, nombre)}</span> · {p.summary}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="s" variant="secondary" icon="check" disabled={ocupadaId !== null} onClick={() => onAprobar(p)}>Aprobar</Button>
                    <Button size="s" variant="ghost" disabled={ocupadaId !== null} onClick={() => onDescartar(p)}>Descartar</Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-3">
          <div className="space-y-1.5 min-w-0">
            <p className={TITULILLO}>Le pedí</p>
            <p className="font-sans text-caption text-ink-3">Son sus tareas: las marca {nombre}.</p>
            {columnas.pedi.length === 0 ? <Vacio>No tiene nada pedido.</Vacio> : (
              <ul className="m-0 p-0 list-none divide-y divide-hairline">
                {columnas.pedi.map(t => {
                  const estado = estadoDeTarea(t);
                  return (
                    <li key={t.id} className={FILA}>
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center ${estado.hecha ? 'text-success' : 'text-ink-4'}`} style={HUECO_CASILLA}>
                        <Icon name={estado.hecha ? 'check_circle' : 'pending'} size="m" filled={estado.hecha} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`font-sans text-label text-pretty ${estado.hecha ? 'line-through text-ink-3' : 'text-ink'}`}>{t.title}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <Origen {...origenDeTarea(t)} />
                          <span className={`font-mono text-caption ${estado.hecha ? 'text-success' : 'text-ink-2'}`}>{estado.texto}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="space-y-1.5 min-w-0">
            <p className={TITULILLO}>{nombreDeLista('promesa')}</p>
            <p className="font-sans text-caption text-ink-3">Pendiente mío.</p>
            <ListaDeNotas notas={columnas.promesas} vacio="No le debes ningún cambio." onMarcar={onMarcar} />
          </div>
          <div className="space-y-1.5 min-w-0">
            <p className={TITULILLO}>{nombreDeLista('proximo')}</p>
            <p className="font-sans text-caption text-ink-3">Solo lo ves tú.</p>
            <ListaDeNotas notas={columnas.proximo} vacio="Nada apuntado para el próximo clip." onMarcar={onMarcar} />
          </div>
        </div>

        <form className="flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); void anadir(); }}>
          <select
            aria-label="En qué lista" value={tipo} onChange={e => setTipo(e.target.value as TipoNotaRevision)}
            className="h-9 rounded-control border border-control-line bg-raised px-2 font-sans text-label text-ink"
          >
            <option value="proximo">{nombreDeLista('proximo')}</option>
            <option value="promesa">{nombreDeLista('promesa')}</option>
          </select>
          <input
            type="text" aria-label="Apuntar una nota" placeholder="Apuntar una nota…" maxLength={MAX_TEXTO_NOTA}
            value={texto} onChange={e => setTexto(e.target.value)} className={CAMPO}
          />
          <Button type="submit" size="s" variant="ghost" icon="add" disabled={guardando || !texto.trim()}>Añadir</Button>
        </form>
        {(aviso || error) && <p role="alert" className="font-sans text-body-s text-danger">{aviso || error}</p>}
      </div>
    </Card>
  );
}

export default function NotasDeRevision({ email, nombre }: { email: string; nombre: string }) {
  const queryClient = useQueryClient();
  const clave = notasRevisionKey(email);
  const [error, setError] = useState<string | null>(null);
  const hoy = hoyIsoLocal();

  const { data: notas = [] } = useQuery({ queryKey: clave, queryFn: () => getNotasRevision(email) });
  const { data: tareas = [] } = useQuery({ queryKey: ['tasksForAthlete', email], queryFn: () => getTasksForAthlete(email) });
  const { data: propuestas = [] } = useQuery({ queryKey: ['aiProposalsForAthlete', email], queryFn: () => getAiProposalsForAthlete(email) });
  const porAprobar = useMemo(
    () => propuestas.filter(p => p.status === 'proposed' && (p.kind === 'tareasAtleta' || p.kind === 'mensajeAtleta' || p.kind === 'resumenTecnico')),
    [propuestas],
  );
  const acciones = useProposalActions({ onError: msg => setError(msg || null) });

  const marcar = useMutation({
    mutationFn: (n: NotaRevision) => updateNotaRevision(n.id, alMarcarNota(n, new Date().toISOString())),
    onMutate: async n => {
      await queryClient.cancelQueries({ queryKey: clave });
      const antes = queryClient.getQueryData<NotaRevision[]>(clave);
      const cambios = alMarcarNota(n, new Date().toISOString());
      queryClient.setQueryData<NotaRevision[]>(clave, prev => prev?.map(x => (x.id === n.id ? { ...x, ...cambios } : x)));
      return { antes };
    },
    onError: (_e, _n, ctx) => {
      if (ctx?.antes) queryClient.setQueryData(clave, ctx.antes);
      setError('No se ha podido guardar la nota. Prueba otra vez.');
    },
    onSuccess: () => setError(null),
  });

  const crear = useMutation({
    mutationFn: ({ tipo, texto }: { tipo: TipoNotaRevision; texto: string }) => createNotaRevision({
      athleteId: email, tipo, texto, fecha: hoy, origen: 'coach', estado: 'abierta', createdAt: new Date().toISOString(),
    }),
    onSuccess: nota => { queryClient.setQueryData<NotaRevision[]>(clave, prev => [...(prev ?? []), nota]); setError(null); },
    onError: () => setError('No se ha podido guardar la nota. Prueba otra vez.'),
  });

  return (
    <NotasDeRevisionVista
      nombre={nombre} hoy={hoy} notas={notas} tareas={tareas} porAprobar={porAprobar}
      ocupadaId={acciones.reviewingId} error={error} guardando={crear.isPending}
      onAprobar={p => { void acciones.aprobar(p); }}
      onDescartar={p => { void acciones.rechazar(p); }}
      onMarcar={n => marcar.mutate(n)}
      onAnadir={(tipo, texto) => crear.mutateAsync({ tipo, texto }).then(() => true, () => false)}
    />
  );
}
