import { describe, it, expect } from 'vitest';
import { planificar, hueco, cabe, franjaLibre, topDelGlobo, picoDelGlobo, seVe, acercar, altoQueOcupa, HOLGURA, type Caja, type Pantalla } from './geometria';

// Un iPhone normal, con muesca y barra de gestos.
const P: Pantalla = { ancho: 390, alto: 844, margenArriba: 47, margenAbajo: 34 };
const TARJETA = 300;
const SIN_LIMITE = { antes: 5000, despues: 5000 };
const caja = (top: number, height = 80): Caja => ({ top, left: 16, width: 358, height });

describe('planificar — el elemento nunca queda debajo de la tarjeta', () => {
  it('un elemento al fondo de la página sube hasta la franja libre', () => {
    const plan = planificar(caja(1900), TARJETA, P, SIN_LIMITE);
    expect(plan.lado).toBe('abajo');
    expect(cabe(plan.cajaFinal, 'abajo', TARJETA, P)).toBe(true);
  });

  it('uno que está más arriba que la pantalla baja', () => {
    const plan = planificar(caja(-600), TARJETA, P, SIN_LIMITE);
    expect(plan.desplazar).toBeLessThan(0);
    expect(cabe(plan.cajaFinal, plan.lado, TARJETA, P)).toBe(true);
  });

  it('un elemento fijo abajo (la barra de pestañas) manda la tarjeta arriba', () => {
    // Llega hasta el borde de abajo: no «cabe» en ninguna franja, pero con la
    // tarjeta arriba se ve entera y con la tarjeta abajo, nada.
    const barra = caja(844 - 98, 98);
    const plan = planificar(barra, TARJETA, P, { antes: 0, despues: 0 });
    expect(plan.lado).toBe('arriba');
    expect(plan.desplazar).toBe(0);
  });

  it('al principio de una página que no puede bajar más, se queda donde está', () => {
    const cabecera = caja(60, 70);
    const plan = planificar(cabecera, TARJETA, P, { antes: 0, despues: 3000 });
    expect(plan.lado).toBe('abajo');
    expect(plan.cajaFinal.top).toBeGreaterThanOrEqual(franjaLibre('abajo', TARJETA, P).desde);
  });

  it('un elemento más alto que la franja se alinea por arriba', () => {
    const enorme = caja(1200, 900);
    const plan = planificar(enorme, TARJETA, P, SIN_LIMITE);
    const f = franjaLibre(plan.lado, TARJETA, P);
    expect(plan.cajaFinal.top - HOLGURA).toBeCloseTo(f.desde, 0);
  });

  it('la tarjeta queda pegada al hueco y dentro de la pantalla', () => {
    const plan = planificar(caja(1900), TARJETA, P, SIN_LIMITE);
    const h = hueco(plan.cajaFinal, P);
    const top = topDelGlobo(h, plan.lado, TARJETA, P);
    expect(top).toBeGreaterThanOrEqual(h.top + h.height);
    expect(top + TARJETA).toBeLessThanOrEqual(P.alto - P.margenAbajo);
  });
});

describe('móvil pequeño — la tarjeta encoge para dejar sitio', () => {
  const PEQUE: Pantalla = { ancho: 360, alto: 640, margenArriba: 0, margenAbajo: 0 };

  it('con la tarjeta reducida a lo que deja libre el elemento, cabe entero', () => {
    const alto = caja(1500, 340);
    const tarjeta = PEQUE.alto - altoQueOcupa(alto);
    const plan = planificar(alto, tarjeta, PEQUE, SIN_LIMITE);
    expect(cabe(plan.cajaFinal, plan.lado, tarjeta, PEQUE)).toBe(true);
  });

  it('con la tarjeta a su tamaño natural no cabría: por eso se encoge', () => {
    const alto = caja(1500, 340);
    const plan = planificar(alto, 400, PEQUE, SIN_LIMITE);
    expect(cabe(plan.cajaFinal, plan.lado, 400, PEQUE)).toBe(false);
  });
});

describe('hueco', () => {
  it('sobresale del elemento por los cuatro lados', () => {
    const h = hueco({ top: 200, left: 100, width: 100, height: 50 }, P);
    expect(h).toEqual({ top: 194, left: 94, width: 112, height: 62 });
  });

  it('no se sale de la pantalla aunque el elemento sí', () => {
    const h = hueco({ top: -40, left: -10, width: 500, height: 2000 }, P);
    expect(h.top).toBe(4);
    expect(h.left).toBe(4);
    expect(h.left + h.width).toBe(P.ancho - 4);
    expect(h.top + h.height).toBe(P.alto - 4);
  });
});

describe('piezas sueltas', () => {
  it('seVe: fuera de pantalla o sin tamaño no cuenta', () => {
    expect(seVe(caja(100), P)).toBe(true);
    expect(seVe(caja(2000), P)).toBe(false);
    expect(seVe({ top: 100, left: 0, width: 0, height: 0 }, P)).toBe(false);
  });

  it('el pico del globo no se pega a las esquinas', () => {
    const h: Caja = { top: 100, left: 0, width: 20, height: 20 };
    expect(picoDelGlobo(h, 16, 358)).toBe(28);
    expect(picoDelGlobo({ ...h, left: 380 }, 16, 358)).toBe(330);
  });

  it('sin hueco, el globo se apoya abajo', () => {
    expect(topDelGlobo(null, 'abajo', TARJETA, P)).toBe(P.alto - P.margenAbajo - 10 - TARJETA);
  });

  it('acercar llega exacto cuando falta menos de medio píxel', () => {
    const a = caja(100), b = caja(100.3);
    expect(acercar(a, b, 0.2).top).toBe(100.3);
    expect(acercar(caja(0), caja(100), 0.5).top).toBe(50);
  });
});
