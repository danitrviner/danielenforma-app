import React, { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui';
import { inputClass } from './Modal';
import { formatEuros, parseEurosACents, centsAInputEuros } from '../lib/dinero';
import { formatDia } from '../lib/fechas';
import { anadirLinea, descuadre, repartirLoPendiente, sumaDe, type LineaDeCobro } from '../lib/planDeCobros';

/* Las cuotas de un servicio, una por fila: importe y día de cada una. La usan
   «Editar servicio» y el alta / la renovación (lib/planDeCobros.ts). Lo ya
   cobrado se enseña con candado: aquí ni se cambia ni se quita. */

const MAX_CUOTAS = 12;
const campo = `${inputClass} px-2 font-mono tabular-nums`;

function Fila({ linea, etiqueta, onCambiar, onQuitar }: {
  linea: LineaDeCobro; etiqueta: string;
  onCambiar: (cambio: Partial<LineaDeCobro>) => void; onQuitar: () => void;
  key?: React.Key;
}) {
  // El texto es del campo; el plan guarda céntimos. Solo se resincroniza si el
  // importe cambió desde fuera («Repartir»), no a cada tecla.
  const [texto, setTexto] = useState(() => centsAInputEuros(linea.importeCents));
  useEffect(() => {
    setTexto(t => ((parseEurosACents(t) ?? 0) === linea.importeCents ? t : centsAInputEuros(linea.importeCents)));
  }, [linea.importeCents]);

  if (linea.fija) {
    return (
      <div className="grid grid-cols-[2.25rem_1fr_1.75rem] items-center gap-2 rounded-control bg-raised px-2 py-2">
        <span className="font-mono text-caption text-ink-3 tabular-nums">{etiqueta}</span>
        <span className="font-mono text-body-s text-ink-2 tabular-nums">
          {formatEuros(linea.importeCents)} · {formatDia(linea.fecha)} · cobrada
        </span>
        <Icon name="lock" size="s" className="text-success justify-self-center" />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[2.25rem_minmax(0,5fr)_minmax(0,7fr)_1.75rem] items-center gap-2">
      <span className="font-mono text-caption text-ink-3 tabular-nums">{etiqueta}</span>
      <input
        className={campo} inputMode="decimal" aria-label={`Importe de la cuota ${etiqueta}`}
        value={texto}
        onChange={e => { setTexto(e.target.value); onCambiar({ importeCents: parseEurosACents(e.target.value) ?? 0 }); }}
      />
      <input
        className={campo} type="date" aria-label={`Fecha de la cuota ${etiqueta}`}
        value={linea.fecha} onChange={e => onCambiar({ fecha: e.target.value })}
      />
      <button type="button" onClick={onQuitar} aria-label={`Quitar la cuota ${etiqueta}`} className="zona-tactil relative text-ink-3 hover:text-danger transition-colors justify-self-center">
        <Icon name="close" size="s" />
      </button>
    </div>
  );
}

export default function CuotasEditor({ lineas, onChange, importeCents, hoy, primeraPorDefecto }: {
  lineas: LineaDeCobro[]; onChange: (lineas: LineaDeCobro[]) => void;
  /** Importe del servicio, para decir si las cuotas cuadran. */
  importeCents: number;
  hoy: string;
  /** Día de la primera cuota al repartir, si no hay ninguna pendiente de la que tomarlo. */
  primeraPorDefecto?: string;
}) {
  const pendientes = lineas.filter(l => !l.fija);
  const [n, setN] = useState(() => Math.max(1, pendientes.length));
  const orden = [...lineas].sort((a, b) => Number(b.fija) - Number(a.fija));
  const porCobrar = importeCents - sumaDe(lineas.filter(l => l.fija));
  const d = descuadre(lineas, importeCents);

  const repartir = () => {
    const primera = [...pendientes].sort((a, b) => a.fecha.localeCompare(b.fecha))[0]?.fecha || primeraPorDefecto || hoy;
    onChange(repartirLoPendiente(lineas, importeCents, n, primera));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-sans text-caption uppercase tracking-widest text-ink-2">Cobros</span>
        {porCobrar > 0 && (
          <span className="flex items-center gap-2 font-sans text-caption text-ink-2">
            En
            <input
              className={`${campo} w-14 py-1 text-center`} type="number" min={1} max={MAX_CUOTAS} aria-label="Número de cuotas"
              value={n} onChange={e => setN(Math.min(MAX_CUOTAS, Math.max(1, Number(e.target.value) || 1)))}
            />
            {n === 1 ? 'cobro' : 'al mes'}
            <button type="button" onClick={repartir} className="whitespace-nowrap font-semibold text-accent-ink underline underline-offset-2">
              Repartir
            </button>
          </span>
        )}
      </div>

      {orden.map((l, i) => (
        <Fila
          key={l.clave} linea={l} etiqueta={`${i + 1}/${orden.length}`}
          onCambiar={c => onChange(lineas.map(x => (x.clave === l.clave ? { ...x, ...c } : x)))}
          onQuitar={() => onChange(lineas.filter(x => x.clave !== l.clave))}
        />
      ))}

      {lineas.length < MAX_CUOTAS && (
        <button
          type="button" onClick={() => onChange(anadirLinea(lineas, importeCents, primeraPorDefecto || hoy))}
          className="font-sans text-caption font-semibold text-accent-ink"
        >
          + Añadir cuota
        </button>
      )}

      <p className="rounded-control bg-raised px-3 py-2 font-sans text-caption text-ink-2" role="status">
        {d.clase === 'sin_cuotas' ? 'Sin cobros: el servicio se guarda sin nada que cobrar.' : (
          <>
            Cuotas: <span className="font-mono tabular-nums">{formatEuros(sumaDe(lineas))}</span> de{' '}
            <span className="font-mono tabular-nums">{formatEuros(importeCents)}</span>{' '}
            {d.clase === 'cuadra' && <span className="text-success font-semibold">✓ cuadra</span>}
            {d.clase === 'falta' && <span className="text-danger font-semibold">· faltan {formatEuros(d.cents)}</span>}
            {d.clase === 'sobra' && <span className="text-danger font-semibold">· sobran {formatEuros(d.cents)}</span>}
            {d.clase === 'menos_que_lo_cobrado' && <span className="text-danger font-semibold">· ya hay {formatEuros(d.cents)} cobrados</span>}
          </>
        )}
      </p>
    </div>
  );
}
