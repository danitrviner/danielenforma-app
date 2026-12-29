import { describe, it, expect } from 'vitest';
import { getPreparacionDeRevision, guardarPreparacionRevision } from './preparacion';
import { usarFuenteDeDatos, type FuenteDeDatos } from './datos';
import { hoyIsoLocal, addDays } from '../../utils/trainingWeek';
import { cicloQueSeRevisa } from '../../utils/colaDeRevisiones';
import type { PreparacionRevision } from '../../types';

const EMAIL = 'ana@x.com';
const HOY = hoyIsoLocal();
const CICLO = cicloQueSeRevisa(HOY, 1);
const ID = `${EMAIL}_${CICLO}`;

let guardadas: PreparacionRevision[] = [];
function fuente(previas: PreparacionRevision[] = [], conPerfil = true): void {
  guardadas = [];
  usarFuenteDeDatos({
    getUserProfileByEmail: async () => (conPerfil ? { email: EMAIL, diaRevision: 1 } : null),
    getPreparacionRevision: async (id: string) => previas.find(p => p.id === id) ?? null,
    savePreparacionRevision: async (p: PreparacionRevision) => { guardadas.push(p); return p; },
    isLocalBypassActive: () => false,
  } as unknown as FuenteDeDatos);
}
const leer = (s: string) => JSON.parse(s) as Record<string, unknown>;

describe('guardar_preparacion_revision', () => {
  it('guarda en el ciclo que se revisa, con el mismo id que busca la pantalla', async () => {
    fuente();
    const r = leer(await guardarPreparacionRevision(EMAIL, { veredicto: ['Va lento: baja 230 g a la semana.'], lo_que_pide: ['Cambiar la sentadilla'] }));
    expect(r.guardada).toBe(true);
    expect(guardadas[0].id).toBe(ID);
    expect(guardadas[0].athleteId).toBe(EMAIL);
    expect(guardadas[0].ciclo).toBe(CICLO);
    expect(guardadas[0].veredicto).toEqual(['Va lento: baja 230 g a la semana.']);
  });

  it('solo cambia las secciones que trae y dice cuáles conserva', async () => {
    fuente([{ id: ID, athleteId: EMAIL, ciclo: CICLO, actualizadaEn: `${HOY}T08:00:00.000Z`, veredicto: ['Uno.'], whatsapp: { fecha: HOY, cuenta: ['Viaja'], compromisos: [], vistosEn: `${HOY}T09:00:00.000Z` } }]);
    const r = leer(await guardarPreparacionRevision(EMAIL, { no_cuadra: [{ dice: 'Dice 4 entrenos', hay: 'la app tiene 3' }] }));
    expect(r.conserva).toEqual(['veredicto', 'whatsapp']);
    expect(guardadas[0].veredicto).toEqual(['Uno.']);
    expect(guardadas[0].whatsapp?.vistosEn).toBeTruthy();
    expect(guardadas[0].noCuadra).toEqual([{ dice: 'Dice 4 entrenos', hay: 'la app tiene 3' }]);
  });

  it('un resumen de WhatsApp nuevo nace sin «ya los he visto»', async () => {
    fuente([{ id: ID, athleteId: EMAIL, ciclo: CICLO, actualizadaEn: `${HOY}T08:00:00.000Z`, whatsapp: { fecha: addDays(HOY, -3), cuenta: ['Viejo'], compromisos: [], videosSinVer: 2, vistosEn: `${HOY}T09:00:00.000Z` } }]);
    await guardarPreparacionRevision(EMAIL, { whatsapp: { cuenta: ['Viaja a Málaga'], videos_sin_ver: 1 } });
    expect(guardadas[0].whatsapp).toEqual({ fecha: HOY, cuenta: ['Viaja a Málaga'], compromisos: [], videosSinVer: 1 });
  });

  it('lo que Dani ya dio por hecho sigue hecho si el asunto vuelve', async () => {
    fuente([{ id: ID, athleteId: EMAIL, ciclo: CICLO, actualizadaEn: `${HOY}T08:00:00.000Z`, soloTu: [{ tipo: 'dinero', titulo: 'Cuota de enero', hechoEn: `${HOY}T09:00:00.000Z` }] }]);
    await guardarPreparacionRevision(EMAIL, { solo_tu: [{ tipo: 'dinero', titulo: 'Cuota de enero' }, { tipo: 'clinico', titulo: 'Rodilla derecha' }] });
    expect(guardadas[0].soloTu).toEqual([
      { tipo: 'dinero', titulo: 'Cuota de enero', hechoEn: `${HOY}T09:00:00.000Z` },
      { tipo: 'clinico', titulo: 'Rodilla derecha' },
    ]);
  });

  it('no guarda nada si se pasa de los límites o viene vacío', async () => {
    fuente();
    const largo = leer(await guardarPreparacionRevision(EMAIL, { veredicto: ['a', 'b', 'c', 'd'] }));
    expect(largo.guardada).toBe(false);
    const vacio = leer(await guardarPreparacionRevision(EMAIL, {}));
    expect(vacio.guardada).toBe(false);
    const wa = leer(await guardarPreparacionRevision(EMAIL, { whatsapp: { cuenta: ['x'.repeat(201)] } }));
    expect(wa.guardada).toBe(false);
    expect(guardadas).toEqual([]);
  });

  it('sin dato de vídeos no escribe un cero', async () => {
    fuente();
    await guardarPreparacionRevision(EMAIL, { whatsapp: { cuenta: ['Viaja'] } });
    expect(guardadas[0].whatsapp).not.toHaveProperty('videosSinVer');
    expect(guardadas[0].whatsapp).not.toHaveProperty('audiosSinOir');
  });

  it('solo acepta el ciclo que se revisa o el anterior', async () => {
    fuente();
    expect(leer(await guardarPreparacionRevision(EMAIL, { ciclo: addDays(CICLO, 7), veredicto: ['x'] })).guardada).toBe(false);
    expect(leer(await guardarPreparacionRevision(EMAIL, { ciclo: addDays(CICLO, -7), veredicto: ['x'] })).guardada).toBe(true);
    expect(guardadas[0].id).toBe(`${EMAIL}_${addDays(CICLO, -7)}`);
  });

  it('un cliente que no existe no guarda nada', async () => {
    fuente([], false);
    expect(leer(await guardarPreparacionRevision(EMAIL, { veredicto: ['x'] })).guardada).toBe(false);
    expect(guardadas).toEqual([]);
  });
});

describe('get_preparacion_revision', () => {
  it('trae la de este ciclo y la del anterior', async () => {
    fuente([
      { id: ID, athleteId: EMAIL, ciclo: CICLO, actualizadaEn: `${HOY}T08:00:00.000Z`, veredicto: ['Uno.'] },
      { id: `${EMAIL}_${addDays(CICLO, -7)}`, athleteId: EMAIL, ciclo: addDays(CICLO, -7), actualizadaEn: `${HOY}T08:00:00.000Z`, clip: { videoId: 'abcd1234', fecha: addDays(HOY, -8), leDijiste: ['Baja más lento'] } },
    ]);
    const r = leer(await getPreparacionDeRevision(EMAIL));
    expect((r.preparacion as { veredicto: string[] }).veredicto).toEqual(['Uno.']);
    expect((r.ciclo_anterior as { clip: { video_id: string } }).clip.video_id).toBe('abcd1234');
  });

  it('sin preparar devuelve null, no un error', async () => {
    fuente();
    const r = leer(await getPreparacionDeRevision(EMAIL));
    expect(r.preparacion).toBeNull();
    expect(r.error).toBeUndefined();
  });
});
