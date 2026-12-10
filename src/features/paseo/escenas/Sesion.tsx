import React, { useState } from 'react';
import { prefillWorkoutSets } from '../../../utils/setPrefill';
import { nuevaSerieVacia, type SetInput } from '../../../components/training/setInput';
import WorkoutSessionPlayer from '../../../components/training/WorkoutSessionPlayer';
import { PERFIL } from '../datos/atleta';
import { ASIGNACION_HOY, EJERCICIOS, REGISTROS, SESION_HOY, VEZ_ANTERIOR } from '../datos/entreno';

/* La sesión de entreno del paseo: el reproductor REAL, con la sesión de
   ejemplo y el estado en memoria (lo mismo que hace TrainingScreen, sin
   guardar nada). `pagina` es el ejercicio que se enseña; `hechas`, cuántas
   series de ese ejercicio llegan ya marcadas, para enseñar lo que aparece al
   final (las bajadas del drop set, las miniseries, la tarjeta de cierre). */

interface Props {
  pagina?: number;
  hechas?: number;
  /** La sesión entera hecha y el resumen final abierto. */
  fin?: boolean;
}

function seriesIniciales(pagina: number, hechas: number): SetInput[][] {
  const tabla = prefillWorkoutSets(SESION_HOY, VEZ_ANTERIOR) as SetInput[][];
  return tabla.map((ejercicio, i) => {
    // Los ejercicios anteriores al que se enseña, hechos: así la barra de
    // progreso de la sesión cuenta lo que contaría de verdad.
    if (i < pagina) return ejercicio.map(s => ({ ...s, done: true }));
    if (i > pagina) return ejercicio;
    let principales = 0;
    return ejercicio.map(s => {
      if (s.segmento) return s;
      principales++;
      return principales <= hechas ? { ...s, done: true } : s;
    });
  });
}

export default function Sesion({ pagina = 0, hechas = 0, fin = false }: Props) {
  const [sets, setSets] = useState(() => seriesIniciales(fin ? SESION_HOY.exercises.length : pagina, hechas));
  const [cansancio, setCansancio] = useState<number | undefined>(undefined);
  const [notas, setNotas] = useState<string[]>(() => SESION_HOY.exercises.map(() => ''));
  const [quePararon, setQuePararon] = useState<(string | undefined)[]>([]);
  const [molestias, setMolestias] = useState<(number | undefined)[]>([]);

  return (
    <WorkoutSessionPlayer
      profile={PERFIL}
      activeAssignment={ASIGNACION_HOY}
      activeWorkout={SESION_HOY}
      paginaInicial={fin ? SESION_HOY.exercises.length - 1 : pagina}
      playerSets={sets}
      updateSet={(exIdx, sIdx, field, value) => setSets(prev => prev.map((ex, i) => (i !== exIdx ? ex
        : ex.map((s, j) => (j === sIdx ? { ...s, [field]: value } : s)))))}
      addSetRow={(exIdx, segmentoDe) => setSets(prev => prev.map((ex, i) => (i === exIdx ? [...ex, nuevaSerieVacia(true, segmentoDe)] : ex)))}
      prevEntries={VEZ_ANTERIOR}
      exerciseNoteInputs={notas}
      updateExerciseNote={(exIdx, v) => setNotas(prev => prev.map((n, i) => (i === exIdx ? v : n)))}
      quePararon={quePararon}
      marcarQueParo={(exIdx, motivo) => setQuePararon(prev => { const n = [...prev]; n[exIdx] = motivo; return n; })}
      preguntarQueParo={SESION_HOY.exercises.map(() => true)}
      molestias={molestias}
      marcarMolestia={(exIdx, v) => setMolestias(prev => { const n = [...prev]; n[exIdx] = v; return n; })}
      comoLlega="bien"
      getExercise={id => EJERCICIOS.find(e => e.id === id)}
      getPersonalNote={() => undefined}
      logs={REGISTROS}
      exerciseProgressById={new Map()}
      handleFinish={() => {}}
      isFinishing={false}
      canFinish={sets.some(ex => ex.some(s => s.done))}
      sessionStartedAt={null}
      celebration={fin ? { isFirstEver: false, totalSets: 16, prs: [], durationSeg: 64 * 60, tonnage: 9840 } : null}
      cansancioAlSalir={cansancio}
      onCansancioAlSalir={setCansancio}
      dismissCelebration={() => {}}
      cerrarPlayer={() => {}}
      sameDayCardio={null}
      onMarkActionDone={() => {}}
    />
  );
}
