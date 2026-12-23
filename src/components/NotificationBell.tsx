import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppNotification } from '../types';
import { getNotifications, markNotificationRead, markAllNotificationsRead } from '../dbService';
import { Icon, EmptyState } from './ui';
import { accionDelAviso, lineasDelAviso } from '../utils/detalleDelAviso';

interface Props {
  recipientEmail: string;
  onNavigate: (tab: string) => void;
  /** Tipos silenciados en Ajustes › Notificaciones (F3.13e) — se filtran aquí,
   * en la lectura, no en la escritura (ver la nota en UserProfile.notificationPrefs). */
  mutedTypes?: Set<AppNotification['type']>;
}

/** Las líneas de un aviso: viñetas si son varias, un párrafo si es una. */
function LineasDelAviso({ lineas }: { lineas: string[] }) {
  if (lineas.length === 1) return <p className="font-sans text-body-s text-ink text-pretty">{lineas[0]}</p>;
  return (
    <ul className="m-0 p-0 list-none space-y-1.5">
      {lineas.map((l, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" style={{ marginTop: 7 }} aria-hidden="true" />
          <p className="font-sans text-body-s text-ink text-pretty">{l}</p>
        </li>
      ))}
    </ul>
  );
}

interface PanelProps {
  notifs: AppNotification[];
  loading?: boolean;
  /** Se ha tocado: marcarlo leído (no navega). */
  onLeido: (n: AppNotification) => void;
  /** Ir a la pantalla del aviso y cerrar la campana. */
  onIr: (n: AppNotification) => void;
  onMarkAll: () => void;
  onRefresh: () => void;
  className?: string;
}

/** El desplegable de la campana, sin datos propios: lo pinta la campana y el
 *  banco de pruebas (/dev/avisos).
 *  Un aviso con algo que leer (correcciones, tareas) se DESPLIEGA al tocarlo,
 *  ahí mismo, con el botón que lleva a su sitio (elegido por Dani, 23-12-2026).
 *  Los demás navegan al tocarlos, como siempre. */
export function PanelDeAvisos({ notifs, loading = false, onLeido, onIr, onMarkAll, onRefresh, className = '' }: PanelProps) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const unread = notifs.filter(n => !n.read).length;

  const alTocar = (n: AppNotification, seDespliega: boolean) => {
    onLeido(n);
    if (seDespliega) setAbierto(a => (a === n.id ? null : n.id));
    else if (n.link) onIr(n);
  };

  return (
    <div className={`w-[min(320px,calc(100vw-1rem))] bg-bg border border-hairline rounded-surface shadow-e2 overflow-hidden ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-hairline">
        <h3 className="font-sans font-bold text-ink text-title-s flex items-center gap-2">
          <Icon name="notifications" size="m" className="text-accent-ink" />
          Notificaciones
          {unread > 0 && (
            <span className="text-caption bg-danger/20 text-danger border border-danger/30 px-2 rounded-control font-mono font-bold">
              {unread} nueva{unread !== 1 ? 's' : ''}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-2">
          {unread > 0 && (
            <button type="button" onClick={onMarkAll}
              className="text-caption font-sans text-ink-2 hover:text-accent-ink transition-colors uppercase">
              Leer todas
            </button>
          )}
          <button type="button" onClick={onRefresh}
            className="p-1 text-ink-3 hover:text-ink-2 transition-colors">
            <Icon name="refresh" size="s" />
          </button>
        </div>
      </div>

      {/* List */}
      <div className="max-h-[420px] overflow-y-auto divide-y divide-hairline">
        {loading ? (
          <p className="text-center py-6 font-mono text-label text-ink-3 animate-pulse">Cargando…</p>
        ) : notifs.length === 0 ? (
          <EmptyState icon="notifications_off" title="Sin notificaciones" />
        ) : (
          notifs.map(n => {
            const lineas = lineasDelAviso(n);
            const seDespliega = lineas.length > 0;
            const desplegado = seDespliega && abierto === n.id;
            const accion = accionDelAviso(n.link);
            return (
              <div key={n.id} className={!n.read ? 'bg-surface' : ''}>
                <button
                  type="button"
                  onClick={() => alTocar(n, seDespliega)}
                  aria-expanded={seDespliega ? desplegado : undefined}
                  className="w-full text-left flex items-start gap-3 px-4 py-3 transition-colors hover:bg-raised"
                >
                  {/* Icon */}
                  <Icon
                    name={TYPE_ICON[n.type] ?? 'info'}
                    size="m"
                    filled={!n.read}
                    className={`flex-shrink-0 ${!n.read ? 'text-accent-ink' : 'text-ink-3'}`}
                  />

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <p className={`text-label font-sans leading-snug ${!n.read ? 'font-bold text-ink' : 'font-medium text-ink-2'}`}>
                      {n.title}
                    </p>
                    {!desplegado && <p className="text-caption font-mono text-ink-3 truncate">{n.body}</p>}
                    <p className="text-caption font-mono text-ink-3 ">{timeAgo(n.createdAt)}</p>
                  </div>

                  {/* Unread dot / chevron */}
                  {seDespliega ? (
                    <Icon name={desplegado ? 'expand_less' : 'expand_more'} size="s" className="flex-shrink-0 mt-0.5 text-ink-3" />
                  ) : !n.read && (
                    <span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0 mt-2" />
                  )}
                </button>
                {desplegado && (
                  <div className="pl-[52px] pr-4 pb-3 space-y-2">
                    <LineasDelAviso lineas={lineas} />
                    {accion && (
                      <button type="button" onClick={() => onIr(n)}
                        className="min-h-11 inline-flex items-center gap-1 font-mono text-caption uppercase tracking-wider text-accent-ink active:scale-95 transition-transform">
                        {accion}
                        <Icon name="chevron_right" size="s" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60)   return 'ahora';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  return `hace ${Math.floor(diff / 86400)} d`;
}

const TYPE_ICON: Record<AppNotification['type'], string> = {
  checkin_submitted:       'fitness_center',
  questionnaire_submitted: 'quiz',
  nutrition_phase_change:  'restaurant',
  plan_expiring:           'calendar_today',
  checkin_late:            'warning',
  report_sent:             'analytics',
  weekly_challenge_new:    'flag',
  weekly_challenge_won:    'emoji_events',
  plan_phase_change:       'route',
  level_up:                'military_tech',
  hrtest_pending:          'monitor_heart',
  hrtest_approved:         'favorite',
  academy_access_granted:  'school',
  lesson_completed:        'play_lesson',
  coach_day_note:          'sticky_note_2',
  note_reply:              'chat',
  coach_task_due:          'alarm',
  menu_draft_ready:        'restaurant',
  revision_recordatorio:   'alarm',
  revision_alerta:         'warning',
  revision_respondida:     'sticky_note_2',
  cuestionario_nuevo:      'assignment_late',
  coach_mensaje:           'chat',
  cambio_ejercicio_repetido: 'swap_horiz',
  tarea_revision:          'task_alt',
};

export default function NotificationBell({ recipientEmail, onNavigate, mutedTypes }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ['notifications', recipientEmail];
  const { data: allNotifs = [], isPending: loading, refetch } = useQuery({
    queryKey,
    // El recorte lo hace ya Firestore (`getNotifications` pide `limit`), así
    // que aquí no hace falta volver a cortar: antes se descargaban TODOS los
    // avisos del atleta para tirar el 90 % en el navegador.
    queryFn: () => getNotifications(recipientEmail),
  });
  const notifs = mutedTypes?.size ? allNotifs.filter(n => !mutedTypes.has(n.type)) : allNotifs;
  const [open, setOpen]       = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Notificaciones push (18-11-2026): el service worker
  // (public/firebase-messaging-sw.js) avisa a la página abierta cuando llega
  // un push —con la app delante no pinta nada: basta con que la campana se
  // refresque— y, si se toca una notificación con la app ya abierta, le pide
  // ir a la pantalla del aviso (su enlace es `/<pestaña>`, la misma de `link`).
  // En refs: `onNavigate` cambia en cada render de App y el canal tiene que
  // abrirse una vez, no en cada render.
  const alNavegar = useRef(onNavigate);
  alNavegar.current = onNavigate;
  const refrescar = useRef(refetch);
  refrescar.current = refetch;
  useEffect(() => {
    // BroadcastChannel y no `navigator.serviceWorker`: el SW no controla las
    // páginas de la app (tiene su propio ámbito), y este canal llega igual.
    if (typeof BroadcastChannel === 'undefined') return;
    const canal = new BroadcastChannel('enforma-avisos-push');
    canal.onmessage = (e: MessageEvent) => {
      const m = e.data as { tipo?: string; enlace?: string } | null;
      if (m?.tipo === 'enforma-aviso-push') void refrescar.current();
      if (m?.tipo === 'enforma-abrir' && typeof m.enlace === 'string') {
        const pestana = m.enlace.replace(/^\//, '').split('?')[0];
        if (/^[a-z][a-z0-9_-]*$/.test(pestana)) alNavegar.current(pestana);
      }
    };
    return () => canal.close();
  }, []);

  const unread = notifs.filter(n => !n.read).length;

  const marcarLeido = (n: AppNotification) => {
    if (n.read) return;
    queryClient.setQueryData<AppNotification[]>(queryKey, prev =>
      prev?.map(x => x.id === n.id ? { ...x, read: true } : x));
    markNotificationRead(n.id, recipientEmail).catch(console.error);
  };
  const irAlAviso = (n: AppNotification) => {
    if (!n.link) return;
    onNavigate(n.link);
    setOpen(false);
  };

  const handleMarkAll = async () => {
    queryClient.setQueryData<AppNotification[]>(queryKey, prev =>
      prev?.map(n => ({ ...n, read: true })));
    markAllNotificationsRead(recipientEmail).catch(console.error);
  };

  return (
    <div ref={ref} className="relative">
      {/* Bell button */}
      <button
        type="button"
        onClick={() => { setOpen(o => !o); if (!open) refetch(); }}
        className="relative p-1 text-accent-ink hover:opacity-80 transition-opacity"
        title="Notificaciones"
      >
        <Icon name="notifications" size="l" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-danger text-on-fill text-caption font-mono font-bold rounded-full flex items-center justify-center leading-none">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <PanelDeAvisos
          notifs={notifs} loading={loading}
          onLeido={marcarLeido} onIr={irAlAviso} onMarkAll={handleMarkAll} onRefresh={() => { refetch(); }}
          className="absolute right-0 top-[calc(100%+8px)] z-50"
        />
      )}
    </div>
  );
}
