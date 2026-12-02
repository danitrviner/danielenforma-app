import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { entrarEnModoPaseo } from '../../firebase';
import { Button, Icon } from '../../components/ui';
import type { CapituloPaseo, EscenaPaseo } from './tipos';
import Foco from './motor/Foco';
import { esperar } from './motor/objetivo';

/* ═══════════════════════════════════════════════════════════════════════════
   Paseo por la app — la pantalla entera.

   Dos vistas: la portada (los capítulos, cuáles están vistos, «Empezar») y el
   recorrido (una escena montada debajo y la tarjeta de Dani encima).

   Ocupa toda la pantalla y sustituye a lo que hubiera: quien lo abre (la sala
   de espera, Ajustes) deja de pintar lo suyo mientras dura. Por eso el motor
   puede buscar los objetivos en todo el documento sin encontrarse dos veces la
   misma pantalla.

   Los datos son de un atleta de ejemplo y viven en una caché propia
   (`sembrar`), con `staleTime: Infinity`: ninguna consulta sale hacia
   Firestore, y `entrarEnModoPaseo` frena cualquier escritura.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  capitulos: CapituloPaseo[];
  escenas: EscenaPaseo[];
  /** Mete en la caché del paseo los datos del atleta de ejemplo. */
  sembrar: (qc: QueryClient) => void;
  /** Lo que haya que preparar fuera de la caché antes de montar nada (el
   *  recetario de ejemplo). Devuelve cómo deshacerlo al cerrar. */
  preparar?: () => () => void;
  /** Borra lo que las pantallas dejen fuera de la caché (almacenamiento del
   *  navegador). Se llama antes de montar cada escena y al cerrar. */
  limpiar?: () => void;
  /** Capítulos que el atleta ya había terminado al abrir. */
  vistos?: string[];
  /** Capítulo por el que empezar sin pasar por la portada. */
  empezarEn?: string;
  /** Al cerrar, con los capítulos terminados (los de antes y los de ahora). */
  onSalir: (vistos: string[]) => void;
  /** Banco de pruebas: pasos cuyo objetivo no ha aparecido. */
  onSinObjetivo?: (pasoId: string) => void;
}

type Posicion = { capitulo: number; paso: number };

/** Lo que tarda como mucho en aparecer una pantalla que se carga a trozos. */
const ESPERA_ESCENA_MS = 8000;

export default function PaseoPorLaApp({
  capitulos, escenas, sembrar, preparar, limpiar, vistos: vistosAlAbrir = [], empezarEn, onSalir, onSinObjetivo,
}: Props) {
  const [vistos, setVistos] = useState<string[]>(vistosAlAbrir);
  const [pos, setPos] = useState<Posicion | null>(() => {
    const i = empezarEn ? capitulos.findIndex(c => c.id === empezarEn) : -1;
    return i >= 0 ? { capitulo: i, paso: 0 } : null;
  });
  const [terminado, setTerminado] = useState(false);

  const cliente = useMemo(() => {
    const qc = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnMount: false, refetchOnWindowFocus: false, refetchOnReconnect: false } },
    });
    sembrar(qc);
    return qc;
  }, [sembrar]);

  // En el primer render y no en un efecto: tiene que estar hecho antes de que
  // la primera pantalla se monte y pida lo suyo.
  const deshacer = useRef<(() => void) | null>(null);
  if (!deshacer.current && preparar) deshacer.current = preparar();
  useEffect(() => {
    // En desarrollo React monta, desmonta y vuelve a montar: se repone aquí.
    if (!deshacer.current && preparar) deshacer.current = preparar();
    return () => { deshacer.current?.(); deshacer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sin escrituras mientras el paseo esté abierto, portada incluida.
  useEffect(() => entrarEnModoPaseo(), []);

  // Y sin lecturas: con la red de las consultas cortada, una que no encuentre
  // su dato sembrado se queda en espera en vez de irse a Firestore a preguntar
  // por un atleta que no existe. `onlineManager` es de toda la app, pero
  // mientras el paseo está abierto no hay otra pantalla montada que consulte.
  useEffect(() => {
    onlineManager.setOnline(false);
    return () => onlineManager.setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
  }, []);

  // Banco de pruebas: qué consulta se ha quedado sin dato.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const avisadas = new Set<string>();
    return cliente.getQueryCache().subscribe(e => {
      const q = e.query;
      if (q.state.data !== undefined || q.state.fetchStatus === 'idle') return;
      const clave = JSON.stringify(q.queryKey);
      if (avisadas.has(clave)) return;
      avisadas.add(clave);
      console.warn(`[paseo] consulta sin sembrar: ${clave}`);
    });
  }, [cliente]);

  useEffect(() => () => limpiar?.(), [limpiar]);

  const marcarVisto = (id: string) => setVistos(v => (v.includes(id) ? v : [...v, id]));

  const siguiente = () => {
    if (!pos) return;
    const cap = capitulos[pos.capitulo];
    if (pos.paso < cap.pasos.length - 1) { setPos({ ...pos, paso: pos.paso + 1 }); return; }
    marcarVisto(cap.id);
    if (pos.capitulo < capitulos.length - 1) { setPos({ capitulo: pos.capitulo + 1, paso: 0 }); return; }
    setTerminado(true);
    setPos(null);
  };

  const atras = () => {
    if (!pos) return;
    if (pos.paso > 0) { setPos({ ...pos, paso: pos.paso - 1 }); return; }
    if (pos.capitulo > 0) {
      const anterior = capitulos[pos.capitulo - 1];
      setPos({ capitulo: pos.capitulo - 1, paso: anterior.pasos.length - 1 });
    }
  };

  if (!pos) {
    return (
      <Portada
        capitulos={capitulos}
        vistos={vistos}
        terminado={terminado}
        onEmpezar={i => { setTerminado(false); setPos({ capitulo: i, paso: 0 }); }}
        onSalir={() => onSalir(vistos)}
      />
    );
  }

  const cap = capitulos[pos.capitulo];
  const paso = cap.pasos[pos.paso];
  const escena = escenas.find(e => e.id === paso.escena);
  const esUltimoDelCapitulo = pos.paso === cap.pasos.length - 1;
  const esUltimo = esUltimoDelCapitulo && pos.capitulo === capitulos.length - 1;
  const esPrimero = pos.capitulo === 0 && pos.paso === 0;
  const etiquetaSiguiente = esUltimo
    ? 'Terminar el paseo'
    : esUltimoDelCapitulo
      ? `Siguiente: ${capitulos[pos.capitulo + 1].titulo}`
      : 'Siguiente';

  return (
    <QueryClientProvider client={cliente}>
      <Recorrido
        escena={escena}
        limpiar={limpiar}
        clave={`${cap.id}/${paso.id}`}
        objetivo={paso.objetivo}
        onSiguiente={siguiente}
        onAtras={atras}
        onCerrar={() => setPos(null)}
        onSinObjetivo={() => onSinObjetivo?.(`${cap.id}/${paso.id}`)}
      >
        <div className="space-y-3 px-5 pb-4 pt-4">
          <div className="flex items-center gap-2">
            <span className="flex min-w-0 items-center gap-1.5 rounded-chip bg-accent-bg px-2 py-1 font-mono text-caption font-bold uppercase tracking-wide text-accent-ink">
              <Icon name={cap.icono} size="s" />
              <span className="truncate">{cap.titulo}</span>
            </span>
            <span className="ml-auto shrink-0 font-mono text-caption tabular-nums text-ink-3">
              {pos.paso + 1} de {cap.pasos.length}
            </span>
            {/* `relative` es obligatorio con `zona-tactil`: su zona ampliada se
                coloca respecto al antepasado posicionado más cercano, y sin él
                era la tarjeta entera. Todo toque en la tarjeta —«Siguiente»
                incluido— caía en esta X y cerraba el recorrido (02-12). */}
            <button
              type="button"
              onClick={() => setPos(null)}
              aria-label="Salir del recorrido y volver a los capítulos"
              className="zona-tactil relative -mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-3 hover:text-ink"
            >
              <Icon name="close" size="m" />
            </button>
          </div>

          {/* Un tramo por paso del capítulo: se ve cuánto queda sin leer números. */}
          <div className="flex gap-1" aria-hidden>
            {cap.pasos.map((p, i) => (
              <span key={p.id} className={`h-1 flex-1 rounded-full transition-colors duration-(--duration-state) ${i <= pos.paso ? 'bg-accent' : 'bg-track'}`} />
            ))}
          </div>

          <div
            data-paseo-desplaza
            key={paso.id}
            aria-live="polite"
            className="max-h-[42vh] animate-fade-up space-y-2 overflow-y-auto overscroll-contain"
          >
            <h2 className="font-display text-title-m font-black text-ink text-balance">{paso.titulo}</h2>
            {paso.texto.map((t, i) => (
              <p key={i} className="font-sans text-body-s leading-relaxed text-ink-2 text-pretty">{t}</p>
            ))}
            {paso.puntos && (
              <ul className="m-0 list-none space-y-1.5 pl-0">
                {paso.puntos.map((t, i) => (
                  <li key={i} className="flex gap-2 font-sans text-body-s leading-relaxed text-ink-2">
                    <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span className="text-pretty">{t}</span>
                  </li>
                ))}
              </ul>
            )}
            {paso.consejo && (
              <p className="flex gap-2 rounded-control border border-accent-line bg-accent-bg/50 px-3 py-2 font-sans text-body-s leading-relaxed text-ink text-pretty">
                <Icon name="lightbulb" size="s" className="mt-0.5 shrink-0 text-accent-ink" />
                <span>{paso.consejo}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            {!esPrimero && (
              <Button variant="secondary" size="m" icon="arrow_back" onClick={atras} label="Paso anterior" className="shrink-0" />
            )}
            <div data-paseo-principal className="min-w-0 flex-1">
              <Button variant="primary" size="m" fullWidth onClick={siguiente} iconTrailing={esUltimo ? undefined : 'arrow_forward'}>
                <span className="truncate">{etiquetaSiguiente}</span>
              </Button>
            </div>
          </div>
        </div>
      </Recorrido>
    </QueryClientProvider>
  );
}

/* ── El recorrido: la escena debajo y el foco encima ───────────────────────── */

function Recorrido({
  escena, limpiar, clave, objetivo, onSiguiente, onAtras, onCerrar, onSinObjetivo, children,
}: {
  escena: EscenaPaseo | undefined;
  limpiar?: () => void;
  clave: string;
  objetivo?: string;
  onSiguiente: () => void;
  onAtras: () => void;
  onCerrar: () => void;
  onSinObjetivo: () => void;
  children: React.ReactNode;
}) {
  const escenaId = escena?.id ?? '';
  // Antes de que la escena nueva lea nada: en el render, no en un efecto, que
  // llegaría después de que la pantalla ya hubiera montado con lo viejo.
  const limpiadaPara = useRef<string | null>(null);
  if (limpiadaPara.current !== escenaId) {
    limpiadaPara.current = escenaId;
    limpiar?.();
  }
  // La escena «lista» es la que ya está montada y con sus hojas abiertas. Se
  // guarda su id y no un booleano: al cambiar de escena deja de estar lista en
  // el mismo render, sin esperar a que corra el efecto.
  const [lista, setLista] = useState<string | null>(null);
  const abrir = useRef(escena?.abrir);
  abrir.current = escena?.abrir;

  useEffect(() => {
    let cancelado = false;
    const estaCancelado = () => cancelado;
    window.scrollTo({ top: 0, behavior: 'instant' });
    (async () => {
      for (const selector of abrir.current ?? []) {
        const el = await esperar(selector, ESPERA_ESCENA_MS, estaCancelado);
        if (cancelado) return;
        if (!el) { if (import.meta.env.DEV) console.warn(`[paseo] la escena «${escenaId}» no encontró «${selector}» para abrirlo`); break; }
        el[0].click();
        // Dos fotogramas: uno para que React pinte, otro para que el portal de
        // la hoja exista antes de buscar dentro.
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      if (!cancelado) setLista(escenaId);
    })();
    return () => { cancelado = true; };
  }, [escenaId]);

  return (
    <>
      {/* Aire abajo de sobra: lo último de la pantalla tiene que poder subir
          hasta quedar por encima de la tarjeta. */}
      <div className="min-h-screen bg-bg pb-[85vh] text-ink" aria-hidden data-paseo-escena={escenaId}>
        {/* A lo ancho de un móvil también en pantalla grande: es como la usan
            los atletas y como está calcado el marco (cabecera y barra). */}
        <div className="mx-auto max-w-lg">
          <Suspense fallback={null}>
            <React.Fragment key={escenaId}>{escena?.montar()}</React.Fragment>
          </Suspense>
        </div>
      </div>
      <Foco
        clave={clave}
        objetivo={objetivo}
        listo={lista === escenaId}
        onSiguiente={onSiguiente}
        onAtras={onAtras}
        onCerrar={onCerrar}
        onSinObjetivo={onSinObjetivo}
      >
        {children}
      </Foco>
    </>
  );
}

/* ── La portada: los capítulos ─────────────────────────────────────────────── */

function Portada({
  capitulos, vistos, terminado, onEmpezar, onSalir,
}: {
  capitulos: CapituloPaseo[];
  vistos: string[];
  terminado: boolean;
  onEmpezar: (capitulo: number) => void;
  onSalir: () => void;
}) {
  const primeroSinVer = capitulos.findIndex(c => !vistos.includes(c.id));
  const todosVistos = primeroSinVer === -1;
  const minutos = capitulos.reduce((t, c) => t + c.minutos, 0);
  const empezados = vistos.length > 0 && !todosVistos;

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, []);

  return (
    <div className="min-h-screen bg-bg text-ink">
      <div className="mx-auto max-w-lg space-y-6 px-4 pb-[max(env(safe-area-inset-bottom),2rem)] pt-[max(env(safe-area-inset-top),1rem)]">
        <button type="button" onClick={onSalir} className="zona-tactil relative -ml-1 flex items-center gap-1 font-sans text-body-s font-bold text-ink-2 hover:text-ink">
          <Icon name="arrow_back" size="m" />
          Volver
        </button>

        <header className="space-y-2">
          <p className="font-mono text-caption font-bold uppercase tracking-widest text-accent-ink">
            {terminado || todosVistos ? 'Paseo terminado' : `${capitulos.length} capítulos · unos ${minutos} minutos`}
          </p>
          <h1 className="font-display text-display font-black uppercase leading-none tracking-tight text-ink text-balance">
            {terminado || todosVistos ? 'Ya sabes moverte' : 'Paseo por la app'}
          </h1>
          <p className="font-sans text-body-m leading-relaxed text-ink-2 text-pretty">
            {terminado || todosVistos
              ? 'Ya lo has visto todo. Puedes repetir cualquier capítulo cuando quieras: el paseo se queda en Perfil › Ajustes.'
              : 'Te enseño la app pantalla a pantalla, con un atleta de ejemplo: lo que ves aquí no es tu plan ni se guarda nada. Tú solo lee y dale a «Siguiente». Puedes parar cuando quieras y seguir por donde lo dejaste.'}
          </p>
        </header>

        <ol className="list-none space-y-2 pl-0">
          {capitulos.map((c, i) => {
            const visto = vistos.includes(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onEmpezar(i)}
                  className="fila-pulsable flex w-full items-center gap-3 rounded-surface border border-hairline bg-surface p-3.5 text-left"
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-control ${visto ? 'bg-success/12 text-success' : 'bg-accent-bg text-accent-ink'}`}>
                    <Icon name={visto ? 'check' : c.icono} size="l" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-sans text-body-m font-bold text-ink">{i + 1}. {c.titulo}</span>
                    <span className="block font-sans text-body-s text-ink-2 text-pretty">{c.resumen}</span>
                  </span>
                  <span className="shrink-0 font-mono text-caption tabular-nums text-ink-3">{c.minutos} min</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="space-y-2">
          <Button
            variant="primary"
            size="l"
            fullWidth
            iconTrailing="arrow_forward"
            onClick={() => onEmpezar(todosVistos ? 0 : primeroSinVer)}
          >
            {todosVistos ? 'Repetir desde el principio' : empezados ? `Seguir: ${capitulos[primeroSinVer].titulo}` : 'Empezar el paseo'}
          </Button>
          {(terminado || todosVistos) && (
            <Button variant="secondary" size="m" fullWidth onClick={onSalir}>Salir del paseo</Button>
          )}
        </div>
      </div>
    </div>
  );
}
