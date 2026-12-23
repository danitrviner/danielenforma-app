import React, { useState } from 'react';
import type { AppNotification } from '../types';
import { PanelDeAvisos } from './NotificationBell';
import { avisoDeResumenTecnico } from '../utils/resumenTecnico';
import { avisoDeTareasNuevas } from '../utils/avisosDeTareas';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas de la campana (23-12-2026) — `/dev/avisos`.
   El mismo desplegable de la campana: tocar una corrección o unas tareas las
   despliega ahí mismo. Datos de mentira; nada se guarda.
   ═══════════════════════════════════════════════════════════════════════════ */

const EMAIL = 'dev.atleta@example.com';
const hace = (min: number) => new Date(Date.now() - min * 60000).toISOString();

const AVISOS: AppNotification[] = [
  { id: 'a1', ...avisoDeResumenTecnico(EMAIL, 'Press banca con barra', [
    'Lleva el codo hacia la cadera al bajar, no hacia fuera',
    'Para un segundo abajo, sin rebotar en el pecho',
    'Mete las escápulas antes de sacar la barra y no las sueltes',
    'La barra baja a la línea del pezón, no al cuello',
  ], 'a1', hace(12))!.aviso },
  { id: 'a2', ...avisoDeResumenTecnico(EMAIL, 'Sentadilla hack', ['Baja hasta que la cadera pase la rodilla'], 'a2', hace(13))!.aviso },
  { id: 'a3', ...avisoDeTareasNuevas(EMAIL, ['Mándame un vídeo de lado del peso muerto rumano', 'Pésate tres días seguidos en ayunas'], 'a3', hace(14))!.aviso },
  { id: 'a4', recipientEmail: EMAIL, type: 'revision_respondida', title: 'Dani ha revisado tu semana', body: 'Buena semana: 4 de 4 entrenos y el peso en el ritmo que buscamos.', link: 'checkin', createdAt: hace(60 * 26), read: true },
  // Un aviso de los de antes, sin `detalle`: se lee lo que traía el cuerpo.
  { id: 'a5', recipientEmail: EMAIL, type: 'tarea_revision', title: 'Dani te ha corregido Remo en polea', body: 'Tira con el codo, no con la mano · Pecho arriba todo el recorrido', link: 'training', createdAt: hace(60 * 50), read: true },
];

function Campana() {
  const [avisos, setAvisos] = useState(AVISOS);
  const [fue, setFue] = useState('');
  return (
    <>
      <PanelDeAvisos
        notifs={avisos}
        onLeido={n => setAvisos(l => l.map(x => (x.id === n.id ? { ...x, read: true } : x)))}
        onIr={n => setFue(`→ iría a «${n.link}»`)}
        onMarkAll={() => setAvisos(l => l.map(x => ({ ...x, read: true })))}
        onRefresh={() => { setAvisos(AVISOS); setFue(''); }}
      />
      <p className="font-mono text-caption text-ink-3 h-4">{fue}</p>
    </>
  );
}

export default function AvisosDevHarness() {
  return (
    <div className="min-h-screen bg-bg text-ink p-4">
      <p className="font-mono text-caption text-ink-3 uppercase tracking-widest mb-4">/dev/avisos — datos de mentira</p>
      <div className="space-y-2" style={{ width: 320 }}>
        <Campana />
      </div>
    </div>
  );
}
