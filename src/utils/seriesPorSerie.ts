import type { TipoDeSerie, WorkoutExercise, WorkoutSetGroup, WorkoutTechnique } from '../types.js';
import { expandSetGroups, syncAggregateFromGroups } from './setGroups.js';
import { seriesAGuardar, seriesConTecnica } from './tecnicaDeSerie.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Series distintas dentro de un ejercicio (24-11-2026)

   Dani: «si tengo 4 series no puedo poner 2 a RIR 0 y las 2 últimas al fallo».
   No hace falta otro dato: lo de cada serie ya cabe en lo que hay.
     · reps y RIR de cada serie → `setGroups` (series seguidas iguales van en
       un mismo bloque); «al fallo» es `alFallo` del bloque (RIR 0 para lo que
       solo lee el número);
     · técnica de cada serie → `technique` + `tecnicaAjustes.series` (E-06):
       sigue habiendo UNA técnica por ejercicio, en las series que se marquen.
   Lo guardado antes se lee igual: sin `setGroups` todas las series son la del
   ejercicio, y sin `tecnicaAjustes` la técnica va en la última.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface Serie {
  reps: string;
  rir: number;
  alFallo: boolean;
  label?: string;
  /** Lleva la técnica del ejercicio (`we.technique`). */
  tecnica: boolean;
  /** Top set / back-off (14-12-2026, utils/topSet.ts); sin campo = normal. */
  tipo?: TipoDeSerie;
  /** Solo back-off: % menos que la top set. */
  bajadaPct?: number;
}

type Lectura = Pick<WorkoutExercise, 'sets' | 'reps' | 'rir' | 'setGroups' | 'technique' | 'tecnicaAjustes'>;

/** Cada serie del ejercicio, en orden. */
export function seriesDe(we: Lectura): Serie[] {
  const filas = expandSetGroups(we);
  const conTecnica = new Set(seriesConTecnica(we, filas.length));
  return filas.map((f, i) => ({
    reps: f.reps,
    rir: f.alFallo ? 0 : f.rir,
    alFallo: !!f.alFallo,
    label: f.label,
    tecnica: conTecnica.has(i + 1),
    ...(f.tipo ? { tipo: f.tipo } : {}),
    ...(f.tipo === 'backoff' && f.bajadaPct != null ? { bajadaPct: f.bajadaPct } : {}),
  }));
}

const mismaPauta = (a: Serie, b: Serie) =>
  a.reps === b.reps && a.alFallo === b.alFallo && (a.alFallo || a.rir === b.rir) && (a.label ?? '') === (b.label ?? '')
  && (a.tipo ?? '') === (b.tipo ?? '') && (a.tipo !== 'backoff' || (a.bajadaPct ?? null) === (b.bajadaPct ?? null));

/** ¿Las series de este ejercicio piden cosas distintas entre sí? (Todas al
 *  fallo no es «distintas»: es la misma pauta en todas.) */
export function seriesDistintas(we: Lectura): boolean {
  const s = seriesDe(we);
  return s.some(x => !mismaPauta(x, s[0]));
}

/**
 * Lo que hay que guardar para dejar el ejercicio con estas series. Series
 * seguidas con la misma pauta van en un bloque; si todas son iguales (y
 * ninguna al fallo) no quedan bloques: el ejercicio vuelve a ser uniforme,
 * como siempre. La técnica se mueve con las series marcadas; sin ninguna, se
 * quita.
 */
export function guardarSeries(we: WorkoutExercise, series: readonly Serie[]): Partial<WorkoutExercise> {
  if (series.length === 0) return {};
  const bloques: WorkoutSetGroup[] = [];
  let ultima: Serie | null = null;
  for (const s of series) {
    if (ultima && mismaPauta(ultima, s)) {
      bloques[bloques.length - 1].sets += 1;
    } else {
      bloques.push({
        ...(s.label ? { label: s.label } : {}),
        sets: 1,
        reps: s.reps,
        rir: s.alFallo ? 0 : s.rir,
        ...(s.alFallo ? { alFallo: true } : {}),
        ...(s.tipo ? { tipo: s.tipo } : {}),
        ...(s.tipo === 'backoff' && s.bajadaPct != null ? { bajadaPct: s.bajadaPct } : {}),
      });
    }
    ultima = s;
  }

  const patch: Partial<WorkoutExercise> = {};
  if (bloques.length === 1 && !bloques[0].alFallo && !bloques[0].label && !bloques[0].tipo) {
    Object.assign(patch, { setGroups: undefined, sets: bloques[0].sets, reps: bloques[0].reps, rir: bloques[0].rir });
  } else {
    const { sets, reps, rir } = syncAggregateFromGroups({ ...we, setGroups: bloques });
    Object.assign(patch, { setGroups: bloques, sets, reps, rir });
  }

  if (we.technique) {
    const marcadas = series.flatMap((s, i) => (s.tecnica ? [i + 1] : []));
    const guardar = seriesAGuardar(marcadas, series.length);
    if (guardar == null) Object.assign(patch, { technique: undefined, tecnicaAjustes: undefined });
    else patch.tecnicaAjustes = { ...(we.tecnicaAjustes ?? {}), series: guardar };
  }
  return patch;
}

/**
 * Técnica de una serie. Hay una por ejercicio: elegir otra en una serie la
 * cambia para todo el ejercicio (y empieza solo en esa serie); `undefined`
 * la quita de esa serie.
 */
export function tecnicaEnSerie(
  we: WorkoutExercise, n: number, tecnica: WorkoutTechnique | undefined,
): Partial<WorkoutExercise> {
  const series = seriesDe(we);
  if (n < 1 || n > series.length) return {};
  if (tecnica && tecnica !== we.technique) {
    const guardar = seriesAGuardar([n], series.length);
    return { technique: tecnica, tecnicaAjustes: guardar ? { series: guardar } : undefined };
  }
  if (!we.technique) return {};
  const nuevas = series.map((s, i) => (i + 1 === n ? { ...s, tecnica: !!tecnica } : s));
  return guardarSeries(we, nuevas);
}

/** Cambia una serie (1 = la primera) y devuelve lo que hay que guardar. */
export function cambiarSerie(we: WorkoutExercise, n: number, cambio: Partial<Serie>): Partial<WorkoutExercise> {
  const series = seriesDe(we);
  if (n < 1 || n > series.length) return {};
  return guardarSeries(we, series.map((s, i) => (i + 1 === n ? { ...s, ...cambio } : s)));
}

/** Pone o quita series al final (copias de la última). */
export function cambiarNumeroDeSeries(we: WorkoutExercise, total: number): Partial<WorkoutExercise> {
  const series = seriesDe(we);
  const n = Math.max(1, Math.min(20, Math.round(total)));
  if (n === series.length) return {};
  const ultima = series[series.length - 1];
  const nuevas = n < series.length
    ? series.slice(0, n)
    : [...series, ...Array.from({ length: n - series.length }, () => ({ ...ultima }))];
  // Si la técnica solo iba en la última, sigue en la última.
  const soloLaUltima = we.technique && (we.tecnicaAjustes?.series ?? 'ultima') === 'ultima';
  if (soloLaUltima) nuevas.forEach((s, i) => { s.tecnica = i === nuevas.length - 1; });
  return guardarSeries(we, nuevas);
}

/** «RIR 0» / «Fallo»: el objetivo de una serie como se escribe. */
export function rirDeSerie(s: Pick<Serie, 'rir' | 'alFallo'>): string {
  return s.alFallo ? 'Fallo' : `RIR ${s.rir}`;
}
