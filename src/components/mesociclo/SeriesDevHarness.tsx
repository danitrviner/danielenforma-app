import React from 'react';
import { MUSCLE_ORDER, type MuscleGroup, type MuscleGroupConfig, type TemplateStage, type WorkoutExercise } from '../../types';
import MesocycleManager from '../MesocycleManager';
import { mesoDesdeEtapa, LUNES_DE_PLANTILLA } from '../../utils/plantillaMeso';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas de las series distintas dentro de un ejercicio (24-11-2026)
   — ruta `/dev/series`, solo en desarrollo. Es el editor de mesociclos real
   (modo plantilla, sin sesión) con un día sembrado: el press inclinado lleva
   2 series a RIR 0 y las 2 últimas al fallo, con drop set en la última.
   ═══════════════════════════════════════════════════════════════════════════ */

const SERIES: Partial<Record<MuscleGroup, number>> = { pecho: 12, dorsal: 12, triceps: 8, deltoide_lat: 10, deltoide_ant: 6, cuadriceps: 10, isquios: 8, gluteo: 8 };
const ej = (exerciseId: string, order: number, sets: number, reps: string, rir: number, muscleGroup: MuscleGroup, extra: Partial<WorkoutExercise> = {}): WorkoutExercise =>
  ({ exerciseId, order, sets, reps, rir, restSeconds: 120, muscleGroup, ...extra });

const ETAPA: TemplateStage = {
  id: 'st-series', name: 'Acumulación', weeks: 6, daysPerWeek: 3, splitId: '3-push-pull-legs',
  groups: Object.fromEntries(MUSCLE_ORDER.map(g => [g, { series: SERIES[g] ?? 0, priority: 'media' }])) as Record<MuscleGroup, MuscleGroupConfig>,
  days: [{
    id: 'd1', name: 'Empuje',
    exercises: [
      ej('Press inclinado en máquina', 0, 4, '8-10', 0, 'pecho', {
        setGroups: [{ sets: 2, reps: '8-10', rir: 0 }, { sets: 2, reps: '8-10', rir: 0, alFallo: true }],
        technique: 'dropset', tecnicaAjustes: { series: 'ultima' },
      }),
      // Top set + 2 back-off al 10 % (14-12-2026).
      ej('Press militar con mancuernas', 1, 3, '8-10', 1, 'deltoide_ant', {
        setGroups: [{ sets: 1, reps: '5-6', rir: 1, tipo: 'top' }, { sets: 2, reps: '8-10', rir: 1, tipo: 'backoff' }],
      }),
      ej('Elevaciones laterales en polea', 2, 3, '12-15', 1, 'deltoide_lat'),
    ],
  }],
};

export default function SeriesDevHarness() {
  return (
    <div className="min-h-screen bg-bg text-ink p-4 sm:p-8 space-y-6">
      <MesocycleManager
        coachId="dev"
        plantilla={{
          meso: mesoDesdeEtapa(ETAPA, { id: 'plantilla-series', athleteId: '', number: 1, startDate: LUNES_DE_PLANTILLA }, true),
          onGuardar: () => undefined,
        }}
      />
    </div>
  );
}
