import React, { useState } from 'react';
import type { Exercise, WorkoutExercise } from '../types';
import ExerciseConfigEditor from './ExerciseConfigEditor';
import ExerciseCard from './training/ExerciseCard';
import { nuevaSerieVacia } from './training/setInput';
import { expandSetGroups } from '../utils/setGroups';
import {
  cambiarEjercicio, detalleDelSustituto, sustitutosOfrecidos,
} from '../utils/cambioDeEjercicio';

/* Banco de pruebas de las variantes de un ejercicio (ruta /dev/variantes,
   14-12-2026). Arriba, el chip «Variantes» del coach con el editor de verdad;
   abajo, la tarjeta del atleta con el botón redondo de cambio (el que eligió
   Dani). Datos en memoria: no se guarda nada. */

const CATALOGO = [
  { id: 'remo-t', name: 'Remo en T', type: 'fuerza', muscleGroup: 'dorsal', equipment: ['Barra T'] },
  { id: 'remo-seal', name: 'Remo Seal (trapecio)', type: 'fuerza', muscleGroup: 'dorsal', equipment: ['Banco', 'Barra'] },
  { id: 'remo-manc', name: 'Remo con mancuerna a una mano', type: 'fuerza', muscleGroup: 'dorsal', equipment: ['Mancuernas'] },
  { id: 'remo-maq', name: 'Remo en máquina pecho apoyado', type: 'fuerza', muscleGroup: 'dorsal', equipment: ['Máquina'] },
  { id: 'jalon', name: 'Jalón al pecho', type: 'fuerza', muscleGroup: 'dorsal', equipment: ['Polea'] },
  { id: 'jalon-unilat', name: 'Jalón unilateral en polea', type: 'fuerza', muscleGroup: 'dorsal', equipment: ['Polea'] },
] as unknown as Exercise[];

const BASE: WorkoutExercise = {
  exerciseId: 'remo-t', order: 0, sets: 4, reps: '8-10', rir: 2, restSeconds: 120,
  sustitutos: ['remo-seal', 'remo-manc'],
};

const nombre = (id: string) => CATALOGO.find(e => e.id === id)?.name ?? id;

function TarjetaAtleta({ pautado }: { pautado: WorkoutExercise; key?: React.Key }) {
  const [hoy, setHoy] = useState<WorkoutExercise | null>(null);
  const we = hoy ?? pautado;
  const variantes = hoy ? undefined : sustitutosOfrecidos(pautado, CATALOGO).map(e => ({
    id: e.id, nombre: e.name,
    detalle: detalleDelSustituto(e, e.id === 'remo-manc' ? { sets: [{ weight: 30, repsDone: 9, rir: 2 }] } : undefined),
  }));
  return (
    <ExerciseCard
      we={we}
      exIdx={0}
      ex={CATALOGO.find(e => e.id === we.exerciseId)}
      exSets={expandSetGroups(we).map(() => nuevaSerieVacia())}
      prevEntry={undefined}
      personalNote={undefined}
      isVideoOpen={false}
      onToggleVideo={() => {}}
      onOpenHistory={() => {}}
      onUpdateSet={() => {}}
      onMarkDone={() => {}}
      onAddRow={() => {}}
      noteValue=""
      onNoteChange={() => {}}
      restTimer={null}
      onSkipRest={() => {}}
      onAddRestSeconds={() => {}}
      variantes={variantes?.length ? variantes : undefined}
      onCambiar={id => { const e = CATALOGO.find(x => x.id === id); if (e) setHoy(cambiarEjercicio(pautado, e)); }}
      cambiadoDe={hoy ? nombre(pautado.exerciseId) : undefined}
      onDeshacerCambio={() => setHoy(null)}
    />
  );
}

export default function VariantesDevHarness() {
  const [we, setWe] = useState<WorkoutExercise>(BASE);
  return (
    <div className="min-h-screen bg-bg text-ink p-4 sm:p-8 space-y-8">
      <header>
        <h1 className="font-display text-title-l font-black uppercase">Variantes de un ejercicio</h1>
        <p className="font-sans text-body-s text-ink-3">Banco de pruebas: nada se guarda.</p>
      </header>

      <section className="space-y-2 max-w-3xl">
        <h2 className="font-mono text-caption text-ink-2 uppercase tracking-wider">Coach · Programación (abre el chip «Variantes»)</h2>
        <div className="bg-surface border border-hairline rounded-surface p-3">
          <p className="font-sans text-title-s font-semibold mb-2">{nombre(we.exerciseId)}</p>
          <ExerciseConfigEditor we={we} onChange={patch => setWe(prev => ({ ...prev, ...patch }))} ejercicios={CATALOGO} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-mono text-caption text-ink-2 uppercase tracking-wider">Atleta · Entreno (pulsa el botón de cambio)</h2>
        <div className="max-w-md min-w-0">
          <TarjetaAtleta key={(we.sustitutos ?? []).join()} pautado={we} />
        </div>
      </section>
    </div>
  );
}
