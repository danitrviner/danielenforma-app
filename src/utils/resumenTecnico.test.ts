import { describe, it, expect } from 'vitest';
import { avisoDeResumenTecnico, idDeNotaDeEjercicio, limpiarClave, notaConClaves, resumenDeNota } from './resumenTecnico';

describe('resumen técnico', () => {
  it('limpia la clave y rechaza lo que no vale', () => {
    expect(limpiarClave('  Lleva el codo   a la cadera ')).toEqual({ texto: 'Lleva el codo a la cadera' });
    for (const mala of ['', '   ', 'x'.repeat(91), 'Lo dice la IA', 7]) expect('error' in limpiarClave(mala), String(mala)).toBe(true);
  });

  it('el documento lleva las claves y la observación de siempre para los binarios viejos', () => {
    const n = notaConClaves('ex1', 'a@b.c', ['Uno', 'Dos'], '2026-12-05', 'AHORA');
    expect(n).toEqual({
      exerciseId: 'ex1', athleteId: 'a@b.c', observation: 'Uno · Dos', fechaRevision: '2026-12-05', updatedAt: 'AHORA',
      claves: [{ id: 'c1', texto: 'Uno', fecha: '2026-12-05' }, { id: 'c2', texto: 'Dos', fecha: '2026-12-05' }],
    });
    expect(idDeNotaDeEjercicio('ex1', 'a@b.c')).toBe('ex1_a@b.c');
  });

  it('una nota vieja de texto libre no da franja', () => {
    expect(resumenDeNota(undefined)).toBeNull();
    expect(resumenDeNota({})).toBeNull();
    expect(resumenDeNota({ claves: [] })).toBeNull();
  });

  it('la franja dice de qué revisión son', () => {
    const r = resumenDeNota(notaConClaves('ex1', 'a@b.c', ['Uno'], '2026-12-05', 'AHORA'));
    expect(r?.etiqueta).toBe('Revisión del 5 dic');
    expect(r?.claves.map(c => c.texto)).toEqual(['Uno']);
  });

  it('avisa al dejar correcciones y no al quitarlas', () => {
    const a = avisoDeResumenTecnico('a@b.c', 'Press banca', ['Uno', 'Dos'], 'k', 'AHORA');
    expect(a?.aviso).toMatchObject({ recipientEmail: 'a@b.c', type: 'tarea_revision', title: 'Dani te ha corregido Press banca', body: 'Uno · Dos', link: 'training', detalle: ['Uno', 'Dos'] });
    expect(avisoDeResumenTecnico('a@b.c', 'Press banca', [], 'k', 'AHORA')).toBeNull();
  });
});

describe('el tramo del vídeo', () => {
  const clave = [{ id: 'c1', texto: 'Codo a la cadera', fecha: '2026-12-05' }];

  it('llega al resumen solo si es válido', async () => {
    const { resumenDeNota: r } = await import('./resumenTecnico');
    expect(r({ claves: clave, clip: { videoId: 'abc123', start: 570.4, end: 617.2 } })?.clip).toEqual({ videoId: 'abc123', start: 570, end: 618 });
    expect(r({ claves: clave, clip: { videoId: 'abc123', start: 50, end: 10 } })?.clip).toBeUndefined();
    expect(r({ claves: clave, clip: { videoId: 'a/../b?x=1', start: 1, end: 9 } })?.clip).toBeUndefined();
    expect(r({ claves: clave })?.clip).toBeUndefined();
  });

  it('la URL, lo que dura y el rango', async () => {
    const { urlDelTramo, duracionDelTramo, rangoDelTramo } = await import('./resumenTecnico');
    const clip = { videoId: 'abc123', start: 570, end: 618 };
    expect(urlDelTramo(clip, 'https://clips.test/')).toBe('https://clips.test/embed/abc123?t=570&end=618');
    expect(duracionDelTramo(clip)).toBe('48 s');
    expect(duracionDelTramo({ ...clip, end: 650 })).toBe('1 min 20 s');
    expect(duracionDelTramo({ ...clip, end: 690 })).toBe('2 min');
    expect(rangoDelTramo(clip)).toBe('9:30 – 10:18');
  });
});
