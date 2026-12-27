import React from 'react';
import { AcademyCategory, AcademyCourse, AcademyLesson } from '../../types';
import { Continuacion } from '../../utils/academyContinuar';
import { miniaturaDeVideo, minutosDeCurso } from '../../utils/academyPrimerosPasos';
import { Icon, ProgressBar } from '../ui';
import PortadaCurso from './PortadaCurso';
import MiniaturaLeccion, { EstadoLeccion } from './MiniaturaLeccion';

/* ═══════════════════════════════════════════════════════════════════════════
   IndiceAcademia — la portada de Training Lab del atleta.

   Solo pinta: qué cursos ve, cuáles están abiertos y por dónde iba se lo da
   resuelto AcademyScreen (o el banco de pruebas de /dev/training-lab).

   Primeros pasos es una lista de comprobación y los cursos, filas con portada
   numerada (variante «editorial», elegida por Dani el 23-12 entre tres).

   Primeros pasos va siempre arriba mientras no esté terminado; al acabarlo se
   pliega a una fila al final. El oro relleno es uno por pantalla: lo lleva
   «seguir donde lo dejaste» y, si no hay, el botón de Primeros pasos.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface CursoResuelto {
  curso: AcademyCourse;
  lecciones: AcademyLesson[];
  pct: number;
  hechas: number;
  unlocked: boolean;
  reason?: string;
}

type Props = {
  primerosPasos: CursoResuelto | null;
  cursos: CursoResuelto[];
  completed: Record<string, string>;
  continuar: Continuacion | null;
  /** Sin acceso del coach: solo ve Primeros pasos y se le explica por qué. */
  soloPrimerosPasos: boolean;
  onAbrirCurso: (courseId: string) => void;
  onAbrirLeccion: (courseId: string, lessonId: string) => void;
};

export const CATEGORY_LABEL: Record<AcademyCategory, string> = {
  entrenamiento: 'Entrenamiento', nutricion: 'Nutrición', fisiologia: 'Fisiología',
  biomecanica: 'Biomecánica', mentalidad: 'Mentalidad', recuperacion: 'Recuperación',
};

const fotogramaDe = (c: CursoResuelto, grande = false) => miniaturaDeVideo(c.lecciones[0], grande);
const dosCifras = (n: number) => String(n).padStart(2, '0');
const min = (l: AcademyLesson) => (l.durationSec ? `${Math.max(1, Math.round(l.durationSec / 60))} min` : null);

function metaCurso(c: CursoResuelto): string {
  const n = c.lecciones.length || c.curso.lessonCount;
  const m = minutosDeCurso(c.lecciones);
  return `${n} ${n === 1 ? 'lección' : 'lecciones'}${m > 0 ? ` · ${m} min` : ''}`;
}

const Eyebrow = ({ children, derecha }: { children: React.ReactNode; derecha?: React.ReactNode }) => (
  <div className="flex items-baseline justify-between gap-2">
    <h3 className="font-mono text-caption uppercase tracking-widest text-ink-2">{children}</h3>
    {derecha && <span className="font-mono text-caption text-ink-4">{derecha}</span>}
  </div>
);

const BotonOro = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 self-start rounded-control bg-accent px-3 py-2 font-sans font-bold text-caption text-on-accent">
    <Icon name="play_arrow" size="s" />{children}
  </span>
);

export default function IndiceAcademia({ primerosPasos: pp, cursos, completed, continuar, soloPrimerosPasos, onAbrirCurso, onAbrirLeccion }: Props) {
  const ppHecho = !!pp && pp.pct >= 100;
  const siguientePP = pp?.lecciones.find(l => !completed[l.id]);
  // El hero de «continuar» solo si va de otro curso: dentro de Primeros pasos
  // el propio bloque ya dice por dónde vas.
  const hero = continuar && continuar.course.id !== pp?.curso.id ? continuar : null;
  const oroEnPP = !hero;

  const estadoPP = (l: AcademyLesson): EstadoLeccion =>
    completed[l.id] ? 'hecha' : l.id === siguientePP?.id ? 'actual' : 'pendiente';

  const porCategoria = cursos.reduce<Record<string, CursoResuelto[]>>((acc, c) => {
    (acc[c.curso.category] ??= []).push(c);
    return acc;
  }, {});
  const categorias = Object.keys(porCategoria) as AcademyCategory[];

  // ── Seguir donde lo dejaste ────────────────────────────────────────────
  const bloqueHero = hero && (
    <button
      type="button"
      onClick={() => onAbrirLeccion(hero.course.id, hero.lesson.id)}
      className="group relative block w-full text-left overflow-hidden rounded-surface border border-hairline hover:border-accent-line transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent/40"
    >
      <PortadaCurso category={hero.course.category} coverImageUrl={hero.course.coverImageUrl} fotograma={miniaturaDeVideo(hero.lesson, true)} title={hero.course.title} grande alto="h-48 sm:h-56" />
      <div className="absolute inset-0 bg-gradient-to-t from-veil/85 via-veil/30 to-transparent" aria-hidden="true" />
      <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-5">
        <span className="font-mono text-caption uppercase tracking-widest text-on-veil-accent">
          {hero.empezando ? 'Empieza por aquí' : 'Sigue donde lo dejaste'}
        </span>
        <p className="font-sans font-bold text-title-m text-on-veil mt-0.5 line-clamp-1">{hero.lesson.title}</p>
        <p className="font-sans text-label text-on-veil-2 line-clamp-1 mb-3">{hero.course.title} · Lección {hero.numero} de {hero.total}</p>
        <BotonOro>{hero.empezando ? 'Empezar' : 'Continuar'}</BotonOro>
      </div>
    </button>
  );

  // ── Primeros pasos ─────────────────────────────────────────────────────
  const cabeceraPP = pp && (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <span className="font-mono text-caption uppercase tracking-widest text-accent-ink">Empieza por aquí</span>
        <h3 className="font-sans font-bold text-title-m text-ink">Primeros pasos</h3>
      </div>
      <span className="flex-none font-mono text-caption text-ink-3">{pp.hechas} de {pp.lecciones.length} · {minutosDeCurso(pp.lecciones)} min</span>
    </div>
  );
  const ctaPP = pp && siguientePP && (
    <button
      type="button"
      onClick={() => onAbrirLeccion(pp.curso.id, siguientePP.id)}
      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-control px-3 py-2.5 font-sans font-bold text-body-s transition-colors ${
        oroEnPP ? 'bg-accent text-on-accent hover:bg-accent-press' : 'border border-strong text-ink hover:border-accent-line'
      }`}
    >
      <Icon name="play_arrow" size="s" />
      {pp.hechas === 0 ? 'Empezar' : 'Continuar'}: {siguientePP.title}
    </button>
  );

  let bloquePP: React.ReactNode = null;
  if (pp && !ppHecho) {
    bloquePP = (
      <section className="rounded-surface border border-hairline bg-surface p-4 space-y-4">
        {cabeceraPP}
        <ProgressBar value={pp.pct} label={`Primeros pasos, ${pp.pct}%`} />
        <ul className="divide-y divide-hairline">
          {pp.lecciones.map((l, i) => {
            const e = estadoPP(l);
            return (
              <li key={l.id}>
                <button type="button" onClick={() => onAbrirLeccion(pp.curso.id, l.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <MiniaturaLeccion leccion={{ ...l, durationSec: undefined }} category={pp.curso.category} estado={e === 'actual' ? 'pendiente' : e} className="w-24 flex-none" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-caption text-ink-4">{dosCifras(i + 1)}{min(l) && ` · ${min(l)}`}</span>
                    <span className={`block font-sans font-bold text-body-s line-clamp-1 ${e === 'hecha' ? 'text-ink-3' : 'text-ink'}`}>{l.title}</span>
                    {l.description && <span className="block font-sans text-label text-ink-3 line-clamp-1">{l.description}</span>}
                  </span>
                  <Icon name={e === 'hecha' ? 'check_circle' : 'chevron_right'} filled={e === 'hecha'} size="m" className={e === 'hecha' ? 'text-success' : e === 'actual' ? 'text-accent-ink' : 'text-ink-4'} />
                </button>
              </li>
            );
          })}
        </ul>
        {ctaPP}
      </section>
    );
  }

  const filaPPHecho = pp && ppHecho && (
    <button type="button" onClick={() => onAbrirCurso(pp.curso.id)} className="flex w-full items-center gap-3 rounded-surface border border-hairline bg-surface p-3 text-left hover:border-strong transition-colors">
      <MiniaturaLeccion leccion={{ ...pp.lecciones[0], durationSec: undefined }} category={pp.curso.category} className="w-20 flex-none" />
      <span className="min-w-0 flex-1">
        <span className="block font-sans font-bold text-body-s text-ink">Primeros pasos</span>
        <span className="block font-mono text-caption text-success">Completado · volver a verlo</span>
      </span>
      <Icon name="chevron_right" size="m" className="text-ink-4" />
    </button>
  );

  // ── Cursos ─────────────────────────────────────────────────────────────
  const abrir = (c: CursoResuelto) => () => c.unlocked && onAbrirCurso(c.curso.id);
  const pieProgreso = (c: CursoResuelto) =>
    !c.unlocked ? <p className="font-mono text-caption text-ink-3">{c.reason}</p> : c.pct > 0 && c.pct < 100 ? (
      <div className="flex items-center gap-2">
        <ProgressBar value={c.pct} label={`Progreso de ${c.curso.title}, ${c.pct}%`} />
        <span className="flex-none font-mono text-caption text-ink-4">{c.pct} %</span>
      </div>
    ) : null;

  let n = 0;
  const bloqueCursos = categorias.map(cat => (
    <section key={cat} className="space-y-3">
      <Eyebrow derecha={`${porCategoria[cat].length} ${porCategoria[cat].length === 1 ? 'curso' : 'cursos'}`}>{CATEGORY_LABEL[cat]}</Eyebrow>
      <div className="space-y-2.5">
        {porCategoria[cat].map(c => {
          n += 1;
          return (
            <button key={c.curso.id} type="button" disabled={!c.unlocked} onClick={abrir(c)} className="flex w-full items-stretch gap-3.5 overflow-hidden rounded-surface border border-hairline bg-surface text-left transition-colors hover:border-strong disabled:cursor-not-allowed disabled:hover:border-hairline">
              <div className="relative w-28 flex-none self-stretch min-h-28">
                <PortadaCurso category={c.curso.category} coverImageUrl={c.curso.coverImageUrl} fotograma={fotogramaDe(c)} title={c.curso.title} alto="h-full" className={`absolute inset-0 ${c.unlocked ? '' : 'grayscale opacity-40'}`} />
                <span className="absolute left-2.5 bottom-1.5 font-display text-headline font-black text-on-veil/90 leading-none">{dosCifras(n)}</span>
                {!c.unlocked && <span className="absolute right-2 top-2 text-on-veil-2"><Icon name="lock" size="s" /></span>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-3 pr-3.5">
                <p className="font-sans font-bold text-body-s text-ink line-clamp-2">{c.curso.title}</p>
                <p className={`font-mono text-caption ${c.pct >= 100 && c.unlocked ? 'text-success' : 'text-ink-4'}`}>{c.pct >= 100 && c.unlocked ? 'Completado · ' : ''}{metaCurso(c)}</p>
                {c.curso.description && c.unlocked && c.pct === 0 && <p className="font-sans text-label text-ink-3 line-clamp-2">{c.curso.description}</p>}
                {pieProgreso(c)}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  ));

  return (
    <>
      {bloqueHero}
      {bloquePP}
      {bloqueCursos}
      {soloPrimerosPasos && (
        <p className="flex items-start gap-2 rounded-surface border border-dashed border-strong p-3.5 font-sans text-label text-ink-3">
          <Icon name="lock" size="s" className="mt-0.5 flex-none" />
          El resto de cursos de Training Lab te los va abriendo tu entrenador.
        </p>
      )}
      {!pp && cursos.length === 0 && !soloPrimerosPasos && (
        <p className="text-label text-ink-3 font-sans py-6 text-center">Todavía no hay cursos publicados.</p>
      )}
      {filaPPHecho}
    </>
  );
}
