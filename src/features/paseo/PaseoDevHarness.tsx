import React, { useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PlanEnEsperaScreen from '../../components/PlanEnEsperaScreen';
import { FIXTURE_PRIMERA_SEMANA } from '../../components/PrimeraSemanaDevHarness';
import Paseo from './Paseo';
import PaseoPorLaApp from './PaseoPorLaApp';
import { CAPITULOS } from './capitulos';
import { ESCENAS } from './escenas';
import { sembrar } from './datos/sembrar';
import { limpiarRastroDelPaseo } from './datos/atleta';
import { RECETARIO } from './datos/comida';
import { usarRecetarioDeEjemplo } from '../../db/recipes';

/* Banco de pruebas del paseo — `/dev/paseo`, solo en desarrollo.

     ?capitulo=nutricion empieza en ese capítulo, sin portada

   Los pasos cuyo objetivo no aparece se quedan apuntados en
   `window.__paseoSinObjetivo` y salen en la consola: es la forma de saber que
   un texto de la app ha cambiado y el paseo ya no lo encuentra. */

declare global {
  interface Window {
    __paseoSinObjetivo?: string[];
    __paseoFoco?: FocoDepurado;
    __paseoRecorrer?: () => Promise<string>;
  }
}

interface CajaDepurada { top: number; left: number; width: number; height: number }
interface FocoDepurado {
  clave: string; sinObjetivo?: boolean; buscando?: boolean; lado?: 'abajo' | 'arriba';
  objetivo?: CajaDepurada; hueco?: CajaDepurada | null; tarjeta?: CajaDepurada; quieto?: boolean;
}

/* `?quieto=1` — comprobación automática. Sin deslizamientos (Foco.tsx) y con
   los fotogramas movidos por un temporizador, para que funcione con la pestaña
   en segundo plano, donde el navegador no anima. `window.__paseoRecorrer()`
   pasa por todos los pasos desde el que esté abierto y devuelve, de cada uno,
   si encontró lo que señala, si el hueco cae encima y si la tarjeta lo tapa. */
if (new URLSearchParams(window.location.search).has('quieto')) {
  window.requestAnimationFrame = cb => window.setTimeout(() => cb(performance.now()), 16);
  window.cancelAnimationFrame = id => window.clearTimeout(id);
  // Lo que se lee ahora mismo en pantalla (para escribir los `texto:` de los pasos).
  (window as unknown as { __paseoTextos: (max?: number) => string }).__paseoTextos = (max = 3000) => {
    const vistos: string[] = [];
    const nodos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = nodos.nextNode(); n; n = nodos.nextNode()) {
      const p = n.parentElement;
      if (!p || p.closest('[data-paseo-capa]') || p.classList.contains('ui-icon')) continue;
      const r = p.getBoundingClientRect();
      if (r.width === 0 || r.right <= 1 || r.left >= window.innerWidth - 1) continue;
      const t = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (t) vistos.push(t);
    }
    return vistos.join(' | ').slice(0, max);
  };
  // Los antepasados de un texto, con su tamaño: para elegir hasta dónde subir.
  (window as unknown as { __paseoCadena: (t: string) => string }).__paseoCadena = t => {
    const busco = t.toLowerCase();
    const nodos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = nodos.nextNode(); n; n = nodos.nextNode()) {
      const p = n.parentElement;
      if (!p || p.closest('[data-paseo-capa]')) continue;
      const r0 = p.getBoundingClientRect();
      if (r0.width === 0 || r0.right <= 1 || r0.left >= window.innerWidth - 1) continue;
      if (!(n.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase().includes(busco)) continue;
      const cadena: string[] = [];
      for (let e: HTMLElement | null = p; e && cadena.length < 8 && !e.hasAttribute('data-paseo-raiz') && e !== document.body; e = e.parentElement) {
        const r = e.getBoundingClientRect();
        const rol = e.getAttribute('role');
        cadena.push(`${e.tagName.toLowerCase()}${rol ? `[${rol}]` : ''} ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return `${t} :: ${cadena.join(' < ')}`;
    }
    return `${t} :: NO`;
  };
  window.__paseoRecorrer = async () => {
    const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));
    const R = Math.round;
    const filas: string[] = [];
    let previa: string | null = null;
    for (let i = 0; i < 200; i++) {
      let f: FocoDepurado | undefined;
      let ok = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 7000) {
        f = window.__paseoFoco;
        if (f && f.clave !== previa) {
          if (f.sinObjetivo) { ok = true; break; }
          if (f.quieto && f.hueco && f.objetivo && Math.abs(f.hueco.top - Math.max(4, f.objetivo.top - 6)) < 1.5) { ok = true; break; }
        }
        await esperar(80);
      }
      if (!f || f.clave === previa) { filas.push(`${previa} → NO CAMBIA DE PASO`); break; }
      const notas: string[] = [];
      if (!f.sinObjetivo && !ok) notas.push(f.buscando ? 'NO ENCUENTRA LO QUE SEÑALA' : 'no se asienta');
      // El recorrido avanza con `.click()`, que va directo al botón aunque
      // tenga algo encima. Un dedo no: se comprueba qué hay DE VERDAD bajo el
      // centro de cada botón de la tarjeta (el 02-12 la zona táctil de la X
      // tapaba la tarjeta entera y «Siguiente» cerraba el recorrido).
      await esperar(120);
      for (const b of document.querySelectorAll<HTMLElement>('[data-paseo-tarjeta] button')) {
        const r = b.getBoundingClientRect();
        if (r.width === 0) continue;
        const encima = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (encima && !b.contains(encima)) notas.push(`NO SE PUEDE TOCAR «${(b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 20)}»`);
      }
      if (f.objetivo && f.hueco && f.tarjeta) {
        const h = f.hueco, t = f.tarjeta, o = f.objetivo;
        const tapa = f.lado === 'abajo' ? h.top + h.height - t.top : t.top + t.height - h.top;
        if (tapa > 1) notas.push(`la tarjeta tapa ${R(tapa)} de ${R(h.height)} px`);
        if (o.top < 0 || o.top + o.height > window.innerHeight) notas.push(`se sale: ${R(o.top)}…${R(o.top + o.height)} de ${window.innerHeight}`);
        if (t.height > window.innerHeight * 0.6) notas.push(`tarjeta alta (${R(t.height)} px)`);
        notas.unshift(`${f.lado} · ${R(o.width)}×${R(o.height)} en ${R(o.top)}`);
      } else if (f.sinObjetivo) notas.push('sin objetivo');
      filas.push(`${f.clave} → ${notas.join(' · ')}`);
      previa = f.clave;
      const boton = document.querySelector<HTMLButtonElement>('[data-paseo-principal] button');
      if (!boton || /Terminar/.test(boton.textContent ?? '')) break;
      boton.click();
    }
    // También en `window`: el recorrido entero tarda más de lo que espera
    // quien lo lanza desde fuera, y así el resultado se recoge después.
    (window as unknown as { __paseoResultado?: string }).__paseoResultado = filas.join('\n');
    return filas.join('\n');
  };
}

/** `?sala=1`: la sala de espera entera, como al terminar el onboarding (las
 *  preguntas frecuentes primero, el paseo abajo). `&visto=1`: como la segunda
 *  vez que entra, ya en la sala de espera. */
function SalaDeEspera() {
  const cliente = useMemo(() => {
    const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    FIXTURE_PRIMERA_SEMANA.sembrar(c);
    return c;
  }, []);
  const visto = new URLSearchParams(window.location.search).has('visto');
  const [perfil, setPerfil] = useState(() => {
    const base = FIXTURE_PRIMERA_SEMANA.esperando;
    // Cada carga es «la primera vez», salvo con `visto`: se olvida la marca
    // que la visita anterior dejó en el navegador.
    if (!visto) localStorage.removeItem(`enforma_aviso_bienvenida_preguntas_${base.email}`);
    // Sin UID: el perfil de mentira no intenta guardarse en ningún sitio.
    return { ...base, userId: '', ...(visto ? { avisosVistos: { bienvenida_preguntas: 1 } } : {}) };
  });
  return (
    <QueryClientProvider client={cliente}>
      <PlanEnEsperaScreen
        profile={perfil}
        checkins={[]}
        onLogOut={() => undefined}
        onProfileChanged={c => { console.info('[paseo] perfil cambiado:', JSON.stringify(c)); setPerfil(p => ({ ...p, ...c })); }}
      />
    </QueryClientProvider>
  );
}

export default function PaseoDevHarness() {
  if (new URLSearchParams(window.location.search).has('sala')) return <SalaDeEspera />;
  return <BancoDelPaseo />;
}

function BancoDelPaseo() {
  const params = new URLSearchParams(window.location.search);
  const capitulo = params.get('capitulo') ?? undefined;
  const [abierto, setAbierto] = useState(true);
  const [vistos, setVistos] = useState<string[]>([]);

  // `?escena=rutinas`: una escena suelta, sin pasos, para ver qué pinta.
  const escena = params.get('escena');
  if (escena) {
    return (
      <PaseoPorLaApp
        capitulos={[{ id: 'escena', titulo: escena, icono: 'help', resumen: '', minutos: 0, pasos: [{ id: 'ver', escena, titulo: escena, texto: [] }] }]}
        escenas={ESCENAS}
        sembrar={sembrar}
        limpiar={limpiarRastroDelPaseo}
        preparar={() => usarRecetarioDeEjemplo(RECETARIO)}
        empezarEn="escena"
        onSalir={() => undefined}
      />
    );
  }

  if (!abierto) {
    return (
      <div className="min-h-screen bg-bg p-6 text-ink">
        <p className="font-mono text-caption uppercase tracking-widest text-ink-3">/dev/paseo — paseo cerrado</p>
        <p className="mt-2 font-sans text-body-s text-ink-2">Capítulos vistos: {vistos.join(', ') || 'ninguno'} de {CAPITULOS.length}</p>
        <button type="button" className="mt-4 font-sans text-body-s font-bold text-accent-ink" onClick={() => setAbierto(true)}>Abrir otra vez</button>
      </div>
    );
  }
  return (
    <Paseo
      vistos={vistos}
      empezarEn={capitulo}
      onSalir={v => { setVistos(v); setAbierto(false); }}
      onSinObjetivo={id => {
        (window.__paseoSinObjetivo ??= []).push(id);
        console.warn(`[paseo] el paso «${id}» no encuentra lo que señala`);
      }}
    />
  );
}
