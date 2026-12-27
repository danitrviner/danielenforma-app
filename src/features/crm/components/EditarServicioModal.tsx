import React, { useEffect, useMemo, useState } from 'react';
import { useToast } from '../../../hooks/useToast';
import { usePagosDe } from '../hooks/usePagos';
import { useGuardarServicioConPlan } from '../hooks/useServicios';
import { EscrituraEncolada } from '../../../db/crm';
import { parseEurosACents, centsAInputEuros } from '../lib/dinero';
import { formatDia, hoyISO } from '../lib/fechas';
import { finIncoherente } from '../lib/renovaciones';
import { cambiosDelPlan, errorDelPlan, hayCambios, planActual, type LineaDeCobro } from '../lib/planDeCobros';
import Modal, { Campo, inputClass, BotonPrimario, BotonSecundario } from './Modal';
import CuotasEditor from './CuotasEditor';
import ErrorState from './ErrorState';
import { Skeleton } from '../../../components/ui';
import type { Cliente, CrmServicio } from '../types';

/* «Editar servicio» (Dani, 18-12-2026: «las renovaciones se tienen que poder
   modificar y fraccionar»). Una sola hoja: importe y fechas arriba, y debajo
   cada cuota con su importe y su día. Todo se guarda en un lote; lo ya cobrado
   no se toca (lib/planDeCobros.ts). */
export default function EditarServicioModal({ cliente, servicio, onCerrar }: {
  cliente: Cliente; servicio: CrmServicio; onCerrar: () => void;
}) {
  const { showToast } = useToast();
  const hoy = hoyISO();
  const pagos = usePagosDe(cliente);
  const guardarPlan = useGuardarServicioConPlan(cliente.id);

  const pagosDelServicio = useMemo(
    () => (pagos.data ?? []).filter(p => p.servicioId === servicio.id),
    [pagos.data, servicio.id],
  );
  const [importe, setImporte] = useState(centsAInputEuros(servicio.importeCents));
  const [fechaInicio, setFechaInicio] = useState(servicio.fechaInicio);
  const [fechaFin, setFechaFin] = useState(servicio.fechaFin ?? '');
  // El plan se carga UNA vez, cuando llegan los cobros: si se rehiciera a cada
  // refresco de la consulta se llevaría por delante lo que se está editando.
  const [lineas, setLineas] = useState<LineaDeCobro[] | null>(null);
  useEffect(() => {
    if (lineas === null && pagos.isSuccess) setLineas(planActual(pagosDelServicio));
  }, [lineas, pagos.isSuccess, pagosDelServicio]);

  const importeCents = parseEurosACents(importe);
  const importeInvalido = importeCents === null || importeCents < 0;
  const fechasInvertidas = Boolean(fechaFin) && fechaFin < fechaInicio;
  const finRaro = fechasInvertidas ? null : finIncoherente(fechaInicio, fechaFin || undefined, servicio.periodicidad);
  const errorPlan = lineas && !importeInvalido ? errorDelPlan(lineas, importeCents) : null;
  const puedeGuardar = lineas !== null && !importeInvalido && Boolean(fechaInicio) && !fechasInvertidas && !errorPlan && !guardarPlan.isPending;

  const guardar = async () => {
    if (!lineas || importeCents === null) return;
    try {
      const cambios = cambiosDelPlan(servicio, pagosDelServicio, lineas);
      const updates = {
        ...(importeCents !== servicio.importeCents ? { importeCents } : {}),
        ...(fechaInicio !== servicio.fechaInicio ? { fechaInicio } : {}),
        ...(fechaFin && fechaFin !== servicio.fechaFin ? { fechaFin } : {}),
      };
      if (Object.keys(updates).length === 0 && !hayCambios(cambios)) { onCerrar(); return; }
      await guardarPlan.mutateAsync({ servicio, updates, cambios });
      showToast('Servicio actualizado', 'success');
      onCerrar();
    } catch (err) {
      if (err instanceof EscrituraEncolada) {
        showToast('Guardado sin conexión. Se sincronizará solo.', 'info');
        onCerrar();
        return;
      }
      showToast(err instanceof Error ? err.message : 'No se ha podido guardar', 'error');
    }
  };

  return (
    <Modal
      titulo={`Editar «${servicio.nombre}»`}
      onCerrar={onCerrar}
      footer={
        <>
          <BotonSecundario onClick={onCerrar}>Cancelar</BotonSecundario>
          <BotonPrimario onClick={() => void guardar()} disabled={!puedeGuardar}>
            {guardarPlan.isPending ? 'Guardando…' : 'Guardar'}
          </BotonPrimario>
        </>
      }
    >
      <div className="space-y-4">
        <Campo label="Importe (€)" error={importeInvalido ? 'Importe no válido' : undefined}>
          <input className={inputClass} inputMode="decimal" value={importe} onChange={e => setImporte(e.target.value)} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Empieza">
            <input className={inputClass} type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)} />
          </Campo>
          <Campo
            label="Acaba"
            error={fechasInvertidas ? 'Acaba antes de empezar' : undefined}
            hint={finRaro ? `Por duración tocaría el ${formatDia(finRaro)}` : undefined}
          >
            <input className={inputClass} type="date" value={fechaFin} min={fechaInicio} onChange={e => setFechaFin(e.target.value)} />
          </Campo>
        </div>

        {pagos.isError ? (
          <ErrorState />
        ) : lineas === null ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <CuotasEditor
            lineas={lineas} onChange={setLineas} importeCents={importeCents ?? 0}
            hoy={hoy} primeraPorDefecto={fechaInicio > hoy ? fechaInicio : hoy}
          />
        )}
        {errorPlan && <p className="font-sans text-caption text-danger">{errorPlan}</p>}
      </div>
    </Modal>
  );
}
