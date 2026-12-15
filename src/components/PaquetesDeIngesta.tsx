import React, { useState } from 'react';
import type { WeekDay } from '../types';
import type { MealSlotSpec } from '../utils/menuEngine';
import { idsDePaqueteEn, type PaqueteDeRecetas } from '../utils/seleccionDeRecetas';
import { MIN_RECETAS_DE_LISTA } from '../utils/accesoARecetas';
import { comidasDePaquete, esDeLaComida } from '../utils/paquetesDeRecetas';
import {
  DIAS_SEMANA, INICIAL_DE_DIA, celdaDePerfil, conPaqueteEnIngesta, etiquetaDeDias, idsCerrados, modoDeRecetas, paquetesDeIngesta,
  perfilAplicado, resumenDeRecetas, sinPaqueteEnIngesta, type PerfilDeIngestas, type RecetasDeIngesta,
} from '../utils/ingestaPersonalizada';
import { Button, Icon, Sheet } from './ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Generador de menús › Ingestas › paquetes por comida (12-2026)

   Las piezas de IngestasDelMenu que tratan de paquetes: las fichas a la vista
   en la tarjeta de cada comida (versión B de las maquetas), el bloque del
   panel «A medida» donde se ponen con sus días, la tira de la semana (entre
   cuántas recetas rota cada día) y la hoja de perfiles con vista previa
   (versión B). Elegidas por Dani el 15-12. La lógica está en
   ingestaPersonalizada.ts y paquetesDeRecetas.ts.
   ═══════════════════════════════════════════════════════════════════════════ */

const pildora = (activa: boolean) =>
  `flex items-center gap-1 rounded-chip border px-2.5 py-1 font-sans text-caption font-bold ${activa ? 'bg-accent border-accent text-on-accent' : 'border-hairline text-ink-2 hover:text-ink hover:border-strong'}`;
const TITULILLO = 'font-sans text-caption text-ink-3 uppercase';
const ENLACE = 'flex items-center gap-1 font-sans text-caption font-bold text-accent-ink hover:text-ink';
const DIA_LARGO: Record<WeekDay, string> = { mon: 'lunes', tue: 'martes', wed: 'miércoles', thu: 'jueves', fri: 'viernes', sat: 'sábado', sun: 'domingo' };
const ENTRE_SEMANA: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
const FINDE: WeekDay[] = ['sat', 'sun'];
const enLista = (nombres: string[]) => (nombres.length <= 1 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`);

/** Entre cuántas recetas rota la comida cada día; `null` = ese día sale de su lista. */
export function cuentasDeLaSemana(sl: Pick<MealSlotSpec, 'slot' | 'recetas'>, paquetes: readonly PaqueteDeRecetas[], suyas: readonly string[]): (number | null)[] {
  return DIAS_SEMANA.map(d => idsCerrados(sl.recetas, paquetes, { slot: sl.slot, dias: [d], suyas })?.length ?? null);
}

/* ── La tira de la semana ──────────────────────────────────────────────────── */

export function TiraDeSemana({ cuentas, diasConDieta, compacta = false }: { cuentas: (number | null)[]; diasConDieta: readonly WeekDay[]; compacta?: boolean }) {
  return (
    <div className="grid grid-cols-7 gap-1" role="group" aria-label="Recetas entre las que rota cada día">
      {DIAS_SEMANA.map((d, i) => {
        const conDieta = diasConDieta.includes(d);
        const c = cuentas[i];
        const pocas = conDieta && c != null && c < MIN_RECETAS_DE_LISTA;
        return (
          <div key={d} aria-label={`${DIA_LARGO[d]}: ${!conDieta ? 'sin dieta' : c == null ? 'de su lista' : `${c} recetas`}`}
            className={`flex min-w-0 items-center justify-center gap-1 rounded-control border text-center ${compacta ? 'px-1 py-0.5' : 'flex-col px-1 py-1.5'} ${pocas ? 'border-warning/50 bg-warning/10' : 'border-hairline bg-bg'} ${conDieta ? '' : 'opacity-40'}`}>
            <span className="font-mono text-caption text-ink-3">{INICIAL_DE_DIA[d]}</span>
            <span className={`font-mono font-bold ${!conDieta || c == null ? 'text-caption text-ink-3' : pocas ? 'text-label text-warning' : 'text-label text-ink'}`}>
              {!conDieta ? '–' : c == null ? 'lista' : c > 99 ? '99+' : c}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ── En la tarjeta: los paquetes a la vista ────────────────────────────────── */

export function FichasDePaquetes({ sl, paquetes, haySuyas, onAbrir, onAnadir, onQuitar }: {
  sl: MealSlotSpec; paquetes: readonly PaqueteDeRecetas[];
  /** ¿Tiene el atleta recetas suyas para esta comida? */
  haySuyas: boolean;
  onAbrir: () => void; onAnadir: () => void; onQuitar: (id: string) => void;
}) {
  const modo = modoDeRecetas(sl.recetas);
  const nombreDe = (id: string) => paquetes.find(p => p.id === id)?.nombre;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {modo !== 'paquete' && (
        <button type="button" onClick={onAbrir} className="flex items-center gap-1 rounded-chip border border-hairline px-2.5 py-1 font-sans text-caption text-ink-2 hover:border-strong hover:text-ink">
          <Icon name="skillet" size="s" className={modo === 'lista' ? 'text-ink-3' : 'text-accent-ink'} />{resumenDeRecetas(sl.recetas, nombreDe)}
        </button>
      )}
      {modo === 'paquete' && paquetesDeIngesta(sl.recetas).map(a => {
        const dias = etiquetaDeDias(a.dias);
        const nombre = nombreDe(a.id) ?? 'Paquete borrado';
        return (
          <span key={a.id} className="flex items-center gap-1 rounded-chip border border-accent-line bg-accent/10 py-1 pl-2.5 pr-1.5 font-sans text-caption font-bold text-ink">
            <Icon name="inventory_2" size="s" className="text-accent-ink" />
            <button type="button" onClick={onAbrir} className="hover:text-accent-ink">{nombre}</button>
            {dias && <span className="font-mono font-normal text-ink-2">{dias}</span>}
            <button type="button" aria-label={`Quitar ${nombre} de ${sl.name}`} onClick={() => onQuitar(a.id)} className="text-ink-3 hover:text-ink"><Icon name="close" size="s" /></button>
          </span>
        );
      })}
      {modo === 'paquete' && haySuyas && !sl.recetas?.sinLasSuyas && paquetesDeIngesta(sl.recetas).length > 0 && (
        <span className="flex items-center gap-1 rounded-chip border border-success/40 bg-success/10 px-2.5 py-1 font-sans text-caption font-bold text-ink">
          <Icon name="person" size="s" className="text-success" />Las suyas
        </span>
      )}
      <button type="button" onClick={onAnadir} className="flex items-center gap-1 rounded-chip border border-dashed border-strong px-2.5 py-1 font-sans text-caption font-bold text-ink-2 hover:text-ink">
        <Icon name="add" size="s" />Paquete
      </button>
    </div>
  );
}

/* ── En el panel «A medida»: qué paquetes y qué días ───────────────────────── */

function SelectorDeDias({ dias, diasConDieta, onChange }: { dias: readonly WeekDay[] | undefined; diasConDieta: readonly WeekDay[]; onChange: (d: WeekDay[]) => void }) {
  const actuales = dias ?? DIAS_SEMANA;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <div className="flex gap-1" role="group" aria-label="Días que toca">
        {DIAS_SEMANA.map(d => {
          const toca = actuales.includes(d);
          return (
            <button key={d} type="button" aria-pressed={toca} aria-label={DIA_LARGO[d]} disabled={!diasConDieta.includes(d)}
              onClick={() => { const nuevos = toca ? actuales.filter(x => x !== d) : DIAS_SEMANA.filter(x => x === d || actuales.includes(x)); if (nuevos.length > 0) onChange(nuevos); }}
              className={`h-7 w-7 rounded-full border font-mono text-caption font-bold disabled:opacity-30 ${toca ? 'border-accent bg-accent text-on-accent' : 'border-hairline text-ink-2 hover:border-strong'}`}>
              {INICIAL_DE_DIA[d]}
            </button>
          );
        })}
      </div>
      <div className="flex gap-3 font-sans text-caption text-ink-2">
        <button type="button" className="hover:text-ink" onClick={() => onChange([...DIAS_SEMANA])}>Todos</button>
        <button type="button" className="hover:text-ink" onClick={() => onChange(ENTRE_SEMANA)}>Entre semana</button>
        <button type="button" className="hover:text-ink" onClick={() => onChange(FINDE)}>Fin de semana</button>
      </div>
    </div>
  );
}

export function BloquePaquetes({ sl, paquetes, diasConDieta, suyas, anadiendo, onAnadiendo, onChange, onNuevo, onEditar }: {
  sl: MealSlotSpec; paquetes: readonly PaqueteDeRecetas[]; diasConDieta: readonly WeekDay[];
  /** Las recetas del atleta que valen para esta comida. */
  suyas: readonly { id: string; name: string }[];
  anadiendo: boolean; onAnadiendo: (v: boolean) => void;
  onChange: (r: RecetasDeIngesta) => void;
  /** Sin ellos no se ofrece crear ni editar paquetes desde aquí. */
  onNuevo?: () => void; onEditar?: (id: string) => void;
}) {
  const r = sl.recetas;
  const puestos = paquetesDeIngesta(r);
  const ya = new Set(puestos.map(a => a.id));
  const libres = paquetes.filter(p => !ya.has(p.id));
  const deEsta = libres.filter(p => esDeLaComida(p, sl.slot));
  const deOtras = libres.filter(p => !esDeLaComida(p, sl.slot));
  const cuentas = cuentasDeLaSemana(sl, paquetes, suyas.map(x => x.id));
  const diasConPocas = diasConDieta.filter(d => { const c = cuentas[DIAS_SEMANA.indexOf(d)]; return c != null && c < MIN_RECETAS_DE_LISTA; });
  const diasDeLista = diasConDieta.filter(d => cuentas[DIAS_SEMANA.indexOf(d)] == null);
  const conSuyas = !r?.sinLasSuyas;
  const nombre = sl.name.toLowerCase();
  const fila = (p: PaqueteDeRecetas) => {
    const n = idsDePaqueteEn(p, sl.slot).length;
    return (
      <button key={p.id} type="button" onClick={() => { onChange(conPaqueteEnIngesta(r, p.id)); onAnadiendo(false); }}
        className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-surface">
        <div className="min-w-0 flex-1">
          <p className="truncate font-sans text-label text-ink">{p.nombre}</p>
          <p className="font-mono text-caption text-ink-3">{n} {n === 1 ? 'receta' : 'recetas'} · {p.reglas ? 'se llena solo' : 'a mano'}{esDeLaComida(p, sl.slot) ? '' : ` · de ${comidasDePaquete(p).toLowerCase()}`}</p>
        </div>
        <Icon name="add" size="m" className="text-ink-3" />
      </button>
    );
  };
  return (
    <>
      <ul className="space-y-2">
        {puestos.map(a => {
          const p = paquetes.find(x => x.id === a.id);
          const n = p ? idsDePaqueteEn(p, sl.slot).length : 0;
          return (
            <li key={a.id} className="space-y-2 rounded-surface border border-hairline bg-bg p-3">
              <div className="flex items-start gap-2">
                <Icon name="inventory_2" size="m" className="mt-0.5 flex-shrink-0 text-accent-ink" />
                <div className="min-w-0 flex-1">
                  <p className="font-sans text-label font-bold leading-tight text-ink">{p?.nombre ?? 'Paquete borrado'}</p>
                  <p className="font-mono text-caption text-ink-2">{p ? `${n} ${n === 1 ? 'receta' : 'recetas'} para ${nombre}` : 'Ya no existe: quítalo'}</p>
                </div>
                {p && onEditar && (
                  <button type="button" aria-label={`Editar el paquete ${p.nombre}`} onClick={() => onEditar(p.id)} className="flex-shrink-0 text-ink-3 hover:text-ink"><Icon name="edit" size="s" /></button>
                )}
                <button type="button" aria-label={`Quitar ${p?.nombre ?? 'el paquete'} de ${sl.name}`} onClick={() => onChange(sinPaqueteEnIngesta(r, a.id))}
                  className="flex-shrink-0 text-ink-3 hover:text-ink"><Icon name="close" size="s" /></button>
              </div>
              <SelectorDeDias dias={a.dias} diasConDieta={diasConDieta} onChange={dias => onChange(conPaqueteEnIngesta(r, a.id, dias))} />
            </li>
          );
        })}
        {suyas.length > 0 && puestos.length > 0 && (
          <li className={`flex items-start gap-2 rounded-surface border p-3 ${conSuyas ? 'border-success/40 bg-success/10' : 'border-hairline bg-bg'}`}>
            <Icon name="person" size="m" className={`mt-0.5 flex-shrink-0 ${conSuyas ? 'text-success' : 'text-ink-3'}`} />
            <div className="min-w-0 flex-1">
              <p className="font-sans text-label font-bold leading-tight text-ink">Las suyas</p>
              <p className="font-sans text-caption text-ink-2">{enLista(suyas.slice(0, 3).map(x => x.name))}{suyas.length > 3 ? ` y ${suyas.length - 3} más` : ''}. Las crea en su diario y entran solas.</p>
            </div>
            <button type="button" role="switch" aria-checked={conSuyas} aria-label="Contar las suyas"
              onClick={() => onChange({ paquetes: puestos, ...(conSuyas ? { sinLasSuyas: true } : {}) })}
              className={`flex-shrink-0 ${conSuyas ? 'text-success' : 'text-ink-3'}`}><Icon name={conSuyas ? 'check_circle' : 'radio_button_unchecked'} size="m" filled={conSuyas} /></button>
          </li>
        )}
      </ul>

      {anadiendo ? (
        <div className="space-y-1 rounded-surface border border-hairline p-2">
          {deEsta.length === 0 && <p className="px-1 py-2 font-sans text-caption text-ink-3">{paquetes.length === 0 ? 'Aún no tienes paquetes.' : `No quedan más paquetes de ${nombre}.`}</p>}
          {deEsta.map(fila)}
          {deOtras.length > 0 && <p className={`px-2 pt-2 ${TITULILLO}`}>De otras comidas</p>}
          {deOtras.map(fila)}
          {onNuevo && <button type="button" onClick={onNuevo} className={`px-2 py-1.5 ${ENLACE}`}><Icon name="add" size="s" />Crear un paquete nuevo</button>}
        </div>
      ) : (
        <button type="button" onClick={() => onAnadiendo(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-control border border-dashed border-strong px-3 py-2.5 font-sans text-caption font-bold text-ink-2 hover:text-ink">
          <Icon name="add" size="s" />Añadir paquete
        </button>
      )}

      {puestos.length > 0 && (
        <div className="space-y-1.5 border-t border-hairline pt-3">
          <p className="font-sans text-caption text-ink-3">Entre cuántas recetas rota cada día</p>
          <TiraDeSemana cuentas={cuentas} diasConDieta={diasConDieta} />
          {diasConPocas.length > 0 && (
            <p className="flex items-start gap-1 font-sans text-caption font-bold text-warning">
              <Icon name="warning" size="s" className="mt-px flex-shrink-0" />
              <span>El {enLista(diasConPocas.map(d => DIA_LARGO[d]))} tiene menos de {MIN_RECETAS_DE_LISTA}: se le repetirán. Añade otro paquete o más recetas.</span>
            </p>
          )}
          {diasDeLista.length > 0 && diasDeLista.length < diasConDieta.length && (
            <p className="font-sans text-caption text-ink-3">El {enLista(diasDeLista.map(d => DIA_LARGO[d]))} no tiene paquete: sale de su lista.</p>
          )}
          <p className="font-sans text-caption text-ink-3">Al cambiar de comida, el atleta solo verá las de ese día.</p>
        </div>
      )}
    </>
  );
}

/* ── Perfiles: la semana entera, guardada ──────────────────────────────────── */

const LV = ENTRE_SEMANA;
const SD = FINDE;

function TablaDePerfil({ perfil, slots, paquetes }: { perfil: PerfilDeIngestas; slots: readonly MealSlotSpec[]; paquetes: readonly PaqueteDeRecetas[] }) {
  const nombreDe = (id: string) => paquetes.find(p => p.id === id)?.nombre;
  return (
    <table className="w-full border-collapse font-sans text-caption">
      <thead>
        <tr className="text-left text-ink-3"><th className="py-1 pr-2 font-normal uppercase">Comida</th><th className="py-1 pr-2 font-normal uppercase">L-V</th><th className="py-1 font-normal uppercase">S-D</th></tr>
      </thead>
      <tbody>
        {slots.map((sl, i) => (
          <tr key={i} className="border-t border-hairline align-top">
            <td className="py-1.5 pr-2 font-bold text-ink">{sl.name}</td>
            {[LV, SD].map((dias, n) => {
              const texto = sl.fruta === 'solo' ? 'Solo fruta' : celdaDePerfil(perfil.porComida[sl.slot], dias, nombreDe);
              return <td key={n} className={`py-1.5 pr-2 ${texto === 'Su lista' || texto === 'Solo fruta' ? 'text-ink-3' : 'text-ink-2'}`}>{texto}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** La línea de encima de las ingestas: qué perfil tiene y el acceso a la hoja. */
export function LineaDePerfil({ slots, perfiles, onAbrir }: { slots: readonly MealSlotSpec[]; perfiles: readonly PerfilDeIngestas[]; onAbrir: () => void }) {
  const aplicado = perfiles.find(p => perfilAplicado(slots, p));
  return (
    <button type="button" onClick={onAbrir} className="flex items-center gap-1 font-sans text-caption text-ink-2 hover:text-ink">
      <Icon name="bookmark" size="s" filled={!!aplicado} className={aplicado ? 'text-accent-ink' : 'text-ink-3'} />
      {aplicado ? `Perfil: ${aplicado.nombre}` : 'Perfil: a medida'}
      <Icon name="chevron_right" size="s" className="text-ink-3" />
    </button>
  );
}

export function HojaDePerfiles({ slots, perfiles, paquetes, onAplicar, onBorrar, onCerrar }: {
  slots: readonly MealSlotSpec[]; perfiles: readonly PerfilDeIngestas[]; paquetes: readonly PaqueteDeRecetas[];
  onAplicar: (p: PerfilDeIngestas) => void; onBorrar?: (p: PerfilDeIngestas) => void; onCerrar: () => void;
}) {
  const [elegido, setElegido] = useState(() => (perfiles.find(p => perfilAplicado(slots, p)) ?? perfiles[0])?.id ?? '');
  const previa = perfiles.find(p => p.id === elegido) ?? perfiles[0];
  const yaAplicado = !!previa && perfilAplicado(slots, previa);
  return (
    <Sheet open onClose={onCerrar} title="Aplicar un perfil"
      footer={previa && (
        <Button variant="primary" fullWidth disabled={yaAplicado} onClick={() => onAplicar(previa)}>
          {yaAplicado ? 'Ya lo tiene aplicado' : 'Aplicar a este atleta'}
        </Button>
      )}>
      {!previa ? (
        <p className="py-6 text-center font-sans text-caption text-ink-3">Aún no hay perfiles. Pon los paquetes de un atleta como quieras y guárdalos con «Guardar como perfil».</p>
      ) : (
        <div className="space-y-4">
          <ul className="space-y-1">
            {perfiles.map(p => {
              const activo = previa.id === p.id;
              return (
                <li key={p.id} className="flex items-start gap-1">
                  <button type="button" aria-pressed={activo} onClick={() => setElegido(p.id)}
                    className={`flex min-w-0 flex-1 items-start gap-3 rounded-control px-2 py-2 text-left ${activo ? 'bg-accent/10' : 'hover:bg-surface'}`}>
                    <Icon name={activo ? 'check_circle' : 'radio_button_unchecked'} size="m" filled={activo} className={`mt-0.5 flex-shrink-0 ${activo ? 'text-accent-ink' : 'text-ink-3'}`} />
                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-label font-bold text-ink">{p.nombre}</p>
                      {p.nota && <p className="font-sans text-caption text-ink-3">{p.nota}</p>}
                    </div>
                  </button>
                  {onBorrar && (
                    <button type="button" aria-label={`Borrar el perfil ${p.nombre}`} onClick={() => onBorrar(p)}
                      className="flex h-9 w-9 flex-shrink-0 items-center justify-center text-ink-3 hover:text-danger"><Icon name="delete" size="s" /></button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="rounded-surface border border-hairline bg-bg p-3">
            <TablaDePerfil perfil={previa} slots={slots} paquetes={paquetes} />
          </div>
          <p className="font-sans text-caption text-ink-3">Sustituye los paquetes de sus comidas. Los porcentajes, la fruta, los extras y las recetas que elegiste a mano no se tocan.</p>
        </div>
      )}
    </Sheet>
  );
}

export function GuardarComoPerfil({ onGuardar }: { onGuardar: (nombre: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  if (!abierto) return <button type="button" onClick={() => setAbierto(true)} className={ENLACE}><Icon name="bookmark_add" size="s" />Guardar como perfil</button>;
  const guardar = () => { if (nombre.trim() === '') return; onGuardar(nombre.trim()); setNombre(''); setAbierto(false); };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input autoFocus value={nombre} onChange={e => setNombre(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') setAbierto(false); }}
        placeholder="Sin tiempo entre semana" aria-label="Nombre del perfil"
        className="w-52 rounded-control border border-control-line bg-bg px-2 py-1 font-sans text-caption text-ink focus:border-accent focus:outline-none" />
      <Button size="s" variant="secondary" disabled={nombre.trim() === ''} onClick={guardar}>Guardar</Button>
      <button type="button" onClick={() => setAbierto(false)} className="font-sans text-caption text-ink-2 hover:text-ink">Cancelar</button>
    </span>
  );
}

export { pildora as pildoraDePaquetes };
