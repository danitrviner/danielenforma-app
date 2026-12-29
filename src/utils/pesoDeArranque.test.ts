import { describe, it, expect } from 'vitest';
import { pesoDeArranque } from './pesoDeArranque';
import { semanasDelPlan, arranquesDelPlan, trazadoDelPlan } from './seguimientoPlan';
import type { NutritionProgram } from '../types';

const w = (date: string, weight: number) => ({ date, weight });
const DESDE = '2026-11-09';

describe('pesoDeArranque', () => {
  it('manda la primera semana de la fase si hay pesajes', () => {
    expect(pesoDeArranque({ pesos: [w('2026-11-06', 78), w('2026-11-10', 79), w('2026-11-12', 79.4)], desde: DESDE, pesoAlta: 70 }))
      .toEqual({ peso: 79.2, origen: 'primera-semana' });
  });
  it('sin pesaje la primera semana, el último de las dos semanas anteriores', () => {
    expect(pesoDeArranque({ pesos: [w('2026-10-01', 75), w('2026-11-06', 78), w('2026-11-20', 80)], desde: DESDE, pesoAlta: 70 }))
      .toEqual({ peso: 78, origen: 'antes' });
  });
  it('si no hay nada antes, el primero de las dos semanas siguientes', () => {
    expect(pesoDeArranque({ pesos: [w('2026-11-16', 80), w('2026-11-18', 81)], desde: DESDE, pesoAlta: 70 }))
      .toEqual({ peso: 80.5, origen: 'despues' });
  });
  it('con los pesajes lejos, el peso del alta', () => {
    expect(pesoDeArranque({ pesos: [w('2026-08-01', 74), w('2027-01-20', 83)], desde: DESDE, pesoAlta: 79 }))
      .toEqual({ peso: 79, origen: 'alta' });
  });
  it('sin alta, el pesaje más cercano; sin nada, null', () => {
    expect(pesoDeArranque({ pesos: [w('2026-08-01', 74), w('2026-12-20', 83)], desde: DESDE, pesoAlta: 0 }))
      .toEqual({ peso: 83, origen: 'cercano' });
    expect(pesoDeArranque({ pesos: [], desde: DESDE })).toBeNull();
  });
});

describe('un plan creado se traza siempre', () => {
  const programa: NutritionProgram = {
    athleteId: 'a@a.com', startDate: DESDE,
    phases: [
      { id: 'f1', name: 'Volumen', weeks: 12, dietId: '', objetivo: 'volumen', targetWeight: 82.8 },
      { id: 'f2', name: 'Déficit', weeks: 4, dietId: '', objetivo: 'deficit' },
    ],
  };
  const base = { program: programa, diets: [], registros: [], pasos: [], pasosBase: 8000, hoy: '2026-12-29' };

  it('sin pesaje en la primera semana ya no deja la proyección en blanco (caso Fede)', () => {
    const semanas = semanasDelPlan({ ...base, pesos: [w('2026-11-06', 79), w('2026-11-20', 79.6), w('2026-12-27', 80.9)] });
    expect(semanas).toHaveLength(16);
    expect(semanas.every(s => s.esperado != null && s.franja != null)).toBe(true);
    expect(semanas[0].esperado).toBeCloseTo(79.1, 1);
    expect(semanas.find(s => s.real != null)?.estado).toBeTruthy();
  });
  it('sin un solo pesaje sale del peso del alta', () => {
    const semanas = semanasDelPlan({ ...base, pesos: [], pesoAlta: 79 });
    expect(semanas.every(s => s.esperado != null)).toBe(true);
  });
  it('sin pesajes ni alta no inventa nada', () => {
    expect(semanasDelPlan({ ...base, pesos: [] }).every(s => s.esperado == null)).toBe(true);
    expect(trazadoDelPlan(programa, [])).toEqual([]);
  });
  it('con pesajes la primera semana todo sigue igual que antes', () => {
    const a = arranquesDelPlan(programa, [w('2026-11-10', 79), w('2026-11-12', 79.4)], 60);
    expect(a[0]).toMatchObject({ ref: 79.2, origen: 'primera-semana', pesoFin: 82.8 });
    expect(a[1]).toMatchObject({ ref: 82.8, origen: 'fase-anterior' });
  });
  it('la línea del road map sale del arranque de la fase y traza las fases sin peso objetivo', () => {
    const t = trazadoDelPlan(programa, [w('2026-01-10', 70), w('2026-11-06', 79)]);
    expect(t[0]).toEqual({ date: DESDE, weight: 79, esHito: false }); // no del primer pesaje de su vida (70)
    expect(t).toHaveLength(3);
    expect(t[1]).toEqual({ date: '2027-02-01', weight: 82.8, esHito: true });
    expect(t[2].weight).toBeLessThan(82.8); // el déficit sin meta baja al ritmo de su objetivo
  });
});
