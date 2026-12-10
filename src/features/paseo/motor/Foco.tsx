import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from '../../../components/ui/internal/useReducedMotion';
import {
  planificar, hueco, cabe, seVe, acercar, iguales, topDelGlobo, picoDelGlobo, altoQueOcupa,
  type Caja, type Lado, type Pantalla,
} from './geometria';
import { buscar, medir, contenedorConScroll, margenDeScroll } from './objetivo';

/* ═══════════════════════════════════════════════════════════════════════════
   Foco — el velo, el hueco sobre lo que se señala y dónde va la tarjeta.

   Un solo bucle por fotograma hace todo el trabajo y es lo que arregla los dos
   fallos del tour antiguo:

     1. Mide el elemento EN CADA FOTOGRAMA, no una vez. Si la pantalla se
        desplaza, carga una imagen o cambia de alto, el hueco va con ella. El
        antiguo medía, luego llamaba a `scrollIntoView` y se quedaba con la
        medida de antes: el círculo aparecía «más abajo» de lo que señalaba.
     2. Antes de enseñar nada decide a qué lado va la tarjeta y coloca el
        elemento en la franja que queda libre (geometria.ts › planificar), así
        que la tarjeta nunca tapa lo que explica.

   Si el elemento no aparece en `ESPERA_MS`, no hay hueco y la tarjeta sale
   igual: el paseo no se para nunca por un objetivo que falte.

   El hueco y la tarjeta se mueven escribiendo en `style` a mano, no con estado
   de React: son 60 escrituras por segundo y no hay nada más que repintar.
   ═══════════════════════════════════════════════════════════════════════════ */

const ESPERA_MS = 2500;
/** Lo que el elemento tiene que llevar quieto para dar por buena su posición. */
const QUIETO_MS = 320;
/** Constante de tiempo del deslizamiento (ms): a los ~200 ms ya está en su sitio. */
const SUAVIZADO_MS = 70;
const BUSCAR_CADA_MS = 120;
/** Lo mínimo que se deja ver del texto de la tarjeta: el título y un par de líneas. */
const TEXTO_MINIMO = 112;

interface Props {
  /** Qué se señala (formato de `PasoPaseo.objetivo`). */
  objetivo?: string;
  /** Cambia en cada paso: vuelve a buscar y a colocar. */
  clave: string;
  /** `false` mientras la escena se está montando: todavía no se busca nada. */
  listo: boolean;
  /** Flechas del teclado y Escape. */
  onSiguiente: () => void;
  onAtras: () => void;
  onCerrar: () => void;
  /** Para el banco de pruebas: avisa de los pasos que se quedan sin objetivo. */
  onSinObjetivo?: (clave: string) => void;
  children: React.ReactNode;
}

function leerPantalla(sonda: HTMLElement | null): Pantalla {
  const estilo = sonda ? getComputedStyle(sonda) : null;
  return {
    ancho: window.innerWidth,
    alto: window.innerHeight,
    margenArriba: estilo ? parseFloat(estilo.paddingTop) || 0 : 0,
    margenAbajo: estilo ? parseFloat(estilo.paddingBottom) || 0 : 0,
  };
}

export default function Foco({ objetivo, clave, listo, onSiguiente, onAtras, onCerrar, onSinObjetivo, children }: Props) {
  // `?quieto=1` en el banco de pruebas: sin deslizamientos, para comprobar las
  // posiciones finales aunque la pestaña esté en segundo plano y no anime.
  const reducido = useReducedMotion()
    || (import.meta.env.DEV && new URLSearchParams(window.location.search).has('quieto'));
  const raizRef = useRef<HTMLDivElement>(null);
  const sondaRef = useRef<HTMLDivElement>(null);
  const huecoRef = useRef<HTMLDivElement>(null);
  const tarjetaRef = useRef<HTMLDivElement>(null);
  const picoRef = useRef<HTMLDivElement>(null);
  // Lo que hay pintado ahora mismo: sobrevive al cambio de paso, para que el
  // hueco y la tarjeta se deslicen del anterior al siguiente.
  const huecoPintado = useRef<Caja | null>(null);
  const topPintado = useRef<number | null>(null);
  const [lado, setLado] = useState<Lado>('abajo');
  // El lado sobrevive al cambio de paso: mientras se monta la escena siguiente
  // la tarjeta se queda donde estaba, no baja y vuelve a subir.
  const ladoRef = useRef<Lado>('abajo');

  const acciones = useRef({ onSiguiente, onAtras, onCerrar, onSinObjetivo });
  acciones.current = { onSiguiente, onAtras, onCerrar, onSinObjetivo };

  useEffect(() => {
    let vivo = true;
    let raf = 0;
    let els: HTMLElement[] | null = null;
    let colocado = false;
    let ladoActual: Lado = ladoRef.current;
    let ultima: Caja | null = null;
    let quietoDesde = 0;
    let correcciones = 0;
    let avisado = false;
    let ultimaBusqueda = -Infinity;
    const inicio = performance.now();

    // Cuánto se acerca en este fotograma. Va por tiempo y no por fotograma:
    // igual de rápido en una pantalla de 120 Hz que en un móvil que va justo.
    let anterior = performance.now();
    let avance = 1;
    const pintar = (destino: Caja | null, p: Pantalla, altoTarjeta: number) => {
      const h = huecoRef.current;
      const t = tarjetaRef.current;
      // El hueco: se desliza hasta su sitio; sin destino se cierra sobre sí mismo.
      let caja = destino;
      if (!caja && huecoPintado.current) {
        const c = huecoPintado.current;
        caja = { top: c.top + c.height / 2, left: c.left + c.width / 2, width: 0, height: 0 };
      }
      if (caja) {
        const desde = huecoPintado.current
          ?? { top: caja.top - 10, left: caja.left - 10, width: caja.width + 20, height: caja.height + 20 };
        const ahora = reducido ? caja : acercar(desde, caja, avance);
        huecoPintado.current = !destino && ahora.width < 1 ? null : ahora;
        if (h) {
          h.style.transform = `translate3d(${ahora.left}px, ${ahora.top}px, 0)`;
          h.style.width = `${ahora.width}px`;
          h.style.height = `${ahora.height}px`;
        }
      }
      if (h) h.dataset.visible = destino ? 'si' : 'no';

      // La tarjeta: un globo pegado al hueco, con el pico apuntándole.
      if (!t || altoTarjeta === 0) return;
      const visible = destino ? huecoPintado.current : null;
      const quiero = topDelGlobo(visible, ladoActual, altoTarjeta, p);
      const top = reducido || topPintado.current === null
        ? quiero
        : (Math.abs(quiero - topPintado.current) < 0.5 ? quiero : topPintado.current + (quiero - topPintado.current) * avance);
      topPintado.current = top;
      t.style.transform = `translate3d(0, ${top}px, 0)`;
      t.style.visibility = 'visible';
      const pico = picoRef.current;
      if (pico) {
        if (visible) {
          const r = t.firstElementChild?.getBoundingClientRect();
          if (r) pico.style.left = `${picoDelGlobo(visible, r.left, r.width)}px`;
          pico.style.opacity = '1';
        } else {
          pico.style.opacity = '0';
        }
      }
    };

    const paso = () => {
      if (!vivo) return;
      raf = requestAnimationFrame(paso);
      const p = leerPantalla(sondaRef.current);
      let altoTarjeta = tarjetaRef.current?.offsetHeight ?? 0;
      const ahora = performance.now();
      avance = 1 - Math.exp(-Math.min(250, ahora - anterior) / SUAVIZADO_MS);
      anterior = ahora;

      if (import.meta.env.DEV && !ultima) {
        (window as unknown as { __paseoFoco?: unknown }).__paseoFoco = {
          clave, sinObjetivo: !objetivo, buscando: !!objetivo,
          tarjeta: tarjetaRef.current?.firstElementChild?.getBoundingClientRect().toJSON(),
        };
      }
      if (!objetivo) {
        // Sin nada que señalar, la tarjeta a su tamaño natural y abajo, donde
        // está el pulgar (no donde la dejó el paso anterior).
        const texto = tarjetaRef.current?.querySelector<HTMLElement>('[data-paseo-desplaza]');
        if (texto?.style.maxHeight) { texto.style.maxHeight = ''; altoTarjeta = tarjetaRef.current?.offsetHeight ?? 0; }
        if (ladoActual !== 'abajo') { ladoActual = 'abajo'; ladoRef.current = 'abajo'; setLado('abajo'); }
      }
      if (!objetivo || !listo) { pintar(null, p, altoTarjeta); return; }
      if (!els || els.some(e => !e.isConnected)) {
        // Buscar por texto recorre la pantalla entera: mientras no aparezca,
        // se mira unas ocho veces por segundo, no sesenta.
        if (ahora - ultimaBusqueda < BUSCAR_CADA_MS) { pintar(null, p, altoTarjeta); return; }
        ultimaBusqueda = ahora;
        els = buscar(objetivo);
        colocado = false;
      }
      if (!els) {
        if (!avisado && ahora - inicio > ESPERA_MS) { avisado = true; acciones.current.onSinObjetivo?.(clave); }
        pintar(null, p, altoTarjeta);
        return;
      }
      const caja = medir(els);
      if (caja.width === 0 && caja.height === 0) { els = null; pintar(null, p, altoTarjeta); return; }

      if (!colocado) {
        if (altoTarjeta === 0) return;
        // En un móvil pequeño, un elemento alto y una tarjeta con mucho texto
        // no caben a la vez. Manda el elemento: el texto de la tarjeta encoge
        // lo justo (se puede desplazar dentro) para dejarle sitio.
        const texto = tarjetaRef.current?.querySelector<HTMLElement>('[data-paseo-desplaza]');
        if (texto) {
          texto.style.maxHeight = '';
          const natural = tarjetaRef.current!.offsetHeight;
          const resto = natural - texto.clientHeight;   // cabecera, botones y márgenes
          const sitio = p.alto - p.margenArriba - p.margenAbajo - altoQueOcupa(caja) - resto;
          if (texto.clientHeight > sitio) texto.style.maxHeight = `${Math.max(TEXTO_MINIMO, Math.floor(sitio))}px`;
          altoTarjeta = tarjetaRef.current!.offsetHeight;
        }
        const cont = contenedorConScroll(els[0]);
        const plan = planificar(caja, altoTarjeta, p, margenDeScroll(cont));
        ladoActual = plan.lado;
        ladoRef.current = plan.lado;
        setLado(plan.lado);
        if (cont && Math.abs(plan.desplazar) > 1) {
          // Un salto largo no se anima: marearía y tardaría demasiado.
          const suave = !reducido && Math.abs(plan.desplazar) < p.alto * 1.5;
          cont.scrollBy({ top: plan.desplazar, behavior: suave ? 'smooth' : 'instant' });
        }
        colocado = true;
        quietoDesde = 0;
      } else if (iguales(caja, ultima)) {
        // Quieto. Si al asentarse la pantalla (una imagen que carga tarde) ha
        // quedado fuera de su franja, se recoloca; dos veces como mucho.
        if (!quietoDesde) quietoDesde = ahora;
        else if (ahora - quietoDesde > QUIETO_MS && correcciones < 2 && !cabe(caja, ladoActual, altoTarjeta, p)) {
          correcciones++;
          colocado = false;
        }
      } else {
        quietoDesde = 0;
      }
      ultima = caja;
      pintar(seVe(caja, p) ? hueco(caja, p) : null, p, altoTarjeta);
      if (import.meta.env.DEV) {
        // Para comprobar desde el banco de pruebas que el hueco cae donde debe.
        (window as unknown as { __paseoFoco?: unknown }).__paseoFoco = {
          clave, lado: ladoActual, objetivo: caja, hueco: huecoPintado.current,
          tarjeta: tarjetaRef.current?.firstElementChild?.getBoundingClientRect().toJSON(),
          quieto: !!quietoDesde && ahora - quietoDesde > QUIETO_MS, colocado,
        };
      }
    };

    raf = requestAnimationFrame(paso);
    return () => { vivo = false; cancelAnimationFrame(raf); };
  }, [clave, objetivo, listo, reducido]);

  // Nada de lo que hay debajo se puede tocar ni desplazar con el dedo: el
  // paseo lleva él la pantalla. Solo la tarjeta recibe gestos.
  useEffect(() => {
    const raiz = raizRef.current;
    if (!raiz) return;
    const frenar = (e: Event) => {
      const zona = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-paseo-desplaza]') : null;
      if (zona && zona.scrollHeight > zona.clientHeight + 1) return;
      e.preventDefault();
    };
    raiz.addEventListener('wheel', frenar, { passive: false });
    raiz.addEventListener('touchmove', frenar, { passive: false });
    return () => {
      raiz.removeEventListener('wheel', frenar);
      raiz.removeEventListener('touchmove', frenar);
    };
  }, []);

  // Teclado: flechas y Escape son del paseo; el resto solo llega a la tarjeta.
  // En captura, para adelantarse a las hojas de la escena, que atrapan el foco.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const tarjeta = tarjetaRef.current;
      const dentro = !!tarjeta && e.target instanceof Node && tarjeta.contains(e.target);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); acciones.current.onCerrar(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); acciones.current.onSiguiente(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); acciones.current.onAtras(); return; }
      if (e.key === 'Tab' && tarjeta) {
        const focos: HTMLElement[] = Array.from(tarjeta.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
        if (focos.length === 0) return;
        const i = focos.indexOf(document.activeElement as HTMLElement);
        const siguiente = e.shiftKey ? (i <= 0 ? focos.length - 1 : i - 1) : (i === -1 || i === focos.length - 1 ? 0 : i + 1);
        e.preventDefault(); e.stopPropagation();
        focos[siguiente].focus({ preventScroll: true });
        return;
      }
      if (!dentro) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('keydown', alTeclear, true);
    return () => window.removeEventListener('keydown', alTeclear, true);
  }, []);

  // El foco del teclado, en el botón principal de la tarjeta de cada paso.
  useEffect(() => {
    const boton = tarjetaRef.current?.querySelector<HTMLElement>('[data-paseo-principal] button');
    boton?.focus({ preventScroll: true });
  }, [clave, listo]);

  return createPortal(
    <div ref={raizRef} className="fixed inset-0 z-[150] touch-none" data-paseo-capa>
      <div
        ref={sondaRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 h-0 w-0"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      />
      {/* El velo es la sombra del hueco: un solo elemento, sin costuras. */}
      <div
        ref={huecoRef}
        aria-hidden
        data-visible="no"
        className="paseo-hueco pointer-events-none fixed left-0 top-0 rounded-[14px]"
        style={{ width: 0, height: 0, transform: 'translate3d(50vw, 50vh, 0)' }}
      >
        <span className="paseo-anillo absolute inset-0 rounded-[14px]" />
      </div>

      <div
        ref={tarjetaRef}
        data-paseo-tarjeta
        data-lado={lado}
        className="fixed inset-x-0 top-0 touch-auto px-3"
        style={{ visibility: 'hidden' }}
      >
        <div className="relative mx-auto max-w-md">
          <div
            ref={picoRef}
            aria-hidden
            className={`absolute h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-hairline bg-raised transition-opacity duration-(--duration-state) ${lado === 'abajo' ? '-top-[7px] border-l border-t' : '-bottom-[7px] border-b border-r'}`}
            style={{ left: '50%', opacity: 0 }}
          />
          <div className="rounded-surface border border-hairline bg-raised shadow-[0_12px_40px_rgb(0_0_0/0.4)]">
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
