import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useClientes } from '../hooks/useClientes';
import { usePagos } from '../hooks/usePagos';
import { useServicios } from '../hooks/useServicios';
import { useReuniones } from '../hooks/useReuniones';
import { bandejaDeHoy } from '../lib/bandeja';
import { hoyISO, tiempoRelativo } from '../lib/fechas';
import BandejaDeHoy from '../components/BandejaDeHoy';
import ErrorState from '../components/ErrorState';
import Skeleton from '../../../components/ui/Skeleton';

const MAX_REUNIONES = 6;

/* «Hoy»: lo que hay que hacer, y nada más. Las cifras del negocio se fueron a
   «Números» (NumerosScreen): antes compartían pantalla y había que bajar
   quince tarjetas para saber quién debía (Dani, 17-12-2026). */
export default function DashboardScreen() {
  const navigate = useNavigate();
  const { clientes, isPending: cargandoClientes, error: errorClientes } = useClientes();
  const { data: pagos = [], isPending: cargandoPagos, isError: errorPagos } = usePagos();
  const { data: servicios = [], isPending: cargandoServicios, isError: errorServicios } = useServicios();
  const { data: reuniones = [] } = useReuniones();

  const hoy = hoyISO();
  const error = Boolean(errorClientes) || errorPagos || errorServicios;
  const cargando = cargandoClientes || cargandoPagos || cargandoServicios;
  const bandeja = useMemo(
    () => bandejaDeHoy(clientes, servicios, pagos, hoy),
    [clientes, servicios, pagos, hoy],
  );
  const proximas = useMemo(
    () => reuniones.filter(r => !r.realizada).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, MAX_REUNIONES),
    [reuniones],
  );

  return (
    <div className="pantalla space-y-4">
      <header>
        <h1 className="font-sans font-bold text-title-m text-ink">Hoy</h1>
      </header>

      {/* Con una lectura a medias la bandeja mentiría («nadie debe»): o se
          tiene todo, o se dice que no se ha podido leer. */}
      {error ? (
        <div className="bg-surface border border-hairline rounded-surface"><ErrorState /></div>
      ) : cargando ? (
        <Skeleton className="h-[180px] w-full" />
      ) : (
        <BandejaDeHoy bandeja={bandeja} />
      )}

      {/* Solo si hay alguna: una lista vacía fija era ruido (0 reuniones a 17-12). */}
      {proximas.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-mono text-caption uppercase tracking-widest text-ink-3">Próximas reuniones</h2>
          <div className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
            {proximas.map(r => (
              <button
                key={r.id}
                type="button"
                onClick={() => navigate('/crm/reuniones')}
                className="fila-pulsable w-full flex items-center justify-between gap-2 p-3 text-left"
              >
                <span className="font-sans text-body-s text-ink truncate">{r.clientNombre}</span>
                <span className="font-mono text-caption text-ink-3 shrink-0 tabular-nums">{tiempoRelativo(r.fecha)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
