import { describe, expect, it } from 'vitest';
import { WorkoutExercise, WorkoutEntryLog, WorkoutLog } from '../types';
import { entradasDeLaUltimaVez, prefillWorkoutSets } from './setPrefill';
import { sugerirCarga, consejoEnVivo, rangoDeReps, saltoReal, pasoDeSubida, veredictoDeSerie, serieDeReferencia, repsAlRirPautado, sesionesPreviasDe, topeDeMaquina } from './cargaSugerida';

const we: WorkoutExercise = { exerciseId: 'press', order: 0, sets: 3, reps: '8-12', rir: 2, restSeconds: 120 };
const log = (sets: [number, number, number][]): WorkoutEntryLog => ({
  exerciseId: 'press', sets: sets.map(([weight, repsDone, rir]) => ({ weight, repsDone, rir })),
});

describe('carga sugerida (doble progresión)', () => {
  it('lee rangos de repeticiones', () => {
    expect(rangoDeReps('8-12')).toEqual({ min: 8, max: 12 });
    expect(rangoDeReps('10')).toEqual({ min: 10, max: 10 });
    expect(rangoDeReps('AMRAP')).toBeNull();
  });

  it('sube 2,5 kg en las series que llegaron al tope con el RIR pautado', () => {
    const r = sugerirCarga(we, log([[60, 12, 2], [60, 12, 2], [60, 12, 3]]));
    expect(r.series).toEqual([{ peso: 62.5, reps: 8 }, { peso: 62.5, reps: 8 }, { peso: 62.5, reps: 8 }]);
    expect(r.resumen).toContain('62,5 kg');
  });

  it('no sube si no llegó al tope o si fue más duro de lo pautado', () => {
    const r = sugerirCarga(we, log([[60, 11, 2], [60, 12, 1], [60, 12, 2]]));
    expect(r.series).toEqual([null, null, { peso: 62.5, reps: 8 }]);
    expect(r.resumen).toContain('1 de 3');
  });

  it('+1 kg con cargas ligeras', () => {
    expect(sugerirCarga(we, log([[12, 12, 2], [12, 12, 2], [12, 12, 2]])).series[0]).toEqual({ peso: 13, reps: 8 });
  });

  it('nunca sube una serie hecha al fallo, ni sin sesión previa', () => {
    const fallo: WorkoutEntryLog = { exerciseId: 'press', sets: [{ weight: 60, repsDone: 12, rir: 2, alFallo: true }] };
    expect(sugerirCarga({ ...we, sets: 1 }, fallo).series).toEqual([null]);
    expect(sugerirCarga(we, undefined).resumen).toBeNull();
  });

  it('las bajadas de la última vez no se cuentan como series', () => {
    const previa: WorkoutEntryLog = { exerciseId: 'press', sets: [
      { weight: 60, repsDone: 12, rir: 2 },
      { weight: 48, repsDone: 12, rir: 2, segmento: true, segmentoDe: 1 },
      { weight: 60, repsDone: 10, rir: 2 },
      { weight: 60, repsDone: 12, rir: 2 },
    ] };
    expect(sugerirCarga(we, previa).series).toEqual([{ peso: 62.5, reps: 8 }, null, { peso: 62.5, reps: 8 }]);
  });

  it('F7a: en descarga, puente y vuelta de parón no se sugiere subir aunque tocara', () => {
    const previa = log([[60, 12, 2], [60, 12, 2], [60, 12, 3]]);
    expect(sugerirCarga(we, previa).series[0]).toEqual({ peso: 62.5, reps: 8 });
    for (const semana of ['descarga', 'puente', 'paron'] as const) {
      const r = sugerirCarga(we, previa, undefined, semana);
      expect(r.series).toEqual([null, null, null]);
      expect(r.resumen).toBeNull();
    }
    // Una semana normal (null) se comporta como siempre.
    expect(sugerirCarga(we, previa, undefined, null).series[0]).toEqual({ peso: 62.5, reps: 8 });
  });

  it('F19: con menos series la última vez, las de más se comparan con la última serie con repeticiones', () => {
    // Venía de una descarga (2 series) y hoy tocan 3: la tercera sigue a la segunda.
    const r = sugerirCarga(we, log([[60, 11, 2], [60, 12, 2]]));
    expect(r.series).toEqual([null, { peso: 62.5, reps: 8 }, { peso: 62.5, reps: 8 }]);
    expect(sugerirCarga(we, log([[60, 12, 2], [60, 10, 2]])).series).toEqual([{ peso: 62.5, reps: 8 }, null, null]);
  });
});

describe('veredictoDeSerie — el criterio único de «toca subir»', () => {
  const pauta = { reps: '8-12', rir: 2 };
  const serie = (weight: number, repsDone: number, rir: number, alFallo = false) => ({ weight, repsDone, rir, alFallo });

  it('sube solo en el tope, con el RIR pautado o más y sin fallo', () => {
    expect(veredictoDeSerie(serie(60, 12, 2), pauta)).toEqual({ que: 'subir', peso: 62.5, reps: 8 });
    expect(veredictoDeSerie(serie(60, 11, 3), pauta)).toBeNull();          // no llegó al tope
    expect(veredictoDeSerie(serie(60, 12, 1), pauta)).toBeNull();          // más justo de lo pautado
    expect(veredictoDeSerie(serie(60, 13, 2, true), pauta)).toBeNull();    // al fallo
    expect(veredictoDeSerie(serie(0, 12, 2), pauta)).toBeNull();           // peso corporal: no hay carga que subir
    expect(veredictoDeSerie(undefined, pauta)).toBeNull();
    expect(veredictoDeSerie(serie(60, 12, 2), { reps: 'AMRAP', rir: 2 })).toBeNull();
  });

  it('en el tope siempre sube, aunque el historial enseñe saltos grandes (21-12-2026)', () => {
    // Remo en máquina: pasó de 20 a 25 kg, pero la máquina tiene placas de 1,25.
    expect(veredictoDeSerie(serie(25, 12, 2), { reps: '10-12', rir: 2 }, 5)).toEqual({ que: 'subir', peso: 27.5, reps: 10 });
    expect(veredictoDeSerie(serie(25, 12, 2), { reps: '10-12', rir: 2 }, 1.25)).toEqual({ que: 'subir', peso: 26.25, reps: 10 });
    expect(veredictoDeSerie(serie(8, 15, 2), { reps: '12-15', rir: 2 }, 2)).toEqual({ que: 'subir', peso: 9, reps: 12 });
  });
});

describe('serieDeReferencia (F19)', () => {
  const s = (weight: number, repsDone: number) => ({ weight, repsDone });

  it('la misma serie de la última vez, si tiene repeticiones', () => {
    expect(serieDeReferencia([s(60, 10), s(62.5, 8)], 0)).toEqual(s(60, 10));
  });

  it('las filas de más, y las guardadas sin repeticiones, toman la última serie con repeticiones', () => {
    expect(serieDeReferencia([s(60, 10), s(62.5, 8)], 3)).toEqual(s(62.5, 8));
    expect(serieDeReferencia([s(60, 10), s(60, 0), s(60, 9), s(0, 0)], 1)).toEqual(s(60, 9));
    expect(serieDeReferencia([s(60, 10), s(60, 0)], 2)).toEqual(s(60, 10));
  });

  it('sin ninguna serie con repeticiones, lo que hubiera en esa posición', () => {
    expect(serieDeReferencia([], 0)).toBeUndefined();
    expect(serieDeReferencia([s(60, 0)], 0)).toEqual(s(60, 0));
    expect(serieDeReferencia([s(60, 0)], 1)).toBeUndefined();
  });
});

describe('consejoEnVivo', () => {
  const we = { sets: 3, reps: '8-10', rir: 2 } as Parameters<typeof consejoEnVivo>[0];
  const fila = (weight: string, repsDone: string, rir: string, done: boolean) => ({ weight, repsDone, rir, done });

  it('pasarse del rango con margen pide más peso en la siguiente', () => {
    const c = consejoEnVivo(we, [fila('80', '12', '2', true), fila('80', '', '2', false), fila('80', '', '2', false)]);
    expect(c).toMatchObject({ serie: 1, peso: 82.5 });
    expect(c!.texto).toContain('12 reps en 8-10');
  });

  it('F20b: no afirma que le sobraba (el RIR llega prerrellenado)', () => {
    const c = consejoEnVivo(we, [fila('80', '12', '2', true), fila('80', '', '2', false)]);
    expect(c!.texto).toContain('Si te sobraba, sube a 82,5 kg');
    expect(c!.texto).not.toContain('aún te sobraba');
  });

  it('F7a: en descarga, puente y vuelta de parón no pide más peso a mitad de sesión', () => {
    const sets = [fila('80', '12', '2', true), fila('80', '', '2', false)];
    for (const semana of ['descarga', 'puente', 'paron'] as const) {
      expect(consejoEnVivo(we, sets, undefined, semana)).toBeNull();
    }
    expect(consejoEnVivo(we, sets, undefined, null)).not.toBeNull();
  });

  it('dentro del rango, al fallo o con menos margen del pautado: nada', () => {
    expect(consejoEnVivo(we, [fila('80', '10', '2', true), fila('80', '', '2', false)])).toBeNull();
    expect(consejoEnVivo(we, [fila('80', '12', 'fallo', true), fila('80', '', '2', false)])).toBeNull();
    expect(consejoEnVivo(we, [fila('80', '12', '1', true), fila('80', '', '2', false)])).toBeNull();
  });

  it('si la siguiente ya lleva el peso, no insiste', () => {
    expect(consejoEnVivo(we, [fila('80', '12', '2', true), fila('82.5', '', '2', false)])).toBeNull();
  });
});

describe('salto real de carga (P12)', () => {
  const sesion = (pesos: number[]) => ({ entries: [{ exerciseId: 'lat', sets: pesos.map(weight => ({ weight, repsDone: 12, rir: 2 })) }] });

  it('sale de los pesos que ha ido usando; con uno solo no se sabe', () => {
    expect(saltoReal([sesion([8, 8]), sesion([10, 10]), sesion([12])], 'lat')).toBe(2);
    expect(saltoReal([sesion([8, 8])], 'lat')).toBeNull();
    expect(saltoReal([sesion([20]), sesion([25]), sesion([30]), sesion([32.5])], 'lat')).toBe(5);
  });

  it('nunca supone un salto mayor que el estándar; si el historial enseña uno menor, ese', () => {
    expect(pasoDeSubida(25, 5)).toBe(2.5);
    expect(pasoDeSubida(25, 1.25)).toBe(1.25);
    expect(pasoDeSubida(25, null)).toBe(2.5);
    expect(pasoDeSubida(8, 2)).toBe(1);
  });

  it('al llegar al tope sube y no sale el aviso del «salto de golpe»', () => {
    const we = { exerciseId: 'remo', order: 0, sets: 2, reps: '10-12', rir: 2, restSeconds: 90 };
    const previa = { exerciseId: 'remo', sets: [{ weight: 25, repsDone: 12, rir: 2 }, { weight: 25, repsDone: 12, rir: 2 }] };
    const s = sugerirCarga(we, previa, 5);
    expect(s.series).toEqual([{ peso: 27.5, reps: 10 }, { peso: 27.5, reps: 10 }]);
    expect(s.resumen).not.toContain('de golpe');
  });
});

describe('D1a: la referencia al RIR pautado', () => {
  const hecha = (repsDone: number, rir: number, extra: { alFallo?: boolean; rirApuntado?: boolean } = { rirApuntado: true }) =>
    ({ weight: 80, repsDone, rir, ...extra });

  it('el ejemplo de Dani: 10 a RIR 0 con RIR 1 pautado son 9', () => {
    expect(repsAlRirPautado(hecha(10, 0), 1)).toBe(9);
  });

  it('10 a RIR 3 con RIR 1 pautado son 12', () => {
    expect(repsAlRirPautado(hecha(10, 3), 1)).toBe(12);
  });

  it('8 a RIR 1 con RIR 1 pautado se quedan en 8', () => {
    expect(repsAlRirPautado(hecha(8, 1), 1)).toBe(8);
  });

  it('al fallo cuenta como RIR 0, ponga lo que ponga el número', () => {
    expect(repsAlRirPautado(hecha(10, 2, { alFallo: true, rirApuntado: true }), 1)).toBe(9);
  });

  it('nunca baja de 1 repetición', () => {
    expect(repsAlRirPautado(hecha(2, 0), 4)).toBe(1);
  });

  it('sin el RIR apuntado por el atleta no se normaliza: lo hecho tal cual', () => {
    expect(repsAlRirPautado(hecha(10, 0, { rirApuntado: false }), 1)).toBe(10);
    // Registro antiguo, sin la marca.
    expect(repsAlRirPautado(hecha(10, 0, {}), 1)).toBe(10);
    expect(repsAlRirPautado(hecha(10, 0, { alFallo: true }), 1)).toBe(10);
  });

  it('una serie sin repeticiones no se inventa ninguna', () => {
    expect(repsAlRirPautado(hecha(0, 3), 1)).toBe(0);
  });

  describe('«toca subir» se decide a RIR pautado', () => {
    const pauta = { reps: '8-10', rir: 1 };

    it('10 a RIR 3 (pautado 1) son 12: supera el tope del rango y toca subir carga', () => {
      expect(veredictoDeSerie(hecha(10, 3), pauta)).toEqual({ que: 'subir', peso: 82.5, reps: 8 });
    });

    it('9 a RIR 2 (pautado 1) son 10: llega al tope sin haberlo hecho, y sube', () => {
      expect(veredictoDeSerie(hecha(9, 2), pauta)).toEqual({ que: 'subir', peso: 82.5, reps: 8 });
    });

    it('10 a RIR 0 (pautado 1) son 9: en el tope, pero apretando de más — no sube', () => {
      expect(veredictoDeSerie(hecha(10, 0), pauta)).toBeNull();
    });

    it('10 al fallo son 9, no sube; 11 al fallo son 10 a RIR 1, sí', () => {
      expect(veredictoDeSerie(hecha(10, 0, { alFallo: true, rirApuntado: true }), pauta)).toBeNull();
      expect(veredictoDeSerie(hecha(11, 0, { alFallo: true, rirApuntado: true }), pauta)).toEqual({ que: 'subir', peso: 82.5, reps: 8 });
    });

    it('8 a RIR 1 (pautado 1) son 8: se repite la carga', () => {
      expect(veredictoDeSerie(hecha(8, 1), pauta)).toBeNull();
    });

    it('sin apuntar, el criterio de siempre: tope hecho, RIR pautado o más y sin fallo', () => {
      expect(veredictoDeSerie(hecha(10, 1, { rirApuntado: false }), pauta)).toEqual({ que: 'subir', peso: 82.5, reps: 8 });
      // 9 a RIR 3 sin apuntar NO se convierte en 11: se queda en 9, por debajo del tope.
      expect(veredictoDeSerie(hecha(9, 3, { rirApuntado: false }), pauta)).toBeNull();
      expect(veredictoDeSerie(hecha(9, 3, {}), pauta)).toBeNull();
      expect(veredictoDeSerie(hecha(10, 0, {}), pauta)).toBeNull();
      expect(veredictoDeSerie(hecha(12, 0, { alFallo: true }), pauta)).toBeNull();
    });

    it('con cargas ligeras también basta el tope a RIR pautado', () => {
      const ligera = (repsDone: number, rir: number) => ({ weight: 10, repsDone, rir, rirApuntado: true });
      expect(veredictoDeSerie(ligera(9, 1), pauta, 2)).toBeNull();
      expect(veredictoDeSerie(ligera(9, 2), pauta, 2)).toEqual({ que: 'subir', peso: 11, reps: 8 });
    });

    it('la tarjeta lo aplica serie a serie', () => {
      const ej: WorkoutExercise = { exerciseId: 'press', order: 0, sets: 2, reps: '8-10', rir: 1, restSeconds: 120 };
      const previa: WorkoutEntryLog = { exerciseId: 'press', sets: [
        { weight: 80, repsDone: 10, rir: 3, rirApuntado: true },
        { weight: 80, repsDone: 10, rir: 0, rirApuntado: true },
      ] };
      expect(sugerirCarga(ej, previa).series).toEqual([{ peso: 82.5, reps: 8 }, null]);
    });
  });
});

describe('fuera de su gimnasio (17-11-2026)', () => {
  const we: WorkoutExercise = { exerciseId: 'ex1', order: 0, sets: 2, reps: '8-10', rir: 2, restSeconds: 90 };
  const previa: WorkoutEntryLog = { exerciseId: 'ex1', sets: [{ weight: 80, repsDone: 10, rir: 2 }, { weight: 80, repsDone: 10, rir: 2 }] };

  it('no se sugiere subir carga, ni al empezar ni a mitad de sesión', () => {
    expect(sugerirCarga(we, previa).resumen).not.toBeNull();
    expect(sugerirCarga(we, previa, null, null, true)).toEqual({ series: [null, null], resumen: null });
    const filas = [{ weight: '80', repsDone: '12', rir: '2', done: true }, { weight: '80', repsDone: '', rir: '2', done: false }];
    expect(consejoEnVivo(we, filas)).not.toBeNull();
    expect(consejoEnVivo(we, filas, null, null, true)).toBeNull();
  });

  it('el salto real de carga no mira los pesos de las sesiones fuera', () => {
    const logs = [
      { entries: [{ exerciseId: 'ex1', sets: [{ weight: 80, repsDone: 8, rir: 2 }, { weight: 85, repsDone: 8, rir: 2 }] }] },
      { entries: [{ exerciseId: 'ex1', sets: [{ weight: 81, repsDone: 8, rir: 2, fuera: true }, { weight: 82, repsDone: 8, rir: 2, fuera: true }] }] },
    ];
    expect(saltoReal(logs, 'ex1')).toBe(5);
  });
});

describe('microcargas: por debajo de 20 kg, 1,25 para quien usa esa rejilla (23-12-2026)', () => {
  it('pesos de 2,5 en 2,5 o de 1,25 en 1,25: sube 1,25', () => {
    expect(pasoDeSubida(7.5, 2.5)).toBe(1.25);
    expect(pasoDeSubida(17.5, 2.5)).toBe(1.25);
    expect(pasoDeSubida(5, 1.25)).toBe(1.25);
    expect(pasoDeSubida(15, 5)).toBe(1.25);
    expect(pasoDeSubida(6.25, null)).toBe(1.25);
  });
  it('kilos sueltos: sigue de 1 en 1', () => {
    expect(pasoDeSubida(5, 2)).toBe(1);   // la katana: 3 y 5 kg
    expect(pasoDeSubida(8, 1)).toBe(1);
    expect(pasoDeSubida(9, 2.5)).toBe(1);
    expect(pasoDeSubida(5, null)).toBe(1);
  });
  it('un salto más pequeño del historial manda, y desde 20 kg no cambia nada', () => {
    expect(pasoDeSubida(10, 0.5)).toBe(0.5);
    expect(pasoDeSubida(20, 2.5)).toBe(2.5);
    expect(pasoDeSubida(18.75, 1.25) + 18.75).toBe(20);
  });
});

describe('saltoReal no se cree una diferencia suelta de décimas (23-12-2026)', () => {
  const con = (pesos: number[]) => [{ entries: [{ exerciseId: 'x', sets: pesos.map(weight => ({ weight, repsDone: 10, rir: 2 })) }] }];
  it('20, 29,4 y 30 kg: el 0,6 no es un salto', () => {
    expect(saltoReal(con([20, 29.4, 30]), 'x')).toBe(9.4);
    expect(pasoDeSubida(20, saltoReal(con([20, 29.4, 30]), 'x'))).toBe(2.5);
  });
  it('los saltos de placa pequeña sí cuentan', () => {
    expect(saltoReal(con([10, 10.5, 11]), 'x')).toBe(0.5);
    expect(saltoReal(con([20, 21.25, 22.5]), 'x')).toBe(1.25);
  });
});

describe('se sube desde el peso ya superado, no desde el de la última vez (22-12-2026)', () => {
  const we: WorkoutExercise = { exerciseId: 'katana', order: 0, sets: 3, reps: '10-12', rir: 1, restSeconds: 90 };
  const dia = (date: string, series: [number, number][], extra: Partial<WorkoutEntryLog> = {}, fuera = false): WorkoutLog => ({
    id: date, athleteId: 'a', workoutId: 'w', assignmentId: date, date, completedAt: `${date}T10:00:00Z`,
    ...(fuera ? { fuera } : {}),
    entries: [{ exerciseId: 'katana', sets: series.map(([weight, repsDone]) => ({ weight, repsDone, rir: 1 })), ...extra }],
  });
  const HOY = '2026-12-21';
  const sugerir = (logs: WorkoutLog[]) => {
    const previa = entradasDeLaUltimaVez(logs, HOY).find(e => e.exerciseId === 'katana');
    return sugerirCarga(we, previa, saltoReal(logs, 'katana'), null, false, sesionesPreviasDe(logs, 'katana', HOY));
  };
  const cinco = dia('2026-11-30', [[5, 12], [5, 12], [5, 12]]);
  const tres = dia('2026-12-07', [[3, 12], [3, 12], [3, 12]]);

  it('el caso real: 5×12, luego 3×12 → 6 kg, no 4; y la tabla llega igual', () => {
    const r = sugerir([cinco, tres]);
    expect(r.series).toEqual(Array(3).fill({ peso: 6, reps: 10 }));
    expect(r.resumen).toContain('Hace poco ya llegaste al tope de repeticiones con 5 kg');
    expect(r.resumen).toContain('pruebes con 6 kg');
    const logs = [tres, cinco];
    const [filas] = prefillWorkoutSets({ id: 'w', name: 'A', exercises: [we] } as never, entradasDeLaUltimaVez(logs, HOY),
      id => saltoReal(logs, id), null, false, id => sesionesPreviasDe(logs, id, HOY));
    expect(filas.map(f => f.weight)).toEqual(['6', '6', '6']);
  });

  it('serie a serie: cada una sube desde su propio peso superado', () => {
    const r = sugerir([dia('2026-11-30', [[20, 12], [30, 12], [30, 12]]), dia('2026-12-07', [[20, 12], [20, 12], [20, 12]])]);
    expect(r.series.map(s => s?.peso)).toEqual([22.5, 32.5, 32.5]);
  });

  it('un peso más alto con el que NO llegó al tope no cuenta', () => {
    expect(sugerir([dia('2026-11-30', [[5, 9], [5, 9], [5, 9]]), tres]).series[0]).toEqual({ peso: 4, reps: 10 });
  });

  it('si la última vez no llegó al tope, manda esa sesión', () => {
    expect(sugerir([cinco, dia('2026-12-07', [[3, 10], [3, 10], [3, 10]])]).series).toEqual([null, null, null]);
  });

  it('dos sesiones seguidas con menos peso es bajarlo a propósito: no se le devuelve al de antes (23-12-2026)', () => {
    const r = sugerir([dia('2026-11-23', [[5, 12], [5, 12], [5, 12]]), dia('2026-11-30', [[3, 12], [3, 12], [3, 12]]), tres]);
    expect(r.series).toEqual(Array(3).fill({ peso: 4, reps: 10 }));
    expect(r.resumen).toContain('La última vez llegaste al tope');
    expect(sesionesPreviasDe([cinco, dia('2026-11-23', [[6, 12]]), tres], 'katana', HOY)).toHaveLength(1);
  });

  it('no mira más allá de una máquina nueva, una molestia, otro gimnasio o 4 semanas', () => {
    const cuatro = { peso: 4, reps: 10 };
    const series: [number, number][] = [[3, 12], [3, 12], [3, 12]];
    expect(sugerir([cinco, dia('2026-12-07', series, { nuevaReferencia: true })]).series[0]).toEqual(cuatro);
    expect(sugerir([cinco, dia('2026-12-07', series, { queParo: 'molestia', molestia: 5 })]).series[0]).toEqual(cuatro);
    expect(sugerir([cinco, dia('2026-12-07', series, { note: 'El codo izquierdo me dolía un poco' })]).series[0]).toEqual(cuatro);
    expect(sugerir([dia('2026-11-30', [[5, 12], [5, 12], [5, 12]], {}, true), tres]).series[0]).toEqual(cuatro);
    expect(sugerir([dia('2026-11-08', [[5, 12], [5, 12], [5, 12]]), tres]).series[0]).toEqual(cuatro);
  });
});

describe('el tope de la máquina (23-12-2026)', () => {
  const abd: WorkoutExercise = { exerciseId: 'abd', order: 0, sets: 2, reps: '15-20', rir: 1, restSeconds: 90 };
  const dia = (date: string, sets: [number, number][], extra: Partial<WorkoutEntryLog> = {}): WorkoutLog => ({
    id: date, athleteId: 'a', workoutId: 'w', date,
    entries: [{ exerciseId: 'abd', sets: sets.map(([weight, repsDone]) => ({ weight, repsDone, rir: 1 })), ...extra }],
  } as WorkoutLog);
  const HOY = '2026-12-24';
  const sugerir = (logs: WorkoutLog[]) => sugerirCarga(
    abd, entradasDeLaUltimaVez(logs, HOY).find(e => e.exerciseId === 'abd'), saltoReal(logs, 'abd'), null, false,
    sesionesPreviasDe(logs, 'abd', HOY), topeDeMaquina(logs, 'abd', HOY));
  const marcado = dia('2026-12-10', [[60, 20], [60, 20]], { topeDeMaquina: true });

  it('el caso real: 60 kg × 20 en el tope → mismo peso y una repetición más, no 62,5', () => {
    expect(topeDeMaquina([marcado], 'abd', HOY)).toBe(60);
    const r = sugerir([marcado]);
    expect(r.series).toEqual([null, null]);
    expect(r.resumen).toContain('tope de la máquina');
    expect(r.resumen).toContain('60 kg');
    expect(r.resumen).not.toContain('62,5');
  });

  it('sigue valiendo en las sesiones siguientes, sin volver a marcarlo', () => {
    const logs = [marcado, dia('2026-12-17', [[60, 21], [60, 20]])];
    expect(topeDeMaquina(logs, 'abd', HOY)).toBe(60);
    expect(sugerir(logs).series).toEqual([null, null]);
    const [filas] = prefillWorkoutSets({ id: 'w', name: 'A', exercises: [abd] } as never, entradasDeLaUltimaVez(logs, HOY),
      id => saltoReal(logs, id), null, false, id => sesionesPreviasDe(logs, id, HOY), id => topeDeMaquina(logs, id, HOY));
    expect(filas.map(f => f.weight)).toEqual(['60', '60']);
  });

  it('en el tope pero sin llegar al rango: no se dice nada', () => {
    expect(sugerir([marcado, dia('2026-12-17', [[60, 17], [60, 16]])]).resumen).toBeNull();
  });

  it('por debajo del tope se sube, pero nunca por encima de él', () => {
    const logs = [marcado, dia('2026-12-17', [[58, 20], [58, 20]])];
    expect(sugerir(logs).series).toEqual([{ peso: 60, reps: 15 }, { peso: 60, reps: 15 }]);
    expect(sugerir([marcado, dia('2026-12-12', [[50, 20], [50, 20]]), dia('2026-12-17', [[50, 20], [50, 20]])]).series[0]).toEqual({ peso: 52.5, reps: 15 });
  });

  it('se olvida si luego apunta más peso o marca «otra máquina»', () => {
    expect(topeDeMaquina([marcado, dia('2026-12-17', [[65, 15], [65, 15]])], 'abd', HOY)).toBeNull();
    expect(topeDeMaquina([marcado, dia('2026-12-17', [[40, 15], [40, 15]], { nuevaReferencia: true })], 'abd', HOY)).toBeNull();
    expect(sugerir([marcado, dia('2026-12-17', [[65, 20], [65, 20]])]).series[0]).toEqual({ peso: 67.5, reps: 15 });
  });

  it('sin marcar no hay tope, y una sesión fuera de su gimnasio no lo pone', () => {
    expect(topeDeMaquina([dia('2026-12-10', [[60, 20], [60, 20]])], 'abd', HOY)).toBeNull();
    expect(topeDeMaquina([{ ...marcado, fuera: true } as WorkoutLog], 'abd', HOY)).toBeNull();
  });

  it('el reto y el consejo en plena sesión tampoco piden más peso', () => {
    expect(veredictoDeSerie({ weight: 60, repsDone: 20, rir: 1 }, { reps: '15-20', rir: 1 }, null, [], 60)).toBeNull();
    expect(veredictoDeSerie({ weight: 57.5, repsDone: 20, rir: 1 }, { reps: '15-20', rir: 1 }, 5, [], 60)?.peso).toBe(60);
    const sets = [{ weight: '60', repsDone: '22', rir: '1', done: true }, { weight: '60', repsDone: '', rir: '1', done: false }];
    expect(consejoEnVivo(abd, sets)?.peso).toBe(62.5);
    expect(consejoEnVivo(abd, sets, null, null, false, 60)).toBeNull();
  });
});
