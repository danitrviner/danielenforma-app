import { describe, it, expect } from 'vitest';
import { diasEntre, leerPreparacion, preparacionDelCiclo, sinVerEnElChat, ultimoClip, ultimoWhatsapp, whatsappViejo } from './preparacionDeRevision';
import type { PreparacionRevision } from '../types';

const HOY = '2026-12-29';
const prep = (p: Partial<PreparacionRevision>): PreparacionRevision => ({
  id: `a@x_${p.ciclo ?? '2026-12-25'}`, athleteId: 'a@x', ciclo: '2026-12-25', actualizadaEn: '2026-12-28T08:00:00.000Z', ...p,
});

describe('leerPreparacion', () => {
  it('limpia espacios y descarta frases vacías', () => {
    const { secciones, issues } = leerPreparacion({ veredicto: ['  Va   lento. ', '', '  '] }, HOY);
    expect(issues).toEqual([]);
    expect(secciones.veredicto).toEqual(['Va lento.']);
  });

  it('una lista vacía es una sección (borra), una ausente no', () => {
    const { secciones } = leerPreparacion({ lo_que_pide: [] }, HOY);
    expect(secciones).toEqual({ loQuePide: [] });
  });

  it('«no cuadra» exige las dos mitades', () => {
    expect(leerPreparacion({ no_cuadra: [{ dice: 'Dice 4 entrenos' }] }, HOY).issues.length).toBe(1);
    expect(leerPreparacion({ no_cuadra: [{ dice: 'Dice 4', hay: 'hay 3', nota: 'Falta el jueves' }] }, HOY).secciones.noCuadra)
      .toEqual([{ dice: 'Dice 4', hay: 'hay 3', nota: 'Falta el jueves' }]);
  });

  it('«solo tú» exige un tipo de la lista', () => {
    expect(leerPreparacion({ solo_tu: [{ tipo: 'fisio', titulo: 'Rodilla' }] }, HOY).issues.length).toBe(1);
  });

  it('WhatsApp: fecha futura no, contadores enteros, y vacío no', () => {
    expect(leerPreparacion({ whatsapp: { fecha: '2026-12-30', cuenta: ['x'] } }, HOY).issues.length).toBe(1);
    expect(leerPreparacion({ whatsapp: { cuenta: ['x'], videos_sin_ver: 1.5 } }, HOY).issues.length).toBe(1);
    expect(leerPreparacion({ whatsapp: {} }, HOY).issues.length).toBe(1);
    expect(leerPreparacion({ whatsapp: { videos_sin_ver: 0, audios_sin_oir: 2 } }, HOY).secciones.whatsapp)
      .toEqual({ fecha: HOY, cuenta: [], compromisos: [], videosSinVer: 0, audiosSinOir: 2 });
  });

  it('los compromisos valen como texto suelto o con estado', () => {
    const { secciones } = leerPreparacion({ whatsapp: { compromisos: ['Mandar el vídeo', { texto: 'Pesarse tres días', estado: 'lleva 1 de 3' }] } }, HOY);
    expect(secciones.whatsapp?.compromisos).toEqual([{ texto: 'Mandar el vídeo' }, { texto: 'Pesarse tres días', estado: 'lleva 1 de 3' }]);
  });

  it('el clip pide id, fecha y lo que le dijo', () => {
    expect(leerPreparacion({ clip: { video_id: 'ab', fecha: HOY, le_dijiste: ['x'] } }, HOY).issues.length).toBe(1);
    expect(leerPreparacion({ clip: { video_id: 'abcd1234', fecha: HOY, le_dijiste: [] } }, HOY).issues.length).toBe(1);
    expect(leerPreparacion({ clip: { video_id: 'abcd1234', fecha: '2026-12-26', duracion_seg: 700.4, le_dijiste: ['Baja más lento'] } }, HOY).secciones.clip)
      .toEqual({ videoId: 'abcd1234', fecha: '2026-12-26', duracionSeg: 700, leDijiste: ['Baja más lento'] });
  });
});

describe('lo que usa la pantalla', () => {
  const preps = [
    prep({ ciclo: '2026-12-18', whatsapp: { fecha: '2026-12-24', cuenta: ['Del jueves'], compromisos: [], videosSinVer: 2 }, clip: { videoId: 'viejo123', fecha: '2026-12-19', leDijiste: ['x'] } }),
    prep({ ciclo: '2026-12-25', veredicto: ['Este ciclo.'], clip: { videoId: 'nuevo123', fecha: '2026-12-26', leDijiste: ['y'] } }),
    prep({ athleteId: 'otro@x', id: 'otro@x_2026-12-25', whatsapp: { fecha: '2026-12-28', cuenta: ['De otro'], compromisos: [] } }),
  ];

  it('el veredicto solo sale del ciclo que se revisa', () => {
    expect(preparacionDelCiclo(preps, 'A@X', '2026-12-25')?.veredicto).toEqual(['Este ciclo.']);
    expect(preparacionDelCiclo(preps, 'a@x', '2027-01-01')).toBeNull();
  });

  it('el WhatsApp es el último que se conoce, aunque se guardara en el ciclo anterior', () => {
    const w = ultimoWhatsapp(preps, 'a@x');
    expect(w?.resumen.cuenta).toEqual(['Del jueves']);
    expect(w?.preparacionId).toBe('a@x_2026-12-18');
  });

  it('el clip es el más reciente', () => {
    expect(ultimoClip(preps, 'a@x')?.videoId).toBe('nuevo123');
    expect(ultimoClip(preps, 'nadie@x')).toBeNull();
  });

  it('sin ver: null si no hay dato, si ya los vio o si son cero', () => {
    expect(sinVerEnElChat({ fecha: HOY, cuenta: [], compromisos: [] })).toBeNull();
    expect(sinVerEnElChat({ fecha: HOY, cuenta: [], compromisos: [], videosSinVer: 0 })).toBeNull();
    expect(sinVerEnElChat({ fecha: HOY, cuenta: [], compromisos: [], videosSinVer: 2, vistosEn: 'x' })).toBeNull();
    expect(sinVerEnElChat({ fecha: HOY, cuenta: [], compromisos: [], videosSinVer: 2, audiosSinOir: 1 })).toEqual({ videos: 2, audios: 1 });
  });

  it('un resumen de más de tres días se marca como viejo', () => {
    expect(diasEntre('2026-12-26', HOY)).toBe(3);
    expect(whatsappViejo({ fecha: '2026-12-26', cuenta: [], compromisos: [] }, HOY)).toBe(false);
    expect(whatsappViejo({ fecha: '2026-12-25', cuenta: [], compromisos: [] }, HOY)).toBe(true);
  });
});
