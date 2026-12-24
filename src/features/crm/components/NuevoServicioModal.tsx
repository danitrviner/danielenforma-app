import React, { useState } from 'react';
import { useToast } from '../../../hooks/useToast';
import { useCrearServicio, useServiciosDe, useActualizarServicio } from '../hooks/useServicios';
import { parseEurosACents, formatEuros, repartirEnCuotas, centsAInputEuros } from '../lib/dinero';
import { hoyISO, sumarMeses, mesesDePeriodicidad, formatDia } from '../lib/fechas';
import { EscrituraEncolada } from '../../../db/crm';
import Modal, { Campo, inputClass, BotonPrimario, BotonSecundario } from './Modal';
import { CATALOGO_SERVICIOS, clasificarNombre, entradaDelCatalogo } from '../lib/catalogoServicios';
import { servicioQueSolapa, finIncoherente } from '../lib/renovaciones';
import { planNuevo, errorDelPlan, type LineaDeCobro } from '../lib/planDeCobros';
import CuotasEditor from './CuotasEditor';
import type { Cliente, CrmServicio, Periodicidad, TipoDeServicio, TipoServicio } from '../types';

// Qué clase de venta es un servicio. Es lo que permite separar «facturación de
// altas» de «facturación de renovaciones», y de ahí salen el LTV por servicio y
// la tasa de renovación (docs/crm-modelo-v2.md).
const TIPOS: { id: TipoServicio; label: string }[] = [
  { id: 'alta',       label: 'Alta' },
  { id: 'renovacion', label: 'Renovación' },
  { id: 'upsell',     label: 'Upsell' },
];

const PERIODICIDADES: { id: Periodicidad; label: string }[] = [
  { id: 'mensual',     label: 'Mensual' },
  { id: 'trimestral',  label: 'Trimestral' },
  { id: 'semestral',   label: 'Semestral' },
  { id: 'anual',       label: 'Anual' },
  { id: 'unico',       label: 'Pago único' },
];

/* Con `renovacionDe` el modal sirve para RENOVAR ese servicio: viene relleno
   con el mismo contrato empezando donde acaba el viejo, cobrado hoy, y al
   guardar marca el viejo como renovado en el mismo lote. Antes «renovado» solo
   ponía la etiqueta y el cash no se enteraba (Gonzalo, 12-10-2026). */
function inicioDeRenovacion(s: CrmServicio | undefined): string {
  return s?.fechaFin ?? hoyISO();
}

function tipoServicioDe(s: CrmServicio | undefined): TipoDeServicio | null {
  if (!s) return null;
  if (s.tipoServicio) return s.tipoServicio;
  const c = clasificarNombre(s.nombre);
  return c.confianza === 'segura' ? c.tipo : null;
}

function finDeRenovacion(s: CrmServicio | undefined): string {
  if (!s) return '';
  const meses = mesesDePeriodicidad(s.periodicidad);
  return meses == null ? '' : sumarMeses(inicioDeRenovacion(s), meses);
}

export default function NuevoServicioModal({ cliente, coachEmail, onCerrar, renovacionDe }: {
  cliente: Cliente; coachEmail: string; onCerrar: () => void; renovacionDe?: CrmServicio;
}) {
  const { showToast } = useToast();
  const crear = useCrearServicio();
  const actualizar = useActualizarServicio(cliente.id);

  const { data: yaTiene = [] } = useServiciosDe(cliente);

  // Qué servicio es (R-01): catálogo cerrado. El nombre sale del tipo; solo en
  // «Otro» lo escribe el coach. Al renovar se hereda del servicio viejo.
  const [tipoServicio, setTipoServicio] = useState<TipoDeServicio | null>(tipoServicioDe(renovacionDe));
  const [nombrePropio, setNombrePropio] = useState(renovacionDe?.nombre ?? '');
  const entrada = tipoServicio ? entradaDelCatalogo(tipoServicio) : null;
  const nombre = entrada?.nombre ?? nombrePropio;
  const [importe, setImporte] = useState(renovacionDe ? centsAInputEuros(renovacionDe.importeCents) : '');
  const [periodicidad, setPeriodicidad] = useState<Periodicidad>(renovacionDe?.periodicidad ?? 'mensual');
  const [fechaInicio, setFechaInicio] = useState(renovacionDe ? inicioDeRenovacion(renovacionDe) : hoyISO());
  const [fechaFin, setFechaFin] = useState(finDeRenovacion(renovacionDe));
  // Mientras el coach no toque el fin, sigue al tipo y al inicio.
  const [finTocado, setFinTocado] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  const [generarPago, setGenerarPago] = useState(true);
  const [cuotas, setCuotas] = useState(1);
  // Cadena vacía = «sigue al inicio». Así, mover el inicio arrastra el primer
  // cobro con él mientras el coach no lo fije a mano a otra fecha. Una
  // renovación se suele cobrar ANTES de que empiece el contrato nuevo, así que
  // ahí arranca en hoy y cobrada.
  const [primerCobro, setPrimerCobro] = useState(renovacionDe ? hoyISO() : '');
  const [yaCobrado, setYaCobrado] = useState(Boolean(renovacionDe));
  /* Qué clase de venta es. Se sugiere —el primer servicio de un cliente es su
     alta— pero se pregunta igual: distinguir una renovación de un upsell es
     una decisión de negocio, no algo que la app pueda deducir, y de esto
     dependen el LTV por servicio y la tasa de renovación. */
  const sugerido: TipoServicio = yaTiene.filter(s => !s.archivado).length === 0 ? 'alta' : 'renovacion';
  const [tipo, setTipo] = useState<TipoServicio | null>(renovacionDe ? 'renovacion' : null);
  const tipoElegido = tipo ?? sugerido;
  const fechaPrimerCobro = primerCobro || fechaInicio;
  // Cuántas cuotas quedarían cobradas al marcar «ya cobrado»: las que ya han
  // vencido. Se dice el número para que el coach no tenga que deducirlo.
  const importeCents = parseEurosACents(importe);
  /* Cuotas a medida (Dani, 18-12-2026: fraccionar con sus fechas). `null` es el
     reparto de siempre: N iguales, una al mes. Al abrir «Ajustar cada cuota» el
     plan pasa a ser estas filas y deja de seguir a los dos campos de arriba. */
  const [aMedida, setAMedida] = useState<LineaDeCobro[] | null>(null);
  const numCuotas = aMedida ? aMedida.length : cuotas;
  const cuotasVencidas = (() => {
    const hoy = hoyISO();
    if (aMedida) return aMedida.filter(l => l.fecha && l.fecha <= hoy).length;
    let n = 0;
    // Desde la primera, como `createCrmServicioConPago` (sin arrastrar fin de mes).
    for (let i = 0; i < cuotas; i++) if (sumarMeses(fechaPrimerCobro, i) <= hoy) n++;
    return n;
  })();
  const errorPlan = generarPago && aMedida ? errorDelPlan(aMedida, importeCents ?? 0) : null;
  const importeInvalido = importe.trim().length > 0 && importeCents === null;
  const fechasInvertidas = Boolean(fechaFin) && fechaFin < fechaInicio;

  // Sugerencia de fecha de fin a partir de la periodicidad — se rellena al
  // vuelo pero se puede sobrescribir. Evita el error típico de dejar el fin en
  // blanco y que el servicio no caduque nunca.
  const sugerirFin = () => {
    const meses = mesesDePeriodicidad(periodicidad);
    if (meses == null) return;
    setFechaFin(sumarMeses(fechaInicio, meses));
  };

  /* Otro contrato del mismo servicio ya cubre estas fechas: casi siempre es un
     duplicado (Israel Cabrera, dos renovaciones iguales, 12-2026). No se
     prohíbe —puede ser a propósito— pero hay que confirmarlo. El que se está
     renovando no cuenta: empieza donde acaba él. */
  const solapa = servicioQueSolapa(
    { fechaInicio, fechaFin: fechaFin || undefined, tipoServicio },
    yaTiene.filter(s => s.id !== renovacionDe?.id),
  );
  const [duplicadoConfirmado, setDuplicadoConfirmado] = useState(false);
  const finRaro = fechasInvertidas ? null : finIncoherente(fechaInicio, fechaFin || undefined, periodicidad);

  const puedeGuardar =
    tipoServicio !== null && nombre.trim().length > 0 && !importeInvalido && !fechasInvertidas && !crear.isPending
    && (!solapa || duplicadoConfirmado) && !errorPlan;

  const elegirTipoServicio = (t: TipoDeServicio) => {
    const e = entradaDelCatalogo(t);
    setTipoServicio(t);
    if (e.periodicidad) setPeriodicidad(e.periodicidad);
    if (e.meses && !finTocado) setFechaFin(sumarMeses(fechaInicio, e.meses));
  };
  const cambiarInicio = (v: string) => {
    setFechaInicio(v);
    if (entrada?.meses && !finTocado && v) setFechaFin(sumarMeses(v, entrada.meses));
  };

  const guardar = async () => {
    try {
      await crear.mutateAsync({
        cliente,
        coachEmail,
        datos: {
          nombre: nombre.trim(),
          importeCents: importeCents ?? 0,
          tipo: tipoElegido,
          tipoServicio: tipoServicio as TipoDeServicio,
          periodicidad,
          fechaContratacion: hoyISO(),
          fechaInicio,
          fechaFin: fechaFin || undefined,
          descripcion: descripcion.trim() || undefined,
          // Un plan a medida sin filas es «no generar cobro».
          generarPago: generarPago && (!aMedida || aMedida.length > 0),
          cuotas: numCuotas,
          plan: aMedida?.map(l => ({ importeCents: l.importeCents, fechaEmision: l.fecha })),
          primerCobro: fechaPrimerCobro,
          yaCobrado,
          renuevaA: renovacionDe?.id,
        },
      });
      showToast(
        renovacionDe
          ? generarPago && (importeCents ?? 0) > 0
            ? yaCobrado && cuotasVencidas > 0 ? 'Renovado y cobro registrado' : 'Renovado con cobro pendiente'
            : 'Renovado'
          : generarPago && (importeCents ?? 0) > 0
          ? numCuotas > 1
            ? `Servicio creado y ${numCuotas} cobros pendientes generados`
            : 'Servicio creado y cobro pendiente generado'
          : 'Servicio creado',
        'success'
      );
      onCerrar();
    } catch (err) {
      if (err instanceof EscrituraEncolada) {
        showToast('Guardado sin conexión. Se sincronizará solo.', 'info');
        onCerrar();
        return;
      }
      showToast(err instanceof Error ? err.message : 'No se ha podido crear el servicio', 'error');
    }
  };

  // Para cuando el servicio de la renovación ya se creó a mano por otro lado:
  // solo la etiqueta, sin duplicar el cobro.
  const soloMarcar = async () => {
    if (!renovacionDe) return;
    try {
      await actualizar.mutateAsync({ id: renovacionDe.id, updates: { resultadoRenovacion: 'renovado' } });
      showToast('Marcado como renovado', 'success');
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
      titulo={`${renovacionDe ? 'Renovar' : 'Nuevo servicio'} · ${cliente.nombre}`}
      onCerrar={onCerrar}
      footer={
        <>
          <BotonSecundario onClick={onCerrar}>Cancelar</BotonSecundario>
          <BotonPrimario onClick={guardar} disabled={!puedeGuardar}>
            {crear.isPending ? 'Guardando…' : renovacionDe ? 'Renovar' : 'Crear servicio'}
          </BotonPrimario>
        </>
      }
    >
      <div className="space-y-3">
        {renovacionDe && (
          <p className="font-sans text-caption text-ink-2 leading-relaxed">
            Crea el contrato nuevo y su cobro, que es lo que suma al cash. El de
            ahora ({formatDia(renovacionDe.fechaFin)}) queda marcado como renovado.
          </p>
        )}

        <Campo
          label="Servicio *"
          hint={entrada?.nombre ? `Se guardará como «${entrada.nombre}».` : tipoServicio === 'otro' ? 'Escribe cómo se llama.' : 'Elige de qué servicio se trata.'}
        >
          <div className="flex gap-2">
            {CATALOGO_SERVICIOS.map(e => (
              <button
                key={e.id}
                type="button"
                onClick={() => elegirTipoServicio(e.id)}
                aria-pressed={tipoServicio === e.id}
                className={`flex-1 rounded-control border px-3 py-2 font-sans text-caption font-bold transition-colors ${
                  tipoServicio === e.id
                    ? 'bg-accent text-on-accent border-accent'
                    : 'bg-raised text-ink-2 border-hairline hover:text-ink'
                }`}
              >{e.etiqueta}</button>
            ))}
          </div>
        </Campo>

        {tipoServicio === 'otro' && (
          <Campo label="Nombre del servicio *">
            <input className={inputClass} value={nombrePropio} onChange={e => setNombrePropio(e.target.value)} placeholder="Sesión suelta, plan mensual…" />
          </Campo>
        )}

        <Campo
          label="Qué venta es"
          hint={
            tipoElegido === 'alta' ? 'Cliente nuevo: es su primera venta.'
              : tipoElegido === 'renovacion' ? 'Sigue con lo mismo cuando se le acaba.'
              : 'Le vendes algo más, además de lo que ya tiene.'
          }
        >
          <div className="flex gap-2">
            {TIPOS.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTipo(t.id)}
                aria-pressed={tipoElegido === t.id}
                className={`flex-1 rounded-control border px-3 py-2 font-sans text-caption font-bold transition-colors ${
                  tipoElegido === t.id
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
            hint={!importeInvalido && importeCents ? formatEuros(importeCents) : 'En euros: 149,90'}
          >
            <input className={inputClass} value={importe} onChange={e => setImporte(e.target.value)} placeholder="149,90" inputMode="decimal" />
          </Campo>

          {/* En trimestral, semestral y anual la duración ya la dice el servicio;
              solo se pregunta en «Otro» (un plan mensual, una sesión suelta…). */}
          {tipoServicio === 'otro' ? (
            <Campo label="Duración" hint="Solo para sugerir el fin">
              <select
                className={inputClass}
                value={periodicidad}
                onChange={e => setPeriodicidad(e.target.value as Periodicidad)}
              >
                {PERIODICIDADES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Campo>
          ) : (
            <Campo label="Duración" hint="La marca el servicio">
              <input className={inputClass} value={entrada ? `${entrada.meses} meses` : '—'} disabled readOnly />
            </Campo>
          )}

          <Campo label="Inicio">
            <input className={inputClass} type="date" value={fechaInicio} onChange={e => cambiarInicio(e.target.value)} />
          </Campo>

          <Campo
            label="Fin"
            error={fechasInvertidas ? 'El fin es anterior al inicio.' : undefined}
            hint={
              finRaro ? `¿Seguro? Con esta duración acabaría el ${formatDia(finRaro)}.`
                : !fechasInvertidas && fechaFin ? formatDia(fechaFin) : 'Opcional'
            }
          >
            <input className={inputClass} type="date" value={fechaFin} onChange={e => { setFinTocado(true); setFechaFin(e.target.value); }} />
          </Campo>
        </div>

        {tipoServicio === 'otro' && periodicidad !== 'unico' && (
          <button
            type="button"
            onClick={sugerirFin}
            className="font-sans text-caption uppercase tracking-widest text-accent-ink hover:underline"
          >
            Calcular fin desde la periodicidad
          </button>
        )}

        {solapa && (
          <label className="flex items-start gap-2 px-3 py-2 rounded-control bg-warning/10 border border-warning/25 cursor-pointer">
            <input
              type="checkbox"
              checked={duplicadoConfirmado}
              onChange={e => setDuplicadoConfirmado(e.target.checked)}
              className="accent-accent"
            />
            <span className="font-sans text-caption text-ink leading-relaxed">
              Ya tiene «{solapa.nombre}» del {formatDia(solapa.fechaInicio)}
              {solapa.fechaFin ? ` al ${formatDia(solapa.fechaFin)}` : ''}.
              <span className="block text-ink-2">Puede ser un duplicado. Márcalo solo si de verdad es otro contrato.</span>
            </span>
          </label>
        )}

        <Campo label="Descripción">
          <input className={inputClass} value={descripcion} onChange={e => setDescripcion(e.target.value)} placeholder="Opcional" />
        </Campo>

        <label className="flex items-start gap-2 px-3 py-2 rounded-control bg-accent/8 border border-accent/20 cursor-pointer">
          <input
            type="checkbox"
            checked={generarPago}
            onChange={e => setGenerarPago(e.target.checked)}
            className="accent-accent"
          />
          <span className="font-sans text-caption text-ink leading-relaxed">
            Generar el cobro pendiente al crear el servicio
            <span className="block text-ink-2">
              Se escriben todos los documentos en la misma transacción: o entran todos, o ninguno.
              {(importeCents ?? 0) <= 0 && ' Con importe 0 no se genera nada.'}
            </span>
          </span>
        </label>

        {generarPago && !aMedida && (
          <Campo
            label="Primer cobro"
            hint={
              cuotas > 1
                ? `Primera cuota el ${formatDia(fechaPrimerCobro)}; las demás, una al mes desde ahí.`
                : `Se emite con fecha ${formatDia(fechaPrimerCobro)}. Por defecto, el día en que arranca el servicio.`
            }
          >
            <input
              className={inputClass}
              type="date"
              value={fechaPrimerCobro}
              onChange={e => setPrimerCobro(e.target.value)}
            />
          </Campo>
        )}

        {generarPago && !aMedida && (
          <Campo
            label="Fraccionar en"
            hint={
              cuotas > 1 && importeCents
                ? `${formatEuros(repartirEnCuotas(importeCents, cuotas)[0])} × ${cuotas - 1} + ${formatEuros(repartirEnCuotas(importeCents, cuotas)[cuotas - 1])}, uno al mes`
                : 'Pago único por el importe completo'
            }
          >
            <div className="flex items-center gap-2">
              <input
                className={`${inputClass} w-20`}
                type="number"
                min={1}
                max={12}
                value={cuotas}
                onChange={e => setCuotas(Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
              />
              <span className="font-sans text-caption text-ink-2">
                {cuotas === 1 ? 'cuota' : 'cuotas mensuales'}
              </span>
            </div>
          </Campo>
        )}

        {generarPago && (importeCents ?? 0) > 0 && (aMedida ? (
          <div className="space-y-2">
            <CuotasEditor
              lineas={aMedida} onChange={setAMedida} importeCents={importeCents ?? 0}
              hoy={hoyISO()} primeraPorDefecto={fechaPrimerCobro}
            />
            {errorPlan && <p className="font-sans text-caption text-danger">{errorPlan}</p>}
            <button
              type="button" onClick={() => setAMedida(null)}
              className="font-sans text-caption text-ink-3 hover:text-accent-ink underline underline-offset-2 transition-colors"
            >
              Volver al reparto automático
            </button>
          </div>
        ) : (
          <button
            type="button" onClick={() => setAMedida(planNuevo(importeCents ?? 0, cuotas, fechaPrimerCobro))}
            className="font-sans text-caption font-semibold text-accent-ink underline underline-offset-2"
          >
            Ajustar importe y fecha de cada cuota
          </button>
        ))}

        {/* Un servicio que se apunta DESPUÉS de haberlo cobrado. Sin esto,
            meter en el CRM lo que se vendió ayer lo dejaba «pendiente de
            cobro» para siempre y ese dinero no salía en la facturación: el
            servicio con fecha de ayer daba 0 € (Dani, 10-09-2026). */}
        {generarPago && (importeCents ?? 0) > 0 && cuotasVencidas > 0 && (
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={yaCobrado}
              onChange={e => setYaCobrado(e.target.checked)}
              className="mt-0.5 w-4 h-4 shrink-0 accent-[var(--color-accent)]"
            />
            <span className="font-sans text-caption text-ink leading-relaxed">
              Ya lo he cobrado
              <span className="block text-ink-2">
                {cuotasVencidas === numCuotas
                  ? `Se da${numCuotas > 1 ? 'n' : ''} por cobrada${numCuotas > 1 ? 's' : ''} ${numCuotas > 1 ? `las ${numCuotas} cuotas` : 'la cuota'}, cada una en su fecha de emisión.`
                  : `Se dan por cobradas las ${cuotasVencidas} cuota${cuotasVencidas > 1 ? 's' : ''} ya vencida${cuotasVencidas > 1 ? 's' : ''}; las ${numCuotas - cuotasVencidas} restantes quedan pendientes.`}
              </span>
            </span>
          </label>
        )}

        {renovacionDe && (
          <button
            type="button"
            onClick={() => void soloMarcar()}
            disabled={actualizar.isPending}
            className="font-sans text-caption text-ink-3 hover:text-accent-ink underline underline-offset-2 transition-colors"
          >
            Ya tengo creado el servicio nuevo: solo marcar como renovado
          </button>
        )}
      </div>
    </Modal>
  );
}
