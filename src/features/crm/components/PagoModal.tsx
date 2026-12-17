import React, { useState } from 'react';
import { useToast } from '../../../hooks/useToast';
import { useCrearPago, useActualizarPago, usePagosDe } from '../hooks/usePagos';
import { cuotaQueCasa } from '../lib/cobroSuelto';
import { parseEurosACents, formatEuros, centsAInputEuros } from '../lib/dinero';
import { hoyISO, formatDia } from '../lib/fechas';
import { EscrituraEncolada } from '../../../db/crm';
import Modal, { Campo, inputClass, BotonPrimario, BotonSecundario } from './Modal';
import ClienteSelector from './ClienteSelector';
import type { Cliente, CrmPago, EstadoPago, TipoMovimiento } from '../types';

/* Sin esto, TODO pago registrado a mano nacía sin `tipo`, y el desglose de
 * «altas» frente a «renovaciones» salía en blanco — tanto que el panel escondía
 * la fila entera (auditoría §1.4). El cálculo siempre estuvo bien; lo que
 * faltaba era el dato. */
const TIPOS: { id: TipoMovimiento; label: string }[] = [
  { id: 'alta',       label: 'Alta' },
  { id: 'renovacion', label: 'Renovación' },
  { id: 'upsell',     label: 'Upsell' },
];

interface Props {
  cliente?: Cliente;
  pago?: CrmPago;
  /** Con `pago`: se abre ya en «Pagado» con fecha de hoy. Un toque y confirmar. */
  cobrar?: boolean;
  coachEmail: string;
  onCerrar: () => void;
}

// Crear (pago manual, no ligado a servicio ni suscripción) o editar un pago
// existente. `clientId` nunca se reasigna en modo edición — un pago pertenece
// a quien se creó, cambiar el dueño sería un cambio de propietario del dinero,
// no una corrección.
export default function PagoModal({ cliente, pago, cobrar, coachEmail, onCerrar }: Props) {
  const { showToast } = useToast();
  const crear = useCrearPago();
  const actualizar = useActualizarPago();
  const modoEdicion = Boolean(pago);

  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(cliente ?? null);
  const [concepto, setConcepto] = useState(pago?.concepto ?? '');
  const [importe, setImporte] = useState(pago ? centsAInputEuros(pago.importeCents) : '');
  const [fechaEmision, setFechaEmision] = useState(pago?.fechaEmision ?? hoyISO());
  const [estado, setEstado] = useState<EstadoPago>(cobrar ? 'pagado' : pago?.estado ?? 'pendiente');
  // Por defecto renovación: la mayoría de cobros sueltos son de clientes que ya
  // estaban. El alta suele entrar por «Nuevo servicio», que ya lo pregunta.
  const [tipo, setTipo] = useState<TipoMovimiento>(pago?.tipo ?? 'renovacion');
  const [fechaCobro, setFechaCobro] = useState(pago?.fechaCobro ?? hoyISO());

  const importeCents = parseEurosACents(importe);
  const importeInvalido = importe.trim().length > 0 && importeCents === null;
  const mutando = crear.isPending || actualizar.isPending;

  // Si ese cobro es una cuota que ya estaba apuntada, se marca la cuota en vez
  // de crear un pago nuevo: si no, cuenta dos veces (sigue debiendo y suma).
  const { data: pagosDelCliente = [] } = usePagosDe(modoEdicion ? undefined : clienteSeleccionado ?? undefined);
  const cuota = modoEdicion || estado !== 'pagado' ? null : cuotaQueCasa(pagosDelCliente, importeCents);
  const [usarCuota, setUsarCuota] = useState(true);
  const marcarCuota = Boolean(cuota) && usarCuota;

  // En modo edición no hace falta clienteSeleccionado: el cliente ya está
  // fijado por `pago.clientId` y no se reasigna (ver comentario de arriba);
  // el ClienteSelector ni se monta en ese modo, así que exigirlo aquí dejaría
  // el botón deshabilitado para siempre al editar.
  const puedeGuardar =
    (modoEdicion || Boolean(clienteSeleccionado)) && (marcarCuota || concepto.trim().length > 0) &&
    !importeInvalido && Boolean(fechaEmision) && !mutando;

  const guardar = async () => {
    try {
      if (modoEdicion && pago) {
        await actualizar.mutateAsync({
          id: pago.id,
          clientId: pago.clientId,
          updates: {
            concepto: concepto.trim(),
            importeCents: importeCents ?? 0,
            fechaEmision,
            estado,
            tipo,
            fechaCobro: estado === 'pagado' ? fechaCobro : undefined,
          },
        });
        showToast(cobrar && estado === 'pagado' ? 'Cobrado' : 'Pago actualizado', 'success');
      } else if (marcarCuota && cuota) {
        await actualizar.mutateAsync({
          id: cuota.id,
          clientId: clienteSeleccionado?.id ?? cuota.clientId,
          updates: { estado: 'pagado', fechaCobro },
        });
        showToast('Cuota marcada como cobrada', 'success');
      } else if (clienteSeleccionado) {
        await crear.mutateAsync({
          cliente: clienteSeleccionado,
          coachEmail,
          datos: {
            concepto: concepto.trim(),
            importeCents: importeCents ?? 0,
            estado,
            tipo,
            fechaEmision,
            fechaCobro: estado === 'pagado' ? fechaCobro : undefined,
          },
        });
        showToast('Pago registrado', 'success');
      }
      onCerrar();
    } catch (err) {
      if (err instanceof EscrituraEncolada) {
        showToast('Guardado sin conexión. Se sincronizará solo.', 'info');
        onCerrar();
        return;
      }
      showToast(err instanceof Error ? err.message : 'No se ha podido guardar el pago', 'error');
    }
  };

  return (
    <Modal
      titulo={modoEdicion ? `${cobrar ? 'Cobrar' : 'Editar pago'} · ${pago!.clientNombre}` : 'Registrar pago'}
      onCerrar={onCerrar}
      footer={
        <>
          <BotonSecundario onClick={onCerrar}>Cancelar</BotonSecundario>
          <BotonPrimario onClick={guardar} disabled={!puedeGuardar}>
            {mutando ? 'Guardando…' : cobrar ? 'Marcar cobrado' : modoEdicion ? 'Guardar cambios' : 'Registrar pago'}
          </BotonPrimario>
        </>
      }
    >
      <div className="space-y-3">
        {!modoEdicion && (
          <Campo label="Cliente *">
            <ClienteSelector value={clienteSeleccionado} onChange={setClienteSeleccionado} />
          </Campo>
        )}

        <Campo label="Concepto *">
          <input className={inputClass} value={concepto} onChange={e => setConcepto(e.target.value)} placeholder="Sesión suelta" />
        </Campo>

        <Campo label="Tipo" hint="Separa lo que entra por altas de lo que entra por renovaciones.">
          <div className="flex gap-2">
            {TIPOS.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTipo(t.id)}
                aria-pressed={tipo === t.id}
                className={`flex-1 rounded-control border px-3 py-2 font-sans text-caption font-bold transition-colors ${
                  tipo === t.id
                    ? 'bg-accent text-on-accent border-accent'
                    : 'bg-raised text-ink-2 border-hairline hover:text-ink'
                }`}
              >{t.label}</button>
            ))}
          </div>
        </Campo>

        <div className="grid grid-cols-2 gap-3">
          <Campo
            label="Importe"
            error={importeInvalido ? 'No entiendo ese importe.' : undefined}
            hint={!importeInvalido && importeCents ? formatEuros(importeCents) : 'En euros: 49,90'}
          >
            <input className={inputClass} value={importe} onChange={e => setImporte(e.target.value)} placeholder="49,90" inputMode="decimal" />
          </Campo>

          <Campo label="Fecha de emisión">
            <input className={inputClass} type="date" value={fechaEmision} onChange={e => setFechaEmision(e.target.value)} />
          </Campo>
        </div>

        <Campo label="Estado">
          <div className="flex gap-2">
            {(['pendiente', 'pagado'] as EstadoPago[]).map(e => (
              <button
                key={e}
                type="button"
                onClick={() => setEstado(e)}
                aria-pressed={estado === e}
                className={`flex-1 px-3 py-2 rounded-control font-mono text-caption uppercase tracking-widest transition-colors ${
                  estado === e
                    ? 'bg-accent text-on-accent border border-accent-press'
                    : 'bg-field text-ink-2 border border-hairline hover:border-strong'
                }`}
              >
                {e === 'pendiente' ? 'Pendiente' : 'Pagado'}
              </button>
            ))}
          </div>
        </Campo>

        {estado === 'pagado' && (
          <Campo label="Fecha de cobro">
            <input className={inputClass} type="date" value={fechaCobro} onChange={e => setFechaCobro(e.target.value)} />
          </Campo>
        )}

        {cuota && (
          <label className="flex items-start gap-2 rounded-control bg-warning/10 border border-warning/25 p-3 font-sans text-caption text-ink cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={usarCuota} onChange={e => setUsarCuota(e.target.checked)} />
            <span>
              Tiene pendiente «{cuota.concepto}»{cuota.numeroCuota && cuota.totalCuotas ? ` (cuota ${cuota.numeroCuota}/${cuota.totalCuotas})` : ''} del {formatDia(cuota.fechaEmision)}.
              Marcar esa cuota como cobrada en vez de crear un pago nuevo.
            </span>
          </label>
        )}
      </div>
    </Modal>
  );
}
