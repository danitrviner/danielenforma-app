import React, { useEffect, useMemo, useState } from 'react';
import type { Recipe } from '../../../types';
import type { CaprichoDelAtleta } from '../../../utils/caprichos';
import type { PatronDeArranque } from '../../../utils/arranqueDeGustos';
import { normalizeStr } from '../../../utils/foodPrefs';
import { fotoDeReceta } from '../../../utils/fotoDeReceta';
import { MAX_MIN_SOLO_RAPIDAS } from '../../../utils/tiempoDeReceta';
import {
  MAS_PLATOS, MIN_ACEPTADAS_POR_COMIDA, MOTIVOS_DE_RECHAZO, VENTANA_DE_RECHAZO,
  aceptadasEn, alimentosRepetidos, colaDelRepaso, cuentaDeVotos, debeParar, formasDeEmpezar, ingredientesDe, leVale, masPlatos,
  patronesDeTanda, platosQueQuita, quitadosRepetidos, recomendacionDePatron, rehacerPendientes, sinPendientesDe,
  type AccionDelRepaso, type AlimentoSenalado, type DatosDelRepaso, type GustoDeFruta, type MotivoDeRechazo, type PlatoDelRepaso,
  type PrefsDelRepaso, type PreguntaDelRepaso, type RespuestaDelRepaso, type TandaDelRepaso, type Voto,
} from '../../../utils/repasoDeRecetas';
import {
  recomendacion, recomendacionesDePartida,
  type NivelDeRecom, type RecomId, type RecomendacionesDelAtleta,
} from '../../../utils/recomendacionesDeDani';
import { useToast } from '../../../hooks/useToast';
import FotoDeReceta from '../../FotoDeReceta';
import { Button, Icon } from '../../ui';
import { Marco, Pie, Pregunta, Tarjeta, areaDeTexto, enListaNi } from './piezas';
import { PantallaDeCaprichos, PantallaDeFruta, PantallaDeRecomendaciones } from './RepasoExtras';

/* ═══════════════════════════════════════════════════════════════════════════
   El repaso de recetas (12-2026, Dani). La lógica está en
   utils/repasoDeRecetas.ts; aquí, las pantallas y el hilo que las une:

     aviso → platos de cada comida (una a una, cuatro botones)
           ↳ si rechaza muchas seguidas: paramos y preguntamos el porqué
           ↳ al acabar cada comida: sus patrones, con la nota de Dani
     → fruta → caprichos → «Dani te recomienda» → onTerminar

   No guarda nada en Firestore: entrega `DatosDelRepaso` a quien lo monta (el
   alta, o la puerta de «Mi menú»). Lo que lleva contestado se queda en el
   dispositivo, así que puede dejarlo a medias y seguir luego.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface PrefsDelAtleta {
  liked: readonly string[];
  disliked: readonly string[];
  preferredDishTypes?: readonly string[];
  excludedDishTypes?: readonly string[];
  quiereRapidas?: boolean;
  dislikedRecipeIds?: readonly string[];
}

interface Props {
  /** Clave de localStorage donde se guarda lo que lleva hecho. */
  claveDeBorrador: string;
  tandas: readonly TandaDelRepaso[];
  /** El recetario de cada tanda, ya con los filtros duros del atleta. */
  pools: Readonly<Record<string, readonly Recipe[]>>;
  prefs: PrefsDelAtleta;
  dietType?: string;
  frutas: readonly string[];
  caprichos: readonly CaprichoDelAtleta[];
  recomendaciones?: RecomendacionesDelAtleta;
  onTerminar: (datos: DatosDelRepaso) => void | Promise<void>;
  /** «Atrás» en la primera pantalla. */
  onAtras?: () => void;
  onSeguirLuego?: () => void;
  guardando?: boolean;
}

type Vista = 'aviso' | 'plato' | 'parar' | 'cierre' | 'fruta' | 'caprichos' | 'recomendaciones';

interface Estado {
  vista: Vista;
  cola: PlatoDelRepaso[];
  respuestas: RespuestaDelRepaso[];
  preguntas: PreguntaDelRepaso[];
  decisiones: Record<string, AccionDelRepaso>;
  noQuiero: string[];
  motivos: MotivoDeRechazo[];
  comeSiempre: Record<string, string>;
  fruta: Record<string, GustoDeFruta>;
  caprichos: CaprichoDelAtleta[];
  recomendaciones: Record<string, NivelDeRecom>;
  probar: string[];
  rechazadas: RecomId[];
  /** Comida → cuántas llevaba contestadas la última vez que paramos. */
  paradaEn: Record<string, number>;
  /** Alimentos quitados en «Con cambios» por los que ya se preguntó. */
  preguntadosQuitar: string[];
  tandaDeCierre: string | null;
}

/* ── Lo que lleva hecho, en el dispositivo ─────────────────────────────────── */

interface Guardado extends Omit<Estado, 'cola'> { v: 1; tandas: string; cola: { id: string; tanda: string; gustos: string[] }[] }

const firmaDe = (tandas: readonly TandaDelRepaso[]) => tandas.map(t => t.id).join(',');

function leer(clave: string, tandas: readonly TandaDelRepaso[], pools: Readonly<Record<string, readonly Recipe[]>>): Estado | null {
  try {
    const raw = localStorage.getItem(clave);
    const g = raw ? (JSON.parse(raw) as Guardado) : null;
    // Si ha cambiado las comidas que hace, lo guardado ya no es su repaso.
    if (!g || g.v !== 1 || g.tandas !== firmaDe(tandas) || !Array.isArray(g.cola) || !Array.isArray(g.respuestas)) return null;
    const porId = new Map<string, Recipe>();
    for (const pool of Object.values(pools)) for (const r of pool) porId.set(r.id, r);
    const cola = g.cola.map(o => (porId.has(o.id) ? { recipe: porId.get(o.id)!, tanda: o.tanda, gustos: o.gustos ?? [] } : null));
    if (cola.some(p => !p)) return null;
    const { v: _v, tandas: _t, cola: _c, ...resto } = g;
    void _v; void _t; void _c;
    return { ...resto, cola: cola as PlatoDelRepaso[] };
  } catch { return null; }
}

function escribir(clave: string, tandas: readonly TandaDelRepaso[], e: Estado) {
  try {
    const g: Guardado = { ...e, v: 1, tandas: firmaDe(tandas), cola: e.cola.map(p => ({ id: p.recipe.id, tanda: p.tanda, gustos: p.gustos })) };
    localStorage.setItem(clave, JSON.stringify(g));
  } catch { /* sin almacenamiento, simplemente no se puede seguir luego */ }
}

export function borrarBorradorDelRepaso(clave: string) {
  try { localStorage.removeItem(clave); } catch { /* nada que borrar */ }
}

/** Cuántos platos lleva contestados en un repaso a medias (0 si no ha empezado). */
export function avanceDelRepaso(clave: string): number {
  try {
    const g = JSON.parse(localStorage.getItem(clave) ?? 'null') as Guardado | null;
    return Array.isArray(g?.respuestas) ? g.respuestas.length : 0;
  } catch { return 0; }
}

/* ── Textos por comida ─────────────────────────────────────────────────────── */

const TUS: Record<string, string> = { desayuno: 'Tus desayunos', media: 'Tu media mañana', comida: 'Tus comidas', merienda: 'Tus meriendas', cena: 'Tus cenas', dulce: 'Tus dulces' };
const CON_ARTICULO: Record<string, string> = { desayuno: 'los desayunos', media: 'la media mañana', comida: 'las comidas', merienda: 'las meriendas', cena: 'las cenas', dulce: 'los dulces' };
/** «6 de las últimas 8 comidas», «6 de los últimos 8 desayunos». */
const PLATOS: Record<string, { plural: string; fem: boolean }> = {
  desayuno: { plural: 'desayunos', fem: false }, media: { plural: 'platos de media mañana', fem: false }, comida: { plural: 'comidas', fem: true },
  merienda: { plural: 'meriendas', fem: true }, cena: { plural: 'cenas', fem: true }, dulce: { plural: 'dulces', fem: false },
};
const SOLO_NO: Record<string, string> = { desayuno: 'Solo no para desayunar', media: 'Solo no a media mañana', comida: 'Solo no para comer', merienda: 'Solo no para merendar', cena: 'Solo no para cenar' };
const SUELES: Record<string, string> = { desayuno: 'desayunar', media: 'tomar a media mañana', comida: 'comer a mediodía', merienda: 'merendar', cena: 'cenar' };

const SE_PUEDE = [
  { icono: 'swap_horiz', titulo: 'Cambiar un ingrediente', texto: 'Si no tienes uno o no te apetece, lo cambias por otro parecido.' },
  { icono: 'restaurant', titulo: 'Cambiar la comida entera', texto: 'Si un día no te apetece, eliges otra con macros parecidos.' },
  { icono: 'thumb_down', titulo: 'Quitar un alimento para siempre', texto: 'Tocas el ingrediente y deja de salirte en cualquier receta.' },
];

const unicos = <T,>(xs: Iterable<T>): T[] => [...new Set(xs)];

/** Las preferencias con las que se eligen los platos que quedan: las suyas más
 *  todo lo que ha ido contando por el camino. */
function prefsEfectivas(prefs: PrefsDelAtleta, e: Pick<Estado, 'noQuiero' | 'preguntas' | 'decisiones' | 'motivos'>): PrefsDelRepaso {
  const disliked = [...prefs.disliked, ...e.noQuiero];
  const tipos = [...(prefs.excludedDishTypes ?? [])];
  for (const q of e.preguntas) {
    const accion = e.decisiones[q.clave];
    if (accion === 'noQuiero') disliked.push(...(q.patron.alimentos ?? []));
    if (accion === 'tipoExcluido' && q.patron.tipoDePlato) tipos.push(q.patron.tipoDePlato);
  }
  return {
    liked: prefs.liked, disliked, excludedDishTypes: tipos, dislikedRecipeIds: prefs.dislikedRecipeIds,
    ...(e.motivos.includes('elaboradas') ? { maxMinutos: MAX_MIN_SOLO_RAPIDAS } : {}),
    ...(e.motivos.includes('sencillos') ? { sencillas: true } : {}),
  };
}

interface ContenidoDeCierre { patrones: PatronDeArranque[]; quitados: AlimentoSenalado[]; aceptadas: number; vistas: number; pocas: boolean }

function contenidoDeCierre(e: Estado, tanda: TandaDelRepaso, prefs: PrefsDelAtleta): ContenidoDeCierre {
  const vistas = e.respuestas.filter(r => r.tanda === tanda.id).length;
  const aceptadas = aceptadasEn(e.respuestas, tanda.id);
  const yaNo = prefsEfectivas(prefs, e).disliked.map(normalizeStr);
  // Lo que ya ha dicho que no quiere (al parar) no se le pregunta otra vez,
  // salvo que Dani lo recomiende: ahí sí va su nota, por si lo quiere probar.
  const yaDicho = (p: PatronDeArranque) => p.tipo === 'alimento' && p.sentido === 'no' && !recomendacionDePatron(p)
    && (p.alimentos ?? []).every(a => yaNo.includes(normalizeStr(a)));
  return {
    patrones: patronesDeTanda(e.cola, e.respuestas, tanda.id, { liked: prefs.liked, preferredDishTypes: prefs.preferredDishTypes, quiereRapidas: prefs.quiereRapidas })
      .filter(p => !yaDicho(p)),
    quitados: quitadosRepetidos(e.respuestas, { disliked: prefsEfectivas(prefs, e).disliked }).filter(a => !e.preguntadosQuitar.includes(a.nombre)),
    aceptadas, vistas,
    pocas: tanda.slot != null && vistas > 0 && aceptadas < MIN_ACEPTADAS_POR_COMIDA && !e.comeSiempre[String(tanda.slot)],
  };
}

/* ── El hilo ───────────────────────────────────────────────────────────────── */

export default function RepasoDeRecetas({
  claveDeBorrador, tandas, pools, prefs, dietType, frutas, caprichos, recomendaciones, onTerminar, onAtras, onSeguirLuego, guardando,
}: Props) {
  const { showToast } = useToast();
  const [e, setE]: [Estado, (siguiente: Estado) => void] = useState<Estado>(() => {
    const guardado = leer(claveDeBorrador, tandas, pools);
    if (guardado) return guardado;
    const fruta: Record<string, GustoDeFruta> = {};
    const esta = (lista: readonly string[], f: string) => lista.some(x => normalizeStr(x) === normalizeStr(f));
    for (const f of frutas) { if (esta(prefs.liked, f)) fruta[f] = 'gusta'; else if (esta(prefs.disliked, f)) fruta[f] = 'no'; }
    return {
      vista: 'aviso',
      cola: colaDelRepaso(tandas, pools, { liked: prefs.liked, disliked: prefs.disliked, excludedDishTypes: prefs.excludedDishTypes, dislikedRecipeIds: prefs.dislikedRecipeIds }, { azar: Math.random }),
      respuestas: [], preguntas: [], decisiones: {}, noQuiero: [], motivos: [], comeSiempre: {}, fruta,
      caprichos: [...caprichos], recomendaciones: { ...(recomendaciones ?? {}) } as Record<string, NivelDeRecom>,
      probar: [], rechazadas: [], paradaEn: {}, preguntadosQuitar: [], tandaDeCierre: null,
    };
  });

  useEffect(() => { escribir(claveDeBorrador, tandas, e); }, [claveDeBorrador, tandas, e]);

  const tandaDe = (id: string | null | undefined) => tandas.find(t => t.id === id) ?? null;
  const hechas = e.respuestas.length;
  const actual = e.cola[hechas] ?? null;
  const porId = useMemo(() => new Map(e.cola.map(p => [p.recipe.id, p.recipe])), [e.cola]);

  /** A dónde se va después de contestar (o de saltar) en una comida. */
  function trasLaComida(estado: Estado, tandaId: string): Pick<Estado, 'vista' | 'tandaDeCierre'> {
    const sig = estado.cola[estado.respuestas.length];
    if (!sig || sig.tanda !== tandaId) {
      const t = tandaDe(tandaId);
      const c = t ? contenidoDeCierre(estado, t, prefs) : null;
      if (t && c && (c.patrones.length > 0 || c.quitados.length > 0 || c.pocas)) return { vista: 'cierre', tandaDeCierre: t.id };
      return { vista: sig ? 'plato' : 'fruta', tandaDeCierre: null };
    }
    const deLaTanda = estado.respuestas.filter(r => r.tanda === tandaId);
    // Solo en las comidas: decir que no a todos los dulces es una respuesta, no un atasco.
    const para = tandaDe(tandaId)?.slot != null && debeParar(deLaTanda, estado.paradaEn[tandaId] ?? 0);
    return { vista: para ? 'parar' : 'plato', tandaDeCierre: null };
  }

  function contestar(voto: Voto, quita?: string[]) {
    if (!actual) return;
    const respuestas = [...e.respuestas, { recipeId: actual.recipe.id, tanda: actual.tanda, voto, ...(quita && quita.length > 0 ? { quita } : {}) }];
    const nuevo = { ...e, respuestas };
    setE({ ...nuevo, ...trasLaComida(nuevo, actual.tanda) });
  }

  function atras() {
    if (e.vista === 'recomendaciones') { setE({ ...e, vista: 'caprichos' }); return; }
    if (e.vista === 'caprichos') { setE({ ...e, vista: 'fruta' }); return; }
    if (hechas === 0) { setE({ ...e, vista: 'aviso', tandaDeCierre: null }); return; }
    const ultima = e.respuestas[hechas - 1];
    // Si vuelve a una comida ya cerrada, sus preguntas se le harán otra vez.
    const preguntas = e.preguntas.filter(q => q.tanda !== ultima.tanda);
    const claves = new Set(preguntas.map(q => q.clave));
    setE({
      ...e, respuestas: e.respuestas.slice(0, -1), preguntas,
      decisiones: Object.fromEntries(Object.entries(e.decisiones).filter(([k]) => claves.has(k))),
      vista: 'plato', tandaDeCierre: null,
    });
  }

  function aplicarParada(r: { motivos: MotivoDeRechazo[]; alimentos: string[]; rechazadas: RecomId[]; comeSiempre: string }) {
    const t = tandaDe(actual?.tanda);
    if (!t) return;
    const texto = r.comeSiempre.trim();
    const base: Estado = {
      ...e,
      motivos: unicos([...e.motivos, ...r.motivos]),
      noQuiero: unicos([...e.noQuiero, ...r.alimentos]),
      rechazadas: unicos([...e.rechazadas, ...r.rechazadas]),
      paradaEn: { ...e.paradaEn, [t.id]: e.respuestas.filter(x => x.tanda === t.id).length },
      comeSiempre: t.slot != null && texto ? { ...e.comeSiempre, [String(t.slot)]: texto } : e.comeSiempre,
    };
    let cola = base.cola;
    // «Siempre como lo mismo» y lo ha escrito: lo que quedaba de esta comida sobra.
    if (r.motivos.includes('lomismo') && t.slot != null && texto) cola = sinPendientesDe(cola, hechas, t.id);
    if (r.alimentos.length > 0 || r.motivos.includes('elaboradas') || r.motivos.includes('sencillos')) {
      cola = rehacerPendientes(cola, hechas, tandas, pools, prefsEfectivas(prefs, base), { azar: Math.random });
    }
    const nuevo = { ...base, cola };
    setE({ ...nuevo, ...trasLaComida(nuevo, t.id) });
  }

  function cerrar(r: ResultadoDeCierre) {
    const t = tandaDe(e.tandaDeCierre);
    if (!t) return;
    const preguntas = [...e.preguntas.filter(q => q.tanda !== t.id), ...r.preguntas];
    const claves = new Set(preguntas.map(q => q.clave));
    const texto = r.comeSiempre.trim();
    const base: Estado = {
      ...e, preguntas,
      decisiones: { ...Object.fromEntries(Object.entries(e.decisiones).filter(([k]) => claves.has(k))), ...r.decisiones },
      // «Lo pruebo así» deshace el «no quiero» que hubiera dicho al parar.
      noQuiero: unicos([...e.noQuiero.filter(a => !r.recuperar.some(x => normalizeStr(x) === normalizeStr(a))), ...r.noQuiero]),
      preguntadosQuitar: unicos([...e.preguntadosQuitar, ...r.preguntados]),
      probar: unicos([...e.probar, ...r.probar]),
      rechazadas: unicos([...e.rechazadas.filter(id => !r.aceptadas.includes(id)), ...r.rechazadas]),
      comeSiempre: t.slot != null && texto ? { ...e.comeSiempre, [String(t.slot)]: texto } : e.comeSiempre,
      tandaDeCierre: null,
    };
    // Lo que acaba de decir también vale para las comidas que le quedan por ver.
    const cambia = r.noQuiero.length > 0 || r.recuperar.length > 0 || Object.values(r.decisiones).some(a => a === 'noQuiero' || a === 'tipoExcluido');
    const cola = cambia ? rehacerPendientes(base.cola, hechas, tandas, pools, prefsEfectivas(prefs, base), { azar: Math.random }) : base.cola;
    setE({ ...base, cola, vista: cola[hechas] ? 'plato' : 'fruta' });
  }

  function verMas() {
    const t = tandaDe(e.tandaDeCierre);
    if (!t) return;
    const cola = masPlatos(e.cola, hechas, t, pools[t.id] ?? [], prefsEfectivas(prefs, e), { azar: Math.random });
    if (cola.length === e.cola.length) { showToast('No quedan más platos nuevos que enseñarte.', 'success'); return; }
    setE({ ...e, cola, vista: 'plato', tandaDeCierre: null, paradaEn: { ...e.paradaEn, [t.id]: e.respuestas.filter(x => x.tanda === t.id).length } });
  }

  const niveles = useMemo(
    () => recomendacionesDePartida(dietType, prefsEfectivas(prefs, e).disliked, e.rechazadas, e.recomendaciones as RecomendacionesDelAtleta),
    [dietType, prefs, e],
  );

  function terminar() {
    void onTerminar({
      respuestas: e.respuestas, preguntas: e.preguntas, decisiones: e.decisiones, noQuiero: e.noQuiero, motivos: e.motivos,
      comeSiempre: e.comeSiempre, fruta: e.fruta, frutasVistas: frutas, caprichos: e.caprichos,
      recomendaciones: niveles as RecomendacionesDelAtleta, rechazadas: e.rechazadas, probar: e.probar,
    });
  }

  /* ── Pantallas ── */

  if (e.vista === 'aviso') {
    const total = e.cola.length;
    return (
      <Marco
        titulo="No busques la receta perfecta"
        subtitulo={`Vas a ver unos ${total} platos, comida a comida. Di que vale a lo que te comerías aunque le cambiases algo: después, en tu menú, vas a poder:`}
      >
        <div className="divide-y divide-hairline rounded-surface overflow-hidden border border-hairline bg-surface">
          {SE_PUEDE.map(x => (
            <div key={x.titulo} className="flex items-start gap-3 p-3">
              <Icon name={x.icono} size="m" className="mt-0.5 flex-shrink-0 text-accent-ink" />
              <div className="min-w-0">
                <p className="font-sans font-bold text-label text-ink leading-tight">{x.titulo}</p>
                <p className="font-sans text-caption text-ink-3">{x.texto}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="font-sans text-caption text-ink-3">«No» déjalo para lo que no te comerías de ninguna forma. Si te vale quitándole algo, toca «Con cambios».</p>
        <Pie
          onAtras={onAtras}
          siguiente={hechas > 0 ? `Seguir donde lo dejé (${hechas} de ${total})` : 'Empezar'}
          onSiguiente={() => setE({ ...e, vista: actual ? 'plato' : 'fruta' })}
        />
      </Marco>
    );
  }

  if (e.vista === 'fruta') {
    return <PantallaDeFruta frutas={frutas} gustos={e.fruta} onCambio={fruta => setE({ ...e, fruta })} onAtras={atras} onSiguiente={() => setE({ ...e, vista: 'caprichos' })} />;
  }
  if (e.vista === 'caprichos') {
    return <PantallaDeCaprichos caprichos={e.caprichos} onCambio={c => setE({ ...e, caprichos: c })} onAtras={atras} onSiguiente={() => setE({ ...e, vista: 'recomendaciones' })} />;
  }
  if (e.vista === 'recomendaciones') {
    return <PantallaDeRecomendaciones dietType={dietType} niveles={niveles} rechazadas={e.rechazadas} onCambio={n => setE({ ...e, recomendaciones: n })} onAtras={atras} onSiguiente={terminar} guardando={guardando} />;
  }

  if (e.vista === 'cierre') {
    const t = tandaDe(e.tandaDeCierre);
    if (t) {
      const sig = tandaDe(actual?.tanda);
      const rechazadas = new Set<string>(e.respuestas.filter(r => !leVale(r)).map(r => r.recipeId));
      return (
        <React.Fragment key={t.id}><Cierre
          tanda={t}
          contenido={contenidoDeCierre(e, t, prefs)}
          despues={sig ? CON_ARTICULO[sig.id] ?? sig.titulo.toLowerCase() : 'la fruta'}
          votos={cuentaDeVotos(e.respuestas.filter(r => r.tanda === t.id))}
          comeSiempre={t.slot != null ? e.comeSiempre[String(t.slot)] ?? '' : ''}
          formas={p => formasDeEmpezar(pools[t.id] ?? [], { alimentos: p.alimentos, tipoDePlato: p.tipoDePlato }, rechazadas, prefsEfectivas(prefs, e).disliked)}
          onConfirmar={cerrar}
          onVerMas={verMas}
          onAtras={atras}
        /></React.Fragment>
      );
    }
  }

  if (e.vista === 'parar' && actual) {
    const t = tandaDe(actual.tanda);
    if (t) {
      const deLaTanda = e.respuestas.filter(r => r.tanda === t.id);
      const ventana = deLaTanda.slice(e.paradaEn[t.id] ?? 0).slice(-VENTANA_DE_RECHAZO);
      const recetasDe = (rs: readonly RespuestaDelRepaso[]) => rs.map(r => porId.get(r.recipeId)).filter((r): r is Recipe => !!r);
      return (
        <React.Fragment key={`${t.id}-${deLaTanda.length}`}><Parada
          tanda={t}
          noes={ventana.filter(r => !leVale(r)).length}
          de={ventana.length}
          repetidos={alimentosRepetidos(recetasDe(e.respuestas.filter(r => !leVale(r))), recetasDe(e.respuestas.filter(leVale)), { disliked: prefsEfectivas(prefs, e).disliked, liked: prefs.liked })}
          pools={pools}
          comeSiempre={t.slot != null ? e.comeSiempre[String(t.slot)] ?? '' : ''}
          onAplicar={aplicarParada}
          onAtras={atras}
        /></React.Fragment>
      );
    }
  }

  if (!actual) {
    // Sin platos que enseñar (recetario vacío o sin conexión): se sigue con lo demás.
    return <PantallaDeFruta frutas={frutas} gustos={e.fruta} onCambio={fruta => setE({ ...e, fruta })} onAtras={atras} onSiguiente={() => setE({ ...e, vista: 'caprichos' })} />;
  }

  const tanda = tandaDe(actual.tanda);
  const deCadaTanda = tandas
    .map(t => ({ t, total: e.cola.filter(p => p.tanda === t.id).length, hechas: e.respuestas.filter(r => r.tanda === t.id).length }))
    .filter(x => x.total > 0);
  const esta = deCadaTanda.find(x => x.t.id === actual.tanda);
  const siguiente = deCadaTanda[deCadaTanda.findIndex(x => x.t.id === actual.tanda) + 1];

  return (
    <Marco titulo={TUS[actual.tanda] ?? tanda?.titulo ?? 'Tus platos'} subtitulo={tanda?.pregunta}>
      <div>
        <div className="flex gap-1">
          {deCadaTanda.map(x => (
            <div key={x.t.id} className="h-1.5 rounded-full bg-raised overflow-hidden" style={{ flexGrow: x.total }}>
              <div className="h-full bg-accent transition-[width] duration-(--duration-state)" style={{ width: `${Math.round((x.hechas / x.total) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-2">
          <span className="font-sans text-caption font-bold text-ink">{tanda?.titulo} · {Math.min((esta?.hechas ?? 0) + 1, esta?.total ?? 1)} de {esta?.total ?? 1}</span>
          <span className="font-mono text-caption text-ink-3">Después: {siguiente ? siguiente.t.titulo.toLowerCase() : 'fruta'}</span>
        </div>
      </div>
      <React.Fragment key={actual.recipe.id}><Plato
        plato={actual}
        etiqueta={tanda?.una ?? ''}
        onVoto={contestar}
        onAtras={hechas > 0 || onAtras ? () => (hechas > 0 ? atras() : setE({ ...e, vista: 'aviso' })) : undefined}
        onSeguirLuego={onSeguirLuego}
      /></React.Fragment>
    </Marco>
  );
}

/* ── Un plato y sus cuatro botones ─────────────────────────────────────────── */

function Plato({ plato, etiqueta, onVoto, onAtras, onSeguirLuego }: {
  plato: PlatoDelRepaso; etiqueta: string;
  onVoto: (voto: Voto, quita?: string[]) => void;
  onAtras?: () => void; onSeguirLuego?: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [quita, setQuita] = useState<string[]>([]);
  const ingredientes = useMemo(() => ingredientesDe(plato.recipe), [plato.recipe]);
  const botones: { titulo: string; icono: string; clase: string; alPulsar: () => void }[] = [
    { titulo: 'No', icono: 'block', clase: 'bg-surface border-danger text-danger', alPulsar: () => onVoto('no') },
    { titulo: 'Con cambios', icono: 'swap_horiz', clase: abierto ? 'bg-raised border-accent text-accent-ink' : 'bg-surface border-control-line text-ink', alPulsar: () => setAbierto(a => !a) },
    { titulo: 'Vale', icono: 'check', clase: 'bg-surface border-control-line text-ink', alPulsar: () => onVoto('vale') },
    { titulo: 'Siempre', icono: 'favorite', clase: 'bg-accent border-accent-press text-on-accent', alPulsar: () => onVoto('siempre') },
  ];
  return (
    <>
      <Tarjeta recipe={plato.recipe} etiqueta={etiqueta} gustos={plato.gustos} baja={abierto} />
      <div className="grid grid-cols-4 gap-1.5">
        {botones.map(b => (
          <button
            key={b.titulo} type="button" onClick={b.alPulsar} aria-pressed={b.titulo === 'Con cambios' ? abierto : undefined}
            className={`flex flex-col items-center justify-start gap-1 py-3 rounded-control border font-sans text-caption font-bold leading-tight transition-colors ${b.clase}`}
          >
            <Icon name={b.icono} size="l" />{b.titulo}
          </button>
        ))}
      </div>
      {abierto ? (
        <div className="p-3 bg-bg border border-hairline rounded-control space-y-2">
          <p className="font-sans text-body-s text-ink">¿Qué le quitarías o cambiarías?</p>
          {ingredientes.length === 0
            ? <p className="font-sans text-caption text-ink-3">Esta receta no trae la lista de ingredientes. Si te la comerías, di «Vale»: en tu menú podrás cambiarle lo que quieras.</p>
            : (
              <div className="flex flex-wrap gap-1.5">
                {ingredientes.map(a => {
                  const on = quita.includes(a);
                  return (
                    <button
                      key={a} type="button" aria-pressed={on} onClick={() => setQuita(antes => (antes.includes(a) ? antes.filter(x => x !== a) : [...antes, a]))}
                      className={`px-3 py-2 rounded-control border font-sans text-label text-left transition-colors ${on ? 'bg-surface border-danger text-danger line-through' : 'bg-raised border-strong text-ink-2'}`}
                    >{a}</button>
                  );
                })}
              </div>
            )}
          <Button variant="primary" fullWidth disabled={quita.length === 0} onClick={() => onVoto('cambios', quita)}>
            {quita.length === 0 ? 'Toca lo que cambiarías' : `Me vale sin ${enListaNi(quita)}`}
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          {onAtras ? <button type="button" onClick={onAtras} className="font-sans text-caption text-info hover:text-ink">Atrás</button> : <span />}
          {onSeguirLuego && <button type="button" onClick={onSeguirLuego} className="font-sans text-caption text-ink-3 hover:text-ink">Seguir luego</button>}
        </div>
      )}
    </>
  );
}

/* ── Cuando rechaza muchas ─────────────────────────────────────────────────── */

function Parada({ tanda, noes, de, repetidos, pools, comeSiempre, onAplicar, onAtras }: {
  tanda: TandaDelRepaso; noes: number; de: number;
  repetidos: readonly AlimentoSenalado[];
  pools: Readonly<Record<string, readonly Recipe[]>>;
  comeSiempre: string;
  onAplicar: (r: { motivos: MotivoDeRechazo[]; alimentos: string[]; rechazadas: RecomId[]; comeSiempre: string }) => void;
  onAtras: () => void;
}) {
  const [paso, setPaso] = useState<'motivos' | 'alimentos' | 'siempre'>('motivos');
  const [sel, setSel] = useState<MotivoDeRechazo[]>([]);
  const [no, setNo] = useState<string[]>([]);
  const [texto, setTexto] = useState(comeSiempre);
  // «Siempre como lo mismo» solo tiene sentido en una comida, no en los dulces.
  const motivos = MOTIVOS_DE_RECHAZO.filter(m => m.id !== 'lomismo' || tanda.slot != null);
  const alimentos = repetidos.filter(a => no.includes(a.nombre)).flatMap(a => a.alimentos);
  const seVan = useMemo(() => platosQueQuita(pools, alimentos), [pools, alimentos]);
  const platos = PLATOS[tanda.id] ?? { plural: 'platos', fem: false };
  const ultimas = de === 1 ? (platos.fem ? 'la última' : 'el último') : `${platos.fem ? 'las últimas' : 'los últimos'} ${de}`;

  const aplicar = (conAlimentos: string[]) => onAplicar({
    motivos: sel, alimentos: conAlimentos, comeSiempre: sel.includes('lomismo') ? texto : '',
    // Quitar un alimento que Dani recomienda cuenta como rechazar esa recomendación.
    rechazadas: conAlimentos.length === 0 ? [] : repetidos.filter(a => no.includes(a.nombre))
      .map(a => recomendacionDePatron({ sentido: 'no', tipo: 'alimento', alimentos: a.alimentos }))
      .filter((id): id is RecomId => !!id),
  });
  const trasAlimentos = (conAlimentos: string[]) => (sel.includes('lomismo') ? setPaso('siempre') : aplicar(conAlimentos));

  if (paso === 'alimentos') {
    return (
      <Marco titulo="¿Es por algo de esto?" subtitulo="En los platos que has dejado fuera se repiten estos alimentos. Marca los que no quieres y dejan de salirte.">
        <div className="flex flex-wrap gap-2">
          {repetidos.map(a => {
            const on = no.includes(a.nombre);
            return (
              <button
                key={a.nombre} type="button" aria-pressed={on} onClick={() => setNo(antes => (antes.includes(a.nombre) ? antes.filter(x => x !== a.nombre) : [...antes, a.nombre]))}
                className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-control border font-sans text-body-s transition-colors ${on ? 'bg-surface border-danger text-danger' : 'bg-surface border-hairline text-ink-2'}`}
              >
                {on && <Icon name="thumb_down" size="s" />}{a.nombre}<span className="font-mono text-caption opacity-70">en {a.veces}</span>
              </button>
            );
          })}
        </div>
        {no.length > 0 && <p className="font-mono text-caption text-accent-ink">Con {enListaNi(no).replace(/ ni /, ' y ')} fuera se {seVan === 1 ? 'va 1 plato' : `van ${seVan} platos`} de tu lista.</p>}
        <button type="button" onClick={() => { setNo([]); trasAlimentos([]); }} className="w-full font-sans text-caption text-info hover:text-ink">No es por los alimentos</button>
        <Pie onAtras={() => setPaso('motivos')} siguiente={no.length > 0 ? 'Quitar y ver otros' : 'Seguir'} onSiguiente={() => trasAlimentos(alimentos)} />
      </Marco>
    );
  }

  if (paso === 'siempre') {
    return (
      <Marco titulo={`¿Qué sueles ${SUELES[tanda.id] ?? 'comer'}?`} subtitulo="Cuéntanos lo que comes de verdad y tu entrenador te monta esta comida a tu medida. No te enseñamos más platos de esta comida.">
        <textarea value={texto} onChange={ev => setTexto(ev.target.value)} rows={4} maxLength={400} placeholder="Tostadas con tomate y un café con leche…" className={areaDeTexto} />
        <Pie onAtras={() => setPaso(sel.includes('ingredientes') && repetidos.length > 0 ? 'alimentos' : 'motivos')} siguiente="Guardar y seguir" bloqueado={texto.trim() === ''} onSiguiente={() => aplicar(alimentos)} />
      </Marco>
    );
  }

  return (
    <Marco titulo="Paramos un momento" subtitulo={`Has dicho que no a ${noes} de ${ultimas} ${platos.plural}. Para no seguir a ciegas: ¿qué es lo que no te cuadra? Puedes marcar varias.`}>
      <div className="space-y-2">
        {motivos.map(m => {
          const on = sel.includes(m.id);
          return (
            <button
              key={m.id} type="button" aria-pressed={on} onClick={() => setSel(antes => (antes.includes(m.id) ? antes.filter(x => x !== m.id) : [...antes, m.id]))}
              className={`flex w-full items-start gap-3 p-3 rounded-control border text-left transition-colors ${on ? 'bg-accent border-accent-press text-on-accent' : 'bg-surface border-hairline text-ink-2'}`}
            >
              <Icon name={m.icono} size="m" className="mt-0.5 flex-shrink-0" />
              <span className="min-w-0">
                <span className="block font-sans font-bold text-label leading-tight">{m.titulo}</span>
                <span className="block font-sans text-caption opacity-80">{m.hace}</span>
              </span>
            </button>
          );
        })}
      </div>
      <Pie
        onAtras={onAtras}
        siguiente={sel.length === 0 ? 'Ninguna, sigo igual' : 'Seguir'}
        onSiguiente={() => {
          if (sel.includes('ingredientes') && repetidos.length > 0) setPaso('alimentos');
          else if (sel.includes('lomismo')) setPaso('siempre');
          else aplicar([]);
        }}
      />
    </Marco>
  );
}

/* ── Al acabar una comida ──────────────────────────────────────────────────── */

interface ResultadoDeCierre {
  preguntas: PreguntaDelRepaso[];
  decisiones: Record<string, AccionDelRepaso>;
  noQuiero: string[];
  /** Alimentos que vuelve a aceptar («Lo pruebo así»). */
  recuperar: string[];
  preguntados: string[];
  probar: string[];
  rechazadas: RecomId[];
  /** Recomendaciones que había rechazado y ahora va a probar. */
  aceptadas: RecomId[];
  comeSiempre: string;
}

interface OpcionDeCierre { texto: string; accion: AccionDelRepaso; probar?: boolean; rechaza?: boolean }

function Cierre({ tanda, contenido, despues, votos, comeSiempre, formas, onConfirmar, onVerMas, onAtras }: {
  tanda: TandaDelRepaso;
  contenido: ContenidoDeCierre;
  despues: string;
  votos: Record<Voto, number>;
  comeSiempre: string;
  formas: (p: PatronDeArranque) => Recipe[];
  onConfirmar: (r: ResultadoDeCierre) => void;
  onVerMas: () => void;
  onAtras: () => void;
}) {
  const [elegidas, setElegidas] = useState<Record<string, number>>({});
  const [quitar, setQuitar] = useState<Record<string, number>>({});
  const [texto, setTexto] = useState(comeSiempre);
  const enEsta = SOLO_NO[tanda.id] ?? 'Solo no en esta comida';

  const preguntas = useMemo(() => contenido.patrones.map(p => {
    const recom = recomendacionDePatron(p);
    const soloAqui: OpcionDeCierre[] = p.sentido === 'no' && tanda.slot != null && p.tipo !== 'tiempo' ? [{ texto: enEsta, accion: 'noEnEstaComida' }] : [];
    const opciones: OpcionDeCierre[] = recom
      ? [{ texto: 'Lo pruebo así', accion: 'nada', probar: true }, { texto: 'No, quítalo', accion: p.opciones[0].accion, rechaza: true }, ...soloAqui]
      : [...p.opciones, ...soloAqui];
    return { clave: `${tanda.id}|${p.id}`, patron: p, recom, opciones, formas: recom ? formas(p) : [] };
  // `formas` cambia en cada render del padre; el contenido de un cierre no.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [contenido.patrones, tanda.id, tanda.slot, enEsta]);

  const faltan = preguntas.some(q => elegidas[q.clave] == null) || contenido.quitados.some(a => quitar[a.nombre] == null);
  const cuantas = preguntas.length + contenido.quitados.length;

  const confirmar = () => {
    const r: ResultadoDeCierre = { preguntas: [], decisiones: {}, noQuiero: [], recuperar: [], preguntados: [], probar: [], rechazadas: [], aceptadas: [], comeSiempre: contenido.pocas ? texto : '' };
    for (const q of preguntas) {
      const o = q.opciones[elegidas[q.clave]];
      if (!o) continue;
      r.preguntas.push({ clave: q.clave, tanda: tanda.id, slot: tanda.slot, patron: q.patron });
      r.decisiones[q.clave] = o.accion;
      if (o.probar) { r.probar.push(...q.formas.map(f => f.id)); r.recuperar.push(...(q.patron.alimentos ?? [])); }
      if (o.rechaza && q.recom) r.rechazadas.push(q.recom);
      if (o.probar && q.recom) r.aceptadas.push(q.recom);
    }
    for (const a of contenido.quitados) {
      r.preguntados.push(a.nombre);
      if (quitar[a.nombre] === 0) r.noQuiero.push(...a.alimentos);
    }
    onConfirmar(r);
  };

  return (
    <Marco
      titulo={`${tanda.titulo}, hecho`}
      subtitulo={cuantas > 0 ? `Antes de pasar a ${despues}, ${cuantas === 1 ? 'una pregunta' : `${cuantas} preguntas`}.` : `Antes de pasar a ${despues}, mira esto.`}
    >
      {preguntas.map(q => {
        const elegir = (i: number) => setElegidas(antes => ({ ...antes, [q.clave]: i }));
        if (!q.recom) {
          return <React.Fragment key={q.clave}><Pregunta titulo={q.patron.titulo} detalle={q.patron.detalle} opciones={q.opciones.map(o => o.texto)} elegida={elegidas[q.clave]} alElegir={elegir} /></React.Fragment>;
        }
        const rec = recomendacion(q.recom);
        return (
          <div key={q.clave} className="bg-surface border border-accent/25 rounded-surface p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-accent text-on-accent font-sans font-bold text-label">D</span>
              <div>
                <p className="font-sans font-bold text-label text-ink leading-tight">Dani · sobre {rec.sobre}</p>
                <p className="font-mono text-caption text-ink-3">Has dejado fuera {q.patron.total - q.patron.si} de {q.patron.total} platos</p>
              </div>
            </div>
            <p className="font-sans text-body-s text-ink-2">{rec.nota}</p>
            {q.formas.length > 0 && (
              <>
                <p className="font-sans text-caption uppercase text-ink-3">{q.formas.length === 1 ? 'Una forma de empezar' : `${q.formas.length === 2 ? 'Dos' : 'Tres'} formas de empezar`}</p>
                <div className="grid grid-cols-3 gap-2">
                  {q.formas.map(f => (
                    <div key={f.id} className="space-y-1">
                      <div className="relative aspect-square rounded-control overflow-hidden bg-raised">
                        <FotoDeReceta src={fotoDeReceta(f)} alt={f.name} className="absolute inset-0 w-full h-full object-cover" fallback={<div className="absolute inset-0 flex items-center justify-center"><Icon name="restaurant" size="l" className="text-ink-3" /></div>} />
                      </div>
                      <p className="font-sans text-caption text-ink-2 leading-tight line-clamp-3">{f.name}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {q.opciones.map((o, i) => (
                <button
                  key={o.texto} type="button" onClick={() => elegir(i)} aria-pressed={elegidas[q.clave] === i}
                  className={`flex-1 min-w-[8rem] px-3 py-2.5 rounded-control border font-sans text-label font-bold transition-colors ${elegidas[q.clave] === i ? 'bg-accent border-accent-press text-on-accent' : 'bg-raised border-strong text-ink-2 hover:text-ink'}`}
                >{o.texto}</button>
              ))}
            </div>
            {q.opciones[elegidas[q.clave]]?.rechaza && <p className="font-mono text-caption text-ink-3">Hecho: mandas tú. No saldrá en tu menú.</p>}
          </div>
        );
      })}

      {contenido.quitados.map(a => (
        <React.Fragment key={a.nombre}>
          <Pregunta
            titulo={`${a.nombre}: lo has quitado en ${a.veces} platos`} detalle="¿Lo quitamos de todas tus recetas?"
            opciones={['Sí, de todas', 'Solo de esos platos']} elegida={quitar[a.nombre]} alElegir={i => setQuitar(antes => ({ ...antes, [a.nombre]: i }))}
          />
        </React.Fragment>
      ))}

      {contenido.pocas && (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-control border border-hairline bg-bg p-3">
            <Icon name="info" size="s" className="mt-0.5 flex-shrink-0 text-accent-ink" />
            <p className="font-sans text-caption text-ink-2">
              Solo te {contenido.aceptadas === 1 ? 'ha valido 1 plato' : `han valido ${contenido.aceptadas} platos`} de {contenido.vistas}. Con tan pocos esta comida se repetirá mucho: mira otros {MAS_PLATOS}, o cuéntanos lo que sueles {SUELES[tanda.id] ?? 'comer'} y tu entrenador te la monta a medida.
            </p>
          </div>
          <textarea value={texto} onChange={ev => setTexto(ev.target.value)} rows={3} maxLength={400} placeholder={`Lo que sueles ${SUELES[tanda.id] ?? 'comer'}…`} className={areaDeTexto} />
          <Button variant="secondary" fullWidth onClick={onVerMas}>Ver {MAS_PLATOS} platos más</Button>
        </div>
      )}

      <p className="font-mono text-caption text-ink-3 text-center">{votos.siempre} siempre · {votos.vale} valen · {votos.cambios} con cambios · {votos.no} no</p>
      <Pie onAtras={onAtras} siguiente={`Seguir con ${despues}`} bloqueado={faltan} onSiguiente={confirmar} />
    </Marco>
  );
}
