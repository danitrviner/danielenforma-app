import React, { useMemo, useState } from 'react';
import { useToast } from '../../../hooks/useToast';
import { usePagosDe } from '../hooks/usePagos';
import { useCerrarServicio, useActualizarServicio } from '../hooks/useServicios';
import { useGuardarCliente } from '../hooks/useClienteMutations';
import { planDeCierre, ultimoDiaValido, sePuedeCerrar } from '../lib/abandono';
import { MOTIVOS } from '../lib/motivos';
import { formatEuros } from '../lib/dinero';
import { formatDia, hoyISO } from '../lib/fechas';
import { EscrituraEncolada } from '../../../db/crm';
import Modal, { Campo, inputClass, BotonPrimario, BotonSecundario } from './Modal';
import type { Cliente, CrmServicio, MotivoBaja } from '../types';

interface Props {
  cliente: Cliente;
  servicio: CrmServicio;
  onCerrar: () => void;
}

/* «Dejó el programa» (lib/abandono.ts). La hoja dice antes de confirmar qué va
   a pasar con el dinero: lo cobrado se queda y las cuotas sin cobrar se anulan,
   que es justo lo que no se puede deshacer con un toque.

   Si el contrato YA terminó, la misma hoja sirve para «no renueva»: pide el
   motivo y lo da por perdido, sin fecha que elegir y sin tocar ningún cobro
   (lo que quedara por cobrar de un contrato cumplido se sigue debiendo). */
export default function DejoElProgramaModal({ cliente, servicio, onCerrar }: Props) {
  const { showToast } = useToast();
  const hoy = hoyISO();
  const { data: pagos = [], isPending, isError } = usePagosDe(cliente);
  const cerrar = useCerrarServicio(cliente.id);
  const actualizar = useActualizarServicio(cliente.id);
  const terminado = !sePuedeCerrar(servicio, hoy);
  const finReal = servicio.fechaFin && servicio.fechaFin < hoy ? servicio.fechaFin : hoy;
  const guardarCliente = useGuardarCliente();

  const [fecha, setFecha] = useState(terminado ? finReal : hoy);
  const [motivo, setMotivo] = useState<MotivoBaja | ''>('');
  const [detalle, setDetalle] = useState('');
  const [darDeBaja, setDarDeBaja] = useState(cliente.estadoCrm !== 'baja');

  const plan = useMemo(() => planDeCierre(pagos.filter(p => p.servicioId === servicio.id)), [pagos, servicio.id]);
  const cuotas = plan.borrar.length + plan.recortar.length;
  const fechaOk = terminado || ultimoDiaValido(servicio, fecha, hoy);
  const faltaDetalle = motivo === 'otro' && detalle.trim().length === 0;
  const mutando = cerrar.isPending || actualizar.isPending || guardarCliente.isPending;
  // Sin los cobros leídos no se sabe qué se anula: no se deja confirmar a ciegas.
  const puedeGuardar = (terminado || (!isPending && !isError)) && fechaOk && Boolean(motivo) && !faltaDetalle && !mutando;
  const nombre = cliente.nombre.split(' ')[0];

  const confirmar = async () => {
    if (!motivo) return;
    try {
      if (terminado) {
        await actualizar.mutateAsync({ id: servicio.id, updates: {
          resultadoRenovacion: 'perdido', motivoNoRenovacion: motivo,
          motivoNoRenovacionDetalle: detalle.trim() || undefined,
        } });
      } else {
        await cerrar.mutateAsync({ servicio, fecha, motivo, detalle, plan });
      }
      if (darDeBaja) {
        await guardarCliente.mutateAsync({
          cliente,
          datos: { estadoCrm: 'baja', fechaBaja: fecha, motivoBaja: motivo, motivoBajaDetalle: detalle },
        });
      }
      showToast(`${terminado ? 'Marcado como perdido' : 'Servicio cerrado'}${darDeBaja ? ' y cliente de baja' : ''}`, 'success');
      onCerrar();
    } catch (err) {
      if (err instanceof EscrituraEncolada) {
        showToast('Guardado sin conexión. Se sincronizará solo.', 'info');
        onCerrar();
        return;
      }
      showToast(err instanceof Error ? err.message : 'No se ha podido cerrar el servicio', 'error');
    }
  };

  return (
    <Modal
      titulo={terminado ? `${nombre} no renueva` : `${nombre} dejó el programa`}
      onCerrar={onCerrar}
      footer={
        <>
          <BotonSecundario onClick={onCerrar}>Cancelar</BotonSecundario>
          <BotonPrimario onClick={confirmar} disabled={!puedeGuardar}>
            {mutando ? 'Guardando…' : 'Confirmar'}
          </BotonPrimario>
        </>
      }
    >
      <div className="space-y-3">
        {!terminado && (
          <Campo
            label="Último día"
            error={fecha && !fechaOk ? `Entre el ${formatDia(servicio.fechaInicio)} y hoy.` : undefined}
          >
            <input
              className={inputClass} type="date" value={fecha}
              min={servicio.fechaInicio} max={hoy}
              onChange={e => setFecha(e.target.value)}
            />
          </Campo>
        )}

        <div className="space-y-1">
          <span className="font-sans text-caption uppercase tracking-widest text-ink-2">Por qué</span>
          <div className="flex flex-wrap gap-2">
            {MOTIVOS.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMotivo(m.id)}
                aria-pressed={motivo === m.id}
                className={`rounded-control border px-3 py-2 font-sans text-caption font-bold transition-colors active:scale-[.97] ${
                  motivo === m.id
                    ? 'bg-accent text-on-accent border-accent-press'
                    : 'bg-raised text-ink-2 border-strong hover:text-ink'
                }`}
              >{m.label}</button>
            ))}
          </div>
        </div>

        {motivo === 'otro' && (
          <Campo label="Detalle" error={faltaDetalle ? 'Obligatorio cuando el motivo es «Otro».' : undefined}>
            <input className={inputClass} value={detalle} onChange={e => setDetalle(e.target.value)} placeholder="Dejó de asistir" />
          </Campo>
        )}

        <div className="rounded-surface bg-raised p-3 space-y-1 font-sans text-body-s text-ink">
          <p className="font-bold">Qué va a pasar</p>
          {terminado ? (
            <ul className="space-y-1 text-ink-2">
              <li>· «{servicio.nombre}» queda como «perdido», con su motivo.</li>
              <li>· Sus cobros no se tocan.</li>
            </ul>
          ) : isError ? (
            <p className="text-danger">No se han podido leer sus cobros. Cierra y vuelve a intentarlo.</p>
          ) : isPending ? (
            <p className="text-ink-3">Leyendo sus cobros…</p>
          ) : (
            <ul className="space-y-1 text-ink-2">
              <li>· «{servicio.nombre}» acaba el {fechaOk ? formatDia(fecha) : '—'} y queda como «perdido».</li>
              <li>· Se quedan los <span className="font-mono tabular-nums text-ink">{formatEuros(plan.cobradoCents)}</span> cobrados.</li>
              {cuotas > 0 ? (
                <li>
                  · Se {cuotas === 1 ? 'anula 1 cuota' : `anulan ${cuotas} cuotas`} sin cobrar
                  (<span className="font-mono tabular-nums text-ink">{formatEuros(plan.anuladoCents)}</span>): ya no saldrá como deudor.
                </li>
              ) : (
                <li>· No tiene cuotas sin cobrar.</li>
              )}
            </ul>
          )}
        </div>

        {cliente.estadoCrm !== 'baja' && (
          <label className="flex items-start gap-2 font-sans text-body-s text-ink cursor-pointer">
            <input type="checkbox" className="mt-1 accent-accent" checked={darDeBaja} onChange={e => setDarDeBaja(e.target.checked)} />
            <span>Pasar a {nombre} a «baja» con esa fecha y ese motivo</span>
          </label>
        )}
      </div>
    </Modal>
  );
}
