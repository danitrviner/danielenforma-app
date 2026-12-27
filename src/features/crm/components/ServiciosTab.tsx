import React, { useMemo, useState } from 'react';
import { useToast } from '../../../hooks/useToast';
import { useServiciosDe, useArchivarServicio, servicioActual } from '../hooks/useServicios';
import { formatEuros, sumaCents } from '../lib/dinero';
import { formatDia, tiempoRelativo, hoyISO } from '../lib/fechas';
import DataTable, { Columna } from './DataTable';
import EmptyState from './EmptyState';
import MetricCard from './MetricCard';
import NuevoServicioModal from './NuevoServicioModal';
import DejoElProgramaModal from './DejoElProgramaModal';
import EditarServicioModal from './EditarServicioModal';
import { sePuedeCerrar } from '../lib/abandono';
import type { Cliente, CrmServicio } from '../types';
import { Button, Icon } from '../../../components/ui';

import { useConfirm } from '../../../hooks/useConfirm';
/** `sinResumen`: dentro de la ficha de una página las tres cifras de arriba ya
 *  las da la tarjeta del contrato; aquí serían repetirlas. */
export default function ServiciosTab({ cliente, coachEmail, sinResumen }: { cliente: Cliente; coachEmail: string; sinResumen?: boolean }) {
  const { showToast } = useToast();
  const { confirm, ConfirmDialog } = useConfirm();
  const { data: servicios = [], isPending, isError } = useServiciosDe(cliente);
  const archivar = useArchivarServicio(cliente.id);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [verArchivados, setVerArchivados] = useState(false);
  const [aCerrar, setACerrar] = useState<CrmServicio | null>(null);
  const [editando, setEditando] = useState<CrmServicio | null>(null);

  const hoy = hoyISO();

  const visibles = useMemo(
    () => servicios
      .filter(s => verArchivados || !s.archivado)
      .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio)),
    [servicios, verArchivados]
  );

  const actual = servicioActual(servicios, hoy);
  const activos = servicios.filter(s => !s.archivado && (!s.fechaFin || s.fechaFin >= hoy));

  const onArchivar = async (s: CrmServicio) => {
    const accion = s.archivado ? 'desarchivar' : 'archivar';
    if (!s.archivado && !await confirm(`¿Archivar «${s.nombre}»? No se borra: seguirá contando en el historial y en lo facturado.`)) return;
    try {
      await archivar.mutateAsync({ id: s.id, archivar: !s.archivado });
      showToast(s.archivado ? 'Servicio recuperado' : 'Servicio archivado', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `No se ha podido ${accion} el servicio`, 'error');
    }
  };

  const columnas: Columna<CrmServicio>[] = [
    {
      id: 'nombre',
      header: 'Servicio',
      render: s => (
        <div className="min-w-0">
          <p className={`font-bold truncate ${s.archivado ? 'text-ink-3 line-through' : ''}`}>{s.nombre}</p>
          {s.descripcion && <p className="font-sans text-caption text-ink-3 truncate">{s.descripcion}</p>}
          {sePuedeCerrar(s, hoy) && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); setACerrar(s); }}
              className="mt-1 font-sans text-caption font-bold text-danger underline underline-offset-2"
            >Dejó el programa</button>
          )}
        </div>
      ),
    },
    {
      id: 'importe',
      header: 'Importe',
      width: '120px',
      align: 'right',
      render: s => (
        <div>
          <p className="font-bold">{formatEuros(s.importeCents)}</p>
          <p className="font-mono text-caption text-ink-3">{s.periodicidad}</p>
        </div>
      ),
    },
    {
      id: 'periodo',
      header: 'Periodo',
      width: '170px',
      render: s => (
        <div>
          <p className="tabular-nums">{formatDia(s.fechaInicio)}{s.fechaFin ? ` → ${formatDia(s.fechaFin)}` : ''}</p>
          <p className="font-mono text-caption text-ink-3">
            {s.fechaFin
              ? (s.fechaFin < hoy ? 'finalizado' : `acaba ${tiempoRelativo(s.fechaFin)}`)
              : 'sin fecha de fin'}
          </p>
        </div>
      ),
    },
    {
      id: 'acciones',
      header: '',
      width: '80px',
      align: 'right',
      render: s => (
        <span className="inline-flex items-center gap-1">
        {!s.archivado && (
          <button
            type="button"
            onClick={() => setEditando(s)}
            aria-label="Editar servicio"
            title="Editar"
            className="w-7 h-7 rounded-control inline-flex items-center justify-center text-ink-2 hover:bg-hairline transition-colors"
          >
            <Icon name="edit" size="m" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onArchivar(s)}
          aria-label={s.archivado ? 'Recuperar servicio' : 'Archivar servicio'}
          title={s.archivado ? 'Recuperar' : 'Archivar'}
          className="w-7 h-7 rounded-control inline-flex items-center justify-center text-ink-2 hover:bg-hairline transition-colors"
        >
          <Icon name={s.archivado ? 'unarchive' : 'archive'} size="m" />
        </button>
        </span>
      ),
    },
  ];

  return (
    <>
    <div className="space-y-3">
      {!sinResumen && <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
        <MetricCard icon="sell" label="Servicio actual" value={actual ? formatEuros(actual.importeCents) : '—'} sub={actual?.nombre ?? 'ninguno vigente'} />
        <MetricCard icon="layers" label="Activos" value={activos.length} sub={`${servicios.length} en total`} />
        <MetricCard icon="euro" label="Contratado" value={formatEuros(sumaCents(servicios))} sub="suma histórica" />
      </div>}

      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-ink-2 cursor-pointer">
          <input
            type="checkbox"
            checked={verArchivados}
            onChange={e => setVerArchivados(e.target.checked)}
            className="accent-accent"
          />
          Ver archivados
        </label>
        <Button variant="primary" size="s" icon="add" onClick={() => setModalAbierto(true)}>
          Nuevo servicio
        </Button>
      </div>

      <div className="bg-surface/80 backdrop-blur-sm border border-hairline rounded-surface overflow-hidden">
        <DataTable
          columnas={columnas}
          filas={visibles}
          keyOf={s => s.id}
          cargando={isPending}
          error={isError}
          vacio={
            <EmptyState
              icon="sell"
              titulo="Aún no hay servicios"
              descripcion="Al dar de alta un servicio con importe, se genera su cobro pendiente automáticamente."
              cta={{ label: 'Nuevo servicio', onClick: () => setModalAbierto(true) }}
            />
          }
        />
      </div>

      {modalAbierto && (
        <NuevoServicioModal
          cliente={cliente}
          coachEmail={coachEmail}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
      {editando && <EditarServicioModal cliente={cliente} servicio={editando} onCerrar={() => setEditando(null)} />}
      {aCerrar && (
        <DejoElProgramaModal cliente={cliente} servicio={aCerrar} onCerrar={() => setACerrar(null)} />
      )}
    </div>
    <ConfirmDialog />
    </>
  );
}
