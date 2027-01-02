import { describe, it, expect, vi } from 'vitest';
import { esGrupoMuscular, fuenteEnSeco, GRUPOS_MUSCULARES, leerArgumentos, leerEntrada, leerEnv, lineaDeCandidato, mandarAviso, vetadosDe, type Apunte } from './asistente';
import type { Exercise } from '../src/types';
import type { FuenteDeDatos } from '../src/ai/tools/datos';

/* El puente del asistente para Claude Code. Lo que NO puede fallar es el modo
   en seco: es lo que deja validar una propuesta contra los datos reales de un
   atleta sin escribirle nada. Si una escritura se colara, no daría error: daría
   una propuesta de prueba en la bandeja de Dani o un hecho falso en la ficha. */

describe('fuenteEnSeco', () => {
  const real = {
    getMesocycles: vi.fn(async () => [{ id: 'm1' }]),
    createAiProposal: vi.fn(async (d: object) => ({ id: 'real', ...d })),
    updateAiProposal: vi.fn(async () => undefined),
    appendDossierFacts: vi.fn(async () => ({})),
    createCoachClientTask: vi.fn(async (d: object) => ({ id: 'real', ...d })),
    saveCoachReport: vi.fn(async (d: object) => ({ id: 'real', ...d })),
    coachActual: () => ({ uid: 'coach', email: 'c@x.com' }),
    isLocalBypassActive: () => false,
  };
  const fuente = (apuntes: Apunte[]) => fuenteEnSeco(real as unknown as FuenteDeDatos, apuntes);

  it('las lecturas pasan a la fuente real', async () => {
    const apuntes: Apunte[] = [];
    expect(await fuente(apuntes).getMesocycles('ana@x.com')).toEqual([{ id: 'm1' }]);
    expect(real.getMesocycles).toHaveBeenCalledWith('ana@x.com');
    expect(apuntes).toEqual([]);
  });

  it('ninguna escritura llega a la fuente real: se apunta y devuelve un id de mentira', async () => {
    const apuntes: Apunte[] = [];
    const f = fuente(apuntes) as unknown as Record<string, (...a: unknown[]) => Promise<{ id: string }>>;
    const p = await f.createAiProposal({ athleteId: 'ana@x.com', kind: 'diet' });
    await f.updateAiProposal('p1', { status: 'approved' });
    await f.appendDossierFacts('ana@x.com', [{ text: 'hecho' }]);
    await f.createCoachClientTask({ title: 't' });
    await f.saveCoachReport({ status: 'draft' });
    expect(p).toMatchObject({ id: 'SECO_1', athleteId: 'ana@x.com', kind: 'diet' });
    expect(apuntes.map(a => a.metodo)).toEqual(['createAiProposal', 'updateAiProposal', 'appendDossierFacts', 'createCoachClientTask', 'saveCoachReport']);
    for (const m of ['createAiProposal', 'updateAiProposal', 'appendDossierFacts', 'createCoachClientTask', 'saveCoachReport'] as const) {
      expect(real[m], m).not.toHaveBeenCalled();
    }
  });

  it('lo que no es una función (o no escribe) se devuelve tal cual', () => {
    expect(fuente([]).coachActual()).toEqual({ uid: 'coach', email: 'c@x.com' });
  });
});

describe('argumentos y entrada', () => {
  it('separa lo posicional de las banderas, con y sin valor', () => {
    expect(leerArgumentos(['tool', 'get_diet', '{"a":1}', '--escribir'])).toEqual({ posicionales: ['tool', 'get_diet', '{"a":1}'], banderas: { escribir: true } });
    expect(leerArgumentos(['clips', 'a@x.com', '--n', '3', '--completo'])).toEqual({ posicionales: ['clips', 'a@x.com'], banderas: { n: '3', completo: true } });
    expect(leerArgumentos(['aprobar', 'p1', '--nota', 'subo dorsal'])).toEqual({ posicionales: ['aprobar', 'p1'], banderas: { nota: 'subo dorsal' } });
  });
  it('--vetados lleva valor: no se come el siguiente posicional ni se queda en «true»', () => {
    expect(leerArgumentos(['candidatos', 'a@x.com', 'pecho', '--vetados', 'press militar,búlgara', '--n', '5']))
      .toEqual({ posicionales: ['candidatos', 'a@x.com', 'pecho'], banderas: { vetados: 'press militar,búlgara', n: '5' } });
  });
  it('sin --escribir no hay bandera de escribir: el valor por defecto es en seco', () => {
    expect(leerArgumentos(['tool', 'propose_diet_update', '{}']).banderas.escribir).toBeUndefined();
  });
  it('la entrada de una tool tiene que ser un objeto JSON', () => {
    expect(leerEntrada('{"athlete_email":"a@x.com"}')).toEqual({ athlete_email: 'a@x.com' });
    expect(leerEntrada(undefined)).toEqual({});
    expect(() => leerEntrada('[1,2]')).toThrow(/objeto JSON/);
    expect(() => leerEntrada('no es json')).toThrow();
  });
  it('lee un .env con y sin comillas y salta lo que no es una variable', () => {
    expect(leerEnv('# comentario\nA=1\nB="dos palabras"\n\nC=\'x\'\nsin igual')).toEqual({ A: '1', B: 'dos palabras', C: 'x' });
  });
});

/* El aviso al atleta al aprobar desde el puente (08-12-2026): se crea una vez
   en su campana, suena una vez en su móvil, y nunca tumba la aprobación. */
describe('mandarAviso', () => {
  type Doc = Record<string, unknown>;
  function firestoreFalso(inicial: Record<string, Record<string, Doc>>) {
    const datos: Record<string, Record<string, Doc>> = JSON.parse(JSON.stringify(inicial));
    return {
      datos,
      collection(coleccion: string) {
        return {
          where: (campo: string, _op: string, valor: unknown) => ({
            get: async () => ({ docs: Object.entries(datos[coleccion] ?? {}).filter(([, d]) => d[campo] === valor).map(([id, d]) => ({ id, data: () => d, ref: { delete: async () => { delete datos[coleccion][id]; } } })) }),
          }),
          doc: (id: string) => ({
            create: async (v: Doc) => {
              datos[coleccion] ??= {};
              if (datos[coleccion][id]) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
              datos[coleccion][id] = v;
            },
          }),
        };
      },
    };
  }
  const AVISO = {
    clave: 'notif_mc_propuesta_p1',
    aviso: { recipientEmail: 'ana@x.com', type: 'coach_mensaje' as const, title: 'Dani te ha escrito', body: 'Hola', link: 'home', createdAt: '2026-12-08T10:00:00.000Z', read: false },
  };
  const fcm = (ok = true) => {
    const enviar = vi.fn(async (m: { tokens: string[] }) => ({ successCount: ok ? m.tokens.length : 0, failureCount: ok ? 0 : m.tokens.length, responses: m.tokens.map(() => ({ success: ok })) }));
    return { enviar, mensajeria: { sendEachForMulticast: enviar } };
  };
  type Db = Parameters<typeof mandarAviso>[0];

  it('crea el aviso en la campana y lo manda al móvil', async () => {
    const db = firestoreFalso({ pushTokens: { t1: { email: 'ana@x.com', token: 'tok-1' } } });
    const { enviar, mensajeria } = fcm();
    const dicho = await mandarAviso(db as unknown as Db, mensajeria, AVISO);
    expect(dicho).toContain('mandado al móvil (1 dispositivo)');
    expect(db.datos.notifications['notif_mc_propuesta_p1']).toMatchObject({ id: 'notif_mc_propuesta_p1', recipientEmail: 'ana@x.com', title: 'Dani te ha escrito' });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar.mock.calls[0][0].tokens).toEqual(['tok-1']);
  });

  it('si el aviso ya existía no suena otra vez', async () => {
    const db = firestoreFalso({ pushTokens: { t1: { email: 'ana@x.com', token: 'tok-1' } }, notifications: { notif_mc_propuesta_p1: { id: 'notif_mc_propuesta_p1' } } });
    const { enviar, mensajeria } = fcm();
    expect(await mandarAviso(db as unknown as Db, mensajeria, AVISO)).toContain('ya existía');
    expect(enviar).not.toHaveBeenCalled();
  });

  it('sin dispositivos queda en la campana y lo dice', async () => {
    const db = firestoreFalso({ pushTokens: {} });
    const { enviar, mensajeria } = fcm();
    const dicho = await mandarAviso(db as unknown as Db, mensajeria, AVISO);
    expect(dicho).toContain('campana');
    expect(dicho).toContain('no tiene los avisos activados');
    expect(db.datos.notifications['notif_mc_propuesta_p1']).toBeTruthy();
    expect(enviar).not.toHaveBeenCalled();
  });

  it('un fallo no lanza: la propuesta ya está aplicada', async () => {
    const db = { collection: () => { throw new Error('sin red'); } };
    expect(await mandarAviso(db as unknown as Db, null, AVISO)).toMatch(/ya existía|NO mandado/);
  });
});

describe('clip con minutos y su guion', () => {
  it('pone el minuto y el segundo de cada trozo, y se salta los rotos', async () => {
    const { transcripcionConTiempos } = await import('./asistente');
    expect(transcripcionConTiempos([
      { start: 570.4, end: 590, text: ' ahora el press ' }, { start: 'x', text: 'roto' }, { start: 600, text: '' },
    ])).toBe('[9:30 · 570 s] ahora el press');
    expect(transcripcionConTiempos(undefined)).toBe('');
  });

  it('el guion manda cada cosa a su tool y no deja inventar', async () => {
    const { guionDelClip } = await import('../src/ai/guionDelClip');
    const g = guionDelClip('Ana', 'ana@x.com', 'v1');
    for (const pieza of ['clips video v1 --tiempos', 'propose_tareas_atleta', 'add_nota_revision', 'propose_resumen_tecnico', 'cerrar_nota_revision', 'get_notas_revision']) expect(g).toContain(pieza);
    expect(guionDelClip('Ana', 'ana@x.com')).toContain('clips ana@x.com');
  });
});

describe('candidatos', () => {
  const ejercicio = (p: Partial<Exercise> = {}): Exercise => ({
    id: 'e1', name: 'Press banca', muscleGroup: 'pecho', secondaryMuscleGroups: ['triceps'], equipment: ['barra'], ...p,
  } as Exercise);
  const perfil = { nombre: 'Press banca', grupo: 'pecho' as const, veces: 7, series: 3, reps: '6-8', rir: 2, descansoSeg: 150, material: ['barra'] };

  it('el grupo se valida contra los del tipo, no contra una lista copiada', () => {
    expect(esGrupoMuscular('pecho')).toBe(true);
    expect(esGrupoMuscular('Pecho')).toBe(false);
    expect(esGrupoMuscular('pectoral')).toBe(false);
    expect(GRUPOS_MUSCULARES).toContain('rotadores');
  });

  it('los vetados suman la bandera y lo que odia según el alta, limpios', () => {
    expect(vetadosDe('press militar, búlgara ,', { hatedExercises: ['burpees', ' '] })).toEqual(['press militar', 'búlgara', 'burpees']);
    expect(vetadosDe(undefined, null)).toEqual([]);
    // `--vetados` sin valor llega como true: no se convierte en un vetado «true».
    expect(vetadosDe(true, { hatedExercises: [] })).toEqual([]);
  });

  it('con el criterio de Dani: sus veces y su esquema', () => {
    expect(lineaDeCandidato({ ejercicio: ejercicio(), perfil, compatible: true, vetado: false, bloquesSeguidos: 0 }))
      .toBe('- Press banca · Dani ×7 · 3×6-8 · RIR 2 · 150s · no lo ha hecho');
  });

  it('sin criterio de Dani dice que el esquema es el de por defecto', () => {
    const linea = lineaDeCandidato({ ejercicio: ejercicio(), perfil: null, compatible: true, vetado: false, bloquesSeguidos: 1 });
    expect(linea).toContain('Dani ×0');
    expect(linea).toContain('(por defecto)');
    expect(linea).toContain('1 bloque(s) seguidos');
  });

  it('marca lo vetado, lo que no puede hacer con su material y lo que toca rotar', () => {
    const linea = lineaDeCandidato({ ejercicio: ejercicio(), perfil, compatible: false, vetado: true, bloquesSeguidos: 3 });
    expect(linea).toContain('VETADO · SIN SU MATERIAL · ROTAR (3 bloques seguidos)');
  });
});
