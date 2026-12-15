import React, { useState } from 'react';
import { Exercise, WorkoutExercise, WorkoutTechnique, WarmupMode, WarmupSet, WeeklyProgressionRule } from '../types';
import { TECHNIQUE_EMOJI, TECHNIQUE_LABEL, TECHNIQUE_COLOR, TECHNIQUE_DESCRIPTION } from '../utils/workoutTechniques';
import { TECNICAS_ELEGIBLES } from '../utils/tecnicaDeSerie';
import { BAJADA_BACKOFF_POR_DEFECTO, NOMBRE_TIPO, siguienteBajada, siguienteTipo } from '../utils/topSet';
import AjustesDeTecnicaEditor from './AjustesDeTecnicaEditor';
import {
  seriesDe, seriesDistintas, guardarSeries, cambiarSerie, cambiarNumeroDeSeries, tecnicaEnSerie, type Serie,
} from '../utils/seriesPorSerie';
import { Icon, SegmentedControl } from './ui';
import SustitutoEditor from './SustitutoEditor';

interface Props {
  we: WorkoutExercise;
  onChange: (patch: Partial<WorkoutExercise>) => void;
  // Nº de semanas del mesociclo al que pertenece este ejercicio — acota el selector de
  // semana de "Progresión por semanas". Opcional: en contextos sin mesociclo (la
  // biblioteca de rutinas de WorkoutsScreen) la sección de progresión no se muestra.
  mesoWeeks?: number;
  /** 'fila': una línea por ejercicio (vista ancha del mesociclo), con los
   *  ajustes finos debajo. `inicio` son las tres primeras celdas de la rejilla
   *  (mover, número, nombre) y `acciones` la última; las pone quien llama. */
  disposicion?: 'tarjeta' | 'fila';
  inicio?: React.ReactNode;
  acciones?: React.ReactNode;
  /** Campos que esta semana difieren de la base, con desde cuándo ("S3",
   *  "solo S5"): la fila los marca en oro. Solo en disposición 'fila'. */
  marcas?: Partial<Record<string, string>>;
  /** Recordatorio del alcance en la técnica al editar una semana (14-e). */
  alcanceTecnica?: string;
  /** Catálogo de ejercicios: con él se ofrece el chip «Variantes» (por las
   *  que el atleta puede cambiarlo en la sesión). Ausente = no se ofrece (p. ej. al editar una
   *  semana concreta del mesociclo: las variantes son de la base). */
  ejercicios?: readonly Exercise[];
  /** Atleta del mesociclo: los sugeridos se filtran por su material. */
  athleteEmail?: string;
}

/** Columnas de la vista en filas: mover · nº · ejercicio · series · reps ·
 *  descanso · RIR · acciones. La cabecera de cada día usa la misma. */
export const COLUMNAS_FILA = 'grid-cols-[20px_24px_minmax(160px,1fr)_88px_64px_92px_136px_112px]';

/** Técnicas que se eligen serie a serie. «Al fallo» no está: ahora es la F
 *  del RIR (lo que ya la llevaba se sigue leyendo y se puede quitar). */
const TECNICAS_POR_SERIE: WorkoutTechnique[] = TECNICAS_ELEGIBLES;

/** «2×0 · 2×F»: el RIR de cada serie, juntando las seguidas iguales. */
function resumenRirSeries(series: readonly Serie[]): string {
  const g: { t: string; n: number }[] = [];
  for (const s of series) {
    const t = s.alFallo ? 'F' : String(s.rir);
    const u = g[g.length - 1];
    if (u && u.t === t) u.n++; else g.push({ t, n: 1 });
  }
  return g.length === 1 ? (g[0].t === 'F' ? 'Fallo' : `RIR ${g[0].t}`) : g.map(x => `${x.n}×${x.t}`).join(' · ');
}

const recortar = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function formatRest(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// Stepper compacto para las celdas de SERIES/DESCANSO de cada bloque — el
// `Stepper` compartido de `ui/` está pensado para contextos con sitio de
// sobra (botones de 44-52 px); aquí conviven tres celdas una junto a otra
// dentro de una tarjeta de ejercicio que a su vez vive dentro de una columna
// de día de ~260-300 px, así que necesita el mismo patrón "grande en móvil,
// compacto en escritorio" que ya usa el stepper de reparto de series en
// `MesocycleManager` (ProgressionView), pero con los tokens de color del DS
// en vez de los del heatmap de volumen.
function BlockStepper({ value, min = 0, max = 99, step = 1, format, onChange, fila }: {
  value: number; min?: number; max?: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void;
  fila?: boolean;
}) {
  const oculta = fila ? ' fila-oculta' : '';
  return (
    <div className="flex items-center justify-between gap-1">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        aria-label="Menos"
        className={`w-7 h-7 sm:w-5 sm:h-5 rounded-control ${fila ? 'bg-surface' : 'bg-inset'} text-ink-2 hover:bg-hairline disabled:opacity-30 font-mono text-caption font-bold flex items-center justify-center flex-shrink-0 transition-colors${oculta}`}
      >−</button>
      <span className="flex-1 text-center font-mono text-body-s font-bold text-ink tabular-nums">
        {format ? format(value) : value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        aria-label="Más"
        className={`w-7 h-7 sm:w-5 sm:h-5 rounded-control bg-accent/14 text-accent-ink hover:bg-accent/22 disabled:opacity-30 font-mono text-caption font-bold flex items-center justify-center flex-shrink-0 transition-colors${oculta}`}
      >+</button>
    </div>
  );
}

// Fila compacta de RIR — misma fórmula de color que `ui/RirScale` (oro pleno
// en 0-1, al 45% en 2-3, al 25% en 4-5). El RIR pautado es un número
// (`WorkoutExercise.rir`/`WorkoutSetGroup.rir`); «al fallo» va aparte
// (`WorkoutSetGroup.alFallo`, 24-11-2026) y sale como la «F» de delante, en
// rojo como FALLO en la escala del atleta.
function RirRow({ value, onChange, fila, alFallo, onFallo }: {
  value: number; onChange: (v: number) => void; fila?: boolean;
  /** Con `onFallo` sale «F» delante (como FALLO en la escala del atleta). */
  alFallo?: boolean; onFallo?: () => void;
}) {
  const tono = (v: number) => v <= 1 ? 'bg-accent border-accent text-on-accent'
    : v <= 3 ? 'bg-accent/45 border-accent text-on-accent'
    : 'bg-accent/25 border-accent-line text-accent-ink';
  const alto = fila ? 'h-7 fila-rir' : 'h-6';
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="RIR">
      {onFallo && (
        <button
          type="button" role="radio" aria-checked={!!alFallo} aria-label="Al fallo" title="Al fallo"
          onClick={onFallo}
          className={`flex-1 ${alto} rounded-control border font-mono text-caption font-bold transition-colors ${
            alFallo ? 'bg-danger/16 border-danger text-danger' : 'border-hairline bg-inset text-ink-3 hover:border-strong'
          }`}
        >F</button>
      )}
      {[0, 1, 2, 3, 4, 5].map(v => {
        const activo = !alFallo && value === v;
        return (
          <button
            key={v} type="button" role="radio" aria-checked={activo}
            onClick={() => onChange(v)}
            className={`flex-1 ${alto} rounded-control border font-mono text-caption font-bold transition-colors ${
              activo ? tono(v) : 'border-hairline bg-inset text-ink-3 hover:border-strong'
            }`}
          >{v}</button>
        );
      })}
    </div>
  );
}

// Las tres celdas compartidas por el bloque uniforme y cada bloque de
// `setGroups` — series (stepper), reps (texto libre: "8-10", "AMRAP", "12"…
// no es un número, no puede ser un stepper) y descanso (stepper en pasos de
// 15 s, formateado mm:ss a partir de 60 s).
function ConfigCells({ sets, reps, rest, onSets, onReps, onRest }: {
  sets: number; reps: string; rest: number;
  /** Sin `onReps` las reps se leen, no se escriben (van serie a serie). */
  onSets: (v: number) => void; onReps?: (v: string) => void; onRest: (v: number) => void;
}) {
  return (
    <div className="flex gap-2">
      <div className="flex-1 min-w-[62px] bg-inset rounded-control px-2 py-1.5 flex flex-col gap-0.5">
        <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Series</span>
        <BlockStepper value={sets} min={1} max={20} onChange={onSets} />
      </div>
      <div className="flex-1 min-w-[62px] bg-inset rounded-control px-2 py-1.5 flex flex-col gap-0.5">
        <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Reps</span>
        {onReps ? (
          <input
            type="text"
            value={reps}
            onChange={e => onReps(e.target.value)}
            placeholder="8-10"
            aria-label="Repeticiones"
            className="w-full bg-transparent border-none p-0 text-center text-ink font-mono text-body-s font-bold focus:outline-none focus:ring-0"
          />
        ) : (
          <span className="text-center text-ink-2 font-mono text-body-s font-bold truncate" title="Cada serie lleva las suyas">{reps}</span>
        )}
      </div>
      <div className="flex-1 min-w-[62px] bg-inset rounded-control px-2 py-1.5 flex flex-col gap-0.5">
        <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Descanso</span>
        <BlockStepper value={rest} min={0} max={600} step={15} format={formatRest} onChange={onRest} />
      </div>
    </div>
  );
}

// ── Ajustes finos plegados en chips ──────────────────────────────────────────
// Las cinco cosas que se configuran DESPUÉS de decidir series/reps/RIR. Cada
// una es un chip; como mucho una está abierta. El orden es el de uso real: la
// nota al atleta es lo que más se escribe, el vídeo lo que menos.
type Seccion = 'nota' | 'tecnica' | 'calentamiento' | 'progresion' | 'video' | 'cambio';

const SECCIONES: Seccion[] = ['nota', 'tecnica', 'calentamiento', 'progresion', 'video', 'cambio'];

const ETIQUETA_SECCION: Record<Seccion, string> = {
  nota:          'Nota',
  tecnica:       'Técnica',
  calentamiento: 'Calentam.',
  progresion:    'Progresión',
  video:         'Vídeo',
  cambio:        'Variantes',
};

function ChipSeccion({ etiqueta, valor, activa, abierta, onClick, discreto }: {
  etiqueta: string; valor?: string; activa: boolean; abierta: boolean; onClick: () => void;
  /** En filas: lo no configurado se queda en gris y sin borde. */
  discreto?: boolean;
  /** Sin `@types/react` en el repo, TS no excluye `key` por su cuenta (ver ui/Chip). */
  key?: React.Key;
}) {
  const tono = abierta
    ? 'bg-surface border-accent-press ring-1 ring-inset ring-accent-press text-ink'
    : activa
      ? 'bg-transparent border-accent-line text-accent-ink'
      : discreto
        ? 'bg-transparent border-transparent text-ink-3 hover:text-ink hover:border-hairline'
        : 'bg-transparent border-hairline text-ink-2 hover:text-ink hover:border-strong';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={abierta}
      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-chip border font-mono text-caption font-bold uppercase tracking-wider transition-[color,background-color,border-color,opacity,transform,box-shadow] ${tono}`}
    >
      {activa && !abierta && <span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />}
      {etiqueta}
      {valor && <span className="normal-case font-normal opacity-80">· {valor}</span>}
      {(!discreto || abierta) && (
        <Icon name="expand_more" size="s" className={`transition-transform duration-(--duration-base) ${abierta ? 'rotate-180' : ''}`} />
      )}
    </button>
  );
}

// Full execution-config editor for one exercise inside a routine — series/reps/rir
// (uniform or split into top-set/back-off-set blocks), rest, high-intensity technique,
// video reminder and warm-up mode. Used identically from WorkoutsScreen (shared routine
// library) and from MesocycleManager's generator preview + "Ejercicios programados" tab,
// so a coach configures an exercise the same way no matter which screen they're on.
export default function ExerciseConfigEditor({ we, onChange, mesoWeeks, disposicion = 'tarjeta', inicio, acciones, marcas = {}, alcanceTecnica, ejercicios, athleteEmail }: Props) {
  const enFila = disposicion === 'fila';

  const progresion = we.weeklyProgression ?? [];
  const addProgressionRule = () => {
    const usedWeeks = new Set(progresion.map(r => r.atWeek));
    const maxWeek = mesoWeeks ?? 99;
    // Empieza en la semana 4 (el ejemplo típico de progresión) y busca la primera libre
    // hacia adelante; si el mesociclo es corto y ya están todas ocupadas hasta el final,
    // busca hacia atrás desde el principio antes de resignarse a duplicar una semana.
    let nextWeek = Math.min(4, maxWeek);
    while (usedWeeks.has(nextWeek) && nextWeek < maxWeek) nextWeek++;
    while (usedWeeks.has(nextWeek) && nextWeek > 1) nextWeek--;
    const rules = [...progresion, { atWeek: nextWeek, addSets: 1 }].sort((a, b) => a.atWeek - b.atWeek);
    onChange({ weeklyProgression: rules });
  };
  const updateProgressionRule = (idx: number, patch: Partial<WeeklyProgressionRule>) => {
    const rules = progresion.map((r, i) => i === idx ? { ...r, ...patch } : r).sort((a, b) => a.atWeek - b.atWeek);
    onChange({ weeklyProgression: rules });
  };
  const removeProgressionRule = (idx: number) => {
    const rules = progresion.filter((_, i) => i !== idx);
    onChange({ weeklyProgression: rules.length > 0 ? rules : undefined });
  };
  const setWarmupMode = (mode: WarmupMode) => {
    if (mode === 'none') { onChange({ warmupMode: undefined, manualWarmupSets: undefined }); return; }
    if (mode === 'manual' && !we.manualWarmupSets?.length) {
      onChange({ warmupMode: mode, manualWarmupSets: [{ weight: 0, reps: 8 }] });
      return;
    }
    onChange({ warmupMode: mode });
  };

  const updateManualWarmupSet = (wIdx: number, field: keyof WarmupSet, value: number) => {
    const sets = (we.manualWarmupSets || []).map((s, i) => i === wIdx ? { ...s, [field]: value } : s);
    onChange({ manualWarmupSets: sets });
  };

  const addManualWarmupSet = () => {
    onChange({ manualWarmupSets: [...(we.manualWarmupSets || []), { weight: 0, reps: 8 }] });
  };

  const removeManualWarmupSet = (wIdx: number) => {
    onChange({ manualWarmupSets: (we.manualWarmupSets || []).filter((_, i) => i !== wIdx) });
  };

  // Al cambiar de técnica, los ajustes de la anterior no valen (un drop set
  // no tiene miniseries): se empieza desde los valores por defecto.
  const setTechnique = (technique: WorkoutTechnique | undefined) => {
    onChange({ technique, tecnicaAjustes: undefined });
  };

  const toggleRecordVideo = () => {
    onChange({ recordVideoSet: we.recordVideoSet ? undefined : 'all' });
  };

  // Qué chip está desplegado. Arranca SIEMPRE cerrado, tenga contenido o no:
  // que la nota o la técnica ya estén puestas se ve en el propio chip (punto
  // dorado + valor), no hace falta abrir el panel para enterarse.
  const [abierta, setAbierta] = useState<Seccion | null>(null);

  const resumen: Record<Seccion, { activa: boolean; valor?: string }> = {
    nota:          { activa: !!we.notes?.trim() },
    tecnica:       { activa: !!we.technique, valor: we.technique ? TECHNIQUE_LABEL[we.technique] : undefined },
    calentamiento: {
      activa: !!we.warmupMode && we.warmupMode !== 'none',
      valor: we.warmupMode === 'auto' ? 'auto' : we.warmupMode === 'manual' ? `${we.manualWarmupSets?.length ?? 0} series` : undefined,
    },
    progresion:    { activa: progresion.length > 0, valor: progresion.length > 0 ? `${progresion.length}` : undefined },
    video:         {
      activa: !!we.recordVideoSet,
      valor: we.recordVideoSet === 'all' ? 'todas' : we.recordVideoSet ? `serie ${we.recordVideoSet}` : undefined,
    },
    cambio:        {
      activa: !!we.sustitutos?.length,
      valor: we.sustitutos?.length
        ? (we.sustitutos.length === 1 ? recortar(ejercicios?.find(e => e.id === we.sustitutos![0])?.name ?? '1', 22) : String(we.sustitutos.length))
        : undefined,
    },
  };

  /* ── Series distintas dentro del ejercicio (24-11-2026) ──────────────
     Dani: «4 series: 2 a RIR 0 y las 2 últimas al fallo». «Serie a serie»
     abre una línea por serie con sus reps, su RIR (o F, al fallo) y su
     técnica. Lo que se guarda son los bloques de siempre (seriesPorSerie):
     lo guardado antes se lee igual. */
  const [porSerie, setPorSerie] = useState(false);
  const series = seriesDe(we);
  const distintas = seriesDistintas(we);
  const verPorSerie = porSerie || distintas;
  const primera = series[0];
  const repsIguales = series.every(s => s.reps === primera.reps);
  const todas = (cambio: Partial<Serie>) => onChange(guardarSeries(we, series.map(s => ({ ...s, ...cambio }))));
  const igualar = () => {
    onChange(guardarSeries(we, series.map(s => ({ ...primera, tecnica: s.tecnica }))));
    setPorSerie(false);
  };
  const chipSeries = distintas
    ? <ChipSeccion etiqueta="Igualar series" activa={false} abierta={false} discreto onClick={igualar} />
    : <ChipSeccion etiqueta="Serie a serie" activa={false} abierta={porSerie} discreto onClick={() => setPorSerie(v => !v)} />;

  // Técnica de una serie: un desplegable pequeño. Hay una por ejercicio;
  // elegir otra en una serie la cambia para todo el ejercicio.
  const opcionesTecnica = [...TECNICAS_POR_SERIE, ...(we.technique && !TECNICAS_POR_SERIE.includes(we.technique) ? [we.technique] : [])];
  const selectTecnica = (n: number, activa: boolean) => {
    const t = activa ? we.technique : undefined;
    return (
      <select
        value={t ?? ''}
        onChange={e => onChange(tecnicaEnSerie(we, n, (e.target.value || undefined) as WorkoutTechnique | undefined))}
        aria-label={`Técnica de la serie ${n}`}
        className={`w-full min-w-0 appearance-none rounded-control border h-7 px-1.5 font-mono text-caption font-bold cursor-pointer focus:outline-none focus:ring-1 focus:ring-accent ${
          t ? TECHNIQUE_COLOR[t] : `${enFila ? 'fila-oculta ' : ''}border-hairline bg-surface text-ink-3`
        }`}
      >
        <option value="">Sin técnica</option>
        {opcionesTecnica.map(o => <option key={o} value={o}>{TECHNIQUE_EMOJI[o]} {TECHNIQUE_LABEL[o]}</option>)}
      </select>
    );
  };
  // «Serie n» + su tipo: Normal → Top set → Back-off con un clic (14-12-2026).
  // En una back-off, el % menos que la top set va al lado y también se pulsa.
  const rotuloSerie = (s: Serie, n: number) => {
    const tipo = s.tipo ?? 'normal';
    const cambiarTipo = () => {
      const t = siguienteTipo(tipo);
      onChange(cambiarSerie(we, n, { tipo: t === 'normal' ? undefined : t, bajadaPct: undefined }));
    };
    return (
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="font-mono text-caption font-bold uppercase tracking-wider text-ink-3 whitespace-nowrap">
          Serie {n}{s.label ? <span className="normal-case font-normal"> · {s.label}</span> : null}
        </span>
        <button
          type="button"
          onClick={cambiarTipo}
          title="Normal → Top set → Back-off"
          aria-label={`Tipo de la serie ${n}: ${NOMBRE_TIPO[tipo]}. Pulsa para cambiarlo`}
          className={`h-6 px-2 rounded-chip border font-mono text-caption font-bold whitespace-nowrap transition-colors ${
            tipo === 'top' ? 'border-accent bg-accent text-on-accent'
            : tipo === 'backoff' ? 'border-accent-line bg-accent/10 text-accent-ink'
            : `${enFila ? 'fila-oculta ' : ''}border-hairline bg-surface text-ink-3 hover:text-ink-2`
          }`}
        >
          {NOMBRE_TIPO[tipo]}
        </button>
        {tipo === 'backoff' && (
          <button
            type="button"
            onClick={() => onChange(cambiarSerie(we, n, { bajadaPct: siguienteBajada(s.bajadaPct) }))}
            title="Cuánto menos peso que la top set de ese día"
            aria-label={`Back-off de la serie ${n}: ${s.bajadaPct ?? BAJADA_BACKOFF_POR_DEFECTO} % menos que la top set. Pulsa para cambiarlo`}
            className="h-6 px-1.5 rounded-chip border border-accent-line font-mono text-caption text-accent-ink whitespace-nowrap tabular-nums"
          >
            −{s.bajadaPct ?? BAJADA_BACKOFF_POR_DEFECTO}%
          </button>
        )}
      </span>
    );
  };
  const rirDeLaSerie = (s: Serie, n: number, fila?: boolean) => (
    <RirRow fila={fila} value={s.rir} alFallo={s.alFallo}
      onChange={v => onChange(cambiarSerie(we, n, { rir: v, alFallo: false }))}
      onFallo={() => onChange(cambiarSerie(we, n, { alFallo: true }))} />
  );

  /* ── Ajustes finos: chips que se despliegan ──────────────────────────
     Antes eran cuatro desplegables apilados (nota, técnica, calentamiento,
     progresión) más una fila para el vídeo, y se abrían solos si tenían
     contenido: cinco bloques a ancho completo por ejercicio, y un día de
     seis ejercicios era una pared de controles. Ahora es una sola fila de
     chips, SIEMPRE recogida, con uno abierto como mucho. Lo configurado no
     queda escondido: el chip se pinta en oro y lleva el valor al lado. */
  const ajustes = (
    <div className={enFila ? 'space-y-1.5 ml-[60px]' : 'space-y-1.5 border-t border-hairline pt-2'}>
      <div className="flex flex-wrap gap-1.5">
        {SECCIONES.filter(sec => (sec !== 'progresion' || mesoWeeks !== undefined) && (sec !== 'cambio' || !!ejercicios)).map(sec => (
          <ChipSeccion
            key={sec}
            etiqueta={ETIQUETA_SECCION[sec]}
            valor={resumen[sec].valor}
            activa={resumen[sec].activa}
            abierta={abierta === sec}
            onClick={() => setAbierta(a => a === sec ? null : sec)}
            discreto={enFila}
          />
        ))}
        {enFila && chipSeries}
      </div>

      {abierta === 'nota' && (
        <div className="bg-bg border border-hairline border-l-2 border-l-accent rounded-surface px-3 py-2.5 animate-fade-up">
          <textarea
            autoFocus
            value={we.notes || ''}
            onChange={e => onChange({ notes: e.target.value })}
            placeholder="Técnica, variante, carga, progresión…"
            rows={2}
            className="w-full bg-transparent border-none p-0 text-title-s text-ink placeholder-ink-2/30 font-sans focus:outline-none focus:ring-0 resize-none"
          />
        </div>
      )}

      {abierta === 'tecnica' && (
        <div className="space-y-2 animate-fade-up">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setTechnique(undefined)}
              className={`px-3 py-1.5 rounded-chip font-mono text-caption font-bold uppercase tracking-wider border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                !we.technique
                  ? 'bg-strong border-hairline text-ink'
                  : 'border-hairline text-ink-2 hover:text-ink hover:border-strong'
              }`}
            >Normal</button>
            {/* Rest-pause ya no se ofrece; si un ejercicio antiguo la lleva, sale
                para que se vea y se pueda quitar. */}
            {[...TECNICAS_ELEGIBLES, ...(we.technique === 'restpause' || we.technique === 'fallo' ? [we.technique] : [])].map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setTechnique(we.technique === t ? undefined : t)}
                title={TECHNIQUE_DESCRIPTION[t]}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-chip font-mono text-caption font-bold uppercase tracking-wider border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                  we.technique === t
                    ? TECHNIQUE_COLOR[t]
                    : 'border-hairline text-ink-2 hover:text-ink hover:border-strong'
                }`}
              >{TECHNIQUE_EMOJI[t]} {TECHNIQUE_LABEL[t]}</button>
            ))}
          </div>
          {we.technique && (
            <p className="font-sans text-caption text-ink-2 leading-relaxed">{TECHNIQUE_DESCRIPTION[we.technique]}</p>
          )}
          <AjustesDeTecnicaEditor we={we} totalSets={series.length} onChange={onChange} alcance={alcanceTecnica} />
        </div>
      )}

      {abierta === 'calentamiento' && (
        <div className="space-y-2 animate-fade-up">
          <SegmentedControl
            label="Calentamiento"
            value={we.warmupMode || 'none'}
            onChange={v => setWarmupMode(v as WarmupMode)}
            options={[
              { value: 'none', label: 'Ninguna' },
              { value: 'auto', label: 'Automático' },
              { value: 'manual', label: 'Manual' },
            ]}
          />
          {we.warmupMode === 'auto' && (
            <div className="bg-bg border border-hairline rounded-surface px-3 py-2.5">
              <p className="font-sans text-caption text-ink-2 leading-relaxed">
                🔥 El atleta verá series de aproximación calculadas automáticamente a partir del peso que escriba en la primera serie efectiva y su historial en este ejercicio.
              </p>
            </div>
          )}
          {we.warmupMode === 'manual' && (
            <div className="bg-bg border border-hairline rounded-surface px-3 py-2.5 space-y-2">
              {(we.manualWarmupSets || []).map((s, wIdx) => (
                <div key={wIdx} className="flex items-center gap-2">
                  <span className="font-mono text-caption text-accent-ink w-8">W{wIdx + 1}</span>
                  <input
                    type="number" min={0} step={0.5}
                    value={s.weight}
                    onChange={e => updateManualWarmupSet(wIdx, 'weight', parseFloat(e.target.value) || 0)}
                    placeholder="kg"
                    className="w-20 bg-inset border border-control-line rounded-control px-2 py-1 text-center text-ink font-mono text-title-s focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <span className="text-ink-2 text-label">×</span>
                  <input
                    type="number" min={1}
                    value={s.reps}
                    onChange={e => updateManualWarmupSet(wIdx, 'reps', parseInt(e.target.value) || 1)}
                    placeholder="reps"
                    className="w-16 bg-inset border border-control-line rounded-control px-2 py-1 text-center text-ink font-mono text-title-s focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <button
                    onClick={() => removeManualWarmupSet(wIdx)}
                    className="p-1 text-ink-2 hover:text-danger transition-colors"
                    title="Eliminar"
                  >
                    <Icon name="delete" size="s" />
                  </button>
                </div>
              ))}
              <button
                onClick={addManualWarmupSet}
                className="flex items-center gap-1 text-caption font-sans text-accent-ink hover:text-ink transition-colors"
              >
                <Icon name="add" size="s" />
                Añadir serie de aproximación
              </button>
            </div>
          )}
        </div>
      )}

      {abierta === 'progresion' && mesoWeeks !== undefined && (
        <div className="space-y-2 animate-fade-up">
          {progresion.length === 0 && (
            <p className="font-sans text-caption text-ink-3 leading-relaxed">
              Añade series automáticamente en semanas concretas del mesociclo — por ejemplo, +1 serie en la semana 4 y otra en la 6.
            </p>
          )}
          {progresion.map((rule, idx) => (
            <div key={idx} className="bg-raised border border-hairline rounded-surface p-3 flex items-center gap-2">
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Semana</span>
                <input
                  type="number"
                  min={1}
                  max={mesoWeeks}
                  value={rule.atWeek}
                  onChange={e => updateProgressionRule(idx, { atWeek: Math.min(mesoWeeks, Math.max(1, parseInt(e.target.value) || 1)) })}
                  className="w-14 bg-inset border border-control-line rounded-control px-2 py-1 text-center text-ink font-mono text-title-s font-bold focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <span className="font-mono text-caption text-ink-2 uppercase tracking-wider flex-shrink-0">+</span>
                <input
                  type="number"
                  min={-10}
                  max={10}
                  value={rule.addSets ?? 0}
                  onChange={e => updateProgressionRule(idx, { addSets: parseInt(e.target.value) || 0 })}
                  className="w-14 bg-inset border border-control-line rounded-control px-2 py-1 text-center text-ink font-mono text-title-s font-bold focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <span className="font-sans text-caption text-ink-2 flex-shrink-0">series</span>
              </div>
              <button
                onClick={() => removeProgressionRule(idx)}
                className="p-1 text-ink-3 hover:text-danger transition-colors flex-shrink-0"
                title="Eliminar"
              >
                <Icon name="delete" size="s" />
              </button>
            </div>
          ))}
          <button
            onClick={addProgressionRule}
            className="w-full flex items-center justify-center gap-2 bg-bg border border-dashed border-hairline rounded-control px-3 py-2 text-body-s font-sans text-ink-2 hover:text-accent-ink hover:border-accent/40 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
          >
            <Icon name="add" size="s" />
            Añadir escalón de progresión
          </button>
        </div>
      )}

      {abierta === 'cambio' && ejercicios && (
        <SustitutoEditor we={we} ejercicios={ejercicios} athleteEmail={athleteEmail} onChange={onChange} />
      )}

      {abierta === 'video' && (
        <div className="bg-bg border border-hairline rounded-surface px-3 py-2.5 flex items-center gap-2 flex-wrap animate-fade-up">
          <button
            type="button"
            onClick={toggleRecordVideo}
            aria-pressed={!!we.recordVideoSet}
            className={`w-9 h-9 rounded-control flex items-center justify-center flex-shrink-0 transition-colors border ${
              we.recordVideoSet ? 'bg-accent border-accent-press text-on-accent' : 'bg-surface border-hairline text-ink-2 hover:text-ink hover:border-strong'
            }`}
          >
            <Icon name="videocam" size="s" />
          </button>
          <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">
            {we.recordVideoSet ? 'Pide vídeo al atleta' : 'Vídeo desactivado'}
          </span>
          {we.recordVideoSet && (
            <select
              value={we.recordVideoSet}
              onChange={e => onChange({ recordVideoSet: e.target.value === 'all' ? 'all' : parseInt(e.target.value) })}
              className="ml-auto bg-surface border border-control-line rounded-control px-2 py-1.5 text-caption font-mono text-ink focus:outline-none focus:ring-1 focus:ring-accent cursor-pointer"
            >
              <option value="all">Todas las series</option>
              {Array.from({ length: we.sets }, (_, i) => i + 1).map(n => (
                <option key={n} value={n}>Solo serie {n}</option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );

  if (enFila) {
    // Una línea por ejercicio. Las celdas no llevan rótulo: la cabecera de
    // columnas va una vez por día (la pinta quien llama, con COLUMNAS_FILA).
    const celda = 'fila-celda relative bg-inset rounded-control h-8 px-1 flex items-center';
    // Marca en oro lo que difiere de la base esta semana, con la semana de la
    // que viene. Anillo (no fondo): el fondo lo gobierna el hover de la fila.
    const marca = (campo: string) => marcas[campo];
    const conMarca = (campo: string, clases: string) => marca(campo) ? `${clases} ring-1 ring-accent-line` : clases;
    const etiqueta = (campo: string) => marca(campo) ? (
      <span className="absolute -top-2 right-1 px-1 rounded-[5px] bg-accent text-on-accent font-mono text-caption leading-[12px] font-bold pointer-events-none">{marca(campo)}</span>
    ) : null;
    const inputReps = (valor: string, cambiar: (v: string) => void, rotulo = 'Repeticiones') => (
      <input
        type="text"
        value={valor}
        onChange={e => cambiar(e.target.value)}
        placeholder="8-10"
        aria-label={rotulo}
        className="w-full bg-transparent border-none p-0 text-center text-ink font-mono text-body-s font-bold focus:outline-none focus:ring-0"
      />
    );
    const resumen = (texto: string, titulo?: string) => (
      <div className={conMarca('setGroups', celda)} title={titulo}>
        <span className="w-full text-center font-mono text-caption font-bold text-ink-2 truncate">{texto}</span>
      </div>
    );

    return (
      <div className="space-y-2">
        <div className={`grid ${COLUMNAS_FILA} gap-x-2 items-center`}>
          {inicio}
          <div className={conMarca('sets', celda)}>{etiqueta('sets')}<BlockStepper fila value={series.length} min={1} max={20} onChange={v => onChange(cambiarNumeroDeSeries(we, v))} /></div>
          {verPorSerie
            ? resumen(repsIguales ? primera.reps : 'varía', 'Cada serie lleva las suyas')
            : <div className={conMarca('reps', celda)}>{etiqueta('reps')}{inputReps(primera.reps, v => todas({ reps: v }))}</div>}
          <div className={conMarca('restSeconds', celda)}>{etiqueta('restSeconds')}<BlockStepper fila value={we.restSeconds} min={0} max={600} step={15} format={formatRest} onChange={v => onChange({ restSeconds: v })} /></div>
          {verPorSerie ? resumen(resumenRirSeries(series), 'RIR de cada serie') : (
            <div className={marca('rir') ? 'relative rounded-control ring-1 ring-accent-line' : 'relative'}>
              {etiqueta('rir')}
              <RirRow fila value={primera.rir} alFallo={primera.alFallo}
                onChange={v => todas({ rir: v, alFallo: false })} onFallo={() => todas({ alFallo: true })} />
            </div>
          )}
          <div className="flex items-center justify-end gap-1">{acciones}</div>
        </div>
        {/* Una línea por serie, alineada con las columnas del ejercicio. */}
        {verPorSerie && series.map((s, i) => (
          <div key={i} className={`grid ${COLUMNAS_FILA} gap-x-2 items-center`}>
            <span />
            <span />
            <div className="pl-3 border-l-2 border-hairline h-7 flex items-center min-w-0">{rotuloSerie(s, i + 1)}</div>
            <span />
            <div className={conMarca('setGroups', celda)}>{i === 0 && etiqueta('setGroups')}{inputReps(s.reps, v => onChange(cambiarSerie(we, i + 1, { reps: v })), `Repeticiones de la serie ${i + 1}`)}</div>
            <span />
            {rirDeLaSerie(s, i + 1, true)}
            {selectTecnica(i + 1, s.tecnica)}
          </div>
        ))}
        {ajustes}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Series / Reps / Descanso / RIR — iguales en todas o serie a serie */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">
            {series.length} series{distintas ? ' distintas' : ''}
          </span>
          <button
            type="button"
            onClick={distintas ? igualar : () => setPorSerie(v => !v)}
            aria-expanded={distintas ? undefined : porSerie}
            className="flex items-center gap-1 font-sans text-caption font-bold text-accent-ink hover:text-ink transition-colors"
          >
            <Icon name={distintas ? 'undo' : porSerie ? 'expand_less' : 'tune'} size="s" />
            {distintas ? 'Igualar series' : 'Serie a serie'}
          </button>
        </div>

        <ConfigCells
          sets={series.length}
          reps={verPorSerie && !repsIguales ? 'varía' : primera.reps}
          rest={we.restSeconds}
          onSets={v => onChange(cambiarNumeroDeSeries(we, v))}
          onReps={verPorSerie ? undefined : v => todas({ reps: v })}
          onRest={v => onChange({ restSeconds: v })}
        />
        {!verPorSerie ? (
          <RirRow value={primera.rir} alFallo={primera.alFallo}
            onChange={v => todas({ rir: v, alFallo: false })} onFallo={() => todas({ alFallo: true })} />
        ) : (
          <div className="space-y-1.5">
            {series.map((s, i) => (
              <div key={i} className="bg-raised border border-hairline rounded-surface p-2 space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="flex-shrink-0 min-w-0 flex">{rotuloSerie(s, i + 1)}</div>
                  <input
                    type="text"
                    value={s.reps}
                    onChange={e => onChange(cambiarSerie(we, i + 1, { reps: e.target.value }))}
                    placeholder="8-10"
                    aria-label={`Repeticiones de la serie ${i + 1}`}
                    className="w-16 flex-shrink-0 bg-inset rounded-control h-7 px-1 text-center text-ink font-mono text-body-s font-bold focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <div className="flex-1 min-w-0">{selectTecnica(i + 1, s.tecnica)}</div>
                </div>
                {rirDeLaSerie(s, i + 1)}
              </div>
            ))}
          </div>
        )}
      </div>

      {ajustes}
    </div>
  );
}
