import React, { useState, useMemo } from 'react';
import {
  OnboardingData, OnboardingMeal, DietType, ExperienceLevel,
  ActivityLevel, GoalBody, GoalCapacity, GoalMain, SupplementEntry,
  ProgressFrequency, TechniqueLevel, SleepRoutineOrScreen,
  OnboardingSection, OnboardingTemplateQuestion,
} from '../types';
import { CONTEOS_COMIDAS, ConteoComidas } from '../utils/menuEngine';
import { saveOnboarding, updateOnboarding, getAthleteNutritionConfig, saveAthleteNutritionConfig } from '../dbService';
import { ACTIVITY_FACTORS, calcAge, computeAuto } from '../utils/energyCalc';
import type { AutoCalc } from '../utils/energyCalc';
import { DISH_TYPES } from '../utils/dishTypes';
import { HEALTH_CONDITIONS, type DietaryRestrictionCode } from '../utils/dietaryRestrictions';
import { roundQuarter } from '../utils/exchangeHelpers';
import { Icon, Button } from './ui';
import { hoyIsoLocal } from '../utils/trainingWeek';
import { GOAL_MAIN_LABELS } from '../utils/etiquetasDelAlta';

// ── Section metadata ──────────────────────────────────────────────────────────

const SECTION_META: Record<OnboardingSection, { icon: string; label: string }> = {
  entrenamiento: { icon: 'fitness_center', label: 'Entrenamiento'           },
  nutricion:     { icon: 'restaurant',     label: 'Nutrición'               },
  descanso:      { icon: 'bedtime',        label: 'Descanso / Recuperación' },
};

// ── Constants ─────────────────────────────────────────────────────────────────

const GOAL_ADJ_LABEL: Record<GoalBody, string> = {
  reducir_grasa:    '−20%',
  mantener:         '0%',
  aumentar_musculo: '+10%',
};

const MEAL_PRESETS: Record<ConteoComidas, OnboardingMeal[]> = {
  3: [
    { intakeType: 1, name: 'Desayuno',     needsTupper: false },
    { intakeType: 3, name: 'Comida',       needsTupper: false },
    { intakeType: 5, name: 'Cena',         needsTupper: false },
  ],
  4: [
    { intakeType: 1, name: 'Desayuno',     needsTupper: false },
    { intakeType: 2, name: 'Media mañana', needsTupper: false },
    { intakeType: 3, name: 'Comida',       needsTupper: false },
    { intakeType: 5, name: 'Cena',         needsTupper: false },
  ],
  5: [
    { intakeType: 1, name: 'Desayuno',     needsTupper: false },
    { intakeType: 2, name: 'Media mañana', needsTupper: false },
    { intakeType: 3, name: 'Comida',       needsTupper: false },
    { intakeType: 4, name: 'Merienda',     needsTupper: false },
    { intakeType: 5, name: 'Cena',         needsTupper: false },
  ],
  // La recena comparte franja con la cena: solo hay cinco tipos de ingesta y son
  // las recetas de cena las que le sirven. El reparto divide el peso de esa
  // franja entre las dos (ver utils/slotWeights.ts).
  6: [
    { intakeType: 1, name: 'Desayuno',     needsTupper: false },
    { intakeType: 2, name: 'Media mañana', needsTupper: false },
    { intakeType: 3, name: 'Comida',       needsTupper: false },
    { intakeType: 4, name: 'Merienda',     needsTupper: false },
    { intakeType: 5, name: 'Cena',         needsTupper: false },
    { intakeType: 5, name: 'Recena',       needsTupper: false },
  ],
};

const INTAKE_ICONS: Record<number, string> = {
  1: 'free_breakfast',
  2: 'coffee',
  3: 'restaurant',
  4: 'local_cafe',
  5: 'dinner_dining',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtExch(x: number): string {
  const r = roundQuarter(x);
  return r % 1 === 0 ? r.toFixed(0) : r.toFixed(2);
}

function macroGrams(cal: number, pct: number, factor: 4 | 9) {
  return Math.round((cal * pct) / 100 / factor);
}


// ── Form state ────────────────────────────────────────────────────────────────

interface FormState {
  sex:              'male' | 'female' | '';
  birthDate:        string;
  weightKg:         number | '';
  heightCm:         number | '';
  bodyFatPct:       number | '';
  musclePct:        number | '';
  occupation:       string;
  referralSource:   string;
  goalTimelineMotivation: string;
  coachExpectations:      string;
  goalMain:               GoalMain | '';
  goalShortTerm:          string;
  goalLongTerm:           string;
  goalFreeText:     string;
  activityLevel:    ActivityLevel | '';
  goalBody:         GoalBody | '';
  goalCapacity:     GoalCapacity | '';
  hasCurrentInjury:        boolean;
  currentInjuryLocation:   string;
  currentInjuryIntensity:  number;
  currentInjuryMovements:  string;
  hadPastInjuries:         boolean;
  pastInjuriesDetail:      string;
  takesMedication:         boolean;
  medicationDetail:        string;
  recentSurgery:           boolean;
  recentSurgeryDetail:     string;
  smokesAlcoholSubstances: string;
  sunExposureWeekly:       string;
  dietType:         DietType;
  targetCalories:   number | '';
  hcPct:            number | '';
  protPct:          number | '';
  grasaPct:         number | '';
  appetitePeakTime:       string;
  dietSince:              string;
  hadOverweightHistory:   boolean;
  foodRelationshipGood:   boolean;
  foodRelationshipReason: string;
  eatsTooFast:            boolean;
  supplements:            SupplementEntry[];
  weightTendency:         string;
  neckCm:                 number | '';
  waistCm:                number | '';
  hipCm:                  number | '';
  allergies:        string[];
  healthConditions: DietaryRestrictionCode[];
  mealCount:        ConteoComidas;
  meals:            OnboardingMeal[];
  cookingMaxTime:   number;
  quiereRapidas:    boolean;
  menuVariety:      number;
  preferredDishTypes: string[];
  excludedDishTypes:  string[];
  batchCookingPreferred: boolean;
  equipment:         string[];
  favoriteExercises: string[];
  hatedExercises:    string[];
  experienceLevel:   ExperienceLevel;
  injuries:          string;
  oneRepMaxTotal:        number | '';
  progressFrequency:     ProgressFrequency | '';
  techniqueLevel:        TechniqueLevel | '';
  currentMotivation:     number;
  muscleGroupsToImprove: string;
  restDayActive:         boolean;
  restDayActiveDetail:   string;
  sittingHoursPerDay:    number | '';
  stressReason:          string;
  sleepDeficitCauses:    string[];
  sleepRoutineOrScreen:  SleepRoutineOrScreen | '';
  sleepMedication:       boolean;
  sleepMedicationDetail: string;
  extraAnswers:      Record<string, string | number>;
}

function fromOnboarding(d: OnboardingData): FormState {
  const count = (CONTEOS_COMIDAS.includes(d.mealCount as ConteoComidas) ? d.mealCount : 4) as ConteoComidas;
  return {
    sex:              d.sex ?? '',
    birthDate:        d.birthDate ?? '',
    weightKg:         d.weightKg ?? '',
    heightCm:         d.heightCm ?? '',
    bodyFatPct:       d.bodyFatPct ?? '',
    musclePct:        d.musclePct ?? '',
    occupation:       d.occupation ?? '',
    referralSource:   d.referralSource ?? '',
    goalTimelineMotivation: d.goalTimelineMotivation ?? '',
    coachExpectations:      d.coachExpectations ?? '',
    goalMain:               d.goalMain ?? '',
    goalShortTerm:          d.goalShortTerm ?? '',
    goalLongTerm:           d.goalLongTerm ?? '',
    goalFreeText:     d.goalFreeText ?? '',
    activityLevel:    d.activityLevel ?? '',
    goalBody:         d.goalBody ?? '',
    goalCapacity:     d.goalCapacity ?? '',
    hasCurrentInjury:        d.hasCurrentInjury ?? false,
    currentInjuryLocation:   d.currentInjuryLocation ?? '',
    currentInjuryIntensity:  d.currentInjuryIntensity ?? 5,
    currentInjuryMovements:  d.currentInjuryMovements ?? '',
    hadPastInjuries:         d.hadPastInjuries ?? false,
    pastInjuriesDetail:      d.pastInjuriesDetail ?? '',
    takesMedication:         d.takesMedication ?? false,
    medicationDetail:        d.medicationDetail ?? '',
    recentSurgery:           d.recentSurgery ?? false,
    recentSurgeryDetail:     d.recentSurgeryDetail ?? '',
    smokesAlcoholSubstances: d.smokesAlcoholSubstances ?? '',
    sunExposureWeekly:       d.sunExposureWeekly ?? '',
    dietType:         d.dietType,
    targetCalories:   d.targetCalories,
    hcPct:            d.macroSplit.hc,
    protPct:          d.macroSplit.prot,
    grasaPct:         d.macroSplit.grasa,
    appetitePeakTime:       d.appetitePeakTime ?? '',
    dietSince:              d.dietSince ?? '',
    hadOverweightHistory:   d.hadOverweightHistory ?? false,
    foodRelationshipGood:   d.foodRelationshipGood ?? true,
    foodRelationshipReason: d.foodRelationshipReason ?? '',
    eatsTooFast:            d.eatsTooFast ?? false,
    supplements:            d.supplements ?? [],
    weightTendency:         d.weightTendency ?? '',
    neckCm:                 d.neckCm ?? '',
    waistCm:                d.waistCm ?? '',
    hipCm:                  d.hipCm ?? '',
    allergies:        d.allergies,
    healthConditions: d.healthConditions ?? [],
    mealCount:        count,
    meals:            d.meals ?? MEAL_PRESETS[count].map(m => ({ ...m })),
    cookingMaxTime:   d.cookingMaxTime ?? 45,
    quiereRapidas:    d.quiereRapidas ?? false,
    menuVariety:      d.menuVariety ?? 3,
    preferredDishTypes: d.preferredDishTypes ?? [],
    excludedDishTypes:  d.excludedDishTypes ?? [],
    batchCookingPreferred: d.batchCookingPreferred ?? false,
    equipment:         d.equipment,
    favoriteExercises: d.favoriteExercises,
    hatedExercises:    d.hatedExercises,
    experienceLevel:   d.experienceLevel,
    injuries:          d.injuries,
    oneRepMaxTotal:        d.oneRepMaxTotal ?? '',
    progressFrequency:     d.progressFrequency ?? '',
    techniqueLevel:        d.techniqueLevel ?? '',
    currentMotivation:     d.currentMotivation ?? 5,
    muscleGroupsToImprove: d.muscleGroupsToImprove ?? '',
    restDayActive:         d.restDayActive ?? false,
    restDayActiveDetail:   d.restDayActiveDetail ?? '',
    sittingHoursPerDay:    d.sittingHoursPerDay ?? '',
    stressReason:          d.stressReason ?? '',
    sleepDeficitCauses:    d.sleepDeficitCauses ?? [],
    sleepRoutineOrScreen:  d.sleepRoutineOrScreen ?? '',
    sleepMedication:       d.sleepMedication ?? false,
    sleepMedicationDetail: d.sleepMedicationDetail ?? '',
    extraAnswers:      d.extraAnswers ?? {},
  };
}

const DEFAULTS: FormState = {
  sex:              '',
  birthDate:        '',
  weightKg:         '',
  heightCm:         '',
  bodyFatPct:       '',
  musclePct:        '',
  occupation:       '',
  referralSource:   '',
  goalTimelineMotivation: '',
  coachExpectations:      '',
  goalMain:               '',
  goalShortTerm:          '',
  goalLongTerm:           '',
  goalFreeText:     '',
  activityLevel:    '',
  goalBody:         '',
  goalCapacity:     '',
  hasCurrentInjury:        false,
  currentInjuryLocation:   '',
  currentInjuryIntensity:  5,
  currentInjuryMovements:  '',
  hadPastInjuries:         false,
  pastInjuriesDetail:      '',
  takesMedication:         false,
  medicationDetail:        '',
  recentSurgery:           false,
  recentSurgeryDetail:     '',
  smokesAlcoholSubstances: '',
  sunExposureWeekly:       '',
  dietType:         'omnivoro',
  targetCalories:   2000,
  hcPct:            40,
  protPct:          30,
  grasaPct:         30,
  appetitePeakTime:       '',
  dietSince:              '',
  hadOverweightHistory:   false,
  foodRelationshipGood:   true,
  foodRelationshipReason: '',
  eatsTooFast:            false,
  supplements:            [],
  weightTendency:         '',
  neckCm:                 '',
  waistCm:                '',
  hipCm:                  '',
  allergies:        [],
  healthConditions: [],
  mealCount:        4,
  meals:            MEAL_PRESETS[4].map(m => ({ ...m })),
  cookingMaxTime:   45,
  quiereRapidas:    false,
  menuVariety:      3,
  batchCookingPreferred: false,
  preferredDishTypes: [],
  excludedDishTypes:  [],
  equipment:         [],
  favoriteExercises: [],
  hatedExercises:    [],
  oneRepMaxTotal:        '',
  progressFrequency:     '',
  techniqueLevel:        '',
  currentMotivation:     5,
  muscleGroupsToImprove: '',
  restDayActive:         false,
  restDayActiveDetail:   '',
  sittingHoursPerDay:    '',
  stressReason:          '',
  sleepDeficitCauses:    [],
  sleepRoutineOrScreen:  '',
  sleepMedication:       false,
  sleepMedicationDetail: '',
  experienceLevel:   'intermedio',
  injuries:          '',
  extraAnswers:      {},
};

// ── Sub-components ────────────────────────────────────────────────────────────

function PillSelect<T extends string>({
  label, options, value, onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | '';
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(o => (
          <button key={o.value} type="button" onClick={() => onChange(o.value)}
            className={`px-3 py-2 rounded-control font-sans text-label font-bold border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
              value === o.value
                ? 'bg-accent text-on-accent border-transparent'
                : 'bg-transparent text-ink-2 border-hairline hover:text-ink hover:border-hairline'
            }`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function YesNo({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="space-y-2">
      <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">{label}</p>
      <div className="flex gap-2">
        {([{ v: true, l: 'Sí' }, { v: false, l: 'No' }]).map(o => (
          <button key={String(o.v)} type="button" onClick={() => onChange(o.v)}
            className={`flex-1 py-2 rounded-control font-mono text-label font-bold border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
              value === o.v
                ? 'bg-accent text-on-accent border-transparent'
                : 'bg-transparent text-ink-2 border-hairline hover:text-ink hover:border-hairline'
            }`}>
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

function CheckboxGroup({
  label, options, values, onChange,
}: {
  label: string; options: string[]; values: string[]; onChange: (next: string[]) => void;
}) {
  const toggle = (opt: string) =>
    onChange(values.includes(opt) ? values.filter(v => v !== opt) : [...values, opt]);
  return (
    <div className="space-y-2">
      <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(opt => (
          <button key={opt} type="button" onClick={() => toggle(opt)}
            className={`px-3 py-2 rounded-control font-mono text-label font-bold border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
              values.includes(opt)
                ? 'bg-accent text-on-accent border-transparent'
                : 'bg-transparent text-ink-2 border-hairline hover:text-ink hover:border-hairline'
            }`}>
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

function TextField({
  label, value, onChange, placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">{label}</p>
      <input type="text" value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent w-full placeholder:text-ink-3" />
    </div>
  );
}

function NumberField({
  label, value, onChange, unit, min, max,
}: {
  label: string; value: number | ''; onChange: (v: number | '') => void; unit?: string; min?: number; max?: number;
}) {
  return (
    <div className="space-y-2 min-w-0">
      <p className="font-sans text-caption text-ink-2 uppercase tracking-wide truncate">{label}</p>
      <div className="flex items-center gap-2 min-w-0">
        <input type="number" min={min} max={max} value={value}
          onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          className="w-full min-w-0 bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
        {unit && <span className="font-mono text-caption text-ink-3 flex-shrink-0">{unit}</span>}
      </div>
    </div>
  );
}

function TagInput({
  label, placeholder, tags, onChange, helpText,
}: {
  label: string; placeholder: string; tags: string[];
  onChange: (next: string[]) => void; helpText?: string;
}) {
  const [input, setInput] = useState('');
  const add = () => {
    const v = input.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setInput('');
  };
  return (
    <div className="space-y-2">
      <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">{label}</p>
      {helpText && <p className="font-sans text-caption text-ink-3">{helpText}</p>}
      <div className="flex flex-wrap gap-2 p-3 bg-bg border border-hairline rounded-surface min-h-[44px] focus-within:ring-1 focus-within:ring-accent/50 transition-[color,background-color,border-color,opacity,transform,box-shadow]">
        {tags.map(t => (
          <span key={t} className="flex items-center gap-1 bg-raised border border-hairline text-ink px-2 rounded-full text-label font-mono">
            {t}
            <button type="button" onClick={() => onChange(tags.filter(x => x !== t))} className="text-ink-2 hover:text-danger transition-colors">
              <span className="material-symbols-outlined" style={{ fontSize: '10px' }}>close</span>
            </button>
          </span>
        ))}
        <input type="text" value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
            if (e.key === 'Backspace' && !input && tags.length) onChange(tags.slice(0, -1));
          }}
          onBlur={() => { if (input.trim()) add(); }}
          placeholder={tags.length === 0 ? placeholder : '+ añadir'}
          className="bg-transparent text-title-s text-ink outline-none flex-1 min-w-[100px] placeholder:text-ink-3" />
      </div>
    </div>
  );
}

function SupplementsTable({
  rows, onChange,
}: {
  rows: SupplementEntry[]; onChange: (next: SupplementEntry[]) => void;
}) {
  const update = (i: number, patch: Partial<SupplementEntry>) =>
    onChange(rows.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));
  const add = () => onChange([...rows, { name: '', dose: '', frequency: '' }]);

  return (
    <div className="space-y-2">
      <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Suplementación</p>
      {rows.length > 0 && (
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="text" value={r.name} onChange={e => update(i, { name: e.target.value })}
                placeholder="Suplemento" className="flex-1 min-w-0 bg-bg border border-control-line rounded-control px-2 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-ink-3" />
              <input type="text" value={r.dose} onChange={e => update(i, { dose: e.target.value })}
                placeholder="Dosis" className="w-20 flex-shrink-0 bg-bg border border-control-line rounded-control px-2 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-ink-3" />
              <input type="text" value={r.frequency} onChange={e => update(i, { frequency: e.target.value })}
                placeholder="Frecuencia" className="w-24 flex-shrink-0 bg-bg border border-control-line rounded-control px-2 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent placeholder:text-ink-3" />
              <button type="button" onClick={() => remove(i)} className="text-ink-2 hover:text-danger transition-colors flex-shrink-0">
                <Icon name="close" size="s" />
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" onClick={add}
        className="flex items-center gap-1 font-sans text-caption text-ink-2 hover:text-accent-ink transition-colors border border-dashed border-hairline hover:border-accent/40 px-3 py-2 rounded-control">
        <Icon name="add" size="s" />
        Añadir suplemento
      </button>
    </div>
  );
}

function Section({ icon, title, children, complete }: { icon: string; title: string; children: React.ReactNode; complete?: boolean }) {
  return (
    <div className={`space-y-4 bg-bg border rounded-surface p-5 transition-colors ${complete ? 'border-accent/25' : 'border-hairline'}`}>
      <h4 className="font-mono text-label font-bold uppercase tracking-wider text-accent-ink flex items-center gap-2">
        <Icon name={icon} size="s" />
        {title}
        {complete && (
          <Icon name="check_circle" size="s" filled className="text-success ml-auto" />
        )}
      </h4>
      {children}
    </div>
  );
}

function SliderField({
  label, min, max, step = 1, value, onChange, unit = '', minLabel, maxLabel,
}: {
  label: string; min: number; max: number; step?: number;
  value: number; onChange: (v: number) => void; unit?: string;
  minLabel?: string; maxLabel?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-baseline">
        <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">{label}</p>
        <span className="font-mono text-body-s font-bold text-ink">{value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-accent cursor-pointer" />
      {(minLabel || maxLabel) && (
        <div className="flex justify-between font-mono text-caption text-ink-3">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  athleteEmail: string;
  initialData:  OnboardingData | null;
  isCoach?:     boolean;
  template?:    OnboardingTemplateQuestion[];
  onSaved:      (data: OnboardingData) => void;
  onCancel?:    () => void;
}

const FIELD = 'bg-bg border border-hairline rounded-surface px-3 py-2 text-body-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent w-full';

export default function OnboardingForm({
  athleteEmail, initialData, template = [], onSaved, onCancel,
}: Props) {
  const [form, setForm] = useState<FormState>(initialData ? fromOnboarding(initialData) : DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm(prev => ({ ...prev, [k]: v }));

  const setAnswer = (qId: string, val: string | number) =>
    setForm(prev => ({ ...prev, extraAnswers: { ...prev.extraAnswers, [qId]: val } }));

  // ── Macro preview ──────────────────────────────────────────────────────────
  const cal      = Number(form.targetCalories) || 0;
  const hcG      = macroGrams(cal, Number(form.hcPct)    || 0, 4);
  const protG    = macroGrams(cal, Number(form.protPct)  || 0, 4);
  const grasaG   = macroGrams(cal, Number(form.grasaPct) || 0, 9);
  const totalPct = (Number(form.hcPct) || 0) + (Number(form.protPct) || 0) + (Number(form.grasaPct) || 0);

  // ── Auto-calculation ───────────────────────────────────────────────────────
  const autoCalc = useMemo<AutoCalc | null>(() => {
    if (!form.sex || !form.birthDate || form.weightKg === '' || form.heightCm === '' ||
        !form.activityLevel || !form.goalBody) return null;
    return computeAuto(
      form.sex, form.birthDate,
      Number(form.weightKg), Number(form.heightCm),
      form.activityLevel, form.goalBody,
    );
  }, [form.sex, form.birthDate, form.weightKg, form.heightCm, form.activityLevel, form.goalBody]);

  const applyAuto = () => {
    if (!autoCalc) return;
    setForm(prev => ({
      ...prev,
      targetCalories: autoCalc.kcal,
      hcPct:          autoCalc.hcPct,
      protPct:        autoCalc.protPct,
      grasaPct:       autoCalc.grasaPct,
    }));
  };

  // ── Meal helpers ───────────────────────────────────────────────────────────
  const changeMealCount = (n: ConteoComidas) => {
    setForm(prev => ({ ...prev, mealCount: n, meals: MEAL_PRESETS[n].map(m => ({ ...m })) }));
  };

  const toggleTupper = (i: number) => {
    setForm(prev => ({
      ...prev,
      meals: prev.meals.map((m, idx) => idx === i ? { ...m, needsTupper: !m.needsTupper } : m),
    }));
  };

  const isFirstTime = !initialData && !onCancel;

  // Progreso de la ficha: 9 campos "cabecera" (uno por bloque temático, los
  // mismos que ya usa `autoCalc` más objetivo/dieta/experiencia) — no una
  // validación exhaustiva de cada campo opcional, solo una señal honesta de
  // avance para no sentirse "un formulario más" en vez de algo guiado.
  const coreFieldsFilled = [
    !!form.sex, !!form.birthDate, form.weightKg !== '', form.heightCm !== '',
    !!form.activityLevel, !!form.goalBody, !!form.goalCapacity,
    !!form.dietType, !!form.experienceLevel,
  ].filter(Boolean).length;
  const coreFieldsTotal = 9;

  // ── Save ───────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.targetCalories || Number(form.targetCalories) <= 0) {
      setError('Introduce un objetivo calórico válido.'); return;
    }
    if (totalPct !== 100) {
      setError(`La distribución de macros debe sumar 100% (ahora suma ${totalPct}%).`); return;
    }
    setError('');
    setSaving(true);
    const data: OnboardingData = {
      athleteId:          athleteEmail,
      sex:                form.sex !== '' ? form.sex : undefined,
      birthDate:          form.birthDate || undefined,
      weightKg:           form.weightKg !== '' ? Number(form.weightKg) : undefined,
      heightCm:           form.heightCm !== '' ? Number(form.heightCm) : undefined,
      bodyFatPct:         form.bodyFatPct !== '' ? Number(form.bodyFatPct) : undefined,
      musclePct:          form.musclePct  !== '' ? Number(form.musclePct)  : undefined,
      occupation:         form.occupation || undefined,
      referralSource:     form.referralSource || undefined,
      goalTimelineMotivation: form.goalTimelineMotivation || undefined,
      coachExpectations:      form.coachExpectations || undefined,
      goalMain:               form.goalMain || undefined,
      goalShortTerm:          form.goalShortTerm || undefined,
      goalLongTerm:           form.goalLongTerm || undefined,
      goalFreeText:       form.goalFreeText || undefined,
      activityLevel:      form.activityLevel !== '' ? form.activityLevel : undefined,
      goalBody:           form.goalBody      !== '' ? form.goalBody      : undefined,
      goalCapacity:       form.goalCapacity  !== '' ? form.goalCapacity  : undefined,
      hasCurrentInjury:        form.hasCurrentInjury,
      currentInjuryLocation:   form.hasCurrentInjury ? (form.currentInjuryLocation || undefined) : undefined,
      currentInjuryIntensity:  form.hasCurrentInjury ? form.currentInjuryIntensity : undefined,
      currentInjuryMovements:  form.hasCurrentInjury ? (form.currentInjuryMovements || undefined) : undefined,
      hadPastInjuries:         form.hadPastInjuries,
      pastInjuriesDetail:      form.hadPastInjuries ? (form.pastInjuriesDetail || undefined) : undefined,
      takesMedication:         form.takesMedication,
      medicationDetail:        form.takesMedication ? (form.medicationDetail || undefined) : undefined,
      recentSurgery:           form.recentSurgery,
      recentSurgeryDetail:     form.recentSurgery ? (form.recentSurgeryDetail || undefined) : undefined,
      smokesAlcoholSubstances: form.smokesAlcoholSubstances || undefined,
      sunExposureWeekly:       form.sunExposureWeekly || undefined,
      dietType:           form.dietType,
      targetCalories:     Number(form.targetCalories),
      macroSplit:         { hc: Number(form.hcPct)||0, prot: Number(form.protPct)||0, grasa: Number(form.grasaPct)||0 },
      macroGrams:         { hc: hcG, prot: protG, grasa: grasaG },
      appetitePeakTime:       form.appetitePeakTime || undefined,
      dietSince:              form.dietSince || undefined,
      hadOverweightHistory:   form.hadOverweightHistory,
      foodRelationshipGood:   form.foodRelationshipGood,
      foodRelationshipReason: !form.foodRelationshipGood ? (form.foodRelationshipReason || undefined) : undefined,
      eatsTooFast:            form.eatsTooFast,
      supplements:            form.supplements.filter(s => s.name.trim()),
      weightTendency:         form.weightTendency || undefined,
      neckCm:                 form.neckCm  !== '' ? Number(form.neckCm)  : undefined,
      waistCm:                form.waistCm !== '' ? Number(form.waistCm) : undefined,
      hipCm:                  form.hipCm   !== '' ? Number(form.hipCm)   : undefined,
      likedFoods:         initialData?.likedFoods    ?? [],
      dislikedFoods:      initialData?.dislikedFoods ?? [],
      allergies:          form.allergies,
      healthConditions:   form.healthConditions,
      mealCount:          form.mealCount,
      meals:              form.meals,
      cookingMaxTime:     form.cookingMaxTime,
      quiereRapidas:      form.quiereRapidas,
      menuVariety:        form.menuVariety,
      batchCookingPreferred: form.batchCookingPreferred,
      preferredDishTypes: form.preferredDishTypes,
      excludedDishTypes:  form.excludedDishTypes,
      equipment:          form.equipment,
      favoriteExercises:  form.favoriteExercises,
      hatedExercises:     form.hatedExercises,
      experienceLevel:    form.experienceLevel,
      injuries:           form.injuries,
      oneRepMaxTotal:        form.oneRepMaxTotal !== '' ? Number(form.oneRepMaxTotal) : undefined,
      progressFrequency:     form.progressFrequency !== '' ? form.progressFrequency : undefined,
      techniqueLevel:        form.techniqueLevel !== '' ? form.techniqueLevel : undefined,
      currentMotivation:     form.currentMotivation,
      muscleGroupsToImprove: form.muscleGroupsToImprove || undefined,
      restDayActive:         form.restDayActive,
      restDayActiveDetail:   form.restDayActive ? (form.restDayActiveDetail || undefined) : undefined,
      sittingHoursPerDay:    form.sittingHoursPerDay !== '' ? Number(form.sittingHoursPerDay) : undefined,
      stressReason:          form.stressReason || undefined,
      sleepDeficitCauses:    form.sleepDeficitCauses,
      sleepRoutineOrScreen:  form.sleepRoutineOrScreen !== '' ? form.sleepRoutineOrScreen : undefined,
      sleepMedication:       form.sleepMedication,
      sleepMedicationDetail: form.sleepMedication ? (form.sleepMedicationDetail || undefined) : undefined,
      extraAnswers:       form.extraAnswers,
      completedAt:        new Date().toISOString(),
    };
    try {
      if (initialData) {
        await updateOnboarding(data);
      } else {
        await saveOnboarding(data);
      }
      /* El régimen alimentario vive en DOS sitios: aquí (el alta) y en la
         configuración de nutrición, que es lo que el atleta puede corregir
         desde su perfil y lo que MANDA a la hora de filtrar recetas. Cambiarlo
         solo aquí no surtía ningún efecto: la ficha decía "omnívoro" y la app
         seguía filtrando como vegano, sin nada que lo explicara (Dani,
         08-09-2026). Al guardar la ficha, los dos quedan de acuerdo. */
      if (data.dietType) {
        const config = await getAthleteNutritionConfig(data.athleteId).catch(() => null);
        if (config?.dietType !== data.dietType) {
          await saveAthleteNutritionConfig({
            ...(config ?? { athleteId: data.athleteId }),
            athleteId: data.athleteId,
            dietType: data.dietType,
          }).catch(() => {});
        }
      }
      onSaved(data);
    } catch (err) {
      setError('Error al guardar. Inténtalo de nuevo.');
      console.error(err);
    } finally { setSaving(false); }
  };

  // ── Template answer input ──────────────────────────────────────────────────
  const renderAnswer = (q: OnboardingTemplateQuestion) => {
    const val = form.extraAnswers[q.id];
    if (q.type === 'numeric') {
      return (
        <div className="flex items-center gap-2">
          <input type="number" value={val ?? ''}
            onChange={e => setAnswer(q.id, e.target.value === '' ? '' : Number(e.target.value))}
            className="w-24 bg-bg border border-control-line rounded-control px-2 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
          {q.unit && <span className="text-caption text-ink-2 font-mono">{q.unit}</span>}
        </div>
      );
    }
    if (q.type === 'scale') {
      const min = q.scaleMin ?? 1;
      const max = q.scaleMax ?? 10;
      const num = Number(val) || 0;
      return (
        <div className="flex items-center gap-2">
          <span className="font-mono text-caption text-ink-3 w-3">{min}</span>
          <input type="range" min={min} max={max} value={num || min}
            onChange={e => setAnswer(q.id, Number(e.target.value))}
            className="flex-1 accent-accent" />
          <span className="font-mono text-caption text-ink-3 w-3">{max}</span>
          <span className="font-mono text-body-s font-bold text-ink w-6 text-right">{num || '—'}</span>
        </div>
      );
    }
    if (q.type === 'choice') {
      return (
        <select value={String(val ?? '')} onChange={e => setAnswer(q.id, e.target.value)}
          className="bg-bg border border-control-line rounded-control px-2 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent">
          <option value="">— elegir —</option>
          {(q.options ?? []).map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    }
    return (
      <textarea value={String(val ?? '')} rows={2}
        onChange={e => setAnswer(q.id, e.target.value)}
        className="w-full bg-bg border border-control-line rounded-control px-2 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent resize-none" />
    );
  };

  return (
    <div className="w-full max-w-2xl space-y-6">
      {/* Header */}
      <div className={isFirstTime ? 'text-center space-y-2 py-4' : 'space-y-1'}>
        {isFirstTime ? (
          <>
            <Icon name="waving_hand" size="xl" className="text-accent-ink" />
            <h2 className="font-sans font-bold text-title-l text-ink">¡Bienvenido/a!</h2>
            <p className="text-ink-2 text-body-s font-sans max-w-md mx-auto">
              Rellena los datos básicos. Tu entrenador usará esta información para personalizar tu plan.
            </p>
          </>
        ) : (
          <h3 className="font-sans font-bold text-ink text-title-s flex items-center gap-2">
            <Icon name="edit_note" size="m" className="text-accent-ink" />
            Editar ficha de iniciación
          </h3>
        )}
      </div>

      {error && (
        <p className="bg-danger/10 border border-danger/30 text-danger px-4 py-3 rounded-surface text-label font-sans">
          {error}
        </p>
      )}

      {/* Progreso de la ficha — motiva sin bloquear: el resto de la app ya
          trata este formulario como algo que se revisa/edita puntualmente,
          no como un wizard de un solo paso, así que no fuerza secuencia. */}
      <div className="space-y-2">
        <div className="flex items-center justify-between font-sans text-caption text-ink-2 uppercase tracking-wide">
          <span>Progreso de la ficha</span>
          <span>{coreFieldsFilled}/{coreFieldsTotal}</span>
        </div>
        <div className="h-1.5 bg-hairline rounded-full overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-[color,background-color,border-color,opacity,transform,box-shadow] duration-500"
            style={{ width: `${(coreFieldsFilled / coreFieldsTotal) * 100}%` }}
          />
        </div>
      </div>

      {/* ── COMPOSICIÓN CORPORAL ─────────────────────────────────────── */}
      <Section icon="monitor_weight" title="Composición corporal" complete={!!form.sex && !!form.birthDate && form.weightKg !== '' && form.heightCm !== ''}>
        <PillSelect<'male' | 'female'>
          label="Sexo biológico" value={form.sex} onChange={v => set('sex', v)}
          options={[
            { value: 'male',   label: 'Hombre' },
            { value: 'female', label: 'Mujer'  },
          ]}
        />
        <div className="space-y-2">
          <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Fecha de nacimiento</p>
          <input type="date" value={form.birthDate}
            onChange={e => set('birthDate', e.target.value)}
            className={FIELD}
            max={hoyIsoLocal()}
          />
          {form.birthDate && (
            <p className="font-mono text-caption text-ink-3">
              {calcAge(form.birthDate)} años
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Peso</p>
            <div className="flex items-center gap-2">
              <input type="number" min={30} max={250} step={0.1} value={form.weightKg}
                onChange={e => set('weightKg', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="70"
                className="flex-1 bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
              <span className="font-mono text-caption text-ink-3 flex-shrink-0">kg</span>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Altura</p>
            <div className="flex items-center gap-2">
              <input type="number" min={100} max={250} step={1} value={form.heightCm}
                onChange={e => set('heightCm', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="170"
                className="flex-1 bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
              <span className="font-mono text-caption text-ink-3 flex-shrink-0">cm</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">% Grasa <span className="text-ink-3 normal-case">(opc)</span></p>
            <div className="flex items-center gap-2">
              <input type="number" min={3} max={60} step={0.1} value={form.bodyFatPct}
                onChange={e => set('bodyFatPct', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="—"
                className="flex-1 bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
              <span className="font-mono text-caption text-ink-3 flex-shrink-0">%</span>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">% Músculo <span className="text-ink-3 normal-case">(opc)</span></p>
            <div className="flex items-center gap-2">
              <input type="number" min={10} max={70} step={0.1} value={form.musclePct}
                onChange={e => set('musclePct', e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="—"
                className="flex-1 bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
              <span className="font-mono text-caption text-ink-3 flex-shrink-0">%</span>
            </div>
          </div>
        </div>
      </Section>

      {/* ── NIVEL DE ACTIVIDAD ───────────────────────────────────────── */}
      <Section icon="directions_run" title="Nivel de actividad" complete={!!form.activityLevel}>
        <div className="space-y-2">
          {([
            { value: 'sedentario'  as ActivityLevel, label: 'Sedentario',  desc: 'Trabajo de oficina, poco o nada de ejercicio', factor: '×1.2'   },
            { value: 'poco_activo' as ActivityLevel, label: 'Poco activo', desc: 'Ejercicio ligero 1–3 días/semana',              factor: '×1.375' },
            { value: 'activo'      as ActivityLevel, label: 'Activo',      desc: 'Ejercicio moderado 3–5 días/semana',            factor: '×1.55'  },
            { value: 'muy_activo'  as ActivityLevel, label: 'Muy activo',  desc: 'Ejercicio intenso 6–7 días/semana',             factor: '×1.725' },
          ]).map(o => (
            <button key={o.value} type="button" onClick={() => set('activityLevel', o.value)}
              className={`w-full flex items-center gap-3 p-3 rounded-control border text-left transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                form.activityLevel === o.value
                  ? 'bg-surface border-accent-press ring-1 ring-inset ring-accent-press'
                  : 'bg-bg border-hairline hover:border-hairline'
              }`}>
              <div className="flex-1 min-w-0">
                <p className={`font-sans text-label font-bold ${form.activityLevel === o.value ? 'text-accent-ink' : 'text-ink'}`}>{o.label}</p>
                <p className="font-mono text-caption text-ink-3 ">{o.desc}</p>
              </div>
              <span className={`font-mono text-caption font-bold flex-shrink-0 ${form.activityLevel === o.value ? 'text-accent-ink' : 'text-ink-3'}`}>{o.factor}</span>
            </button>
          ))}
        </div>
      </Section>

      {/* ── OBJETIVO ─────────────────────────────────────────────────── */}
      <Section icon="flag" title="Objetivo" complete={!!form.goalBody && !!form.goalCapacity}>
        {/* 03-12-2026: lo que el atleta dice querer y sus dos plazos (paso
            «Tu objetivo» del alta). Van aquí porque este formulario reescribe
            el documento entero: sin estos campos, editar la ficha los borraba. */}
        <PillSelect<GoalMain>
          label="Lo que quiere conseguir (lo dice el atleta)" value={form.goalMain} onChange={v => set('goalMain', v)}
          options={(Object.keys(GOAL_MAIN_LABELS) as GoalMain[]).map(v => ({ value: v, label: GOAL_MAIN_LABELS[v] }))}
        />
        <div className="space-y-2">
          <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">En 3 meses se daría por satisfecho con <span className="text-ink-3 normal-case">(opc)</span></p>
          <textarea rows={2} value={form.goalShortTerm} onChange={e => set('goalShortTerm', e.target.value)}
            placeholder="Algo concreto que se pueda comprobar"
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
        <div className="space-y-2">
          <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">En un año le gustaría <span className="text-ink-3 normal-case">(opc)</span></p>
          <textarea rows={2} value={form.goalLongTerm} onChange={e => set('goalLongTerm', e.target.value)}
            placeholder="Dónde le gustaría estar"
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
        <PillSelect<GoalBody>
          label="Composición corporal" value={form.goalBody} onChange={v => set('goalBody', v)}
          options={[
            { value: 'reducir_grasa',    label: 'Reducir grasa'    },
            { value: 'mantener',         label: 'Mantener'         },
            { value: 'aumentar_musculo', label: 'Aumentar músculo' },
          ]}
        />
        <PillSelect<GoalCapacity>
          label="Capacidad física" value={form.goalCapacity} onChange={v => set('goalCapacity', v)}
          options={[
            { value: 'fuerza',              label: 'Fuerza'             },
            { value: 'fuerza_resistencia',  label: 'Fuerza-resistencia' },
            { value: 'salud',               label: 'Salud'              },
          ]}
        />
        <div className="space-y-2">
          <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">Objetivo, en tus palabras <span className="text-ink-3 normal-case">(opc)</span></p>
          <textarea rows={2} value={form.goalFreeText} onChange={e => set('goalFreeText', e.target.value)}
            placeholder="Describe con tus palabras qué quieres conseguir…"
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
        {/* Las dos respuestas escritas que el alta del atleta SÍ recogía y
            este formulario no: no aparecían aquí ni en la ficha, así que el
            coach no tenía dónde leerlas. Y como este formulario reescribe el
            documento entero, tampoco podían editarse sin perderlas. */}
        <div className="space-y-2">
          <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">Plazo y motivo <span className="text-ink-3 normal-case">(opc)</span></p>
          <textarea rows={2} value={form.goalTimelineMotivation} onChange={e => set('goalTimelineMotivation', e.target.value)}
            placeholder="¿Para cuándo lo quiere? ¿Hay una fecha, un evento, un motivo detrás?"
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
        <div className="space-y-2">
          <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">Qué espera de su entrenador <span className="text-ink-3 normal-case">(opc)</span></p>
          <textarea rows={3} value={form.coachExpectations} onChange={e => set('coachExpectations', e.target.value)}
            placeholder="Cómo le gusta que le hablen cuando falla, cuánto acompañamiento necesita…"
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
      </Section>

      {/* ── DATOS PERSONALES ADICIONALES ─────────────────────────────── */}
      <Section icon="badge" title="Datos personales">
        <TextField label="Ocupación" value={form.occupation} onChange={v => set('occupation', v)} placeholder="p.ej. profesor, comercial…" />
        <TextField label="¿Cómo nos has conocido?" value={form.referralSource} onChange={v => set('referralSource', v)} placeholder="p.ej. Instagram, recomendación…" />
      </Section>

      {/* ── SALUD ─────────────────────────────────────────────────────── */}
      <Section icon="health_and_safety" title="Salud">
        <YesNo label="¿Tienes alguna lesión o molestia actual?" value={form.hasCurrentInjury} onChange={v => set('hasCurrentInjury', v)} />
        {form.hasCurrentInjury && (
          <div className="space-y-3 pl-3 border-l-2 border-hairline">
            <TextField label="¿Dónde?" value={form.currentInjuryLocation} onChange={v => set('currentInjuryLocation', v)} />
            <SliderField label="Intensidad" min={1} max={10} value={form.currentInjuryIntensity} onChange={v => set('currentInjuryIntensity', v)} />
            <div className="space-y-2">
              <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">¿En qué gestos/movimientos/ejercicios sientes dolor?</p>
              <textarea rows={2} value={form.currentInjuryMovements} onChange={e => set('currentInjuryMovements', e.target.value)}
                className={`${FIELD} resize-none placeholder:text-ink-3`} />
            </div>
          </div>
        )}
        <YesNo label="¿Lesiones anteriores?" value={form.hadPastInjuries} onChange={v => set('hadPastInjuries', v)} />
        {form.hadPastInjuries && (
          <div className="pl-3 border-l-2 border-hairline">
            <TextField label="¿Cuál?" value={form.pastInjuriesDetail} onChange={v => set('pastInjuriesDetail', v)} />
          </div>
        )}
        <YesNo label="¿Consumes algún medicamento o fármaco?" value={form.takesMedication} onChange={v => set('takesMedication', v)} />
        {form.takesMedication && (
          <div className="pl-3 border-l-2 border-hairline">
            <TextField label="¿Cuál?" value={form.medicationDetail} onChange={v => set('medicationDetail', v)} />
          </div>
        )}
        <YesNo label="¿Intervención quirúrgica reciente?" value={form.recentSurgery} onChange={v => set('recentSurgery', v)} />
        {form.recentSurgery && (
          <div className="pl-3 border-l-2 border-hairline">
            <TextField label="¿Cuál?" value={form.recentSurgeryDetail} onChange={v => set('recentSurgeryDetail', v)} />
          </div>
        )}
        <TextField label="¿Fumas / alcohol / otras sustancias?" value={form.smokesAlcoholSubstances} onChange={v => set('smokesAlcoholSubstances', v)} placeholder="Describe brevemente…" />
        <TextField label="Exposición al sol durante la semana" value={form.sunExposureWeekly} onChange={v => set('sunExposureWeekly', v)} placeholder="p.ej. 2-3 horas los fines de semana" />
      </Section>

      {/* ── NUTRICIÓN + CÁLCULO AUTOMÁTICO ───────────────────────────── */}
      <Section icon="nutrition" title="Nutrición" complete={!!form.dietType}>
        <PillSelect<DietType>
          label="Tipo de dieta" value={form.dietType} onChange={v => set('dietType', v)}
          options={[
            { value: 'omnivoro',    label: 'Omnívoro'    },
            { value: 'vegetariano', label: 'Vegetariano' },
            { value: 'vegano',      label: 'Vegano'      },
            { value: 'otro',        label: 'Otro'        },
          ]}
        />

        {/* Auto-calc panel */}
        {autoCalc && (
          <div className="bg-data/5 border border-data/20 rounded-surface p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Icon name="calculate" size="m" className="text-data" />
              <p className="font-sans text-caption text-data uppercase font-bold tracking-wide">Cálculo automático (Mifflin-St Jeor)</p>
            </div>
            <div className="font-mono text-label text-ink-3">
              <p>BMR: <span className="text-ink font-bold">{autoCalc.bmr.toLocaleString()} kcal</span></p>
              <p>
                TDEE ({form.activityLevel && (
                  {sedentario:'Sedentario',poco_activo:'Poco activo',activo:'Activo',muy_activo:'Muy activo'}[form.activityLevel]
                )} ×{form.activityLevel ? ACTIVITY_FACTORS[form.activityLevel] : ''}):
                {' '}<span className="text-ink font-bold">{autoCalc.tdee.toLocaleString()} kcal</span>
              </p>
              <p>
                Objetivo ({form.goalBody ? GOAL_ADJ_LABEL[form.goalBody] : ''}):
                {' '}<span className="text-accent-ink font-bold">{autoCalc.kcal.toLocaleString()} kcal</span>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-data/10">
              {[
                { label: 'HC',    g: autoCalc.hcG,    pct: autoCalc.hcPct,    ef: 25, color: 'var(--color-warning)' },
                { label: 'PROT',  g: autoCalc.protG,  pct: autoCalc.protPct,  ef: 25, color: 'var(--color-data)' },
                { label: 'GRASA', g: autoCalc.grasaG, pct: autoCalc.grasaPct, ef: 11, color: 'var(--color-danger)' },
              ].map(m => (
                <div key={m.label} className="text-center">
                  <p className="font-sans text-caption font-bold uppercase" style={{ color: m.color }}>{m.label}</p>
                  <p className="font-mono text-title-s font-bold text-ink">{m.g}g</p>
                  <p className="font-mono text-caption text-ink-3">{m.pct}% · {fmtExch(m.g / m.ef)} int</p>
                </div>
              ))}
            </div>
            <button type="button" onClick={applyAuto}
              className="w-full py-2 bg-data/10 hover:bg-data/15 border border-data/30 text-data font-sans font-bold text-caption uppercase rounded-control tracking-wide active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]">
              Aplicar este cálculo
            </button>
          </div>
        )}
        {!autoCalc && (
          <p className="font-mono text-caption text-ink-3 flex items-center gap-2">
            <Icon name="info" size="s" />
            Completa composición + actividad + objetivo para ver el cálculo automático de kcal y macros.
          </p>
        )}

        {/* Manual calorie input */}
        <div className="space-y-2">
          <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Objetivo calórico diario</p>
          <div className="flex items-center gap-2">
            <input type="number" min={800} max={8000} step={50} value={form.targetCalories}
              onChange={e => set('targetCalories', e.target.value === '' ? '' : Number(e.target.value))}
              className="w-28 bg-bg border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center" />
            <span className="font-mono text-label text-ink-2">kcal/día</span>
          </div>
        </div>

        {/* Macro split */}
        <div className="space-y-2">
          <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Distribución de macros</p>
          <div className="space-y-2">
            {([
              { key: 'hcPct'    as const, label: 'HC',    factor: 4 as const, ef: 25, color: 'var(--color-warning)', grams: hcG    },
              { key: 'protPct'  as const, label: 'PROT',  factor: 4 as const, ef: 25, color: 'var(--color-data)', grams: protG  },
              { key: 'grasaPct' as const, label: 'GRASA', factor: 9 as const, ef: 11, color: 'var(--color-danger)', grams: grasaG },
            ]).map(m => (
              <div key={m.key} className="flex items-center gap-3">
                <span className="font-sans text-label font-bold w-10 text-right shrink-0" style={{ color: m.color }}>{m.label}</span>
                <input type="number" min={0} max={100} value={form[m.key]}
                  onChange={e => set(m.key, e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-14 bg-bg border border-control-line rounded-control px-2 py-1 text-title-s text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent text-center shrink-0" />
                <span className="font-mono text-caption text-ink-3 shrink-0">%</span>
                {cal > 0 ? (
                  <>
                    <span className="font-mono text-body-s font-bold text-ink w-14 shrink-0">{m.grams}g</span>
                    <span className="font-mono text-caption text-ink-3">{fmtExch(m.grams / m.ef)} int</span>
                  </>
                ) : (
                  <span className="font-mono text-body-s text-ink-3 w-14 shrink-0">—</span>
                )}
              </div>
            ))}
          </div>
          <div className={`flex items-center gap-2 font-mono text-caption ${totalPct === 100 ? 'text-success' : 'text-warning'}`}>
            <span className="material-symbols-outlined" style={{ fontSize: '12px' }}>{totalPct === 100 ? 'check_circle' : 'warning'}</span>
            Total: {totalPct}% {totalPct === 100 ? '✓' : `— debe sumar 100%`}
          </div>
        </div>

        {/* Condiciones de salud — casillas, no texto libre.
            El texto libre de abajo se compara contra el NOMBRE de cada
            ingrediente, así que escribir "gluten" no descartaba una receta con
            seitán. Estas casillas descartan la receta entera por su código de
            recetario. */}
        <div>
          <p id="ficha-condiciones-salud" className="block font-sans text-caption text-ink-2 uppercase tracking-wider mb-1">Condiciones de salud</p>
          <p className="text-body-s text-ink-3 mb-2">
            Excluyen la receta entera del generador y del recetario, no solo un ingrediente.
          </p>
          <div role="group" aria-labelledby="ficha-condiciones-salud" className="flex flex-wrap gap-2">
            {HEALTH_CONDITIONS.map(c => {
              const on = form.healthConditions.includes(c.code);
              return (
                <button key={c.code} type="button"
                  aria-pressed={on}
                  onClick={() => set('healthConditions', on
                    ? form.healthConditions.filter(x => x !== c.code)
                    : [...form.healthConditions, c.code])}
                  className={`px-3 py-2 rounded-control border font-sans text-body-s transition-[color,background-color,border-color,opacity,transform,box-shadow] active:scale-95 ${
                    on ? 'bg-accent border-accent-press text-on-accent' : 'bg-surface border-hairline text-ink-2 hover:border-strong'
                  }`}>
                  {c.label}
                </button>
              );
            })}
          </div>
          {/* La aclaración, visible. Estaba solo en el `title` del botón: en
              tablet no hay hover y hay lectores de pantalla que no lo anuncian,
              justo donde importa saber que la fructosa deja casi sin recetas. */}
          {HEALTH_CONDITIONS.some(c => form.healthConditions.includes(c.code) && c.help) && (
            <ul className="mt-2 space-y-1">
              {HEALTH_CONDITIONS.filter(c => form.healthConditions.includes(c.code) && c.help).map(c => (
                <li key={c.code} className="font-sans text-caption text-ink-3">{c.label}: {c.help}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Allergies */}
        <TagInput label="Otras alergias / intolerancias" placeholder="p.ej. frutos secos, marisco…"
          helpText="Pulsa Enter o coma para añadir. Excluyen las recetas que lleven ese ingrediente."
          tags={form.allergies} onChange={v => set('allergies', v)} />

        {(form.dietType === 'vegano' || form.dietType === 'vegetariano') && (
          <TextField label="¿Desde cuándo?" value={form.dietSince} onChange={v => set('dietSince', v)} placeholder="p.ej. desde hace 2 años" />
        )}
        <TextField label="¿En qué momento del día tienes más apetito?" value={form.appetitePeakTime} onChange={v => set('appetitePeakTime', v)} placeholder="p.ej. por la mañana, por la noche…" />
        <YesNo label="¿Has tenido sobrepeso u obesidad anteriormente?" value={form.hadOverweightHistory} onChange={v => set('hadOverweightHistory', v)} />
        <YesNo label="¿Tu relación con la comida es buena?" value={form.foodRelationshipGood} onChange={v => set('foodRelationshipGood', v)} />
        {!form.foodRelationshipGood && (
          <div className="pl-3 border-l-2 border-hairline">
            <TextField label="¿Por qué?" value={form.foodRelationshipReason} onChange={v => set('foodRelationshipReason', v)} />
          </div>
        )}
        <YesNo label="¿Comes muy deprisa?" value={form.eatsTooFast} onChange={v => set('eatsTooFast', v)} />
        <SupplementsTable rows={form.supplements} onChange={v => set('supplements', v)} />
        <TextField label="¿Tendencia a ganar o perder peso?" value={form.weightTendency} onChange={v => set('weightTendency', v)} placeholder="Descríbelo brevemente…" />
        <div className="grid grid-cols-3 gap-3">
          <NumberField label="Cuello" value={form.neckCm} onChange={v => set('neckCm', v)} unit="cm" min={0} />
          <NumberField label="Cintura" value={form.waistCm} onChange={v => set('waistCm', v)} unit="cm" min={0} />
          <NumberField label="Cadera" value={form.hipCm} onChange={v => set('hipCm', v)} unit="cm" min={0} />
        </div>
      </Section>

      {/* ── COMIDAS ──────────────────────────────────────────────────── */}
      <Section icon="schedule" title="Comidas">
        <div className="space-y-2">
          <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Número de ingestas</p>
          <div className="flex gap-2">
            {CONTEOS_COMIDAS.map(n => (
              <button key={n} type="button" onClick={() => changeMealCount(n)}
                className={`flex-1 py-2 rounded-control font-mono text-body-s font-bold border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                  form.mealCount === n
                    ? 'bg-accent text-on-accent border-transparent'
                    : 'bg-transparent text-ink-2 border-hairline hover:text-ink hover:border-hairline'
                }`}>
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Ingestas y tupper</p>
          <div className="divide-y divide-hairline rounded-surface overflow-hidden border border-hairline">
            {form.meals.map((meal, i) => (
              // La clave lleva el índice porque con seis comidas Cena y Recena
              // comparten franja (`intakeType: 5`) y la clave se repetía.
              <div key={`${meal.intakeType}-${i}`} className="flex items-center gap-3 px-4 py-3 bg-bg">
                <Icon name={INTAKE_ICONS[meal.intakeType]} size="m" className="text-ink-3" />
                <span className="flex-1 font-sans text-label text-ink">{meal.name}</span>
                <button type="button" onClick={() => toggleTupper(i)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-control font-mono text-caption font-bold border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                    meal.needsTupper
                      ? 'bg-data/15 border-data/40 text-data'
                      : 'bg-raised border-hairline text-ink-3 hover:text-ink-2 hover:border-hairline'
                  }`}>
                  <span className="material-symbols-outlined" style={{ fontSize: '12px' }}>lunch_dining</span>
                  Tupper
                </button>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* ── COCINA ───────────────────────────────────────────────────── */}
      <Section icon="soup_kitchen" title="Cocina">
        {/* "Nivel de cocina" y las variedades de desayuno/almuerzo se
            preguntaban aquí y no las leía nadie — ver el comentario en
            OnboardingData (types.ts). Retiradas el 2026-09-05. */}
        <SliderField
          label="Tiempo máximo por receta"
          min={5} max={90} step={5} value={form.cookingMaxTime}
          onChange={v => set('cookingMaxTime', v)}
          unit=" min"
          minLabel="5 min"
          maxLabel="90 min"
        />
        <SliderField
          label="Variedad del menú semanal generado"
          min={1} max={5} value={form.menuVariety}
          onChange={v => set('menuVariety', v)}
          minLabel="Prefiero repetir, más sencillo"
          maxLabel="Prefiero mucha variedad"
        />
        <YesNo label="¿Quieres recetas rápidas de supervivencia en tu menú?" value={form.quiereRapidas} onChange={v => set('quiereRapidas', v)} />
        <YesNo label="¿Prefieres cocinar todo de una vez para la semana (batch cooking)?" value={form.batchCookingPreferred} onChange={v => set('batchCookingPreferred', v)} />

        <div>
          <span className="block font-sans text-caption text-ink-2 uppercase tracking-wider mb-2">Tipos de comida que prefieres</span>
          <p className="font-sans text-caption text-ink-3 mb-2">
            Toca: neutral → <span className="text-accent-ink">priorizar</span> → <span className="text-danger">evitar</span>. Guía las recetas del menú generado.
          </p>
          <div className="flex flex-wrap gap-2">
            {DISH_TYPES.filter(dt => dt.id !== 'otro').map(dt => {
              const pref = form.preferredDishTypes.includes(dt.id);
              const excl = form.excludedDishTypes.includes(dt.id);
              const cls = pref
                ? 'bg-accent border-accent text-on-accent'
                : excl
                  ? 'bg-danger/15 border-danger/40 text-danger line-through'
                  : 'bg-surface border-hairline text-ink-2 hover:text-ink';
              const cycle = () => {
                if (pref) { set('preferredDishTypes', form.preferredDishTypes.filter(x => x !== dt.id)); set('excludedDishTypes', [...form.excludedDishTypes, dt.id]); }
                else if (excl) { set('excludedDishTypes', form.excludedDishTypes.filter(x => x !== dt.id)); }
                else { set('preferredDishTypes', [...form.preferredDishTypes, dt.id]); }
              };
              return (
                <button type="button" key={dt.id} onClick={cycle}
                  className={`flex items-center gap-1 px-3 py-2 rounded-control border font-mono text-caption font-bold transition-[color,background-color,border-color,opacity,transform,box-shadow] ${cls}`}>
                  <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>{dt.icon}</span>
                  {dt.label}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ── ENTRENAMIENTO ────────────────────────────────────────────── */}
      <Section icon="fitness_center" title="Entrenamiento" complete={!!form.experienceLevel}>
        <PillSelect<ExperienceLevel>
          label="Nivel de experiencia" value={form.experienceLevel} onChange={v => set('experienceLevel', v)}
          options={[
            { value: 'principiante', label: 'Principiante' },
            { value: 'intermedio',   label: 'Intermedio'   },
            { value: 'avanzado',     label: 'Avanzado'     },
          ]}
        />
        <TagInput label="Ejercicios favoritos" placeholder="p.ej. sentadilla, press banca…"
          tags={form.favoriteExercises} onChange={v => set('favoriteExercises', v)} />
        <TagInput label="Ejercicios que prefieres evitar" placeholder="p.ej. remo con barra…"
          tags={form.hatedExercises} onChange={v => set('hatedExercises', v)} />
        <div className="space-y-2">
          <p className="font-mono text-caption text-ink-2 uppercase tracking-wide">Lesiones / limitaciones</p>
          <textarea rows={3} value={form.injuries} onChange={e => set('injuries', e.target.value)}
            placeholder="p.ej. rodilla derecha operada (menisco)…"
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
        <PillSelect<ProgressFrequency>
          label="¿Cada cuánto progresas?" value={form.progressFrequency} onChange={v => set('progressFrequency', v)}
          options={[
            { value: 'cada_semana',          label: 'Cada semana' },
            { value: 'cada_varias_semanas',  label: 'Cada varias semanas' },
            { value: 'con_dificultad',       label: 'Con dificultad' },
          ]}
        />
        <PillSelect<TechniqueLevel>
          label="Ejecución técnica" value={form.techniqueLevel} onChange={v => set('techniqueLevel', v)}
          options={[
            { value: 'mala',       label: 'Mala' },
            { value: 'regular',    label: 'Regular' },
            { value: 'buena',      label: 'Buena' },
            { value: 'muy_buena',  label: 'Muy buena' },
          ]}
        />
        <SliderField label="Motivación actual" min={1} max={10} value={form.currentMotivation} onChange={v => set('currentMotivation', v)} />
        <div className="space-y-2">
          <p className="font-sans text-caption text-ink-2 uppercase tracking-wide">Grupos musculares o ejercicios a mejorar</p>
          <textarea rows={2} value={form.muscleGroupsToImprove} onChange={e => set('muscleGroupsToImprove', e.target.value)}
            className={`${FIELD} resize-none placeholder:text-ink-3`} />
        </div>
        <YesNo label="¿Te mantienes activo en tus días de descanso?" value={form.restDayActive} onChange={v => set('restDayActive', v)} />
        {form.restDayActive && (
          <div className="pl-3 border-l-2 border-hairline">
            <TextField label="¿Cómo?" value={form.restDayActiveDetail} onChange={v => set('restDayActiveDetail', v)} />
          </div>
        )}
        <NumberField label="Horas sentado al día" value={form.sittingHoursPerDay} onChange={v => set('sittingHoursPerDay', v)} unit="h" min={0} max={24} />
        <TextField label="Motivo del nivel de estrés" value={form.stressReason} onChange={v => set('stressReason', v)} placeholder="Complementa a la valoración detallada de más abajo…" />
      </Section>

      {/* ── DESCANSO ─────────────────────────────────────────────────── */}
      <Section icon="bedtime" title="Descanso">
        <CheckboxGroup
          label="Si tu descanso es deficitario, ¿por qué?"
          options={['Te cuesta dormir', 'Estrés', 'Pensamientos', 'Ansiedad', 'Duermes pero no descansas']}
          values={form.sleepDeficitCauses}
          onChange={v => set('sleepDeficitCauses', v)}
        />
        <PillSelect<SleepRoutineOrScreen>
          label="Antes de dormir, ¿rutina o pantalla?" value={form.sleepRoutineOrScreen} onChange={v => set('sleepRoutineOrScreen', v)}
          options={[
            { value: 'rutina',  label: 'Rutina' },
            { value: 'pantalla', label: 'Pantalla' },
          ]}
        />
        <YesNo label="¿Medicación para conciliar el sueño?" value={form.sleepMedication} onChange={v => set('sleepMedication', v)} />
        {form.sleepMedication && (
          <div className="pl-3 border-l-2 border-hairline">
            <TextField label="¿Cuál?" value={form.sleepMedicationDetail} onChange={v => set('sleepMedicationDetail', v)} />
          </div>
        )}
      </Section>

      {/* ── VALORACIÓN DETALLADA (template questions) ────────────────── */}
      {template.length > 0 && (
        <div className="space-y-4">
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest flex items-center gap-2">
            <Icon name="tune" size="s" className="text-ink-3" />
            Valoración detallada
          </p>
          {(['entrenamiento', 'nutricion', 'descanso'] as OnboardingSection[]).map(section => {
            const questions = template.filter(q => q.section === section);
            if (questions.length === 0) return null;
            const meta = SECTION_META[section];
            return (
              <React.Fragment key={section}>
                <Section icon={meta.icon} title={meta.label}>
                  <div className="space-y-4">
                    {questions.map(q => (
                      <div key={q.id} className="space-y-2 border-b border-hairline pb-3 last:border-0 last:pb-0">
                        <p className="font-sans text-caption text-ink-2 uppercase">{q.label}</p>
                        {renderAnswer(q)}
                      </div>
                    ))}
                  </div>
                </Section>
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* ── Actions ──────────────────────────────────────────────────── */}
      <div className="flex gap-3">
        <Button onClick={handleSave} loading={saving} variant="primary" fullWidth>
          {isFirstTime ? 'Guardar y empezar' : 'Guardar cambios'}
        </Button>
        {onCancel && (
          <Button onClick={onCancel} variant="secondary">
            Cancelar
          </Button>
        )}
      </div>
    </div>
  );
}
