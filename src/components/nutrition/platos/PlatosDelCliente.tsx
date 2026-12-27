import React, { useMemo, useState } from 'react';
import type { Macros } from '../../../types';
import {
  adaptadoA, conGramos, ingredienteDe, totalDelPlato,
  type IngredienteDelPlato, type PlatoDelCliente,
} from '../../../utils/platoDelCliente';
import { buscarEnCatalogo, nombreDeAlimento, type AlimentoCatalogo } from '../../../utils/catalogoAlimentos';
import { Button, Chip, Icon, Input, PanelLateral, SearchField } from '../../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   «Platos de [cliente]» (12-2026)

   El cliente cuenta lo que come (un audio, el alta); eso se monta como platos
   SUYOS que el menú adapta a cada comida. Aquí el coach los ve, los crea y los
   retoca: una casilla por comida con lo que dijo, el objetivo de esa comida y
   cómo le queda cada plato ya adaptado. El editor es el mismo panel lateral del
   plato del menú. Solo pinta: los datos los trae `PlatosDelAtleta`.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface ComidaDelCliente {
  slot: number;
  nombre: string;
  /** Lo que le toca en esa comida; sin dieta no hay con qué comparar. */
  objetivo?: Macros;
  /** Lo que dijo que come siempre en esa comida (su alta). */
  dice?: string;
}

interface Props {
  nombre: string;
  platos: PlatoDelCliente[];
  comidas: ComidaDelCliente[];
  catalogo: readonly AlimentoCatalogo[];
  /** Lo que ha contado por audio o por escrito, ya en texto. */
  loQueCuenta: string;
  onLoQueCuenta: (t: string) => void;
  /** Le pide al asistente que saque platos de ese texto. */
  onPedirAlAsistente: () => void;
  pidiendo?: boolean;
  /** Platos que propone el asistente, a la espera de que el coach los apruebe. */
  propuestos: PlatoDelCliente[];
  onAprobar: (p: PlatoDelCliente) => void;
  onDescartar: (p: PlatoDelCliente) => void;
  /** `desde`: el plato propuesto del que sale, si se ha retocado antes de aprobarlo. */
  /** Devuelve `false` si no se ha podido: el editor sigue abierto con lo escrito. */
  onGuardar: (p: PlatoDelCliente, desde?: PlatoDelCliente) => void | boolean | Promise<void | boolean>;
  onBorrar: (p: PlatoDelCliente) => void | boolean | Promise<void | boolean>;
  /** Recetas suyas del diario sin ingredientes enlazados: no se pueden adaptar. */
  sinEnlazar?: { id: string; nombre: string }[];
  /** Propuestas del asistente que no caben aquí (se revisan en su chat). */
  otrasPropuestas?: number;
  /** Encima de las casillas (p. ej. elegir contra qué dieta se compara). */
  children?: React.ReactNode;
}

const BOTON_PASO = 'w-9 h-9 rounded-control bg-surface border border-hairline text-ink-2 hover:text-ink text-body-s font-bold flex items-center justify-center disabled:opacity-40';
const red = (n: number) => Math.round(n);
const macrosCortos = (m: Macros) => `${red(m.kcal)} kcal · P ${red(m.p)} · HC ${red(m.hc)} · G ${red(m.g)}`;
const NOMBRE_COMIDA: Record<number, string> = { 1: 'Desayuno', 2: 'Media mañana', 3: 'Comida', 4: 'Merienda', 5: 'Cena' };
const comidasDe = (p: PlatoDelCliente) => (p.comidas.length > 0 ? p.comidas.map(c => NOMBRE_COMIDA[c] ?? `Comida ${c}`).join(', ') : 'Cualquier comida');
const VACIO: PlatoDelCliente = { nombre: '', comidas: [], ingredientes: [], delCoach: true };

/** «Se adapta» si algún ingrediente se ajusta; «Siempre igual» si no. */
function Etiquetas({ p }: { p: PlatoDelCliente }) {
  const adapta = p.ingredientes.some(i => i.ajustable);
  return (
    <span className="flex flex-wrap gap-1">
      <span className={`text-caption font-mono px-2 rounded-control border ${adapta ? 'text-success bg-success/10 border-success/20' : 'text-ink-2 bg-raised border-hairline'}`}>{adapta ? 'Se adapta' : 'Siempre igual'}</span>
      <span className="text-caption font-mono text-ink-2 bg-raised border border-hairline px-2 rounded-control">{p.delCoach ? 'Se lo dejaste tú' : 'Lo creó él'}</span>
    </span>
  );
}

/** Cómo le queda el plato en esa comida: «481/480 kcal ✓» y los gramos que cambian. */
function ComoLeQueda({ p, comida, detalle }: { p: PlatoDelCliente; comida: ComidaDelCliente & { objetivo: Macros }; detalle?: boolean }) {
  const a = useMemo(() => adaptadoA(p, comida.objetivo), [p, comida]);
  const dif = red(a.total.kcal - comida.objetivo.kcal);
  const ok = a.encaja || Math.abs(dif) <= Math.max(30, comida.objetivo.kcal * 0.06);
  const cambian = p.ingredientes.map((i, n) => ({ i, g: a.gramos[n] })).filter(x => x.g !== x.i.gramos);
  return (
    <div>
      <p className={`font-mono text-caption ${ok ? 'text-success' : 'text-accent-ink'}`}>
        {red(a.total.kcal)}/{red(comida.objetivo.kcal)} kcal{ok ? ' ✓' : ` · ${dif > 0 ? 'se pasa' : 'le faltan'} ${Math.abs(dif)}`}
        <span className="text-ink-3"> · P {red(a.total.p)}/{red(comida.objetivo.p)} · HC {red(a.total.hc)}/{red(comida.objetivo.hc)} · G {red(a.total.g)}/{red(comida.objetivo.g)}</span>
      </p>
      {detalle && (
        <p className="font-sans text-caption text-ink-2 mt-1">
          {a.rigido ? 'Ningún ingrediente se ajusta: le sale siempre con estos gramos.'
            : cambian.length === 0 ? (ok ? 'Con estos gramos ya le cuadra.' : '')
            : cambian.map(x => `${x.i.nombre} ${x.i.gramos} → ${x.g} g`).join(' · ')}
          {!ok && `${a.rigido || cambian.length === 0 ? ' ' : '. '}${dif < 0 ? 'Lo que falta lo completa el menú con extras de esa comida.' : 'Se pasa: baja algún ingrediente fijo o déjalo para otra comida.'}`}
        </p>
      )}
    </div>
  );
}

/* ── El editor: panel lateral ──────────────────────────────────────────────── */

function EditorDePlato({ inicial, comidas, catalogo, onGuardar, onBorrar, onClose }: {
  inicial: PlatoDelCliente; comidas: ComidaDelCliente[]; catalogo: readonly AlimentoCatalogo[];
  onGuardar: (p: PlatoDelCliente) => void | Promise<void>; onBorrar?: (p: PlatoDelCliente) => void; onClose: () => void; key?: React.Key;
}) {
  const [p, setP] = useState<PlatoDelCliente>(inicial);
  const [busca, setBusca] = useState('');
  const [para, setPara] = useState<number>(inicial.comidas[0] ?? comidas[0]?.slot ?? 1);
  const total = totalDelPlato(p.ingredientes);
  const elegida = comidas.find(c => c.slot === para) ?? comidas[0];
  const comida = elegida?.objetivo ? { ...elegida, objetivo: elegida.objetivo } : undefined;
  const encontrados = useMemo(() => (busca.trim().length >= 2 ? buscarEnCatalogo([...catalogo], busca, 8) : []), [busca, catalogo]);
  const mover = (n: number, f: (i: IngredienteDelPlato) => IngredienteDelPlato) => setP(x => ({ ...x, ingredientes: x.ingredientes.map((i, k) => (k === n ? f(i) : i)) }));
  const paso = (i: IngredienteDelPlato) => (i.porCien.g >= 80 ? 1 : i.gramos < 60 ? 5 : i.gramos < 200 ? 10 : 25);
  const listo = p.nombre.trim().length > 0 && p.ingredientes.length > 0;
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => { setGuardando(true); try { await onGuardar(p); } finally { setGuardando(false); } };

  return (
    <PanelLateral open onClose={onClose} title={inicial.id ? inicial.nombre : 'Plato nuevo'}>
      <div className="space-y-5">
        <div className="bg-bg border border-hairline rounded-control p-4 space-y-2 sticky top-0 z-[1]">
          <div className="flex items-baseline justify-between">
            <p className="font-mono text-caption text-ink-2 uppercase tracking-wider">El plato tal cual</p>
            <p className="font-mono text-caption text-ink font-bold">{macrosCortos(total)}</p>
          </div>
          {comida && p.ingredientes.length > 0 && (
            <div className="border-t border-hairline pt-2 space-y-1">
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-caption text-ink-2 uppercase tracking-wider mr-1">Así le queda en</span>
                {comidas.filter(c => c.objetivo).map(c => <Chip key={c.slot} selected={c.slot === comida.slot} onClick={() => setPara(c.slot)}>{c.nombre}</Chip>)}
              </div>
              <ComoLeQueda p={p} comida={comida} detalle />
            </div>
          )}
        </div>

        <Input label="Nombre del plato" value={p.nombre} onChange={v => setP(x => ({ ...x, nombre: v }))} placeholder="Leche con cereales y proteína" />

        <div>
          <p className="font-mono text-caption text-ink-3 uppercase mb-2">Para qué comidas</p>
          <div className="flex flex-wrap gap-1">
            {comidas.map(c => {
              const esta = p.comidas.includes(c.slot);
              return <Chip key={c.slot} selected={esta} onClick={() => setP(x => ({ ...x, comidas: esta ? x.comidas.filter(s => s !== c.slot) : [...x.comidas, c.slot] }))}>{c.nombre}</Chip>;
            })}
          </div>
          {p.comidas.length === 0 && <p className="font-sans text-caption text-ink-3 mt-1">Sin marcar, vale para cualquiera.</p>}
        </div>

        <div>
          <p className="font-mono text-caption text-ink-3 uppercase mb-2">Ingredientes</p>
          <ul>
            {p.ingredientes.map((i, n) => (
              <li key={`${i.alimentoId}-${n}`} className="py-2 border-b border-hairline">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-label font-sans text-ink flex-1 pr-2">{i.nombre}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <button className={BOTON_PASO} onClick={() => mover(n, x => conGramos(x, x.gramos - paso(x)))} disabled={i.gramos <= 1} title="Menos">−</button>
                    <label className="flex items-center font-mono text-caption text-ink-2">
                      <input type="number" inputMode="numeric" value={i.gramos} min={1} aria-label={`Gramos de ${i.nombre}`}
                        onChange={e => { const g = Number(e.target.value); if (Number.isFinite(g) && g > 0) mover(n, x => conGramos(x, g)); }}
                        className="w-12 bg-transparent text-right font-mono text-caption focus:outline-none [appearance:textfield]" />g
                    </label>
                    <button className={BOTON_PASO} onClick={() => mover(n, x => conGramos(x, x.gramos + paso(x)))} title="Más">+</button>
                    <button onClick={() => setP(x => ({ ...x, ingredientes: x.ingredientes.filter((_, k) => k !== n) }))} title="Quitar del plato" className="w-9 h-9 flex items-center justify-center text-ink-3 hover:text-ink">
                      <Icon name="close" size="s" />
                    </button>
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <div role="group" aria-label={`Papel de ${i.nombre}`} className="flex p-0.5 gap-0.5 rounded-control bg-raised">
                    {([[false, 'Fijo'], [true, 'Se ajusta']] as const).map(([v, etq]) => (
                      <button key={etq} type="button" aria-pressed={i.ajustable === v} onClick={() => mover(n, x => ({ ...x, ajustable: v }))}
                        className={`min-h-[28px] px-2.5 rounded-control font-sans text-caption transition-colors ${i.ajustable === v ? 'bg-surface text-ink font-bold shadow-sm' : 'text-ink-2 hover:text-ink'}`}>{etq}</button>
                    ))}
                  </div>
                  <span className="font-mono text-caption text-ink-3">{i.ajustable ? `entre ${i.min} y ${i.max} g` : `siempre ${i.gramos} g`}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-2 space-y-1">
            <SearchField label="Añadir un alimento" placeholder="Leche, cereales, pollo…" value={busca} onChange={setBusca} onCancel={() => setBusca('')} />
            {encontrados.map(a => (
              <button key={a.id} onClick={() => { setP(x => ({ ...x, ingredientes: [...x.ingredientes, ingredienteDe(a, a.unidad?.gramos ?? 100)] })); setBusca(''); }}
                className="w-full flex items-center justify-between gap-3 px-2 py-2 text-left hover:bg-raised rounded-control transition-colors">
                <span className="font-sans text-label text-ink truncate">{nombreDeAlimento(a)}</span>
                <span className="font-mono text-caption text-ink-3 shrink-0">{red(a.porCien.kcal)} kcal / 100 g</span>
              </button>
            ))}
            {busca.trim().length >= 2 && encontrados.length === 0 && <p className="font-sans text-caption text-ink-3 text-center py-2">Ningún alimento con ese nombre.</p>}
          </div>
        </div>
      </div>
      <div className="sticky bottom-[-1.5rem] -mb-6 mt-5 bg-raised border-t border-hairline py-4 flex flex-wrap items-center gap-2">
        <Button size="s" variant="primary" disabled={!listo} loading={guardando} onClick={guardar}>Guardar plato</Button>
        <Button size="s" variant="ghost" onClick={onClose}>Cancelar</Button>
        {inicial.id && onBorrar && <Button size="s" variant="ghost" icon="delete" onClick={() => onBorrar(inicial)}>Borrar</Button>}
      </div>
    </PanelLateral>
  );
}

/* ── Piezas de la lista ────────────────────────────────────────────────────── */

function FilaDePlato({ p, onAbrir, comida }: { p: PlatoDelCliente; onAbrir: () => void; comida?: ComidaDelCliente; key?: React.Key }) {
  return (
    <button type="button" onClick={onAbrir} className="w-full text-left rounded-control bg-bg border border-hairline px-3 py-2 hover:border-strong transition-colors">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-sans font-bold text-label text-ink truncate">{p.nombre}</span>
          <span className="block font-mono text-caption text-ink-3 truncate">{p.ingredientes.map(i => `${i.gramos} g ${i.nombre.toLowerCase()}`).join(' · ')}</span>
        </span>
        <Icon name="chevron_right" size="s" className="text-ink-3 shrink-0 mt-1" />
      </div>
      <div className="mt-1">
        {comida?.objetivo ? <ComoLeQueda p={p} comida={{ ...comida, objetivo: comida.objetivo }} /> : <p className="font-mono text-caption text-ink-2">{comidasDe(p)} · {macrosCortos(totalDelPlato(p.ingredientes))}</p>}
      </div>
      <div className="mt-1"><Etiquetas p={p} /></div>
    </button>
  );
}

function Propuesto({ p, onAprobar, onDescartar, onAbrir }: { p: PlatoDelCliente; onAprobar: () => void; onDescartar: () => void; onAbrir: () => void; key?: React.Key }) {
  return (
    <div className="rounded-control border border-accent-line bg-accent/5 px-3 py-2 space-y-1">
      <p className="font-sans font-bold text-label text-ink">{p.nombre}</p>
      <p className="font-mono text-caption text-ink-3">{p.ingredientes.map(i => `${i.gramos} g ${i.nombre.toLowerCase()}`).join(' · ')}</p>
      <p className="font-mono text-caption text-ink-2">{comidasDe(p)} · {macrosCortos(totalDelPlato(p.ingredientes))}</p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button size="s" variant="primary" onClick={onAprobar}>Aprobar</Button>
        <Button size="s" variant="secondary" onClick={onAbrir}>Retocar antes</Button>
        <Button size="s" variant="ghost" onClick={onDescartar}>Descartar</Button>
      </div>
    </div>
  );
}

function LoQueCuenta({ nombre, valor, onChange, onPedir, pidiendo, filas = 4 }: { nombre: string; valor: string; onChange: (t: string) => void; onPedir: () => void; pidiendo?: boolean; filas?: number }) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1 font-sans text-caption font-bold text-ink"><Icon name="mic" size="s" className="text-accent-ink" />Lo que te ha contado {nombre}</p>
      <textarea value={valor} onChange={e => onChange(e.target.value)} rows={filas}
        placeholder="Pega aquí lo que te ha dicho en el audio: qué desayuna, qué suele comer y cenar, qué no perdona…"
        className="w-full rounded-control bg-field border border-hairline px-3 py-2 font-sans text-label text-ink placeholder:text-ink-3 focus:outline-none focus:border-accent" />
      <Button size="s" variant="secondary" icon="auto_awesome" loading={pidiendo} disabled={valor.trim().length < 10} onClick={onPedir}>Pedírselo al asistente</Button>
    </div>
  );
}

/* ── El bloque ─────────────────────────────────────────────────────────────── */

export default function PlatosDelCliente(props: Props) {
  const { nombre, platos, comidas, catalogo, propuestos, sinEnlazar = [], otrasPropuestas = 0 } = props;
  const [abierto, setAbierto] = useState<{ plato: PlatoDelCliente; propuesto?: PlatoDelCliente } | null>(null);
  const nuevo = (slot?: number) => setAbierto({ plato: { ...VACIO, comidas: slot ? [slot] : [] } });

  const editor = abierto && (
    <EditorDePlato
      key={abierto.plato.id ?? abierto.plato.nombre ?? 'nuevo'}
      inicial={abierto.plato} comidas={comidas} catalogo={catalogo}
      onGuardar={async p => { if (await props.onGuardar(p, abierto.propuesto) !== false) setAbierto(null); }}
      onBorrar={abierto.plato.id ? async p => { if (await props.onBorrar(p) !== false) setAbierto(null); } : undefined}
      onClose={() => setAbierto(null)}
    />
  );
  const listaDePropuestos = propuestos.length > 0 && (
    <div className="space-y-2">
      <p className="font-sans text-caption font-bold text-ink">El asistente propone {propuestos.length === 1 ? 'este plato' : `estos ${propuestos.length} platos`}</p>
      {propuestos.map(p => <Propuesto key={p.nombre} p={p} onAprobar={() => props.onAprobar(p)} onDescartar={() => props.onDescartar(p)} onAbrir={() => setAbierto({ plato: p, propuesto: p })} />)}
    </div>
  );
  const cuenta = <LoQueCuenta nombre={nombre} valor={props.loQueCuenta} onChange={props.onLoQueCuenta} onPedir={props.onPedirAlAsistente} pidiendo={props.pidiendo} filas={3} />;
  const cabecera = (
    <div className="flex items-baseline justify-between gap-2">
      <h4 className="font-sans font-bold text-label text-ink">Platos de {nombre} <span className="font-mono font-normal text-ink-3">{platos.length}</span></h4>
      <button onClick={() => nuevo()} className="flex items-center gap-1 text-caption font-mono text-data hover:text-ink transition-colors"><Icon name="add" size="s" />Plato nuevo</button>
    </div>
  );
  const pie = <p className="font-sans text-caption text-ink-2">Siempre en su plan y como favoritos: el menú los tiene en cuenta y ajusta los gramos a cada comida.</p>;

  const sinComida = platos.filter(p => p.comidas.length === 0);
  const fuera = platos.filter(p => p.comidas.length > 0 && !p.comidas.some(s => comidas.some(c => c.slot === s)));
  return (
    <section aria-label={`Platos de ${nombre}`} className="bg-surface border border-accent-line rounded-surface p-4 space-y-3">
      {cabecera}
      {pie}
      {props.children}
      <div className="grid gap-3 sm:grid-cols-2">
        {comidas.map(c => {
          const suyos = platos.filter(p => p.comidas.includes(c.slot) || p.comidas.length === 0);
          return (
            <div key={c.slot} className="rounded-control border border-hairline bg-raised p-3 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-sans font-bold text-label text-ink">{c.nombre}</p>
                {c.objetivo && <p className="font-mono text-caption text-ink-2">{macrosCortos(c.objetivo)}</p>}
              </div>
              {c.dice && <p className="font-sans text-caption text-ink-2">Dice que come: «{c.dice}»</p>}
              {suyos.map(p => <FilaDePlato key={p.id} p={p} comida={c} onAbrir={() => setAbierto({ plato: p })} />)}
              {suyos.length === 0 && <p className="font-sans text-caption text-warning">Sin ningún plato suyo: le saldrán recetas del recetario.</p>}
              <button onClick={() => nuevo(c.slot)} className="flex items-center gap-1 text-caption font-mono text-data hover:text-ink transition-colors"><Icon name="add" size="s" />Plato para {c.nombre.toLowerCase()}</button>
            </div>
          );
        })}
      </div>
      {sinComida.length > 0 && <p className="font-sans text-caption text-ink-3">{sinComida.length === 1 ? '1 plato vale' : `${sinComida.length} platos valen`} para cualquier comida y {sinComida.length === 1 ? 'sale' : 'salen'} en todas.</p>}
      {fuera.length > 0 && (
        <div className="space-y-2">
          <p className="font-sans text-caption font-bold text-ink">Para comidas que ahora no hace</p>
          {fuera.map(p => <FilaDePlato key={p.id} p={p} onAbrir={() => setAbierto({ plato: p })} />)}
        </div>
      )}
      {sinEnlazar.length > 0 && (
        <p className="font-sans text-caption text-ink-3">
          {sinEnlazar.length === 1 ? 'Una receta suya' : `${sinEnlazar.length} recetas suyas`} del diario sin ingredientes enlazados (no se {sinEnlazar.length === 1 ? 'adapta' : 'adaptan'}): {sinEnlazar.map(r => r.nombre).join(', ')}.
        </p>
      )}
      {listaDePropuestos}
      {otrasPropuestas > 0 && <p className="font-sans text-caption text-ink-2">{otrasPropuestas === 1 ? 'Hay otra propuesta de receta suya' : `Hay otras ${otrasPropuestas} propuestas de recetas suyas`} por revisar en el chat del asistente.</p>}
      <div className="border-t border-hairline pt-3">{cuenta}</div>
      {editor}
    </section>
  );
}
