import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCatalogoAlimentos } from '../../../dbService';
import { nombreDeAlimento, type AlimentoCatalogo } from '../../../utils/catalogoAlimentos';
import {
  MAX_CAPRICHOS, buscarCaprichos, caprichosPorGrupo, conCapricho, nuevoCapricho, sinCapricho, textoDeRacion,
  type CaprichoDelAtleta,
} from '../../../utils/caprichos';
import { caprichoDeProducto, type GustoDeFruta } from '../../../utils/repasoDeRecetas';
import { recomendacionesPara, type NivelDeRecom, type Recomendacion } from '../../../utils/recomendacionesDeDani';
import { hoyIsoLocal } from '../../../utils/trainingWeek';
import ScannerSheet from '../ScannerSheet';
import ProductoEscaneadoSheet from '../ProductoEscaneadoSheet';
import { Icon, SearchField } from '../../ui';
import { Marco, Pie } from './piezas';

/* Las tres pantallas que cierran el repaso de recetas (12-2026, Dani: «poder
   sumar el tema caprichos o el tema frutas… y que venga incluido las
   recomendaciones de Dani»). Cada una recibe su estado y avisa de los cambios:
   quien guarda es RepasoDeRecetas. */

/* ── Fruta ─────────────────────────────────────────────────────────────────── */

const SIGUIENTE_GUSTO: Record<'nada' | GustoDeFruta, 'nada' | GustoDeFruta> = { nada: 'gusta', gusta: 'no', no: 'nada' };

export function PantallaDeFruta({ frutas, gustos, onCambio, onAtras, onSiguiente }: {
  frutas: readonly string[];
  gustos: Readonly<Record<string, GustoDeFruta>>;
  onCambio: (gustos: Record<string, GustoDeFruta>) => void;
  onAtras: () => void;
  onSiguiente: () => void;
}) {
  const cuantas = (x: GustoDeFruta) => frutas.filter(f => gustos[f] === x).length;
  const tocar = (f: string) => {
    const sig = SIGUIENTE_GUSTO[gustos[f] ?? 'nada'];
    const { [f]: _antes, ...resto } = gustos;
    void _antes;
    onCambio(sig === 'nada' ? resto : { ...resto, [f]: sig });
  };
  return (
    <Marco titulo="Tu fruta" subtitulo="Con fruta se cierran tus comidas. Un toque: te gusta. Dos toques: no la quieres.">
      <div className="flex gap-3 font-mono text-label">
        <span className="flex items-center gap-1 text-warning"><Icon name="star" size="s" filled />{cuantas('gusta')} me gustan</span>
        <span className="flex items-center gap-1 text-danger"><Icon name="thumb_down" size="s" />{cuantas('no')} no quiero</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {frutas.map(f => {
          const e = gustos[f] ?? 'nada';
          return (
            <button
              key={f} type="button" onClick={() => tocar(f)}
              aria-label={e === 'gusta' ? `${f}: me gusta` : e === 'no' ? `${f}: no la quiero` : f}
              className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-control border font-sans text-body-s transition-colors ${e === 'gusta' ? 'bg-accent border-accent-press text-on-accent' : e === 'no' ? 'bg-surface border-danger text-danger line-through' : 'bg-surface border-hairline text-ink-2'}`}
            >
              {e === 'gusta' && <Icon name="star" size="s" filled />}{e === 'no' && <Icon name="thumb_down" size="s" />}{f}
            </button>
          );
        })}
      </div>
      <Pie onAtras={onAtras} onSiguiente={onSiguiente} />
    </Marco>
  );
}

/* ── Caprichos ─────────────────────────────────────────────────────────────── */

export function PantallaDeCaprichos({ caprichos, onCambio, onAtras, onSiguiente }: {
  caprichos: readonly CaprichoDelAtleta[];
  onCambio: (caprichos: CaprichoDelAtleta[]) => void;
  onAtras: () => void;
  onSiguiente: () => void;
}) {
  const [q, setQ] = useState('');
  const [escaner, setEscaner] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const { data: catalogo = [] } = useQuery({ queryKey: ['catalogoAlimentos'], queryFn: getCatalogoAlimentos, staleTime: 60 * 60_000 });
  const grupos = useMemo(() => caprichosPorGrupo(), []);
  const buscando = q.trim() !== '';
  const resultados = useMemo(() => (buscando ? buscarCaprichos(q, catalogo, 12) : []), [buscando, q, catalogo]);

  const sugeridos = useMemo(() => new Set(grupos.flatMap(g => g.caprichos.map(c => c.id))), [grupos]);
  const elegido = (a: AlimentoCatalogo) => caprichos.find(c => c.alimento?.id === a.id);
  const lleno = caprichos.length >= MAX_CAPRICHOS;
  const hoy = hoyIsoLocal();

  const anadir = (nombre: string, alimento?: AlimentoCatalogo) => {
    const nuevo = nuevoCapricho({ nombre, alimento }, hoy);
    if (nuevo) onCambio(conCapricho(caprichos, nuevo));
  };
  const alternar = (a: AlimentoCatalogo) => {
    const ya = elegido(a);
    if (ya) onCambio(sinCapricho(caprichos, ya.id));
    else if (!lleno) anadir(nombreDeAlimento(a), a);
  };
  // Lo que ha buscado, escaneado o escrito a su manera: no tiene ficha que alternar.
  const propios = caprichos.filter(c => !c.alimento || !sugeridos.has(c.alimento.id));

  if (escaner) {
    return <ScannerSheet onClose={() => setEscaner(false)} onCodigo={c => { setEscaner(false); setCodigo(c); }} />;
  }

  return (
    <Marco titulo="Tus caprichos" subtitulo="Toca los que te gustaría tener en tu plan. Tu entrenador los encaja en tu menú.">
      {codigo && (
        <ProductoEscaneadoSheet
          codigo={codigo}
          conAtajos
          onClose={() => setCodigo(null)}
          onBuscarPorNombre={() => setCodigo(null)}
          onConfirm={(producto, gramos) => {
            setCodigo(null);
            const nuevo = caprichoDeProducto(producto, gramos, hoy);
            if (nuevo) onCambio(conCapricho(caprichos, nuevo));
          }}
        />
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1"><SearchField label="Buscar capricho" placeholder="Helado, chocolate, patatas…" value={q} onChange={setQ} onCancel={() => setQ('')} /></div>
        <button type="button" aria-label="Escanear el código de barras" onClick={() => setEscaner(true)} className="flex items-center justify-center w-12 h-12 rounded-control border border-strong bg-raised text-ink">
          <Icon name="qr_code_scanner" size="m" />
        </button>
      </div>
      <p className="font-mono text-caption text-accent-ink">{caprichos.length === 1 ? '1 elegido' : `${caprichos.length} elegidos`}{lleno ? ` · el máximo son ${MAX_CAPRICHOS}` : ''}</p>

      {propios.length > 0 && (
        <ul className="space-y-1.5">
          {propios.map(c => (
            <li key={c.id} className="flex items-start gap-2 rounded-control border border-hairline bg-bg px-3 py-2">
              <Icon name="cookie" size="s" className="mt-0.5 flex-shrink-0 text-accent-ink" />
              <div className="min-w-0 flex-1">
                <p className="font-sans text-label font-bold leading-tight text-ink">{c.nombre}</p>
                <p className="font-mono text-caption text-ink-3">{c.alimento ? textoDeRacion(c.alimento) : 'Tu entrenador le pone las kcal'}</p>
              </div>
              <button type="button" aria-label={`Quitar ${c.nombre}`} onClick={() => onCambio(sinCapricho(caprichos, c.id))} className="flex-shrink-0 text-ink-3 hover:text-ink">
                <Icon name="close" size="s" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {buscando ? (
        <div className="space-y-2">
          <button
            type="button" disabled={lleno} onClick={() => { anadir(q); setQ(''); }}
            className="flex w-full items-center gap-2 rounded-control border border-dashed border-strong px-3 py-2.5 text-left font-sans text-caption text-ink-2 hover:text-ink disabled:opacity-40"
          >
            <Icon name="edit_note" size="m" className="flex-shrink-0 text-accent-ink" />
            <span className="min-w-0">Apuntar <b className="text-ink">«{q.trim()}»</b> tal cual, a tu manera</span>
          </button>
          {resultados.length === 0
            ? <p className="py-2 text-center font-sans text-caption text-ink-3">No está en la lista. Apúntalo tal cual o escanéalo.</p>
            : (
              <ul className="space-y-0.5">
                {resultados.map(a => {
                  const on = !!elegido(a);
                  return (
                    <li key={a.id}>
                      <button type="button" disabled={lleno && !on} onClick={() => alternar(a)} aria-pressed={on} className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-surface disabled:opacity-40">
                        <div className="min-w-0 flex-1">
                          <p className="font-sans text-label leading-tight text-ink">{nombreDeAlimento(a)}</p>
                          <p className="font-mono text-caption text-ink-3">{textoDeRacion(a)}</p>
                        </div>
                        <Icon name={on ? 'check' : 'add'} size="m" className={on ? 'text-accent-ink' : 'text-ink-3'} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
        </div>
      ) : (
        grupos.map(gr => (
          <div key={gr.id} className="space-y-1.5">
            <p className="font-sans text-caption uppercase text-ink-3">{gr.titulo}</p>
            <div className="flex flex-wrap gap-1.5">
              {gr.caprichos.map(a => {
                const on = !!elegido(a);
                return (
                  <button
                    key={a.id} type="button" aria-pressed={on} disabled={lleno && !on} onClick={() => alternar(a)}
                    className={`px-3 py-2 rounded-control border font-sans text-label text-left transition-colors disabled:opacity-40 ${on ? 'bg-accent border-accent-press text-on-accent font-bold' : 'bg-surface border-hairline text-ink-2'}`}
                  >{nombreDeAlimento(a)}</button>
                );
              })}
            </div>
          </div>
        ))
      )}
      <Pie onAtras={onAtras} onSiguiente={onSiguiente} siguiente={caprichos.length === 0 ? 'Ahora ninguno' : 'Siguiente'} />
    </Marco>
  );
}

/* ── Las recomendaciones de Dani ───────────────────────────────────────────── */

export function PantallaDeRecomendaciones({ dietType, niveles, rechazadas = [], onCambio, onAtras, onSiguiente, guardando }: {
  dietType: string | undefined;
  /** Las que rechazó durante el repaso: activarlas aquí deshace ese «no». */
  rechazadas?: readonly string[];
  niveles: Readonly<Record<string, NivelDeRecom>>;
  onCambio: (niveles: Record<string, NivelDeRecom>) => void;
  onAtras: () => void;
  onSiguiente: () => void;
  guardando?: boolean;
}) {
  const lista = recomendacionesPara(dietType);
  const opcion = (r: Recomendacion, nivel: NivelDeRecom, cabecera: string, texto: string) => {
    const on = niveles[r.id] === nivel;
    return (
      <button
        type="button" aria-pressed={on} onClick={() => onCambio({ ...niveles, [r.id]: on ? 'no' : nivel })}
        className={`flex-1 flex flex-col justify-start p-2.5 rounded-control border text-left transition-colors ${on ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-hairline text-ink-2'}`}
      >
        <span className="block font-sans text-caption uppercase tracking-wider opacity-80">{cabecera}</span>
        <span className="block font-sans font-bold text-label leading-tight">{texto}</span>
      </button>
    );
  };
  return (
    <Marco titulo="Dani te recomienda" subtitulo="Lo que yo pondría en tu menú. Tú decides qué entra y a qué ritmo; lo puedes cambiar cuando quieras.">
      <div className="space-y-2">
        {lista.map(r => (
          <div key={r.id} className="bg-surface border border-hairline rounded-surface p-3 space-y-2">
            <div className="flex items-start gap-2">
              <Icon name={r.icono} size="m" className="mt-0.5 flex-shrink-0 text-accent-ink" />
              <div className="min-w-0">
                <p className="font-sans font-bold text-label text-ink leading-tight">{r.titulo}</p>
                <p className="font-sans text-caption text-ink-3">{r.porque}</p>
              </div>
            </div>
            <div className="flex gap-2">
              {opcion(r, 'empezar', r.objetivo ? 'Para empezar' : 'Sí, ponlo', r.empezar)}
              {r.objetivo && opcion(r, 'objetivo', 'Objetivo', r.objetivo)}
            </div>
            {(niveles[r.id] ?? 'no') === 'no'
              ? <p className="font-mono text-caption text-ink-3">{rechazadas.includes(r.id) ? 'Dijiste que no. Si lo activas, vuelve a salir en tu menú.' : 'Ahora no entra en tu menú.'}</p>
              : rechazadas.includes(r.id) && <p className="font-mono text-caption text-accent-ink">Antes dijiste que no: vuelve a entrar en tu menú.</p>}
          </div>
        ))}
      </div>
      <Pie onAtras={onAtras} onSiguiente={onSiguiente} siguiente="Guardar y seguir" guardando={guardando} />
    </Marco>
  );
}
