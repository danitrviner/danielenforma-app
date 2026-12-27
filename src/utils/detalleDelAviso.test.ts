import { describe, it, expect } from 'vitest';
import { accionDelAviso, lineasDelAviso } from './detalleDelAviso';
import { avisoDeResumenTecnico } from './resumenTecnico';
import { avisoDeTareasNuevas } from './avisosDeTareas';

describe('lo que se lee de un aviso en la campana', () => {
  it('las correcciones llegan enteras, una por línea, aunque el cuerpo se corte', () => {
    const claves = ['Lleva el codo hacia la cadera al bajar, no hacia atrás', 'Para un segundo abajo antes de subir', 'No despegues el glúteo del banco en la última repetición'];
    const a = avisoDeResumenTecnico('a@b.c', 'Press banca', claves, 'k', 'AHORA')!.aviso;
    expect(a.body.length).toBeLessThanOrEqual(120);
    expect(a.body.endsWith('…')).toBe(true);
    expect(lineasDelAviso(a)).toEqual(claves);
  });

  it('varias tareas se leen todas; una sola que cabe no repite detalle', () => {
    const varias = avisoDeTareasNuevas('a@b.c', ['Uno', 'Dos', 'x'.repeat(200)], 'k', 'AHORA')!.aviso;
    expect(lineasDelAviso(varias)).toEqual(['Uno', 'Dos', 'x'.repeat(200)]);
    const una = avisoDeTareasNuevas('a@b.c', ['Pésate tres días'], 'k', 'AHORA')!.aviso;
    expect(una.detalle).toBeUndefined();
    expect(lineasDelAviso(una)).toEqual(['Pésate tres días']);
    const larga = avisoDeTareasNuevas('a@b.c', ['y'.repeat(200)], 'k', 'AHORA')!.aviso;
    expect(lineasDelAviso(larga)).toEqual(['y'.repeat(200)]);
  });

  it('un aviso ya mandado, sin detalle, enseña lo que traía el cuerpo', () => {
    expect(lineasDelAviso({ type: 'tarea_revision', body: 'Codo a la cadera · Para abajo' })).toEqual(['Codo a la cadera', 'Para abajo']);
  });

  it('los demás avisos no se despliegan, y lo raro en detalle se ignora', () => {
    expect(lineasDelAviso({ type: 'coach_mensaje', body: 'Hola · qué tal' })).toEqual([]);
    expect(lineasDelAviso({ type: 'coach_mensaje', body: '', detalle: ['  Uno  ', '', 7 as unknown as string] })).toEqual(['Uno']);
  });

  it('el botón dice a dónde lleva', () => {
    expect(accionDelAviso('training')).toBe('Ir al entreno');
    expect(accionDelAviso('home')).toBe('Ver en Inicio');
    expect(accionDelAviso('checkin')).toBe('Abrir');
    expect(accionDelAviso(undefined)).toBeNull();
  });
});
