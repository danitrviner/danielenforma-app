import { describe, it, expect } from 'vitest';
import type { Diet, DietCompletionLog, DietItem, Recipe } from '../../types';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { agruparApuntes, apuntesDelDia, buscarEnDiario, coincide, diasDelResumen, diasValidos, getRecetasAtleta, paginar, resumenDiario, resumirReceta } from './comida';
import { executeTool } from './despachador';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek';

/* Recetas propias del atleta y búsqueda en su diario. Los datos calcan la
   forma real de Firestore (08-12-2026): una receta del banco con `ingredients`
   por intercambios, y días con `meals` congeladas y `doneItemIds`. */

const TOSTADAS: Recipe = {
  id: 'r1', ownerId: 'uid-ana', name: 'Tostadas con frambuesa', categories: [], extras: [], steps: [],
  ingredients: [
    { foodLabel: '40g pan (de molde, tostado, con o sin semillas...)', category: 'HC', mode: 'OMNIVORO', quantity: 2.5 },
    { foodLabel: '40g mermelada (la que sea)', category: 'HC', mode: 'OMNIVORO', quantity: 1 },
  ],
  exchanges: { HC: 3.5, PROT: 0, GRASA: 0 }, kcal: 350,
};
const HAMBURGUESA: Recipe = {
  id: 'r2', ownerId: 'uid-ana', name: 'Hamburguesa de pollo', categories: [], extras: [], steps: [], ingredients: [],
  ingredientsText: [{ name: 'Pechuga de pollo picada', quantity: 150 }, { name: 'Pan de hamburguesa', quantity: 60 }],
  macros: { prot: 40, carb: 30, fat: 8 }, kcal: 352,
};

const linea = (foodLabel: string, extra: Partial<DietItem> = {}): DietItem => ({ category: 'HC', foodLabel, quantity: 1, ...extra });
const hoy = hoyIsoLocal();
const dia = (date: string, items: DietItem[], hechos: number[]): DietCompletionLog => ({
  id: `ana@x.com_${date}`, athleteId: 'ana@x.com', date, dietId: 'd1',
  meals: [{ id: 'm1', name: 'Desayuno', items }],
  doneItemIds: hechos.map(j => `m1_${j}`),
});

const LOGS: DietCompletionLog[] = [
  dia(addDays(hoy, -10), [linea('40g pan (de molde)', { quantity: 2 }), linea('Yogur', { marca: 'Hacendado', gramos: 125, nutrientes: { kcal: 90, p: 12, hc: 5, g: 2 } })], [0, 1]),
  dia(addDays(hoy, -3), [
    linea('40g pan (de molde)', { quantity: 2.5, receta: { id: 'r1', nombre: 'Tostadas con frambuesa' } }),
    linea('40g Mermelada Frambuesa Maribel', { receta: { id: 'r1', nombre: 'Tostadas con frambuesa' }, gramos: 40, nutrientes: { kcal: 96, p: 0, hc: 23, g: 0 } }),
  ], [0, 1]),
  dia(addDays(hoy, -1), [linea('40g pan (de molde)', { quantity: 1 })], []),
];

const fuente = (logs = LOGS) => ({
  getUserProfileByEmail: async (email: string) => (email === 'ana@x.com' ? { userId: 'uid-ana', email, displayName: 'Ana Ruiz', role: 'client' } : null),
  getAllUserProfiles: async () => [{ userId: 'uid-ana', email: 'ana@x.com', displayName: 'Ana Ruiz', role: 'client' }],
  getOnboarding: async () => null,
  getRecetasDeAtleta: async (uid: string) => (uid === 'uid-ana' ? [TOSTADAS, HAMBURGUESA] : []),
  getDietCompletionLogsForAthlete: async (_e: string, desde?: string) => logs.filter(l => !desde || l.date >= desde),
  getDietsForAthlete: async () => [] as Diet[],
  isLocalBypassActive: () => false,
  coachActual: () => ({ uid: 'coach', email: 'c@x.com' }),
}) as unknown as FuenteDeDatos;

describe('coincide', () => {
  it('ignora tildes y mayúsculas y exige todas las palabras', () => {
    expect(coincide('Mermelada Frambuésa Maribel', 'frambuesa mermelada')).toBe(true);
    expect(coincide('Mermelada de fresa', 'frambuesa')).toBe(false);
  });
});

describe('resumirReceta', () => {
  it('una receta del banco sale con los gramos de cada ingrediente y sus kcal', () => {
    const r = resumirReceta(TOSTADAS);
    expect(r.ingredientes).toEqual(['100 g Pan', '40 g Mermelada']);
    expect(r.kcal).toBeGreaterThan(0);
    expect(r.hidratos_g).toBeGreaterThan(0);
  });
  it('una receta sin ingredientes pesables usa lo que guardó la app', () => {
    const r = resumirReceta(HAMBURGUESA);
    expect(r).toMatchObject({ kcal: 352, proteina_g: 40, hidratos_g: 30, grasa_g: 8 });
    expect(r.ingredientes).toEqual(['150 g Pechuga de pollo picada', '60 g Pan de hamburguesa']);
  });
});

describe('get_recetas_atleta', () => {
  it('lista las recetas del UID del atleta y filtra por nombre o ingrediente', async () => {
    usarFuenteDeDatos(fuente());
    const todas = JSON.parse(await getRecetasAtleta('ana@x.com'));
    expect(todas.total).toBe(2);
    expect(todas.recetas.map((r: { nombre: string }) => r.nombre)).toEqual(['Hamburguesa de pollo', 'Tostadas con frambuesa']);
    const una = JSON.parse(await getRecetasAtleta('ana@x.com', 'mermelada'));
    expect(una.coinciden).toBe(1);
    expect(una.recetas[0].nombre).toBe('Tostadas con frambuesa');
  });
  it('dice que no existe el cliente en vez de devolver una lista vacía', async () => {
    usarFuenteDeDatos(fuente());
    expect(JSON.parse(await getRecetasAtleta('nadie@x.com')).error).toContain('No existe');
  });
});

describe('apuntesDelDia y agruparApuntes', () => {
  it('un plato de receta sale una vez con su nombre y sus kcal sumadas, y cada ingrediente aparte', () => {
    const a = apuntesDelDia(LOGS[1], [], () => undefined);
    const plato = a.find(x => x.nombre === 'Tostadas con frambuesa')!;
    expect(plato.gramos).toBe(140);
    expect(plato.comido).toBe(true);
    expect(a.some(x => x.nombre.startsWith('Mermelada Frambuesa Maribel · en '))).toBe(true);
  });
  it('cada entrada lleva sus gramos de proteína, hidratos y grasa, y el plato desglosa sus ingredientes', () => {
    const [yogur] = apuntesDelDia(LOGS[0], [], () => undefined).filter(x => x.nombre.startsWith('Yogur'));
    expect(yogur).toMatchObject({ kcal: 90, p: 12, hc: 5, g: 2, gramos: 125 });
    expect(yogur.aprox).toBeUndefined();
    const plato = apuntesDelDia(LOGS[1], [], () => undefined).find(x => x.nombre === 'Tostadas con frambuesa')!;
    expect(plato.ingredientes).toHaveLength(2);
    expect(plato.ingredientes![1]).toMatchObject({ nombre: 'Mermelada Frambuesa Maribel', gramos: 40, kcal: 96, hc: 23 });
    // El pan no trae etiqueta: sale por raciones del banco, y se dice.
    expect(plato.ingredientes![0].aprox).toBe(true);
    expect(plato.hc).toBeCloseTo(plato.ingredientes![0].hc! + 23);
  });
  it('un producto sin macros declarados da null, no cero, y marca el plato como incompleto', () => {
    const log = dia(hoy, [linea('Barrita rara', { gramos: 30, nutrientes: null }), linea('Salsa', { gramos: 10, nutrientes: null, receta: { id: 'r9', nombre: 'Plato' } }), linea('Arroz', { gramos: 100, nutrientes: { kcal: 130, p: 3, hc: 28, g: 0 }, receta: { id: 'r9', nombre: 'Plato' } })], [0, 1, 2]);
    const a = apuntesDelDia(log, [], () => undefined);
    expect(a[0]).toMatchObject({ nombre: 'Barrita rara', kcal: null, p: null, hc: null, g: null });
    const plato = a.find(x => x.nombre === 'Plato')!;
    expect(plato).toMatchObject({ kcal: 130, hc: 28, incompleto: true });
  });
  it('lo que no se marcó no cuenta como vez', () => {
    const g = agruparApuntes(LOGS.flatMap(l => apuntesDelDia(l, [], () => undefined))).find(x => x.alimento === 'Pan')!;
    expect(g.veces).toBe(1);
    expect(g.sinMarcar).toBe(1);
  });
  it('una receta del recetario apuntada entera (una línea por categoría) es un solo plato', () => {
    const log = dia(hoy, [linea('Papilla de cereales', { originRecipeId: 'imp1', quantity: 3 }), linea('Papilla de cereales', { originRecipeId: 'imp1', category: 'PROT', quantity: 1 })], [0, 1]);
    const a = apuntesDelDia(log, [], () => undefined);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ nombre: 'Papilla de cereales', comido: true });
    expect(a[0].kcal).toBeGreaterThan(300);
  });
  it('la segunda línea de un mismo producto no se cuenta dos veces', () => {
    const log = dia(hoy, [linea('Yogur proteico', { lineaId: 'x', gramos: 150, nutrientes: { kcal: 100, p: 15, hc: 6, g: 1 } }), linea('Yogur proteico', { lineaId: 'x', category: 'GRASA', quantity: 0.25 })], [0, 1]);
    expect(apuntesDelDia(log, [], () => undefined)).toHaveLength(1);
  });
});

describe('buscar_en_diario', () => {
  it('encuentra un alimento y devuelve cada vez con fecha, gramos, kcal y macros', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com', { texto: 'frambuesa' }));
    expect(r.encontrado).toBe(true);
    expect(r.ventana.dias).toBe(90);
    const plato = r.alimentos.find((x: { alimento: string }) => x.alimento === 'Tostadas con frambuesa');
    expect(plato).toMatchObject({ veces: 1, ultima: addDays(hoy, -3) });
    const entrada = r.entradas.find((x: { alimento: string }) => x.alimento === 'Tostadas con frambuesa');
    expect(entrada).toMatchObject({ fecha: addDays(hoy, -3), comida: 'Desayuno', gramos: 140 });
    expect(entrada.ingredientes).toHaveLength(2);
    for (const k of ['kcal', 'p', 'hc', 'g']) expect(typeof entrada[k]).toBe('number');
  });
  it('si no lo ha registrado nunca lo dice', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com', { texto: 'hamburguesa', dias: 30 }));
    expect(r.encontrado).toBe(false);
    expect(r.alimentos).toEqual([]);
    expect(r.entradas).toEqual([]);
  });
  it('sin texto devuelve lo que más registra, sin repetir los ingredientes de los platos', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com'));
    expect(r.masRegistrados).toBe(true);
    expect(r.alimentos.every((x: { alimento: string }) => !x.alimento.includes(' · en '))).toBe(true);
    expect(r.ventana.diasConRegistro).toBe(2);
  });
  it('con fecha devuelve el día entero y su total cuadra con P·4 + HC·4 + G·9', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com', { fecha: addDays(hoy, -10) }));
    expect(r.registrado).toBe(true);
    expect(r.comidas[0].comida).toBe('Desayuno');
    expect(r.comidas[0].entradas).toHaveLength(2);
    const { kcal, p, hc, g } = r.total;
    expect(Math.abs(p * 4 + hc * 4 + g * 9 - kcal)).toBeLessThanOrEqual(kcal * 0.05);
    expect(JSON.parse(await buscarEnDiario('ana@x.com', { fecha: '2020-01-01' })).registrado).toBe(false);
    expect(JSON.parse(await buscarEnDiario('ana@x.com', { fecha: 'ayer' })).error).toContain('YYYY-MM-DD');
  });
  it('no corta: pagina', async () => {
    const muchos = Array.from({ length: 95 }, (_, i) => dia(addDays(hoy, -i), [linea('40g pan (de molde)')], [0]));
    usarFuenteDeDatos(fuente(muchos));
    const p1 = JSON.parse(await buscarEnDiario('ana@x.com', { texto: 'pan', dias: 365 }));
    expect(p1).toMatchObject({ entradasTotales: 95, pagina: 1, paginas: 3 });
    expect(p1.entradas).toHaveLength(40);
    const p3 = JSON.parse(await buscarEnDiario('ana@x.com', { texto: 'pan', dias: 365, pagina: 3 }));
    expect(p3.entradas).toHaveLength(15);
    expect(p3.siguiente).toBeUndefined();
    expect(paginar([1, 2, 3], 99, 2)).toEqual({ trozo: [3], pagina: 2, paginas: 2 });
  });
  it('acota la ventana', () => {
    expect(diasValidos(undefined)).toBe(90);
    expect(diasValidos(9999)).toBe(365);
    expect(diasValidos(-3)).toBe(90);
  });
});

describe('resumen_diario', () => {
  const OBJ = { kcal: 2000, p: 150, hc: 200, g: 67 };
  const logs = [
    { ...dia(addDays(hoy, -2), [linea('A', { gramos: 100, nutrientes: { kcal: 1950, p: 140, hc: 200, g: 65 } })], [0]), objetivo: OBJ },
    { ...dia(addDays(hoy, -1), [linea('B', { gramos: 100, nutrientes: { kcal: 1000, p: 80, hc: 100, g: 31 } }), linea('C', { gramos: 5, nutrientes: null })], [0, 1]), objetivo: OBJ },
    { ...dia(hoy, [linea('D', { gramos: 100, nutrientes: { kcal: 500, p: 10, hc: 10, g: 10 } })], []), objetivo: OBJ },
  ];
  it('suma lo marcado de cada día y deja fuera los días sin nada comido', () => {
    const d = diasDelResumen(logs, []);
    expect(d.map(x => x.fecha)).toEqual([addDays(hoy, -2), addDays(hoy, -1)]);
    expect(d[1]).toMatchObject({ comido: { kcal: 1000, p: 80 }, sinDatos: 1 });
  });
  it('da totales por día, media, días en objetivo y días sin registro', async () => {
    usarFuenteDeDatos(fuente(logs));
    const r = JSON.parse(await resumenDiario('ana@x.com', addDays(hoy, -3), hoy));
    expect(r.diasConRegistro).toBe(2);
    expect(r.diasSinRegistro).toEqual([addDays(hoy, -3), hoy]);
    expect(r.media).toMatchObject({ kcal: 1475, p: 110 });
    expect(r.mediaObjetivo).toMatchObject(OBJ);
    expect(r.diasEnObjetivo).toContain('1 de 2');
    expect(r.porDia[0]).toMatchObject({ fecha: addDays(hoy, -2), kcal: 1950, p: 140, hc: 200, g: 65, pct: 98 });
    expect(r.sinDatos).toContain('1 entrada');
  });
  it('por defecto mira 14 días y rechaza rangos imposibles', async () => {
    usarFuenteDeDatos(fuente(logs));
    expect(JSON.parse(await resumenDiario('ana@x.com', undefined, undefined)).rango.dias).toBe(14);
    expect(JSON.parse(await resumenDiario('ana@x.com', hoy, addDays(hoy, -1))).error).toContain('posterior');
    expect(JSON.parse(await resumenDiario('ana@x.com', addDays(hoy, -200), hoy)).error).toContain('máximo');
  });
});

describe('consentimiento', () => {
  it('las tres tools pasan por la puerta del despachador: sin consentimiento no leen', async () => {
    let leidas = 0;
    usarFuenteDeDatos({ ...fuente(), getRecetasDeAtleta: async () => { leidas++; return []; }, getDietCompletionLogsForAthlete: async () => { leidas++; return []; } } as unknown as FuenteDeDatos);
    const a = await executeTool('get_recetas_atleta', { athlete_email: 'ana@x.com' }, 'chat');
    const b = await executeTool('buscar_en_diario', { athlete_email: 'ana@x.com', texto: 'pan' }, 'chat');
    const c = await executeTool('resumen_diario', { athlete_email: 'ana@x.com' }, 'chat');
    expect(leidas).toBe(0);
    expect(c.content).not.toContain('porDia');
    expect(a.isError).toBe(false);
    expect(a.content).not.toContain('recetas');
    expect(b.content).not.toContain('alimentos');
  });
});
