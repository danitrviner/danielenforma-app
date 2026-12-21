import { describe, it, expect } from 'vitest';
import type { Recipe, WeekDay } from '../types';
import type { PaqueteDeRecetas } from './seleccionDeRecetas';
import {
  aplicarCambioDePaquete, buscarPaquete, paqueteDestino, comidasDePaquete, cumpleReglas, esDeLaComida, idsDeLaLista, limpiarReglas, paqueteParaGuardar, recetasDePaquete, reglasVacias, resolverPaquetes,
  resumenDeReglas, saborDeReceta,
} from './paquetesDeRecetas';
import {
  aplicarPerfil, celdaDePerfil, comidasFueraDeAMedida, conPaqueteEnIngesta, etiquetaDeDias, idsCerrados, modoDeRecetas, perfilAplicado,
  perfilDeSlots, resumenDeRecetas, sinPaqueteEnIngesta,
} from './ingestaPersonalizada';
import { cerradasDe } from './menuEngine';

const receta = (id: string, name: string, extra: Partial<Recipe> = {}): Recipe => ({
  id, ownerId: 'x', name, categories: [], ingredients: [], extras: [], steps: [], ...extra,
});
const ing = (...nombres: string[]) => nombres.map(name => ({ name })) as Recipe['ingredientsText'];

const RECETARIO: Recipe[] = [
  receta('cereales', 'Cereales con leche y proteína', { intakeTypes: [1, 4], cookingTime: 5, ingredientsText: ing('Cereales', 'Leche', 'Proteína en polvo') }),
  receta('tostada', 'Tostada con mermelada', { intakeTypes: [1], cookingTime: 5, ingredientsText: ing('Pan', 'Mermelada') }),
  receta('tostada-jamon', 'Tostada con jamón y tomate', { intakeTypes: [1], cookingTime: 5, ingredientsText: ing('Pan', 'Jamón serrano', 'Tomate') }),
  receta('tortitas', 'Tortitas de avena', { intakeTypes: [1], cookingTime: 20, ingredientsText: ing('Avena', 'Huevo', 'Plátano') }),
  receta('revuelto', 'Revuelto de huevos', { intakeTypes: [1, 5], cookingTime: 10, ingredientsText: ing('Huevo', 'Aceite de oliva') }),
  receta('sandwich', 'Sándwich de pavo', { intakeTypes: [4], cookingTime: 5, ingredientsText: ing('Pan de molde', 'Pavo') }),
  receta('estimada', 'Bol de yogur', { intakeTypes: [1], cookingTime: 4, ingredientsText: ing('Yogur') }),
  receta('sin-tiempo', 'Batido de plátano', { intakeTypes: [1], ingredientsText: ing('Leche', 'Plátano') }),
  receta('arroz', 'Arroz con pollo', { intakeTypes: [3, 5], cookingTime: 35, tupper: true, ingredientsText: ing('Arroz', 'Pollo') }),
];

describe('dulce o salado', () => {
  const de = (id: string) => saborDeReceta(RECETARIO.find(r => r.id === id)!);
  it('lo dice el tipo de plato', () => {
    expect(de('tortitas')).toBe('dulce');
    expect(de('sin-tiempo')).toBe('dulce');
    expect(de('revuelto')).toBe('salado');
    expect(de('arroz')).toBe('salado');
  });
  it('en una tostada, lo que lleva', () => {
    expect(de('tostada')).toBe('dulce');
    expect(de('tostada-jamon')).toBe('salado');
  });
});

describe('reglas de un paquete', () => {
  const de = (id: string) => RECETARIO.find(r => r.id === id)!;
  it('con tope de tiempo no entran las que no traen minutos ni las estimadas', () => {
    expect(cumpleReglas(de('cereales'), { maxMin: 5 })).toBe(true);
    expect(cumpleReglas(de('revuelto'), { maxMin: 5 })).toBe(false);
    expect(cumpleReglas(de('sin-tiempo'), { maxMin: 5 })).toBe(false);
    // Índice 4 del recetario = «~10 min» estimado: por debajo de 15 no vale.
    expect(cumpleReglas(de('estimada'), { maxMin: 10 })).toBe(false);
  });
  it('cada cosa estrecha; en «con» basta con una', () => {
    expect(cumpleReglas(de('cereales'), { maxMin: 5, sabor: 'dulce', con: ['leche', 'avena'], sin: ['huevo'] })).toBe(true);
    expect(cumpleReglas(de('tortitas'), { con: ['leche', 'avena'], sin: ['huevo'] })).toBe(false);
    expect(cumpleReglas(de('arroz'), { tupper: true, platos: ['arroz', 'pasta'] })).toBe(true);
    expect(cumpleReglas(de('revuelto'), { tupper: true })).toBe(false);
  });
  it('se dice en una línea', () => {
    expect(resumenDeReglas({ maxMin: 5, sabor: 'dulce', sin: ['Huevo'] })).toBe('Hasta 5 min · dulce · sin huevo');
    expect(resumenDeReglas({})).toBe('Cualquier receta de sus comidas');
  });
});

const rapidos: PaqueteDeRecetas = { id: 'rapidos', nombre: 'Desayunos rápidos', recipeIds: [], comidas: [1], reglas: { maxMin: 5 } };

describe('paquete que se llena solo', () => {
  it('lleva las de sus comidas que cumplen', () => {
    expect(recetasDePaquete(rapidos, RECETARIO).map(r => r.id)).toEqual(['cereales', 'tostada', 'tostada-jamon']);
  });
  it('las fijadas entran aunque no cumplan y las quitadas salen aunque cumplan', () => {
    const p = { ...rapidos, recipeIds: ['revuelto'], quitadas: ['tostada-jamon'] };
    expect(recetasDePaquete(p, RECETARIO).map(r => r.id)).toEqual(['revuelto', 'cereales', 'tostada']);
  });
  it('a mano lleva las suyas, sean de la comida que sean', () => {
    const p: PaqueteDeRecetas = { id: 'm', nombre: 'A mano', recipeIds: ['arroz', 'tostada'], comidas: [1] };
    expect(recetasDePaquete(p, RECETARIO).map(r => r.id)).toEqual(['arroz', 'tostada']);
    expect(resolverPaquetes([p], RECETARIO)[0]).toBe(p);
  });
  it('resuelto, reparte por comida y las fijadas valen para todas', () => {
    const p: PaqueteDeRecetas = { id: 'rm', nombre: 'Rápidos', recipeIds: ['arroz'], comidas: [1, 4], reglas: { maxMin: 5 } };
    const [r] = resolverPaquetes([p], RECETARIO);
    expect(r.recipeIds).toEqual(['arroz', 'cereales', 'tostada', 'tostada-jamon', 'sandwich']);
    expect(r.porComida).toEqual({ 1: ['arroz', 'cereales', 'tostada', 'tostada-jamon'], 4: ['arroz', 'cereales', 'sandwich'] });
  });
  it('lo que se guarda no lleva la lista resuelta', () => {
    const guardado = paqueteParaGuardar({ id: 'rapidos', nombre: ' Desayunos rápidos ', comidas: [4, 1], porReglas: true, reglas: { maxMin: 5, con: [], tupper: false }, recipeIds: ['revuelto'], quitadas: ['tostada', 'revuelto'] });
    expect(guardado).toEqual({ id: 'rapidos', nombre: 'Desayunos rápidos', recipeIds: ['revuelto'], comidas: [1, 4], reglas: { maxMin: 5 }, quitadas: ['tostada'] });
    const aMano = paqueteParaGuardar({ id: 'm', nombre: 'M', comidas: [], porReglas: false, reglas: { maxMin: 5 }, recipeIds: ['a'], quitadas: ['b'] });
    expect(aMano).toEqual({ id: 'm', nombre: 'M', recipeIds: ['a'] });
  });
  it('para qué comida es', () => {
    expect(comidasDePaquete({ comidas: [1, 4] })).toBe('Desayuno y merienda');
    expect(comidasDePaquete({})).toBe('Cualquier comida');
    expect(esDeLaComida({ comidas: [1] }, 5)).toBe(false);
    expect(esDeLaComida({}, 5)).toBe(true);
  });
});

describe('solo mi lista del menú', () => {
  const deLista: PaqueteDeRecetas = { id: 'l', nombre: 'Rápidos de mi lista', recipeIds: [], comidas: [1], reglas: { maxMin: 5, soloLista: true } };
  const LISTA = ['cereales', 'tostada', 'arroz', 'revuelto', 'tortitas'];
  it('las reglas solo buscan en la lista del coach', () => {
    expect(resolverPaquetes([deLista], RECETARIO, LISTA)[0].recipeIds).toEqual(['cereales', 'tostada']);
    // El mismo paquete sin la marca tira de todo el recetario.
    expect(resolverPaquetes([{ ...deLista, reglas: { maxMin: 5 } }], RECETARIO, LISTA)[0].recipeIds).toEqual(['cereales', 'tostada', 'tostada-jamon']);
  });
  it('una fijada entra aunque no esté en la lista', () => {
    expect(resolverPaquetes([{ ...deLista, recipeIds: ['sandwich'] }], RECETARIO, LISTA)[0].recipeIds).toEqual(['sandwich', 'cereales', 'tostada']);
  });
  it('sin lista propia cuentan las Rápidas', () => {
    const conBasicas = RECETARIO.map(r => (r.id === 'tostada-jamon' ? { ...r, basica: true } : r));
    expect([...idsDeLaLista(conBasicas, undefined)]).toEqual(['tostada-jamon']);
    expect(resolverPaquetes([deLista], conBasicas)[0].recipeIds).toEqual(['tostada-jamon']);
    expect(resolverPaquetes([deLista], conBasicas, [])[0].recipeIds).toEqual(['tostada-jamon']);
  });
  it('se guarda, se resume y sin saber la lista no filtra', () => {
    expect(limpiarReglas({ soloLista: true, sin: [] })).toEqual({ soloLista: true });
    expect(limpiarReglas({ soloLista: false, maxMin: 5 })).toEqual({ maxMin: 5 });
    expect(reglasVacias({ soloLista: true })).toBe(false);
    expect(resumenDeReglas({ soloLista: true, maxMin: 5 })).toBe('De tu lista · hasta 5 min');
    expect(cumpleReglas(RECETARIO[2], { maxMin: 5, soloLista: true })).toBe(true);
    expect(cumpleReglas(RECETARIO[2], { maxMin: 5, soloLista: true }, new Set(LISTA))).toBe(false);
  });
});

const LV: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
const SD: WeekDay[] = ['sat', 'sun'];
const PAQUETES: PaqueteDeRecetas[] = [
  { id: 'rapidos', nombre: 'Desayunos rápidos', recipeIds: ['cereales', 'tostada'] },
  { id: 'finde', nombre: 'Desayunos de finde', recipeIds: ['tortitas', 'revuelto'] },
];

describe('varios paquetes en una comida, cada uno con sus días', () => {
  const r = { paquetes: [{ id: 'rapidos', dias: LV }, { id: 'finde', dias: SD }] };
  it('cada día tira de los suyos', () => {
    expect(idsCerrados(r, PAQUETES, { dias: ['tue'] })).toEqual(['cereales', 'tostada']);
    expect(idsCerrados(r, PAQUETES, { dias: ['sun'] })).toEqual(['tortitas', 'revuelto']);
    expect(idsCerrados(r, PAQUETES)).toEqual(['cereales', 'tostada', 'tortitas', 'revuelto']);
  });
  it('un día sin paquete sale de su lista', () => {
    expect(idsCerrados({ paquetes: [{ id: 'rapidos', dias: LV }] }, PAQUETES, { dias: ['sat'] })).toBeNull();
    expect(idsCerrados({ paquetes: [] }, PAQUETES)).toBeNull();
  });
  it('las suyas entran con los paquetes, salvo que se apague', () => {
    expect(idsCerrados(r, PAQUETES, { dias: ['tue'], suyas: ['mia'] })).toEqual(['cereales', 'tostada', 'mia']);
    expect(idsCerrados({ ...r, sinLasSuyas: true }, PAQUETES, { dias: ['tue'], suyas: ['mia'] })).toEqual(['cereales', 'tostada']);
    // Sin paquete ese día no se cierra la comida solo con las suyas.
    expect(idsCerrados({ paquetes: [{ id: 'rapidos', dias: LV }] }, PAQUETES, { dias: ['sat'], suyas: ['mia'] })).toBeNull();
  });
  it('una tanda de varios días usa el que los cubre todos y, si no, el que cubre alguno', () => {
    expect(idsCerrados(r, PAQUETES, { dias: ['mon', 'tue'] })).toEqual(['cereales', 'tostada']);
    expect(idsCerrados(r, PAQUETES, { dias: ['fri', 'sat'] })).toEqual(['cereales', 'tostada', 'tortitas', 'revuelto']);
  });
  it('de un paquete con reglas, solo las de esa comida', () => {
    const resueltos = resolverPaquetes([{ id: 'rm', nombre: 'Rápidos', recipeIds: [], comidas: [1, 4], reglas: { maxMin: 5 } }], RECETARIO);
    expect(idsCerrados({ paquetes: [{ id: 'rm' }] }, resueltos, { slot: 4 })).toEqual(['cereales', 'sandwich']);
  });
  it('el paquete único de antes sigue valiendo', () => {
    expect(modoDeRecetas({ paqueteId: 'rapidos' })).toBe('paquete');
    expect(idsCerrados({ paqueteId: 'rapidos' }, PAQUETES, { dias: ['sun'] })).toEqual(['cereales', 'tostada']);
  });
  it('el generador lo pide día a día', () => {
    const slot = { slot: 1, recetas: r };
    expect([...(cerradasDe(slot, { paquetes: PAQUETES, recetasDelAtleta: ['mia'] }, ['sat']) ?? [])]).toEqual(['tortitas', 'revuelto', 'mia']);
  });
  it('poner, cambiar de días y quitar', () => {
    const uno = conPaqueteEnIngesta(undefined, 'rapidos');
    expect(uno).toEqual({ paquetes: [{ id: 'rapidos' }] });
    const dos = conPaqueteEnIngesta(conPaqueteEnIngesta(uno, 'rapidos', LV), 'finde', SD);
    expect(dos).toEqual(r);
    expect(conPaqueteEnIngesta(dos, 'finde', [...LV, ...SD]).paquetes?.[1]).toEqual({ id: 'finde' });
    expect(sinPaqueteEnIngesta(dos, 'rapidos')).toEqual({ paquetes: [{ id: 'finde', dias: SD }] });
  });
  it('se resume en la tarjeta', () => {
    const nombre = (id: string) => PAQUETES.find(p => p.id === id)?.nombre;
    expect(resumenDeRecetas(r, nombre)).toBe('2 paquetes');
    expect(resumenDeRecetas({ paquetes: [{ id: 'rapidos', dias: LV }] }, nombre)).toBe('Paquete Desayunos rápidos (L-V)');
    expect(etiquetaDeDias(['mon', 'wed'])).toBe('L X');
    expect(etiquetaDeDias(undefined)).toBe('');
  });
  it('un menú ya hecho se mira día a día', () => {
    const comida = (recipeId: string) => ({ id: recipeId, slot: 1, recipeId }) as never;
    const days = [{ day: 'mon' as WeekDay, meals: [comida('tortitas')] }, { day: 'sat' as WeekDay, meals: [comida('tortitas')] }];
    expect(comidasFueraDeAMedida(days, [{ slot: 1, recetas: r }], PAQUETES)).toEqual([{ day: 'mon', mealIdx: 0, slot: 1 }]);
  });
});

describe('perfiles', () => {
  const slots = [
    { slot: 1, name: 'Desayuno', pct: 30, recetas: { paquetes: [{ id: 'rapidos', dias: LV }, { id: 'finde', dias: SD }] } },
    { slot: 3, name: 'Comida', pct: 40, recetas: { recetas: [{ id: 'arroz', nombre: 'Arroz con pollo' }] } },
    { slot: 5, name: 'Cena', pct: 30 },
  ];
  it('guarda solo los paquetes, por franja', () => {
    expect(perfilDeSlots(slots)).toEqual({ 1: { paquetes: [{ id: 'rapidos', dias: LV }, { id: 'finde', dias: SD }] } });
  });
  it('al aplicarlo sustituye paquetes y respeta lo elegido a mano', () => {
    const otro = [
      { slot: 1, name: 'Desayuno', pct: 25, fruta: 'mas' as const },
      { slot: 3, name: 'Comida', pct: 35, recetas: { recetas: [{ id: 'x', nombre: 'X' }] } },
      { slot: 5, name: 'Cena', pct: 40, recetas: { paquetes: [{ id: 'finde' }] } },
    ];
    const perfil = { porComida: perfilDeSlots(slots) };
    const despues = aplicarPerfil(otro, perfil);
    expect(despues[0]).toEqual({ slot: 1, name: 'Desayuno', pct: 25, fruta: 'mas', recetas: slots[0].recetas });
    expect(despues[1]).toBe(otro[1]);
    expect(despues[2]).toEqual({ slot: 5, name: 'Cena', pct: 40 });
    expect(perfilAplicado(otro, perfil)).toBe(false);
    expect(perfilAplicado(despues, perfil)).toBe(true);
  });
  it('la vista previa dice qué paquete toca cada tramo', () => {
    const nombre = (id: string) => PAQUETES.find(p => p.id === id)?.nombre;
    expect(celdaDePerfil(slots[0].recetas, LV, nombre)).toBe('Desayunos rápidos');
    expect(celdaDePerfil(slots[0].recetas, SD, nombre)).toBe('Desayunos de finde');
    expect(celdaDePerfil(undefined, LV, nombre)).toBe('Su lista');
  });
});

describe('dentro de un paquete mandan los gustos del atleta', async () => {
  const { rankCandidates, recetasCerradas } = await import('./menuEngine');
  const plato = (id: string, name: string, extra: Partial<Recipe> = {}): Recipe => receta(id, name, {
    intakeTypes: [1], kcal: 400, macros: { carb: 50, prot: 25, fat: 11 }, exchanges: { HC: 2, PROT: 2, GRASA: 1 }, ...extra,
  });
  const pool = [plato('a', 'Tostada con jamón', { ingredientsText: ing('Pan', 'Jamón serrano') }), plato('b', 'Tostada con queso', { ingredientsText: ing('Pan', 'Queso') }), plato('fuera', 'Gachas')];
  const objetivo = { kcal: 400, p: 25, hc: 50, g: 11 };
  const prefs = { allergies: [], disliked: [], liked: [], variety: 3, dislikedRecipeIds: ['a'] };
  it('de paquetes: la que marcó «no me gusta» no sale, y nada de fuera del paquete', () => {
    const ids = rankCandidates(pool, objetivo, prefs, new Set(), { soloEstas: recetasCerradas(['a', 'b'], true) }).map(c => c.recipe.id);
    expect(ids).toEqual(['b']);
  });
  it('elegidas a mano: salen las dos, las eligió el coach', () => {
    const ids = rankCandidates(pool, objetivo, prefs, new Set(), { soloEstas: recetasCerradas(['a', 'b']) }).map(c => c.recipe.id);
    expect(ids.sort()).toEqual(['a', 'b']);
  });
  it('si del paquete solo queda la que no le gusta, sale antes que algo de fuera', () => {
    const ids = rankCandidates(pool, objetivo, prefs, new Set(), { soloEstas: recetasCerradas(['a'], true) }).map(c => c.recipe.id);
    expect(ids).toEqual(['a']);
  });
});

describe('cambios de paquete desde el asistente', () => {
  const ini: PaqueteDeRecetas = { id: 'iniciacion', nombre: 'Iniciación', recipeIds: ['a', 'b'] };
  const reglas: PaqueteDeRecetas = { id: 'dulces', nombre: 'Desayunos dulces', recipeIds: ['x'], comidas: [1], reglas: { sabor: 'dulce' } as PaqueteDeRecetas['reglas'], quitadas: ['y'] };

  it('añade sin repetir y quita, sin tocar los demás paquetes', () => {
    const r = aplicarCambioDePaquete([ini, reglas], { id: 'iniciacion', anadir: ['b', 'c'], quitar: ['a'] });
    expect(r[0]).toEqual({ id: 'iniciacion', nombre: 'Iniciación', recipeIds: ['b', 'c'] });
    expect(r[1]).toBe(reglas);
  });

  it('crea el paquete si no existe', () => {
    expect(aplicarCambioDePaquete([ini], { id: 'del-super', nombre: 'Del súper', anadir: ['r1'] })[1])
      .toEqual({ id: 'del-super', nombre: 'Del súper', recipeIds: ['r1'] });
  });

  it('en uno por reglas, quitar la apunta en quitadas y añadir la saca de ahí', () => {
    const r = aplicarCambioDePaquete([reglas], { id: 'dulces', anadir: ['y'], quitar: ['z'] })[0];
    expect(r.recipeIds).toEqual(['x', 'y']);
    expect(r.quitadas).toEqual(['z']);
    expect(r.reglas).toEqual(reglas.reglas);
  });

  it('renombra y cambia comidas; nunca guarda porComida', () => {
    const r = aplicarCambioDePaquete([{ ...ini, porComida: { 1: ['a'] } }], { id: 'iniciacion', nombre: ' Básico ', comidas: [3, 5] })[0];
    expect(r).toEqual({ id: 'iniciacion', nombre: 'Básico', recipeIds: ['a', 'b'], comidas: [3, 5] });
  });

  it('busca por id o por nombre sin tildes, y si no hay, propone uno nuevo', () => {
    expect(buscarPaquete([ini], 'iniciacion')).toBe(ini);
    expect(buscarPaquete([ini], 'INICIACION ')).toBe(ini);
    expect(paqueteDestino([ini], 'Iniciación')).toEqual({ id: 'iniciacion', nombre: 'Iniciación', nuevo: false });
    expect(paqueteDestino([ini], 'Del súper')).toEqual({ id: 'del-super', nombre: 'Del súper', nuevo: true });
  });
});
