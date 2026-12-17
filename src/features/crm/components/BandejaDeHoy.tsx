import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../../components/ui';
import type { BadgeTone } from '../../../components/ui/Badge';
import { formatEuros } from '../lib/dinero';
import { formatDia } from '../lib/fechas';
import type { Aviso, Bandeja, ClaseDeAviso } from '../lib/bandeja';
import MetricCard from './MetricCard';

const CLASE: Record<ClaseDeAviso, { etiqueta: string; tone: BadgeTone; accion: string; tab?: string }> = {
  debe:         { etiqueta: 'Debe',         tone: 'danger',  accion: 'Cobrar' },
  duplicado:    { etiqueta: '¿Duplicado?',  tone: 'warning', accion: 'Revisar', tab: 'servicios' },
  sin_pago:     { etiqueta: 'Sin pago',     tone: 'warning', accion: 'Apuntar' },
  decidir:      { etiqueta: 'Decidir',      tone: 'neutral', accion: 'Renovar' },
  sin_servicio: { etiqueta: 'Sin servicio', tone: 'neutral', accion: 'Crear' },
};

const MAX_FILAS = 8;

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

function lineaDe(a: Aviso): string {
  switch (a.clase) {
    case 'debe':
      return [a.cuota ? `Cuota ${a.cuota}` : a.detalle, formatEuros(a.importeCents ?? 0),
        a.dias === 1 ? 'desde ayer' : `hace ${a.dias} días`].filter(Boolean).join(' · ');
    case 'duplicado':
      return `Dos «${a.detalle}» a la vez${a.fechaInicio ? ` · ${formatDia(a.fechaInicio)}${a.fechaFin ? ` → ${formatDia(a.fechaFin)}` : ''}` : ''}`;
    case 'sin_pago':
      return `«${a.detalle}» de ${formatEuros(a.importeCents ?? 0)} sin ningún cobro apuntado`;
    case 'decidir': {
      const d = a.dias ?? 0;
      const cuando = d === 0 ? 'Termina hoy' : d > 0 ? `Termina en ${plural(d, 'día', 'días')}` : `Terminó hace ${plural(-d, 'día', 'días')}`;
      return `${cuando} · sin renovar ni baja`;
    }
    case 'sin_servicio':
      return 'Cliente activo sin ningún servicio';
  }
}

/* «Qué hacer hoy» (lib/bandeja.ts). Cada fila lleva a la ficha del cliente, que
   tiene arriba el contrato con sus botones: aquí no se escribe nada, así un
   toque de más no cambia un cobro. Solo el duplicado abre además la lista de
   servicios, que es donde se ve cuál sobra. */
export default function BandejaDeHoy({ bandeja }: { bandeja: Bandeja }) {
  const navigate = useNavigate();
  const [todo, setTodo] = useState(false);
  const { avisos } = bandeja;
  const visibles = todo ? avisos : avisos.slice(0, MAX_FILAS);

  const abrir = (a: Aviso) => navigate(
    a.clienteId
      ? `/crm/clientes/${a.clienteId}${CLASE[a.clase].tab ? `?tab=${CLASE[a.clase].tab}` : ''}`
      : '/crm/pagos?estado=pendiente',
  );

  return (
    <section className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <MetricCard
          icon="warning" label="Te deben"
          value={formatEuros(bandeja.debenCents)}
          sub={bandeja.deudores === 0 ? 'Nadie con cuotas vencidas'
            : `${plural(bandeja.deudores, 'cliente', 'clientes')} · el más viejo ${plural(bandeja.masViejoDias, 'día', 'días')}`}
          accent={bandeja.debenCents > 0 ? 'var(--color-danger)' : 'var(--color-success)'}
          onClick={() => navigate('/crm/pagos?estado=pendiente')}
        />
        <MetricCard
          icon="schedule" label="Vence en 30 días"
          value={formatEuros(bandeja.venceCents)}
          sub={`${plural(bandeja.cuotasQueVencen, 'cuota', 'cuotas')} · ${plural(bandeja.renovacionesQueVencen, 'renovación', 'renovaciones')}`}
          onClick={() => navigate('/crm/pagos?estado=pendiente')}
        />
      </div>

      <h2 className="font-mono text-caption uppercase tracking-widest text-ink-3 pt-1">
        Qué hacer hoy{avisos.length > 0 ? ` · ${avisos.length}` : ''}
      </h2>
      {avisos.length === 0 ? (
        <p className="bg-surface border border-hairline rounded-surface p-3 font-sans text-body-s text-success">
          Todo en orden: nadie debe y no hay nada que revisar.
        </p>
      ) : (
        <div className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
          {visibles.map(a => (
            <button
              key={a.clave}
              type="button"
              onClick={() => abrir(a)}
              className="fila-pulsable w-full text-left flex items-center gap-2 p-3"
            >
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="font-sans text-body-s font-semibold text-ink truncate">{a.nombre}</span>
                  <Badge tone={CLASE[a.clase].tone}>{CLASE[a.clase].etiqueta}</Badge>
                </span>
                <span className="block font-sans text-caption text-ink-3">{lineaDe(a)}</span>
              </span>
              <span className="shrink-0 rounded-control border border-accent-line px-2.5 py-1.5 font-sans text-caption font-bold text-accent-ink">
                {CLASE[a.clase].accion}
              </span>
            </button>
          ))}
          {avisos.length > MAX_FILAS && (
            <button
              type="button"
              onClick={() => setTodo(v => !v)}
              className="w-full p-3 font-sans text-caption font-bold text-accent-ink"
            >
              {todo ? 'Ver menos' : `Ver los ${avisos.length}`}
            </button>
          )}
        </div>
      )}
      {bandeja.alDia > 0 && (
        <p className="font-sans text-caption text-success">
          ✓ {plural(bandeja.alDia, 'cliente al día', 'clientes al día')}
        </p>
      )}
    </section>
  );
}
