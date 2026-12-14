import { describe, it, expect } from 'vitest';
import type { Recipe } from '../types';
import { dishType } from './dishTypes';
import {
  MAX_DEL_MISMO_TIPO, MAX_POR_COMIDA, TANDA_DE_DULCES, TOTAL_DEL_REPASO,
  aceptadasEn, alimentosRepetidos, caprichoDeProducto, colaDelRepaso, cuentaDeVotos, debeParar, elegirPlatos, familiaDe,
  formasDeEmpezar, ingredientesDe, masPlatos, patronesDeTanda, platosQueQuita, poolsDelRepaso, quitadosRepetidos, recomendacionDePatron,
  rehacerPendientes, repasoHecho, resultadoDelRepaso, sinPendientesDe, tandasDelRepaso,
  type DatosDelRepaso, type PlatoDelRepaso, type RespuestaDelRepaso, type Voto,
  resumenParaElCoach,
} from './repasoDeRecetas';
import { recomendacionesDePartida, recomendacionesPara, resumenDeRecomendaciones, textoDeNivel, recomendacion } from './recomendacionesDeDani';

let n = 0;
const receta = (name: string, ingredientes: string[], minutos = 15): Recipe => ({
  id: `r${++n}`, ownerId: 'x', name, categories: [], ingredients: [], extras: [], steps: [], kcal: 400, cookingTime: minutos,
  ingredientsText: ingredientes.map(i => ({ name: i, quantity: 100 })),
} as unknown as Recipe);

const comidas = [
  receta('Arroz con pollo', ['Arroz', 'Pechuga de pollo']),
  receta('Arroz con verduras', ['Arroz', 'Calabacín']),
  receta('Arroz tres delicias', ['Arroz', 'Guisantes', 'Huevo']),
  receta('Arroz con gambas', ['Arroz', 'Gambas']),
  receta('Ensalada de pollo', ['Lechuga', 'Pechuga de pollo']),
  receta('Ensalada de garbanzos', ['Garbanzos', 'Tomate']),
  receta('Ensalada de atún', ['Lechuga', 'Atún']),
  receta('Pasta con pollo', ['Pasta', 'Pollo']),
  receta('Pasta con atún', ['Pasta', 'Atún']),
  receta('Pasta boloñesa', ['Pasta', 'Ternera picada', 'Tomate', 'Cebolla', 'Zanahoria', 'Apio'], 40),
  receta('Lentejas estofadas', ['Lentejas', 'Zanahoria'], 40),
  receta('Lentejas con arroz', ['Lentejas', 'Arroz'], 35),
  receta('Garbanzos con espinacas', ['Garbanzos', 'Espinacas'], 30),
  receta('Hummus con crudités', ['Garbanzos', 'Zanahoria'], 10),
  receta('Salmón al horno', ['Lomos de salmón fresco', 'Patata'], 35),
  receta('Merluza en salsa verde', ['Merluza', 'Guisantes']),
  receta('Pollo al curry', ['Pollo', 'Leche de coco']),
  receta('Filete de ternera con patata', ['Ternera', 'Patata']),
  receta('Crema de calabaza', ['Calabaza', 'Cebolla']),
  receta('Tortilla de patata', ['Huevo', 'Patata']),
];

const voto = (p: PlatoDelRepaso | Recipe, v: Voto, tanda = 'comida', quita?: string[]): RespuestaDelRepaso => {
  const recipe = 'recipe' in p ? p.recipe : p;
  return { recipeId: recipe.id, tanda, voto: v, ...(quita ? { quita } : {}) };
};
const plato = (r: Recipe, tanda = 'comida'): PlatoDelRepaso => ({ recipe: r, tanda, gustos: [] });
const SIN_PREFS = { liked: [], disliked: [] };

describe('repaso: las tandas', () => {
  it('con las cinco comidas suma 80, dulces incluidos', () => {
    const t = tandasDelRepaso([1, 2, 3, 4, 5]);
    expect(t.map(x => x.id)).toEqual(['desayuno', 'media', 'comida', 'merienda', 'cena', TANDA_DE_DULCES]);
    expect(t.reduce((s, x) => s + x.n, 0)).toBe(TOTAL_DEL_REPASO);
    expect(t.find(x => x.id === 'comida')!.n).toBeGreaterThan(t.find(x => x.id === 'merienda')!.n);
  });

  it('solo salen las comidas que hace', () => {
    const t = tandasDelRepaso([3, 5]);
    expect(t.map(x => x.id)).toEqual(['comida', 'cena', TANDA_DE_DULCES]);
  });

  it('ninguna comida pasa del tope: con dos comidas no llega a 80', () => {
    const t = tandasDelRepaso([3, 5]);
    expect(t.every(x => x.n <= MAX_POR_COMIDA)).toBe(true);
    expect(t.reduce((s, x) => s + x.n, 0)).toBe(MAX_POR_COMIDA * 2 + 8);
  });

  it('sin comidas marcadas, las tres de siempre', () => {
    expect(tandasDelRepaso([]).map(x => x.slot)).toEqual([1, 3, 5, null]);
  });

  it('con tres o cuatro comidas también cuadra el total', () => {
    for (const franjas of [[1, 3, 5], [1, 3, 4, 5], [1, 2, 3, 5]]) {
      const t = tandasDelRepaso(franjas);
      const total = t.reduce((s, x) => s + x.n, 0);
      expect(total).toBeLessThanOrEqual(TOTAL_DEL_REPASO);
      expect(total).toBeGreaterThanOrEqual(TOTAL_DEL_REPASO - 12);
    }
  });
});

describe('repaso: el recetario de cada tanda', () => {
  it('cada comida de su franja, filtrada; los dulces, de todas', () => {
    const tarta = receta('Tarta de queso', ['Queso', 'Huevo']);
    const flan = receta('Flan de huevo', ['Huevo', 'Leche']);
    const porFranja = [[comidas[0], tarta], [], [comidas[1], comidas[3], tarta], [flan], []];
    const pools = poolsDelRepaso(tandasDelRepaso([1, 3]), porFranja, r => !/gambas/i.test(r.name));
    expect(pools.desayuno.map(r => r.name)).toEqual(['Arroz con pollo', 'Tarta de queso']);
    expect(pools.comida.map(r => r.name)).toEqual(['Arroz con verduras', 'Tarta de queso']);
    expect(pools.dulce.map(r => r.name)).toEqual(['Tarta de queso', 'Flan de huevo']);
  });
});

describe('repaso: elegir los platos', () => {
  const tanda = { id: 'comida', n: 12 };

  it('nunca sale nada con un alimento que no quiere, ni de un tipo excluido', () => {
    const r = elegirPlatos(tanda, comidas, { liked: [], disliked: ['atún', 'gambas'], excludedDishTypes: ['pasta'] });
    expect(r.some(x => /atún|gambas/i.test(x.recipe.name))).toBe(false);
    expect(r.some(x => dishType(x.recipe) === 'pasta')).toBe(false);
  });

  it('reparte como un test: ningún tipo pasa de tres y hay variedad', () => {
    const r = elegirPlatos(tanda, comidas, SIN_PREFS);
    expect(r).toHaveLength(12);
    const porTipo = new Map<string, number>();
    for (const x of r) porTipo.set(dishType(x.recipe), (porTipo.get(dishType(x.recipe)) ?? 0) + 1);
    expect(Math.max(...porTipo.values())).toBeLessThanOrEqual(MAX_DEL_MISMO_TIPO);
    expect(porTipo.size).toBeGreaterThanOrEqual(5);
  });

  it('no repite lo ya visto y dice qué lleva de lo que le gusta', () => {
    const primera = elegirPlatos(tanda, comidas, { liked: ['pollo'], disliked: [] }, { cuantos: 6 });
    const segunda = elegirPlatos(tanda, comidas, { liked: ['pollo'], disliked: [] }, { cuantos: 6, yaVistas: new Set(primera.map(p => p.recipe.id)) });
    expect(segunda.some(p => primera.some(q => q.recipe.id === p.recipe.id))).toBe(false);
    expect([...primera, ...segunda].filter(p => p.gustos.includes('pollo')).every(p => /pollo/i.test(p.recipe.name))).toBe(true);
  });

  it('«son muy elaboradas»: primero las rápidas, y se completa si no llegan', () => {
    const r = elegirPlatos(tanda, comidas, { ...SIN_PREFS, maxMinutos: 15 }, { cuantos: 8 });
    expect(r).toHaveLength(8);
    expect(r.every(p => (p.recipe.cookingTime ?? 0) <= 15)).toBe(true);
    const todas = elegirPlatos({ id: 'comida', n: 20 }, comidas, { ...SIN_PREFS, maxMinutos: 15 });
    expect(todas).toHaveLength(20);
  });

  it('«platos sencillos»: delante los de pocos ingredientes', () => {
    const r = elegirPlatos(tanda, comidas, { ...SIN_PREFS, sencillas: true }, { cuantos: 10 });
    expect(r.some(p => p.recipe.name === 'Pasta boloñesa')).toBe(false);
  });

  it('la cola entera no repite un plato entre comidas', () => {
    const tandas = tandasDelRepaso([3, 5], 24);
    const cola = colaDelRepaso(tandas, { comida: comidas, cena: comidas, dulce: [] }, SIN_PREFS);
    expect(new Set(cola.map(p => p.recipe.id)).size).toBe(cola.length);
    expect(cola.filter(p => p.tanda === 'comida').length).toBe(tandas[0].n);
  });
});

describe('repaso: rehacer lo pendiente', () => {
  const tandas = [{ id: 'comida', slot: 3, titulo: '', una: '', pregunta: '', n: 8 }, { id: 'cena', slot: 5, titulo: '', una: '', pregunta: '', n: 6 }];
  const pools = { comida: comidas, cena: comidas };
  const cola = colaDelRepaso(tandas, pools, SIN_PREFS);

  it('conserva lo contestado y quita de lo pendiente lo que acaba de decir', () => {
    const nueva = rehacerPendientes(cola, 3, tandas, pools, { liked: [], disliked: ['arroz', 'pasta'] });
    expect(nueva.slice(0, 3)).toEqual(cola.slice(0, 3));
    expect(nueva.slice(3).some(p => /arroz|pasta/i.test(p.recipe.name))).toBe(false);
    expect(new Set(nueva.map(p => p.recipe.id)).size).toBe(nueva.length);
  });

  it('con soloTanda, las otras comidas no se tocan', () => {
    const nueva = rehacerPendientes(cola, 3, tandas, pools, { ...SIN_PREFS, maxMinutos: 15 }, { soloTanda: 'comida' });
    expect(nueva.filter(p => p.tanda === 'cena')).toEqual(cola.filter(p => p.tanda === 'cena'));
  });

  it('«ver más» mete platos nuevos justo donde va', () => {
    const nueva = masPlatos(cola, 8, { id: 'comida', n: 8 }, comidas, SIN_PREFS, { cuantos: 3 });
    expect(nueva).toHaveLength(cola.length + 3);
    expect(nueva.slice(8, 11).every(p => p.tanda === 'comida')).toBe(true);
    expect(new Set(nueva.map(p => p.recipe.id)).size).toBe(nueva.length);
  });

  it('«siempre como lo mismo» salta lo que quedaba de esa comida', () => {
    const nueva = sinPendientesDe(cola, 3, 'comida');
    expect(nueva.filter(p => p.tanda === 'comida')).toHaveLength(3);
    expect(nueva.filter(p => p.tanda === 'cena')).toHaveLength(6);
  });
});

describe('repaso: «con cambios»', () => {
  it('ofrece los ingredientes sin los de fondo', () => {
    const r = receta('Salmón con patata', ['Salmón', 'Patata', 'Sal', 'Aceite de oliva', 'Salmón']);
    expect(ingredientesDe(r)).toEqual(['Salmón', 'Patata']);
  });

  it('reconoce el alimento dentro del nombre largo del ingrediente', () => {
    expect(familiaDe('Lomos de salmón fresco').alimentos).toEqual(['salmón']);
    expect(familiaDe('Rábanos').nombre).toBe('Rábanos');
  });

  it('lo que quita en dos platos o más se le pregunta; lo que ya no quería, no', () => {
    const rs = [
      voto(comidas[14], 'cambios', 'comida', ['Lomos de salmón fresco']),
      voto(comidas[0], 'cambios', 'comida', ['Salmón', 'Arroz']),
      voto(comidas[1], 'cambios', 'comida', ['Calabacín']),
    ];
    expect(quitadosRepetidos(rs, { disliked: [] }).map(a => a.nombre)).toEqual(['Salmón']);
    expect(quitadosRepetidos(rs, { disliked: ['salmón'] })).toEqual([]);
  });
});

describe('repaso: cuando rechaza muchas', () => {
  const rs = (votos: string) => [...votos].map((v, i) => voto(comidas[i], v === 'n' ? 'no' : 'vale'));

  it('para con seis «no» en las últimas ocho', () => {
    expect(debeParar(rs('nnnnn'))).toBe(false);
    expect(debeParar(rs('nnnnnn'))).toBe(true);
    expect(debeParar(rs('vvnnnvnnn'))).toBe(true);
    expect(debeParar(rs('nvnvnvnvnv'))).toBe(false);
  });

  it('después de parar no vuelve a saltar por los mismos «no»', () => {
    const r = rs('nnnnnnv');
    expect(debeParar(r, 6)).toBe(false);
    expect(debeParar([...r, ...rs('nnnnnn')], 6)).toBe(true);
  });

  it('señala los alimentos que se repiten en lo rechazado y no en lo aceptado', () => {
    const rechazadas = comidas.filter(r => /arroz|garbanzos/i.test(r.name));
    const aceptadas = comidas.filter(r => /pollo al curry|ternera|tortilla/i.test(r.name));
    const nombres = alimentosRepetidos(rechazadas, aceptadas, { disliked: [] }).map(a => a.nombre.toLowerCase());
    expect(nombres.some(x => x.includes('arroz'))).toBe(true);
    expect(nombres.some(x => x.includes('pollo'))).toBe(false);
    expect(alimentosRepetidos(rechazadas, aceptadas, { disliked: ['arroz'] }).some(a => a.nombre.toLowerCase().includes('arroz'))).toBe(false);
    expect(alimentosRepetidos(rechazadas, aceptadas, { disliked: [], liked: ['Arroz'] }).some(a => a.nombre.toLowerCase().includes('arroz'))).toBe(false);
  });

  it('cuenta cuántos platos se van al quitar un alimento, sin contar dos veces', () => {
    expect(platosQueQuita({ comida: comidas, cena: comidas }, ['arroz'])).toBe(5);
    expect(platosQueQuita({ comida: comidas }, [])).toBe(0);
  });

  it('cuenta las aceptadas de una comida («con cambios» vale)', () => {
    const r = [voto(comidas[0], 'vale'), voto(comidas[1], 'cambios'), voto(comidas[2], 'no'), voto(comidas[3], 'siempre', 'cena')];
    expect(aceptadasEn(r, 'comida')).toBe(2);
    expect(cuentaDeVotos(r)).toEqual({ no: 1, cambios: 1, vale: 1, siempre: 1 });
  });
});

describe('repaso: patrones por comida y nota de Dani', () => {
  const legumbres = comidas.filter(r => dishType(r) === 'legumbre');
  const otras = comidas.filter(r => /pollo al curry|ternera|tortilla|merluza|crema/i.test(r.name));
  const platos = [...legumbres, ...otras].map(r => plato(r));
  const respuestas = [...legumbres.map(r => voto(r, 'no')), ...otras.map(r => voto(r, 'vale'))];

  it('con tres platos de un tipo rechazados ya pregunta, y solo de esa comida', () => {
    expect(legumbres.length).toBeGreaterThanOrEqual(3);
    const p = patronesDeTanda(platos, respuestas, 'comida', { liked: [] });
    expect(p.length).toBeGreaterThan(0);
    expect(p.length).toBeLessThanOrEqual(2);
    expect(p.some(x => x.sentido === 'no')).toBe(true);
    expect(patronesDeTanda(platos, respuestas, 'cena', { liked: [] })).toEqual([]);
  });

  it('rechazar la legumbre trae la recomendación de Dani', () => {
    expect(recomendacionDePatron({ sentido: 'no', tipo: 'plato', tipoDePlato: 'legumbre' })).toBe('legumbre');
    expect(recomendacionDePatron({ sentido: 'no', tipo: 'alimento', alimentos: ['lenteja', 'lentejas'] })).toBe('legumbre');
    expect(recomendacionDePatron({ sentido: 'si', tipo: 'plato', tipoDePlato: 'legumbre' })).toBeNull();
    expect(recomendacionDePatron({ sentido: 'no', tipo: 'plato', tipoDePlato: 'pasta' })).toBeNull();
  });

  it('tres formas de empezar: de ese alimento, no rechazadas y distintas', () => {
    const rechazadas = new Set([legumbres[0].id]);
    const f = formasDeEmpezar(comidas, { tipoDePlato: 'legumbre', alimentos: ['garbanzos', 'lentejas'] }, rechazadas, ['espinacas']);
    expect(f.length).toBeGreaterThan(0);
    expect(f.length).toBeLessThanOrEqual(3);
    expect(f.some(r => rechazadas.has(r.id))).toBe(false);
    expect(f.some(r => /espinacas/i.test(r.name))).toBe(false);
    expect(new Set(f.map(r => r.name.split(' ')[0])).size).toBe(f.length);
  });
});

describe('repaso: el resultado', () => {
  const vacio: DatosDelRepaso = {
    respuestas: [], preguntas: [], decisiones: {}, noQuiero: [], motivos: [], comeSiempre: {}, fruta: {}, caprichos: [], recomendaciones: {}, probar: [],
  };
  const actual = { likedFoods: ['Pollo', 'Fresa'], dislikedFoods: ['Atún'], recipeIds: ['vieja'], dislikedIds: [] };

  it('«siempre» va a favoritas, «no» a no me gusta, y queda marcado como hecho', () => {
    const r = resultadoDelRepaso({
      ...vacio,
      respuestas: [voto(comidas[0], 'siempre'), voto(comidas[1], 'no'), voto(comidas[2], 'vale'), voto(comidas[14], 'cambios', 'comida', ['Patata'])],
    }, actual, '2026-12-10');
    expect(r.recipeIds).toContain(comidas[0].id);
    expect(r.recipeIds).toContain('vieja');
    expect(r.dislikedIds).toEqual([comidas[1].id]);
    expect(r.arranque.si).toEqual(expect.arrayContaining([comidas[0].id, comidas[2].id, comidas[14].id]));
    expect(r.arranque.no).toEqual([comidas[1].id]);
    expect(r.arranque.cambios).toEqual({ [comidas[14].id]: ['Patata'] });
    expect(repasoHecho(r.arranque)).toBe(true);
    expect(repasoHecho({})).toBe(false);
  });

  it('lo que marca «no quiero» y la fruta pasan a sus alimentos', () => {
    const r = resultadoDelRepaso({ ...vacio, noQuiero: ['arroz'], fruta: { Fresa: 'no', Kiwi: 'gusta' } }, actual, '2026-12-10');
    expect(r.dislikedFoods).toEqual(expect.arrayContaining(['Atún', 'arroz', 'Fresa']));
    expect(r.likedFoods).toContain('Kiwi');
    expect(r.likedFoods).not.toContain('Fresa');
  });

  it('la fruta que deja sin marcar pierde la marca que tenía', () => {
    const r = resultadoDelRepaso({ ...vacio, fruta: { Kiwi: 'gusta' }, frutasVistas: ['Fresa', 'Kiwi', 'Pera'] }, actual, '2026-12-10');
    expect(r.likedFoods).toEqual(['Pollo', 'Kiwi']);
    expect(r.dislikedFoods).toEqual(['Atún']);
  });

  it('«no en esta comida» se guarda en su franja y no toca lo general', () => {
    const patron = { id: 'plato:pasta', tipo: 'plato' as const, sentido: 'no' as const, si: 0, total: 3, titulo: '', detalle: '', opciones: [], tipoDePlato: 'pasta' as const };
    const r = resultadoDelRepaso({
      ...vacio,
      preguntas: [{ clave: 'cena|plato:pasta', tanda: 'cena', slot: 5, patron }],
      decisiones: { 'cena|plato:pasta': 'noEnEstaComida' },
    }, actual, '2026-12-10');
    expect(r.arranque.porComida).toEqual({ 5: { noTipos: ['pasta'] } });
    expect(r.excludedDishTypes).toEqual([]);
  });

  it('un tipo que no quiere en ninguna comida sí se excluye', () => {
    const patron = { id: 'plato:pasta', tipo: 'plato' as const, sentido: 'no' as const, si: 0, total: 3, titulo: '', detalle: '', opciones: [], tipoDePlato: 'pasta' as const };
    const r = resultadoDelRepaso({
      ...vacio,
      preguntas: [{ clave: 'cena|plato:pasta', tanda: 'cena', slot: 5, patron }],
      decisiones: { 'cena|plato:pasta': 'tipoExcluido' },
    }, actual, '2026-12-10');
    expect(r.excludedDishTypes).toEqual(['pasta']);
  });

  it('guarda motivos, lo que come siempre, lo que va a probar y las recomendaciones', () => {
    const r = resultadoDelRepaso({
      ...vacio,
      respuestas: [voto(comidas[11], 'no')],
      motivos: ['elaboradas', 'lomismo'], comeSiempre: { 1: '  Tostadas con   tomate y café ', 4: '  ' },
      probar: [comidas[10].id, comidas[11].id],
      recomendaciones: { legumbre: 'objetivo', carne: 'no' },
    }, actual, '2026-12-10');
    expect(r.arranque.motivos).toEqual(['elaboradas', 'lomismo']);
    expect(r.arranque.comeSiempre).toEqual({ 1: 'Tostadas con tomate y café' });
    expect(r.quiereRapidas).toBe(true);
    expect(r.arranque.si).toContain(comidas[10].id);
    expect(r.arranque.si).not.toContain(comidas[11].id);
    expect(r.recomendaciones).toEqual({ legumbre: 'objetivo', carne: 'no' });
  });

  it('si al final vuelve a activar lo que rechazó, el rechazo se deshace', () => {
    const patron = { id: 'alimento:legumbres', tipo: 'alimento' as const, sentido: 'no' as const, si: 0, total: 4, titulo: '', detalle: '', opciones: [], alimentos: ['lenteja', 'garbanzo'] };
    const datos = {
      ...vacio,
      preguntas: [{ clave: 'comida|alimento:legumbres', tanda: 'comida', slot: 3, patron }],
      decisiones: { 'comida|alimento:legumbres': 'noQuiero' as const },
      noQuiero: ['alubia', 'salmón'], rechazadas: ['legumbre' as const],
    };
    const sigueQueNo = resultadoDelRepaso({ ...datos, recomendaciones: { legumbre: 'no' } }, actual, '2026-12-10');
    expect(sigueQueNo.dislikedFoods).toEqual(expect.arrayContaining(['lenteja', 'garbanzo', 'alubia', 'salmón']));
    const laActiva = resultadoDelRepaso({ ...datos, recomendaciones: { legumbre: 'empezar' } }, actual, '2026-12-10');
    expect(laActiva.dislikedFoods).toEqual(['Atún', 'salmón']);
  });

  it('un producto escaneado entra como capricho con su ración', () => {
    const c = caprichoDeProducto({ c: '841', n: 'Helado de vainilla', b: 'Marca', k: 200, p: 3, h: 24, g: 10 }, 80, '2026-12-10');
    expect(c?.nombre).toBe('Helado de vainilla · Marca');
    expect(c?.alimento?.unidad).toEqual({ nombre: 'ración', gramos: 80 });
    expect(c?.alimento?.porCien.kcal).toBe(200);
  });
});

describe('recomendaciones de Dani', () => {
  it('a quien no come carne no se le recomienda comer menos', () => {
    expect(recomendacionesPara('vegano').some(r => r.id === 'carne')).toBe(false);
    expect(recomendacionesPara('omnivoro').some(r => r.id === 'carne')).toBe(true);
  });

  it('parte de «para empezar», salvo lo que ya quitó o rechazó', () => {
    const p = recomendacionesDePartida('omnivoro', ['Lentejas', 'Garbanzos', 'Alubias'], ['verdura']);
    expect(p.legumbre).toBe('no');
    expect(p.verdura).toBe('no');
    expect(p.fruta).toBe('empezar');
    expect(recomendacionesDePartida('omnivoro', [], [], { fruta: 'no' }).fruta).toBe('no');
  });

  it('el objetivo solo existe donde hay cifra: la carne se queda en «para empezar»', () => {
    expect(textoDeNivel(recomendacion('legumbre'), 'objetivo')).toBe('Casi a diario');
    expect(textoDeNivel(recomendacion('carne'), 'objetivo')).toBe('Cambiar 1 ración a la semana');
    expect(textoDeNivel(recomendacion('carne'), 'no')).toBe('No entra');
  });

  it('resume para el coach lo que acepta y lo que no', () => {
    const r = resumenDeRecomendaciones({ legumbre: 'objetivo', carne: 'no', fruta: 'empezar' });
    expect(r.si).toEqual(['Legumbre: casi a diario', 'Fruta entera: 2-3 piezas al día']);
    expect(r.no).toEqual(['Menos carne']);
  });
});

describe('resumenParaElCoach', () => {
  it('sin repaso no hay resumen', () => {
    expect(resumenParaElCoach(null, undefined)).toBeNull();
    expect(resumenParaElCoach({ arranque: { si: ['a'], no: [], hechoEn: '2026-11-01' } }, undefined)).toBeNull();
  });

  it('cuenta, lo que hay que montar a mano y lo que no quiere por comida', () => {
    const r = resumenParaElCoach({
      recipeIds: ['a', 'b'],
      arranque: {
        si: ['a', 'b', 'c'], no: ['d'], hechoEn: '2026-12-10', repasoEn: '2026-12-10',
        cambios: { c: ['Fresa'] }, motivos: ['elaboradas', 'lomismo'],
        comeSiempre: { '1': ' Tostadas con aceite y café ', '5': '' },
        porComida: { '5': { noAlimentos: ['Lenteja'], noTipos: ['ensalada'] }, '3': {} },
      },
    }, { legumbre: 'objetivo', carne: 'no' }, id => (id === 'ensalada' ? 'Ensaladas' : id))!;
    expect(r.cuenta).toBe('3 le valen · 1 no · 2 de siempre · 1 con cambios');
    expect(r.aMano).toEqual([{ comida: 'Desayuno', texto: 'Tostadas con aceite y café' }]);
    expect(r.motivos).toEqual(['Son muy elaboradas', 'En esta comida siempre como lo mismo']);
    expect(r.porComida).toEqual(['Cena: sin lenteja, ensaladas']);
    expect(r.recomendaciones.si).toHaveLength(1);
    expect(r.recomendaciones.no).toEqual(['Menos carne']);
  });
});
