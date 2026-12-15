import type { Exercise, MuscleGroup } from '../types.js';
import { parsearEsfuerzo, parsearReps, type MotorCdg } from './cdg/motor.js';
import { ZONAS_IEM, iemPorZona, type ZonaIem } from './cdg/zonas.js';
import { normalizarTexto as normTexto } from './busqueda.js';

/* Ejercicios equivalentes a uno dado, ordenados por el estímulo que dan a su
   zona. Lo comparten la tool del asistente `get_alternativas_ejercicio`
   (ai/tools/cdg.ts) y el chip «Cambio» del editor de rutinas del coach
   (08-12-2026), que es donde se elige el sustituto fijo de cada ejercicio.

   Mismo grupo muscular, de fuerza y con material que el atleta tiene (sin
   material declarado, todo vale). Con el catálogo CDG se ordenan por el IEM
   que dan a la zona en una serie de referencia (8-12 a RIR 1); sin él, en el
   orden del catálogo. */

export function zonaDeGrupo(grupo: MuscleGroup | undefined): ZonaIem | undefined {
  return grupo ? ZONAS_IEM.find(z => (z.grupos as readonly string[]).includes(grupo))?.clave : undefined;
}

export interface FichaDeEstimulo {
  IF: number;
  /** IEM que da a la zona del grupo (o el total si el grupo no tiene zona). */
  iemZona: number;
  masCargada: { nombre: string; valor: number } | null;
  /** Estrés en la articulación que se quiere evitar (0 sin `evitar`). */
  evitada: number;
}

export interface Alternativa<E extends Exercise = Exercise> {
  e: E;
  /** `null` sin catálogo CDG o sin vínculo con él. */
  f: FichaDeEstimulo | null;
}

export interface OpcionesDeAlternativas<E extends Exercise> {
  original: E;
  ejercicios: readonly E[];
  /** Material del atleta (alta). Vacío = no filtra. */
  material?: readonly string[];
  motor?: MotorCdg | null;
  /** Articulación que se quiere cargar menos (texto libre, p. ej. «hombro»). */
  evitar?: string;
  max?: number;
}

export function fichaDeEstimulo(motor: MotorCdg | null | undefined, e: Pick<Exercise, 'cdgNombre'>, zona: ZonaIem | undefined, evitar = ''): FichaDeEstimulo | null {
  if (!motor || !e.cdgNombre || !motor.existe(e.cdgNombre)) return null;
  const r = motor.calcularSerie({ exerciseName: e.cdgNombre, rpe: parsearEsfuerzo(1, '1x1', 'RIR')[0], repetitions: parsearReps('8-12') });
  const art = motor.articulaciones.map((n, i) => ({ nombre: n, valor: r.estresArticular[i] ?? 0 }));
  const masCargada = art.reduce<{ nombre: string; valor: number } | null>((m, a) => (a.valor > 0.005 && (!m || a.valor > m.valor) ? a : m), null);
  const ev = normTexto(evitar);
  const evitada = ev ? art.filter(a => normTexto(a.nombre).includes(ev)).reduce((s, a) => s + a.valor, 0) : 0;
  return { IF: r.IF, iemZona: zona ? iemPorZona(motor, r.IEM)[zona] : r.IEM.reduce((a, v) => a + v, 0), masCargada, evitada };
}

export function alternativasDeEjercicio<E extends Exercise>(o: OpcionesDeAlternativas<E>): {
  original: FichaDeEstimulo | null;
  alternativas: Alternativa<E>[];
} {
  const { original, ejercicios, motor } = o;
  const material = (o.material ?? []).map(normTexto);
  const disponible = (e: E) => !e.equipment?.length || material.length === 0
    || e.equipment.every(m => material.some(x => x.includes(normTexto(m)) || normTexto(m).includes(x)));
  const evitar = o.evitar ? normTexto(o.evitar) : '';
  const max = o.max ?? 8;
  const zona = zonaDeGrupo(original.muscleGroup);
  const fOriginal = fichaDeEstimulo(motor, original, zona, evitar);
  if (!original.muscleGroup) return { original: fOriginal, alternativas: [] };

  const alternativas = ejercicios
    .filter(e => e.id !== original.id && e.type === 'fuerza' && e.muscleGroup === original.muscleGroup && disponible(e))
    .map(e => ({ e, f: fichaDeEstimulo(motor, e, zona, evitar) }))
    // Con una articulación que evitar y motor: solo los que la cargan claramente menos que el original.
    .filter(({ f }) => !evitar || !fOriginal || !f || fOriginal.evitada <= 0.005 || f.evitada <= fOriginal.evitada * 0.6)
    .sort((a, b) => (b.f?.iemZona ?? -1) - (a.f?.iemZona ?? -1))
    .slice(0, max);
  return { original: fOriginal, alternativas };
}
