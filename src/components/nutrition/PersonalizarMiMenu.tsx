import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OnboardingData, Recipe, RecipeFavorites, WeekDay, WeeklyMenu } from '../../types';
import { getAthleteNutritionConfig, getOnboarding, getRecipeFavorites, saveRecipeFavorites, updateOnboardingFoods } from '../../dbService';
import { useIngestasAMedida, useListaDeMenu, useReglasDeReceta, useSeleccionDeRecetas } from '../../hooks/useReglasDeReceta';
import { useToast } from '../../hooks/useToast';
import { filtroDuro, slotsFromOnboarding } from '../../utils/menuEngine';
import { aplicarSeleccion } from '../../utils/seleccionDeRecetas';
import { recetasOcultas } from '../../utils/reglasDeReceta';
import { athleteConditions } from '../../utils/dietaryRestrictions';
import { dietTypeVigente } from '../../utils/foodPrefs';
import { coincideBusqueda } from '../../utils/busqueda';
import { fotoDeReceta } from '../../utils/fotoDeReceta';
import { minutosDeReceta } from '../../utils/tiempoDeReceta';
import type { SenalesDeCambios } from '../../utils/gustosDelAtleta';
import {
  RECETAS_POR_REPASO, avisoDeSolo, comidasDelAtleta, comidasQueNoEncajan, conAlimento, conEstado, conSoloFavoritas,
  favoritosCon, hayCambios, listaDeComida, personalizacionDe, recetasQueQuita, resumenDePersonalizacion, sugerenciasDe, tandaDeRepaso,
  type ComidaQueNoEncaja, type EstadoDeReceta, type FilaDeReceta, type Personalizacion, type SenalesDeGusto,
} from '../../utils/personalizarMenu';
import FotoDeReceta from '../FotoDeReceta';
import { Button, Dialog, Icon, SearchField, SegmentedControl } from '../ui';
import ArranqueDeGustos, { leerBorrador, useRecetasDeArranque } from './ArranqueDeGustos';
import type { ResultadoDeArranque } from '../../utils/arranqueDeGustos';

/* ═══════════════════════════════════════════════════════════════════════════
   «Personalizar mi menú» (12-2026, Dani). La lógica está en
   utils/personalizarMenu.ts.

   Dos vistas sobre el mismo borrador (Dani eligió «C + B» de la maqueta):

     · Lista: las recetas de cada comida en tres grupos (Siempre / Valen / No
       las quiero), con sus tres botones a la vista. Es la pantalla de siempre.
     · Repaso: una receta por pantalla y tres botones grandes, comida a comida,
       cuando quiera («Una a una»).

   Quien aún no ha marcado nada empieza por el arranque de 40 platos
   (ArranqueDeGustos), que es lo mismo repartido entre todas sus comidas y con
   las preguntas de confirmación al final. Antes eran dos entradas distintas
   («Enséñame qué te gusta» / «Tus gustos»); Dani las juntó el 02-12-2026.

   Nada se escribe hasta «Guardar». Si hay menú publicado y alguna comida ya no
   encaja con lo que deja, se le pregunta si lo rehace ya o espera al siguiente.
   ═══════════════════════════════════════════════════════════════════════════ */

const SLOTS = [1, 2, 3, 4, 5];
const POR_PAGINA = 30;

export interface ResultadoDeRehacer { cambiadas: number; sinAlternativa: number }

interface Props {
  email: string;
  onCerrar: () => void;
  /** El menú publicado y lo ya hecho hoy, para ofrecer «rehacer lo que me queda». */
  menu?: WeeklyMenu | null;
  hoy?: WeekDay;
  hechas?: ReadonlySet<string>;
  /** Lo que ha cambiado él en sus menús: afina «Te pueden gustar». */
  cambios?: SenalesDeCambios;
  /** Cambia en el menú publicado las comidas que ya no encajan. */
  onRehacer?: (p: Personalizacion, comidas: ComidaQueNoEncaja[]) => Promise<ResultadoDeRehacer>;
  /** Solo para el banco de pruebas: con él, nada se escribe en Firestore. */
  guardar?: (p: Personalizacion) => Promise<void>;
  /** Solo para el banco de pruebas: guardar el arranque de 40 platos sin Firestore. */
  guardarArranque?: (r: ResultadoDeArranque) => Promise<void>;
  /** Solo para el banco de pruebas: abrir directamente en una vista. */
  vistaInicial?: 'lista' | 'repaso';
}

const SIN_HECHAS: ReadonlySet<string> = new Set();
const SIN_RECETAS: Recipe[] = [];

function datosDe(r: Recipe): string {
  const min = minutosDeReceta(r);
  return [r.kcal != null ? `${Math.round(r.kcal)} kcal` : null, min != null ? `${min} min` : null].filter(Boolean).join(' · ');
}

function Miniatura({ receta }: { receta: Recipe }) {
  return (
    <div className="w-10 h-10 rounded-control overflow-hidden flex-shrink-0 bg-raised flex items-center justify-center">
      <FotoDeReceta src={fotoDeReceta(receta)} alt="" className="w-full h-full object-cover" fallback={<Icon name="skillet" size="m" className="text-ink-3" />} />
    </div>
  );
}

const BOTONES: { estado: EstadoDeReceta; icono: string; titulo: string; activo: string }[] = [
  { estado: 'no', icono: 'block', titulo: 'No la quiero', activo: 'bg-danger text-on-fill' },
  { estado: 'vale', icono: 'check', titulo: 'Vale', activo: 'bg-surface text-ink shadow-sm' },
  { estado: 'siempre', icono: 'favorite', titulo: 'Siempre', activo: 'bg-accent text-on-accent' },
];

const Fila: React.FC<{ fila: FilaDeReceta; apagada: boolean; onEstado: (e: EstadoDeReceta) => void }> = ({ fila, apagada, onEstado }) => {
  const { receta, estado, lleva } = fila;
  return (
    <li className={`flex items-center gap-2.5 p-2.5 bg-surface border border-hairline rounded-control ${apagada ? 'opacity-60' : ''}`}>
      <Miniatura receta={receta} />
      <div className="flex-1 min-w-0">
        <p className={`font-sans text-body-s leading-tight line-clamp-2 ${estado === 'no' ? 'text-ink-3 line-through' : 'text-ink'}`}>{receta.name}</p>
        {lleva
          ? <p className="flex items-center gap-1 font-mono text-caption text-danger"><Icon name="block" size="s" />Lleva {lleva.toLowerCase()}</p>
          : <p className="font-mono text-caption text-ink-2">{datosDe(receta)}</p>}
      </div>
      {!lleva && (
        <div role="group" aria-label={receta.name} className="flex flex-shrink-0 gap-0.5 p-0.5 bg-inset rounded-control">
          {BOTONES.map(b => (
            <button
              key={b.estado}
              type="button"
              onClick={() => onEstado(b.estado)}
              aria-pressed={estado === b.estado}
              aria-label={b.titulo}
              title={b.titulo}
              className={`w-9 h-10 rounded-chip flex items-center justify-center transition-colors ${estado === b.estado ? b.activo : 'text-ink-3 hover:text-ink'}`}
            >
              <Icon name={b.icono} size="m" />
            </button>
          ))}
        </div>
      )}
    </li>
  );
};

export default function PersonalizarMiMenu({ email, onCerrar, menu, hoy, hechas = SIN_HECHAS, cambios, onRehacer, guardar, guardarArranque, vistaInicial }: Props) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: onboarding = null, isPending: c1 } = useQuery({ queryKey: ['onboarding', email], queryFn: () => getOnboarding(email) });
  const { data: config = null, isPending: c2 } = useQuery({ queryKey: ['athleteNutritionConfig', email], queryFn: () => getAthleteNutritionConfig(email) });
  const { data: favoritos, isPending: c3 } = useQuery({ queryKey: ['recipeFavorites', email], queryFn: () => getRecipeFavorites(email) });
  const { data: porSlot, isPending: c4 } = useRecetasDeArranque();
  const reglas = useReglasDeReceta(email);
  const listaMenu = useListaDeMenu(email);
  const { seleccion, paquetes, favoritasDelCoach } = useSeleccionDeRecetas(email);
  const ingestas = useIngestasAMedida(email);
  const cargando = c1 || c2 || c3 || c4;

  const guardado = useMemo(() => personalizacionDe(favoritos, onboarding?.dislikedFoods), [favoritos, onboarding?.dislikedFoods]);
  const [borrador, setBorrador] = useState<Personalizacion | null>(null);
  const p = borrador ?? guardado;
  const cambiado = hayCambios(p, guardado);

  const comidas = useMemo(
    () => comidasDelAtleta(slotsFromOnboarding(onboarding, config?.hungerProfile, config?.mealCount), ingestas, paquetes),
    [onboarding, config?.hungerProfile, config?.mealCount, ingestas, paquetes],
  );
  const [clave, setClave] = useState<string | null>(null);
  const comida = comidas.find(c => c.clave === clave) ?? comidas.find(c => !c.cerradas) ?? comidas[0] ?? null;

  /* Solo recetas que de verdad pueden salirle: sin alergias, salud ni tipo de
     dieta, sin lo que el coach le esconde y dentro de la lista del coach (más
     sus corazones, que entran siempre). */
  const pools = useMemo(() => {
    const out: Record<number, Recipe[]> = {};
    if (!porSlot) return out;
    const pasa = filtroDuro({
      allergies: onboarding?.allergies ?? [],
      conditions: athleteConditions(onboarding),
      dietType: dietTypeVigente(config?.dietType, onboarding?.dietType),
      cookingMaxTime: config?.cookingMaxTime ?? onboarding?.cookingMaxTime,
      seleccion,
    });
    const ocultas = recetasOcultas(reglas, 'menu');
    for (const slot of SLOTS) {
      const aptas = (porSlot[SLOTS.indexOf(slot)] ?? []).filter(r => pasa(r) && !ocultas.has(r.id));
      out[slot] = aplicarSeleccion(aptas, { listaMenu, seleccion, paquetes, favoritasDelCoach, favoriteRecipeIds: favoritos?.recipeIds }, { ambito: 'menu' }).pool;
    }
    return out;
  }, [porSlot, onboarding, config?.dietType, config?.cookingMaxTime, reglas, listaMenu, seleccion, paquetes, favoritasDelCoach, favoritos?.recipeIds]);
  const porId = useMemo(() => new Map<string, Recipe>((porSlot ?? []).flat().map(r => [r.id, r])), [porSlot]);

  const senales: SenalesDeGusto = useMemo(
    () => ({ gustan: onboarding?.likedFoods ?? [], arranqueSi: favoritos?.arranque?.si, elegidas: cambios?.elegidas }),
    [onboarding?.likedFoods, favoritos?.arranque?.si, cambios?.elegidas],
  );

  const pool = (comida && pools[comida.slot]) || SIN_RECETAS;
  const lista = useMemo(() => listaDeComida(pool, p), [pool, p]);
  const soloSuyas = !!comida && p.soloEn.includes(comida.slot);

  /* ── Vistas ── */
  const [vista, setVista] = useState<'lista' | 'repaso' | 'aplicar' | 'salir'>(vistaInicial ?? 'lista');
  const [busqueda, setBusqueda] = useState('');
  const [visibles, setVisibles] = useState(POR_PAGINA);
  const [alimentoNuevo, setAlimentoNuevo] = useState('');
  const [guardando, setGuardando] = useState(false);

  /* ── Repaso una a una ── */
  const vistas = useRef(new Set<string>());
  const [tanda, setTanda] = useState<Recipe[]>([]);
  const [paso, setPaso] = useState(0);
  const [historial, setHistorial] = useState<Personalizacion[]>([]);

  function empezarRepaso(deClave?: string) {
    const c = comidas.find(x => x.clave === (deClave ?? comida?.clave));
    if (!c || c.cerradas) return;
    setClave(c.clave);
    setTanda(tandaDeRepaso(pools[c.slot] ?? [], p, vistas.current, senales));
    setPaso(0);
    setHistorial([]);
    setVista('repaso');
  }

  // Quien no ha marcado nada todavía empieza por los 40 platos (salvo que el banco pida otra vista).
  const [enArranque, setEnArranque] = useState(false);
  const arrancado = useRef(false);
  useEffect(() => {
    if (arrancado.current || cargando) return;
    arrancado.current = true;
    const sinNada = guardado.siempre.length === 0 && guardado.no.length === 0;
    if (vistaInicial === 'repaso') empezarRepaso();
    else if (!vistaInicial && sinNada && !favoritos?.arranque) setEnArranque(true);
  // Solo al terminar de cargar.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargando]);

  const actual = vista === 'repaso' ? tanda[paso] ?? null : null;

  function contestar(estado: EstadoDeReceta) {
    if (!actual) return;
    vistas.current.add(actual.id);
    setHistorial(h => [...h, p]);
    setBorrador(conEstado(p, actual.id, estado));
    setPaso(n => n + 1);
  }
  function noMeGustaElAlimento(alimento: string) {
    if (!actual) return;
    vistas.current.add(actual.id);
    setHistorial(h => [...h, p]);
    setBorrador(conAlimento(p, alimento, true));
    setPaso(n => n + 1);
  }
  function deshacer() {
    const antes = historial[historial.length - 1];
    if (!antes || paso === 0) return;
    vistas.current.delete(tanda[paso - 1].id);
    setBorrador(antes);
    setHistorial(h => h.slice(0, -1));
    setPaso(n => n - 1);
  }

  /* ── Guardar ── */
  const noEncajan = useMemo(() => {
    if (!menu || !hoy || !onRehacer) return [];
    return comidasQueNoEncajan(menu, p, {
      desde: hoy,
      hechas,
      recetaDe: id => porId.get(id),
      cerradaPorElCoach: (slot, i) => !!comidas.find(c => c.clave === `${i}_${slot}`)?.cerradas,
      suyasEn: slot => listaDeComida(pools[slot] ?? [], p).siempre.length,
    });
  }, [menu, hoy, onRehacer, p, hechas, porId, comidas, pools]);

  async function escribir(): Promise<boolean> {
    const base: RecipeFavorites = favoritos ?? { athleteId: email, recipeIds: [] };
    const favs = favoritosCon(base, p);
    const alimentosCambian = [...p.noGustan].sort().join('|') !== [...guardado.noGustan].sort().join('|');
    setGuardando(true);
    try {
      if (guardar) await guardar(p);
      else {
        await saveRecipeFavorites(favs);
        if (alimentosCambian) await updateOnboardingFoods(email, onboarding?.likedFoods ?? [], p.noGustan);
      }
      queryClient.setQueryData<RecipeFavorites>(['recipeFavorites', email], favs);
      if (alimentosCambian) queryClient.setQueryData<OnboardingData | null>(['onboarding', email], prev => (prev ? { ...prev, dislikedFoods: p.noGustan } : prev));
      return true;
    } catch {
      showToast('No se ha podido guardar. Inténtalo otra vez.');
      return false;
    } finally {
      setGuardando(false);
    }
  }

  async function guardarYCerrar(rehacer: boolean) {
    const pendientes = noEncajan;
    const queda = p;
    if (!(await escribir())) return;
    if (rehacer && onRehacer && pendientes.length > 0) {
      setGuardando(true);
      try {
        const r = await onRehacer(queda, pendientes);
        showToast(
          r.cambiadas === 0 ? 'Guardado. No he encontrado platos equivalentes para cambiar esta semana.'
            : r.sinAlternativa === 0 ? `Guardado. He cambiado ${r.cambiadas} ${r.cambiadas === 1 ? 'comida' : 'comidas'} de esta semana.`
              : `Guardado. He cambiado ${r.cambiadas}; para ${r.sinAlternativa} no había plato equivalente.`,
          'success',
        );
      } catch {
        showToast('Tus gustos están guardados, pero no he podido cambiar el menú de esta semana.');
      } finally {
        setGuardando(false);
      }
    } else {
      showToast('Guardado. Tu próximo menú ya lo tiene en cuenta.', 'success');
    }
    onCerrar();
  }

  function pulsarGuardar() {
    if (noEncajan.length > 0) setVista('aplicar');
    else void guardarYCerrar(false);
  }
  const cerrar = () => { if (cambiado && vista !== 'salir') setVista('salir'); else onCerrar(); };

  /* ── Piezas ── */
  const cuenta = `${lista.siempre.length} siempre · ${lista.valen.length} valen · ${lista.no.length} no`;
  const chipsDeComida = (
    <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5" role="group" aria-label="Comida">
      {comidas.map(c => {
        const activa = c.clave === comida?.clave;
        const n = c.cerradas ? c.cerradas.length : listaDeComida(pools[c.slot] ?? [], p).siempre.length;
        return (
          <button
            key={c.clave}
            type="button"
            onClick={() => { setClave(c.clave); setBusqueda(''); setVisibles(POR_PAGINA); if (vista === 'repaso') { if (c.cerradas) setVista('lista'); else empezarRepaso(c.clave); } }}
            aria-pressed={activa}
            className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-control border font-sans text-label font-bold transition-colors ${activa ? 'bg-accent border-accent-press text-on-accent' : 'bg-surface border-hairline text-ink-2 hover:border-strong'}`}
          >
            {c.cerradas && <Icon name="lock" size="s" />}
            {c.nombre}
            <span className="inline-flex items-center gap-0.5 font-mono text-caption font-normal">{n}{!c.cerradas && <Icon name="favorite" size="s" />}</span>
          </button>
        );
      })}
    </div>
  );

  const alimentos = (
    <div>
      <p className="font-mono text-caption text-ink-3 uppercase mb-2">Alimentos que no quieres</p>
      {p.noGustan.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {p.noGustan.map(a => (
            <span key={a} className="inline-flex items-center gap-1 pl-3 pr-1 py-1 rounded-control bg-danger/10 border border-danger/40 font-sans text-caption text-danger">
              {a}
              <span className="font-mono text-ink-2">· {recetasQueQuita(Object.values(pools), a)}</span>
              <button type="button" onClick={() => setBorrador(conAlimento(p, a, false))} title={`Quitar ${a}`} aria-label={`Quitar ${a}`} className="w-7 h-7 rounded-full flex items-center justify-center hover:text-ink">
                <Icon name="close" size="s" />
              </button>
            </span>
          ))}
        </div>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={e => { e.preventDefault(); if (alimentoNuevo.trim()) { setBorrador(conAlimento(p, alimentoNuevo, true)); setAlimentoNuevo(''); } }}
      >
        <input
          id="personalizar-alimento"
          value={alimentoNuevo}
          onChange={e => setAlimentoNuevo(e.target.value)}
          placeholder="Atún, coliflor, champiñones…"
          aria-label="Alimento que no quieres"
          className="flex-1 min-w-0 px-3 py-2 bg-bg border border-control-line rounded-control font-sans text-body text-ink placeholder:text-ink-3 focus:border-accent/40 outline-none"
        />
        <Button size="s" variant="secondary" type="submit" icon="add" disabled={!alimentoNuevo.trim()}>Añadir</Button>
      </form>
      <p className="font-sans text-caption text-ink-3 mt-2">Las recetas que lo llevan dejan de salir en todas tus comidas. El número es cuántas quita.</p>
    </div>
  );

  if (enArranque) {
    return <ArranqueDeGustos email={email} guardar={guardarArranque} onCerrar={onCerrar} onLista={() => setEnArranque(false)} />;
  }

  let cuerpo: React.ReactNode;
  let pie: React.ReactNode = null;

  if (cargando) {
    cuerpo = <div className="flex items-center justify-center py-16"><Icon name="progress_activity" size="l" className="text-accent-ink animate-spin" /></div>;
  } else if (!comida) {
    cuerpo = <p className="font-sans text-label text-ink-3 text-center py-10">Todavía no tienes comidas configuradas. Tu entrenador las deja listas con tu primer plan.</p>;
  } else if (vista === 'salir') {
    cuerpo = (
      <div className="space-y-3 py-2">
        <p className="font-sans font-bold text-title-s text-ink">Tienes cambios sin guardar</p>
        <p className="font-sans text-body-s text-ink-2">Si sales ahora, se pierde lo que has marcado.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onCerrar}>Salir sin guardar</Button>
          <Button variant="primary" onClick={() => setVista('lista')}>Seguir aquí</Button>
        </div>
      </div>
    );
  } else if (vista === 'aplicar') {
    const n = noEncajan.length;
    cuerpo = (
      <div className="space-y-3 py-2">
        <p className="font-sans font-bold text-title-s text-ink">¿Desde cuándo lo aplicamos?</p>
        <p className="font-sans text-body-s text-ink-2">
          {n === 1 ? 'En lo que te queda de semana hay 1 comida que ya no encaja' : `En lo que te queda de semana hay ${n} comidas que ya no encajan`} con lo que acabas de marcar.
        </p>
        {([
          { rehacer: false, icono: 'event', titulo: 'Desde mi próximo menú', texto: 'Esta semana se queda como está.' },
          { rehacer: true, icono: 'autorenew', titulo: 'Cambiarlas ya', texto: `Pongo un plato equivalente en ${n === 1 ? 'esa comida' : `esas ${n} comidas`}. Lo que ya has hecho no se toca.` },
        ] as const).map(o => (
          <button
            key={o.titulo}
            type="button"
            disabled={guardando}
            onClick={() => void guardarYCerrar(o.rehacer)}
            className="w-full flex items-center gap-3 p-3 text-left bg-surface border border-hairline hover:border-accent/40 rounded-control transition-colors disabled:opacity-50"
          >
            <Icon name={o.icono} size="m" className="text-accent-ink flex-shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block font-sans font-bold text-body-s text-ink">{o.titulo}</span>
              <span className="block font-sans text-caption text-ink-2">{o.texto}</span>
            </span>
          </button>
        ))}
        <button type="button" onClick={() => setVista('lista')} disabled={guardando} className="w-full py-2 font-sans text-caption text-info hover:text-ink">Seguir editando</button>
      </div>
    );
  } else if (comida.cerradas) {
    const suyas = comida.cerradas.map(id => porId.get(id)).filter((r): r is Recipe => !!r);
    cuerpo = (
      <div className="space-y-4">
        {chipsDeComida}
        <div className="flex gap-3 p-4 rounded-surface border bg-accent-bg border-accent-line">
          <Icon name="lock" size="m" className="text-accent-ink flex-shrink-0" />
          <div>
            <p className="font-sans font-bold text-body-s text-ink">Tu entrenador ha elegido las recetas de {comida.nombre.toLowerCase()}</p>
            <p className="font-sans text-caption text-ink-2">
              {comida.cerradas.length === 1 ? 'Sale siempre esta.' : `Sale una de estas ${comida.cerradas.length}.`} Si quieres cambiarla, díselo en tu revisión.
            </p>
          </div>
        </div>
        <ul className="space-y-2">
          {suyas.map(r => (
            <li key={r.id} className="flex items-center gap-3 p-2.5 bg-surface border border-hairline rounded-control">
              <Miniatura receta={r} />
              <div className="flex-1 min-w-0">
                <p className="font-sans text-body-s text-ink leading-tight line-clamp-2">{r.name}</p>
                <p className="font-mono text-caption text-ink-2">{datosDe(r)}</p>
              </div>
              <Icon name="lock" size="s" className="text-ink-3 flex-shrink-0" />
            </li>
          ))}
        </ul>
      </div>
    );
  } else if (vista === 'repaso') {
    const quedan = listaDeComida(pool, p).valen.filter(f => !vistas.current.has(f.receta.id)).length;
    const siguiente = comidas.find(c => !c.cerradas && c.clave !== comida.clave && comidas.indexOf(c) > comidas.indexOf(comida));
    cuerpo = (
      <div className="space-y-3">
        {chipsDeComida}
        {actual ? (
          <>
            <div className="bg-surface border border-hairline rounded-surface overflow-hidden">
              <div className="relative w-full aspect-[16/10] bg-raised">
                <FotoDeReceta
                  src={fotoDeReceta(actual)} alt={actual.name} className="absolute inset-0 w-full h-full object-cover"
                  fallback={<div className="absolute inset-0 flex items-center justify-center"><Icon name="restaurant" size="xl" className="text-ink-3" /></div>}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-veil/85 via-veil/15 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <span className="font-sans text-caption text-on-veil-2 uppercase tracking-wider">{comida.nombre}</span>
                  <p className="font-sans font-bold text-title-s text-on-veil leading-tight">{actual.name}</p>
                </div>
              </div>
              <div className="p-3 space-y-2">
                <p className="font-mono text-caption text-ink-2">{datosDe(actual)}</p>
                {(actual.ingredientsText ?? []).length > 0 && (
                  <div>
                    <p className="font-sans text-caption text-ink-3 mb-1.5">Toca un ingrediente si no te gusta: dejará de salirte en cualquier receta.</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(actual.ingredientsText ?? []).slice(0, 8).map(ing => (
                        <button
                          key={ing.name}
                          type="button"
                          onClick={() => noMeGustaElAlimento(ing.name)}
                          className="px-2.5 py-1 rounded-chip border border-dashed border-strong font-mono text-caption text-ink-2 hover:border-danger hover:text-danger transition-colors"
                        >{ing.name}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {BOTONES.map(b => (
                <button
                  key={b.estado}
                  type="button"
                  onClick={() => contestar(b.estado)}
                  className={`flex flex-col items-center gap-1 py-3 rounded-control border font-sans text-label font-bold transition-colors ${
                    b.estado === 'siempre' ? 'bg-accent border-accent-press text-on-accent'
                      : b.estado === 'no' ? 'bg-surface border-danger text-danger'
                        : 'bg-surface border-control-line text-ink'}`}
                >
                  <Icon name={b.icono} size="l" />{b.titulo}
                </button>
              ))}
            </div>

            <div>
              <div className="h-1.5 rounded-full bg-track overflow-hidden">
                <div className="h-full rounded-full bg-accent transition-[width] duration-(--duration-state)" style={{ width: `${Math.round((paso / tanda.length) * 100)}%` }} />
              </div>
              <div className="flex items-center justify-between mt-2">
                <button type="button" onClick={deshacer} disabled={paso === 0} className="font-sans text-caption text-info hover:text-ink disabled:opacity-0">Atrás</button>
                <span className="font-mono text-caption text-ink-3">{paso + 1} de {tanda.length}</span>
                <button type="button" onClick={() => setVista('lista')} className="font-sans text-caption text-ink-3 hover:text-ink">Ver la lista</button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 p-5 bg-surface border border-hairline rounded-surface text-center">
            <Icon name="check_circle" size="xl" className="text-success" />
            <p className="font-sans font-bold text-title-s text-ink">{tanda.length === 0 ? `No quedan recetas por ver en ${comida.nombre.toLowerCase()}` : `${comida.nombre} repasado`}</p>
            <p className="font-mono text-caption text-ink-2">{cuenta}</p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {siguiente && <Button size="s" variant="primary" onClick={() => empezarRepaso(siguiente.clave)}>Seguir con {siguiente.nombre.toLowerCase()}</Button>}
              {quedan > 0 && <Button size="s" variant="secondary" onClick={() => empezarRepaso()}>Ver {Math.min(quedan, RECETAS_POR_REPASO)} más</Button>}
              <Button size="s" variant="ghost" onClick={() => setVista('lista')}>Ver la lista</Button>
            </div>
            {paso > 0 && <button type="button" onClick={deshacer} className="font-sans text-caption text-info hover:text-ink">Volver a la última receta</button>}
          </div>
        )}
      </div>
    );
  } else {
    const q = busqueda.trim();
    const filtra = (filas: FilaDeReceta[]) => (q ? filas.filter(f => coincideBusqueda(f.receta.name, q)) : filas);
    const sugeridas = q ? [] : sugerenciasDe(pool, p, senales);
    const valen = filtra(lista.valen);
    const grupos: { titulo: string; filas: FilaDeReceta[]; total: number }[] = [
      { titulo: 'Siempre', filas: filtra(lista.siempre), total: 0 },
      { titulo: 'Valen', filas: valen.slice(0, visibles), total: valen.length },
      { titulo: 'No las quiero', filas: filtra(lista.no), total: 0 },
    ];
    const alguna = grupos.some(g => g.filas.length > 0);
    cuerpo = (
      <div className="space-y-4">
        {!favoritos?.arranque && !cambiado && (
          <button
            type="button"
            onClick={() => setEnArranque(true)}
            className="w-full flex items-center gap-3 p-3 text-left rounded-control border bg-accent-bg border-accent-line"
          >
            <Icon name="swipe" size="m" className="text-accent-ink flex-shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block font-sans font-bold text-body-s text-ink">Empieza por 40 platos</span>
              <span className="block font-sans text-caption text-ink-2">Uno a uno, de todas tus comidas. Dos minutos.</span>
            </span>
            <Icon name="chevron_right" size="m" className="text-ink-3 flex-shrink-0" />
          </button>
        )}
        {chipsDeComida}
        <div>
          <SegmentedControl
            label={`Cómo se elige ${comida.nombre.toLowerCase()}`}
            options={[{ value: 'todas', label: 'Sorpréndeme' }, { value: 'solo', label: 'Solo las que elija' }]}
            value={soloSuyas ? 'solo' : 'todas'}
            onChange={v => setBorrador(conSoloFavoritas(p, comida.slot, v === 'solo'))}
          />
          <p className="font-sans text-caption text-ink-2 mt-2 px-1">
            {soloSuyas ? avisoDeSolo(comida.nombre, lista.siempre.length) : 'Rota entre las que valen y repite más las que tienes con corazón.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SearchField label={`Buscar en ${comida.nombre.toLowerCase()}`} value={busqueda} onChange={v => { setBusqueda(v); setVisibles(POR_PAGINA); }} placeholder="Buscar receta…" className="flex-1 min-w-0" />
          <Button size="s" variant="secondary" icon="swipe" onClick={() => empezarRepaso()}>Una a una</Button>
        </div>

        {sugeridas.length > 0 && (
          <div>
            <p className="font-mono text-caption text-ink-3 uppercase mb-2">Te pueden gustar</p>
            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5">
              {sugeridas.map(s => (
                <div key={s.receta.id} className="flex-shrink-0 w-56 flex items-center gap-2 p-2 rounded-control border bg-accent-bg border-accent-line">
                  <Miniatura receta={s.receta} />
                  <div className="flex-1 min-w-0">
                    <p className="font-sans text-label font-bold text-ink leading-tight line-clamp-2">{s.receta.name}</p>
                    <p className="font-sans text-caption text-ink-2 leading-tight">{s.motivo}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBorrador(conEstado(p, s.receta.id, 'siempre'))}
                    aria-label={`Poner siempre ${s.receta.name}`}
                    title="Siempre"
                    className="w-10 h-10 rounded-full bg-accent text-on-accent flex items-center justify-center flex-shrink-0"
                  ><Icon name="favorite" size="m" /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {!alguna && <p className="font-sans text-label text-ink-3 text-center py-6">{q ? 'Ninguna receta con ese nombre en esta comida.' : 'Ahora mismo no hay recetas para esta comida.'}</p>}
        {grupos.map(g => g.filas.length > 0 && (
          <div key={g.titulo}>
            <p className="flex items-center justify-between font-mono text-caption text-ink-3 uppercase mb-2"><span>{g.titulo}</span><span>{g.total || g.filas.length}</span></p>
            <ul className="space-y-2">
              {g.filas.map(f => (
                <Fila key={f.receta.id} fila={f} apagada={soloSuyas && f.estado === 'vale' && lista.siempre.length > 0} onEstado={e => setBorrador(conEstado(p, f.receta.id, e))} />
              ))}
            </ul>
            {g.total > g.filas.length && (
              <button type="button" onClick={() => setVisibles(v => v + POR_PAGINA)} className="w-full py-3 font-sans text-body-s text-accent-ink hover:text-accent-ink/80 transition-colors">
                Ver más ({g.total - g.filas.length})
              </button>
            )}
          </div>
        ))}

        {alimentos}
      </div>
    );
  }

  if (!cargando && comida && (vista === 'lista' || vista === 'repaso')) {
    pie = (
      <div className="flex items-center gap-3 w-full">
        <p className="flex-1 min-w-0 font-mono text-caption text-ink-2 truncate">
          {comida.cerradas ? resumenDePersonalizacion({ recipeIds: p.siempre, dislikedIds: p.no }) : cuenta}
        </p>
        <Button size="s" variant="primary" onClick={pulsarGuardar} disabled={!cambiado || guardando} loading={guardando}>Guardar</Button>
      </div>
    );
  }

  return (
    <Dialog open onClose={cerrar} size="l" title="Personalizar mi menú" footer={pie}>
      {cuerpo}
    </Dialog>
  );
}

type PropsDeEntrada = Omit<Props, 'onCerrar' | 'vistaInicial'>;

/**
 * La única puerta a los gustos del atleta, en «Mi menú» y en Perfil ›
 * Preferencias. Mientras no ha marcado nada es un aviso para empezar (o seguir)
 * los 40 platos; después, una fila fina con lo que lleva marcado.
 */
export function EntradaAPersonalizar(props: PropsDeEntrada) {
  const { email } = props;
  const [abierto, setAbierto] = useState(false);
  const { data: favoritos, isPending } = useQuery({ queryKey: ['recipeFavorites', email], queryFn: () => getRecipeFavorites(email) });
  if (isPending) return null;
  const sinEmpezar = !favoritos?.arranque && (favoritos?.recipeIds.length ?? 0) === 0 && (favoritos?.dislikedIds?.length ?? 0) === 0;
  const aMedias = sinEmpezar && (leerBorrador(email)?.respuestas.length ?? 0) > 0;
  return (
    <>
      {sinEmpezar ? (
        <div className="flex items-center gap-3 p-4 rounded-surface border bg-accent-bg border-accent-line">
          <span className="flex-shrink-0 w-10 h-10 rounded-full bg-accent/15 flex items-center justify-center">
            <Icon name="tune" size="m" className="text-accent-ink" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-sans font-bold text-body-s text-ink">Personalizar mi menú</p>
            <p className="font-sans text-caption text-ink-2">
              {aMedias ? 'Lo dejaste a medias. Sigue donde lo dejaste.' : 'Empieza por 40 platos: dos minutos y tu menú acierta más.'}
            </p>
          </div>
          <Button size="s" variant="primary" onClick={() => setAbierto(true)}>{aMedias ? 'Seguir' : 'Empezar'}</Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-surface border border-hairline bg-surface text-left hover:border-accent/40 transition-colors"
        >
          <Icon name="tune" size="m" className="text-accent-ink flex-shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block font-sans font-bold text-body-s text-ink">Personalizar mi menú</span>
            <span className="block font-sans text-caption text-ink-2 truncate">{resumenDePersonalizacion(favoritos)}</span>
          </span>
          <Icon name="chevron_right" size="m" className="text-ink-3 flex-shrink-0" />
        </button>
      )}
      {abierto && <PersonalizarMiMenu {...props} onCerrar={() => setAbierto(false)} />}
    </>
  );
}
