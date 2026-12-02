/* Lo que el motor del paseo necesita del DOM: encontrar el elemento que se
   señala, saber qué contenedor lo mueve y cuánto puede moverlo todavía. */

import type { Caja } from './geometria';

/* ── Cómo se dice qué se señala ───────────────────────────────────────────────

   El paseo no añade atributos a las pantallas de la app: las encuentra por lo
   que el atleta lee en ellas. Así no toca ningún archivo de pantalla (hay
   decenas de ramas abiertas sobre ellos) y, si un texto cambia, el banco de
   pruebas `/dev/paseo` lo dice al comprobar los pasos.

     texto:Empezar entreno      el elemento más pequeño que contiene ese texto
     texto:=Hoy                 …cuyo texto es exactamente ese
     bloque:Reto de la semana   la tarjeta entera: sube desde el texto hasta el
                                bloque de primer nivel de la pantalla
     texto:Tu peso^button       sube desde el texto hasta el primer antepasado
                                que cumple el selector
     hoja>texto:Recientes       lo mismo, pero dentro de la última hoja o
                                diálogo abierto (viven en un portal)
     nav-rutinas                un `data-paseo="nav-rutinas"` (lo que pinta el
                                propio paseo: la barra de pestañas de ejemplo)
     [aria-label="Vista"]       un selector CSS, si empieza por [ . o #
     css:textarea               …o cualquier otro selector, con `css:` delante
     texto:Top set^2            sube dos niveles desde el texto
     texto:W1^tr + texto:W3^tr  varios a la vez: se señala el recuadro que los
                                abarca a todos
     texto:A^4 || texto:B^4     el primero que exista. Para lo que depende del
                                día: la sesión «completada» de esta semana no
                                existe un lunes, y entonces se señala la de hoy
   ──────────────────────────────────────────────────────────────────────────── */

// Sin distinguir mayúsculas: muchos rótulos se escriben en minúscula y se
// pintan en versales con CSS, y lo que se copia de la pantalla son las versales.
const limpio = (t: string | null) => (t ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Con tamaño y a la vista a lo ancho. Lo que queda a un lado (las otras
 *  páginas de un carrusel, como los demás ejercicios de la sesión) está en el
 *  documento pero recortado por su contenedor; lo que queda arriba o abajo sí
 *  cuenta, porque hasta ahí se puede desplazar. */
const seVeEl = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  let izq = Math.max(r.left, 0);
  let der = Math.min(r.right, window.innerWidth);
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    if (getComputedStyle(n).overflowX === 'visible') continue;
    const c = n.getBoundingClientRect();
    izq = Math.max(izq, c.left);
    der = Math.min(der, c.right);
  }
  return der - izq > 1;
};
const esDelPaseo = (el: Element) => !!el.closest('[data-paseo-capa]');

/** La última hoja o diálogo abierto de la app. */
function ultimaHoja(): HTMLElement | null {
  const hojas = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).filter(h => !esDelPaseo(h) && seVeEl(h));
  return hojas[hojas.length - 1] ?? null;
}

/** El elemento más pequeño, visible, cuyo texto contiene (o es) el buscado. */
function porTexto(raiz: HTMLElement, texto: string): HTMLElement | null {
  const exacto = texto.startsWith('=');
  const busco = limpio(exacto ? texto.slice(1) : texto);
  const nodos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = nodos.nextNode(); n; n = nodos.nextNode()) {
    const padre = n.parentElement;
    if (!padre || esDelPaseo(padre)) continue;
    const t = limpio(n.textContent);
    if (!t || !(exacto ? t === busco : t.includes(busco))) continue;
    if (seVeEl(padre)) return padre;
  }
  // Un texto partido en varios nodos («Entreno de hoy» + « · 6 ejercicios»):
  // se mira el texto completo de cada elemento, del más profundo hacia fuera.
  const todos = Array.from(raiz.querySelectorAll<HTMLElement>('*')).reverse();
  for (const el of todos) {
    if (esDelPaseo(el) || !seVeEl(el)) continue;
    const t = limpio(el.textContent);
    if (exacto ? t === busco : (t.includes(busco) && t.length < busco.length + 40)) return el;
  }
  return null;
}

/** El bloque de primer nivel de la pantalla al que pertenece el elemento. */
function bloqueDe(el: HTMLElement): HTMLElement {
  const raiz = el.closest('.pantalla') ?? el.closest('[data-paseo-raiz]');
  if (!raiz || raiz === el) return el;
  let n = el;
  while (n.parentElement && n.parentElement !== raiz) n = n.parentElement;
  return n;
}

/**
 * El elemento señalado. Se busca en todo el documento y no dentro de la
 * escena: las hojas y los diálogos de la app se pintan en un portal, colgando
 * de `body`. Mientras el paseo está abierto no hay otra pantalla montada, así
 * que no puede haber dos veces la misma.
 */
export function buscar(objetivo: string): HTMLElement[] | null {
  for (const alternativa of objetivo.split(' || ')) {
    const partes = alternativa.split(' + ').map(buscarUno);
    if (partes.every(Boolean)) return partes as HTMLElement[];
  }
  return null;
}

/** El elemento que nombra la parte de antes del `^`. */
function elementoBase(raiz: HTMLElement, base: string): HTMLElement | null {
  if (base.startsWith('texto:')) return porTexto(raiz, base.slice(6));
  if (base.startsWith('bloque:')) {
    const el = porTexto(raiz, base.slice(7));
    return el ? bloqueDe(el) : null;
  }
  const selector = base.startsWith('css:') ? base.slice(4) : /^[[.#]/.test(base) ? base : `[data-paseo="${base}"]`;
  return Array.from(raiz.querySelectorAll<HTMLElement>(selector)).find(e => !esDelPaseo(e) && seVeEl(e)) ?? null;
}

function buscarUno(objetivo: string): HTMLElement | null {
  let resto = objetivo.trim();
  let raiz: HTMLElement | null = document.body;
  if (resto.startsWith('hoja>')) { raiz = ultimaHoja(); resto = resto.slice(5); }
  if (!raiz) return null;

  const corte = resto.lastIndexOf('^');
  const subir = corte > 0 ? resto.slice(corte + 1) : '';
  const base = corte > 0 ? resto.slice(0, corte) : resto;

  let el = elementoBase(raiz, base);
  if (el && /^\d+$/.test(subir)) {
    for (let i = Number(subir); i > 0 && el?.parentElement; i--) el = el.parentElement;
  } else if (el && subir) {
    el = el.closest<HTMLElement>(subir);
  }
  return el && seVeEl(el) ? el : null;
}

/** El recuadro que abarca a todos los elementos señalados. */
export function medir(els: Element[]): Caja {
  let top = Infinity, left = Infinity, bottom = -Infinity, right = -Infinity;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    top = Math.min(top, r.top); left = Math.min(left, r.left);
    bottom = Math.max(bottom, r.bottom); right = Math.max(right, r.right);
  }
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/**
 * El contenedor que desplaza al elemento, o `null` si nada lo mueve (vive en
 * algo fijo: la barra de pestañas, la cabecera de una hoja).
 */
export function contenedorConScroll(el: Element): HTMLElement | null {
  let n: HTMLElement | null = el as HTMLElement;
  while (n && n !== document.body && n !== document.documentElement) {
    const estilo = getComputedStyle(n);
    // Un carrusel (el de los ejercicios de la sesión) declara solo el scroll
    // horizontal, pero el navegador le calcula también `overflow-y: auto`, y
    // si una página es más alta que la visible «puede» moverse en vertical.
    // No es el contenedor que buscamos: lo que desplaza de lado no cuenta.
    const deLado = n.scrollWidth > n.clientWidth + 1;
    if (n !== el && !deLado && /(auto|scroll)/.test(estilo.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
    if (estilo.position === 'fixed') return null;
    n = n.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** Lo que el contenedor puede moverse todavía hacia arriba y hacia abajo. */
export function margenDeScroll(cont: HTMLElement | null): { antes: number; despues: number } {
  if (!cont) return { antes: 0, despues: 0 };
  const esDocumento = cont === document.scrollingElement || cont === document.documentElement;
  const visible = esDocumento ? window.innerHeight : cont.clientHeight;
  return { antes: cont.scrollTop, despues: Math.max(0, cont.scrollHeight - visible - cont.scrollTop) };
}

/** Espera a que aparezca un elemento (una pantalla que aún se está cargando). */
export function esperar(objetivo: string, ms: number, cancelado: () => boolean): Promise<HTMLElement[] | null> {
  return new Promise(resolve => {
    const inicio = performance.now();
    const mirar = () => {
      if (cancelado()) return resolve(null);
      const el = buscar(objetivo);
      if (el) return resolve(el);
      if (performance.now() - inicio > ms) return resolve(null);
      requestAnimationFrame(mirar);
    };
    mirar();
  });
}
