import React, { useMemo, useState } from 'react';
import { useServiciosDe } from '../hooks/useServicios';
import { usePagosDe } from '../hooks/usePagos';
import { contratosVivos, cobrosSueltosPendientes, type Contrato, type Cuota } from '../lib/contrato';
import { formatEuros } from '../lib/dinero';
import { formatDia, hoyISO, tiempoRelativo } from '../lib/fechas';
import { Badge, Button, Skeleton } from '../../../components/ui';
import ErrorState from './ErrorState';
import NuevoServicioModal from './NuevoServicioModal';
import DejoElProgramaModal from './DejoElProgramaModal';
import EditarServicioModal from './EditarServicioModal';
import PagoModal from './PagoModal';
import type { Cliente, CrmPago, CrmServicio } from '../types';

/* Lo de arriba de la ficha de una sola página: cada contrato vivo con sus
   cuotas y sus botones. Lo que antes pedía ir a Servicios, a Renovaciones y a
   Pagos se hace aquí. El cálculo está en lib/contrato.ts. */

const CUOTA: Record<Cuota['estado'], string> = {
  cobrada:   'bg-success/12 text-success',
  vencida:   'bg-danger/12 text-danger ring-1 ring-danger/50',
  pendiente: 'bg-raised text-ink-2',
};

function diaCorto(iso: string): string {
  return formatDia(iso).replace(/\s\d{4}$/, '');
}

function Tarjeta({ c, hoy, onCobrar, onEditar, onRenovar, onCerrar, onEditarServicio }: {
  c: Contrato; hoy: string;
  onCobrar: (p: CrmPago) => void; onEditar: (p: CrmPago) => void;
  onRenovar: (s: CrmServicio) => void; onCerrar: (s: CrmServicio) => void;
  onEditarServicio: (s: CrmServicio) => void;
  key?: React.Key;
}) {
  const s = c.servicio;
  const acabado = Boolean(s.fechaFin && s.fechaFin < hoy);
  return (
    <section className="bg-surface border border-hairline rounded-surface p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-sans text-title-s font-semibold text-ink truncate">{s.nombre}</h2>
          <p className="font-mono text-body-s text-ink-3 tabular-nums">
            {formatEuros(s.importeCents)} · {formatDia(s.fechaInicio)}{s.fechaFin ? ` → ${formatDia(s.fechaFin)}` : ''}
          </p>
        </div>
        {c.tocaDecidir
          ? <Badge tone="warning" className="shrink-0">{acabado ? 'Terminado' : `Acaba ${tiempoRelativo(s.fechaFin)}`}</Badge>
          : <Badge tone="neutral" className="shrink-0">En curso</Badge>}
      </div>

      <div className="space-y-1">
        <div className="h-1.5 bg-track rounded-full overflow-hidden">
          <div className="h-full bg-success rounded-full transition-[width] duration-(--duration-bar)" style={{ width: `${c.pct}%` }} />
        </div>
        <p className="font-mono text-caption text-ink-3 tabular-nums">
          Cobrado {formatEuros(c.cobradoCents)} de {formatEuros(s.importeCents)}
        </p>
      </div>

      {c.cuotas.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {c.cuotas.map(q => (
            <button
              key={q.pago.id}
              type="button"
              onClick={() => (q.estado === 'cobrada' ? onEditar(q.pago) : onCobrar(q.pago))}
              aria-label={`${q.etiqueta ? `Cuota ${q.etiqueta}` : q.pago.concepto}, ${formatEuros(q.pago.importeCents)}, ${q.estado}`}
              className={`rounded-control px-1 py-2 text-center active:scale-[.97] transition-transform ${CUOTA[q.estado]}`}
            >
              <span className="block font-mono text-body-s font-bold tabular-nums">{q.etiqueta || formatEuros(q.pago.importeCents)}</span>
              <span className="block font-mono text-caption tabular-nums opacity-80">
                {diaCorto(q.pago.fechaEmision)}{q.estado === 'cobrada' ? ' ✓' : ''}
              </span>
            </button>
          ))}
        </div>
      )}

      {c.sinApuntarCents > 0 && (
        <p className="font-sans text-caption text-warning">
          {c.cuotas.length === 0
            ? 'No tiene ningún cobro apuntado.'
            : `Faltan ${formatEuros(c.sinApuntarCents)} por apuntar: no hay cuota para esa parte.`}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {c.siguiente && (
          <Button variant="primary" size="s" onClick={() => onCobrar(c.siguiente!.pago)}>
            Cobrar {c.siguiente.etiqueta ? `cuota ${c.siguiente.etiqueta.split('/')[0]}` : formatEuros(c.siguiente.faltaCents)}
          </Button>
        )}
        {/* Solo cuando toca decidir. Ofrecerlo siempre era la trampa del doble
            toque: Javier Muñoz acabó con la renovación de su renovación, creada
            seis segundos después (17-12-2026). Quien renueve con meses de
            antelación tiene «Otro servicio». */}
        {c.tocaDecidir && (
          <Button variant={c.siguiente ? 'secondary' : 'primary'} size="s" onClick={() => onRenovar(s)}>
            Renovar
          </Button>
        )}
        <Button variant="secondary" size="s" onClick={() => onEditarServicio(s)}>Editar</Button>
        <Button variant="danger" size="s" onClick={() => onCerrar(s)}>
          {c.sePuedeCerrar ? 'Dejó el programa' : 'No renueva'}
        </Button>
      </div>
    </section>
  );
}

export default function ContratosDelCliente({ cliente, coachEmail }: { cliente: Cliente; coachEmail: string }) {
  const hoy = hoyISO();
  const servicios = useServiciosDe(cliente);
  const pagos = usePagosDe(cliente);
  const [nuevo, setNuevo] = useState(false);
  const [renovando, setRenovando] = useState<CrmServicio | null>(null);
  const [cerrando, setCerrando] = useState<CrmServicio | null>(null);
  const [editando, setEditando] = useState<CrmServicio | null>(null);
  const [pago, setPago] = useState<{ pago: CrmPago; cobrar: boolean } | null>(null);

  const vivos = useMemo(
    () => contratosVivos(servicios.data ?? [], pagos.data ?? [], hoy),
    [servicios.data, pagos.data, hoy],
  );
  const sueltos = useMemo(
    () => cobrosSueltosPendientes(pagos.data ?? [], vivos, hoy),
    [pagos.data, vivos, hoy],
  );

  if (servicios.isPending || pagos.isPending) return <Skeleton className="h-44 w-full" />;
  // Con media lectura la tarjeta diría «no tiene cobros»: mejor el error.
  if (servicios.isError || pagos.isError) {
    return <div className="bg-surface border border-hairline rounded-surface"><ErrorState /></div>;
  }

  return (
    <div className="space-y-3">
      {vivos.map(c => (
        <Tarjeta
          key={c.servicio.id} c={c} hoy={hoy}
          onCobrar={p => setPago({ pago: p, cobrar: true })}
          onEditar={p => setPago({ pago: p, cobrar: false })}
          onRenovar={setRenovando}
          onCerrar={setCerrando}
          onEditarServicio={setEditando}
        />
      ))}

      {vivos.length === 0 && (
        <section className="bg-surface border border-hairline rounded-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-title-s font-semibold text-ink">Sin servicio en curso</h2>
            <p className="font-sans text-body-s text-ink-3">
              {(servicios.data ?? []).length > 0 ? 'Los anteriores están más abajo.' : 'Aún no ha contratado nada.'}
            </p>
          </div>
          <Button variant="primary" size="s" icon="add" onClick={() => setNuevo(true)}>Nuevo servicio</Button>
        </section>
      )}

      {sueltos.length > 0 && (
        <section className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
          <h2 className="px-4 pt-3 pb-2 font-mono text-caption uppercase tracking-widest text-ink-3">Otros cobros pendientes</h2>
          {sueltos.map(q => (
            <div key={q.pago.id} className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="font-sans text-body-s text-ink truncate">{q.pago.concepto}</p>
                <p className={`font-mono text-caption tabular-nums ${q.estado === 'vencida' ? 'text-danger' : 'text-ink-3'}`}>
                  {formatEuros(q.faltaCents)} · {formatDia(q.pago.fechaEmision)}
                </p>
              </div>
              <Button variant="secondary" size="s" onClick={() => setPago({ pago: q.pago, cobrar: true })}>Cobrar</Button>
            </div>
          ))}
        </section>
      )}

      {vivos.length > 0 && (
        <Button variant="ghost" size="s" icon="add" onClick={() => setNuevo(true)}>Otro servicio</Button>
      )}

      {nuevo && <NuevoServicioModal cliente={cliente} coachEmail={coachEmail} onCerrar={() => setNuevo(false)} />}
      {renovando && (
        <NuevoServicioModal cliente={cliente} coachEmail={coachEmail} renovacionDe={renovando} onCerrar={() => setRenovando(null)} />
      )}
      {editando && <EditarServicioModal cliente={cliente} servicio={editando} onCerrar={() => setEditando(null)} />}
      {cerrando && <DejoElProgramaModal cliente={cliente} servicio={cerrando} onCerrar={() => setCerrando(null)} />}
      {pago && (
        <PagoModal pago={pago.pago} cobrar={pago.cobrar} coachEmail={coachEmail} onCerrar={() => setPago(null)} />
      )}
    </div>
  );
}
