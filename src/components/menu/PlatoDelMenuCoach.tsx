import React, { useMemo, useState } from 'react';
import type { Macros, MenuComplement, MenuDay, MenuMeal, Recipe } from '../../types';
import {
  conIngrediente, conRacion, ingredientesDeReceta, ingredientesVariables, racionDe, racionesPosibles,
  cambiosDeIngredientes, type IngredienteVariable,
} from '../../utils/reajusteDelAtleta';
import { macrosDeAcompanamiento, macrosDeLaComida, macrosDelDiaDeMenu, objetivoDeLaComida, objetivoDelDiaDeMenu } from '../../utils/menuMacros';
import { esExtraDelCatalogo, extraDeCatalogo, textoDeExtra } from '../../utils/extrasDelCatalogo';
import { buscarEnCatalogo, nombreDeAlimento, type AlimentoCatalogo } from '../../utils/catalogoAlimentos';
import { Button, Icon, Input, PanelLateral, SearchField } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   El plato de un menú, abierto por el coach (12-2026)

   Dani: «en el desayuno, leche con proteína… darle clic y poder editarla, y que
   me salgan los valores que estoy tocando y lo que le queda pendiente».

   Panel lateral (elegido el 23-12 entre tres): el menú sigue a la vista y el
   panel enseña el día entero, comida a comida. La lógica de mover gramos y
   ración es la del atleta (`reajusteDelAtleta`); lo que se guarda queda como lo
   pautado (`platoDelCoach`). NO recoloca el resto del día: el coach ve lo que
   queda y decide.
   ═══════════════════════════════════════════════════════════════════════════ */

export type AlcanceDeGuardado = 'dia' | 'semana';

interface Props {
  dia: MenuDay;
  meal: MenuMeal;
  recipe: Recipe | undefined;
  catalogo: readonly AlimentoCatalogo[];
  /** Cuántos días más de la semana llevan este mismo plato. */
  otrosDias: number;
  nombreDelDia: string;
  onGuardar: (plato: MenuMeal, alcance: AlcanceDeGuardado) => void;
  /** Guarda el plato, tal como queda, entre las recetas del atleta. Sin él no se ofrece. */
  onComoPlatoSuyo?: (plato: MenuMeal, nombre: string) => Promise<void>;
  onClose: () => void;
}

const BOTON_PASO = 'w-9 h-9 rounded-control bg-surface border border-hairline text-ink-2 hover:text-ink text-body-s font-bold flex items-center justify-center disabled:opacity-40';
const red = (n: number) => Math.round(n);

/** Lo que toca el coach no es «ración del atleta». */
function delCoach(m: MenuMeal): MenuMeal {
  const { racionDelAtleta: _r, ...resto } = m;
  void _r;
  return { ...resto, kcal: Math.round(macrosDeLaComida(resto).kcal) };
}

function tono(valor: number, objetivo: number): 'ok' | 'pasa' | 'falta' {
  if (objetivo <= 0) return 'falta';
  if (valor > objetivo * 1.05) return 'pasa';
  return Math.abs(valor - objetivo) <= objetivo * 0.05 ? 'ok' : 'falta';
}
const COLOR_TEXTO = { ok: 'text-success', pasa: 'text-danger', falta: 'text-ink' } as const;
const COLOR_BARRA = { ok: 'bg-success', pasa: 'bg-danger', falta: 'bg-accent' } as const;

/** Las tres barras de «Plan en vivo» del editor de dietas, con otro título. */
function Barras({ titulo, lleva, objetivo }: { titulo: string; lleva: Macros; objetivo: Macros | null }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <p className="font-mono text-caption text-ink-2 uppercase tracking-wider">{titulo}</p>
        <p className="font-mono text-caption text-ink-2 uppercase tracking-wider">
          Total <span className={`font-bold ${objetivo ? COLOR_TEXTO[tono(lleva.kcal, objetivo.kcal)] : 'text-ink'}`}>{red(lleva.kcal)}{objetivo ? `/${red(objetivo.kcal)}` : ''}</span> kcal
        </p>
      </div>
      <div className="grid grid-cols-3 gap-x-2 gap-y-3">
        {([['P', lleva.p, objetivo?.p ?? 0], ['HC', lleva.hc, objetivo?.hc ?? 0], ['G', lleva.g, objetivo?.g ?? 0]] as const).map(([etq, v, o]) => {
          const t = tono(v, o);
          const pct = o > 0 ? Math.min(100, (v / o) * 100) : (v > 0 ? 100 : 0);
          return (
            <div key={etq}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-caption font-mono font-bold text-ink-2">{etq}</span>
                <span className={`text-caption font-mono font-bold ${COLOR_TEXTO[t]}`}>{red(v)}{o > 0 ? `/${red(o)}` : ''} g{t === 'ok' ? ' ✓' : t === 'pasa' ? ' !' : ''}</span>
              </div>
              <div className="h-1 w-full bg-track rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-[width] duration-300 ${COLOR_BARRA[t]}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** «Al día le quedan 120 kcal · P 8 · HC 14 · G 2 g» (o lo que se pasa). */
function LoQueQueda({ queda }: { queda: Macros }) {
  const k = red(queda.kcal);
  const cuadra = Math.abs(k) < 10;
  const trozo = (etq: string, n: number) => `${etq} ${red(n) > 0 ? '' : red(n) < 0 ? '+' : ''}${Math.abs(red(n))}`;
  return (
    <p className={`flex items-center gap-1 font-mono text-caption ${cuadra ? 'text-success' : k < 0 ? 'text-danger' : 'text-accent-ink'}`}>
      <Icon name={cuadra ? 'check_circle' : 'info'} size="s" />
      {cuadra ? 'El día cuadra' : k > 0 ? `Al día le quedan ${k} kcal` : `El día se pasa ${-k} kcal`}
      {!cuadra && <span className="text-ink-2">· {k > 0 ? 'faltan' : 'sobran'} {trozo('P', queda.p)} · {trozo('HC', queda.hc)} · {trozo('G', queda.g)} g</span>}
    </p>
  );
}

export default function PlatoDelMenuCoach({ dia, meal, recipe, catalogo, otrosDias, nombreDelDia, onGuardar, onComoPlatoSuyo, onClose }: Props) {
  const [prueba, setPrueba] = useState<MenuMeal>(meal);
  const [busca, setBusca] = useState('');
  const [anadiendo, setAnadiendo] = useState(false);
  const [nombreSuyo, setNombreSuyo] = useState<string | null>(null);
  const [guardandoSuyo, setGuardandoSuyo] = useState(false);

  const r = useMemo(() => ingredientesDeReceta(recipe), [recipe]);
  const variables = useMemo(() => new Map((r ? ingredientesVariables(prueba, r) : []).map(v => [v.n, v])), [prueba, r]);
  const raciones = useMemo(() => racionesPosibles(meal), [meal]);
  const racion = racionDe(prueba);

  const objetivoDia = objetivoDelDiaDeMenu(dia);
  const llevaDia = macrosDelDiaDeMenu({ meals: dia.meals.map(m => (m.id === meal.id ? prueba : m)) });
  const queda: Macros = { kcal: objetivoDia.kcal - llevaDia.kcal, p: objetivoDia.p - llevaDia.p, hc: objetivoDia.hc - llevaDia.hc, g: objetivoDia.g - llevaDia.g };

  const cambios = useMemo(() => (r ? cambiosDeIngredientes(meal, prueba, r) : []), [meal, prueba, r]);
  const tocado = JSON.stringify(prueba) !== JSON.stringify(meal);

  const ponerGramos = (v: IngredienteVariable, g: number) => {
    if (!r || !Number.isFinite(g)) return;
    setPrueba(p => delCoach(conIngrediente(p, r, v.n, Math.max(0, Math.min(v.max, Math.round(g))))));
  };
  const ponerRacion = (x: number) => setPrueba(p => delCoach(conRacion(p, x)));
  const ponerExtras = (f: (c: MenuComplement[]) => MenuComplement[]) => setPrueba(p => delCoach({ ...p, complements: f(p.complements ?? []) }));
  const moverExtra = (i: number, dir: 1 | -1) => ponerExtras(cs => cs.map((c, ci) => {
    if (ci !== i) return c;
    const a = catalogo.find(x => x.id === c.alimentoId);
    if (!a) return c;
    const paso = a.unidad ? a.unidad.gramos / 2 : 25;
    const g = Math.max(paso, (c.gramos ?? 0) + dir * paso);
    return { ...extraDeCatalogo(a, g), ...(c.obligatoria ? { obligatoria: true } : {}), ...(c.fijo ? { fijo: true } : {}), ...(c.delCoach ? { delCoach: true } : {}) };
  }));
  const encontrados = useMemo(() => (busca.trim().length >= 2 ? buscarEnCatalogo([...catalogo], busca, 8) : []), [busca, catalogo]);

  // ── Piezas comunes ─────────────────────────────────────────────────────────

  const filaRacion = raciones.length > 1 && (
    <div className="flex items-center justify-between gap-2 py-1 border-b border-hairline">
      <span className="text-label font-sans text-ink flex-1">Ración del plato</span>
      <span className="flex items-center gap-1 shrink-0">
        <button className={BOTON_PASO} disabled={raciones.indexOf(racion) <= 0} onClick={() => ponerRacion(raciones[raciones.indexOf(racion) - 1])} title="Menos ración">−</button>
        <span className={`font-mono text-caption min-w-12 text-center ${racion !== racionDe(meal) ? 'text-accent-ink font-semibold' : 'text-ink-2'}`}>×{racion}</span>
        <button className={BOTON_PASO} disabled={raciones.indexOf(racion) >= raciones.length - 1} onClick={() => ponerRacion(raciones[raciones.indexOf(racion) + 1])} title="Más ración">+</button>
      </span>
    </div>
  );

  const textos = recipe?.ingredientsText ?? [];
  const ingredientes = (
    <div>
      <p className="font-mono text-caption text-ink-3 uppercase mb-2">Ingredientes</p>
      <ul>
        {filaRacion && <li>{filaRacion}</li>}
        {textos.map((ing, n) => {
          const v = variables.get(n);
          const quitado = !!v && v.gramos === 0;
          return (
            <li key={n} className="py-1 border-b border-hairline last:border-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-label font-sans flex-1 pr-2">
                  {quitado
                    ? <><span className="text-ink-3 line-through">{ing.name}</span> <span className="text-accent-ink">· quitado</span></>
                    : <span className="text-ink">{ing.name}</span>}
                </span>
                {v ? (
                  <span className="flex items-center gap-1 shrink-0">
                    <button className={BOTON_PASO} onClick={() => ponerGramos(v, v.gramos - v.paso)} disabled={v.gramos <= 0} title={`${v.paso} g menos`}>−</button>
                    <label className={`flex items-center font-mono text-caption ${v.gramos !== v.pautado ? 'text-accent-ink font-semibold' : 'text-ink-2'}`}>
                      <input
                        type="number" inputMode="numeric" value={v.gramos} min={0} max={v.max}
                        onChange={e => ponerGramos(v, Number(e.target.value))}
                        aria-label={`Gramos de ${ing.name}`}
                        className="w-12 bg-transparent text-right font-mono text-caption focus:outline-none [appearance:textfield]"
                      />g
                    </label>
                    <button className={BOTON_PASO} onClick={() => ponerGramos(v, v.gramos + v.paso)} disabled={v.gramos >= v.max} title={`${v.paso} g más`}>+</button>
                    <button
                      onClick={() => ponerGramos(v, quitado ? v.pautado : 0)}
                      title={quitado ? 'Volver a ponerlo' : 'Quitar del plato'}
                      className="w-9 h-9 flex items-center justify-center text-ink-3 hover:text-ink"
                    ><Icon name={quitado ? 'undo' : 'close'} size="s" /></button>
                  </span>
                ) : (
                  <span className="font-mono text-caption text-ink-2 shrink-0">{Number.isFinite(ing.quantity) ? `${ing.quantity}g` : ''}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {!r && (
        <p className="font-sans text-caption text-ink-3 mt-2">
          Esta receta no tiene los ingredientes enlazados al catálogo: se le puede cambiar la ración y los extras, no los gramos de cada uno.
        </p>
      )}
    </div>
  );

  const extras = (
    <div>
      <p className="font-mono text-caption text-ink-3 uppercase mb-2">Extras de esta comida</p>
      <ul>
        {(prueba.complements ?? []).map((c, i) => (
          <li key={i} className="py-1 border-b border-hairline">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label font-sans text-ink flex-1 pr-2">
                {esExtraDelCatalogo(c) ? textoDeExtra(c) : `${c.quantity} · ${c.foodLabel}`}
                <span className="font-mono text-caption text-ink-3"> · {red(macrosDeAcompanamiento(c).kcal)} kcal</span>
              </span>
              <span className="flex items-center gap-1 shrink-0">
                {esExtraDelCatalogo(c) && <>
                  <button className={BOTON_PASO} onClick={() => moverExtra(i, -1)} title="Menos">−</button>
                  <span className="font-mono text-caption min-w-12 text-center text-ink-2">{c.gramos}g</span>
                  <button className={BOTON_PASO} onClick={() => moverExtra(i, 1)} title="Más">+</button>
                </>}
                <button onClick={() => ponerExtras(cs => cs.filter((_, ci) => ci !== i))} title="Quitar el extra" className="w-9 h-9 flex items-center justify-center text-ink-3 hover:text-ink">
                  <Icon name="close" size="s" />
                </button>
              </span>
            </div>
          </li>
        ))}
      </ul>
      {anadiendo ? (
        <div className="mt-2 space-y-1">
          <SearchField label="Buscar un alimento" placeholder="Plátano, pan, yogur…" value={busca} onChange={setBusca} onCancel={() => { setBusca(''); setAnadiendo(false); }} />
          {encontrados.map(a => (
            <button
              key={a.id}
              onClick={() => { ponerExtras(cs => [...cs, { ...extraDeCatalogo(a, a.unidad?.gramos ?? 100), delCoach: true }]); setBusca(''); setAnadiendo(false); }}
              className="w-full flex items-center justify-between gap-3 px-2 py-2 text-left hover:bg-raised rounded-control transition-colors"
            >
              <span className="font-sans text-label text-ink truncate">{nombreDeAlimento(a)}</span>
              <span className="font-mono text-caption text-ink-3 shrink-0">{a.unidad ? `1 ${a.unidad.nombre} · ` : '100 g · '}{red(a.porCien.kcal * (a.unidad?.gramos ?? 100) / 100)} kcal</span>
            </button>
          ))}
          {busca.trim().length >= 2 && encontrados.length === 0 && <p className="font-sans text-caption text-ink-3 text-center py-2">Ningún alimento con ese nombre.</p>}
        </div>
      ) : (
        <button onClick={() => setAnadiendo(true)} className="flex items-center gap-1 mt-2 text-caption font-mono text-data hover:text-ink transition-colors">
          <Icon name="add" size="s" />
          Añadir un alimento
        </button>
      )}
    </div>
  );

  const resumen = (cambios.length > 0 || racion !== racionDe(meal)) && (
    <p className="font-sans text-caption text-ink-2">
      {[racion !== racionDe(meal) ? `Ración ×${racionDe(meal)} → ×${racion}` : '', ...cambios.map(c => `${c.nombre} ${c.antes} → ${c.despues} g`)].filter(Boolean).join(' · ')}
    </p>
  );

  const guardarSuyo = async () => {
    if (!onComoPlatoSuyo || nombreSuyo === null) return;
    setGuardandoSuyo(true);
    try { await onComoPlatoSuyo(prueba, nombreSuyo); setNombreSuyo(null); } finally { setGuardandoSuyo(false); }
  };

  const botones = nombreSuyo !== null ? (
    <div className="space-y-2">
      <Input label="Nombre del plato suyo" value={nombreSuyo} onChange={setNombreSuyo} />
      <p className="font-sans text-caption text-ink-3">Se guarda con estos gramos entre sus platos: le sale en sus próximos menús y en su recetario.</p>
      <div className="flex items-center gap-2">
        <Button size="s" variant="primary" loading={guardandoSuyo} disabled={!nombreSuyo.trim()} onClick={() => void guardarSuyo()}>Guardar plato suyo</Button>
        <Button size="s" variant="ghost" onClick={() => setNombreSuyo(null)}>Cancelar</Button>
      </div>
    </div>
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="s" variant="primary" disabled={!tocado} onClick={() => onGuardar(prueba, 'dia')}>Guardar en el {nombreDelDia.toLowerCase()}</Button>
      {otrosDias > 0 && (
        <Button size="s" variant="secondary" disabled={!tocado} onClick={() => onGuardar(prueba, 'semana')}>
          En los {otrosDias + 1} días que lo lleva
        </Button>
      )}
      {onComoPlatoSuyo && r && <Button size="s" variant="ghost" icon="bookmark_add" onClick={() => setNombreSuyo(meal.recipeName)}>Guardar como plato suyo</Button>}
      {tocado && <Button size="s" variant="ghost" onClick={() => setPrueba(meal)}>Deshacer</Button>}
    </div>
  );

  return (
    <PanelLateral open onClose={onClose} title={`${meal.name} · ${meal.recipeName}`}>
      {/* El panel ya hace scroll: los números se quedan arriba y los botones abajo. */}
      <div>
        <div className="bg-bg border border-hairline rounded-control p-4 space-y-3 sticky top-0 z-[1]">
          <Barras titulo={`${nombreDelDia} entero`} lleva={llevaDia} objetivo={objetivoDia} />
          <ul className="pt-1">
            {dia.meals.map(m => {
              const es = m.id === meal.id;
              const lleva = macrosDeLaComida(es ? prueba : m);
              const obj = objetivoDeLaComida(m);
              return (
                <li key={m.id} className={`flex items-center justify-between gap-2 px-2 py-1 rounded-control ${es ? 'bg-accent/10 border border-accent/25' : ''}`}>
                  <span className={`font-sans text-caption truncate ${es ? 'text-ink font-bold' : 'text-ink-2'}`}>{m.name}{es ? ' · editando' : ''}</span>
                  <span className={`font-mono text-caption shrink-0 ${obj ? COLOR_TEXTO[tono(lleva.kcal, obj.kcal)] : 'text-ink-2'}`}>{red(lleva.kcal)}{obj ? `/${red(obj.kcal)}` : ''} kcal</span>
                </li>
              );
            })}
          </ul>
          <LoQueQueda queda={queda} />
        </div>
        <div className="py-4 space-y-5">{ingredientes}{extras}</div>
      </div>
      <div className="sticky bottom-[-1.5rem] -mb-6 bg-raised border-t border-hairline py-4 space-y-2">{resumen}{botones}</div>
    </PanelLateral>
  );
}
