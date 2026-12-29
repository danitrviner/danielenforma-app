import React, { useMemo, useState } from 'react';
import type { OnboardingData } from '../../types';
import { SegmentedControl } from '../ui';
import { resumirAlta } from './resumenDelAlta';
import FichaDelAtleta from './FichaDelAtleta';

/* Banco de pruebas de Atleta › Ficha (ruta /dev/ficha-atleta, solo en
   desarrollo). Dos atletas inventados, en memoria: uno con el alta nueva
   (objetivo, 3 meses y 1 año) y otro antiguo, sin esas respuestas ni avisos. */

const CARLOS: OnboardingData = {
  athleteId: 'carlos@ejemplo.com',
  sex: 'male', birthDate: '1992-03-14', weightKg: 86.4, heightCm: 178,
  occupation: 'Comercial, conduce 3-4 h al día', referralSource: 'Instagram',
  goalMain: 'perder_grasa',
  goalShortTerm: 'Bajar 6-7 kg y que me quede bien el traje de la boda. Y no dejarlo a las tres semanas como siempre.',
  goalLongTerm: 'Tener el abdomen marcado en verano y no tener que estar a dieta para mantenerme.',
  goalTimelineMotivation: 'Me caso en abril. Además llevo dos años diciendo que empiezo el lunes.',
  goalFreeText: 'Me veo poniéndome una camiseta ajustada sin taparme la barriga con el brazo en las fotos.',
  coachExpectations: 'Que me apriete cuando falle y que me explique por qué hago las cosas. Con otros entrenadores me mandaban un PDF y ya.',
  hasCurrentInjury: true, currentInjuryLocation: 'hombro derecho', currentInjuryIntensity: 4, currentInjuryMovements: 'press por encima de la cabeza',
  hadPastInjuries: true, pastInjuriesDetail: 'Esguince de tobillo jugando al pádel (2023)',
  takesMedication: false, recentSurgery: false,
  smokesAlcoholSubstances: 'Cervezas el finde (4-6)', sunExposureWeekly: 'Poco, casi todo el día en el coche',
  dietType: 'omnivoro', targetCalories: 2200,
  macroSplit: { hc: 40, prot: 30, grasa: 30 }, macroGrams: { hc: 220, prot: 165, grasa: 73 },
  appetitePeakTime: 'Por la noche, al llegar a casa', hadOverweightHistory: true, foodRelationshipGood: false,
  foodRelationshipReason: 'Picoteo cuando estoy estresado', eatsTooFast: true,
  supplements: [{ name: 'Creatina', dose: '5 g', frequency: 'diaria' }],
  weightTendency: 'Engordo fácil, sobre todo en la barriga',
  neckCm: 40, waistCm: 98, hipCm: 104,
  likedFoods: ['pollo', 'arroz', 'huevos', 'plátano'], dislikedFoods: ['brócoli', 'pescado azul', 'garbanzos'],
  allergies: [],
  mealCount: 4,
  meals: [
    { intakeType: 'desayuno', name: 'Desayuno' }, { intakeType: 'comida', name: 'Comida', needsTupper: true },
    { intakeType: 'merienda', name: 'Merienda', needsTupper: true }, { intakeType: 'cena', name: 'Cena' },
  ] as unknown as OnboardingData['meals'],
  cookingMaxTime: 20, menuVariety: 2, batchCookingPreferred: true, quiereRapidas: true,
  equipment: ['Gimnasio completo'], favoriteExercises: ['press banca', 'remo'], hatedExercises: ['zancadas', 'burpees'],
  experienceLevel: 'intermedio', injuries: 'Hombro derecho',
  progressFrequency: 'cada_varias_semanas', techniqueLevel: 'regular', currentMotivation: 8,
  muscleGroupsToImprove: 'Pecho y espalda', availableDaysPerWeek: 4, sessionMaxMinutes: 60,
  lifestyleScope: 'abierto', lifestyleAreas: ['alcohol', 'sueno', 'mas_pasos'],
  sittingHoursPerDay: 9, stressReason: 'Objetivos de ventas a final de mes',
  sleepDeficitCauses: ['Le cuesta dormirse', 'Pensamientos'], sleepRoutineOrScreen: 'pantalla', sleepMedication: false,
  completedAt: '2026-11-28T10:00:00.000Z',
};

/** Alta anterior al 03-12: sin objetivo cerrado ni plazos, sin avisos. */
const LUCIA: OnboardingData = {
  athleteId: 'lucia@ejemplo.com',
  sex: 'female', birthDate: '1988-07-02', weightKg: 63, heightCm: 165,
  goalBody: 'aumentar_musculo',
  goalFreeText: 'Verme fuerte y con energía para jugar con mis hijos.',
  dietType: 'vegetariano', targetCalories: 2000,
  macroSplit: { hc: 45, prot: 25, grasa: 30 }, macroGrams: { hc: 225, prot: 125, grasa: 67 },
  likedFoods: [], dislikedFoods: [], allergies: [],
  equipment: ['Mancuernas en casa'], favoriteExercises: [], hatedExercises: [],
  experienceLevel: 'principiante', injuries: '',
  completedAt: '2026-09-10T10:00:00.000Z',
};

const ATLETAS = [
  { value: 'carlos', label: 'Carlos · alta nueva', nombre: 'Carlos', datos: CARLOS },
  { value: 'lucia', label: 'Lucía · alta antigua', nombre: 'Lucía', datos: LUCIA },
];

export default function FichaDevHarness() {
  const [quien, setQuien] = useState('carlos');
  const atleta = ATLETAS.find(a => a.value === quien)!;
  const r = useMemo(() => resumirAlta(atleta.datos, atleta.nombre), [atleta]);
  return (
    <div className="min-h-screen bg-bg px-4 py-6">
      <div className="mx-auto max-w-[920px] space-y-4">
        <h1 className="font-sans text-title-l font-bold text-ink">Atleta › Ficha</h1>
        <SegmentedControl label="Atleta" value={quien} onChange={setQuien} options={ATLETAS} />
        <FichaDelAtleta key={quien} r={r} onEditar={() => {}} />
      </div>
    </div>
  );
}
