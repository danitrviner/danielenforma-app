import { describe, it, expect } from 'vitest';
import { semanaDeRevisiones, siguientePorContestar, resumenDeLaSemana } from './semanaDeRevisiones';
import type { AiProposal, QuestionnaireResponse, UserProfile } from '../types';

const atleta = (email: string, extra: Partial<UserProfile> = {}) =>
  ({ email, displayName: email, userId: email, planStartDate: '2026-08-01', ...extra }) as UserProfile;
const plantillas = [{ questions: [{ id: 'mo', signalKey: 'alerta.molestia' }] }] as never;
const resp = (id: string, athleteId: string, dia: string, extra: Partial<QuestionnaireResponse> = {}): QuestionnaireResponse =>
  ({ id, athleteId, questionnaireId: 'q', assignmentId: 'a', submittedAt: `${dia}T10:00:00Z`, answers: [], ...extra });
const borrador = (athleteId: string, responseId: string): AiProposal =>
  ({ id: `p_${responseId}`, athleteId, kind: 'respuestaRevision', status: 'proposed', payload: { responseId, texto: 'x' } }) as never;

// 2026-10-26 lunes · 2026-10-27 martes · 2026-10-28 miércoles. Con revisión el
// lunes el ciclo se abre el viernes 23; con revisión el martes, el sábado 24.
const ATLETAS = [
  atleta('lun1@x'), atleta('lun2@x'), atleta('lun3@x'), atleta('lun4@x'),
  atleta('mar1@x', { diaRevision: 2 }), atleta('mar2@x', { diaRevision: 2 }),
];
const RESPUESTAS = [
  resp('r1', 'lun1@x', '2026-10-24'),
  resp('r2', 'lun2@x', '2026-10-25', { respuestaCoach: { texto: 'ok', enviadaEn: '2026-10-26T09:00:00Z' } }),
  resp('r3', 'lun3@x', '2026-10-25', { answers: [{ questionId: 'mo', value: true }] }),
  resp('r5', 'mar1@x', '2026-10-25'),
  // Ciclos anteriores: nadie sale «en riesgo» por no haber contestado antes.
  ...ATLETAS.flatMap(a => [resp(`v1_${a.email}`, a.email, '2026-10-17'), resp(`v2_${a.email}`, a.email, '2026-10-10')]),
];

describe('semanaDeRevisiones', () => {
  const dias = semanaDeRevisiones({
    hoy: '2026-10-26', atletas: ATLETAS, responses: RESPUESTAS, questionnaires: plantillas,
    propuestas: [borrador('lun1@x', 'r1'), { id: 'p_d', athleteId: 'lun1@x', kind: 'diet', status: 'proposed', payload: {} } as never],
  });

  it('separa por día de revisión y pone primero el de hoy', () => {
    expect(dias.map(d => [d.nombre, d.esHoy])).toEqual([['lunes', true], ['martes', false]]);
    expect(dias[1].filas.map(f => f.atleta.email).sort()).toEqual(['mar1@x', 'mar2@x']);
  });

  it('el estado de la respuesta de cada cliente', () => {
    const estado = Object.fromEntries(dias.flatMap(d => d.filas).map(f => [f.atleta.email, f.estado]));
    expect(estado).toEqual({
      'lun1@x': 'borrador', 'lun2@x': 'respondida', 'lun3@x': 'por_contestar', 'lun4@x': 'sin_enviar',
      'mar1@x': 'por_contestar', 'mar2@x': 'sin_enviar',
    });
  });

  it('las ya respondidas van al final del día; el resto, por prioridad', () => {
    expect(dias[0].filas.map(f => f.atleta.email)).toEqual(['lun3@x', 'lun1@x', 'lun4@x', 'lun2@x']);
  });

  it('cuenta los cambios pendientes del cliente, sin el borrador de la respuesta', () => {
    const fila = dias[0].filas.find(f => f.atleta.email === 'lun1@x')!;
    expect(fila.propuestas).toBe(1);
    expect(fila.principal?.id).toBe('r1');
  });

  it('un borrador para una respuesta de otro ciclo no cuenta como borrador', () => {
    const otro = semanaDeRevisiones({
      hoy: '2026-10-26', atletas: ATLETAS, responses: RESPUESTAS, questionnaires: plantillas,
      propuestas: [borrador('lun3@x', 'v1_lun3@x')],
    });
    expect(otro[0].filas.find(f => f.atleta.email === 'lun3@x')!.estado).toBe('por_contestar');
  });

  it('con dos envíos en el ciclo se contesta el más completo; si uno ya tiene respuesta, ese', () => {
    const dos = (extra: Partial<QuestionnaireResponse> = {}) => semanaDeRevisiones({
      hoy: '2026-10-26', atletas: [atleta('a@x')], questionnaires: plantillas, propuestas: [],
      responses: [
        resp('corta', 'a@x', '2026-10-25', extra),
        resp('larga', 'a@x', '2026-10-24', { answers: [{ questionId: 'x', value: 1 }, { questionId: 'y', value: 2 }] }),
      ],
    })[0].filas[0];
    expect(dos().principal?.id).toBe('larga');
    expect(dos().respuestas.map(r => r.id)).toEqual(['corta', 'larga']);
    const contestada = dos({ respuestaCoach: { texto: '', enviadaEn: '2026-10-26T09:00:00Z', canal: 'whatsapp' } });
    expect(contestada.principal?.id).toBe('corta');
    expect(contestada.estado).toBe('respondida');
  });

  it('un miércoles nadie es «hoy» y los días van en orden de semana', () => {
    const mie = semanaDeRevisiones({ hoy: '2026-10-28', atletas: ATLETAS, responses: RESPUESTAS, questionnaires: plantillas, propuestas: [] });
    expect(mie.map(d => [d.nombre, d.esHoy])).toEqual([['lunes', false], ['martes', false]]);
    // Sigue siendo la revisión de este lunes: no se vacía hasta que se abre la siguiente.
    expect(mie[0].filas.find(f => f.atleta.email === 'lun3@x')!.estado).toBe('por_contestar');
  });

  it('el martes va primero el martes', () => {
    const mar = semanaDeRevisiones({ hoy: '2026-10-27', atletas: ATLETAS, responses: RESPUESTAS, questionnaires: plantillas, propuestas: [] });
    expect(mar.map(d => d.nombre)).toEqual(['martes', 'lunes']);
  });

  it('resume la semana', () => {
    expect(resumenDeLaSemana(dias)).toEqual({ clientes: 6, enviadas: 4, porContestar: 3, respondidas: 1 });
  });
});

describe('siguientePorContestar', () => {
  const dias = semanaDeRevisiones({ hoy: '2026-10-26', atletas: ATLETAS, responses: RESPUESTAS, questionnaires: plantillas, propuestas: [] });
  // Orden en pantalla: lun3 (molestia), lun1, lun4 (sin enviar), lun2 (respondida) · mar1, mar2 (sin enviar).
  it('salta los que no han enviado y los ya respondidos', () => {
    expect(siguientePorContestar(dias, 'lun3@x')).toBe('lun1@x');
    expect(siguientePorContestar(dias, 'lun1@x')).toBe('mar1@x');
  });
  it('da la vuelta, y no se devuelve a sí mismo', () => {
    expect(siguientePorContestar(dias, 'mar1@x')).toBe('lun3@x');
    const solo = semanaDeRevisiones({ hoy: '2026-10-26', atletas: [atleta('a@x')], responses: [resp('r', 'a@x', '2026-10-25')], questionnaires: plantillas, propuestas: [] });
    expect(siguientePorContestar(solo, 'a@x')).toBeNull();
  });
});
