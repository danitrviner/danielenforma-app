import { describe, expect, it } from 'vitest';
import { leerQueComprar, lineasDeCompra, nombreEnSuper, superElegido, superesDe } from './queComprar';

const PASTA = {
  producto: 'Pasta',
  marcas: [{ super: 'Mercadona', nombre: 'Macarrón fino Hacendado' }, { super: 'Lidl', nombre: 'Fideo fino Combino' }],
  mirar: 'Un solo ingrediente: sémola de trigo duro.',
};
const ATUN = { producto: 'Atún', marcas: [{ super: 'Mercadona', nombre: 'Atún claro al natural Hacendado' }, { super: 'Carrefour', nombre: 'Carrefour Atún claro al natural' }] };

describe('leerQueComprar', () => {
  it('acepta la lista y la deja limpia, sin campos vacíos', () => {
    const r = leerQueComprar([{ ...PASTA, producto: '  Pasta ' }, { ...ATUN, mirar: '   ' }]);
    expect(r).toEqual({ ok: true, productos: [PASTA, ATUN] });
    if (r.ok) expect('mirar' in r.productos[1]).toBe(false);
  });

  it('una lista vacía es válida: quita el apartado', () => {
    expect(leerQueComprar([])).toEqual({ ok: true, productos: [] });
  });

  it('vale un producto sin marcas si dice qué mirar', () => {
    expect(leerQueComprar([{ producto: 'Pan', mirar: 'Harina integral el primer ingrediente.' }])).toEqual({
      ok: true, productos: [{ producto: 'Pan', marcas: [], mirar: 'Harina integral el primer ingrediente.' }],
    });
  });

  it('rechaza lo que no se puede pintar', () => {
    expect(leerQueComprar('pasta').ok).toBe(false);
    expect(leerQueComprar([{ marcas: PASTA.marcas }]).ok).toBe(false);
    expect(leerQueComprar([{ producto: 'Pasta' }]).ok).toBe(false);
    expect(leerQueComprar([{ producto: 'Pasta', marcas: [{ super: 'Lidl' }] }]).ok).toBe(false);
    expect(leerQueComprar([{ producto: 'Pasta', marcas: [{ super: 'Lidl', nombre: 'a' }, { super: 'lidl', nombre: 'b' }] }]).ok).toBe(false);
  });
});

describe('el súper que se enseña', () => {
  it('lista los súper en el orden en que aparecen, sin repetir', () => {
    expect(superesDe([PASTA, ATUN])).toEqual(['Mercadona', 'Lidl', 'Carrefour']);
  });

  it('respeta el que eligió la última vez si la receta lo tiene; si no, el primero', () => {
    expect(superElegido(['Mercadona', 'Lidl'], 'lidl')).toBe('Lidl');
    expect(superElegido(['Mercadona', 'Lidl'], 'Carrefour')).toBe('Mercadona');
    expect(superElegido(['Mercadona'], null)).toBe('Mercadona');
    expect(superElegido([], 'Lidl')).toBeNull();
  });

  it('da el nombre de ese súper, o null si allí no está localizado', () => {
    expect(nombreEnSuper(PASTA, 'Lidl')).toBe('Fideo fino Combino');
    expect(nombreEnSuper(ATUN, 'Lidl')).toBeNull();
    expect(nombreEnSuper(PASTA, null)).toBeNull();
  });
});

describe('lineasDeCompra', () => {
  it('resume cada producto en una línea', () => {
    expect(lineasDeCompra([PASTA])).toEqual(['Pasta: Macarrón fino Hacendado (Mercadona) · Fideo fino Combino (Lidl). Un solo ingrediente: sémola de trigo duro.']);
  });
});
