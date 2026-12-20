import type { OnboardingData, OnboardingTemplateQuestion } from '../../types';
import { athleteConditions, restrictionLabel } from '../../utils/dietaryRestrictions';
import { dishTypeLabel } from '../../utils/dishTypes';
import {
  ALCANCE_LABELS, LIFESTYLE_AREA_LABELS, DIET_LABELS, EXP_LABELS,
  PROGRESS_FREQ_LABELS, TECHNIQUE_LABELS, GOAL_MAIN_LABELS, GOAL_BODY_CORTO,
} from '../../utils/etiquetasDelAlta';

/* ═══════════════════════════════════════════════════════════════════════════
   Resumen del alta para Atleta › Ficha (rediseño del 03-12-2026, Dani eligió
   la versión «Panel»).

   Qué es «lo que quiere», qué es «ojo con», qué es contexto y qué va a «sus
   respuestas» se decide aquí, una sola vez; FichaDelAtleta solo lo pinta.
   Fuera de la ficha a propósito: macros y kcal (viven en Dietas), y «cómo nos
   conoció» (es del CRM).
   ═══════════════════════════════════════════════════════════════════════════ */

export interface Cita { etiqueta: string; texto: string }
export interface Dato { etiqueta: string; valor: string }
export interface Aviso { icono: string; texto: string; grave?: boolean }
export type Tema = 'entreno' | 'comida' | 'vida' | 'otras';
export interface Respuesta { etiqueta: string; valor: string; aviso?: boolean }

export interface ResumenAlta {
  nombre: string;
  titular: string;           // «34 años · Hombre · 1,78 m · 86 kg»
  objetivo: string | null;   // la opción cerrada, si la hay
  cortoPlazo: string | null;
  largoPlazo: string | null;
  citas: Cita[];             // en sus palabras
  alcance: { texto: string; aviso: boolean } | null;
  areas: string[];
  avisos: Aviso[];
  contexto: Dato[];
  respuestas: Record<Tema, Respuesta[]>;
}

export const TEMA_LABELS: Record<Tema, { label: string; icon: string }> = {
  entreno: { label: 'Entreno', icon: 'fitness_center' },
  comida: { label: 'Comida', icon: 'restaurant' },
  vida: { label: 'Descanso y vida', icon: 'bedtime' },
  otras: { label: 'Otras', icon: 'help' },
};

function edad(birthDate: string): number {
  const dob = new Date(birthDate);
  const now = new Date();
  let a = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) a--;
  return Math.max(0, a);
}

const coma = (n: number) => String(n).replace('.', ',');

const SECCION_A_TEMA: Record<string, Tema> = { entrenamiento: 'entreno', nutricion: 'comida', descanso: 'vida' };

export function resumirAlta(d: OnboardingData, nombre: string, plantilla: OnboardingTemplateQuestion[] = []): ResumenAlta {
  const titular = [
    d.birthDate && `${edad(d.birthDate)} años`,
    d.sex && (d.sex === 'male' ? 'Hombre' : 'Mujer'),
    d.heightCm && `${coma(d.heightCm / 100)} m`,
    d.weightKg && `${coma(d.weightKg)} kg al empezar`,
  ].filter(Boolean).join(' · ');

  const citas: Cita[] = [];
  if (d.goalTimelineMotivation) citas.push({ etiqueta: 'Para cuándo y por qué', texto: d.goalTimelineMotivation });
  if (d.goalFreeText) citas.push({ etiqueta: 'Cómo se ve al conseguirlo', texto: d.goalFreeText });
  if (d.coachExpectations) citas.push({ etiqueta: 'Qué espera de ti', texto: d.coachExpectations });

  /* Avisos: lo que si se te pasa le hace daño o te hace perderle. */
  const avisos: Aviso[] = [];
  if (d.hasCurrentInjury) {
    avisos.push({
      icono: 'personal_injury', grave: true,
      texto: `Lesión en ${d.currentInjuryLocation || '—'} (${d.currentInjuryIntensity ?? '—'}/10)${d.currentInjuryMovements ? ` · le duele: ${d.currentInjuryMovements}` : ''}`,
    });
  }
  if (d.hadPastInjuries && d.pastInjuriesDetail) avisos.push({ icono: 'history', texto: `Lesiones antiguas: ${d.pastInjuriesDetail}` });
  const condiciones = athleteConditions(d);
  if (condiciones.length) avisos.push({ icono: 'medical_information', grave: true, texto: `Condiciones: ${condiciones.map(restrictionLabel).join(', ')}` });
  if (d.allergies?.length) avisos.push({ icono: 'warning', grave: true, texto: `Alergias: ${d.allergies.join(', ')}` });
  if (d.takesMedication) avisos.push({ icono: 'medical_information', texto: `Medicación: ${d.medicationDetail || '—'}` });
  if (d.recentSurgery) avisos.push({ icono: 'medical_information', texto: `Cirugía reciente: ${d.recentSurgeryDetail || '—'}` });
  if (d.foodRelationshipGood === false) avisos.push({ icono: 'restaurant', texto: `Mala relación con la comida${d.foodRelationshipReason ? `: ${d.foodRelationshipReason}` : ''}` });
  if (d.sleepMedication) avisos.push({ icono: 'bedtime', texto: `Toma algo para dormir${d.sleepMedicationDetail ? `: ${d.sleepMedicationDetail}` : ''}` });

  const contexto: Dato[] = [
    d.experienceLevel && { etiqueta: 'Nivel', valor: EXP_LABELS[d.experienceLevel] },
    d.availableDaysPerWeek && { etiqueta: 'Puede entrenar', valor: `${d.availableDaysPerWeek} días/sem` },
    d.sessionMaxMinutes && { etiqueta: 'Por sesión', valor: `${d.sessionMaxMinutes} min` },
    d.occupation && { etiqueta: 'Trabajo', valor: d.occupation },
    d.sittingHoursPerDay && { etiqueta: 'Sentado', valor: `${d.sittingHoursPerDay} h/día` },
    d.dietType && { etiqueta: 'Come', valor: DIET_LABELS[d.dietType] },
    (d.mealCount || d.meals?.length) && {
      etiqueta: 'Comidas',
      valor: `${d.mealCount ?? d.meals!.length}${d.meals?.some(m => m.needsTupper) ? ` · ${d.meals!.filter(m => m.needsTupper).length} en táper` : ''}`,
    },
    d.cookingMaxTime && { etiqueta: 'Para cocinar', valor: `${d.cookingMaxTime} min máx.` },
    d.currentMotivation && { etiqueta: 'Motivación', valor: `${d.currentMotivation}/10` },
    d.bodyFatPct && { etiqueta: 'Grasa', valor: `${coma(d.bodyFatPct)} %` },
    d.musclePct && { etiqueta: 'Músculo', valor: `${coma(d.musclePct)} %` },
  ].filter(Boolean) as Dato[];

  const r = (etiqueta: string, valor: unknown, aviso = false): Respuesta | null =>
    valor === undefined || valor === null || valor === '' || (Array.isArray(valor) && valor.length === 0)
      ? null
      : { etiqueta, valor: Array.isArray(valor) ? valor.join(', ') : String(valor), aviso };

  const entreno = [
    r('Nivel', d.experienceLevel && EXP_LABELS[d.experienceLevel]),
    r('Días y tiempo', d.availableDaysPerWeek && `${d.availableDaysPerWeek} días · ${d.sessionMaxMinutes ?? '—'} min`),
    r('Progresa', d.progressFrequency && PROGRESS_FREQ_LABELS[d.progressFrequency]),
    r('Técnica', d.techniqueLevel && TECHNIQUE_LABELS[d.techniqueLevel]),
    r('Total 1RM', d.oneRepMaxTotal && `${d.oneRepMaxTotal} kg`),
    r('Quiere mejorar', d.muscleGroupsToImprove),
    r('Le gustan', d.favoriteExercises),
    r('No quiere', d.hatedExercises),
    r('Material', d.equipment),
  ].filter(Boolean) as Respuesta[];

  const comida = [
    r('Dieta', d.dietType && `${DIET_LABELS[d.dietType]}${d.dietSince ? ` desde ${d.dietSince}` : ''}`),
    r('Más hambre', d.appetitePeakTime),
    r('Le gusta', d.likedFoods),
    r('No quiere ver', d.dislikedFoods, true),
    r('Más platos de', d.preferredDishTypes?.map(dishTypeLabel)),
    r('Evitar platos de', d.excludedDishTypes?.map(dishTypeLabel)),
    r('Tendencia de peso', d.weightTendency),
    r('Historial de sobrepeso', d.hadOverweightHistory ? 'Sí' : undefined),
    r('Come deprisa', d.eatsTooFast ? 'Sí' : undefined),
    r('Variedad del menú', d.menuVariety && `${d.menuVariety}/5`),
    r('Cocina', [d.batchCookingPreferred && 'de golpe (batch)', d.quiereRapidas && 'recetas rápidas'].filter(Boolean).join(' · ') || undefined),
    r('Suplementos', d.supplements?.map(s => `${s.name} (${s.dose}, ${s.frequency})`)),
  ].filter(Boolean) as Respuesta[];

  const vida = [
    r('Trabajo', d.occupation),
    r('Horas sentado', d.sittingHoursPerDay && `${d.sittingHoursPerDay} h/día`),
    r('Activo en descanso', d.restDayActive ? (d.restDayActiveDetail || 'Sí') : undefined),
    r('Estrés', d.stressReason),
    r('Duerme mal por', d.sleepDeficitCauses),
    r('Antes de dormir', d.sleepRoutineOrScreen && (d.sleepRoutineOrScreen === 'rutina' ? 'Rutina' : 'Pantalla')),
    r('Tabaco / alcohol', d.smokesAlcoholSubstances),
    r('Sol', d.sunExposureWeekly),
    r('Medidas', [d.neckCm && `cuello ${d.neckCm}`, d.waistCm && `cintura ${d.waistCm}`, d.hipCm && `cadera ${d.hipCm}`].filter(Boolean).join(' · ') || undefined),
  ].filter(Boolean) as Respuesta[];

  /* Preguntas propias de la plantilla del coach: a su tema si lo tienen. */
  const otras: Respuesta[] = [];
  for (const q of plantilla) {
    const v = d.extraAnswers?.[q.id];
    if (v === undefined || v === '' || v === 0) continue;
    const valor = q.type === 'scale' ? `${v} / ${q.scaleMax ?? 10}` : `${v}${q.unit ? ` ${q.unit}` : ''}`;
    const tema = SECCION_A_TEMA[q.section];
    (tema === 'entreno' ? entreno : tema === 'comida' ? comida : tema === 'vida' ? vida : otras).push({ etiqueta: q.label, valor });
  }

  return {
    nombre,
    titular,
    objetivo: d.goalMain
      ? GOAL_MAIN_LABELS[d.goalMain] ?? d.goalMain
      : d.goalBody ? GOAL_BODY_CORTO[d.goalBody] ?? null : null,
    cortoPlazo: d.goalShortTerm ?? null,
    largoPlazo: d.goalLongTerm ?? null,
    citas,
    alcance: d.lifestyleScope
      ? { texto: ALCANCE_LABELS[d.lifestyleScope] ?? d.lifestyleScope, aviso: d.lifestyleScope === 'solo_fisico' }
      : null,
    areas: (d.lifestyleAreas ?? []).map(a => LIFESTYLE_AREA_LABELS[a] ?? a),
    avisos,
    contexto,
    respuestas: { entreno, comida, vida, otras },
  };
}
