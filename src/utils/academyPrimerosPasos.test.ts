import { describe, it, expect } from 'vitest';
import { cursosDelAtleta, reglaEfectiva, minutosDeCurso, miniaturaDeVideo, videosDeArranque } from './academyPrimerosPasos';
import type { AcademyCourse, AcademyLesson } from '../types';

const curso = (id: string, extra: Partial<AcademyCourse> = {}): AcademyCourse => ({
  id, title: id, description: '', category: 'entrenamiento', order: 0, published: true,
  unlockRule: { type: 'immediate' }, lessonCount: 0, ...extra,
});
const pp = curso('pp', { inicial: true, unlockRule: { type: 'daysSinceJoin', value: 1 } });
const nutri = curso('nutri', { order: 1 });
const borrador = curso('borrador', { inicial: true, published: false });

describe('cursosDelAtleta', () => {
  it('sin acceso ve solo Primeros pasos', () => {
    expect(cursosDelAtleta(null, [nutri, pp, borrador]).map(c => c.id)).toEqual(['pp']);
    expect(cursosDelAtleta({ enabled: false }, [nutri, pp]).map(c => c.id)).toEqual(['pp']);
  });
  it('con acceso a todo ve todos los publicados, en orden', () => {
    expect(cursosDelAtleta({ enabled: true }, [nutri, pp, borrador]).map(c => c.id)).toEqual(['pp', 'nutri']);
  });
  it('Primeros pasos va siempre, aunque no esté en la lista de abiertos', () => {
    expect(cursosDelAtleta({ enabled: true, grantedCourses: ['nutri'] }, [nutri, pp]).map(c => c.id)).toEqual(['pp', 'nutri']);
    expect(cursosDelAtleta({ enabled: true, grantedCourses: [] }, [nutri, pp]).map(c => c.id)).toEqual(['pp']);
  });
});

describe('reglaEfectiva', () => {
  it('Primeros pasos no tiene candado, ni el del curso ni el de la lección', () => {
    expect(reglaEfectiva(pp)).toBeUndefined();
    expect(reglaEfectiva(pp, { unlockRule: { type: 'level', value: 3 } })).toBeUndefined();
  });
  it('en el resto manda la lección y, si no, el curso', () => {
    expect(reglaEfectiva(nutri)).toEqual({ type: 'immediate' });
    expect(reglaEfectiva(nutri, { unlockRule: { type: 'level', value: 3 } })).toEqual({ type: 'level', value: 3 });
  });
});

describe('minutosDeCurso y miniaturaDeVideo', () => {
  it('suma las duraciones', () => {
    expect(minutosDeCurso([{ durationSec: 215 }, { durationSec: 1051 }, {}])).toBe(21);
  });
  it('solo YouTube tiene miniatura', () => {
    expect(miniaturaDeVideo({ videoProvider: 'youtube', videoId: 'LjMoYBjIYnU' })).toBe('https://i.ytimg.com/vi/LjMoYBjIYnU/mqdefault.jpg');
    expect(miniaturaDeVideo({ videoProvider: 'vimeo', videoId: '123456789' })).toBeUndefined();
    expect(miniaturaDeVideo({ videoProvider: 'youtube', videoId: 'a b"><' })).toBeUndefined();
    expect(miniaturaDeVideo(undefined)).toBeUndefined();
  });
});

describe('videosDeArranque (sala de espera)', () => {
  const leccion = (id: string, courseId: string, order: number): AcademyLesson =>
    ({ id, courseId, order, title: id, videoProvider: 'youtube', videoId: 'LjMoYBjIYnU' });
  const lecciones = [leccion('b', 'pp', 1), leccion('n', 'nutri', 0), leccion('x', 'borrador', 0), leccion('a', 'pp', 0)];
  it('solo los de Primeros pasos publicados, en orden y con lo ya visto', () => {
    const v = videosDeArranque([nutri, pp, borrador], lecciones, { completed: { a: '2027-01-02' } });
    expect(v.map(x => [x.leccion.id, x.hecho])).toEqual([['a', true], ['b', false]]);
  });
  it('sin curso inicial o sin progreso no falla', () => {
    expect(videosDeArranque([nutri], lecciones, null)).toEqual([]);
    expect(videosDeArranque([pp], lecciones, undefined).every(x => !x.hecho)).toBe(true);
  });
});
