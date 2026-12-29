import { useCallback, useSyncExternalStore } from 'react';

/* ═══════════════════════════════════════════════════════════════════════════
   MODO PRESENTACIÓN — la Revisión se graba en vídeo.

   Dani abre la pantalla de un cliente, la graba con el móvil o compartiendo
   pantalla y se la manda. En ese vídeo sobran los controles —el selector de
   periodo, «desplegar todo», los botones de «ir a…»— porque el atleta no puede
   pulsarlos, y falta tamaño: lo que en un monitor se lee de sobra, en un vídeo
   comprimido visto en un móvil no se lee.

   Se enciende con la tecla P (o con el botón «Presentar», que desaparece al
   encenderlo para no salir en el vídeo) y se apaga con P o con Escape.

   La preferencia se recuerda porque casi siempre se graban varios clientes
   seguidos; si el navegador tiene el almacenamiento bloqueado (ventana privada,
   ajustes estrictos) el modo sigue funcionando, solo que no se recuerda.
   ═══════════════════════════════════════════════════════════════════════════ */

const CLAVE = 'enforma_revision_presentacion_v1';

/** ¿El foco está en algo donde una «p» es una letra y no un atajo? */
function escribiendo(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

function leerGuardado(): boolean {
  try {
    return localStorage.getItem(CLAVE) === '1';
  } catch {
    return false;
  }
}

/* Un solo estado para toda la app (29-12-2026), no uno por componente: la
   ficha de Revisiones y el detalle que monta debajo (Cliente › Revisión) tienen
   que entrar y salir del modo A LA VEZ, se pulse P o el botón de cualquiera de
   los dos. Con un `useState` por componente, el botón de uno dejaba al otro
   enseñando lo que en el vídeo no puede salir. */
let valor = leerGuardado();
const oyentes = new Set<() => void>();

function poner(nuevo: boolean): void {
  if (nuevo === valor) return;
  valor = nuevo;
  try {
    localStorage.setItem(CLAVE, nuevo ? '1' : '0');
  } catch { /* almacenamiento bloqueado: el modo funciona igual, no se recuerda */ }
  oyentes.forEach(avisar => avisar());
}

function alPulsar(e: KeyboardEvent): void {
  if (e.metaKey || e.ctrlKey || e.altKey || escribiendo(e.target)) return;
  if (e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    poner(!valor);
  } else if (e.key === 'Escape') {
    // Escape solo apaga: encenderlo sin querer con Escape sería raro, y
    // apagarlo es lo que uno busca cuando algo se ve mal en mitad de la
    // grabación.
    poner(false);
  }
}

/** La tecla se escucha UNA vez, haya los componentes que haya mirando el modo. */
function suscribir(avisar: () => void): () => void {
  oyentes.add(avisar);
  if (oyentes.size === 1) window.addEventListener('keydown', alPulsar);
  return () => {
    oyentes.delete(avisar);
    if (oyentes.size === 0) window.removeEventListener('keydown', alPulsar);
  };
}

const leer = (): boolean => valor;
const enServidor = (): boolean => false;

export function useModoPresentacion(): { presentando: boolean; alternar: () => void } {
  const presentando = useSyncExternalStore(suscribir, leer, enServidor);
  const alternar = useCallback(() => poner(!valor), []);
  return { presentando, alternar };
}
