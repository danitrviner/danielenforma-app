import React, { useState } from 'react';
import { AcademyCourse, AcademyLesson } from '../../types';
import { siguienteLeccion } from '../../utils/academyContinuar';
import { esPrimerosPasos } from '../../utils/academyPrimerosPasos';
import { PageHeader, SegmentedControl } from '../ui';
import IndiceAcademia, { CursoResuelto } from './IndiceAcademia';
import FichaCurso from './FichaCurso';

/* Banco de pruebas de Training Lab — /dev/training-lab, solo en desarrollo.
   La portada con datos de ejemplo: los dos cursos reales
   (con sus vídeos) y cuatro inventados del temario para ver cómo escala.
   Nada toca Firestore. `?e=nuevo|empezando|avanzado|sin`
   fija el escenario para las capturas. */

const c = (id: string, order: number, title: string, category: AcademyCourse['category'], description: string, extra: Partial<AcademyCourse> = {}): AcademyCourse =>
  ({ id, order, title, category, description, published: true, unlockRule: { type: 'immediate' }, lessonCount: 0, ...extra });
const l = (id: string, courseId: string, order: number, title: string, videoId: string, durationSec: number, description = ''): AcademyLesson =>
  ({ id, courseId, order, title, videoProvider: videoId ? 'youtube' : 'vimeo', videoId: videoId || '0', durationSec, description });

const CURSOS: AcademyCourse[] = [
  c('pp', 0, 'Primeros pasos: cómo usar la app', 'entrenamiento', 'Cuatro vídeos cortos para sacarle todo el partido a la app desde el primer día.', { inicial: true }),
  c('n0', 1, 'Nutrición para rendimiento y salud', 'nutricion', 'Qué comprar, cómo leer una etiqueta y qué es marketing.'),
  c('e1', 2, 'Por qué crece un músculo', 'entrenamiento', 'Tensión mecánica, series efectivas y por qué el RIR importa.'),
  c('e3', 3, 'Cuánto entrenar: volumen y frecuencia', 'entrenamiento', 'Series por músculo y por sesión, y cómo repartirlas.', { unlockRule: { type: 'prerequisite', value: 'e1' } }),
  c('n2', 4, 'Proteína y calorías para ganar músculo', 'nutricion', 'Cuánto, cuándo y de dónde.'),
  c('m1', 5, 'Constancia sin fuerza de voluntad', 'mentalidad', 'Hábitos que aguantan una mala semana.', { unlockRule: { type: 'level', value: 9 } }),
];
const LECCIONES: AcademyLesson[] = [
  l('pp1', 'pp', 0, 'Presentación', 'LjMoYBjIYnU', 215, 'Qué es la app, cómo está organizada y qué vas a encontrar en cada pestaña.'),
  l('pp2', 'pp', 1, 'Entrenamiento', 'Qllly6ytJng', 1051, 'Cómo registrar tus entrenos: kilos, repeticiones, RIR, descansos y todas las técnicas.'),
  l('pp3', 'pp', 2, 'Alimentación', 'YMqaLjCo1MA', 893, 'Tu diario, tu objetivo del día, cómo añadir alimentos y cómo usar las recetas.'),
  l('pp4', 'pp', 3, 'Ajustes', 'PRTbYZ5lTqE', 361, 'Tu perfil, tus preferencias y cómo dejar la app a tu gusto.'),
  l('n01', 'n0', 0, 'Alimentos saludables de nevera, etiquetas y marketing engañoso', 'SCUKP3ts5Xg', 1500),
  l('e11', 'e1', 0, 'La tensión mecánica', 'Qllly6ytJng', 420, 'Lo único que de verdad hace crecer un músculo.'),
  l('e12', 'e1', 1, 'Qué es una serie efectiva', '', 380), l('e13', 'e1', 2, 'RIR: cuánto te dejas', '', 400),
  l('e31', 'e3', 0, 'Series por músculo', '', 450), l('e32', 'e3', 1, 'Series por sesión', '', 390),
  l('n21', 'n2', 0, 'Cuánta proteína', 'YMqaLjCo1MA', 410), l('n22', 'n2', 1, 'Superávit sin engordar', '', 430), l('n23', 'n2', 2, 'Repartir las comidas', '', 360),
  l('m11', 'm1', 0, 'El mínimo que no falla', '', 350), l('m12', 'm1', 1, 'La semana mala', '', 330),
];

type Escenario = 'nuevo' | 'empezando' | 'avanzado' | 'sin';
const HECHAS: Record<Escenario, string[]> = {
  nuevo: [], sin: ['pp1'], empezando: ['pp1', 'pp2'],
  avanzado: ['pp1', 'pp2', 'pp3', 'pp4', 'n01', 'e11'],
};
const ULTIMO: Record<Escenario, string | undefined> = { nuevo: undefined, sin: 'pp', empezando: 'pp', avanzado: 'e1' };
const RAZON: Record<string, string> = { e3: 'Completa antes "Por qué crece un músculo"', m1: 'Te faltan 3 niveles de tu escalera' };

const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

export default function TrainingLabDevHarness() {
  const [escenario, setEscenario] = useState<Escenario>((q.get('e') as Escenario) || 'empezando');
  const [abierto, setAbierto] = useState<string | null>(q.get('c'));

  const completed = Object.fromEntries(HECHAS[escenario].map(id => [id, '2026-12-20']));
  const visibles = escenario === 'sin' ? CURSOS.filter(esPrimerosPasos) : CURSOS;
  const resueltos: CursoResuelto[] = visibles.map(curso => {
    const lecciones = LECCIONES.filter(x => x.courseId === curso.id);
    const hechas = lecciones.filter(x => completed[x.id]).length;
    const bloqueado = !!RAZON[curso.id] && !(curso.id === 'e3' && completed.e11 && completed.e12 && completed.e13);
    return { curso, lecciones, hechas, pct: Math.round((hechas / lecciones.length) * 100), unlocked: !bloqueado, reason: bloqueado ? RAZON[curso.id] : undefined };
  });
  const continuar = siguienteLeccion(
    { athleteId: 'dev', completed, courseProgress: {}, lastCourseId: ULTIMO[escenario] },
    resueltos.filter(r => r.unlocked).map(r => r.curso), LECCIONES,
  );
  const ficha = resueltos.find(r => r.curso.id === abierto);

  return (
    <div className="min-h-screen bg-bg text-ink">
      <div className="sticky top-0 z-20 space-y-2 border-b border-hairline bg-bg/95 p-3 backdrop-blur">
        <SegmentedControl label="Escenario" value={escenario} onChange={v => setEscenario(v as Escenario)}
          options={[{ value: 'sin', label: 'Sin acceso' }, { value: 'nuevo', label: 'Nuevo' }, { value: 'empezando', label: 'Empezando' }, { value: 'avanzado', label: 'Avanzado' }]} />
      </div>
      <main className="mx-auto max-w-2xl p-4 pb-24">
        {ficha ? (
          <FichaCurso
            curso={ficha}
            lecciones={ficha.lecciones.map((leccion, i) => ({ leccion, hecha: !!completed[leccion.id], unlocked: ficha.curso.id !== 'e1' || i < 2, reason: 'Se desbloquea en 3 días' }))}
            onBack={() => setAbierto(null)}
            onAbrirLeccion={() => undefined}
          />
        ) : (
          <div className="pantalla space-y-6" key={escenario}>
            <PageHeader title="Training Lab" subtitle="Formación — entrenamiento, nutrición y más" />
            <IndiceAcademia
              primerosPasos={resueltos.find(r => esPrimerosPasos(r.curso)) ?? null}
              cursos={resueltos.filter(r => !esPrimerosPasos(r.curso))}
              completed={completed}
              continuar={continuar}
              soloPrimerosPasos={escenario === 'sin'}
              onAbrirCurso={setAbierto}
              onAbrirLeccion={id => setAbierto(id)}
            />
          </div>
        )}
      </main>
    </div>
  );
}
