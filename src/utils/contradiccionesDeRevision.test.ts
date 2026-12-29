import { describe, it, expect } from 'vitest';
import { contradiccionesDeRevision, cumplimientoQueDice } from './contradiccionesDeRevision';
import type { NotaRevision, Questionnaire, QuestionnaireResponse } from '../types';

const HOY = '2026-12-29';
const Q = [{
  id: 'q', title: 'Semanal', questions: [
    { id: 'p1', label: '¿Cuánto has cumplido con los entrenos?', type: 'scale', signalKey: 'adherencia.entrenos', scaleMin: 1, scaleMax: 5 },
    { id: 'p2', label: 'Estrés', type: 'scale' },
  ],
}] as unknown as Questionnaire[];
const resp = (valor: number): QuestionnaireResponse => ({
  id: 'r', questionnaireId: 'q', assignmentId: 'a', athleteId: 'ana@x.com', submittedAt: `${HOY}T08:00:00.000Z`,
  answers: [{ questionId: 'p1', value: valor }, { questionId: 'p2', value: 9 }],
});
const nota = (n: Partial<NotaRevision>): NotaRevision => ({
  id: 'n1', athleteId: 'ana@x.com', tipo: 'promesa', texto: 'Cambiarle la sentadilla', fecha: '2026-12-19', origen: 'coach',
  estado: 'abierta', createdAt: '2026-12-19T08:00:00.000Z', ...n,
});
const ids = (x: { id: string }[]) => x.map(c => c.id);

describe('cumplimientoQueDice', () => {
  it('lee la señal de entrenos en su escala', () => {
    expect(cumplimientoQueDice(resp(5), Q)).toEqual({ valor: 5, maximo: 5, fraccion: 1 });
    expect(cumplimientoQueDice(resp(2), Q)?.fraccion).toBe(0.25);
  });
  it('sin respuesta, sin la pregunta o fuera de escala no hay nada que comparar', () => {
    expect(cumplimientoQueDice(null, Q)).toBeNull();
    expect(cumplimientoQueDice({ ...resp(5), answers: [{ questionId: 'p2', value: 3 }] }, Q)).toBeNull();
    expect(cumplimientoQueDice(resp(9), Q)).toBeNull();
  });
});

describe('contradiccionesDeRevision', () => {
  it('dice «todo» y la app tiene 3 de 4', () => {
    const r = contradiccionesDeRevision({ hoy: HOY, respuesta: resp(5), questionnaires: Q, sesiones: { hechas: 3, tocaban: 4 } });
    expect(r).toEqual([{
      id: 'entrenos_de_mas', dice: 'Dice que ha cumplido todos los entrenos', hay: 'la app tiene 3 de 4 sesiones',
      nota: 'Marcó 5 de 5 en «cumplimiento de entrenos». Lo normal es una sesión sin registrar.',
    }]);
  });

  it('dice «todo» y lo ha hecho todo: nada', () => {
    expect(contradiccionesDeRevision({ hoy: HOY, respuesta: resp(5), questionnaires: Q, sesiones: { hechas: 4, tocaban: 4 } })).toEqual([]);
  });

  it('«casi todo» solo salta si la app tiene menos del 60 %', () => {
    expect(contradiccionesDeRevision({ hoy: HOY, respuesta: resp(4), questionnaires: Q, sesiones: { hechas: 3, tocaban: 4 } })).toEqual([]);
    expect(ids(contradiccionesDeRevision({ hoy: HOY, respuesta: resp(4), questionnaires: Q, sesiones: { hechas: 2, tocaban: 4 } }))).toEqual(['entrenos_de_mas']);
  });

  it('dice «casi nada» y la app las tiene todas', () => {
    expect(ids(contradiccionesDeRevision({ hoy: HOY, respuesta: resp(2), questionnaires: Q, sesiones: { hechas: 4, tocaban: 4 } }))).toEqual(['entrenos_de_menos']);
  });

  it('sin saber cuántas tocaban no compara', () => {
    expect(contradiccionesDeRevision({ hoy: HOY, respuesta: resp(5), questionnaires: Q, sesiones: { hechas: 1, tocaban: null } })).toEqual([]);
  });

  it('una promesa abierta de hace una revisión no cuadra; una de esta semana, hecha o «para el próximo clip», sí', () => {
    const r = contradiccionesDeRevision({
      hoy: HOY, questionnaires: Q,
      notas: [
        nota({}), nota({ id: 'n2', fecha: '2026-12-26' }), nota({ id: 'n3', estado: 'hecha' }), nota({ id: 'n4', tipo: 'proximo' }),
      ],
    });
    expect(r).toEqual([{ id: 'promesa_n1', dice: 'Prometiste «Cambiarle la sentadilla» el 19 dic', hay: 'sigue abierta 10 días después' }]);
  });

  it('como mucho tres promesas, las más viejas primero', () => {
    const notas = ['2026-12-01', '2026-11-01', '2026-12-10', '2026-12-15'].map((fecha, i) => nota({ id: `n${i}`, fecha }));
    expect(ids(contradiccionesDeRevision({ hoy: HOY, questionnaires: Q, notas }))).toEqual(['promesa_n1', 'promesa_n0', 'promesa_n2']);
  });
});
