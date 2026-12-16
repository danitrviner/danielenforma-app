import { describe, it, expect, vi } from 'vitest';
import { fuenteEnSeco, leerArgumentos, leerEntrada, leerEnv, mandarAviso, type Apunte } from './asistente';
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
