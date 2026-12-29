import type { WorkoutLog } from '../types.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Errores al apuntar el peso (29-12-2026)

   Un «4» donde iba «40» (o un «400») hunde o dispara el 1RM estimado de ese
   ejercicio, y el motor lo cuenta como una caída o como un récord. En la
   revisión eso es una alarma falsa o, peor, una felicitación falsa.

   Qué se considera error: una serie principal cuyo peso es unas DIEZ veces
   menor o mayor que lo que mueve en ese ejercicio en las sesiones de al lado.
   Un cero de más o de menos; nada más fino que eso (una descarga, un cambio
   de máquina o un día malo no son un factor diez).

   Lo que NO es error aunque lo parezca: un peso que se repite en otras
   sesiones (quien apunta el calentamiento con la barra lo hace siempre).

   Puro. No corrige nada: solo señala, y quien lo lee decide.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface ErrorDeApunte {
  exerciseId: string;
  /** Día de la sesión (YYYY-MM-DD). */
  fecha: string;
  /** Lo apuntado. */
  peso: number;
  /** Lo que suele mover en ese ejercicio (mediana de las sesiones de al lado). */
  habitual: number;
  sentido: 'de_menos' | 'de_mas';
  /** Cuántas series de esa sesión lo llevan. */
  series: number;
}

/** Sesiones de cada lado que sirven de referencia. */
const SESIONES_DE_REFERENCIA = 3;
const MINIMO_DE_REFERENCIAS = 3;
/** Un cero de menos: entre 1/12,5 y 1/8 de lo habitual. Uno de más: entre 8 y 12,5 veces. */
const DE_MENOS: [number, number] = [0.08, 0.125];
const DE_MAS: [number, number] = [8, 12.5];
/** Dos pesos «son el mismo» si difieren menos de esto. */
const MISMO_PESO = 0.15;

function mediana(xs: number[]): number {
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

const parecido = (a: number, b: number): boolean => Math.abs(a - b) <= MISMO_PESO * Math.max(a, b);

export function erroresDeApunte(
  logs: readonly Pick<WorkoutLog, 'date' | 'entries'>[],
  o: { desde: string; hasta: string; ejercicios?: readonly string[] },
): ErrorDeApunte[] {
  const soloEstos = o.ejercicios ? new Set(o.ejercicios) : null;
  // Por ejercicio, sus sesiones en orden: los pesos de las series principales.
  const porEjercicio = new Map<string, { fecha: string; pesos: number[] }[]>();
  for (const log of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of log.entries) {
      if (soloEstos && !soloEstos.has(e.exerciseId)) continue;
      const pesos = e.sets.filter(s => !s.segmento && s.weight > 0 && s.repsDone > 0).map(s => s.weight);
      if (pesos.length === 0) continue;
      const lista = porEjercicio.get(e.exerciseId) ?? [];
      lista.push({ fecha: log.date, pesos });
      porEjercicio.set(e.exerciseId, lista);
    }
  }

  const out: ErrorDeApunte[] = [];
  for (const [exerciseId, sesiones] of porEjercicio) {
    sesiones.forEach((sesion, i) => {
      if (sesion.fecha < o.desde || sesion.fecha > o.hasta) return;
      const vecinas = [
        ...sesiones.slice(Math.max(0, i - SESIONES_DE_REFERENCIA), i),
        ...sesiones.slice(i + 1, i + 1 + SESIONES_DE_REFERENCIA),
      ];
      const deOtras = vecinas.flatMap(s => s.pesos);
      const vistos = new Map<string, ErrorDeApunte>();
      for (const peso of sesion.pesos) {
        // Con poca historia, las demás series de la misma sesión también cuentan.
        const referencia = deOtras.length >= MINIMO_DE_REFERENCIAS
          ? deOtras
          : [...deOtras, ...sesion.pesos.filter(p => !parecido(p, peso))];
        if (referencia.length < MINIMO_DE_REFERENCIAS) continue;
        const habitual = mediana(referencia);
        if (habitual <= 0) continue;
        const razon = peso / habitual;
        const sentido = razon >= DE_MENOS[0] && razon <= DE_MENOS[1] ? 'de_menos'
          : razon >= DE_MAS[0] && razon <= DE_MAS[1] ? 'de_mas' : null;
        if (!sentido) continue;
        // Si ese peso sale también en otra sesión, es costumbre (calentamiento), no un dedo.
        if (deOtras.some(p => parecido(p, peso))) continue;
        const clave = `${sentido}_${peso}`;
        const previo = vistos.get(clave);
        if (previo) previo.series++;
        else vistos.set(clave, { exerciseId, fecha: sesion.fecha, peso, habitual: Math.round(habitual * 10) / 10, sentido, series: 1 });
      }
      out.push(...vistos.values());
    });
  }
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.exerciseId.localeCompare(b.exerciseId));
}

/** Los ejercicios cuyo porcentaje no es de fiar por un apunte así. */
export const ejerciciosConErrorDeApunte = (errores: readonly ErrorDeApunte[]): Set<string> => new Set(errores.map(e => e.exerciseId));
