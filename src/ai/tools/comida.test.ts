import { describe, it, expect } from 'vitest';
import type { Diet, DietCompletionLog, DietItem, Recipe } from '../../types';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { agruparApuntes, apuntesDelDia, buscarEnDiario, coincide, diasValidos, getRecetasAtleta, resumirReceta } from './comida';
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
  it('lo que no se marcó no cuenta como vez', () => {
    const g = agruparApuntes(LOGS.flatMap(l => apuntesDelDia(l, [], () => undefined))).find(x => x.alimento === 'Pan')!;
    expect(g.veces).toBe(1);
    expect(g.sinMarcar).toBe(1);
    expect(g.ultimas[0]).toContain('80 g');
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
  it('encuentra un alimento con fechas, gramos y kcal', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com', 'frambuesa', undefined));
    expect(r.encontrado).toBe(true);
    expect(r.ventana.dias).toBe(90);
    const plato = r.alimentos.find((x: { alimento: string }) => x.alimento === 'Tostadas con frambuesa');
    expect(plato).toMatchObject({ veces: 1, ultima: addDays(hoy, -3) });
    expect(plato.ultimas[0]).toContain('Desayuno');
  });
  it('si no lo ha registrado nunca lo dice', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com', 'hamburguesa', 30));
    expect(r.encontrado).toBe(false);
    expect(r.alimentos).toEqual([]);
  });
  it('sin texto devuelve lo que más registra, sin repetir los ingredientes de los platos', async () => {
    usarFuenteDeDatos(fuente());
    const r = JSON.parse(await buscarEnDiario('ana@x.com', undefined, undefined));
    expect(r.masRegistrados).toBe(true);
    expect(r.alimentos.every((x: { alimento: string }) => !x.alimento.includes(' · en '))).toBe(true);
    expect(r.ventana.diasConRegistro).toBe(2);
  });
  it('acota la ventana', () => {
    expect(diasValidos(undefined)).toBe(90);
    expect(diasValidos(9999)).toBe(365);
    expect(diasValidos(-3)).toBe(90);
  });
});

describe('consentimiento', () => {
  it('las dos tools pasan por la puerta del despachador: sin consentimiento no leen', async () => {
    let leidas = 0;
    usarFuenteDeDatos({ ...fuente(), getRecetasDeAtleta: async () => { leidas++; return []; }, getDietCompletionLogsForAthlete: async () => { leidas++; return []; } } as unknown as FuenteDeDatos);
    const a = await executeTool('get_recetas_atleta', { athlete_email: 'ana@x.com' }, 'chat');
    const b = await executeTool('buscar_en_diario', { athlete_email: 'ana@x.com', texto: 'pan' }, 'chat');
    expect(leidas).toBe(0);
    expect(a.isError).toBe(false);
    expect(a.content).not.toContain('recetas');
    expect(b.content).not.toContain('alimentos');
  });
});
