import { describe, it, expect } from 'vitest';
import { aplicarPropuesta, resolverReferencias, esCreacion, type LectorAplicacion, type Operacion } from './aplicarPropuesta';
import type { AiProposal, Diet, Mesocycle, NutritionProgram, Roadmap, UserProfile, Workout, WorkoutAssignment } from '../types';
import { resolveExerciseForWeek } from '../utils/progression';

/* Lo que antes solo se podía probar aprobando de verdad en la app. Cada caso
   construye una propuesta como las que crea el asistente y comprueba QUÉ se
   escribiría y QUÉ se guarda como «antes»: nada toca Firestore. */

const AHORA = '2026-10-29T10:00:00.000Z';
const OPC = { coachUid: 'coach_uid', ahora: AHORA };
const EMAIL = 'ana@x.com';

const perfil: UserProfile = { userId: 'u_ana', email: EMAIL, displayName: 'Ana Ruiz', role: 'client', planDurationMonths: 3 } as UserProfile;
const dietaBase: Diet = { id: 'd1', athleteId: EMAIL, name: 'Déficit', budget: { HC: 8, PROT: 6, GRASA: 4, MIX_HC: 0, MIX_GRASA: 0 }, objetivo: { kcal: 2000, p: 160, hc: 200, g: 60 }, meals: [{ id: 'm1', name: 'Desayuno', items: [] }] } as Diet;
const meso: Mesocycle = { id: 'meso1', athleteId: EMAIL, number: 1, weeks: 8, startDate: '2026-10-05', objective: 'Hipertrofia', daysPerWeek: 2, groups: {} } as Mesocycle;
const rutinaDia0: Workout = { id: 'w0', ownerId: 'coach_uid', name: 'Torso', mesocycleId: 'meso1', dayIndex: 0, exercises: [{ exerciseId: 'ex1', order: 0, sets: 3, reps: '8-10', rir: 2, restSeconds: 120 }] };
const rutinaDia1: Workout = { id: 'w1', ownerId: 'coach_uid', name: 'Pierna', mesocycleId: 'meso1', dayIndex: 1, exercises: [{ exerciseId: 'ex2', order: 0, sets: 4, reps: '6-8', rir: 2, restSeconds: 150 }] };
const roadmap: Roadmap = { athleteId: EMAIL, items: [{ id: 'rmi_0', title: 'Hito viejo', type: 'hito', lane: 'general', status: 'pendiente' } as Roadmap['items'][number]] };
const programa: NutritionProgram = { athleteId: EMAIL, startDate: '2026-10-05', phases: [{ id: 'nph_0', name: 'Déficit', weeks: 8, dietId: 'd1' }], suplementos: [{ id: 'sup_0', nombre: 'Creatina' } as NonNullable<NutritionProgram['suplementos']>[number]] };

function lector(sobre: Partial<Record<keyof LectorAplicacion, unknown>> = {}): LectorAplicacion {
  return {
    dietas: async () => [dietaBase],
    mesociclos: async () => [meso],
    rutinas: async () => [rutinaDia0, rutinaDia1],
    roadmap: async () => roadmap,
    programa: async () => programa,
    perfil: async () => perfil,
    asignaciones: async () => [{ id: 'as1', athleteId: EMAIL, workoutId: 'w0', mesocycleId: 'meso1', date: '2026-10-05', status: 'completed' } as WorkoutAssignment],
    configNutricion: async () => null,
    configDieta: async () => ({ athleteId: EMAIL, activeDietIds: ['d1'] }),
    ejercicios: async () => [{ id: 'ex1', name: 'Press banca' }, { id: 'ex2', name: 'Sentadilla' }] as never,
    ...(sobre as Partial<LectorAplicacion>),
  };
}

function propuesta(kind: AiProposal['kind'], payload: unknown, extra: Partial<AiProposal> = {}): AiProposal {
  return { id: 'p1', athleteId: EMAIL, kind, status: 'proposed', chatId: 'c', summary: 'x', rationale: '', payload: payload as AiProposal['payload'], createdAt: AHORA, ...extra };
}

const ok = (r: Awaited<ReturnType<typeof aplicarPropuesta>>) => {
  if (r.ok === false) throw new Error(r.motivo);
  return r;
};

describe('aplicarPropuesta · dieta', () => {
  it('una dieta nueva se crea y el id resultante llega por referencia', async () => {
    const r = ok(await aplicarPropuesta(propuesta('diet', { athleteId: EMAIL, name: 'Nueva', objetivo: { kcal: 2200, p: 170, hc: 230, g: 65 }, budget: {}, meals: [] }), lector(), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['crearDieta']);
    expect(r.resultEntityRef).toBe('dieta');
    expect(r.snapshotAntes).toEqual([]);
  });

  it('un ajuste sobre una dieta con comidas conserva las comidas y guarda la dieta entera como antes', async () => {
    const r = ok(await aplicarPropuesta(propuesta('diet', { athleteId: EMAIL, name: 'Déficit', objetivo: { kcal: 1900, p: 160, hc: 175, g: 60 }, budget: {}, meals: [] }, { baseEntityId: 'd1' }), lector(), OPC));
    const op = r.operaciones[0] as Extract<Operacion, { tipo: 'actualizarDieta' }>;
    expect(op.tipo).toBe('actualizarDieta');
    expect('meals' in op.cambios).toBe(false);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'diets', id: 'd1', datos: expect.objectContaining({ name: 'Déficit', meals: dietaBase.meals }) }]);
    expect(r.resultEntityId).toBe('d1');
  });

  it('si la dieta base ya no existe, no se aplica y se dice', async () => {
    const r = await aplicarPropuesta(propuesta('diet', { athleteId: EMAIL, name: 'x', objetivo: { kcal: 1900, p: 160, hc: 175, g: 60 }, budget: {}, meals: [] }, { baseEntityId: 'nope' }), lector(), OPC);
    expect(r).toEqual({ ok: false, motivo: expect.stringMatching(/ya no existe/) });
  });
});

describe('aplicarPropuesta · periodización', () => {
  it('crea las dietas de las fases nuevas, las enlaza por referencia y conserva lo programado del programa anterior', async () => {
    const r = ok(await aplicarPropuesta(propuesta('nutritionProgram', {
      startDate: '2026-11-02',
      phases: [
        { name: 'Déficit', weeks: 8, dietId: 'd1', objetivo: 'deficit', targetKcal: 2000 },
        { name: 'Mantenimiento', weeks: 2, diet: { athleteId: EMAIL, name: 'Mant', objetivo: { kcal: 2500, p: 170, hc: 300, g: 75 }, budget: {}, meals: [] } },
      ],
    }), lector(), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['crearDieta', 'guardarPrograma']);
    const prog = (r.operaciones[1] as Extract<Operacion, { tipo: 'guardarPrograma' }>).programa;
    expect(prog.phases[1].dietId).toBe('$ref:dieta_1');
    expect(prog.suplementos).toEqual(programa.suplementos);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'nutritionPrograms', id: EMAIL, datos: expect.objectContaining({ startDate: '2026-10-05' }) }]);
    const resuelto = resolverReferencias(prog, { dieta_1: 'd_nueva' });
    expect(resuelto.phases[1].dietId).toBe('d_nueva');
  });

  it('resolverReferencias lanza si falta un id', () => {
    expect(() => resolverReferencias({ a: '$ref:x' }, {})).toThrow(/sin resolver/);
  });
});

describe('aplicarPropuesta · sesiones y publicación', () => {
  it('las sesiones reescriben las que ya existen por dayIndex y crean las nuevas con el ownerId del coach', async () => {
    const r = ok(await aplicarPropuesta(propuesta('workoutDays', {
      mesocycleId: 'meso1',
      days: [
        { dayIndex: 0, exercises: [{ exerciseId: 'ex1', name: 'Press banca', sets: 4, reps: '8', rir: 1, restSeconds: 120 }] },
        { dayIndex: 2, name: 'Empuje B', exercises: [{ exerciseId: 'ex2', name: 'Sentadilla', sets: 3, reps: '10', rir: 2, restSeconds: 90 }] },
      ],
    }), lector(), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['actualizarRutina', 'crearRutina']);
    const nueva = r.operaciones[1] as Extract<Operacion, { tipo: 'crearRutina' }>;
    expect(nueva.rutina.ownerId).toBe('coach_uid');
    expect(nueva.rutina.name).toBe('Empuje B');
    expect(nueva.rutina.dayIndex).toBe(2);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'workouts', id: 'w0', datos: expect.objectContaining({ name: 'Torso' }) }]);
    expect(r.resultEntityId).toBe('meso1');
  });

  it('reescribir una sesión conserva la técnica, las variantes y el calentamiento del ejercicio (21-12-2026)', async () => {
    const conMyoreps: Workout = { ...rutinaDia0, exercises: [{
      exerciseId: 'ex1', order: 0, sets: 3, reps: '12-15', rir: 1, restSeconds: 90,
      technique: 'myoreps', tecnicaAjustes: { series: 'todas' }, sustitutos: ['ex9'], warmupMode: 'auto',
    }] } as Workout;
    const aplicar = async (ex: Record<string, unknown>) => {
      const r = ok(await aplicarPropuesta(propuesta('workoutDays', {
        mesocycleId: 'meso1',
        days: [{ dayIndex: 0, exercises: [{ exerciseId: 'ex1', exerciseName: 'Encogimientos', sets: 4, reps: '12-15', rir: 1, restSeconds: 90, ...ex }] }],
      }), lector({ rutinas: async () => [conMyoreps, rutinaDia1] }), OPC));
      return (r.operaciones[0] as Extract<Operacion, { tipo: 'actualizarRutina' }>).cambios.exercises![0];
    };
    // Sin decir nada de la técnica: se queda la que tenía.
    expect(await aplicar({})).toMatchObject({ sets: 4, technique: 'myoreps', tecnicaAjustes: { series: 'todas' }, sustitutos: ['ex9'], warmupMode: 'auto' });
    // Otra técnica: manda la propuesta.
    const drop = await aplicar({ technique: 'dropset' });
    expect(drop.technique).toBe('dropset');
    expect(drop.tecnicaAjustes).toBeUndefined();
    // null: se quita.
    const sin = await aplicar({ technique: null });
    expect(sin.technique).toBeUndefined();
    expect(sin.sustitutos).toEqual(['ex9']);
  });

  /* Norma de ejercicio nuevo (17-11-2026). El bloque de estos casos empieza el
     lunes siguiente a la aprobación; el del caso de arriba ya va por su semana
     4 y por eso ni lleva entrada ni se marca. */
  describe('norma de ejercicio nuevo al aprobar las sesiones', () => {
    const porEmpezar = { ...meso, startDate: '2026-11-02' };
    const sesiones = propuesta('workoutDays', {
      mesocycleId: 'meso1',
      days: [
        { dayIndex: 0, exercises: [{ exerciseId: 'ex1', name: 'Press banca', sets: 4, reps: '8-10', rir: 1, restSeconds: 120 }] },
        { dayIndex: 2, exercises: [{ exerciseId: 'ex2', name: 'Sentadilla', sets: 3, reps: '6-8', rir: 2, restSeconds: 90 }] },
      ],
    });
    const rutinasDe = (r: ReturnType<typeof ok>) => {
      const act = r.operaciones[0] as Extract<Operacion, { tipo: 'actualizarRutina' }>;
      const nueva = r.operaciones[1] as Extract<Operacion, { tipo: 'crearRutina' }>;
      return { existente: act.cambios, nueva: nueva.rutina };
    };

    it('sin registros a mano: se guardan tal cual y marcadas para que el editor ponga la entrada', async () => {
      const r = ok(await aplicarPropuesta(sesiones, lector({ mesociclos: async () => [porEmpezar] }), OPC));
      const { existente, nueva } = rutinasDe(r);
      expect(existente.exercises![0].weeklyProgression).toBeUndefined();
      expect(nueva.exercises[0].weeklyProgression).toBeUndefined();
      expect(existente.tags).toEqual(['rampa-pendiente']);
      expect(nueva.tags).toEqual(['rampa-pendiente']);
    });

    it('con registros: lo nuevo entra a 10-12 las semanas 1-3 y vuelve a su rango en la 4; lo conocido, igual; sin marca', async () => {
      const registros = async () => [{ date: '2026-10-20', entries: [{ exerciseId: 'ex1', sets: [{ weight: 80, repsDone: 8, rir: 1 }] }] }];
      const marcada = { ...rutinaDia0, tags: ['rampa-pendiente'] };
      const r = ok(await aplicarPropuesta(sesiones, lector({
        mesociclos: async () => [porEmpezar], registros, rutinas: async () => [marcada, rutinaDia1],
      }), OPC));
      const { existente, nueva } = rutinasDe(r);
      expect(existente.exercises![0].weeklyProgression).toBeUndefined();          // el press lo hizo hace 2 semanas
      expect(nueva.exercises[0].weeklyProgression).toEqual([
        { atWeek: 1, cambios: { reps: '10-12' } },
        { atWeek: 4, cambios: { reps: '6-8' } },
      ]);
      expect(existente.tags).toEqual([]);                                         // la marca vieja se limpia
      expect(nueva.tags).toBeUndefined();
    });

    it('en un bloque que ya pasó de su semana 3 ni se pone la entrada ni se marca', async () => {
      const registros = async () => [];
      const r = ok(await aplicarPropuesta(sesiones, lector({ registros }), OPC));
      const { existente, nueva } = rutinasDe(r);
      expect(nueva.exercises[0].weeklyProgression).toBeUndefined();
      expect(existente.tags).toBeUndefined();
      expect(nueva.tags).toBeUndefined();
    });
  });

  it('publicar el bloque salta las fechas ya asignadas: volver a aprobar no duplica', async () => {
    const r = ok(await aplicarPropuesta(propuesta('publishBlock', { mesocycleId: 'meso1', mesocycleName: 'Meso 1' }), lector(), OPC));
    const fechas = r.operaciones.map(o => (o as Extract<Operacion, { tipo: 'crearAsignacion' }>).asignacion.date);
    expect(fechas).not.toContain('2026-10-05');
    expect(fechas.length).toBeGreaterThan(10);
    expect(new Set(r.operaciones.map(o => o.tipo))).toEqual(new Set(['crearAsignacion']));
  });

  it('publicar un bloque sin sesiones no se aplica', async () => {
    const r = await aplicarPropuesta(propuesta('publishBlock', { mesocycleId: 'meso1', mesocycleName: 'Meso 1' }), lector({ rutinas: async () => [] }), OPC);
    expect(r).toEqual({ ok: false, motivo: expect.stringMatching(/todavía no tiene sesiones/) });
  });
});

describe('aplicarPropuesta · configuración, road map, semana', () => {
  it('setupConfig resuelve las dietas por nombre y guarda el antes de perfil y calendario; un nombre desconocido para todo', async () => {
    const r = ok(await aplicarPropuesta(propuesta('setupConfig', { planStartDate: '2026-11-02', planDurationMonths: 6, weeklyScheduleByName: { mon: 'Déficit', sun: null } }), lector(), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['actualizarPerfil', 'guardarConfigDieta']);
    const cfg = (r.operaciones[1] as Extract<Operacion, { tipo: 'guardarConfigDieta' }>).config;
    expect(cfg.weeklySchedule).toEqual({ mon: 'd1', sun: null });
    expect(r.snapshotAntes).toEqual([
      { coleccion: 'user_profiles', id: 'u_ana', datos: { planStartDate: null, planDurationMonths: 3 }, parcial: true },
      { coleccion: 'athleteDietConfigs', id: EMAIL, datos: { activeDietIds: ['d1'] } },
    ]);
    const mal = await aplicarPropuesta(propuesta('setupConfig', { activeDietNames: ['Volumen'] }), lector(), OPC);
    expect(mal).toEqual({ ok: false, motivo: expect.stringMatching(/Volumen/) });
  });

  it('el road map añade sin borrar y guarda el road map entero como antes', async () => {
    const r = ok(await aplicarPropuesta(propuesta('roadmap', { items: [{ id: 'rmi_1', title: 'Nuevo', type: 'hito', lane: 'general', status: 'pendiente' }] }), lector(), OPC));
    const rm = (r.operaciones[0] as Extract<Operacion, { tipo: 'guardarRoadmap' }>).roadmap;
    expect(rm.items.map(i => i.title)).toEqual(['Hito viejo', 'Nuevo']);
    expect(r.snapshotAntes[0]).toEqual({ coleccion: 'roadmaps', id: EMAIL, datos: { items: roadmap.items } });
  });

  it('un día señalado son tres cosas: hito, tarea y nota en la sesión de ese día', async () => {
    const r = ok(await aplicarPropuesta(propuesta('specialDay', { date: '2026-10-05', kind: 'amrap', title: 'AMRAP', athleteNote: 'Hoy al fallo', description: '' }), lector(), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['guardarRoadmap', 'crearTarea', 'actualizarAsignacion']);
    expect(r.snapshotAntes.find(f => f.coleccion === 'workoutAssignments')).toEqual({ coleccion: 'workoutAssignments', id: 'as1', datos: { note: null }, parcial: true });
  });

  it('la semana programada reescribe solo las rutinas que cambian y guarda su antes', async () => {
    const r = ok(await aplicarPropuesta(propuesta('weekPlan', { mesocycleId: 'meso1', rir: { desde: 3, hasta: 1 } }), lector(), OPC));
    const rutinas = r.operaciones.filter(o => o.tipo === 'actualizarRutina');
    expect(rutinas).toHaveLength(2);
    expect(r.operaciones.at(-1)?.tipo).toBe('actualizarMesociclo');
    expect(r.snapshotAntes.map(f => `${f.coleccion}/${f.id}`)).toEqual(['workouts/w0', 'workouts/w1', 'mesocycles/meso1']);
  });

  // 25-11-2026: el guion de molestia pedía sustituir el ejercicio con el plan
  // semanal y `cambios` solo sabía tocar series, reps y RIR.
  it('un cambio con sustituto pone el ejercicio nuevo desde esa semana y deja las anteriores como estaban', async () => {
    const r = ok(await aplicarPropuesta(propuesta('weekPlan', { mesocycleId: 'meso1', cambios: [
      { workoutId: 'w0', exerciseId: 'ex1', ejercicio: 'Press banca', semana: 3, sustitutoId: 'ex9', sustituto: 'Press inclinado' },
    ] }), lector(), OPC));
    const rutinas = r.operaciones.filter((o): o is Extract<Operacion, { tipo: 'actualizarRutina' }> => o.tipo === 'actualizarRutina');
    expect(rutinas.map(o => o.id)).toEqual(['w0']);
    const we = rutinas[0].cambios.exercises![0];
    expect(we.exerciseId).toBe('ex1'); // la base no se toca: el cambio es una regla de la semana
    expect(resolveExerciseForWeek(we, 2).exerciseId).toBe('ex1');
    expect(resolveExerciseForWeek(we, 3)).toMatchObject({ exerciseId: 'ex9', sets: 3, reps: '8-10', rir: 2 });
    expect(resolveExerciseForWeek(we, 6).exerciseId).toBe('ex9');
    expect(r.snapshotAntes.map(f => `${f.coleccion}/${f.id}`)).toContain('workouts/w0');
  });

  it('el bloque con revisiones crea el mesociclo y una tarea por revisión', async () => {
    const r = ok(await aplicarPropuesta(propuesta('periodizationBlock', { mesocycle: { ...meso, weeks: 8 }, reviewCadenceWeeks: 4, reviewType: 'revision' }), lector(), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['crearMesociclo', 'crearTarea', 'crearTarea']);
    expect(r.resultEntityRef).toBe('meso');
  });

  // 17-11-2026: el asistente guardaba solo `deloadWeek` (la marca del
  // calendario) y el entreno solo recorta con `semanasDescarga`.
  it('la descarga del bloque del asistente se crea en semanasDescarga, que es lo que recorta el entreno', async () => {
    const crear = async (mesocycle: Partial<Mesocycle>) => {
      const r = ok(await aplicarPropuesta(propuesta('periodizationBlock', { mesocycle: { ...meso, weeks: 8, ...mesocycle }, reviewCadenceWeeks: 4, reviewType: 'revision' }), lector(), OPC));
      return (r.operaciones[0] as Extract<Operacion, { tipo: 'crearMesociclo' }>).mesociclo;
    };
    // Una propuesta antigua, aún sin aprobar, que solo trae la marca.
    expect(await crear({ deloadWeek: 8 })).toMatchObject({ deloadWeek: 8, semanasDescarga: [8] });
    // Una que ya trae las semanas de descarga no se pisa.
    expect(await crear({ deloadWeek: 4, semanasDescarga: [4, 8] })).toMatchObject({ deloadWeek: 4, semanasDescarga: [4, 8] });
    // Sin descarga, sin campos.
    const sin = await crear({});
    expect('semanasDescarga' in sin).toBe(false);
    expect('deloadWeek' in sin).toBe(false);
  });

  it('la etapa de una plantilla con descarga lleva semanasDescarga', async () => {
    const etapa = { name: 'Acumulación', weeks: 6, daysPerWeek: 4, groups: {}, deloadWeek: 6 };
    const r = ok(await aplicarPropuesta(propuesta('mesocycleTemplate', { name: 'Bloque', stages: [etapa, { ...etapa, name: 'Sin descarga', deloadWeek: undefined }] }), lector(), OPC));
    const { stages } = (r.operaciones[0] as Extract<Operacion, { tipo: 'crearPlantillaMesociclo' }>).plantilla;
    expect(stages[0]).toMatchObject({ deloadWeek: 6, semanasDescarga: [6] });
    expect('semanasDescarga' in stages[1]).toBe(false);
  });

  it('el reto lleva el id de la semana ISO y el feedback del check-in guarda el texto anterior', async () => {
    const reto = ok(await aplicarPropuesta(propuesta('weeklyChallenge', { kind: 'pasos_media', title: 'Pasos', description: '', metric: { target: 8000 }, today: '2026-10-29' }), lector(), OPC));
    expect(reto.resultEntityId).toBe(`${EMAIL}_2026-W44`);
    const fb = ok(await aplicarPropuesta(propuesta('checkinFeedback', { checkInId: 'ck1', feedback: 'Bien' }), lector({ checkin: async () => ({ id: 'ck1', coachFeedback: 'viejo', approved: false } as never) }), OPC));
    expect(fb.snapshotAntes).toEqual([{ coleccion: 'checkins', id: 'ck1', datos: { coachFeedback: 'viejo', approved: false, approvedAt: null }, parcial: true }]);
  });

  it('lo que hizo el latido no se vuelve a aplicar', async () => {
    const r = await aplicarPropuesta(propuesta('latido', { fecha: '2026-10-29', acciones: [] }), lector(), OPC);
    expect(r.ok).toBe(false);
  });

  it('esCreacion distingue lo que necesita id nuevo', () => {
    expect(esCreacion({ tipo: 'crearDieta', ref: 'x', dieta: {} as never })).toBe(true);
    expect(esCreacion({ tipo: 'actualizarDieta', id: 'd', cambios: {} })).toBe(false);
  });
});

describe('aplicarPropuesta · respuesta a la revisión', () => {
  it('escribe la respuesta del coach en la revisión y guarda la anterior (parcial) para deshacer', async () => {
    const r = ok(await aplicarPropuesta(propuesta('respuestaRevision', { responseId: 'r1', texto: 'Buena semana.' }), lector({
      respuestaCuestionario: async () => ({ id: 'r1', respuestaCoach: undefined, reviewedAt: undefined } as never),
    }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'responderRevision', responseId: 'r1', respuesta: { texto: 'Buena semana.', enviadaEn: AHORA } }]);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'questionnaireResponses', id: 'r1', datos: { respuestaCoach: null, reviewedAt: null }, parcial: true }]);
    expect(r.resultEntityId).toBe('r1');
  });
});

describe('recetario, alimentos propios y CRM (12-2026)', () => {
  it('editar una receta importada guarda la corrección de Dani y la foto deja la clave a null', async () => {
    const r = ok(await aplicarPropuesta(
      propuesta('receta', { origen: 'recetario', recetaId: 'r1', campos: { name: 'Bol', kcal: 400 } }, { athleteId: 'coach@x.com' }),
      lector({ receta: async () => null, limpiezaRecetario: async () => ({ ediciones: { otra: { name: 'Otra', editadaEn: 'x' } } }), favoritasDelCoach: async () => [] }), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['editarRecetario']);
    expect(r.snapshotAntes[0]).toMatchObject({ coleccion: 'recipeAccess', id: 'limpieza', parcial: true });
    expect((r.snapshotAntes[0].datos as { ediciones: Record<string, unknown> }).ediciones).toEqual({ otra: { name: 'Otra', editadaEn: 'x' }, r1: null });
  });

  it('un alimento propio que el atleta ya tiene con ese nombre no se duplica', async () => {
    const alimento = { id: 'pers_1', label: '100g Skyr', category: 'PROT' };
    const r = await aplicarPropuesta(propuesta('alimentoAtleta', { alimento }),
      lector({ alimentosPersonales: async () => [{ id: 'pers_0', label: '100g skyr', category: 'PROT' }] }), OPC);
    expect(r.ok).toBe(false);
  });

  it('una renovación marca el servicio viejo, crea el nuevo y cuelga de él las cuotas', async () => {
    const servicio = { clientId: 'u_ana', clientNombre: 'Ana', nombre: 'Trimestral', importeCents: 30000, fechaInicio: '2026-11-01', fechaFin: '2027-02-01' };
    const pagos = [{ clientId: 'u_ana', clientNombre: 'Ana', concepto: 'Trimestral', importeCents: 30000, estado: 'pendiente', fechaEmision: '2026-11-01' }];
    const r = ok(await aplicarPropuesta(
      propuesta('crm', { accion: 'renovacion', clientId: 'u_ana', clientNombre: 'Ana', servicio, pagos, renuevaA: 's0' }),
      lector({ documentoCrm: async () => ({ id: 's0', nombre: 'Trimestral' }) }), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['actualizarServicioCrm', 'crearServicioCrm', 'crearPagoCrm']);
    expect((r.operaciones[2] as unknown as { pago: { servicioId: string } }).pago.servicioId).toBe('$ref:servicio');
    expect(r.snapshotAntes[0]).toMatchObject({ coleccion: 'crmServicios', id: 's0' });
  });

  it('un alta crea el contacto y cuelga de él el servicio y las cuotas', async () => {
    const servicio = { clientId: '$ref:contacto', clientNombre: 'Leo', nombre: 'Trimestral', importeCents: 30000 };
    const pagos = [{ clientId: '$ref:contacto', clientNombre: 'Leo', concepto: 'Trimestral', importeCents: 30000, estado: 'pendiente', fechaEmision: '2026-12-17' }];
    const r = ok(await aplicarPropuesta(
      propuesta('crm', { accion: 'alta', clientId: '$ref:contacto', clientNombre: 'Leo', contactoNuevo: { nombre: 'Leo', estadoCrm: 'activo' }, servicio, pagos }),
      lector({ documentoCrm: async () => null }), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['crearContactoCrm', 'crearServicioCrm', 'crearPagoCrm']);
    const pago = (r.operaciones[2] as unknown as { pago: { clientId: string; servicioId: string } }).pago;
    expect(pago).toMatchObject({ clientId: '$ref:contacto', servicioId: '$ref:servicio' });
    expect(r.snapshotAntes).toEqual([]);
  });

  it('el alta de un lead que ya estaba lo pasa a activo y guarda cómo estaba', async () => {
    const r = ok(await aplicarPropuesta(
      propuesta('crm', { accion: 'alta', clientId: 'c1', clientNombre: 'Leo', activar: 'contacto', servicio: { clientId: 'c1' }, pagos: [] }),
      lector({ documentoCrm: async () => ({ id: 'c1', estadoCrm: 'lead' }) }), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['actualizarContactoCrm', 'crearServicioCrm']);
    expect(r.snapshotAntes[0]).toMatchObject({ coleccion: 'crmContactos', id: 'c1' });
  });

  it('no cobra dos veces el mismo pago ni renueva dos veces el mismo servicio', async () => {
    const cobro = await aplicarPropuesta(
      propuesta('crm', { accion: 'cobro', clientId: 'u_ana', clientNombre: 'Ana', pagoId: 'p9', cambios: { estado: 'pagado', fechaCobro: '2026-10-29' } }),
      lector({ documentoCrm: async () => ({ id: 'p9', estado: 'pagado' }) }), OPC);
    expect(cobro.ok).toBe(false);
    const renovacion = await aplicarPropuesta(
      propuesta('crm', { accion: 'renovacion', clientId: 'u_ana', clientNombre: 'Ana', servicio: {}, pagos: [], renuevaA: 's0' }),
      lector({ documentoCrm: async () => ({ id: 's0', resultadoRenovacion: 'renovado' }) }), OPC);
    expect(renovacion.ok).toBe(false);
  });

  it('la baja de un cliente con cuenta solo toca su estado, y la foto guarda el de antes', async () => {
    const r = ok(await aplicarPropuesta(
      propuesta('crm', { accion: 'baja', clientId: 'u_ana', clientNombre: 'Ana', donde: 'perfil', cambios: { estadoCrm: 'baja', fechaBaja: '2026-10-29', motivoBaja: 'precio' } }),
      lector({ documentoCrm: async () => null }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'actualizarPerfil', userId: 'u_ana', cambios: { estadoCrm: 'baja', fechaBaja: '2026-10-29', motivoBaja: 'precio' } }]);
    expect(r.snapshotAntes[0]).toMatchObject({ coleccion: 'user_profiles', id: 'u_ana', parcial: true, datos: { estadoCrm: null } });
  });

  it('archivar a un cliente con cuenta solo marca archivadoCrm, y la foto guarda solo ese campo', async () => {
    const r = ok(await aplicarPropuesta(
      propuesta('crm', { accion: 'archivo', clientId: 'u_ana', clientNombre: 'Ana', donde: 'perfil', cambios: { archivadoCrm: true } }),
      lector({ documentoCrm: async () => null }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'actualizarPerfil', userId: 'u_ana', cambios: { archivadoCrm: true } }]);
    expect(r.snapshotAntes).toEqual([expect.objectContaining({ coleccion: 'user_profiles', id: 'u_ana', parcial: true, datos: { archivadoCrm: null } })]);
  });

  it('archivar un contacto sin cuenta marca archivado en el contacto', async () => {
    const r = ok(await aplicarPropuesta(
      propuesta('crm', { accion: 'archivo', clientId: 'c1', clientNombre: 'Leo', donde: 'contacto', cambios: { archivado: true } }),
      lector({ documentoCrm: async () => ({ id: 'c1', nombre: 'Leo' }) }), OPC));
    expect(r.operaciones[0]).toMatchObject({ tipo: 'actualizarContactoCrm', id: 'c1', cambios: { archivado: true } });
  });
});

describe('aplicarPropuesta · ejercicio nuevo (20-12-2026)', () => {
  const ejercicio = { ownerId: '', name: 'Press inclinado en máquina', primaryFocus: 'Pecho', muscleGroup: 'pecho', type: 'fuerza', isCustom: true };

  it('crea el ejercicio del coach con referencia, sin foto previa', async () => {
    const r = ok(await aplicarPropuesta(propuesta('ejercicio', { ejercicio }), lector(), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'crearEjercicio', ref: 'ejercicio', ejercicio: { ...ejercicio, ownerId: OPC.coachUid, isCustom: true } }]);
    expect(r.snapshotAntes).toEqual([]);
    expect(r.resultEntityRef).toBe('ejercicio');
  });

  it('no lo crea si ya hay uno con el mismo nombre', async () => {
    const r = await aplicarPropuesta(propuesta('ejercicio', { ejercicio: { ...ejercicio, name: ' press BANCA ' } }), lector(), OPC);
    expect(r.ok).toBe(false);
  });
});

describe('opciones de menú y platos privados (12-2026)', () => {
  it('las opciones por comida sustituyen el mapa de ingestas y la foto guarda el de antes', async () => {
    const antes = { '0_1': { fruta: 'mas' } };
    const ingestas = { ...antes, '1_3': { recetas: { recetas: [{ id: 'r1', nombre: 'Bol' }] } } };
    const r = ok(await aplicarPropuesta(propuesta('menuAMedida', { ingestas }), lector({ ingestasAMedida: async () => antes }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'guardarIngestas', email: EMAIL, ingestas }]);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'athleteRecipeRules', id: EMAIL, datos: { ingestas: antes }, parcial: true }]);
  });

  it('un plato privado nace con el atleta como dueño, no con el coach', async () => {
    const r = ok(await aplicarPropuesta(
      propuesta('receta', { origen: 'nueva', campos: { name: 'Wetaca · Arroz', puestaPorCoach: true, fuente: 'Wetaca' }, ownerUid: 'u_ana' }),
      lector({ receta: async () => null, limpiezaRecetario: async () => ({}), favoritasDelCoach: async () => [] }), OPC));
    expect((r.operaciones[0] as unknown as { receta: { ownerId: string; puestaPorCoach: boolean } }).receta).toMatchObject({ ownerId: 'u_ana', puestaPorCoach: true });
  });

  it('una receta nueva con «paquete» entra en él con el id que tenga al crearse', async () => {
    const paquetes = [{ id: 'iniciacion', nombre: 'Iniciación', recipeIds: ['a'] }];
    const r = ok(await aplicarPropuesta(
      propuesta('receta', { origen: 'nueva', campos: { name: 'Bol del súper' }, paquete: { id: 'del-super', nombre: 'Del súper' } }),
      lector({ receta: async () => null, limpiezaRecetario: async () => ({}), favoritasDelCoach: async () => [], paquetesDeRecetas: async () => paquetes }), OPC));
    expect(r.operaciones.map(o => o.tipo)).toEqual(['crearReceta', 'cambiarPaquete']);
    expect(r.operaciones[1]).toEqual({ tipo: 'cambiarPaquete', cambio: { id: 'del-super', nombre: 'Del súper', anadir: ['$ref:receta'] } });
    expect(r.snapshotAntes).toEqual([{ coleccion: 'recipeAccess', id: 'global', datos: { paquetes }, parcial: true }]);
    expect(resolverReferencias(r.operaciones[1], { receta: 'r_nueva' })).toEqual({ tipo: 'cambiarPaquete', cambio: { id: 'del-super', nombre: 'Del súper', anadir: ['r_nueva'] } });
  });

  it('un paquete se cambia con lo que haya al escribir y guarda la foto de antes', async () => {
    const paquetes = [{ id: 'iniciacion', nombre: 'Iniciación', recipeIds: ['a', 'b'] }];
    const cambio = { id: 'iniciacion', anadir: ['c'], quitar: ['a'] };
    const r = ok(await aplicarPropuesta(propuesta('paquete', { cambio }), lector({ paquetesDeRecetas: async () => paquetes }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'cambiarPaquete', cambio }]);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'recipeAccess', id: 'global', datos: { paquetes }, parcial: true }]);
    expect(r.resultEntityId).toBe('iniciacion');
  });
});

describe('aplicarPropuesta · tareas del atleta', () => {
  const pendiente = { id: 't1', athleteId: EMAIL, type: 'manual', title: 'Pésate', status: 'pending', createdBy: 'coach', createdAt: AHORA, veces: 3, vecesHechas: 1 };
  const payload = (sobre: object = {}) => ({ nuevas: [{ title: 'Mándame el vídeo', detalle: 'de lado', dueDate: '2026-11-02', veces: 2, clip: { videoId: 'v1', t: 40 } }], cerrar: [], fechaRevision: '2026-10-29', origen: 'clips', ...sobre });

  it('las nuevas se crean pendientes, de Dani, con su revisión y su minuto', async () => {
    const r = ok(await aplicarPropuesta(propuesta('tareasAtleta', payload()), lector(), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'crearTarea', tarea: {
      athleteId: EMAIL, type: 'manual', title: 'Mándame el vídeo', status: 'pending', createdBy: 'coach', createdAt: AHORA,
      origen: 'clips', fechaRevision: '2026-10-29', detalle: 'de lado', dueDate: '2026-11-02', veces: 2, vecesHechas: 0, clip: { videoId: 'v1', t: 40 },
    } }]);
    expect(r.snapshotAntes).toEqual([]);
  });

  it('dar una por hecha la marca como del coach y guarda cómo estaba para deshacer', async () => {
    const r = ok(await aplicarPropuesta(propuesta('tareasAtleta', payload({ nuevas: [], cerrar: [{ taskId: 't1', title: 'Pésate' }] })), lector({ tareas: async () => [pendiente] }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'actualizarTarea', id: 't1', cambios: { status: 'done', doneAt: AHORA, doneBy: 'coach', vecesHechas: 3 } }]);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'tasks', id: 't1', datos: { status: 'pending', doneAt: null, doneBy: null, vecesHechas: 1 }, parcial: true }]);
  });

  it('si la tarea ya no existe no se aplica; si ya estaba hecha, se salta', async () => {
    const cerrar = { nuevas: [], cerrar: [{ taskId: 't1', title: 'Pésate' }] };
    expect((await aplicarPropuesta(propuesta('tareasAtleta', payload(cerrar)), lector({ tareas: async () => [] }), OPC)).ok).toBe(false);
    expect((await aplicarPropuesta(propuesta('tareasAtleta', payload(cerrar)), lector({ tareas: async () => [{ ...pendiente, status: 'done' }] }), OPC)).ok).toBe(false);
    const mixta = ok(await aplicarPropuesta(propuesta('tareasAtleta', payload({ cerrar: cerrar.cerrar })), lector({ tareas: async () => [{ ...pendiente, status: 'done' }] }), OPC));
    expect(mixta.operaciones.map(o => o.tipo)).toEqual(['crearTarea']);
  });
});

describe('aplicarPropuesta · resumen técnico', () => {
  const payload = (claves: string[]) => ({ exerciseId: 'ex1', exerciseName: 'Press banca', claves, fechaRevision: '2026-12-05' });
  const vieja = { id: `ex1_${EMAIL}`, exerciseId: 'ex1', athleteId: EMAIL, observation: 'Texto libre', updatedAt: 'ANTES' };

  it('sin nota previa: la crea, y deshacer la borra', async () => {
    const r = ok(await aplicarPropuesta(propuesta('resumenTecnico', payload(['Uno', 'Dos'])), lector({ notasDeEjercicio: async () => [] }), OPC));
    expect(r.operaciones).toEqual([{ tipo: 'guardarNotaEjercicio', nota: {
      exerciseId: 'ex1', athleteId: EMAIL, observation: 'Uno · Dos', fechaRevision: '2026-12-05', updatedAt: AHORA,
      claves: [{ id: 'c1', texto: 'Uno', fecha: '2026-12-05' }, { id: 'c2', texto: 'Dos', fecha: '2026-12-05' }],
    } }]);
    expect(r.snapshotAntes).toEqual([{ coleccion: 'exerciseNotes', id: `ex1_${EMAIL}`, datos: null }]);
  });

  it('con nota previa: la sustituye y guarda la de antes entera', async () => {
    const r = ok(await aplicarPropuesta(propuesta('resumenTecnico', payload(['Uno'])), lector({ notasDeEjercicio: async () => [vieja] }), OPC));
    expect(r.snapshotAntes).toEqual([{ coleccion: 'exerciseNotes', id: `ex1_${EMAIL}`, datos: { exerciseId: 'ex1', athleteId: EMAIL, observation: 'Texto libre', updatedAt: 'ANTES' } }]);
  });

  it('quitar lo que no existe no hace nada', async () => {
    expect((await aplicarPropuesta(propuesta('resumenTecnico', payload([])), lector({ notasDeEjercicio: async () => [] }), OPC)).ok).toBe(false);
  });
});
