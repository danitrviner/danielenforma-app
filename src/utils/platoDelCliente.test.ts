import { describe, expect, it } from 'vitest';
import type { AlimentoCatalogo } from './catalogoAlimentos.js';
import {
  adaptadoA, camposDelPlato, conGramos, ingredienteDe, palancaDe, peticionDePlatos, platoDeReceta,
  recetaDelPlatoDelCliente, totalDelPlato, type PlatoDelCliente,
} from './platoDelCliente.js';

const al = (id: string, nombre: string, kcal: number, p: number, hc: number, g: number): AlimentoCatalogo =>
  ({ id, nombre, porCien: { kcal, p, hc, g } });
const ARROZ = al('arroz', 'Arroz blanco cocido', 130, 2.7, 28, 0.3);
const POLLO = al('pollo', 'Pechuga de pollo', 150, 30, 0, 3.2);
const ACEITE = al('aceite', 'Aceite de oliva', 884, 0, 0, 100);
const LECHE = al('leche', 'Leche semidesnatada', 46, 3.3, 4.8, 1.6);

const arrozConPollo = (): PlatoDelCliente => ({
  nombre: ' Arroz con pollo ', comidas: [5, 3], delCoach: true,
  ingredientes: [ingredienteDe(ARROZ, 250), ingredienteDe(POLLO, 150), ingredienteDe(ACEITE, 10)],
});

describe('platoDelCliente', () => {
  it('un alimento que es casi todo de un macro se ajusta; uno mezclado va fijo', () => {
    expect(ingredienteDe(ARROZ, 250)).toMatchObject({ ajustable: true, min: 125, max: 500 });
    expect(ingredienteDe(LECHE, 250).ajustable).toBe(false);
    expect(palancaDe(POLLO.porCien)).toBe('proteina');
    expect(palancaDe(ACEITE.porCien)).toBe('grasa');
  });

  it('cambiar los gramos mueve el rango con ellos', () => {
    expect(conGramos(ingredienteDe(ARROZ, 250), 100)).toMatchObject({ gramos: 100, min: 50, max: 200 });
    expect(conGramos(ingredienteDe(ARROZ, 250), -3).gramos).toBe(1);
  });

  it('guarda una receta del atleta enlazada, con lo fijo sin rango', () => {
    const plato = arrozConPollo();
    plato.ingredientes[2] = { ...plato.ingredientes[2], ajustable: false };
    const r = recetaDelPlatoDelCliente(plato, 'uid-ana');
    expect(r).toMatchObject({ ownerId: 'uid-ana', name: 'Arroz con pollo', puestaPorCoach: true, intakeTypes: [3, 5], weight: 410 });
    expect(r.kcal).toBe(totalDelPlato(plato.ingredientes).kcal);
    expect(r.vinculo!.ingredientes[0]).toMatchObject({ n: 0, alimentoId: 'arroz', gramos: 250, min: 125, max: 500, palanca: 'hc' });
    expect(r.vinculo!.ingredientes[2]).toMatchObject({ gramos: 10, min: 10, max: 10, fijo: true });
    expect(r.vinculo!.ingredientes[2].palanca).toBeUndefined();
  });

  it('una receta guardada vuelve a ser el mismo plato', () => {
    const plato = arrozConPollo();
    const vuelta = platoDeReceta({ id: 'r1', ...recetaDelPlatoDelCliente(plato, 'uid') });
    expect(vuelta).toMatchObject({ id: 'r1', nombre: 'Arroz con pollo', comidas: [3, 5], delCoach: true });
    expect(vuelta!.ingredientes.map(i => [i.nombre, i.gramos, i.ajustable])).toEqual(plato.ingredientes.map(i => [i.nombre, i.gramos, i.ajustable]));
  });

  it('una receta sin enlazar no se puede editar como plato', () => {
    expect(platoDeReceta({ name: 'Tostadas' })).toBeNull();
    expect(platoDeReceta({ name: 'Tostadas', vinculo: { calculadoEn: '', ingredientes: [{ n: 0, alimentoId: 'pan', gramos: 60, min: 60, max: 60 }] } })).toBeNull();
  });

  it('al editar, desmarcar las comidas deja «cualquier comida» y no toca al dueño', () => {
    const campos = camposDelPlato({ ...arrozConPollo(), comidas: [] });
    expect(campos.intakeTypes).toEqual([]);
    expect(campos).not.toHaveProperty('ownerId');
    expect(campos).not.toHaveProperty('puestaPorCoach');
  });

  it('adapta lo que se ajusta al objetivo de la comida y deja lo fijo', () => {
    const plato = arrozConPollo();
    const a = adaptadoA(plato, { p: 58, hc: 92, g: 23 });
    expect(a.encaja).toBe(true);
    expect(a.gramos[0]).toBeGreaterThan(250);
    expect(a.rigido).toBe(false);

    const fijo: PlatoDelCliente = { ...plato, ingredientes: plato.ingredientes.map(i => ({ ...i, ajustable: false })) };
    const b = adaptadoA(fijo, { p: 58, hc: 92, g: 23 });
    expect(b.gramos).toEqual([250, 150, 10]);
    expect(b.rigido).toBe(true);
  });

  it('la petición al asistente lleva lo que cuenta, su alta y lo que ya tiene', () => {
    const t = peticionDePlatos({
      nombre: 'Ana', email: 'ana@x.es', cuenta: ' desayuno leche con cereales ',
      alta: [{ comida: 'Cena', dice: 'huevos con patatas' }, { comida: 'Comida', dice: ' ' }],
      yaTiene: ['Sándwich de pavo'],
    });
    expect(t).toContain('ana@x.es');
    expect(t).toContain('«desayuno leche con cereales»');
    expect(t).toContain('- Cena: «huevos con patatas»');
    expect(t).not.toContain('- Comida');
    expect(t).toContain('Sándwich de pavo');
    expect(peticionDePlatos({ nombre: 'Ana', email: 'a@x.es', cuenta: 'x' })).not.toContain('en su alta');
  });
});
