import { describe, it, expect } from 'vitest';
import { evaluarOpcion, objetivoDeComida } from './menuAMedida';
import { vincularIngredientes } from './recetario';
import type { Recipe } from '../../types';

const DIA = { kcal: 2000, p: 100, hc: 250, g: 67 };
const receta = (kcal: number): Recipe => ({ id: 'r', ownerId: 'recetas', name: 'Plato', kcal, macros: { prot: kcal * 0.075, carb: kcal * 0.1, fat: kcal * 0.033 } } as Recipe);

describe('opciones por comida', () => {
  it('a cada comida le toca su parte del día, aunque los pesos no sumen 100', () => {
    const slots = [{ pct: 25 }, { pct: 45 }, { pct: 30 }];
    expect(objetivoDeComida(DIA, slots, 1).kcal).toBe(900);
    expect(objetivoDeComida(DIA, [{ pct: 1 }, { pct: 1 }], 0).kcal).toBe(1000);
  });

  it('una receta se mide con la ración del menú que más la acerca a la comida', () => {
    const comida = objetivoDeComida(DIA, [{ pct: 45 }, { pct: 55 }], 0);
    const e = evaluarOpcion(receta(520), comida, DIA);
    expect(e.racion).toBe(1.75);
    expect(e.conEsaRacion.kcal).toBe(910);
    expect(e.desvioDelDiaPct).toBe(0.5);
  });

  it('un plato que ni a la ración mayor llega se queda lejos y se nota en el desvío', () => {
    const comida = objetivoDeComida(DIA, [{ pct: 50 }, { pct: 50 }], 0);
    const e = evaluarOpcion(receta(100), comida, DIA);
    expect(e.racion).toBe(4);
    expect(e.desvioDelDiaPct).toBe(-30);
  });
});

describe('ingrediente libre en una receta', () => {
  it('vale lo que diga su etiqueta, sin buscarlo en el catálogo, y no se ajusta', () => {
    const v = vincularIngredientes([{ nombre: 'Arroz meloso Wetaca', gramos: 450, por100g: { p: 8.9, hc: 17.8, g: 3.9 } }], []);
    if (v.ok === false) throw new Error(v.issues.join());
    expect(v.vinculo[0]).toMatchObject({ alimentoId: 'libre_0', gramos: 450, min: 450, max: 450, fijo: true });
    expect(v.vinculo[0].porCien?.kcal).toBeCloseTo(141.9, 1);
    expect(v.nombres).toEqual(['Arroz meloso Wetaca']);
  });
  it('rechaza una etiqueta imposible', () => {
    expect(vincularIngredientes([{ nombre: 'X', gramos: 100, por100g: { p: 60, hc: 50, g: 10 } }], []).ok).toBe(false);
  });
});
