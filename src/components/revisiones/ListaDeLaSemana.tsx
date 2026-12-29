import React from 'react';
import type { DiaDeRevisiones, EstadoRespuesta, FilaSemana } from '../../utils/semanaDeRevisiones';
import type { TonoAviso } from '../../utils/colaDeRevisiones';
import type { BadgeTone } from '../ui';
import { fechaCorta } from '../../utils/trainingWeek';
import { Avatar, Badge, Icon } from '../ui';
import { textoSinVer } from './PreparacionDeRevision';

/* ═══════════════════════════════════════════════════════════════════════════
   La lista de la semana (29-12-2026)

   Una fila por cliente, separadas por su día de revisión. Cada fila dice si ha
   enviado, qué avisa su cuestionario, cuántos cambios hay esperando tu sí, en
   qué punto está tu respuesta y —si se sabe— cuántos vídeos y audios tiene
   sin ver en su chat. `compacta` es la columna izquierda de la ficha en tres
   zonas: mismo contenido, en 232 px.
   ═══════════════════════════════════════════════════════════════════════════ */

const ESTADO: Record<EstadoRespuesta, { tono: BadgeTone; texto: string; corto: string }> = {
  por_contestar: { tono: 'warning', texto: 'Por contestar', corto: 'Contestar' },
  borrador: { tono: 'accent', texto: 'Borrador listo', corto: 'Borrador' },
  respondida: { tono: 'success', texto: 'Respondida', corto: 'Respondida' },
  sin_enviar: { tono: 'neutral', texto: 'Sin enviar', corto: 'Sin enviar' },
};

const TONO_AVISO: Record<TonoAviso, BadgeTone> = { rojo: 'danger', ambar: 'warning', gris: 'neutral' };

function cuando(f: FilaSemana): string {
  if (!f.principal) return f.riesgoAbandono ? 'Dos revisiones sin enviar' : 'Aún no ha enviado';
  return `Envió el ${fechaCorta(f.principal.submittedAt.slice(0, 10), { dia: true })}`;
}

function Chips({ f, compacta, sinVer, preparada }: {
  f: FilaSemana; compacta: boolean; sinVer?: { videos: number; audios: number }; preparada: boolean;
}) {
  const estado = ESTADO[f.estado];
  return (
    <>
      {sinVer && (
        <Badge tone="info" icon="videocam">
          {compacta ? sinVer.videos + sinVer.audios : `${textoSinVer(sinVer)} sin ver`}
        </Badge>
      )}
      {/* «Sin enviar» ya lo dice el estado: fuera de los avisos para no repetirlo. */}
      {f.avisos.filter(a => a.clave !== 'sin_enviar').map(a => (
        <Badge key={a.clave} tone={TONO_AVISO[a.tono]}>{a.texto}</Badge>
      ))}
      {f.propuestas > 0 && (
        <Badge tone="data" icon="edit_note">
          {compacta ? f.propuestas : `${f.propuestas} ${f.propuestas === 1 ? 'cambio' : 'cambios'}`}
        </Badge>
      )}
      {preparada && !compacta && f.estado !== 'respondida' && <Badge tone="neutral" icon="fact_check">Preparada</Badge>}
      <Badge tone={estado.tono}>{compacta ? estado.corto : estado.texto}</Badge>
    </>
  );
}

interface Props {
  dias: DiaDeRevisiones[];
  /** Email del cliente abierto, si lo hay. */
  seleccion?: string | null;
  onAbrir: (email: string) => void;
  compacta?: boolean;
  /** Vídeos y audios sin ver en su chat, por email. Sin entrada = sin dato o nada pendiente. */
  sinVer?: Record<string, { videos: number; audios: number }>;
  /** Emails con la revisión de este ciclo ya preparada. */
  preparadas?: ReadonlySet<string>;
}

export default function ListaDeLaSemana({ dias, seleccion = null, onAbrir, compacta = false, sinVer = {}, preparadas }: Props) {
  return (
    <div className="space-y-4">
      {dias.map(d => {
        const enviadas = d.filas.filter(f => f.enviada).length;
        return (
          <section key={d.dia} className="space-y-2" aria-label={`Revisiones del ${d.nombre}`}>
            <div className="flex items-baseline gap-2">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${d.esHoy ? 'bg-accent' : 'bg-hairline'}`} aria-hidden="true" />
              <h2 className={`font-mono text-caption uppercase tracking-widest ${d.esHoy ? 'text-ink' : 'text-ink-3'}`}>
                {d.nombre}{d.esHoy ? ' · hoy' : ''}
              </h2>
              <span className="font-mono text-caption text-ink-3 truncate">
                {compacta
                  ? d.filas.length
                  : `${d.filas.length} ${d.filas.length === 1 ? 'cliente' : 'clientes'} · ${enviadas === d.filas.length ? 'han enviado todos' : `${enviadas} ${enviadas === 1 ? 'ha enviado' : 'han enviado'}`}`}
              </span>
            </div>
            <ul className="m-0 p-0 list-none divide-y divide-hairline overflow-hidden rounded-surface border border-hairline bg-surface">
              {d.filas.map(f => {
                const activa = !!seleccion && f.atleta.email.toLowerCase() === seleccion.toLowerCase();
                return (
                  <li key={f.atleta.email}>
                    {/* En la columna estrecha y en el móvil los avisos van bajo el
                        nombre; con sitio (sm y a lo ancho) suben a su derecha. */}
                    <button
                      type="button"
                      onClick={() => onAbrir(f.atleta.email)}
                      aria-current={activa ? 'true' : undefined}
                      className={`fila-pulsable flex w-full items-start gap-3 py-3 text-left hover:bg-raised ${compacta ? 'px-3' : 'px-4 sm:items-center'} ${activa ? 'bg-raised' : ''}`}
                    >
                      <span className="relative flex-none">
                        <Avatar src={f.atleta.avatarUrl} name={f.atleta.displayName} className="h-9 w-9" />
                        {activa && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />}
                      </span>
                      <span className={`min-w-0 flex-1 ${compacta ? '' : 'sm:flex sm:items-center sm:gap-3'}`}>
                        <span className={`block min-w-0 ${compacta ? '' : 'sm:flex-1'}`}>
                          <span className={`block truncate font-sans text-body-s font-bold ${f.enviada ? 'text-ink' : 'text-ink-2'}`}>{f.atleta.displayName}</span>
                          <span className="mt-0.5 block truncate font-mono text-caption text-ink-3">{cuando(f)}</span>
                        </span>
                        <span className={`mt-1.5 flex flex-wrap gap-1.5 ${compacta ? '' : 'sm:mt-0 sm:justify-end'}`}><Chips f={f} compacta={compacta} sinVer={sinVer[f.atleta.email]} preparada={!!preparadas?.has(f.atleta.email)} /></span>
                      </span>
                      {!compacta && <Icon name="chevron_right" size="m" className="shrink-0 self-center text-ink-4" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
