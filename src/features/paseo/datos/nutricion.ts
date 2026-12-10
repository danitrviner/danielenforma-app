import type { AthleteDietConfig, Diet, DietCompletionLog, DietItem, DietMeal } from '../../../types';
import { EMAIL, HOY, dia } from './atleta';

/* La comida del atleta de ejemplo: un objetivo de 2.100 kcal con cinco comidas,
   y el día de hoy a medias (desayuno y media mañana apuntados, la comida por
   apuntar), que es como se ve el diario a mediodía. */

export const OBJETIVO = { kcal: 2100, p: 160, hc: 220, g: 64 };
const SIN_INTERCAMBIOS = { HC: 0, PROT: 0, GRASA: 0, MIX_HC: 0, MIX_GRASA: 0 };

const comida = (id: string, name: string, slot: number, items: DietItem[] = []): DietMeal =>
  ({ id, name, slot, items }) as DietMeal;

/** Un alimento apuntado en el diario, con sus gramos y lo que aporta. */
export const apuntado = (
  lineaId: string, foodLabel: string, gramos: number, n: [number, number, number, number],
  category: DietItem['category'] = 'HC', extra: Partial<DietItem> = {},
): DietItem => ({
  category, foodLabel, quantity: 1, lineaId, gramos,
  nutrientes: { kcal: n[0], p: n[1], hc: n[2], g: n[3] },
  origen: { tipo: 'catalogo', id: lineaId },
  ...extra,
}) as DietItem;

const DESAYUNO = [
  apuntado('pz_pan', 'Pan integral', 80, [198, 7, 37, 2]),
  apuntado('pz_jamon', 'Jamón serrano', 40, [96, 12, 0, 5], 'PROT'),
  apuntado('pz_aove', 'Aceite de oliva virgen extra', 10, [90, 0, 0, 10], 'GRASA'),
  apuntado('pz_cafe', 'Café con leche semidesnatada', 200, [92, 6, 10, 3], 'MIX_HC'),
];
const MEDIA_MANANA = [
  apuntado('pz_yogur', 'Yogur griego natural', 150, [146, 14, 6, 7], 'PROT', { marca: 'Hacendado', origen: { tipo: 'off', codigo: '8480000291233' } }),
  apuntado('pz_platano', 'Plátano', 120, [113, 1, 24, 0]),
];

export const DIETA: Diet = {
  id: 'pz_dieta', athleteId: EMAIL, name: 'Definición · 2.100 kcal',
  budget: SIN_INTERCAMBIOS, objetivo: OBJETIVO,
  meals: [
    comida('pz_m_des', 'Desayuno', 1), comida('pz_m_mm', 'Media mañana', 2), comida('pz_m_com', 'Comida', 3),
    comida('pz_m_mer', 'Merienda', 4), comida('pz_m_cen', 'Cena', 5),
  ],
} as Diet;

export const CONFIG_DIETA: AthleteDietConfig = { athleteId: EMAIL, activeDietIds: [DIETA.id] };

const registro = (n: number, comidas: Record<string, DietItem[]>): DietCompletionLog => {
  const meals = DIETA.meals.map(m => ({ ...m, items: comidas[m.id] ?? [] }));
  return {
    id: `${EMAIL}_${dia(n)}`, athleteId: EMAIL, date: dia(n), dietId: DIETA.id, meals,
    doneItemIds: meals.flatMap(m => m.items.map((_, i) => `${m.id}_${i}`)),
    budget: SIN_INTERCAMBIOS, objetivo: OBJETIVO,
  } as DietCompletionLog;
};

/** Hoy, a mediodía: dos comidas apuntadas. */
export const REGISTRO_HOY = registro(0, { pz_m_des: DESAYUNO, pz_m_mm: MEDIA_MANANA });

const COMIDA = [
  apuntado('pz_arroz', 'Arroz blanco cocido', 250, [325, 7, 70, 1]),
  apuntado('pz_pollo', 'Pechuga de pollo', 180, [198, 41, 0, 3], 'PROT'),
  apuntado('pz_aove2', 'Aceite de oliva virgen extra', 10, [90, 0, 0, 10], 'GRASA'),
];
const MERIENDA = [
  apuntado('pz_batido', 'Proteína de suero', 30, [117, 24, 2, 2], 'PROT'),
  apuntado('pz_avena', 'Copos de avena', 50, [187, 7, 30, 4]),
];
const CENA = [
  apuntado('pz_salmon', 'Salmón', 150, [273, 30, 0, 17], 'PROT'),
  apuntado('pz_patata', 'Patata cocida', 300, [231, 6, 51, 0]),
  apuntado('pz_ensalada', 'Ensalada variada', 200, [40, 2, 6, 0]),
];
const DIA_COMPLETO = { pz_m_des: DESAYUNO, pz_m_mm: MEDIA_MANANA, pz_m_com: COMIDA, pz_m_mer: MERIENDA, pz_m_cen: CENA };

/** Los últimos días, completos: de ahí salen «Recientes» y los anillos de la semana. */
export const HISTORIAL: DietCompletionLog[] = [1, 2, 3, 4, 5, 6].map(n => registro(-n, DIA_COMPLETO));

export { HOY };
