import React, { useState } from 'react';
import type { Exercise, WorkoutExercise } from '../types';
import ExerciseConfigEditor from './ExerciseConfigEditor';
import ExerciseCard from './training/ExerciseCard';
import { nuevaSerieVacia } from './training/setInput';
import { expandSetGroups } from '../utils/setGroups';
import {
  cambiarEjercicio, detalleDelSustituto, sustitutosOfrecidos, type EstiloCambio,
} from '../utils/cambioDeEjercicio';

/* Banco de pruebas de las variantes de un ejercicio (ruta /dev/variantes,
   14-12-2026). Arriba, el chip «Variantes» del coach con el editor de verdad;
   abajo, la tarjeta del atleta en los tres estilos del botón de cambio para
   que Dani elija. Datos en memoria: no se guarda nada. */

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

function TarjetaAtleta({ pautado, estilo }: { pautado: WorkoutExercise; estilo: EstiloCambio; key?: React.Key }) {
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
      estiloCambio={estilo}
      onCambiar={id => { const e = CATALOGO.find(x => x.id === id); if (e) setHoy(cambiarEjercicio(pautado, e)); }}
      cambiadoDe={hoy ? nombre(pautado.exerciseId) : undefined}
      onDeshacerCambio={() => setHoy(null)}
    />
  );
}

const ESTILOS: { estilo: EstiloCambio; titulo: string; nota: string }[] = [
  { estilo: 'chip', titulo: 'A · Chip «Cambiar»', nota: 'Junto a Historial, mismo tamaño que los demás chips.' },
  { estilo: 'icono', titulo: 'B · Botón redondo', nota: 'Solo el icono ⇄, arriba a la derecha junto al 0/4.' },
  { estilo: 'linea', titulo: 'C · Línea bajo la cabecera', nota: '«¿Ocupado? Cambiar por…» con la primera variante.' },
];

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
        <div className="grid gap-6 lg:grid-cols-3">
          {ESTILOS.map(({ estilo, titulo, nota }) => (
            <div key={estilo} className="min-w-0 space-y-2">
              <div>
                <p className="font-sans text-title-s font-bold">{titulo}</p>
                <p className="font-sans text-caption text-ink-3">{nota}</p>
              </div>
              <TarjetaAtleta key={(we.sustitutos ?? []).join()} pautado={we} estilo={estilo} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
