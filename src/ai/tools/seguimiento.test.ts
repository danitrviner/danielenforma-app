import { describe, it, expect } from 'vitest';
import { elegirMesociclo, mediaSinPerdida, mesesDePeso, tandasDeFotos, tramosDeFases, tramosDeMesociclos } from './seguimiento';
import type { Mesocycle, NutritionProgram, ProgressPhoto } from '../../types';

const meso = (id: string, number: number, startDate: string, weeks: number) => ({ id, number, startDate, weeks }) as Mesocycle;

describe('elegirMesociclo', () => {
  const mesos = [meso('m1', 1, '2026-06-01', 8), meso('m2', 2, '2026-08-01', 12), meso('m3', 3, '2027-01-04', 8)];

  it('sin pedir nada, el que está en curso hoy', () => {
    expect(elegirMesociclo(mesos, '2026-09-15')?.id).toBe('m2');
  });

  it('entre bloques, el último que empezó; antes de todos, el primero', () => {
    expect(elegirMesociclo(mesos, '2026-12-20')?.id).toBe('m2');
    expect(elegirMesociclo(mesos, '2026-01-01')?.id).toBe('m1');
  });

  it('por id o por número', () => {
    expect(elegirMesociclo(mesos, '2026-09-15', { id: 'm3' })?.id).toBe('m3');
    expect(elegirMesociclo(mesos, '2026-09-15', { numero: 1 })?.id).toBe('m1');
    expect(elegirMesociclo(mesos, '2026-09-15', { numero: 7 })).toBeNull();
  });
});

describe('tandasDeFotos', () => {
  it('agrupa por día, de la más antigua a la más nueva', () => {
    const f = (date: string, view: ProgressPhoto['view']) => ({ id: date + view, athleteId: 'a', date, view, url: `u/${date}/${view}`, uploadedAt: date }) as ProgressPhoto;
    const t = tandasDeFotos([f('2026-10-01', 'side'), f('2026-08-01', 'front'), f('2026-10-01', 'front')]);
    expect(t.map(x => x.fecha)).toEqual(['2026-08-01', '2026-10-01']);
    expect(t[1].fotos.map(x => x.vista)).toEqual(['front', 'side']);
  });
});

describe('historial de peso', () => {
  const programa = {
    athleteId: 'a', startDate: '2026-01-05',
    phases: [
      { id: 'f1', name: 'Volumen', weeks: 12, dietId: 'd', phaseType: 'superavit' },
      { id: 'f2', name: 'Definición', weeks: 8, dietId: 'd', phaseType: 'deficit' },
    ],
  } as unknown as NutritionProgram;

  it('fecha las fases seguidas desde el inicio del programa', () => {
    const t = tramosDeFases(programa);
    expect(t[0]).toMatchObject({ nombre: 'Volumen', desde: '2026-01-05', hasta: '2026-03-29' });
    expect(t[1]).toMatchObject({ nombre: 'Definición', desde: '2026-03-30' });
    expect(tramosDeFases(null)).toEqual([]);
  });

  it('media por mes, cambio frente al mes anterior y fuera las fases de pérdida', () => {
    const regs = [
      { date: '2026-01-10', weight: 70 }, { date: '2026-01-20', weight: 70.4 },
      { date: '2026-02-15', weight: 71 },
      { date: '2026-03-15', weight: 71.6 },
      { date: '2026-04-15', weight: 70.6 },
      { date: '2026-04-16', weight: 900 }, // basura: fuera
    ];
    const meses = mesesDePeso(regs, tramosDeFases(programa));
    expect(meses.map(m => m.media)).toEqual([70.2, 71, 71.6, 70.6]);
    expect(meses.map(m => m.cambioKg)).toEqual([null, 0.8, 0.6, -1]);
    expect(meses[3].fase).toContain('deficit');
    expect(mediaSinPerdida(meses)).toEqual({ kgMes: 0.7, mesesContados: 2 });
  });

  it('los meses sin fase conocida no cuentan; el tipo del mesociclo sirve de fase', () => {
    const regs = [{ date: '2025-10-15', weight: 80 }, { date: '2025-11-15', weight: 78 }, { date: '2025-12-15', weight: 78.5 }];
    expect(mediaSinPerdida(mesesDePeso(regs, []))).toEqual({ kgMes: null, mesesContados: 0 });
    const mesos = tramosDeMesociclos([
      { number: 1, startDate: '2025-10-01', weeks: 8, phaseType: 'definicion' },
      { number: 2, startDate: '2025-11-26', weeks: 8, phaseType: 'hipertrofia' },
      { number: 3, startDate: '2026-02-01', weeks: 8 },
    ]);
    expect(mesos).toHaveLength(2);
    const meses = mesesDePeso(regs, mesos);
    expect(meses.map(m => m.perdida)).toEqual([true, true, false]);
    expect(mediaSinPerdida(meses)).toEqual({ kgMes: 0.5, mesesContados: 1 });
  });

  it('sin datos suficientes no inventa media', () => {
    expect(mediaSinPerdida(mesesDePeso([{ date: '2026-01-10', weight: 70 }], []))).toEqual({ kgMes: null, mesesContados: 0 });
  });
});
