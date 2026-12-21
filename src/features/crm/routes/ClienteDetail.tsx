import React, { useState } from 'react';
import ContratosDelCliente from '../components/ContratosDelCliente';
import { usePagosDe } from '../hooks/usePagos';
import { deudaVencida } from '../lib/contrato';
import { formatEuros } from '../lib/dinero';
import { hoyISO } from '../lib/fechas';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCliente } from '../hooks/useClientes';
import { useArchivarCliente, useEliminarCliente } from '../hooks/useClienteMutations';
import { tieneCuentaActiva } from '../lib/archivado';
import { useToast } from '../../../hooks/useToast';
import { ClienteConCobros } from '../../../db/crm';
import { useSuscripcionesDe, useRegistrarCobro } from '../hooks/useSuscripciones';
import { estadoSuscripcionCliente } from '../lib/suscripcionEstado';
import { EstadoClientePill } from '../components/StatusPill';
import EmptyState from '../components/EmptyState';
import DatosPersonalesTab from '../components/DatosPersonalesTab';
import ServiciosTab from '../components/ServiciosTab';
import RenovacionesTab from '../components/RenovacionesTab';
import HistorialTab from '../components/HistorialTab';
import InvitarAtletaModal from '../components/InvitarAtletaModal';
import { enlaceWhatsApp, formatTelefono } from '../lib/identidad';
import { Badge, Button, Collapsible, Icon, Skeleton } from '../../../components/ui';

import { useConfirm } from '../../../hooks/useConfirm';
/* Ficha de UNA página (Dani, 17-12-2026: «que no haga falta ir a 200.000
 * pestañas»). Arriba, lo que se toca a diario: cada contrato vivo con sus
 * cuotas y sus botones (ContratosDelCliente). Debajo, plegado, lo que antes
 * eran las cuatro pestañas. `?tab=` sigue valiendo: abre ese pliegue, para no
 * romper los enlaces que ya existían. */
type Pliegue = 'datos' | 'servicios' | 'historial';

const PLIEGUES: { id: Pliegue; label: string; icon: string }[] = [
  { id: 'datos',     label: 'Datos personales',         icon: 'badge' },
  { id: 'servicios', label: 'Servicios y renovaciones', icon: 'sell' },
  { id: 'historial', label: 'Historial',                icon: 'history' },
];

export default function ClienteDetail({ coachEmail }: { coachEmail: string }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [invitando, setInvitando] = useState(false);

  const { showToast } = useToast();
  const { confirm, ConfirmDialog } = useConfirm();
  const { cliente, isPending } = useCliente(id);
  const archivar = useArchivarCliente();
  const eliminar = useEliminarCliente();
  const { data: suscripciones = [] } = useSuscripcionesDe(id);
  const registrar = useRegistrarCobro();
  // `renovaciones` era pestaña propia; ahora vive dentro de Servicios.
  const pedido = params.get('tab');
  const abierto: Pliegue | null = pedido === 'renovaciones' ? 'servicios'
    : PLIEGUES.some(p => p.id === pedido) ? (pedido as Pliegue) : null;
  const { data: pagosCliente = [] } = usePagosDe(cliente ?? undefined);
  const debe = deudaVencida(pagosCliente, hoyISO());

  if (isPending) {
    return <Skeleton className="h-40 w-full" />;
  }

  if (!cliente) {
    return (
      <EmptyState
        icon="person_search"
        titulo="Cliente no encontrado"
        descripcion="Puede que se haya eliminado, o que el enlace sea de otra cuenta."
        cta={{ label: 'Volver a clientes', onClick: () => navigate('/crm/clientes') }}
      />
    );
  }

  const whatsapp = enlaceWhatsApp(cliente.telefono);
  // Acceso rápido de "Renovar plan" en la cabecera: solo cuando la
  // suscripción vence pronto (mismo umbral que la lista partida del CRM,
  // ver suscripcionEstado.ts) — un plan sin plan o al día ya tiene su alta
  // o su seguimiento normal en la pestaña Renovaciones, no hace falta un
  // botón destacado. No se duplica adherencia/KPIs de entreno aquí — eso es
  // de ClientHub, no de esta ficha de facturación (decisión con Dani, F3.13d).
  const estadoSuscripcion = estadoSuscripcionCliente(suscripciones);
  const conCuenta = tieneCuentaActiva(cliente);

  const onArchivar = async () => {
    if (conCuenta && !cliente.archivado && !await confirm(
      `¿Archivar a «${cliente.nombre}»? Dejará de salir en tus listas y perderá el acceso a la app `
      + 'hasta que lo desarchives. Sus datos se conservan.'
    )) return;
    try {
      await archivar.mutateAsync({ cliente, archivar: !cliente.archivado });
      showToast(
        cliente.archivado
          ? `Vuelve a tus listas${conCuenta ? ' y recupera el acceso' : ''}`
          : `Archivado — ya no sale en tus listas${conCuenta ? ' ni puede entrar a la app' : ''}`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se ha podido archivar', 'error');
    }
  };

  const onEliminar = async () => {
    if (!await confirm(
      conCuenta
        ? `¿Borrar «${cliente.nombre}» para siempre? Pierde el acceso a la app y se borran sus entrenos, `
          + 'check-ins, fotos, dietas y todo su rastro en el CRM. Los servicios y cobros se '
          + 'conservan sin su nombre. Esto no se puede deshacer. '
          + 'Si solo quieres quitarlo de en medio, archívalo.'
        : `¿Borrar «${cliente.nombre}» para siempre? `
          + 'Se borra también todo su rastro en el CRM: servicios, cobros pendientes, '
          + 'suscripciones y reuniones. Esto no se puede deshacer. '
          + 'Si solo quieres quitarlo de en medio, archívalo.'
    )) return;
    try {
      await eliminar.mutateAsync(cliente);
      showToast('Cliente borrado', 'success');
      navigate('/crm/clientes');
    } catch (err) {
      if (err instanceof ClienteConCobros) { showToast(err.message, 'error'); return; }
      showToast(err instanceof Error ? err.message : 'No se ha podido borrar', 'error');
    }
  };

  return (
    <>
    <div className="pantalla space-y-3">
      <button
        type="button"
        onClick={() => navigate('/crm/clientes')}
        className="flex items-center gap-1 font-mono text-caption uppercase tracking-widest text-ink-2 hover:text-ink transition-colors"
      >
        <Icon name="arrow_back" size="s" />
        Clientes
      </button>

      <header className="bg-surface/80 backdrop-blur-sm border border-hairline rounded-surface p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-sans font-bold text-title-m text-ink truncate">{cliente.nombre}</h1>
            <EstadoClientePill estado={cliente.estadoCrm} />
            {debe > 0 && <Badge tone="danger">Debe {formatEuros(debe)}</Badge>}
          </div>
          <p className="font-mono text-caption text-ink-3 ">
            {cliente.email ?? 'Sin email'}
            {cliente.telefono?.numero && ` · ${formatTelefono(cliente.telefono)}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {estadoSuscripcion.tipo === 'vence_pronto' && (
            <Button
              variant="primary"
              size="s"
              icon="autorenew"
              disabled={registrar.isPending}
              onClick={() => registrar.mutate({ suscripcion: estadoSuscripcion.suscripcion, coachEmail })}
            >
              {registrar.isPending ? 'Renovando…' : 'Renovar plan'}
            </Button>
          )}
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-3 py-2 rounded-control bg-hairline text-ink font-sans font-bold text-caption hover:bg-strong transition-colors"
            >
              <Icon name="chat" size="s" />
              WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={onArchivar}
            disabled={archivar.isPending}
            className="flex items-center gap-1 px-3 py-2 rounded-control bg-hairline text-ink font-sans font-bold text-caption hover:bg-strong disabled:opacity-40 transition-colors"
          >
            <Icon name={cliente.archivado ? 'unarchive' : 'archive'} size="s" />
            {cliente.archivado ? 'Desarchivar' : 'Archivar'}
          </button>
          <button
            type="button"
            onClick={onEliminar}
            disabled={eliminar.isPending}
            className="flex items-center gap-1 px-3 py-2 rounded-control bg-danger/12 text-danger font-sans font-bold text-caption hover:bg-danger/20 disabled:opacity-40 transition-colors"
          >
            <Icon name="delete" size="s" />
            {eliminar.isPending ? 'Borrando…' : 'Borrar'}
          </button>
          {/* Puente con la app de entrenamiento: solo tiene sentido si la
              persona tiene cuenta. Un contacto importado no tiene ClientHub. */}
          {cliente.userId ? (
            <button
              type="button"
              onClick={() => navigate(`/clients/${cliente.userId}`)}
              className="flex items-center gap-1 px-3 py-2 rounded-control bg-hairline text-ink font-sans font-bold text-caption hover:bg-strong transition-colors"
            >
              <Icon name="fitness_center" size="s" />
              Ficha de entreno
            </button>
          ) : cliente.email && (
            // 14-08 (tarea 11). Antes no había forma, desde esta ficha, de
            // convertir un contacto en atleta programable: solo se podía
            // desde el alta genérica, tecleando el email otra vez a mano.
            <button
              type="button"
              onClick={() => setInvitando(true)}
              className="flex items-center gap-1 px-3 py-2 rounded-control bg-accent/12 text-accent-ink font-sans font-bold text-caption hover:bg-accent/20 transition-colors"
            >
              <Icon name="person_add" size="s" />
              Dar de alta en la app
            </button>
          )}
        </div>
      </header>

      {cliente.archivado && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-surface bg-warning/10 border border-warning/25">
          <Icon name="inventory_2" size="s" className="text-warning shrink-0" />
          <p className="font-sans text-caption text-warning">
            {cliente.anonimizado
              ? 'Cuenta borrada por la propia persona. Se conserva anonimizada para no reescribir el histórico del negocio.'
              : conCuenta
                ? 'Archivado: no sale en tus listas ni en los contadores del CRM y no puede entrar a la app hasta que lo desarchives.'
                : 'Archivado: no sale en tus listas ni en los contadores del CRM hasta que lo desarchives.'}
          </p>
        </div>
      )}

      <ContratosDelCliente cliente={cliente} coachEmail={coachEmail} />

      <div className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
        {PLIEGUES.map(p => (
          <Collapsible
            key={p.id}
            defaultOpen={abierto === p.id}
            className="px-4 py-1"
            trigger={
              <span className="flex items-center gap-2 font-sans text-body-s font-semibold text-ink">
                <Icon name={p.icon} size="s" className="text-ink-3" />
                {p.label}
              </span>
            }
          >
            <div className="pt-2 pb-4 space-y-4">
              {p.id === 'datos' && <DatosPersonalesTab cliente={cliente} />}
              {p.id === 'servicios' && (
                <>
                  <ServiciosTab cliente={cliente} coachEmail={coachEmail} sinResumen />
                  <RenovacionesTab cliente={cliente} coachEmail={coachEmail} sinResumen />
                </>
              )}
              {p.id === 'historial' && <HistorialTab cliente={cliente} coachEmail={coachEmail} />}
            </div>
          </Collapsible>
        ))}
      </div>

      {invitando && cliente.email && (
        <InvitarAtletaModal emailInicial={cliente.email} onCerrar={() => setInvitando(false)} />
      )}
    </div>
    <ConfirmDialog />
    </>
  );
}
