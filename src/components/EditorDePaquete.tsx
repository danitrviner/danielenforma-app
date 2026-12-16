import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Recipe } from '../types';
import type { PaqueteDeRecetas, ReglasDePaquete } from '../utils/seleccionDeRecetas';
import { esPlatoDelRecetario } from '../db/recetasHidratacion';
import { getAccesoGlobalARecetas } from '../dbService';
import { accesoGlobalKey } from '../hooks/useReglasDeReceta';
import { normalizarTexto } from '../utils/busqueda';
import { DISH_TYPES } from '../utils/dishTypes';
import { macrosDeReceta } from '../utils/macrosDeReceta';
import {
  COMIDAS_DE_PAQUETE, NOMBRE_DE_COMIDA, TOPES_DE_MINUTOS, cumpleReglas, idsDeLaLista, paqueteParaGuardar, recetasDePaquete, saborDeReceta,
} from '../utils/paquetesDeRecetas';
import { etiquetaDeTiempo } from '../utils/tiempoDeReceta';
import { Icon, Sheet } from './ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Crear o editar un paquete de recetas del coach (paquetesDeRecetas.ts).

   Todo en una hoja (versión A de las maquetas, elegida por Dani el 15-12):
   nombre, para qué comida es, cómo se llena —por reglas o a mano— y debajo las
   recetas que lleva. Con reglas la lista se rellena sola y el coach puede
   fijar una que no cumpla o quitar una que sí. Las reglas buscan en la lista
   del menú del coach o en todo el recetario («De dónde salen»); uno nuevo
   empieza en la lista, que es lo que ha revisado. Lo usan el tablero de recetas
   del atleta, los filtros por dieta y el bloque «Ingestas» del creador de menús.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  /** Como está guardado (nunca el resuelto): `recipeIds` son las suyas o las fijadas. */
  paquete: PaqueteDeRecetas | null;
  recetas: Recipe[];
  onCerrar: () => void;
  onGuardar: (p: PaqueteDeRecetas) => void;
  onBorrar: (p: PaqueteDeRecetas) => void;
}

export default function EditorDePaquete({ paquete, recetas, onCerrar, onGuardar, onBorrar }: Props) {
  return paquete ? (
    <EditorAbierto key={paquete.id || 'nuevo'} paquete={paquete} recetas={recetas} onCerrar={onCerrar} onGuardar={onGuardar} onBorrar={onBorrar} />
  ) : null;
}

const pildora = (activa: boolean) =>
  `flex items-center gap-1 rounded-chip border px-2.5 py-1 font-sans text-caption font-bold ${activa ? 'bg-accent border-accent text-on-accent' : 'border-hairline text-ink-2 hover:text-ink hover:border-strong'}`;
const TITULILLO = 'font-sans text-caption text-ink-3 uppercase';
const ENLACE = 'flex items-center gap-1 font-sans text-caption font-bold text-accent-ink hover:text-ink';
const fmt = (n: number) => n.toLocaleString('es-ES');
/** Con reglas amplias pueden ser cientos: se pintan estas y se avisa. */
const TOPE_DE_FILAS = 60;

function EditorAbierto({ paquete, recetas, onCerrar, onGuardar, onBorrar }: Props & { paquete: PaqueteDeRecetas; key?: React.Key }) {
  const [nombre, setNombre] = useState(paquete.nombre);
  const [comidas, setComidas] = useState<number[]>(paquete.comidas ?? []);
  // Uno nuevo y vacío empieza por reglas; el que ya trae recetas, a mano.
  const [porReglas, setPorReglas] = useState(!!paquete.reglas || (!paquete.id && paquete.recipeIds.length === 0));
  const [reglas, setReglas] = useState<ReglasDePaquete>(paquete.reglas ?? { soloLista: true });
  /** A mano: sus recetas. Con reglas: las fijadas. */
  const [ids, setIds] = useState<string[]>(paquete.recipeIds);
  const [quitadas, setQuitadas] = useState<string[]>(paquete.quitadas ?? []);
  const [buscando, setBuscando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('');

  const platos = useMemo(() => recetas.filter(esPlatoDelRecetario), [recetas]);
  const porId = useMemo(() => new Map(recetas.map(r => [r.id, r])), [recetas]);
  // La lista del menú del coach (misma clave que el resto de la app: ya está en caché).
  const { data: global } = useQuery({ queryKey: accesoGlobalKey, queryFn: getAccesoGlobalARecetas, staleTime: 5 * 60_000 });
  const lista = useMemo(() => idsDeLaLista(platos, global?.listaMenu), [platos, global?.listaMenu]);
  const borrador = useMemo(
    () => paqueteParaGuardar({ id: paquete.id, nombre, comidas, porReglas, reglas, recipeIds: ids, quitadas }),
    [paquete.id, nombre, comidas, porReglas, reglas, ids, quitadas],
  );
  const dentro = useMemo(() => recetasDePaquete(borrador, platos, porId, lista), [borrador, platos, porId, lista]);
  const idsDentro = useMemo(() => new Set(dentro.map(r => r.id)), [dentro]);
  const fijadas = new Set(ids);
  // Las que ya no están en el recetario siguen contando: no se pierden al guardar.
  const retiradas = ids.filter(id => !porId.has(id));
  const total = dentro.length + retiradas.length;

  const visibles = useMemo(() => {
    const q = normalizarTexto(filtro.trim());
    return q ? dentro.filter(r => normalizarTexto(r.name).includes(q)) : dentro;
  }, [dentro, filtro]);
  const resultados = useMemo(() => {
    const q = normalizarTexto(busqueda.trim());
    if (q.length < 2) return [];
    return recetas.filter(r => !idsDentro.has(r.id) && normalizarTexto(r.name).includes(q)).slice(0, 30);
  }, [busqueda, recetas, idsDentro]);

  const regla = (parche: Partial<ReglasDePaquete>) => setReglas({ ...reglas, ...parche });
  const fijar = (id: string) => setIds(fijadas.has(id) ? ids.filter(x => x !== id) : [...ids, id]);
  const quitar = (r: Recipe) => {
    setIds(ids.filter(x => x !== r.id));
    // Si cumple las reglas volvería a entrar sola: se apunta como quitada.
    if (porReglas && cumpleReglas(r, reglas, lista) && !quitadas.includes(r.id)) setQuitadas([...quitadas, r.id]);
  };
  const anadir = (id: string) => { setIds([...ids, id]); setQuitadas(quitadas.filter(x => x !== id)); };
  const valido = nombre.trim().length > 0 && total > 0;

  return (
    <Sheet
      open
      onClose={onCerrar}
      title={paquete.id ? 'Editar paquete' : 'Nuevo paquete'}
      footer={
        <div className="flex items-center gap-2">
          {paquete.id && (
            <button type="button" onClick={() => onBorrar(paquete)}
              className="min-h-[44px] px-3 font-sans text-caption font-bold text-danger">Borrar</button>
          )}
          <span className="ml-auto font-mono text-caption text-ink-3">{fmt(total)} {total === 1 ? 'receta' : 'recetas'}</span>
          <button type="button" disabled={!valido} onClick={() => onGuardar(borrador)}
            className="min-h-[44px] px-4 rounded-control bg-accent text-on-accent font-sans text-caption font-bold disabled:opacity-50">
            Guardar
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <input
          value={nombre}
          onChange={e => setNombre(e.target.value)}
          placeholder="Desayunos rápidos"
          aria-label="Nombre del paquete"
          className="w-full bg-bg border border-control-line rounded-control px-3 min-h-[44px] font-sans text-body text-ink focus:outline-none focus:border-accent"
        />

        <div className="space-y-1.5">
          <p className={TITULILLO}>Para qué comida</p>
          <div className="flex flex-wrap gap-1.5">
            {COMIDAS_DE_PAQUETE.map(c => {
              const activa = comidas.includes(c);
              return (
                <button key={c} type="button" aria-pressed={activa} onClick={() => setComidas(activa ? comidas.filter(x => x !== c) : [...comidas, c])} className={pildora(activa)}>
                  {NOMBRE_DE_COMIDA[c]}
                </button>
              );
            })}
          </div>
          {comidas.length === 0 && <p className="font-sans text-caption text-ink-3">Sin marcar ninguna, vale para cualquier comida.</p>}
        </div>

        <div className="space-y-1.5">
          <p className={TITULILLO}>Cómo se llena</p>
          <div role="radiogroup" aria-label="Cómo se llena" className="flex flex-wrap gap-1.5">
            <button type="button" role="radio" aria-checked={porReglas} onClick={() => setPorReglas(true)} className={pildora(porReglas)}><Icon name="tune" size="s" />Por reglas</button>
            <button type="button" role="radio" aria-checked={!porReglas} onClick={() => setPorReglas(false)} className={pildora(!porReglas)}><Icon name="checklist" size="s" />A mano</button>
          </div>
          <p className="font-sans text-caption text-ink-3">
            {porReglas ? 'Describes cómo son y entran solas, también las recetas nuevas que subas.' : 'Solo lleva las que tú metas, una a una.'}
          </p>
        </div>

        {porReglas && (
          <>
            <div className="border-t border-hairline" />
            <BloqueReglas reglas={reglas} onChange={regla} enLaLista={lista.size} listaPropia={(global?.listaMenu?.length ?? 0) > 0} />
          </>
        )}

        <div className="border-t border-hairline" />

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-sans text-label font-bold text-ink">En el paquete · {fmt(total)}</p>
            {porReglas && <p className="font-sans text-caption text-ink-3">Se rellena solo con lo que cumpla</p>}
          </div>
          {dentro.length > 12 && (
            <input type="search" value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Buscar dentro del paquete" aria-label="Buscar dentro del paquete"
              className="w-full bg-bg border border-control-line rounded-control px-3 min-h-[40px] font-sans text-body-s text-ink focus:outline-none focus:border-accent" />
          )}
          {total === 0 ? (
            <p className="rounded-control border border-hairline px-3 py-4 text-center font-sans text-caption text-ink-3">
              {porReglas ? 'Ninguna receta cumple esas reglas. Afloja alguna.' : 'Aún no tiene recetas. Añade la primera.'}
            </p>
          ) : (
            <ul className="m-0 p-0 list-none max-h-72 overflow-y-auto border border-hairline rounded-control">
              {visibles.slice(0, TOPE_DE_FILAS).map(r => {
                const fija = fijadas.has(r.id);
                const kcal = Math.round(macrosDeReceta(r).kcal);
                return (
                  <li key={r.id} className="flex items-center gap-2 px-3 py-1.5 border-t first:border-t-0 border-hairline">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-sans text-caption text-ink">{r.name}</p>
                      <p className="font-mono text-caption text-ink-3">
                        {etiquetaDeTiempo(r)}{kcal > 0 ? ` · ${fmt(kcal)} kcal` : ''} · {saborDeReceta(r)}
                      </p>
                    </div>
                    {porReglas && (
                      <button type="button" aria-pressed={fija} aria-label={`${fija ? 'Soltar' : 'Fijar'} ${r.name}`}
                        title={fija ? 'Fijada: se queda aunque cambies las reglas' : 'Fijar: que se quede aunque cambies las reglas'}
                        onClick={() => fijar(r.id)}
                        className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-control border ${fija ? 'border-accent-line text-accent-ink' : 'border-hairline text-ink-3 hover:text-ink'}`}>
                        <Icon name="push_pin" size="s" filled={fija} />
                      </button>
                    )}
                    <button type="button" onClick={() => quitar(r)} aria-label={`Quitar ${r.name}`}
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center text-ink-3 hover:text-danger">
                      <Icon name="close" size="s" />
                    </button>
                  </li>
                );
              })}
              {!filtro && retiradas.map(id => (
                <li key={id} className="flex items-center gap-2 px-3 py-1.5 border-t first:border-t-0 border-hairline">
                  <span className="min-w-0 flex-1 truncate font-sans text-caption text-ink-3">Receta retirada</span>
                  <button type="button" onClick={() => setIds(ids.filter(x => x !== id))} aria-label="Quitar del paquete"
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center text-ink-3 hover:text-danger">
                    <Icon name="close" size="s" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {visibles.length > TOPE_DE_FILAS && (
            <p className="font-sans text-caption text-ink-3">Hay {fmt(visibles.length)}; se ven {TOPE_DE_FILAS}. Busca para dar con una concreta.</p>
          )}
          {porReglas && quitadas.length > 0 && (
            <p className="flex items-center gap-2 font-sans text-caption text-ink-3">
              {quitadas.length === 1 ? '1 quitada a mano.' : `${quitadas.length} quitadas a mano.`}
              <button type="button" onClick={() => setQuitadas([])} className="font-bold text-accent-ink hover:text-ink">Recuperarlas</button>
            </p>
          )}
          <button type="button" onClick={() => setBuscando(!buscando)} aria-expanded={buscando} className={ENLACE}>
            <Icon name="add" size="s" />{porReglas ? 'Receta suelta (aunque no cumpla las reglas)' : 'Añadir recetas'}
          </button>
          {buscando && (
            <div className="space-y-1 rounded-surface border border-hairline p-2">
              <input
                type="search"
                autoFocus
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
                placeholder="Buscar receta para añadir"
                aria-label="Buscar receta para añadir al paquete"
                className="w-full bg-bg border border-control-line rounded-control px-3 min-h-[40px] font-sans text-body-s text-ink focus:outline-none focus:border-accent"
              />
              {busqueda.trim().length >= 2 && resultados.length === 0 && (
                <p className="px-1 py-2 font-sans text-caption text-ink-3">Ninguna receta con ese nombre fuera del paquete.</p>
              )}
              {resultados.map(r => (
                <button key={r.id} type="button" onClick={() => anadir(r.id)} aria-label={`Añadir ${r.name}`}
                  className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left hover:bg-surface">
                  <span className="min-w-0 flex-1 truncate font-sans text-caption text-ink">{r.name}</span>
                  <span className="flex-shrink-0 font-mono text-caption text-ink-3">{(r.intakeTypes ?? []).map(c => NOMBRE_DE_COMIDA[c]?.toLowerCase()).filter(Boolean).join(', ')}</span>
                  <Icon name="add" size="s" className="flex-shrink-0 text-ink-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/* ── Las reglas: cómo son las recetas que entran solas ─────────────────────── */

function Alimentos({ titulo, valores, onChange, placeholder }: { titulo: string; valores: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [texto, setTexto] = useState('');
  const anadir = () => {
    const t = texto.trim().toLowerCase();
    if (t && !valores.includes(t)) onChange([...valores, t]);
    setTexto('');
  };
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <p className={TITULILLO}>{titulo}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {valores.map(v => (
          <span key={v} className="flex items-center gap-1 rounded-chip border border-hairline bg-bg py-1 pl-2.5 pr-1.5 font-sans text-caption text-ink">
            {v}
            <button type="button" aria-label={`Quitar ${v}`} onClick={() => onChange(valores.filter(x => x !== v))} className="text-ink-3 hover:text-ink"><Icon name="close" size="s" /></button>
          </span>
        ))}
        <input value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); anadir(); } }} onBlur={anadir}
          placeholder={placeholder} aria-label={titulo}
          className="w-28 rounded-control border border-control-line bg-bg px-2 py-1 font-sans text-caption text-ink focus:border-accent focus:outline-none" />
      </div>
    </div>
  );
}

function BloqueReglas({ reglas: g, onChange, enLaLista, listaPropia }: {
  reglas: ReglasDePaquete; onChange: (parche: Partial<ReglasDePaquete>) => void;
  /** Cuántas recetas tiene la lista del menú del coach, y si es suya o son las Rápidas. */
  enLaLista: number; listaPropia: boolean;
}) {
  const platos = g.platos ?? [];
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className={TITULILLO}>De dónde salen</p>
        <div role="radiogroup" aria-label="De dónde salen" className="flex flex-wrap gap-1.5">
          <button type="button" role="radio" aria-checked={!!g.soloLista} onClick={() => onChange({ soloLista: true })} className={pildora(!!g.soloLista)}>
            <Icon name="checklist" size="s" />Solo mi lista del menú
          </button>
          <button type="button" role="radio" aria-checked={!g.soloLista} onClick={() => onChange({ soloLista: undefined })} className={pildora(!g.soloLista)}>Todo el recetario</button>
        </div>
        <p className="font-sans text-caption text-ink-3">
          {g.soloLista
            ? (listaPropia
              ? `Tu lista del menú: ${fmt(enLaLista)} recetas, las que has revisado en Biblioteca › Recetas.`
              : `Aún no tienes lista propia: cuentan las Rápidas (${fmt(enLaLista)}).`)
            : 'Entra cualquier receta del recetario que cumpla, también las que no has revisado.'}
        </p>
      </div>
      <div className="space-y-1.5">
        <p className={TITULILLO}>Tiempo</p>
        <div className="flex flex-wrap gap-1.5">
          <div role="radiogroup" aria-label="Tiempo" className="contents">
            <button type="button" role="radio" aria-checked={g.maxMin == null} onClick={() => onChange({ maxMin: undefined })} className={pildora(g.maxMin == null)}>Cualquiera</button>
            {TOPES_DE_MINUTOS.map(m => (
              <button key={m} type="button" role="radio" aria-checked={g.maxMin === m} onClick={() => onChange({ maxMin: m })} className={pildora(g.maxMin === m)}>
                <Icon name="bolt" size="s" />Hasta {m} min
              </button>
            ))}
          </div>
          <button type="button" aria-pressed={!!g.tupper} onClick={() => onChange({ tupper: !g.tupper })} className={pildora(!!g.tupper)}>De tupper</button>
        </div>
        {g.maxMin != null && g.maxMin <= 15 && (
          <p className="font-sans text-caption text-ink-3">Hasta 15 minutos solo entran las que traen sus minutos de verdad, no las estimadas (~).</p>
        )}
      </div>
      <div className="space-y-1.5">
        <p className={TITULILLO}>Sabor</p>
        <div role="radiogroup" aria-label="Sabor" className="flex flex-wrap gap-1.5">
          {([[undefined, 'Cualquiera'], ['dulce', 'Dulce'], ['salado', 'Salado']] as const).map(([v, texto]) => (
            <button key={texto} type="button" role="radio" aria-checked={g.sabor === v} onClick={() => onChange({ sabor: v })} className={pildora(g.sabor === v)}>{texto}</button>
          ))}
        </div>
        {g.sabor && (
          <p className="font-sans text-caption text-ink-3">Se estima por el tipo de plato y lo que lleva. Si alguna se cuela, quítala de la lista; si falta, fíjala.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <p className={TITULILLO}>Tipo de plato</p>
        <div className="flex flex-wrap gap-1.5">
          {DISH_TYPES.filter(d => d.id !== 'otro').map(d => {
            const activo = platos.includes(d.id);
            return (
              <button key={d.id} type="button" aria-pressed={activo} onClick={() => onChange({ platos: activo ? platos.filter(x => x !== d.id) : [...platos, d.id] })} className={pildora(activo)}>
                {d.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <Alimentos titulo="Que lleve" valores={g.con ?? []} onChange={con => onChange({ con })} placeholder="leche, avena…" />
        <Alimentos titulo="Que no lleve" valores={g.sin ?? []} onChange={sin => onChange({ sin })} placeholder="huevo…" />
      </div>
    </div>
  );
}
