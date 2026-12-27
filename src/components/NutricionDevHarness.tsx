import React, { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UserProfile, Diet, MealItem, Recipe, DietCompletionLog, AthleteDietConfig } from '../types';
import type { AlimentoCatalogo } from '../utils/catalogoAlimentos';
import type { EntradaIndiceOff } from '../utils/productoOff';
import { reglasDeRecetaKey, accesoGlobalKey } from '../hooks/useReglasDeReceta';
import { macrosConGramos } from '../utils/editarRecetaPropia';
import NutritionScreen from './NutritionScreen';
import RecipesScreen from './RecipesScreen';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas del Diario de nutrición del ATLETA — ruta `/dev/nutricion`,
   solo en desarrollo (podado en producción, ver App.tsx). Mismo motivo que
   `/dev/revision`: este repo no tiene sesión de atleta.

   Todo vive en la caché de react-query, sembrada a mano con `staleTime:
   Infinity`. Las escrituras (guardar el día) fallan sin sesión y no llegan a
   ningún sitio.
   ═══════════════════════════════════════════════════════════════════════════ */

const EMAIL = 'dev.atleta@example.com';
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const haceDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

const PERFIL = { userId: 'dev', email: EMAIL, displayName: 'Marcos Dev', role: 'client' } as UserProfile;

const banco = (id: string, category: MealItem['category'], label: string): MealItem => ({ id, mode: 'OMNIVORO', category, label });
const FOOD_ITEMS: MealItem[] = [
  banco('f1', 'HC', '40g pan (de molde, tostado, con o sin semillas...)'),
  banco('f2', 'HC', '100g garbanzo cocido'),
  banco('f3', 'PROT', '100g carne roja sin grasa (magra)'),
  banco('f4', 'GRASA', '10g (1 cuchara) aceite de oliva virgen extra'),
  banco('f5', 'GRASA', '15g crema de frutos secos (cacahuete, pistacho, almendras...)'),
  banco('f6', 'PROT', '100g pechuga de pollo'),
  { ...banco('f7', 'HC', '30g avena'), mode: 'VEGANO' },
];
const PROPIOS: MealItem[] = [
  { id: 'p1', mode: 'OMNIVORO', category: 'PROT', label: '30g Protein crunchy', personal: true, porCien: { kcal: 461, prot: 49, hc: 24, grasa: 22 }, gramosPorIntercambio: 30 },
];

const DIETA: Diet = {
  id: 'dieta_dev', athleteId: EMAIL, name: 'Definición 2.330 kcal',
  budget: { HC: 13.2, PROT: 3.8, GRASA: 6.4, MIX_HC: 0, MIX_GRASA: 0 },
  meals: [
    { id: 'm_des', name: 'Desayuno', items: [{ category: 'HC', foodLabel: '40g pan (de molde, tostado, con o sin semillas...)', quantity: 1, baseGrams: 40 }, { category: 'GRASA', foodLabel: '10g (1 cuchara) aceite de oliva virgen extra', quantity: 1, baseGrams: 10 }], target: { HC: 3, PROT: 1, GRASA: 1.5, MIX_HC: 0, MIX_GRASA: 0 } },
    { id: 'm_com', name: 'Comida', items: [{ category: 'PROT', foodLabel: '100g carne roja sin grasa (magra)', quantity: 1.5, baseGrams: 100 }, { category: 'HC', foodLabel: '100g garbanzo cocido', quantity: 2, baseGrams: 100 }], target: { HC: 5, PROT: 1.4, GRASA: 2, MIX_HC: 0, MIX_GRASA: 0 } },
    { id: 'm_cen', name: 'Cena', items: [], target: { HC: 4, PROT: 1, GRASA: 2, MIX_HC: 0, MIX_GRASA: 0 } },
    { id: 'm_sna', name: 'Snacks', items: [], target: { HC: 1.2, PROT: 0.4, GRASA: 0.9, MIX_HC: 0, MIX_GRASA: 0 } },
  ],
} as Diet;

const RECETAS: Recipe[] = [
  {
    id: 'r_tostada', ownerId: 'dev', name: 'Tostada con aceite y jamón', categories: [], ingredients: [], extras: [], steps: [], kcal: 267, macros: { carb: 27, prot: 15, fat: 11 },
    stepsText: [{ position: 1, description: 'Tuesta el pan.' }, { position: 2, description: 'Riégalo con el aceite y pon el jamón encima.' }],
    ingredientsText: [{ name: 'Pan integral', quantity: 60 }, { name: 'Aceite de oliva', quantity: 5 }, { name: 'Jamón serrano', quantity: 30 }],
    vinculo: {
      calculadoEn: '2026-10-01',
      ingredientes: [
        { n: 0, alimentoId: 'pan', gramos: 60, min: 30, max: 90, porCien: { kcal: 250, p: 9, hc: 45, g: 3 } },
        { n: 1, alimentoId: 'aceite', gramos: 5, min: 3, max: 10, porCien: { kcal: 900, p: 0, hc: 0, g: 100 } },
        { n: 2, alimentoId: 'jamon', gramos: 30, min: 20, max: 50, porCien: { kcal: 240, p: 31, hc: 0, g: 13 } },
      ],
    },
  },
  { id: 'r_bowl', ownerId: 'dev', name: 'Bowl de pollo y arroz', categories: [], ingredients: [], extras: [], steps: [], exchanges: { HC: 3, PROT: 2, GRASA: 1 }, kcal: 600 },
  {
    id: 'r_arroz', ownerId: 'dev', name: 'Arroz con pechuga de pollo, huevo cocido, espárragos y tomates cherry', categories: ['Comida'], ingredients: [], extras: [], steps: [],
    image: 'https://s3.eu-west-3.amazonaws.com/storage.getindya.com/recipes/images/recipe_dHpbVPOS3dSx2ISKXhL7.jpg',
    kcal: 459, macros: { carb: 47, prot: 37, fat: 15 }, cookingTime: 3, tupper: true, intakeTypes: [3, 5],
    ingredientsText: [
      { name: 'Arroz cocido', quantity: 160 }, { name: 'Pechuga de pollo', quantity: 110 }, { name: 'Huevo crudo', quantity: 60 },
      { name: 'Espárrago triguero', quantity: 80 }, { name: 'Tomates cherry', quantity: 70 }, { name: 'Aceite de oliva', quantity: 5 },
      { name: 'Sal de mesa', quantity: 1 }, { name: 'Pimienta negra', quantity: 1 },
    ],
    stepsText: [
      { position: 1, description: 'Cuece el huevo 10 minutos, enfríalo y pélalo.' },
      { position: 2, description: 'Saltea a fuego fuerte con el aceite:', items: [{ position: 1, description: 'La pechuga en dados' }, { position: 2, description: 'Los espárragos troceados' }] },
      { position: 3, description: 'Añade el arroz y los tomates cherry partidos, y saltea 2 minutos más.' },
      { position: 4, description: 'Salpimienta y sirve con el huevo cocido en cuartos.' },
    ],
  },
  {
    id: 'r_pasta', ownerId: 'dev', name: 'Pasta boloñesa con queso', categories: ['Comida'], ingredients: [], extras: [], steps: [],
    kcal: 780, macros: { carb: 92, prot: 44, fat: 24 }, cookingTime: 4, intakeTypes: [3, 5],
    ingredientsText: [
      { name: 'Pasta', quantity: 110 }, { name: 'Carne picada de ternera', quantity: 150 }, { name: 'Tomate triturado', quantity: 150 },
      { name: 'Queso rallado', quantity: 20 }, { name: 'Aceite de oliva', quantity: 10 },
    ],
    stepsText: [
      { position: 1, description: 'Cuece la pasta en agua con sal el tiempo que marque el paquete.' },
      { position: 2, description: 'Dora la carne con el aceite, añade el tomate y deja reducir 10 minutos.' },
      { position: 3, description: 'Mezcla con la pasta y termina con el queso rallado.' },
    ],
  },
];

/* «Editar receta» (25-11-2026): una receta creada por el atleta, como la de
   Angel. Se edita en `?pantalla=recetas` o desde «···» › Usar receta. */
const CABRA: Recipe = {
  // Como las que guardan hoy los atletas con «Guardar como receta»: alimentos del banco con su cantidad.
  id: 'r_cabra', ownerId: 'dev', name: 'Ensalada de queso de cabra y nueces', categories: [], extras: [], steps: [],
  ingredients: [
    { foodLabel: '30g queso (curado, semicurado, cabra, mozzarella...)', category: 'MIX_GRASA', mode: 'OMNIVORO', quantity: 2.67 },
    { foodLabel: '15g frutos secos sin freír (cualquier fruto seco)', category: 'GRASA', mode: 'OMNIVORO', quantity: 1.33 },
    { foodLabel: '10ml (1 cuchara) aceite (preferible AOVE)', category: 'GRASA', mode: 'OMNIVORO', quantity: 1 },
    { foodLabel: '40g pan (de molde, tostado, con o sin semillas...)', category: 'HC', mode: 'OMNIVORO', quantity: 1.5 },
  ],
};
{
  const m = macrosConGramos(CABRA, {});
  CABRA.kcal = Math.round(m.kcal);
  CABRA.macros = { carb: Math.round(m.hc), prot: Math.round(m.p), fat: Math.round(m.g) };
}
RECETAS.push(CABRA);

const CATALOGO: AlimentoCatalogo[] = [
  { id: 'arroz', nombre: 'Arroz blanco', estado: 'cocido', porCien: { kcal: 130, p: 2.7, hc: 28, g: 0.3, fibra: 0.4 }, fuente: 'BEDCA' },
  { id: 'platano', nombre: 'Plátano', porCien: { kcal: 94, p: 1.2, hc: 20, g: 0.3, fibra: 2.6, azucares: 17 }, unidad: { nombre: 'unidad mediana', gramos: 120 }, fuente: 'BEDCA' },
];
const OFF: EntradaIndiceOff[] = [{ c: '8480000123456', n: 'Saucee', b: 'Action', t: 'saucee action' }];

function dia(n: number, items: DietCompletionLog['meals'][number]['items'], comida = 'm_des'): DietCompletionLog {
  return {
    id: `${EMAIL}_${haceDias(n)}`, athleteId: EMAIL, date: haceDias(n), dietId: DIETA.id,
    meals: [{ id: comida, name: 'Desayuno', items }], doneItemIds: items.map((_, i) => `${comida}_${i}`), budget: DIETA.budget,
  } as DietCompletionLog;
}

function sembrar(qc: QueryClient) {
  const fijo = (key: readonly unknown[], data: unknown) => qc.setQueryData(key, data);
  // `?cerradas=1`: el coach cerró las recetas de la Comida → «Cambiar comida»
  // solo ofrece esas (la pasta, que no se parece en kcal, y el bowl).
  const cerradas = new URLSearchParams(window.location.search).has('cerradas');
  fijo(['dietsForAthlete', EMAIL], [DIETA]);
  fijo(['athleteDietConfig', EMAIL], { athleteId: EMAIL, activeDietIds: [DIETA.id] } as AthleteDietConfig);
  // `?batch=1`: cocina en tandas → Nutrición abre en «Mi semana».
  const batch = new URLSearchParams(window.location.search).has('batch');
  fijo(['athleteNutritionConfig', EMAIL], { athleteId: EMAIL, enabledModes: ['OMNIVORO'], ...(batch ? { batchCookingPreferred: true } : {}) });
  fijo(['nutritionProgram', EMAIL], null);
  fijo(['foodItems'], FOOD_ITEMS);
  fijo(['alimentosPersonales', EMAIL], PROPIOS);
  fijo(['recipes', PERFIL.userId], RECETAS);
  fijo(['recipeFavorites', EMAIL], { athleteId: EMAIL, recipeIds: [] });
  fijo(['onboarding', EMAIL], { allergies: [], dislikedFoods: [], likedFoods: [], meals: [] });
  fijo(reglasDeRecetaKey(EMAIL), {
    athleteId: EMAIL, reglas: [],
    ...(cerradas ? { ingestas: { '1_3': { recetas: { recetas: [{ id: 'r_pasta', nombre: 'Pasta boloñesa con queso' }, { id: 'r_bowl', nombre: 'Bowl de pollo y arroz' }] } } } } : {}),
  });
  fijo(accesoGlobalKey, null);
  fijo(['catalogoAlimentos'], CATALOGO);
  fijo(['offIndice'], OFF);
  fijo(['offProducto', OFF[0].c], { c: OFF[0].c, n: 'Saucee', b: 'Action', k: 298, p: 1.2, h: 12, g: 27, az: 9, sat: 3.1, sal: 1.8, s: 15 });
  for (let n = 0; n <= 8; n++) fijo(['dietCompletionLog', EMAIL, haceDias(-n)], null);
  if (cerradas) {
    fijo(['dietCompletionLog', EMAIL, haceDias(0)], {
      id: `${EMAIL}_${haceDias(0)}`, athleteId: EMAIL, date: haceDias(0), dietId: DIETA.id, budget: DIETA.budget, doneItemIds: [],
      meals: [
        { id: 'd_des', name: 'Desayuno', slot: 1, items: [] },
        { id: 'd_com', name: 'Comida', slot: 3, items: [{ category: 'HC', foodLabel: 'Arroz con pechuga de pollo', quantity: 1, originRecipeId: 'r_arroz', nutrientes: { kcal: 459, p: 37, hc: 47, g: 15 } }] },
        { id: 'd_cen', name: 'Cena', slot: 5, items: [] },
      ],
    } as DietCompletionLog);
  }
  const desde = haceDias(30);
  const historial = [
    dia(1, [{ category: 'GRASA', foodLabel: '15g crema de frutos secos (cacahuete, pistacho, almendras...)', quantity: 1, baseGrams: 15, origen: { tipo: 'catalogo', id: 'f5' } }]),
    dia(2, [{ category: 'HC', foodLabel: '100g garbanzo cocido', quantity: 1, baseGrams: 100, origen: { tipo: 'catalogo', id: 'f2' } }, { category: 'GRASA', foodLabel: 'Saucee', quantity: 1, lineaId: 's1', gramos: 100, marca: 'Action', nutrientes: { kcal: 298, p: 1.2, hc: 12, g: 27 }, origen: { tipo: 'off', codigo: OFF[0].c } }]),
    dia(3, [{ category: 'HC', foodLabel: '40g pan (de molde, tostado, con o sin semillas...)', quantity: 1, baseGrams: 40, origen: { tipo: 'catalogo', id: 'f1' } }]),
  ];
  fijo(['dietCompletionLogs', EMAIL, 'desde', desde], historial);
  for (const log of historial) fijo(['dietCompletionLog', EMAIL, log.date], log);
}

export default function NutricionDevHarness() {
  const qc = useMemo(() => {
    const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    sembrar(c);
    return c;
  }, []);
  // `?pantalla=recetas`: la pestaña Recetas del atleta (para «Editar» una receta suya).
  const recetas = new URLSearchParams(window.location.search).get('pantalla') === 'recetas';
  return (
    <QueryClientProvider client={qc}>
      <div className="mx-auto min-h-screen max-w-xl space-y-4 bg-bg px-4 py-4 text-ink">
        {recetas ? <RecipesScreen profile={PERFIL} /> : <NutritionScreen profile={PERFIL} />}
      </div>
    </QueryClientProvider>
  );
}
