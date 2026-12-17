import React, { Suspense, useMemo, useState } from 'react';
import { pantallaDiferida } from '../../../utils/pantallaDiferida';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCrmServicios } from '../../../dbService';
import { useClientes } from '../hooks/useClientes';
import { useArchivarCliente, useEliminarCliente } from '../hooks/useClienteMutations';
import { tieneCuentaActiva } from '../lib/archivado';
import { useToast } from '../../../hooks/useToast';
import { ClienteConCobros } from '../../../db/crm';
import { servicioActual } from '../hooks/useServicios';
import { useSuscripciones } from '../hooks/useSuscripciones';
import { crmKeys } from '../lib/crmQueries';
import { normalizarDni, formatDni } from '../lib/identidad';
import { agruparPorCliente, indiceDeClaves } from '../lib/clavesDelCliente';
import { formatEurosCompacto } from '../lib/dinero';
import DataTable, { Columna } from '../components/DataTable';
import ClientesActionList from '../components/ClientesActionList';
import { EstadoClientePill, EstadoFinancieroPill } from '../components/StatusPill';
import { useRiesgoAbandono } from '../../../hooks/useRiesgoAbandono';
import { usePagos } from '../hooks/usePagos';
import { estadoFinancieroDe, type EstadoFinanciero } from '../lib/metricas';
import EmptyState from '../components/EmptyState';
import NuevoClienteModal from '../components/NuevoClienteModal';
import InvitarAtletaModal from '../components/InvitarAtletaModal';
import InvitacionesPendientesPanel from '../components/InvitacionesPendientesPanel';
import type { Cliente, EstadoCrm, CrmServicio, CrmPago } from '../types';
import { Button, Icon } from '../../../components/ui';
import { coincideBusqueda } from '../../../utils/busqueda';

import { useConfirm } from '../../../hooks/useConfirm';
// Lazy: read-excel-file + papaparse (las dependencias de este modal) pesan más
// que el resto de la pantalla junta, y la mayoría de visitas a /crm/clientes
// nunca pulsan «Importar». Igual que App.tsx separa las pantallas de coach de
// las de atleta, esto separa el peso de la importación del resto del CRM.
const ImportarClientes = pantallaDiferida('ImportarClientes', () => import('../components/ImportarClientes'));

// El filtro y la búsqueda viven en la URL (?estado=&q=), no en useState: así un
// refresco o el botón atrás recuperan la vista exacta, y una lista filtrada se
// puede compartir por enlace. Es el patrón que ya siguen las rutas de
// /clients/:athleteId/:hubTab en App.tsx.

// 'archivados' NO es un EstadoCrm: es una vista aparte, porque un archivado
// conserva su estado comercial (un lead archivado sigue siendo un lead) y
// mezclarlos obligaría a inventar un sexto estado que no existe en los datos.
type Filtro = EstadoCrm | 'todos' | 'archivados';

const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'todos',            label: 'Todos' },
  { id: 'lead',             label: 'Leads' },
  { id: 'llamada_agendada', label: 'Llamadas' },
  { id: 'activo',           label: 'Activos' },
  { id: 'pausado',          label: 'Pausados' },
  { id: 'baja',             label: 'Bajas' },
  { id: 'archivados',       label: 'Archivados' },
];

export default function ClientesList({ coachEmail }: { coachEmail: string }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [importarAbierto, setImportarAbierto] = useState(false);
  const [invitarAbierto, setInvitarAbierto] = useState(false);

  const filtro = (params.get('estado') as Filtro) || 'todos';
  const busqueda = params.get('q') ?? '';
  // Solo "Activos" tiene suscripción que vigilar — leads, llamadas, pausados
  // y bajas no encajan en Requiere-acción/Al-día, así que se quedan en la
  // tabla de siempre. Ver la decisión de alcance en el plan de F3.13d.
  const vistaPorSuscripcion = filtro === 'activo';
  // Riesgo de abandono (27-10): sale de sus revisiones. Para verlo antes de
  // que llegue la renovación.
  const enRiesgo = useRiesgoAbandono();

  const setParam = (clave: string, valor: string) => {
    const next = new URLSearchParams(params);
    if (valor) next.set(clave, valor); else next.delete(clave);
    setParams(next, { replace: true });
  };

  const { showToast } = useToast();
  const { confirm, ConfirmDialog } = useConfirm();
  const { clientes, archivados, isPending, error, contadores } = useClientes();
  const archivar = useArchivarCliente();
  const eliminar = useEliminarCliente();

  const onArchivar = async (c: Cliente) => {
    const conCuenta = tieneCuentaActiva(c);
    if (conCuenta && !c.archivado && !await confirm(
      `¿Archivar a «${c.nombre}»? Dejará de salir en tus listas y perderá el acceso a la app `
      + 'hasta que lo desarchives. Sus datos se conservan.'
    )) return;
    try {
      await archivar.mutateAsync({ cliente: c, archivar: !c.archivado });
      showToast(
        c.archivado
          ? `${c.nombre} vuelve a tus listas${conCuenta ? ' y recupera el acceso' : ''}`
          : `${c.nombre} archivado${conCuenta ? ' — sin acceso a la app' : ''}`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se ha podido archivar', 'error');
    }
  };

  const onEliminar = async (c: Cliente) => {
    if (!await confirm(
      tieneCuentaActiva(c)
        ? `¿Borrar «${c.nombre}» para siempre? Pierde el acceso a la app y se borran sus entrenos, `
          + 'check-ins, fotos, dietas y todo su rastro en el CRM. Los servicios y cobros se '
          + 'conservan sin su nombre. Esto no se puede deshacer. '
          + 'Si solo quieres quitarlo de en medio, archívalo.'
        : `¿Borrar «${c.nombre}» para siempre? `
          + 'Se borra también todo su rastro en el CRM: servicios, cobros pendientes, '
          + 'suscripciones y reuniones. Esto no se puede deshacer. '
          + 'Si solo quieres quitarlo de en medio, archívalo.'
    )) return;
    try {
      await eliminar.mutateAsync(c);
      showToast(`${c.nombre} borrado`, 'success');
    } catch (err) {
      if (err instanceof ClienteConCobros) { showToast(err.message, 'error'); return; }
      showToast(err instanceof Error ? err.message : 'No se ha podido borrar', 'error');
    }
  };

  const { data: servicios = [] } = useQuery({
    queryKey: crmKeys.servicios,
    queryFn: getCrmServicios,
  });

  const { data: suscripciones = [], isPending: cargandoSuscripciones } = useSuscripciones();

  // Un solo agrupado por cliente en vez de filtrar la lista entera por cada
  // fila (que sería O(clientes × servicios) en cada render).
  // Por cliente FUSIONADO: lo apuntado a su contacto antes de registrarse
  // también es suyo (lib/clavesDelCliente.ts).
  const indiceClaves = useMemo(() => indiceDeClaves([...clientes, ...archivados]), [clientes, archivados]);
  const serviciosPorCliente = useMemo(
    () => agruparPorCliente<CrmServicio>(servicios, indiceClaves),
    [servicios, indiceClaves],
  );

  /* Quién te debe dinero, de un vistazo. Se DERIVA de los movimientos de cada
     cliente (el peor estado manda) en vez de guardarse: un campo aparte sería
     una segunda verdad que hay que mantener a mano (docs/crm-modelo-v2.md). */
  const { data: pagos = [] } = usePagos();
  const finanzasPorCliente = useMemo(() => {
    const porCliente = agruparPorCliente<CrmPago>(pagos, indiceClaves);
    const m = new Map<string, EstadoFinanciero>();
    for (const [id, lista] of porCliente) m.set(id, estadoFinancieroDe(lista));
    return m;
  }, [pagos, indiceClaves]);

  const filas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const qDni = normalizarDni(busqueda);
    const base = filtro === 'archivados' ? archivados : clientes;
    return base.filter(c => {
      if (filtro !== 'todos' && filtro !== 'archivados' && c.estadoCrm !== filtro) return false;
      if (!q) return true;
      return (
        coincideBusqueda(c.nombre, q) ||
        coincideBusqueda(c.email ?? '', q) ||
        (qDni.length >= 3 && (c.dni ?? '').includes(qDni))
      );
    });
  }, [clientes, archivados, filtro, busqueda]);

  const columnas: Columna<Cliente>[] = [
    {
      id: 'cliente',
      header: 'Cliente',
      render: c => (
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <p className="font-bold truncate">{c.nombre}</p>
            <p className="font-mono text-caption text-ink-3 truncate">
              {c.dni ? formatDni(c.dni) : c.email ?? '—'}
            </p>
          </div>
          {!c.userId && (
            <Icon
              name="person_off"
              size="s"
              label="Contacto sin cuenta en la app"
              className="text-ink-3 shrink-0"
            />
          )}
        </div>
      ),
    },
    {
      id: 'servicio',
      header: 'Servicio actual',
      render: c => {
        const actual = servicioActual(serviciosPorCliente.get(c.id) ?? []);
        if (!actual) return <span className="text-ink-3">—</span>;
        return (
          <div className="min-w-0">
            <p className="truncate">{actual.nombre}</p>
            <p className="font-mono text-caption text-ink-3 tabular-nums">
              {formatEurosCompacto(actual.importeCents)} · {actual.periodicidad}
            </p>
          </div>
        );
      },
    },
    {
      id: 'estado',
      header: 'Estado',
      width: '150px',
      render: c => {
        // El de pagos solo se pinta cuando dice algo: «al día» en cada fila
        // sería ruido, y lo que se busca aquí es a quién hay que llamar.
        const finanzas = finanzasPorCliente.get(c.id);
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <EstadoClientePill estado={c.estadoCrm} />
            {finanzas && finanzas !== 'al_dia' && <EstadoFinancieroPill estado={finanzas} />}
            {c.email && enRiesgo.has(c.email.toLowerCase()) && (
              <span className="font-sans text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-danger/12 text-danger" title="Dos revisiones seguidas sin responder, o satisfacción baja">
                Riesgo de abandono
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: 'acciones',
      header: '',
      width: '120px',
      align: 'right',
      // `stopPropagation` en cada botón: la fila entera navega a la ficha
      // (onRowClick), y sin esto archivar abriría además el detalle.
      render: c => {
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onArchivar(c); }}
              aria-label={c.archivado ? `Desarchivar a ${c.nombre}` : `Archivar a ${c.nombre}`}
              title={
                c.archivado
                  ? (tieneCuentaActiva(c) ? 'Desarchivar — recupera el acceso a la app' : 'Desarchivar')
                  : (tieneCuentaActiva(c) ? 'Archivar — desaparece de tus listas y pierde el acceso a la app' : 'Archivar — desaparece de tus listas')
              }
              className="w-7 h-7 rounded-control inline-flex items-center justify-center text-ink-2 hover:bg-hairline transition-colors"
            >
              <Icon name={c.archivado ? 'unarchive' : 'archive'} size="m" />
            </button>
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onEliminar(c); }}
              aria-label={`Borrar a ${c.nombre}`}
              title="Borrar para siempre"
              className="w-7 h-7 rounded-control inline-flex items-center justify-center text-danger hover:bg-hairline transition-colors"
            >
              <Icon name="delete" size="m" />
            </button>
            <Icon name="chevron_right" size="m" className="text-ink-3" />
          </div>
        );
      },
    },
  ];

  return (
    <>
    <div className="pantalla space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-sans font-bold text-title-m text-ink">Clientes</h1>
          <p className="font-sans text-caption uppercase tracking-widest text-ink-3 tabular-nums">
            {contadores.lead} leads · {contadores.llamada_agendada} llamadas · {contadores.activo} activos · {contadores.pausado} pausados · {contadores.baja} bajas
            {archivados.length > 0 && ` · ${archivados.length} archivados`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportarAbierto(true)}
            className="flex items-center gap-1 px-3 py-2 rounded-control bg-hairline text-ink font-sans font-bold text-caption hover:bg-strong transition-colors"
          >
            <Icon name="upload_file" size="s" />
            Importar
          </button>
          {/* 14-08 (tarea 13). Antes solo se podía invitar a un atleta desde
              el estado vacío de la tabla — invisible en cuanto el coach ya
              tenía un solo cliente. Botón propio, siempre a la vista, igual
              que Importar/Nuevo cliente. */}
          <button
            type="button"
            onClick={() => setInvitarAbierto(true)}
            className="flex items-center gap-1 px-3 py-2 rounded-control bg-hairline text-ink font-sans font-bold text-caption hover:bg-strong transition-colors"
          >
            <Icon name="person_add" size="s" />
            Invitar atleta
          </button>
          <Button variant="primary" size="s" icon="add" onClick={() => setModalAbierto(true)}>
            Nuevo cliente
          </Button>
        </div>
      </header>

      <InvitacionesPendientesPanel />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Icon name="search" size="s" className="absolute left-2 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
          <input
            type="search"
            value={busqueda}
            onChange={e => setParam('q', e.target.value)}
            placeholder="Buscar por nombre, email o DNI"
            aria-label="Buscar clientes"
            className="w-full pl-8 pr-2 py-2 rounded-control bg-field border border-control-line text-title-s text-ink placeholder:text-ink-3 focus:outline-none focus:border-accent/40"
          />
        </div>
        {/* Mismo desbordamiento que las pestañas de la ficha: los cinco filtros
            no caben de ancho y, sin contener el scroll aquí, se lo llevaba el
            documento entero. */}
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto hide-scrollbar" role="group" aria-label="Filtrar por estado">
          {FILTROS.map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setParam('estado', f.id === 'todos' ? '' : f.id)}
              aria-pressed={filtro === f.id}
              className={`shrink-0 px-3 py-2 rounded-control font-sans text-caption uppercase tracking-widest transition-colors ${
                filtro === f.id
                  ? 'bg-accent text-on-accent border border-accent-press'
                  : 'bg-field text-ink-2 border border-hairline hover:border-strong'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {vistaPorSuscripcion && !error ? (
        <ClientesActionList
          clientes={filas}
          servicios={servicios}
          suscripciones={suscripciones}
          coachEmail={coachEmail}
          cargando={isPending || cargandoSuscripciones}
        />
      ) : (
        <div className="bg-surface/80 backdrop-blur-sm border border-hairline rounded-surface overflow-hidden">
          <DataTable
            columnas={columnas}
            filas={filas}
            keyOf={c => c.id}
            cargando={isPending}
            error={Boolean(error)}
            onRowClick={c => navigate(`/crm/clientes/${c.id}`)}
            vacio={
              filtro === 'archivados' ? (
                <EmptyState
                  icon="inventory_2"
                  titulo="No has archivado a nadie"
                  descripcion="Lo que archives desde la lista o desde su ficha se guarda aquí, fuera de los contadores y sin acceso a la app, hasta que lo desarchives."
                />
              ) : clientes.length === 0 ? (
                <EmptyState
                  icon="group"
                  titulo="Aquí vivirá tu negocio"
                  descripcion="Invita a tu primer atleta con cuenta de app, o importa tu cartera desde una hoja de cálculo."
                  cta={{ label: 'Invitar atleta', onClick: () => setInvitarAbierto(true) }}
                  ctaSecundario={{ label: 'o crea un contacto sin cuenta', onClick: () => setModalAbierto(true) }}
                />
              ) : (
                <EmptyState
                  icon="search_off"
                  titulo="Ningún cliente coincide"
                  descripcion="Prueba con otro término o quita el filtro de estado."
                />
              )
            }
          />
        </div>
      )}

      {modalAbierto && <NuevoClienteModal onCerrar={() => setModalAbierto(false)} />}
      {invitarAbierto && <InvitarAtletaModal onCerrar={() => setInvitarAbierto(false)} />}
      {importarAbierto && (
        <Suspense fallback={null}>
          <ImportarClientes onCerrar={() => setImportarAbierto(false)} />
        </Suspense>
      )}
    </div>
    <ConfirmDialog />
    </>
  );
}
