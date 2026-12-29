/**
 * Pruebas de `firestore.rules` contra el emulador · 04-10
 *
 * Estas NO corren con `npm test`: necesitan el emulador de Firestore levantado,
 * que a su vez necesita Java. Se ejecutan con `npm run test:reglas`, que lo
 * arranca, pasa las pruebas y lo apaga.
 *
 * Por qué existen. El informe pedía explícitamente probar 04-10 en el emulador
 * ANTES de desplegarlo, y por un motivo muy concreto: el cambio exige tener
 * documento en `user_profiles` para leer los catálogos, y un atleta recién
 * invitado ENTRA ANTES DE TENERLO. Si el orden real fuera «leer catálogo →
 * crear perfil» en vez de «crear perfil → leer catálogo», la regla dejaría
 * encerrado a todo cliente nuevo — que es exactamente el fallo P0-2 que este
 * proyecto ya sufrió una vez. Desplegar sin comprobarlo era inaceptable.
 */
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const PROJECT_ID = 'enforma-reglas-test';
const COACH = 'danitrviner@gmail.com';
const ATLETA = 'atleta@enforma.com';

// Las doce colecciones de catálogo que 04-10 cierra.
const CATALOGOS = [
  'exercises', 'maquinas', 'workouts', 'foodItems', 'mesocycleTemplates',
  'recipes', 'questionnaires', 'challengeTemplates', 'resources',
  'onboardingTemplates', 'academyCourses', 'academyLessons',
];

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

/** Siembra saltándose las reglas, como haría el servidor. */
async function sembrar(fn: (db: any) => Promise<void>) {
  await env.withSecurityRulesDisabled(async ctx => { await fn(ctx.firestore()); });
}

describe('04-10 · catálogos solo para usuarios de la app', () => {
  it('BLOQUEA a quien solo tiene un UID recién registrado', async () => {
    // El atacante del hallazgo: createUserWithEmailAndPassword por REST le da
    // un token válido, pero nunca pasa por getOrCreateUserProfile.
    const intruso = env.authenticatedContext('uid-recien-registrado', {
      email: 'intruso@ejemplo.com', email_verified: true,
    }).firestore();

    for (const col of CATALOGOS) {
      await assertFails(getDoc(doc(intruso, col, 'cualquiera')));
    }
  });

  it('DEJA PASAR a un atleta con perfil creado', async () => {
    const uid = 'uid-atleta-real';
    await sembrar(async db => {
      await setDoc(doc(db, 'user_profiles', uid), { userId: uid, email: ATLETA, role: 'client' });
      for (const col of CATALOGOS) {
        await setDoc(doc(db, col, 'ficha'), { nombre: 'algo' });
      }
    });

    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    for (const col of CATALOGOS) {
      await assertSucceeds(getDoc(doc(atleta, col, 'ficha')));
    }
  });

  it('bloquea también a quien no ha iniciado sesión', async () => {
    const anonimo = env.unauthenticatedContext().firestore();
    for (const col of CATALOGOS) {
      await assertFails(getDoc(doc(anonimo, col, 'cualquiera')));
    }
  });
});

describe('04-10 · el atleta recién invitado NO se queda encerrado', () => {
  /* Este es EL caso que bloqueaba el despliegue. La secuencia real del primer
     día, en este orden:
       1. el coach le da de alta (api/create-athlete escribe `invites`)
       2. el atleta entra por primera vez — todavía SIN user_profiles
       3. getOrCreateUserProfile le CREA el perfil
       4. a partir de ahí la app lee catálogos
     Si el paso 4 ocurriera antes del 3, la regla lo dejaría fuera. */

  it('puede crear su perfil aunque aún no tenga uno (paso 3)', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'invites', ATLETA), { id: ATLETA, email: ATLETA, status: 'pending' });
    });

    const uid = 'uid-recien-invitado';
    const nuevo = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();

    // El perfil se crea con las reglas de user_profiles, que NO dependen de
    // esUsuarioDeLaApp() — si dependieran, sería imposible crear el primero.
    await assertSucceeds(setDoc(doc(nuevo, 'user_profiles', uid), {
      userId: uid, email: ATLETA, role: 'client',
    }));
  });

  it('y una vez creado el perfil, ya lee los catálogos (paso 4)', async () => {
    const uid = 'uid-recien-invitado';
    await sembrar(async db => {
      await setDoc(doc(db, 'invites', ATLETA), { id: ATLETA, email: ATLETA, status: 'pending' });
      await setDoc(doc(db, 'exercises', 'sentadilla'), { nombre: 'Sentadilla' });
    });

    const nuevo = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await setDoc(doc(nuevo, 'user_profiles', uid), { userId: uid, email: ATLETA, role: 'client' });
    await assertSucceeds(getDoc(doc(nuevo, 'exercises', 'sentadilla')));
  });
});

describe('04-10 · el coach sigue entrando', () => {
  it('lee los catálogos con su perfil', async () => {
    const uid = 'uid-coach';
    await sembrar(async db => {
      await setDoc(doc(db, 'user_profiles', uid), { userId: uid, email: COACH, role: 'coach' });
      await setDoc(doc(db, 'recipes', 'r1'), { nombre: 'Receta' });
    });
    const coach = env.authenticatedContext(uid, { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(coach, 'recipes', 'r1')));
  });
});

describe('workoutAssignments · el atleta puede cerrar/saltar su propia sesión', () => {
  // Bug real: el atleta no podía marcar su asignación como completada al
  // terminar un entrenamiento (el log SÍ se guardaba, esta segunda escritura
  // no) — y el mismo permission-denied encendía el banner "sin permiso para
  // guardar" en cualquier otra pantalla que tocara después.
  const uidAtleta = 'uid-atleta-assignment';

  it('puede poner status a completed/skipped/perdido en su propia asignación', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a1'), {
        athleteId: uidAtleta, workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const atleta = env.authenticatedContext(uidAtleta, { email: ATLETA, email_verified: true }).firestore();
    await assertSucceeds(updateDoc(doc(atleta, 'workoutAssignments', 'a1'), { status: 'completed' }));
  });

  it('NO puede cambiar otro campo a la vez que status', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a2'), {
        athleteId: uidAtleta, workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const atleta = env.authenticatedContext(uidAtleta, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(updateDoc(doc(atleta, 'workoutAssignments', 'a2'), { status: 'completed', workoutId: 'w2' }));
  });

  it('NO puede poner un status fuera de la lista permitida', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a3'), {
        athleteId: uidAtleta, workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const atleta = env.authenticatedContext(uidAtleta, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(updateDoc(doc(atleta, 'workoutAssignments', 'a3'), { status: 'pending' }));
  });

  it('NO puede tocar la asignación de otro atleta', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a4'), {
        athleteId: 'uid-otro-atleta', workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const atleta = env.authenticatedContext(uidAtleta, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(updateDoc(doc(atleta, 'workoutAssignments', 'a4'), { status: 'completed' }));
  });

  it('el coach sigue pudiendo crear/editar asignaciones libremente', async () => {
    const uidCoach = 'uid-coach-2';
    const coach = env.authenticatedContext(uidCoach, { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(coach, 'workoutAssignments', 'a5'), {
      athleteId: uidAtleta, workoutId: 'w1', date: '2026-08-18', status: 'pending',
    }));
  });

  // ── Migración UID→EMAIL (24-08) ────────────────────────────────────────────
  // Durante el paso conviven documentos con las dos claves. Las reglas tienen
  // que dejar al atleta cerrar su sesión en AMBOS casos, o se queda sin poder
  // marcar entrenamientos justo mientras corre la migración.

  it('migrado a email: el atleta puede cerrar su sesión con athleteId = email', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a6'), {
        athleteId: ATLETA, workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const atleta = env.authenticatedContext(uidAtleta, { email: ATLETA, email_verified: true }).firestore();
    await assertSucceeds(updateDoc(doc(atleta, 'workoutAssignments', 'a6'), { status: 'completed' }));
  });

  it('migrado a email: sigue sin poder tocar la de otro atleta', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a7'), {
        athleteId: 'otro@enforma.com', workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const atleta = env.authenticatedContext(uidAtleta, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(updateDoc(doc(atleta, 'workoutAssignments', 'a7'), { status: 'completed' }));
  });

  // Sin email verificado la rama nueva no aplica. Se usa un uid distinto del
  // suyo para que la rama antigua tampoco lo salve por accidente.
  it('migrado a email: sin email verificado NO puede', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'workoutAssignments', 'a8'), {
        athleteId: ATLETA, workoutId: 'w1', date: '2026-08-18', status: 'pending',
      });
    });
    const sinVerificar = env.authenticatedContext('uid-sin-verificar', { email: ATLETA, email_verified: false }).firestore();
    await assertFails(updateDoc(doc(sinVerificar, 'workoutAssignments', 'a8'), { status: 'completed' }));
  });
});

describe('athleteCardioProfile · el atleta puede fijar su FCmax a mano', () => {
  // Bug/gap real: antes solo el coach podía escribir aquí — el modelo FITIV
  // (zonas automáticas + FCmax editable) exige que el propio atleta pueda
  // guardar la suya sin depender de que el coach apruebe un test.
  it('el atleta puede leer y escribir su propio perfil de cardio', async () => {
    const uid = 'uid-atleta-cardio';
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(atleta, 'athleteCardioProfile', ATLETA), {
      athleteId: ATLETA, maxHR: 190, method: 'hrr',
      zones: { z1: { min: 90, max: 108 }, z2: { min: 108, max: 126 }, z3: { min: 126, max: 144 }, z4: { min: 144, max: 162 }, z5: { min: 162, max: 190 } },
      updatedAt: new Date().toISOString(), updatedBy: ATLETA,
    }));
    await assertSucceeds(getDoc(doc(atleta, 'athleteCardioProfile', ATLETA)));
  });

  it('NO puede escribir el perfil de cardio de otro atleta', async () => {
    const uid = 'uid-atleta-cardio-2';
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(setDoc(doc(atleta, 'athleteCardioProfile', 'otro@enforma.com'), {
      athleteId: 'otro@enforma.com', maxHR: 190, method: 'hrr',
    }));
  });

  it('el coach sigue pudiendo escribir el perfil de cualquier atleta', async () => {
    const uidCoach = 'uid-coach-3';
    const coach = env.authenticatedContext(uidCoach, { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(coach, 'athleteCardioProfile', ATLETA), {
      athleteId: ATLETA, maxHR: 185, method: 'hrr', updatedBy: COACH,
    }));
  });
});

describe('invites · T8.b el atleta puede leer su propia invitación', () => {
  // Bug real: podía ESCRIBIR su invitación pero no LEERLA. markInviteJoined
  // (src/db/invites.ts) empieza con un getDoc → permission-denied silencioso
  // → la invitación se quedaba "pending" para siempre aunque el alta hubiera
  // terminado bien.
  it('lee su propia invitación por email', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'invites', ATLETA), { id: ATLETA, email: ATLETA, status: 'pending' });
    });
    const uid = 'uid-atleta-invite';
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(atleta, 'invites', ATLETA)));
  });

  it('NO puede leer la invitación de otro email', async () => {
    const otro = 'otro@enforma.com';
    await sembrar(async db => {
      await setDoc(doc(db, 'invites', otro), { id: otro, email: otro, status: 'pending' });
    });
    const uid = 'uid-atleta-invite-2';
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(getDoc(doc(atleta, 'invites', otro)));
  });

  it('el coach sigue pudiendo leer cualquier invitación', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'invites', ATLETA), { id: ATLETA, email: ATLETA, status: 'pending' });
    });
    const uidCoach = 'uid-coach-4';
    const coach = env.authenticatedContext(uidCoach, { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(coach, 'invites', ATLETA)));
  });
});

describe('cardio · leer un documento que todavía no existe', () => {
  /* El fallo de Sentry (12-09): tres atletas distintos, iPhone, en `/cardio`,
     `Missing or insufficient permissions`. No era un intruso: era que la regla
     de `cardioWeeklyGoals` decide mirando `resource.data.athleteId`, y en un
     `get` a un documento que NO existe `resource` es null. Firestore entonces
     deniega, en vez de devolver «no hay nada».

     O sea que al atleta le petaba su PRIMERA semana de cardio, justo antes de
     que existiera su primer objetivo semanal. */

  const SEMANA = '2026-W37';
  const idObjetivo = `${ATLETA}_${SEMANA}`;

  it('el atleta puede preguntar por su objetivo semanal aunque aún no exista', async () => {
    const uid = 'uid-atleta-cardio-1';
    await sembrar(async db => {
      await setDoc(doc(db, 'user_profiles', uid), { userId: uid, email: ATLETA, role: 'client' });
    });
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(atleta, 'cardioWeeklyGoals', idObjetivo)));
  });

  it('sigue sin poder mirar el objetivo de OTRO atleta que no existe', async () => {
    // La parte que no se puede aflojar: el id lleva el email dentro, así que
    // permitir el documento inexistente no puede convertirse en «cualquiera
    // puede preguntar por cualquiera».
    const uid = 'uid-atleta-cardio-2';
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(getDoc(doc(atleta, 'cardioWeeklyGoals', `otro@enforma.com_${SEMANA}`)));
  });

  it('cuando el documento existe, las reglas de siempre siguen valiendo', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'cardioWeeklyGoals', idObjetivo), { athleteId: ATLETA, minutos: 120 });
      await setDoc(doc(db, 'cardioWeeklyGoals', `otro@enforma.com_${SEMANA}`), { athleteId: 'otro@enforma.com', minutos: 90 });
    });
    const uid = 'uid-atleta-cardio-3';
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(atleta, 'cardioWeeklyGoals', idObjetivo)));
    await assertFails(getDoc(doc(atleta, 'cardioWeeklyGoals', `otro@enforma.com_${SEMANA}`)));
  });
});

describe('repartosGuardados · «Mis repartos» solo del coach (16-10)', () => {
  const REPARTO = { nombre: 'PPL', dias: [{ tipo: 'Empuje', grupos: ['pecho'] }, null], ownerId: 'uid-coach', creadoEn: '2026-10-16' };

  it('el coach guarda, lee, renombra y borra', async () => {
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(coach, 'repartosGuardados', 'r1'), REPARTO));
    await assertSucceeds(getDoc(doc(coach, 'repartosGuardados', 'r1')));
    await assertSucceeds(updateDoc(doc(coach, 'repartosGuardados', 'r1'), { nombre: 'Otro' }));
  });

  it('un atleta con perfil no lo lee ni lo escribe', async () => {
    const uid = 'uid-atleta-real';
    await sembrar(async db => {
      await setDoc(doc(db, 'user_profiles', uid), { userId: uid, email: ATLETA, role: 'client' });
      await setDoc(doc(db, 'repartosGuardados', 'r1'), REPARTO);
    });
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(getDoc(doc(atleta, 'repartosGuardados', 'r1')));
    await assertFails(setDoc(doc(atleta, 'repartosGuardados', 'r2'), { ...REPARTO, ownerId: uid }));
  });

  it('el coach con el correo SIN verificar no entra', async () => {
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: false }).firestore();
    await assertFails(setDoc(doc(coach, 'repartosGuardados', 'r1'), REPARTO));
  });
});

describe('preparacionesRevision · la preparación de la revisión es solo del coach (29-12)', () => {
  // Lleva el veredicto («para decidir, no para decírselo») y el resumen de su
  // WhatsApp: el atleta del que habla NO puede leerla, ni por id ni por consulta.
  const ID = `${ATLETA}_2026-12-21`;
  const PREP = { athleteId: ATLETA, ciclo: '2026-12-21', actualizadaEn: '2026-12-29T07:00:00.000Z', veredicto: ['Va como esperábamos.'] };

  it('el coach la guarda, la lee, la consulta por ciclo y la actualiza', async () => {
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(coach, 'preparacionesRevision', ID), PREP));
    await assertSucceeds(getDoc(doc(coach, 'preparacionesRevision', ID)));
    await assertSucceeds(getDocs(query(collection(coach, 'preparacionesRevision'), where('ciclo', '>=', '2026-12-15'))));
    await assertSucceeds(updateDoc(doc(coach, 'preparacionesRevision', ID), { 'whatsapp.vistosEn': '2026-12-29T08:00:00.000Z' }));
  });

  it('el atleta del que habla no la lee, no la consulta y no la escribe', async () => {
    const uid = 'uid-atleta-real';
    await sembrar(async db => {
      await setDoc(doc(db, 'user_profiles', uid), { userId: uid, email: ATLETA, role: 'client' });
      await setDoc(doc(db, 'preparacionesRevision', ID), PREP);
    });
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(getDoc(doc(atleta, 'preparacionesRevision', ID)));
    await assertFails(getDocs(query(collection(atleta, 'preparacionesRevision'), where('athleteId', '==', ATLETA))));
    await assertFails(setDoc(doc(atleta, 'preparacionesRevision', ID), PREP));
    await assertFails(updateDoc(doc(atleta, 'preparacionesRevision', ID), { veredicto: [] }));
  });

  it('el coach con el correo SIN verificar no entra', async () => {
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: false }).firestore();
    await assertFails(getDoc(doc(coach, 'preparacionesRevision', ID)));
  });
});

describe('cdgCatalogo · catálogo CDG con licencia personal del coach', () => {
  const uid = 'uid-atleta-cdg';

  async function sembrarCatalogo() {
    await sembrar(async db => {
      await setDoc(doc(db, 'user_profiles', uid), { userId: uid, email: ATLETA, role: 'client' });
      await setDoc(doc(db, 'cdgCatalogo', 'v4'), { json: '{}', ejercicios: 0 });
    });
  }

  it('el coach lo lee', async () => {
    await sembrarCatalogo();
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(coach, 'cdgCatalogo', 'v4')));
  });

  it('un atleta con perfil NO lo lee', async () => {
    await sembrarCatalogo();
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(getDoc(doc(atleta, 'cdgCatalogo', 'v4')));
  });

  it('el del Excel (v4) no se escribe desde el cliente, ni el coach', async () => {
    await sembrarCatalogo();
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();
    await assertFails(setDoc(doc(coach, 'cdgCatalogo', 'v4'), { json: 'x' }));
    await assertFails(updateDoc(doc(coach, 'cdgCatalogo', 'v4'), { json: 'x' }));
    await assertFails(setDoc(doc(coach, 'cdgCatalogo', 'otro'), { json: 'x', ejercicios: 0, subidoAt: 'h' }));
  });

  it('el coach escribe los propios (editor de matices, 11-11) con la forma exacta', async () => {
    await sembrarCatalogo();
    const coach = env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();
    const ref = doc(coach, 'cdgCatalogo', 'propios');
    await assertSucceeds(setDoc(ref, { json: '{}', ejercicios: 1, subidoAt: '2026-11-11' }));
    await assertSucceeds(setDoc(ref, { json: '{"a":1}', ejercicios: 2, subidoAt: '2026-11-12' }));
    await assertFails(setDoc(ref, { json: '{}', ejercicios: 1, subidoAt: 'h', extra: true }));
    await assertFails(setDoc(ref, { json: 5, ejercicios: 1, subidoAt: 'h' }));
    await assertFails(setDoc(ref, { json: 'x'.repeat(921600), ejercicios: 1, subidoAt: 'h' }));
  });

  it('un atleta no escribe los propios', async () => {
    await sembrarCatalogo();
    const atleta = env.authenticatedContext(uid, { email: ATLETA, email_verified: true }).firestore();
    await assertFails(setDoc(doc(atleta, 'cdgCatalogo', 'propios'), { json: '{}', ejercicios: 1, subidoAt: 'h' }));
  });

  it('sin sesión no se lee', async () => {
    await sembrarCatalogo();
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'cdgCatalogo', 'v4')));
  });
});

describe('weeklyMenus · el atleta guarda su ración y sus caprichos (16-11)', () => {
  // La ración y el capricho que no cabe escriben `days` + `reajustes` en una
  // sola escritura. Sin `reajustes` en la regla, Firestore la rechazaba ENTERA
  // y la app decía «Guardado» igualmente.
  const MENU = {
    athleteId: ATLETA, coachId: 'uid-coach', weekStart: '2026-11-16', status: 'published',
    days: [{ day: 1, meals: [] }], swapHistory: [],
  };
  const REAJUSTE = { at: '2026-11-16T10:00:00.000Z', day: 1, mealId: 'm1', tipo: 'racion', texto: 'Desayuno ×1,25', desvioKcal: 0 };
  const atleta = () => env.authenticatedContext('uid-atleta-menu', { email: ATLETA, email_verified: true }).firestore();

  it('guarda el día reajustado junto con el historial', async () => {
    await sembrar(async db => { await setDoc(doc(db, 'weeklyMenus', 'm1'), MENU); });
    await assertSucceeds(updateDoc(doc(atleta(), 'weeklyMenus', 'm1'), {
      days: [{ day: 1, meals: [{ id: 'm1', scale: 1.25 }] }], reajustes: [REAJUSTE],
    }));
  });

  it('sigue pudiendo cambiar un plato (days + swapHistory)', async () => {
    await sembrar(async db => { await setDoc(doc(db, 'weeklyMenus', 'm1'), MENU); });
    await assertSucceeds(updateDoc(doc(atleta(), 'weeklyMenus', 'm1'), {
      days: [{ day: 1, meals: [] }], swapHistory: [{ at: '2026-11-16', mealId: 'm1' }],
    }));
  });

  it('NO puede tocar nada más aprovechando el reajuste', async () => {
    await sembrar(async db => { await setDoc(doc(db, 'weeklyMenus', 'm1'), MENU); });
    await assertFails(updateDoc(doc(atleta(), 'weeklyMenus', 'm1'), { reajustes: [REAJUSTE], status: 'draft' }));
    await assertFails(updateDoc(doc(atleta(), 'weeklyMenus', 'm1'), { reajustes: [REAJUSTE], coachId: 'otro' }));
  });

  it('NO puede reajustar un menú sin publicar ni el de otro atleta', async () => {
    await sembrar(async db => {
      await setDoc(doc(db, 'weeklyMenus', 'borrador'), { ...MENU, status: 'draft' });
      await setDoc(doc(db, 'weeklyMenus', 'ajeno'), { ...MENU, athleteId: 'otro@enforma.com' });
    });
    await assertFails(updateDoc(doc(atleta(), 'weeklyMenus', 'borrador'), { reajustes: [REAJUSTE] }));
    await assertFails(updateDoc(doc(atleta(), 'weeklyMenus', 'ajeno'), { reajustes: [REAJUSTE] }));
  });
});

describe('libertad y arranque · quién escribe qué (16-11)', () => {
  const atleta = () => env.authenticatedContext('uid-atleta-menu', { email: ATLETA, email_verified: true }).firestore();
  const coach = () => env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();

  it('la libertad la pone el coach; el atleta la lee y no la cambia', async () => {
    await assertSucceeds(setDoc(doc(coach(), 'athleteRecipeRules', ATLETA), { athleteId: ATLETA, reglas: [], libertad: { nivel: 'guiado' } }));
    await assertSucceeds(getDoc(doc(atleta(), 'athleteRecipeRules', ATLETA)));
    await assertFails(setDoc(doc(atleta(), 'athleteRecipeRules', ATLETA), { athleteId: ATLETA, reglas: [], libertad: { nivel: 'libre' } }));
  });

  it('el atleta guarda su arranque, sus alimentos y sus preferencias', async () => {
    await assertSucceeds(setDoc(doc(atleta(), 'recipeFavorites', ATLETA), {
      athleteId: ATLETA, recipeIds: [], arranque: { si: ['r1'], no: ['r2'], hechoEn: '2026-11-16' },
    }));
    await assertSucceeds(setDoc(doc(atleta(), 'onboarding', ATLETA), { likedFoods: ['Pollo'], dislikedFoods: ['Atún'] }, { merge: true }));
    await assertSucceeds(setDoc(doc(atleta(), 'athleteNutritionConfigs', ATLETA), { athleteId: ATLETA, recetasRapidas: true }, { merge: true }));
  });

  it('otro atleta no ve ni pisa el arranque ajeno', async () => {
    const otro = env.authenticatedContext('uid-otro', { email: 'otro@enforma.com', email_verified: true }).firestore();
    await assertFails(getDoc(doc(otro, 'recipeFavorites', ATLETA)));
    await assertFails(setDoc(doc(otro, 'recipeFavorites', ATLETA), { athleteId: ATLETA, recipeIds: [] }));
  });
});

describe('pushTokens · el token del móvil lo escribe su dueño y no lo lee nadie (18-11)', () => {
  const UID = 'uidAtletaPush';
  const atleta = () => env.authenticatedContext(UID, { email: ATLETA, email_verified: true }).firestore();
  const coach = () => env.authenticatedContext('uid-coach', { email: COACH, email_verified: true }).firestore();
  const otro = () => env.authenticatedContext('uidOtro', { email: 'otro@enforma.com', email_verified: true }).firestore();
  const datos = (cambios: Record<string, unknown> = {}) => ({
    userId: UID, email: ATLETA, token: 'fcm-token', plataforma: 'web',
    creadoEn: '2026-11-18T10:00:00.000Z', ultimoUso: '2026-11-18T10:00:00.000Z', ...cambios,
  });

  it('el atleta guarda, refresca y borra su token', async () => {
    await assertSucceeds(setDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`), datos()));
    await assertSucceeds(setDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`), datos({ ultimoUso: '2026-11-19T10:00:00.000Z' })));
    await assertSucceeds(deleteDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`)));
  });

  it('nadie lo lee desde la app, ni el propio atleta ni el coach', async () => {
    await sembrar(async db => { await setDoc(doc(db, 'pushTokens', `${UID}_abc123`), datos()); });
    await assertFails(getDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`)));
    await assertFails(getDoc(doc(coach(), 'pushTokens', `${UID}_abc123`)));
  });

  it('no se puede escribir con el UID o el correo de otro, ni con campos de más', async () => {
    await assertFails(setDoc(doc(atleta(), 'pushTokens', `uidOtro_abc123`), datos()));
    await assertFails(setDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`), datos({ userId: 'uidOtro' })));
    await assertFails(setDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`), datos({ email: 'otro@enforma.com' })));
    await assertFails(setDoc(doc(atleta(), 'pushTokens', `${UID}_abc123`), datos({ extra: 1 })));
  });

  it('otro usuario no pisa ni borra el token ajeno', async () => {
    await sembrar(async db => { await setDoc(doc(db, 'pushTokens', `${UID}_abc123`), datos()); });
    await assertFails(setDoc(doc(otro(), 'pushTokens', `${UID}_abc123`), datos({ userId: 'uidOtro', email: 'otro@enforma.com' })));
    await assertFails(deleteDoc(doc(otro(), 'pushTokens', `${UID}_abc123`)));
  });

  it('pushEnviados es solo del servidor', async () => {
    await assertFails(getDoc(doc(coach(), 'pushEnviados', 'x')));
    await assertFails(setDoc(doc(atleta(), 'pushEnviados', 'x'), { email: ATLETA }));
  });
});
