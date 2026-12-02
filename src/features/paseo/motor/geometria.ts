/* Geometría del foco del paseo. Funciones puras, sin DOM: dónde tiene que
   quedar el elemento señalado, a qué lado va la tarjeta y qué hueco se recorta.
   Se prueban en Node (geometria.test.ts), que es donde corren los tests de
   este repo. */

export interface Caja { top: number; left: number; width: number; height: number }

export type Lado = 'abajo' | 'arriba';

export interface Pantalla {
  ancho: number;
  alto: number;
  /** Zonas seguras del móvil (muesca arriba, barra de gestos abajo). */
  margenArriba: number;
  margenAbajo: number;
}

/** Aire entre el hueco y la tarjeta. */
export const SEPARACION = 14;
/** Lo que el hueco sobresale del elemento. */
export const HOLGURA = 6;
/** Aire entre el hueco y el borde de la pantalla. */
const BORDE = 10;

const abajoDe = (c: Caja) => c.top + c.height;

/** La franja vertical que queda libre con la tarjeta a un lado. */
export function franjaLibre(lado: Lado, altoTarjeta: number, p: Pantalla): { desde: number; hasta: number } {
  return lado === 'abajo'
    ? { desde: p.margenArriba + BORDE, hasta: p.alto - p.margenAbajo - altoTarjeta - SEPARACION }
    : { desde: p.margenArriba + altoTarjeta + SEPARACION, hasta: p.alto - p.margenAbajo - BORDE };
}

/** El alto que hay que reservarle a un elemento para que quepa junto a la
 *  tarjeta: él, su holgura, el aire con la tarjeta y el borde de la pantalla. */
export function altoQueOcupa(caja: Caja): number {
  return caja.height + HOLGURA * 2 + SEPARACION + BORDE;
}

/** ¿Cabe el elemento entero (con su holgura) en la franja libre de ese lado? */
export function cabe(caja: Caja, lado: Lado, altoTarjeta: number, p: Pantalla): boolean {
  const f = franjaLibre(lado, altoTarjeta, p);
  return caja.top - HOLGURA >= f.desde - 0.5 && abajoDe(caja) + HOLGURA <= f.hasta + 0.5;
}

/**
 * A qué altura de la pantalla debería quedar el borde superior del elemento.
 *
 * La tarjeta va pegada al elemento (un globo con su pico), así que se coloca
 * la pareja elemento + tarjeta centrada en la pantalla. Si el elemento es más
 * alto que la franja se alinea por arriba: lo primero que se lee es su
 * comienzo. (Hubo una segunda forma, una hoja apoyada en el borde; Dani eligió
 * el globo el 02-12.)
 */
export function topDeseado(caja: Caja, lado: Lado, altoTarjeta: number, p: Pantalla): number {
  const f = franjaLibre(lado, altoTarjeta, p);
  const altoFranja = f.hasta - f.desde;
  const alto = caja.height + HOLGURA * 2;
  if (alto >= altoFranja) return f.desde + HOLGURA;
  const pareja = alto + SEPARACION + altoTarjeta;
  const util = p.alto - p.margenArriba - p.margenAbajo;
  const inicio = p.margenArriba + Math.max(BORDE, (util - pareja) / 2);
  return lado === 'abajo' ? inicio + HOLGURA : inicio + altoTarjeta + SEPARACION + HOLGURA;
}

/**
 * Cuánto hay que desplazar el contenedor y a qué lado va la tarjeta.
 *
 * `margenScroll` es lo que el contenedor PUEDE moverse todavía hacia arriba
 * (`antes`) y hacia abajo (`despues`): un elemento fijo (la barra de pestañas)
 * tiene los dos a 0, y uno al principio de la página no puede bajar más. Se
 * intenta primero con la tarjeta abajo, que es donde está el pulgar; si el
 * elemento no cabe ahí ni desplazando, se prueba arriba; si tampoco, gana el
 * lado que deja más sitio.
 */
export function planificar(
  caja: Caja,
  altoTarjeta: number,
  p: Pantalla,
  margenScroll: { antes: number; despues: number },
): { lado: Lado; desplazar: number; cajaFinal: Caja } {
  const intento = (lado: Lado) => {
    const quiero = caja.top - topDeseado(caja, lado, altoTarjeta, p);
    const desplazar = Math.max(-margenScroll.antes, Math.min(margenScroll.despues, quiero));
    const cajaFinal = { ...caja, top: caja.top - desplazar };
    return { lado, desplazar, cajaFinal, cabe: cabe(cajaFinal, lado, altoTarjeta, p) };
  };
  const abajo = intento('abajo');
  if (abajo.cabe) return abajo;
  const arriba = intento('arriba');
  if (arriba.cabe) return arriba;
  // No cabe en ninguno: el lado donde se ve más trozo del elemento.
  const visible = (i: typeof abajo) => {
    const f = franjaLibre(i.lado, altoTarjeta, p);
    return Math.max(0, Math.min(abajoDe(i.cajaFinal), f.hasta) - Math.max(i.cajaFinal.top, f.desde));
  };
  return visible(arriba) > visible(abajo) ? arriba : abajo;
}

/** El hueco que se recorta: el elemento con su holgura, sin salirse de la pantalla. */
export function hueco(caja: Caja, p: Pantalla): Caja {
  const top = Math.max(4, caja.top - HOLGURA);
  const left = Math.max(4, caja.left - HOLGURA);
  const bottom = Math.min(p.alto - 4, abajoDe(caja) + HOLGURA);
  const right = Math.min(p.ancho - 4, caja.left + caja.width + HOLGURA);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** ¿Se ve algo del elemento en pantalla? Si no, no hay nada que recortar. */
export function seVe(caja: Caja, p: Pantalla): boolean {
  return caja.width > 0 && caja.height > 0
    && abajoDe(caja) > 0 && caja.top < p.alto
    && caja.left + caja.width > 0 && caja.left < p.ancho;
}

/**
 * Dónde va la tarjeta `globo`: pegada al hueco, por el lado que toca, y sin
 * salirse de la pantalla aunque el hueco esté recortado contra un borde.
 */
export function topDelGlobo(h: Caja | null, lado: Lado, altoTarjeta: number, p: Pantalla): number {
  const minimo = p.margenArriba + BORDE;
  const maximo = p.alto - p.margenAbajo - BORDE - altoTarjeta;
  if (!h) return Math.max(minimo, maximo);
  const quiero = lado === 'abajo' ? abajoDe(h) + SEPARACION : h.top - SEPARACION - altoTarjeta;
  return Math.max(minimo, Math.min(maximo, quiero));
}

/** El pico del globo: sobre el centro del hueco, sin acercarse a las esquinas. */
export function picoDelGlobo(h: Caja, izquierdaTarjeta: number, anchoTarjeta: number): number {
  const centro = h.left + h.width / 2 - izquierdaTarjeta;
  return Math.max(28, Math.min(anchoTarjeta - 28, centro));
}

/** Interpola dos cajas (el hueco se desliza hasta el elemento, no salta). */
export function acercar(de: Caja, a: Caja, t: number): Caja {
  const m = (x: number, y: number) => (Math.abs(y - x) < 0.5 ? y : x + (y - x) * t);
  return { top: m(de.top, a.top), left: m(de.left, a.left), width: m(de.width, a.width), height: m(de.height, a.height) };
}

export function iguales(a: Caja | null, b: Caja | null): boolean {
  if (!a || !b) return a === b;
  return Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5
    && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;
}
