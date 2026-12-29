import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { nombreDeTrato } from '../utils/nombreDeTrato';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MuscleGroup, MuscleGroupConfig, Mesocycle, Workout,
  DayPlan, WeekDistribution, Exercise, WorkoutExercise, TemplateDay,
  WorkoutLog, WorkoutAssignment, EventoDeSemana, RepartoPropio, RepartoGuardado,
  MUSCLE_LABELS, MUSCLE_LABELS_SHORT, MUSCLE_ORDER,
} from '../types';
import {
  getMesocycles, createMesocycle, updateMesocycle, deleteMesocycle,
  getAllUserProfilesOrThrow, getExercises, getWorkouts, updateWorkoutStrict,
  createWorkoutStrict, getWorkoutsByMesocycleIdStrict,
  deleteWorkoutsByMesocycleIdStrict, reprogramarAsignacionesDelMeso,
  getUserProfileByEmail, migratePrimaryFocusToMuscleGroup,
  getMesocycleTemplates, createTask, getWorkoutLogs, getWorkoutAssignmentsByMesocycleIds, createMesocycleTemplate,
  getAssignmentsForAthlete, getQuestionnairesByCoach, updateUserProfile,
  getRepartosGuardados, guardarReparto, borrarRepartoGuardado, repartoDeGuardado,
  getWorkoutAssignmentsForAthlete, quitarAsignacionesPendientes,
} from '../dbService';
import ExerciseConfigEditor, { COLUMNAS_FILA } from './ExerciseConfigEditor';
import RoutinePreview, { PreviewDay, PreviewExercise } from './training/RoutinePreview';
import { elegirEjercicios, esquemaPorDefecto } from '../utils/seleccionEjercicios';
import SeriesBalance from './training/SeriesBalance';
import MesocycleReviewPanel from './MesocycleReviewPanel';
import {
  balanceDeSeries, seriesPorGrupo, seriesPlanificadasDelDia, seriesPlanificadasDelMeso, duracionEstimadaMin,
  frecuenciaSemanal, gruposEnDiasSeguidos, repartoDeSeries,
} from '../utils/programacion';
import ExercisePickerSheet from './ExercisePickerSheet';
import { useFichaDeEjercicio } from './useFichaDeEjercicio';
import ExerciseVideoPlayer from './ExerciseVideoPlayer';
import { MesocycleTemplate } from '../types';
import type { OnboardingData } from '../types';
import RespuestasDelAlta from './RespuestasDelAlta';
import { offsetsDeSesiones, formateaFrecuencia, vueltasDelCiclo, resolveExerciseForWeek, resolverEjercicioDelMeso, mesocycleWeekNumber } from '../utils/progression';
import {
  quitarCambiosDeSemana, semanasConCambios, origenDeCambios, diferencias, compararSemanas,
  seriesDeLaSemana, seriesDe, programarEnSemanas, semanasAlternas, revisionesPorSemana, type EjercicioDelDia,
} from '../utils/semanasDelBloque';
import BarraDeSemanas, { type Alcance, type AvisoDeSemana, type ElementoProgramado } from './mesociclo/BarraDeSemanas';
import PlanificadorProgresion from './mesociclo/PlanificadorProgresion';
import PanelIndicesCdg from './mesociclo/PanelIndicesCdg';
import AvisoDeAlternas from './mesociclo/AvisoDeAlternas';
import { registrarCambio } from '../db/cambios';
import { resumirRutina } from '../utils/cambiosAtleta';
import { parejasPautadas, ahorroPautado } from '../utils/seriesAlternas';
import BarraObjetivosCdg from './mesociclo/BarraObjetivosCdg';
import { useAgujetasCdg } from '../hooks/useAgujetasCdg';
import { clasificarFaseEntreno } from '../utils/roadmapCalendar';
import ResumenCdgDia from './mesociclo/ResumenCdgDia';
import SeguimientoCdg from './mesociclo/SeguimientoCdg';
import { atletasActivos } from '../utils/atletas';
import {
  TRAINING_SPLITS, DAY_TYPE_MUSCLES, getSplitsForDays, recommendSplit,
  cicloDeSplit, sesionesDeSplit, tiposDeEntrenamiento, offsetsDeSplit, frecuenciaSemanalDeSplit,
  repartoDelMesociclo, repartoDesdeCatalogo, DESCANSO, moverDiaDelReparto, moverSesionDelReparto, empezarRepartoPor,
  type TrainingSplit, type Reordenacion,
} from '../utils/trainingSplits';
import {
  aplicarReordenacionAlMeso, nuevoIndiceDeSesion, repartoImplicito, ajustarDiasDelReparto, quitarDescanso, sinMoverSesiones,
  camposDeCalendario,
} from '../utils/reordenarMeso';
import OrdenDelCiclo from './mesociclo/OrdenDelCiclo';
import DistribucionSemana from './mesociclo/DistribucionSemana';
import { choquesPorSesion, empezarArrastre, leerArrastre, minutosEstimados, traeGrupo, type GrupoArrastrado } from './mesociclo/arrastreDistribucion';
import { iemEstimado, iemPorSerieDeGrupo, type IemPorSerie } from '../utils/cdg/iemEstimado';
import { useMotorCdg } from '../hooks/useMotorCdg';
import CalculadoraRepartoSheet from './mesociclo/CalculadoraRepartoSheet';
import { mesoDeAtletaDesdeEtapa, plantillaDesdeMeso, rutinasDeMesoDePlantilla } from '../utils/plantillaMeso';
import { distribucionDeMeso, distribucionDesdeDias } from '../utils/distribucionDeMeso';
import { ordenarSesion } from '../utils/ordenSesion';
import type { OpcionDeReparto } from '../utils/calculadoraReparto';
import { zoneLabel, heatmapBg, heatmapText, VOLUME_ZONE_LEGEND } from '../utils/volumeZones';
import { VOLUME_LANDMARKS_DEFAULT, type VolumeLandmark } from '../data/volumeLandmarks';
import { getVolumeLandmarks } from '../dbService';
import VolumeSuggestionSheet from './VolumeSuggestionSheet';
import { useToast } from '../hooks/useToast';
import { nombreDeMeso, nombreDeSesion, nombresCortosDeSesiones } from '../utils/nombresMeso';
import { fechasDelMesociclo, cicloDiasDeMeso, sesionesDeMesociclo, offsetsDelMesociclo } from '../utils/asignacionMesociclo';
import { isStale } from '../utils/repartoDesactualizado';
import { descargaDeCabecera, ponerDescargaDeCabecera, podarSemanasFueraDelBloque } from '../utils/descargaDelBloque';
import { siguienteNumeroDeBloque } from '../utils/numeroDeBloque';
import { addDays, esFechaIso, fechaCorta, hoyIsoLocal, isoLocal } from '../utils/trainingWeek';
import { useAthleteProfileSignals } from '../hooks/useAthleteProfileSignals';
import { useAthleteWeight } from '../hooks/useAthleteWeight';
import { useConfirm } from '../hooks/useConfirm';
import { getMaquinasDisponibles } from '../db/machines';
import { catalogoParaGrupo, conNombreDeSesion, idsDelDraft, nombrePropioDeSesion } from '../utils/draftEjercicios';
import DraftEjercicios from './mesociclo/DraftEjercicios';
import EstadoDelBloque, { LoQueVeElAtleta, chipDeEstado } from './mesociclo/EstadoDelBloque';
import { estadoDelMeso, sesionesQueEstorban, pendientesDesde, vistaDelAtleta, type SesionesQueEstorban } from '../utils/bloqueDelAtleta';
import { Avatar, Skeleton, Badge, SegmentedControl } from './ui';
import { PRIORIDADES, PRIORIDAD, LEYENDA_DE_PRIORIDADES, esIgnorado, avisoDeEstrellasDelMeso } from '../utils/hipotesisDelMeso';
import { ZONA_POR_CLAVE, type ZonaIem } from '../utils/cdg/zonas';
import { planDeSemana1Reducida } from '../utils/progression';
import TipoDeBloqueSelector from './mesociclo/TipoDeBloqueSelector';
import Semana1Reducida from './mesociclo/Semana1Reducida';
import FichasDeHipotesis from './mesociclo/FichasDeHipotesis';
import { useHipotesisDelBloque } from './mesociclo/useHipotesisDelBloque';
import { alBajarAMantener, alCambiarSemana1, camposDeBloqueNuevo } from './mesociclo/hipotesisDelEditor';
import {
  conRampaSiEsNuevo, entradaYaPasada, etiquetaDeRampa, parcheConRampaAlDia, quitarRampaDeEntrada, registrosPrevistos, rutinaConRampa,
  sinRampaPendiente, tieneRampaPendiente, type RegistroParaRampa,
} from '../utils/rampaEnRutinas';
import { EmptyState, Dialog, Input, Icon, Tabs, TabItem, Sheet, Pager, Select, Button } from './ui';

// ─── Constants ────────────────────────────────────────────────────────────────

// El tipo de fase del calendario (`phaseType`) ya no se elige a mano: lo pone
// el tipo de bloque (ver mesociclo/TipoDeBloqueSelector). Sin tipo —bloques
// antiguos—, `clasificarFaseEntreno` lo sigue deduciendo del objetivo.

const MUSCLE_GROUPS: MuscleGroup[] = MUSCLE_ORDER;


const DEFAULT_GROUPS = (): Record<MuscleGroup, MuscleGroupConfig> =>
  Object.fromEntries(
    MUSCLE_GROUPS.map(g => [g, { series: 0, priority: 'media' as const }])
  ) as Record<MuscleGroup, MuscleGroupConfig>;

// Heatmap/zoneLabel/LEGEND ahora viven en utils/volumeZones.ts, leyendo la
// tabla de landmarks por grupo en vez de umbrales fijos iguales para los 17
// grupos musculares (antes duplicados aquí y en MesocycleTemplateLibrary.tsx).

// ─── Distribution engine ──────────────────────────────────────────────────────

// ─── Generator types & helpers ────────────────────────────────────────────────

type GeneratorPhase = 'idle' | 'loading' | 'preview' | 'assigning' | 'done' | 'error';

/**
 * Un paso del Deshacer del editor: un día de ejercicios como estaba, o campos
 * del mesociclo como estaban. La pila vive en `MesocycleManager` y no en la
 * pestaña Ejercicios (18-11-2026) para que también entre lo que se hace en la
 * cabecera —«Bajarlos a mantener»— y para que no se pierda al cambiar de
 * pestaña. `etiqueta` dice qué fue, para poder deshacerlo allí donde se hizo.
 */
type PasoDeDeshacer =
  | { tipo: 'dia'; clave: string; prev: WorkoutExercise[] }
  | { tipo: 'meso'; prev: Partial<Mesocycle>; etiqueta?: 'mantener' };
type CambiarPila = (cambiar: (prev: PasoDeDeshacer[]) => PasoDeDeshacer[]) => void;


const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** La misma lista en la abreviatura de una letra que se usa en los calendarios. */
const INICIAL_DIA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
/** 0 = domingo … 6 = sábado, en hora local (sin pasar por UTC). */
function diaSemanaDe(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}
/** El lunes más cercano a `dateStr` (hacia atrás o hacia delante). */
function lunesMasCercano(dateStr: string): string {
  let k = (1 - diaSemanaDe(dateStr)) % 7;
  if (k > 3) k -= 7;
  if (k < -3) k += 7;
  return addDays(dateStr, k);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Stepper({ value, min = 0, max = 25, onChange, landmark }: {
  value: number; min?: number; max?: number; onChange: (v: number) => void; landmark?: VolumeLandmark;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="w-11 h-11 sm:w-6 sm:h-6 rounded-control bg-raised text-ink-2 hover:bg-raised disabled:opacity-30 text-body-s sm:text-label font-bold flex items-center justify-center flex-shrink-0"
      >−</button>
      <span className="w-8 text-center font-mono text-body-s font-bold" style={{ color: heatmapText(value, landmark) }}>
        {value}
      </span>
      <button
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="w-11 h-11 sm:w-6 sm:h-6 rounded-control bg-raised text-ink-2 hover:bg-raised disabled:opacity-30 text-body-s sm:text-label font-bold flex items-center justify-center flex-shrink-0"
      >+</button>
    </div>
  );
}

// Cuatro niveles (17-11-2026): ⭐ Especializar · ◑ Desarrollar · ⚪ Mantener ·
// ⊘ Ignorar. Los valores guardados siguen siendo 'alta' | 'media' | 'baja',
// más 'ignorar' (ver utils/hipotesisDelMeso.ts).
function PrioritySelector({ value, onChange }: {
  value: MuscleGroupConfig['priority'];
  onChange: (v: MuscleGroupConfig['priority']) => void;
}) {
  return (
    <div className="flex gap-1">
      {PRIORIDADES.map(p => ({ v: p.valor, icon: p.icono, label: p.etiqueta })).map(o => (
        <button
          key={o.v} onClick={() => onChange(o.v)} title={o.label} aria-label={o.label} aria-pressed={value === o.v}
          className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2 rounded-control text-title-s sm:text-label font-mono transition-[color,background-color,border-color,opacity,transform,box-shadow] flex items-center justify-center ${
            value === o.v ? 'bg-accent text-on-accent font-bold' : 'bg-raised text-ink-2 hover:bg-raised'
          }`}
        >{o.icon}</button>
      ))}
    </div>
  );
}

// Editable — the auto-generated distribution is a starting point, not a final answer;
// the coach can nudge series, remove a group, move one to another day, or add a group
// that the algorithm didn't place, all without recalculating from scratch.
//
// Cada asignación es una fila: asa para arrastrar (dentro del día ordena; a otra
// tarjeta, la mueve de día — 29-10, sustituye al botón ⇄), series con − / + y
// quitar. La cabecera dice series, duración e IEM estimados, y una barra de
// volumen; el semáforo ámbar de antes comparaba el día entero con 9–12 series
// (un rango de grupo) y marcaba como excesiva cualquier sesión normal.
const DayCard: React.FC<{
  day: DayPlan;
  dayIdx: number;
  /**
   * En qué día del ciclo (0-based) cae cada sesión. Sin esto, una tarjeta se
   * numeraría por su posición en la lista de SESIONES ("Día 3" = la 3ª sesión
   * que existe) en vez de por el día real del calendario — y si el 3 se marcó
   * como descanso, la 3ª sesión cae en realidad el día 4, así que llamarla
   * "Día 3" haría parecer que el descanso no se respetó.
   */
  offsets: number[];
  onSeriesChange: (aIdx: number, series: number) => void;
  onRemove: (aIdx: number) => void;
  /** Arrastrar un grupo a otra posición del día. */
  onReorder: (desde: number, hasta: number) => void;
  /** Llega un grupo arrastrado desde OTRO día. */
  onRecibir: (desde: GrupoArrastrado) => void;
  onAddGroup: (group: MuscleGroup) => void;
  /** Nombre puesto por el coach, si lo hay; manda sobre el del reparto. */
  nombrePropio?: string;
  onRename: (nombre: string) => void;
  /** Grupos de este día que también se entrenan el día de al lado (y cuál). */
  choques: Map<MuscleGroup, number>;
  /** IEM estimado por serie de cada grupo (ver utils/cdg/iemEstimado). */
  iemPorSerie: IemPorSerie | null;
}> = ({ day, dayIdx, offsets, onSeriesChange, onRemove, onReorder, onRecibir, onAddGroup, nombrePropio, onRename, choques, iemPorSerie }) => {
  const [renombrando, setRenombrando] = useState(false);
  const [borrador, setBorrador] = useState('');
  const etiquetaDelReparto = day.dayType ?? '';
  const confirmarNombre = () => {
    const limpio = borrador.trim();
    // Escribir lo mismo que ya pone el reparto equivale a no tener nombre propio.
    onRename(limpio === etiquetaDelReparto ? '' : limpio);
    setRenombrando(false);
  };
  // Arrastre: qué fila de ESTE día se arrastra, sobre cuál cae, y si la tarjeta
  // está recibiendo un grupo de otro día.
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [encima, setEncima] = useState<number | null>(null);
  const [recibiendo, setRecibiendo] = useState(false);
  const limpiar = () => { setArrastrando(null); setEncima(null); setRecibiendo(false); };
  const soltar = (e: React.DragEvent, posicion: number | null) => {
    e.preventDefault();
    e.stopPropagation();
    const g = leerArrastre(e);
    limpiar();
    if (!g) return;
    if (g.dia === dayIdx) { if (posicion !== null) onReorder(g.idx, posicion); }
    else onRecibir(g);
  };

  const total = day.totalSeries;
  const placedGroups = new Set(day.assignments.map(a => a.group));
  const availableGroups = MUSCLE_GROUPS.filter(g => !placedGroups.has(g));
  const diaCalendario = (sesion: number) => (offsets[sesion] ?? sesion) + 1;
  const iem = iemPorSerie ? iemEstimado(day.assignments, iemPorSerie) : null;

  return (
    <div
      onDragOver={e => { if (!traeGrupo(e)) return; e.preventDefault(); if (arrastrando === null) setRecibiendo(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setRecibiendo(false); }}
      onDrop={e => soltar(e, null)}
      className={`border rounded-surface p-4 flex-1 min-w-[240px] max-w-[300px] flex flex-col gap-2.5 transition-colors ${
        recibiendo ? 'border-dashed border-accent bg-accent/6' : 'bg-surface border-hairline'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-caption text-ink-2 uppercase tracking-wider flex-shrink-0">
          Día {diaCalendario(dayIdx)}
        </span>
        {renombrando ? (
          <input
            autoFocus
            value={borrador}
            maxLength={40}
            onChange={e => setBorrador(e.target.value)}
            onBlur={confirmarNombre}
            onKeyDown={e => {
              if (e.key === 'Enter') confirmarNombre();
              if (e.key === 'Escape') setRenombrando(false);
            }}
            aria-label={`Nombre de la sesión del día ${diaCalendario(dayIdx)}`}
            placeholder={etiquetaDelReparto || 'Nombre de la sesión'}
            className="flex-1 min-w-0 bg-bg border border-accent rounded-control px-2 py-0.5 font-sans text-label font-bold text-ink focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => { setBorrador(nombrePropio ?? etiquetaDelReparto); setRenombrando(true); }}
            title="Cambiar el nombre de la sesión"
            className="group flex-1 min-w-0 flex items-center gap-1 text-left"
          >
            <span className="font-sans text-label font-bold text-ink truncate">
              {nombrePropio ?? (etiquetaDelReparto || 'Sin nombre')}
            </span>
            <Icon name="edit" size="s" className="flex-shrink-0 text-ink-3 group-hover:text-accent-ink" />
          </button>
        )}
        <span className="font-mono text-title-m font-bold tabular-nums text-ink">{total}</span>
        <span className="font-mono text-caption text-ink-3">series</span>
      </div>
      {total > 0 && (
        <>
          <div className="-mt-1.5 flex items-center justify-between gap-2 font-mono text-caption text-ink-3">
            <span title="Estimación: series × 2,5 min contando el descanso">
              ~{minutosEstimados(total)} min
              {iem && iem.iem > 0 && (
                <span title="IEM estimado con lo que da cada serie de ese grupo en tus rutinas; el real sale al generar">
                  {' · '}~IEM {Math.round(iem.iem)}{iem.incompleto ? '+' : ''}
                </span>
              )}
            </span>
            <span>{day.assignments.length} grupo{day.assignments.length === 1 ? '' : 's'}</span>
          </div>
          <div className="h-1.5 rounded-full bg-raised overflow-hidden" aria-hidden>
            <div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, (total / 26) * 100)}%` }} />
          </div>
        </>
      )}

      <div className="space-y-1.5 min-h-[44px]">
        {day.assignments.length === 0 ? (
          <p className="text-caption text-ink-3 font-mono italic py-2">{recibiendo ? 'Suelta aquí' : 'Descanso'}</p>
        ) : (
          day.assignments.map((a, i) => {
            const otroDia = choques.get(a.group);
            return (
              <div
                key={`${a.group}-${i}`}
                onDragOver={e => { if (!traeGrupo(e)) return; e.preventDefault(); if (arrastrando !== null) setEncima(i); }}
                onDrop={e => soltar(e, i)}
              >
                <div
                  className={`flex items-center gap-1.5 bg-inset border rounded-control pl-1 pr-2 py-1 transition-colors ${
                    arrastrando === i ? 'opacity-40 border-hairline'
                      : encima === i && arrastrando !== null ? 'border-accent'
                      : otroDia ? 'border-warning/50' : 'border-hairline'
                  }`}
                >
                  {/* Asa: dentro del día ordena (es el orden de la sesión); a
                      otra tarjeta, mueve el grupo de día. Solo el asa arrastra,
                      para no pelearse con el campo de series. */}
                  <span
                    draggable
                    onDragStart={e => { setArrastrando(i); empezarArrastre(e, { dia: dayIdx, idx: i }, e.currentTarget.parentElement); }}
                    onDragEnd={limpiar}
                    title="Arrastra para ordenar o para llevarlo a otro día"
                    aria-label={`Arrastrar ${MUSCLE_LABELS[a.group]}`}
                    className="flex h-6 w-4 flex-shrink-0 cursor-grab items-center justify-center text-ink-3 hover:text-accent-ink active:cursor-grabbing"
                  >
                    <Icon name="drag_indicator" size="s" />
                  </span>
                  <span className="text-label text-ink font-sans font-semibold truncate flex-1 min-w-0">{MUSCLE_LABELS[a.group]}</span>
                  <span className="flex items-center rounded-control border border-hairline flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => onSeriesChange(i, Math.max(0, a.series - 1))}
                      aria-label={`Quitar una serie de ${MUSCLE_LABELS[a.group]}`}
                      className="h-6 w-5 text-ink-2 hover:text-ink font-mono text-label font-bold"
                    >−</button>
                    <input
                      type="number" min={0} max={25}
                      value={a.series}
                      onChange={e => onSeriesChange(i, Math.min(25, Math.max(0, parseInt(e.target.value) || 0)))}
                      aria-label={`Series de ${MUSCLE_LABELS[a.group]}`}
                      className="w-6 bg-transparent border-none p-0 text-center text-ink font-mono text-label font-bold focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => onSeriesChange(i, Math.min(25, a.series + 1))}
                      aria-label={`Añadir una serie de ${MUSCLE_LABELS[a.group]}`}
                      className="h-6 w-5 text-ink-2 hover:text-ink font-mono text-label font-bold"
                    >+</button>
                  </span>
                  <button onClick={() => onRemove(i)} aria-label={`Quitar ${MUSCLE_LABELS[a.group]}`} className="text-ink-3 hover:text-danger transition-colors flex-shrink-0">
                    <Icon name="close" size="s" />
                  </button>
                </div>
                {otroDia && (
                  <p className="mt-0.5 ml-1.5 flex items-center gap-1 font-mono text-caption text-warning">
                    <Icon name="warning" size="s" />
                    también el día {otroDia} · seguidos
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {availableGroups.length > 0 && (
        <div className="relative flex items-center">
          <select
            value=""
            onChange={e => { if (e.target.value) onAddGroup(e.target.value as MuscleGroup); }}
            className="appearance-none w-full bg-bg border border-dashed border-control-line rounded-control pl-2 pr-8 py-2 text-title-s font-sans text-ink-2 focus:outline-none focus:border-accent cursor-pointer"
          >
            <option value="">+ Añadir grupo…</option>
            {availableGroups.map(g => (
              <option key={g} value={g}>{MUSCLE_LABELS[g]}</option>
            ))}
          </select>
          <span className="ui-icon pointer-events-none absolute right-2 text-ink-3" style={{ fontSize: '16px' }} aria-hidden>expand_more</span>
        </div>
      )}
    </div>
  );
};

// La frecuencia más alta que da un reparto a algún grupo. Es el número con el
// que un entrenador elige entre plantillas: «esta me deja el pecho a 1,5».
//
// Deja fuera los grupos que caben en TODOS los días del reparto (core, lumbares
// y rotadores están en cada tipo de día a propósito, para poder colocarlos donde
// haga falta). Contarlos haría que cualquier plantilla dijera "hasta 3×/sem",
// que es la frecuencia del core, no la del reparto.
function frecuenciaMaximaDeSplit(split: TrainingSplit): number {
  const tipos = tiposDeEntrenamiento(split);
  const especificos = MUSCLE_GROUPS.filter(g =>
    !tipos.every(t => (DAY_TYPE_MUSCLES[t] ?? []).includes(g)));
  return Math.max(0, ...especificos.map(g => frecuenciaSemanalDeSplit(split, g)));
}

// Calendario de una vuelta del microciclo: qué días se entrena y cuáles son de
// descanso. Sin esto la duración del ciclo es un número abstracto — y es
// justo lo que decide la frecuencia real de cada grupo.
//
// Con `onToggleDay` se vuelve editable: pulsar un día lo cambia de sesión a
// descanso o al revés. `personalizado` distingue el estado (naranja) de un
// calendario tocado a mano del automático (oro) — para que se note que ya no
// es lo que el ciclo/reparto elegido calcularía solo.
const CalendarioCiclo: React.FC<{
  cicloDias: number;
  offsets: number[];
  tipos: string[];
  sesiones: number;
  onToggleDay?: (dia: number) => void;
  personalizado?: boolean;
  onRestablecer?: () => void;
  /**
   * Fecha de inicio del mesociclo. Con ella cada casilla deja de ser un «D3»
   * abstracto y dice el día de la semana REAL en el que va a caer.
   *
   * Sin esto el coach elegía a ciegas: marcaba los días 1, 3 y 6 pensando
   * «lunes, miércoles, viernes» y, si el bloque no empezaba en lunes, al
   * atleta le salían en otros días y en otro orden dentro de su semana.
   */
  fechaInicio?: string;
}> = ({ cicloDias, offsets, tipos, sesiones, onToggleDay, personalizado = false, onRestablecer, fechaInicio }) => {
  const porDia = new Map(offsets.map((off, i) => [off, tipos[i] ?? `Sesión ${i + 1}`]));
  // Con un ciclo de 7 días el día de la semana es fijo vuelta tras vuelta; con
  // cualquier otro rota, así que lo que se enseña es el de la PRIMERA vuelta y
  // se avisa debajo. Mentir aquí sería peor que no decir nada.
  const fechaDe = (d: number) => (fechaInicio ? addDays(fechaInicio, d) : null);
  const etiquetaCorta = (d: number) => {
    const f = fechaDe(d);
    if (!f) return `D${d + 1}`;
    return `${INICIAL_DIA[diaSemanaDe(f)]}${Number(f.slice(8, 10))}`;
  };
  const etiquetaDia = (d: number) => {
    const f = fechaDe(d);
    if (!f) return `Día ${d + 1}`;
    return `${NOMBRE_DIA[diaSemanaDe(f)]} ${Number(f.slice(8, 10))} (día ${d + 1} del ciclo)`;
  };
  const rota = !!fechaInicio && cicloDias !== 7;
  const tono = personalizado ? 'text-warning' : 'text-accent-ink';
  const tonoFondo = personalizado ? 'border-warning/40 bg-warning/10' : 'border-accent-line bg-accent/10';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">
          Calendario del ciclo ({cicloDias} días · {offsets.length}/{sesiones} sesiones{personalizado ? ' · a mano' : ''})
        </span>
        {personalizado && onRestablecer && (
          <button
            type="button"
            onClick={onRestablecer}
            className="font-mono text-caption font-bold text-accent-ink hover:text-ink transition-colors flex items-center gap-1"
          >
            <Icon name="undo" size="s" />
            Volver al automático
          </button>
        )}
      </div>
      {onToggleDay && (
        <p className="font-sans text-caption text-ink-3 leading-relaxed">
          Pulsa un día para cambiarlo entre sesión y descanso. Los días que marques
          son las sesiones del bloque, y puedes dejar descansos en medio.
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: cicloDias }, (_, d) => {
          const tipo = porDia.get(d);
          const Elemento: React.ElementType = onToggleDay ? 'button' : 'div';
          return (
            <Elemento
              key={d}
              type={onToggleDay ? 'button' : undefined}
              onClick={onToggleDay ? () => onToggleDay(d) : undefined}
              title={`${etiquetaDia(d)}${tipo ? `: ${tipo}` : ': descanso'}${onToggleDay ? (tipo ? ' — pulsa para poner descanso' : ' — pulsa para poner sesión') : ''}`}
              className={`min-w-[52px] flex-1 max-w-[92px] rounded-control border px-1.5 py-1 text-center transition-colors ${
                tipo ? tonoFondo : 'border-hairline bg-inset'
              } ${onToggleDay ? 'cursor-pointer hover:border-strong' : ''}`}
            >
              <span className={`block font-mono text-caption ${tipo ? tono : 'text-ink-3'}`}>{etiquetaCorta(d)}</span>
              <span className={`block font-sans text-caption truncate ${tipo ? 'text-ink' : 'text-ink-3'}`}>
                {tipo ?? '—'}
              </span>
            </Elemento>
          );
        })}
      </div>
      {rota && (
        <p className="font-sans text-caption text-ink-3 leading-relaxed">
          Los días mostrados son los de la primera vuelta: con un ciclo de {cicloDias} días
          el día de la semana va cambiando en cada vuelta.
        </p>
      )}
    </div>
  );
};

// ─── Progression view ─────────────────────────────────────────────────────────

const PRIORITY_ICON: Record<MuscleGroupConfig['priority'], string> = {
  alta: PRIORIDAD.alta.icono, media: PRIORIDAD.media.icono, baja: PRIORIDAD.baja.icono, ignorar: PRIORIDAD.ignorar.icono,
};

function Delta({ delta, showEqual = false }: { delta: number | null; showEqual?: boolean }) {
  if (delta === null) return null;
  if (delta > 0) return <span className="font-mono text-caption text-success ml-1 tabular-nums">▲+{delta}</span>;
  if (delta < 0) return <span className="font-mono text-caption text-danger ml-1 tabular-nums">▼{delta}</span>;
  return showEqual ? <span className="font-mono text-caption text-ink-3 ml-1">=</span> : null;
}

// Shows what "Generar rutinas" (in Distribución) actually produced for this mesocycle —
// the meso's volume/priority config and the exercises it generates are the same thing
// end to end, not two disconnected screens the coach has to reconcile by hand.
function MesoExercisesView({
  groups, loading, weeks, allExercises, onUpdateExercise, onReplaceExercise, onAddExercise, onRemoveExercise,
  onMoveExercise, onGoToDistribution, libraryWorkouts, onUseLibraryWorkout, distribution, mesoGroups, semanasDelCiclo,
  onRenameDay, meso, onUpdateMeso, vueltas, cicloDias, logs, onWriteDay, onGuardarPlantilla, revisiones, coachId, landmarks, umbralesCarga,
  pila, onPila,
}: {
  /** El Deshacer del editor (ver `PasoDeDeshacer`): lo guarda quien monta la pestaña. */
  pila: PasoDeDeshacer[];
  onPila: CambiarPila;
  /** Con él, la ficha de cada ejercicio deja corregir su clasificación muscular. */
  coachId?: string;
  onGuardarPlantilla?: () => void;
  revisiones?: Record<number, string[]>;
  groups: MesoWorkoutGroup[];
  loading: boolean;
  weeks: number;
  allExercises: Exercise[];
  onUpdateExercise: (group: MesoWorkoutGroup, exIdx: number, patch: Partial<WorkoutExercise>) => void;
  onReplaceExercise: (group: MesoWorkoutGroup, exIdx: number, semana?: { semana: number; solo: boolean; semanas?: number[] }) => void;
  meso: Mesocycle;
  onUpdateMeso: (patch: Partial<Mesocycle>) => void;
  vueltas: number;
  cicloDias: number;
  logs?: WorkoutLog[];
  onWriteDay: (group: MesoWorkoutGroup, exercises: WorkoutExercise[]) => void;
  onAddExercise: (group: MesoWorkoutGroup) => void;
  onRemoveExercise: (group: MesoWorkoutGroup, exIdx: number) => void;
  onMoveExercise: (group: MesoWorkoutGroup, exIdx: number, delta: -1 | 1) => void;
  onGoToDistribution: () => void;
  libraryWorkouts: Workout[];
  onUseLibraryWorkout: (group: MesoWorkoutGroup, workout: Workout) => void;
  distribution?: WeekDistribution;
  mesoGroups: Record<MuscleGroup, MuscleGroupConfig>;
  semanasDelCiclo: number;
  /** MEV/MRV por grupo editados por el coach (coachSettings/volumeLandmarks). */
  landmarks: Record<MuscleGroup, VolumeLandmark>;
  /** Límites de carga aguda/crónica del atleta (los de Seguimiento). */
  umbralesCarga?: { inferior: number; superior: number };
  onRenameDay: (group: MesoWorkoutGroup, nuevoNombre: string) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16 w-full rounded-surface" />
        <Skeleton className="h-16 w-full rounded-surface" />
        <Skeleton className="h-16 w-full rounded-surface" />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="border border-dashed border-hairline rounded-surface">
        <EmptyState
          icon="fitness_center"
          title="Aún no se han generado rutinas para este mesociclo."
          actionLabel="Ir a Distribución para generarlas"
          onAction={onGoToDistribution}
        />
      </div>
    );
  }

  return <MesoExercisesTabs {...{ groups, weeks, allExercises, onUpdateExercise, onReplaceExercise, onAddExercise, onRemoveExercise, onMoveExercise, libraryWorkouts, onUseLibraryWorkout, distribution, mesoGroups, semanasDelCiclo, onRenameDay, meso, onUpdateMeso, vueltas, cicloDias, logs, onWriteDay, onGuardarPlantilla, revisiones, coachId, landmarks, umbralesCarga, pila, onPila }} />;
}

const PREFIJO_DIA = /^(Día\s*\d+\s*–\s*)(.*)$/i;

// Título del día, editable. Si el nombre trae el viejo prefijo «Día N – » se
// respeta (esas rutinas todavía se ordenan por él); los nombres nuevos
// —«Torso · Ander · Meso 2»— se editan enteros, que es lo que pide el coach.
function DayTitle({ name, editing, value, onStartEdit, onChangeValue, onCommit, onCancel, destacado, bloqueado }: {
  name: string;
  /** Viendo una semana concreta: el nombre del día es de la base, no se edita aquí. */
  bloqueado?: boolean;
  /** En la vista en filas el día abre un bloque largo: va en oro para que se vea dónde empieza. */
  destacado?: boolean;
  editing: boolean;
  value: string;
  onStartEdit: (prefijo: string, sufijoActual: string) => void;
  onChangeValue: (v: string) => void;
  onCommit: (prefijo: string) => void;
  onCancel: () => void;
}) {
  const m = PREFIJO_DIA.exec(name);
  const prefijo = m ? m[1] : '';
  const sufijo = m ? m[2] : name;

  if (editing) {
    return (
      <div className="flex items-center gap-1 flex-1 min-w-0">
        {prefijo && <span className="font-sans text-body-s text-ink-3 flex-shrink-0">{prefijo}</span>}
        <input
          autoFocus
          type="text"
          value={value}
          onChange={e => onChangeValue(e.target.value)}
          onFocus={e => e.target.select()}
          onKeyDown={e => {
            if (e.key === 'Enter') onCommit(prefijo);
            if (e.key === 'Escape') onCancel();
          }}
          onBlur={() => onCommit(prefijo)}
          className="min-w-0 flex-1 bg-inset border border-accent/40 rounded-control px-2 py-1 font-sans font-bold text-body-s text-ink focus:outline-none"
        />
      </div>
    );
  }

  if (bloqueado) {
    return <p className={`font-sans truncate ${destacado ? 'font-bold text-title-s text-accent-ink' : 'font-bold text-body-s text-ink'}`}>{name}</p>;
  }

  return (
    <button
      type="button"
      onClick={() => onStartEdit(prefijo, sufijo)}
      title="Renombrar día"
      className="flex items-center gap-1.5 min-w-0 group text-left"
    >
      <p className={`font-sans truncate ${destacado ? 'font-bold text-title-s text-accent-ink' : 'font-bold text-body-s text-ink'}`}>{name}</p>
      <Icon name="edit" size="s" className="text-ink-3 opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity" />
    </button>
  );
}

// Un día por pestaña en vez de todos los días apilados en la misma pantalla —
// con 5-6 días el grid antiguo obligaba a hacer scroll constante para comparar
// ejercicios de días distintos. Aquí solo se ve un día a la vez, con su vídeo.
function MesoExercisesTabs({
  groups: gruposBase, weeks, allExercises, onUpdateExercise: guardarEjercicio, onReplaceExercise: elegirOtroEjercicio,
  onAddExercise, onRemoveExercise,
  onMoveExercise, libraryWorkouts, onUseLibraryWorkout, distribution, mesoGroups, semanasDelCiclo,
  onRenameDay, meso, onUpdateMeso, vueltas, cicloDias, logs, onWriteDay, onGuardarPlantilla, revisiones, coachId, landmarks, umbralesCarga,
  pila, onPila: setPila,
}: {
  pila: PasoDeDeshacer[];
  onPila: CambiarPila;
  coachId?: string;
  onGuardarPlantilla?: () => void;
  revisiones?: Record<number, string[]>;
  groups: MesoWorkoutGroup[];
  weeks: number;
  allExercises: Exercise[];
  onUpdateExercise: (group: MesoWorkoutGroup, exIdx: number, patch: Partial<WorkoutExercise>) => void;
  onReplaceExercise: (group: MesoWorkoutGroup, exIdx: number, semana?: { semana: number; solo: boolean; semanas?: number[] }) => void;
  meso: Mesocycle;
  onUpdateMeso: (patch: Partial<Mesocycle>) => void;
  vueltas: number;
  cicloDias: number;
  logs?: WorkoutLog[];
  onWriteDay: (group: MesoWorkoutGroup, exercises: WorkoutExercise[]) => void;
  onAddExercise: (group: MesoWorkoutGroup) => void;
  onRemoveExercise: (group: MesoWorkoutGroup, exIdx: number) => void;
  onMoveExercise: (group: MesoWorkoutGroup, exIdx: number, delta: -1 | 1) => void;
  libraryWorkouts: Workout[];
  onUseLibraryWorkout: (group: MesoWorkoutGroup, workout: Workout) => void;
  onRenameDay: (group: MesoWorkoutGroup, nuevoNombre: string) => void;
  distribution?: WeekDistribution;
  mesoGroups: Record<MuscleGroup, MuscleGroupConfig>;
  semanasDelCiclo: number;
  /** MEV/MRV por grupo editados por el coach (coachSettings/volumeLandmarks). */
  landmarks: Record<MuscleGroup, VolumeLandmark>;
  /** Límites de carga aguda/crónica del atleta (los de Seguimiento). */
  umbralesCarga?: { inferior: number; superior: number };
}) {

  // ── Semanas del bloque ────────────────────────────────────────────────────
  // 0 = Base (lo que se repite todo el bloque). En una semana concreta la
  // pantalla enseña los ejercicios tal y como tocan esa semana, y lo que se
  // toque se guarda como cambio desde esa semana (o solo esa).
  const [semana, setSemana] = useState(0);
  const { abrirFicha, hojas: hojasDeFicha } = useFichaDeEjercicio(coachId, meso.athleteId || undefined);
  const { agujetas: agujetasCdg } = useAgujetasCdg(meso.athleteId);
  const [alcance, setAlcance] = useState<Alcance>('desde');
  const [comparar, setComparar] = useState<{ a: number; b: number } | null>(null);
  // La pila del Deshacer llega de `MesocycleManager` (ver `PasoDeDeshacer`).
  type Deshacer = PasoDeDeshacer;
  const claveGrupo = (g: MesoWorkoutGroup) => g.workoutIds.join('|');
  const baseDe = (g: MesoWorkoutGroup) => gruposBase.find(b => claveGrupo(b) === claveGrupo(g)) ?? g;
  const apuntar = (d: Deshacer) => setPila(prev => [...prev.slice(-19), d]);

  const nombreDe = useCallback((id: string) => allExercises.find(e => e.id === id)?.name ?? 'Ejercicio', [allExercises]);
  const nombreCdgDe = useCallback((id: string) => allExercises.find(e => e.id === id)?.cdgNombre, [allExercises]);
  const ejerciciosDelBloque: EjercicioDelDia[] = useMemo(
    () => gruposBase.flatMap(g => g.exercises.map(we => ({ we, dia: g.name }))),
    [gruposBase],
  );

  const groups: MesoWorkoutGroup[] = useMemo(() => semana === 0 ? gruposBase : gruposBase.map(g => ({
    ...g, exercises: g.exercises.map(we => resolveExerciseForWeek(we, semana)),
  })), [gruposBase, semana]);

  const onUpdateExercise = (g: MesoWorkoutGroup, exIdx: number, patch: Partial<WorkoutExercise>) => {
    const base = baseDe(g);
    const we = base.exercises[exIdx];
    if (!we) return;
    apuntar({ tipo: 'dia', clave: claveGrupo(base), prev: base.exercises });
    // En Base, un ejercicio con la entrada de «nuevo» lleva el rango pautado
    // copiado en su regla de la semana 4: si cambia el rango, la regla lo sigue
    // (o la entrada se quita si ya no cabe). Ver `parcheConRampaAlDia`.
    if (semana === 0) { guardarEjercicio(base, exIdx, parcheConRampaAlDia(we, patch)); return; }
    // Solo lo que de verdad cambia respecto a esta semana: el editor a veces
    // manda el ejercicio entero (al tocar bloques).
    const r0 = resolveExerciseForWeek(we, semana) as unknown as Record<string, unknown>;
    const delta = Object.fromEntries(Object.entries(patch).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(r0[k])));
    guardarEjercicio(base, exIdx, {
      weeklyProgression: programarEnSemanas(we, semanasObjetivo(), alcance !== 'desde', r => ({ ...r, ...delta })),
    });
  };
  const semanasObjetivo = () => alcance === 'alternar' ? semanasAlternas(semana, vueltas) : [semana];
  // Norma de ejercicio nuevo (17-11-2026): el coach ve la entrada en la fila y
  // la puede quitar de ese ejercicio. Borra solo sus dos reglas; se deshace
  // como cualquier otro cambio del día.
  const quitarRampa = (g: MesoWorkoutGroup, exIdx: number) => {
    const base = baseDe(g);
    const we = base.exercises[exIdx];
    if (!we) return;
    apuntar({ tipo: 'dia', clave: claveGrupo(base), prev: base.exercises });
    guardarEjercicio(base, exIdx, { weeklyProgression: quitarRampaDeEntrada(we).weeklyProgression });
  };
  // Datos de la tarjeta de carga aguda/crónica (11-a), estables entre repintados:
  // el panel recalcula con todo el historial solo cuando cambian de verdad.
  const cargaPanel = useMemo(
    () => (logs ? { logs, meso, cicloDias, vueltas, grupos: gruposBase, umbrales: umbralesCarga } : undefined),
    [logs, meso, cicloDias, vueltas, gruposBase, umbralesCarga],
  );
  // Recordatorio en la técnica (14-e): el alcance se elige en la barra de semanas.
  const alcanceTecnica = semana === 0 ? undefined
    : alcance === 'solo' ? `Se aplica solo en S${semana} · cámbialo arriba`
      : alcance === 'alternar' ? `Se aplica en S${semana}, S${semana + 2}… · cámbialo arriba`
        : `Se aplica desde S${semana} · cámbialo arriba`;
  const onReplaceExercise = (g: MesoWorkoutGroup, exIdx: number) => {
    const base = baseDe(g);
    apuntar({ tipo: 'dia', clave: claveGrupo(base), prev: base.exercises });
    elegirOtroEjercicio(base, exIdx, semana > 0 ? { semana, solo: alcance !== 'desde', semanas: semanasObjetivo() } : undefined);
  };

  const escribirDias = (transformar: (we: WorkoutExercise, idx: number, total: number) => WorkoutExercise) => {
    for (const g of gruposBase) {
      const nuevos = g.exercises.map((we, i) => transformar(we, i, g.exercises.length));
      if (JSON.stringify(nuevos) === JSON.stringify(g.exercises)) continue;
      apuntar({ tipo: 'dia', clave: claveGrupo(g), prev: g.exercises });
      onWriteDay(g, nuevos);
    }
  };
  const quitarCambios = (semanas: number[]) => escribirDias(we => {
    let reglas = we.weeklyProgression;
    for (const s of semanas) reglas = quitarCambiosDeSemana({ ...we, weeklyProgression: reglas }, s);
    const { weeklyProgression: _v, ...resto } = we;
    return reglas ? { ...resto, weeklyProgression: reglas } : resto;
  });

  const descargas = useMemo<number[]>(() => meso.semanasDescarga ?? [], [meso.semanasDescarga]);
  const cambiarMeso = (patch: Partial<Mesocycle>) => {
    const prev = Object.fromEntries(Object.keys(patch).map(k => [k, meso[k as keyof Mesocycle]])) as Partial<Mesocycle>;
    apuntar({ tipo: 'meso', prev });
    onUpdateMeso(patch);
  };
  const semanaDeCalendario = (vuelta: number) => Math.floor(((vuelta - 1) * cicloDias) / 7) + 1;
  const onDescarga = (semanas: number[], activar: boolean) => {
    const lista = Array.from(new Set<number>(activar ? [...descargas, ...semanas] : descargas.filter(s => !semanas.includes(s)))).sort((a, b) => a - b);
    cambiarMeso({
      semanasDescarga: lista.length > 0 ? lista : undefined,
      // El calendario sigue leyendo `deloadWeek`: se sincroniza con la primera.
      deloadWeek: lista.length > 0 ? semanaDeCalendario(lista[0]) : undefined,
    });
  };
  const notas = meso.notasSemana ?? {};
  const onNota = (texto: string) => {
    const siguientes = { ...notas };
    if (texto) siguientes[String(semana)] = texto; else delete siguientes[String(semana)];
    onUpdateMeso({ notasSemana: Object.keys(siguientes).length > 0 ? siguientes : undefined });
  };

  const tests = useMemo<number[]>(() => meso.semanasTest ?? [], [meso.semanasTest]);
  const pivots = useMemo<number[]>(() => meso.semanasPivot ?? [], [meso.semanasPivot]);
  const onPivot = (semanas: number[], activar: boolean) => {
    const lista = Array.from(new Set<number>(activar ? [...pivots, ...semanas] : pivots.filter(s => !semanas.includes(s)))).sort((a, b) => a - b);
    cambiarMeso({ semanasPivot: lista.length > 0 ? lista : undefined });
  };
  const onTest = (semanas: number[], activar: boolean) => {
    const lista = Array.from(new Set<number>(activar ? [...tests, ...semanas] : tests.filter(s => !semanas.includes(s)))).sort((a, b) => a - b);
    cambiarMeso({ semanasTest: lista.length > 0 ? lista : undefined });
  };
  const eventos = meso.eventosSemana ?? {};
  const onEvento = (s: number, ev: EventoDeSemana | undefined) => {
    const siguientes = { ...eventos };
    if (ev) siguientes[String(s)] = ev; else delete siguientes[String(s)];
    onUpdateMeso({ eventosSemana: Object.keys(siguientes).length > 0 ? siguientes : undefined });
  };

  const { showToast: avisar } = useToast();

  const deshacer = () => {
    const ultimo = pila[pila.length - 1];
    if (!ultimo) return;
    setPila(prev => prev.slice(0, -1));
    if (ultimo.tipo === 'meso') { onUpdateMeso(ultimo.prev); return; }
    const g = gruposBase.find(b => claveGrupo(b) === ultimo.clave);
    if (g) onWriteDay(g, ultimo.prev);
  };

  const totales = useMemo(
    () => Array.from({ length: vueltas + 1 }, (_, s) => seriesDeLaSemana(ejerciciosDelBloque, meso, s)),
    [ejerciciosDelBloque, meso, vueltas],
  );
  // Semana de ciclo en la que está hoy el atleta, para marcarla en la barra.
  const semanaActual = useMemo(() => {
    const hoy = hoyIsoLocal();
    if (!esFechaIso(meso.startDate) || hoy < meso.startDate) return undefined;
    const s = mesocycleWeekNumber(meso.startDate, hoy, cicloDias);
    return s <= vueltas ? s : undefined;
  }, [meso.startDate, cicloDias, vueltas]);

  // Series hechas de verdad en cada semana ya empezada (relleno de la barra).
  const reales = useMemo(() => {
    if (!logs) return undefined;
    const hoy = hoyIsoLocal();
    const delMeso = logs.filter(l => l.mesocycleId === meso.id);
    return Array.from({ length: vueltas + 1 }, (_, s) => {
      if (s === 0 || addDays(meso.startDate, (s - 1) * cicloDias) > hoy) return null;
      return delMeso
        .filter(l => mesocycleWeekNumber(meso.startDate, l.date, cicloDias) === s)
        .reduce((n, l) => n + l.entries.reduce((m, e) => m + e.sets.length, 0), 0);
    });
  }, [logs, meso.id, meso.startDate, vueltas, cicloDias]);

  // Semanas que se salen del volumen útil: por encima de MRV en algún grupo,
  // o por debajo de MEV en un grupo que el bloque sí entrena (salvo descarga,
  // donde bajar es justo lo que se busca). Por SEMANA de 7 días, como los
  // landmarks, aunque el ciclo dure otra cosa.
  const avisosDe = useCallback((ejercicios: EjercicioDelDia[]) => {
    const out: Record<number, AvisoDeSemana[]> = {};
    for (let s = 1; s <= vueltas; s++) {
      const porGrupo = new Map<MuscleGroup, number>();
      for (const { we } of ejercicios) {
        const r = resolverEjercicioDelMeso(we, meso, s);
        const grupo = r.muscleGroup ?? allExercises.find(e => e.id === r.exerciseId)?.muscleGroup;
        if (grupo) porGrupo.set(grupo, (porGrupo.get(grupo) ?? 0) + seriesDe(r));
      }
      const lista: AvisoDeSemana[] = [];
      for (const [grupo, serie] of porGrupo) {
        const lm = landmarks[grupo];
        if (!lm) continue;
        const semanal = Math.round(serie / Math.max(semanasDelCiclo, 1 / 7));
        if (semanal > lm.mrv) lista.push({ tono: 'peligro', texto: `${MUSCLE_LABELS[grupo]}: ${semanal} series, por encima de su máximo recuperable (${lm.mrv})` });
        else if (!descargas.includes(s) && (mesoGroups[grupo]?.series ?? 0) > 0 && semanal < lm.mev) {
          lista.push({ tono: 'aviso', texto: `${MUSCLE_LABELS[grupo]}: ${semanal} series, por debajo del mínimo efectivo (${lm.mev})` });
        }
      }
      if (lista.length > 0) out[s] = lista;
    }
    return out;
  }, [meso, vueltas, allExercises, semanasDelCiclo, descargas, mesoGroups, landmarks]);
  const avisos = useMemo(() => avisosDe(ejerciciosDelBloque), [avisosDe, ejerciciosDelBloque]);

  // «Planificar progresión»: unos pocos ejercicios de todo el bloque, semana a
  // semana en una tabla. Mientras está abierto sustituye a esta pantalla.
  const [planificando, setPlanificando] = useState(false);
  const grupoDe = useCallback(
    (we: WorkoutExercise) => we.muscleGroup ?? allExercises.find(e => e.id === we.exerciseId)?.muscleGroup,
    [allExercises],
  );
  const aceptarPlanificacion = (dias: { clave: string; exercises: WorkoutExercise[] }[], seleccion: string[]) => {
    for (const d of dias) {
      const g = gruposBase.find(b => claveGrupo(b) === d.clave);
      if (!g) continue;
      apuntar({ tipo: 'dia', clave: d.clave, prev: g.exercises });
      onWriteDay(g, d.exercises);
    }
    if (JSON.stringify([...seleccion].sort()) !== JSON.stringify([...(meso.ejerciciosClave ?? [])].sort())) {
      onUpdateMeso({ ejerciciosClave: seleccion });
    }
    setPlanificando(false);
    avisar(dias.length > 0 ? 'Progresión guardada' : 'Sin cambios en la progresión', 'success');
  };

  const semanasMarcadas = useMemo(
    () => new Set(ejerciciosDelBloque.flatMap(({ we }) => semanasConCambios(we))),
    [ejerciciosDelBloque],
  );

  const programado: ElementoProgramado[] = useMemo(() => {
    const out: ElementoProgramado[] = [];
    for (const g of gruposBase) {
      g.exercises.forEach((we, exIdx) => {
        for (const r of we.weeklyProgression ?? []) {
          if (!r.cambios) continue;
          const otras = (we.weeklyProgression ?? []).filter(x => x !== r);
          const sin = resolveExerciseForWeek({ ...we, weeklyProgression: otras }, r.atWeek);
          const con = resolveExerciseForWeek(we, r.atWeek);
          const que = diferencias(sin, con, nombreDe);
          if (que.length === 0) continue;
          out.push({
            semana: r.atWeek, solo: !!r.soloEstaSemana, tipo: 'cambio',
            texto: `${nombreDe(we.exerciseId)} (${g.name}): ${que.join(' · ')}`,
            clave: `${claveGrupo(g)}#${exIdx}`,
          });
        }
      });
    }
    for (const s of descargas) out.push({ semana: s, solo: true, tipo: 'descarga', texto: 'Semana de descarga: la mitad de series en todos los ejercicios' });
    return out.sort((a, b) => a.semana - b.semana);
  }, [gruposBase, descargas, nombreDe]);

  const quitarProgramado = (e: ElementoProgramado) => {
    if (e.tipo === 'descarga') { onDescarga([e.semana], false); return; }
    const [clave, idx] = (e.clave ?? '').split('#');
    const g = gruposBase.find(b => claveGrupo(b) === clave);
    const we = g?.exercises[Number(idx)];
    if (!g || !we) return;
    const reglas = (we.weeklyProgression ?? []).filter(r => !(r.cambios && r.atWeek === e.semana && !!r.soloEstaSemana === e.solo));
    apuntar({ tipo: 'dia', clave, prev: g.exercises });
    guardarEjercicio(g, Number(idx), { weeklyProgression: reglas.length > 0 ? reglas : undefined });
  };

  const [activeIdx, setActiveIdx] = useState(0);
  const [videoModal, setVideoModal] = useState<{ key: string; url: string; name: string } | null>(null);
  /* Cuántas columnas de día caben. Se mide el CONTENEDOR, no la ventana: esta
     pestaña vive dentro del panel del cliente, que ya cambia de ancho por su
     cuenta según la pantalla del coach, así que un `md:` de Tailwind (que mira
     el viewport) prometería dos columnas donde no caben. 380 px es el ancho
     mínimo con el que una tarjeta de ejercicio compactada sigue siendo legible. */
  const [anchoZona, setAnchoZona] = useState(0);
  const zonaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = zonaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setAnchoZona(e.contentRect.width));
    ro.observe(el);
    setAnchoZona(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);
  const columnas = Math.min(3, Math.max(1, Math.floor(anchoZona / 380)));
  const enRejilla = columnas > 1 && groups.length > 1;
  /* Con sitio para la fila entera, cada ejercicio es una línea y los días van
     uno debajo de otro a ancho completo (Dani, 28-09-2026). Por debajo, las
     tarjetas de siempre. */
  const enFilas = anchoZona >= 790;
  const [libraryPickerFor, setLibraryPickerFor] = useState<MesoWorkoutGroup | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const group = groups[Math.min(activeIdx, groups.length - 1)];

  // Saltar al ejercicio que está descuadrando un grupo muscular — click en un
  // chip de `SeriesBalance`. Si el grupo aparece en varios días, empieza a
  // buscar por `preferredDayIdx` (el día que ya se está viendo) y si no está
  // ahí, coge el primer día donde aparezca.
  const exerciseRefs = useRef(new Map<string, HTMLDivElement>());
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const jumpToGroup = useCallback((targetGroup: MuscleGroup, preferredDayIdx?: number) => {
    const orden = preferredDayIdx !== undefined
      ? [preferredDayIdx, ...groups.map((_, i) => i).filter(i => i !== preferredDayIdx)]
      : groups.map((_, i) => i);
    for (const dayIdx of orden) {
      const exIdx = groups[dayIdx].exercises.findIndex(we =>
        (we.muscleGroup ?? allExercises.find(e => e.id === we.exerciseId)?.muscleGroup) === targetGroup);
      if (exIdx === -1) continue;
      const key = `${claveDia(groups[dayIdx], dayIdx)}-${exIdx}`;
      const irYResaltar = () => {
        exerciseRefs.current.get(key)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedKey(key);
        window.setTimeout(() => setHighlightedKey(k => k === key ? null : k), 1600);
      };
      if (dayIdx !== activeIdx) {
        setActiveIdx(dayIdx);
        window.setTimeout(irYResaltar, 420); // espera al scroll horizontal del Pager entre días
      } else {
        irYResaltar();
      }
      return;
    }
  }, [groups, allExercises, activeIdx]);

  // Renombrar un día. Antes el nombre ERA la identidad de la sesión: ordenaba
  // los días y `dayIndexOf` lo parseaba para saber contra qué día de la
  // distribución comparar el balance, así que había que blindar el prefijo
  // «Día N –» para que un renombrado no desordenara el mesociclo. Con
  // `dayIndex` el orden ya no depende del texto, y el nombre es solo un
  // nombre: el coach puede escribir lo que quiera, incluso repetirlo (tres
  // sesiones «Full body» son perfectamente normales).
  const [renamingDay, setRenamingDay] = useState<{ clave: string; value: string } | null>(null);
  const { showToast: showRenameToast } = useToast();

  function handleRenameDay(group: MesoWorkoutGroup, prefijo: string, sufijoNuevo: string) {
    const sufijo = sufijoNuevo.trim();
    if (!sufijo) return;
    const nuevoNombre = `${prefijo}${sufijo}`;
    if (nuevoNombre === group.name) return;
    // Solo se bloquea el nombre repetido en las rutinas viejas, donde el
    // nombre sigue siendo lo único que distingue un día de otro. Con
    // `dayIndex` puesto, repetirlo es legítimo.
    if (group.dayIndex == null && groups.some(g => g !== group && g.name === nuevoNombre)) {
      showRenameToast('Ya hay un día con ese nombre', 'error');
      return;
    }
    onRenameDay(group, nuevoNombre);
  }

  // Un exerciseId repetido en más de un día puede ser intencional (p. ej. un
  // básico que se entrena dos veces por semana), pero el coach quiere verlo
  // de un vistazo en vez de descubrirlo semanas después revisando día a día.
  const duplicateExerciseIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of groups) {
      for (const we of g.exercises) {
        counts.set(we.exerciseId, (counts.get(we.exerciseId) ?? 0) + 1);
      }
    }
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id));
  }, [groups]);

  // Balance de la SEMANA: lo pautado en los días contra el volumen del
  // mesociclo. Es la cuenta que se descuadra sin avisar cuando se cambia un
  // ejercicio, se copia una rutina de biblioteca o se toca el volumen después
  // de haber generado — hasta ahora había que sumarlo a mano día por día.
  const balanceSemana = useMemo(() => balanceDeSeries(
    seriesPorGrupo(groups.flatMap(g => g.exercises), allExercises),
    seriesPlanificadasDelMeso(mesoGroups, semanasDelCiclo),
  ), [groups, allExercises, mesoGroups, semanasDelCiclo]);

  const referenciaCiclo = semanasDelCiclo === 1
    ? 'el volumen del mesociclo'
    : `el volumen del ciclo (${semanasDelCiclo.toLocaleString('es-ES')} semanas)`;

  // A qué día de la distribución corresponde cada tarjeta. El nombre que crea
  // el generador es «Día N – Meso #X»; si viene de una plantilla puede ser
  // cualquier cosa, y entonces vale la posición en la lista.
  const dayIndexOf = (g: MesoWorkoutGroup, idx: number): number => {
    // El día es un dato de la rutina (`dayIndex`). Solo cuando no lo hay
    // —rutinas creadas antes de que existiera, o venidas de plantilla— se
    // recurre a leerlo del nombre, y en último término a la posición.
    if (g.dayIndex != null) return g.dayIndex;
    const m = /d[ií]a\s*(\d+)/i.exec(g.name);
    return m ? parseInt(m[1], 10) - 1 : idx;
  };

  /** Identificador estable de una tarjeta de día, para claves de React y refs. */
  const claveDia = (g: MesoWorkoutGroup, idx: number): string =>
    g.dayIndex != null ? `d${g.dayIndex}` : `n:${g.name}:${idx}`;

  const clearLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const openVideoModal = (videoKey: string, ex: Exercise | undefined) => {
    if (!ex?.videoUrl) return;
    setVideoModal({ key: videoKey, url: ex.videoUrl, name: ex.name });
  };

  /* El panel de un día. Vive en una función porque se pinta desde dos sitios:
     el carrusel (una pestaña por día, en estrecho) y la rejilla de columnas
     (varios días a la vez, en ancho). Duplicar el árbol en las dos ramas
     rompería `exerciseRefs`, que se indexa por día y ejercicio. */
  const panelDelDia = (g: MesoWorkoutGroup, gIdx: number) => (
          <div key={claveDia(g, gIdx)} className="bg-surface border border-hairline rounded-surface overflow-hidden">
            <div className="px-3 py-2 bg-bg border-b border-hairline space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <DayTitle
                  destacado={enFilas}
                  bloqueado={semana > 0}
                  name={g.name}
                  editing={renamingDay?.clave === claveDia(g, gIdx)}
                  value={renamingDay?.clave === claveDia(g, gIdx) ? renamingDay.value : ''}
                  onStartEdit={(_, sufijoActual) => setRenamingDay({ clave: claveDia(g, gIdx), value: sufijoActual })}
                  onChangeValue={v => setRenamingDay({ clave: claveDia(g, gIdx), value: v })}
                  onCommit={prefijo => { void handleRenameDay(g, prefijo, renamingDay?.value ?? ''); setRenamingDay(null); }}
                  onCancel={() => setRenamingDay(null)}
                />
                <span className="font-mono text-caption text-ink-2 tabular-nums">
                  {g.exercises.reduce((s, e) => s + e.sets, 0)} series · {g.exercises.length} ejercicios
                  {duracionEstimadaMin(g.exercises, ahorroPautado(g.exercises)) > 0 && (
                    <span title="Series × (45 s de trabajo + descanso), menos lo que ahorran las series alternas. Sin contar el calentamiento.">
                      {' · ~'}{duracionEstimadaMin(g.exercises, ahorroPautado(g.exercises))} min
                    </span>
                  )}
                  <ResumenCdgDia
                    ejercicios={semana > 0 && gruposBase[gIdx] ? gruposBase[gIdx].exercises.map(we => resolverEjercicioDelMeso(we, meso, semana)) : (gruposBase[gIdx]?.exercises ?? g.exercises)}
                    allExercises={allExercises}
                  />
                </span>
              </div>
              <SeriesBalance
                balance={balanceDeSeries(
                  seriesPorGrupo(g.exercises, allExercises),
                  seriesPlanificadasDelDia(distribution?.days[dayIndexOf(g, gIdx)]),
                )}
                referencia="la distribución del día"
                onGroupClick={g => jumpToGroup(g, gIdx)}
              />
              <AvisoDeAlternas
                ejercicios={g.exercises}
                allExercises={allExercises}
                athleteEmail={meso.athleteId || undefined}
                onEscribir={semana === 0 ? nuevos => {
                  const base = baseDe(g);
                  apuntar({ tipo: 'dia', clave: claveGrupo(base), prev: base.exercises });
                  onWriteDay(base, nuevos);
                } : undefined}
              />
            </div>
            <div className={enFilas ? 'space-y-1.5 pb-2' : 'p-2 space-y-1.5'}>
              {g.exercises.length === 0 ? (
                <p className={`text-label text-ink-3 font-sans py-2 ${enFilas ? 'px-4' : 'px-1'}`}>Sin ejercicios en este día.</p>
              ) : (
                <div className={enFilas ? 'overflow-x-auto' : 'space-y-1.5'}>
                {enFilas && (
                  <div className={`grid ${COLUMNAS_FILA} gap-x-2 items-center px-4 py-2 border-b border-hairline min-w-[784px] font-mono text-caption text-ink-3 uppercase tracking-wider`}>
                    <span />
                    <span className="text-center">#</span>
                    <span>Ejercicio</span>
                    <span className="text-center">Series</span>
                    <span className="text-center">Reps</span>
                    <span className="text-center">Descanso</span>
                    <span className="text-center">RIR</span>
                    <span />
                  </div>
                )}
                {g.exercises.map((we, exIdx) => {
                  const ex = allExercises.find(e => e.id === we.exerciseId);
                  const videoKey = `${claveDia(g, gIdx)}-${exIdx}`;
                  const isDuplicate = duplicateExerciseIds.has(we.exerciseId);
                  const parejaAlterna = parejasPautadas(g.exercises).find(p => p.includes(exIdx));
                  const companeroAlterno = parejaAlterna ? g.exercises[parejaAlterna[0] === exIdx ? parejaAlterna[1] : parejaAlterna[0]] : undefined;
                  const jumpKey = `${claveDia(g, gIdx)}-${exIdx}`;
                  const refFila = (el: HTMLDivElement | null) => { if (el) exerciseRefs.current.set(jumpKey, el); else exerciseRefs.current.delete(jumpKey); };

                  // Reordenar — el orden en que se hacen los ejercicios es una
                  // decisión de programación (básicos primero, aislamiento
                  // después), y hasta ahora la única forma de cambiarlo era
                  // borrar y volver a añadir.
                  const marcas = semana > 0 && gruposBase[gIdx]?.exercises[exIdx] ? origenDeCambios(gruposBase[gIdx].exercises[exIdx], semana) : {};
                  // La entrada de ejercicio nuevo se lee de la BASE: en una
                  // semana concreta `we` ya viene resuelto.
                  const rampa = etiquetaDeRampa(gruposBase[gIdx]?.exercises[exIdx] ?? we);
                  const flechas = semana > 0 ? <span /> : (
                    <div className={`flex flex-col flex-shrink-0 ${enFilas ? 'items-center fila-oculta' : ''}`}>
                      <button
                        type="button"
                        onClick={() => onMoveExercise(g, exIdx, -1)}
                        disabled={exIdx === 0}
                        aria-label="Subir ejercicio"
                        className="text-ink-3 hover:text-accent-ink disabled:opacity-20 disabled:hover:text-ink-3 transition-colors"
                      ><Icon name="keyboard_arrow_up" size="s" /></button>
                      <button
                        type="button"
                        onClick={() => onMoveExercise(g, exIdx, 1)}
                        disabled={exIdx === g.exercises.length - 1}
                        aria-label="Bajar ejercicio"
                        className="text-ink-3 hover:text-accent-ink disabled:opacity-20 disabled:hover:text-ink-3 transition-colors"
                      ><Icon name="keyboard_arrow_down" size="s" /></button>
                    </div>
                  );
                  const numero = (
                    <span className={`font-mono tabular-nums flex-shrink-0 ${enFilas ? 'text-label font-bold text-ink-3 text-center' : 'text-caption text-ink-3 w-4 pt-1'}`}>{exIdx + 1}</span>
                  );
                  const nombre = (
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-label font-sans font-bold ${enFilas ? 'text-pretty' : 'truncate'} ${isDuplicate ? 'text-danger' : 'text-ink'} ${ex?.videoUrl ? 'cursor-pointer select-none' : ''}`}
                        title={ex?.videoUrl ? 'Mantén pulsado o clic derecho para ver el vídeo' : undefined}
                        onContextMenu={e => { if (ex?.videoUrl) { e.preventDefault(); openVideoModal(videoKey, ex); } }}
                        onPointerDown={() => {
                          if (!ex?.videoUrl) return;
                          clearLongPress();
                          longPressTimer.current = window.setTimeout(() => openVideoModal(videoKey, ex), 500);
                        }}
                        onPointerUp={clearLongPress}
                        onPointerLeave={clearLongPress}
                        onPointerCancel={clearLongPress}
                      >
                        {ex?.name || we.exerciseId}
                        {marcas.exerciseId && (
                          <span className="ml-2 align-middle inline-block font-mono text-caption font-bold text-accent-ink border border-accent-line rounded-[6px] px-1">{marcas.exerciseId}</span>
                        )}
                        {!enFilas && we.muscleGroup && <span className="text-caption font-sans text-ink-2 ml-2">{MUSCLE_LABELS[we.muscleGroup]}</span>}
                      </p>
                      {enFilas && (we.muscleGroup || (we.setGroups?.length ?? 0) > 0) && (
                        <p className="font-sans text-caption text-ink-3 mt-0.5">
                          {[
                            we.muscleGroup ? MUSCLE_LABELS[we.muscleGroup] : null,
                            (we.setGroups?.length ?? 0) > 1 ? `${we.sets} series distintas` : null,
                          ].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {companeroAlterno && (
                        <span className="flex items-center gap-1 mt-0.5 font-sans text-caption text-accent-ink">
                          <Icon name="swap_vert" size="s" />
                          Alterna con {(allExercises.find(e => e.id === companeroAlterno.exerciseId)?.name ?? 'otro ejercicio').toLowerCase()}
                        </span>
                      )}
                      {rampa && (
                        <span className="flex items-center gap-1 mt-0.5 font-sans text-caption text-accent-ink">
                          <span title="Ejercicio nuevo para el atleta: las tres primeras semanas va con más repeticiones y desde la cuarta, con el rango que has pautado.">{rampa}</span>
                          <button
                            type="button"
                            onClick={() => quitarRampa(g, exIdx)}
                            title="Quitar la entrada de ejercicio nuevo: irá con su rango desde la semana 1"
                            aria-label={`Quitar la entrada de ejercicio nuevo de ${ex?.name ?? 'este ejercicio'}`}
                            className="text-ink-3 hover:text-danger transition-colors"
                          >
                            <Icon name="close" size="s" />
                          </button>
                        </span>
                      )}
                      {isDuplicate && (
                        <span className="inline-flex items-center gap-1 mt-1 font-mono text-caption font-bold text-danger">
                          <Icon name="warning" size="s" />
                          También programado otro día
                        </span>
                      )}
                    </div>
                  );
                  const oculta = enFilas ? ' fila-oculta' : '';
                  const botones = (
                    <>
                      {ex?.videoUrl && (
                        <button
                          onClick={() => openVideoModal(videoKey, ex)}
                          title="Ver vídeo"
                          className={`flex items-center gap-1 px-2 py-1 rounded-control text-ink-3 hover:text-accent-ink transition-colors${oculta}`}
                        >
                          <Icon name="videocam" size="s" />
                          <span className="font-mono text-caption">Vídeo</span>
                        </button>
                      )}
                      {ex && (
                        <button
                          onClick={() => abrirFicha(ex)}
                          title="Ver la ficha del ejercicio"
                          aria-label={`Ver la ficha de ${ex.name}`}
                          className={`flex items-center gap-1 px-2 py-1 rounded-control text-ink-3 hover:text-accent-ink transition-colors${oculta}`}
                        >
                          <Icon name="query_stats" size="s" />
                          <span className="font-mono text-caption">Ficha</span>
                        </button>
                      )}
                      <button
                        onClick={() => onReplaceExercise(g, exIdx)}
                        title="Cambiar ejercicio"
                        aria-label="Cambiar ejercicio"
                        className={`text-ink-3 hover:text-accent-ink transition-colors${oculta}`}
                      >
                        <Icon name="swap_horiz" size="s" />
                      </button>
                      {semana === 0 && (
                        <button
                          onClick={() => onRemoveExercise(g, exIdx)}
                          title="Quitar ejercicio"
                          aria-label="Quitar ejercicio"
                          className={`text-ink-3 hover:text-danger transition-colors${oculta}`}
                        >
                          <Icon name="close" size="s" />
                        </button>
                      )}
                    </>
                  );

                  if (enFilas) {
                    // Fondo alterno entre ejercicios para seguir la línea de un
                    // vistazo en una lista larga.
                    return (
                      <div
                        key={`${we.exerciseId}-${exIdx}`}
                        ref={refFila}
                        className={`fila-ejercicio min-w-[784px] px-4 py-2.5 transition-shadow ${exIdx % 2 === 0 ? 'bg-inset/40' : ''} ${
                          highlightedKey === jumpKey ? 'ring-2 ring-inset ring-accent' : isDuplicate ? 'ring-1 ring-inset ring-danger/50' : ''}`}
                      >
                        <ExerciseConfigEditor
                          disposicion="fila"
                          we={we}
                          onChange={patch => onUpdateExercise(g, exIdx, patch)}
                          mesoWeeks={semana === 0 ? weeks : undefined}
                          marcas={marcas}
                          ejercicios={semana === 0 ? allExercises : undefined}
                          athleteEmail={meso.athleteId || undefined}
                          alcanceTecnica={alcanceTecnica}
                          inicio={<>{flechas}{numero}{nombre}</>}
                          acciones={botones}
                        />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${we.exerciseId}-${exIdx}`}
                      ref={refFila}
                      className={`bg-raised rounded-surface overflow-hidden transition-shadow ${isDuplicate ? 'border border-danger/50' : ''} ${highlightedKey === jumpKey ? 'ring-2 ring-accent' : ''}`}
                    >
                      <div className="p-2 space-y-1.5">
                        <div className="flex items-start gap-2">
                          {flechas}
                          {numero}
                          {nombre}
                          <div className="flex items-center gap-1 flex-shrink-0">{botones}</div>
                        </div>
                        <ExerciseConfigEditor we={we} onChange={patch => onUpdateExercise(g, exIdx, patch)} mesoWeeks={semana === 0 ? weeks : undefined} alcanceTecnica={alcanceTecnica} ejercicios={semana === 0 ? allExercises : undefined} athleteEmail={meso.athleteId || undefined} />
                      </div>
                    </div>
                  );
                })}
                </div>
              )}
              <div className={enFilas ? 'px-4 pt-1 space-y-1.5' : 'space-y-1.5'}>
              {semana === 0 ? (
              <div className="flex gap-2">
                <button
                  onClick={() => onAddExercise(g)}
                  className="flex-1 flex items-center justify-center gap-2 bg-bg border border-dashed border-hairline rounded-control px-3 py-2 text-title-s font-sans text-ink-2 hover:text-accent-ink hover:border-accent/40 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                >
                  <Icon name="add" size="s" />
                  Añadir ejercicio
                </button>
                {libraryWorkouts.length > 0 && (
                  <button
                    onClick={() => setLibraryPickerFor(g)}
                    title="Copiar los ejercicios de una rutina de la biblioteca a este día"
                    className="flex items-center justify-center gap-2 bg-bg border border-dashed border-hairline rounded-control px-3 py-2 text-title-s font-sans text-ink-2 hover:text-accent-ink hover:border-accent/40 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                  >
                    <Icon name="library_books" size="s" />
                    Usar de biblioteca
                  </button>
                )}
              </div>
              ) : null}
              <p className="font-mono text-caption text-ink-3">
                {semana === 0
                  ? 'Se aplica a todas las semanas de este mesociclo salvo donde hayas programado otra cosa — las sesiones ya completadas no se tocan.'
                  : 'Para añadir, quitar o reordenar ejercicios vuelve a Base. Aquí cambias cómo se hacen desde esta semana.'}
              </p>
              </div>
            </div>
          </div>
  );

  if (planificando) {
    return (
      <PlanificadorProgresion
        dias={gruposBase.map(g => ({ clave: claveGrupo(g), name: g.name, dayIndex: g.dayIndex, workoutIds: g.workoutIds, exercises: g.exercises }))}
        vueltas={vueltas}
        meso={meso}
        cicloDias={cicloDias}
        logs={logs}
        semanaActual={semanaActual}
        nombreDe={nombreDe}
        grupoDe={grupoDe}
        nombreCdgDe={nombreCdgDe}
        landmarks={landmarks}
        onCambiarModo={(zona, modo) => onUpdateMeso({ cdgModoPorZona: { ...(meso.cdgModoPorZona ?? {}), [zona]: modo } })}
        avisosDe={avisosDe}
        onCancelar={() => setPlanificando(false)}
        onAceptar={aceptarPlanificacion}
      />
    );
  }

  return (
    <div className="space-y-4">
      <BarraDeSemanas
        vueltas={vueltas}
        semana={semana}
        actual={semanaActual}
        onSemana={setSemana}
        alcance={alcance}
        onAlcance={setAlcance}
        totales={totales}
        reales={reales}
        semanasConCambio={semanasMarcadas}
        descargas={descargas}
        tests={tests}
        onTest={onTest}
        eventos={eventos}
        onEvento={onEvento}
        onPlanificar={() => setPlanificando(true)}
        onGuardarPlantilla={onGuardarPlantilla}
        revisiones={revisiones}
        avisos={avisos}
        nota={notas[String(semana)] ?? ''}
        onNota={onNota}
        onDescarga={onDescarga}
        pivots={pivots}
        onPivot={onPivot}
        vuelveDeParon={!!meso.vuelveDeParon}
        onVuelveDeParon={activar => cambiarMeso({ vuelveDeParon: activar || undefined })}
        onQuitarCambios={quitarCambios}
        onComparar={() => setComparar({ a: Math.max(1, semana - 1), b: Math.max(2, semana || vueltas) })}
        puedeDeshacer={pila.length > 0}
        onDeshacer={deshacer}
        programado={programado}
        onQuitarProgramado={quitarProgramado}
        descargaSoloCalendario={meso.deloadWeek !== undefined && meso.semanasDescarga === undefined && cicloDias === 7 ? meso.deloadWeek : undefined}
      />

      <Sheet open={comparar !== null} onClose={() => setComparar(null)} title="Comparar semanas">
        {comparar && (() => {
          const opciones = Array.from({ length: vueltas }, (_, i) => ({ value: String(i + 1), label: `Semana ${i + 1}` }));
          const difs = compararSemanas(ejerciciosDelBloque, comparar.a, comparar.b, nombreDe);
          const avisoDescarga = [comparar.a, comparar.b].filter(x => descargas.includes(x));
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Select label="De" value={String(comparar.a)} options={opciones} onChange={v => setComparar({ ...comparar, a: Number(v) })} />
                <Select label="A" value={String(comparar.b)} options={opciones} onChange={v => setComparar({ ...comparar, b: Number(v) })} />
              </div>
              <p className="font-mono text-caption text-ink-2">
                {totales[comparar.a]} → {totales[comparar.b]} series en la semana
                {avisoDescarga.length > 0 && ` · descarga en ${avisoDescarga.map(x => `S${x}`).join(' y ')}`}
              </p>
              {difs.length === 0 ? (
                <p className="font-sans text-label text-ink-3">Los ejercicios son iguales en las dos semanas.</p>
              ) : (
                <ul className="space-y-2">
                  {difs.map((d, i) => (
                    <li key={i} className="bg-raised border border-hairline rounded-control px-3 py-2">
                      <p className="font-sans font-bold text-label text-ink">{d.ejercicio} <span className="font-normal text-ink-3">· {d.dia}</span></p>
                      <p className="font-sans text-label text-ink-2">{d.cambios.join(' · ')}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })()}
      </Sheet>

      <div className="bg-surface border border-hairline rounded-surface px-4 py-3">
        <SeriesBalance balance={balanceSemana} referencia={referenciaCiclo} ocultarSiVacio={false} onGroupClick={jumpToGroup} />
      </div>

      <PanelIndicesCdg
        grupos={gruposBase} meso={meso} semana={semana} allExercises={allExercises}
        objetivos={meso.cdgObjetivosIem}
        onCambiarObjetivo={(zona, valor) => {
          const siguiente = { ...(meso.cdgObjetivosIem ?? {}) };
          if (valor == null) delete siguiente[zona]; else siguiente[zona] = valor;
          onUpdateMeso({ cdgObjetivosIem: siguiente });
        }}
        agujetas={agujetasCdg}
        definicion={clasificarFaseEntreno(meso) === 'definicion'}
        athleteEmail={meso.athleteId || undefined}
        landmarks={landmarks}
        semanasDelCiclo={semanasDelCiclo}
        carga={cargaPanel}
      />

      <div ref={zonaRef} className="space-y-4">
      <BarraObjetivosCdg grupos={gruposBase} meso={meso} semana={semana} allExercises={allExercises} objetivos={meso.cdgObjetivosIem} />
      {/* Carrusel de días — solo el día activo muestra su contenido debajo. Con
          sitio para varias columnas las pestañas sobran: los días ya se ven
          todos. */}
      {!enRejilla && !enFilas && (
        <Tabs
          label="Días del mesociclo"
          value={group?.name ?? ''}
          onChange={id => {
            const i = groups.findIndex(g => g.name === id);
            if (i >= 0) setActiveIdx(i);
          }}
          items={(() => {
            const cortos = nombresCortosDeSesiones(groups.map(g => g.name));
            return groups.map((g, i) => ({ id: g.name, label: cortos[i] } as TabItem));
          })()}
        />
      )}

      {/* Un día a la vez con swipe (Bloque C1) cuando no cabe más, y todos los
          días en columnas cuando el hueco da de sí. La anchura que manda es la
          del CONTENEDOR, no la de la ventana: esta pestaña vive dentro del
          panel del cliente, que a su vez cambia de ancho según la pantalla del
          coach (Dani, 10-09-2026). */}
      {groups.length > 0 && (
        enFilas ? (
          <div className="space-y-5">
            {groups.map((g, gIdx) => panelDelDia(g, gIdx))}
          </div>
        ) : enRejilla ? (
          <div className={`grid gap-3 ${columnas >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {groups.map((g, gIdx) => panelDelDia(g, gIdx))}
          </div>
        ) : (
          <Pager label="Días del mesociclo" value={activeIdx} onChange={setActiveIdx}>
            {groups.map((g, gIdx) => panelDelDia(g, gIdx))}
          </Pager>
        )
      )}
      </div>

      <Sheet
        open={videoModal !== null}
        onClose={() => setVideoModal(null)}
        title={videoModal?.name ?? 'Vídeo del ejercicio'}
      >
        {videoModal && <ExerciseVideoPlayer videoUrl={videoModal.url} />}
      </Sheet>

      {/* Bloque G — elegir una rutina de la biblioteca (WorkoutsScreen) para
          copiar sus ejercicios al día activo. Se copian, no se referencian. */}
      <Sheet
        open={libraryPickerFor !== null}
        onClose={() => setLibraryPickerFor(null)}
        title="Usar rutina de la biblioteca"
      >
        <div className="space-y-2">
          {libraryWorkouts.length === 0 ? (
            <p className="font-sans text-caption text-ink-3">Sin rutinas en la biblioteca todavía — créalas en Biblioteca → Ejercicios → Rutinas.</p>
          ) : (
            libraryWorkouts.map(w => (
              <button
                key={w.id}
                onClick={() => { if (libraryPickerFor) { onUseLibraryWorkout(libraryPickerFor, w); setLibraryPickerFor(null); } }}
                className="w-full flex items-center justify-between gap-3 p-3 bg-raised border border-hairline rounded-surface hover:border-accent/40 transition-[color,background-color,border-color,opacity,transform,box-shadow] text-left"
              >
                <span className="font-sans font-bold text-body-s text-ink">{w.name}</span>
                <span className="font-mono text-caption text-ink-2">{w.exercises.length} ejerc.</span>
              </button>
            ))
          )}
        </div>
      </Sheet>
      {hojasDeFicha}
    </div>
  );
}

// Volume/priority config and cross-mesocycle progression used to be two separate tabs —
// merged here so setting this mesocycle's series/priority per group happens with last
// mesocycle's numbers right there for reference, instead of tabbing back and forth.
function ProgressionView({ editing, mesocycles, onUpdateGroup, onApplySuggestion, landmarks, athleteLevel, athleteEmail, coachId }: {
  editing: Mesocycle;
  mesocycles: Mesocycle[];
  onUpdateGroup: (group: MuscleGroup, field: keyof MuscleGroupConfig, value: number | string) => void;
  onApplySuggestion: (groups: Record<MuscleGroup, MuscleGroupConfig>, mode: 'replace' | 'fillZeros') => void;
  landmarks: Record<MuscleGroup, VolumeLandmark>;
  athleteLevel?: 'principiante' | 'intermedio' | 'avanzado';
  athleteEmail: string;
  coachId: string;
}) {
  const history = [...mesocycles].filter(m => m.id !== editing.id).sort((a, b) => a.number - b.number);
  const columns = [...history, editing]; // current mesocycle always last, editable
  const totals = columns.map(m => MUSCLE_GROUPS.reduce((s, g) => s + m.groups[g].series, 0));
  const currentTotal = MUSCLE_GROUPS.reduce((acc, g) => acc + editing.groups[g].series, 0);
  const [showSuggest, setShowSuggest] = useState(false);
  const avisoEstrellas = avisoDeEstrellasDelMeso(editing);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap gap-2">
          {VOLUME_ZONE_LEGEND.map(l => (
            <div key={l.label} className="flex items-center gap-2 px-3 py-1 rounded-surface border border-hairline" style={{ backgroundColor: l.bg }}>
              <span className="font-sans text-caption font-bold" style={{ color: l.text }}>{l.label}</span>
            </div>
          ))}
        </div>
        <button
          onClick={() => setShowSuggest(true)}
          className="flex items-center gap-2 px-3 py-2 bg-accent/10 border border-accent-line text-accent-ink font-sans text-label font-bold uppercase tracking-wider rounded-control hover:bg-accent/20 active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
        >
          <Icon name="auto_awesome" size="s" />
          Sugerir volumen
        </button>
      </div>
      <p className="font-mono text-caption text-ink-3 -mt-2">Cada barra usa el rango de su propio grupo — pecho y antebrazo no se miden igual.</p>

      <div className="flex flex-wrap gap-3 text-caption font-mono">
        <span className="text-success">▲ Sube</span>
        <span className="text-danger">▼ Baja</span>
        <span className="text-ink-3">= Sin cambio</span>
        <span className="text-ink-2 ml-2">{LEYENDA_DE_PRIORIDADES}</span>
      </div>
      {/* Aviso de estrellas (`avisoDeEstrellas` del motor): cuenta zonas, no
          grupos — los tres deltoides son una. Es informativo y no impide nada
          (Dani, 18-11-2026): con 4 o más en desarrollo, con 2 o más en
          especialización. */}
      {avisoEstrellas && (
        <div className="flex items-start gap-2 px-3 py-2 bg-warning/10 border border-warning/30 rounded-surface">
          <Icon name="warning" size="s" className="text-warning flex-shrink-0 mt-px" />
          <p className="font-sans text-caption text-warning leading-relaxed">{avisoEstrellas.texto}</p>
        </div>
      )}

      {showSuggest && (
        <VolumeSuggestionSheet
          editing={editing}
          mesocycles={mesocycles}
          landmarks={landmarks}
          athleteLevel={athleteLevel}
          athleteEmail={athleteEmail}
          coachId={coachId}
          onClose={() => setShowSuggest(false)}
          onApply={(groups, mode) => { onApplySuggestion(groups, mode); setShowSuggest(false); }}
        />
      )}

      {/* Por debajo de sm la tabla es legítimamente ancha pero inusable: una
          tarjeta por grupo muscular en su lugar, con el meso actual editable
          y el historial como texto compacto. Mismos datos, otra presentación. */}
      <div className="sm:hidden space-y-2">
        {MUSCLE_GROUPS.map(group => {
          const cfg = editing.groups[group];
          const landmark = landmarks[group];
          const histText = history
            .map(m => `Meso #${m.number}: ${m.groups[group].series}`)
            .join(' · ');
          const lastHistorical = history.length > 0 ? history[history.length - 1].groups[group] : null;
          const delta = lastHistorical !== null ? cfg.series - lastHistorical.series : null;
          // Barra de zona MEV/Productivo/MAV/MRV — el rango 0-ZONE_MAX y las
          // marcas MAV/MRV son los de la tabla de landmarks DE ESTE GRUPO, no
          // un umbral fijo igual para los 17 (ver utils/volumeZones.ts).
          const ZONE_MAX = Math.max(1, landmark.mrv);
          const fillPct = Math.min(100, (cfg.series / ZONE_MAX) * 100);
          const mavPct  = (landmark.mavMin / ZONE_MAX) * 100;
          // La marca «MRV» va en el MRV de verdad. Estaba pintada en `mavMax`
          // (el techo del MAV), varias series antes del máximo recuperable
          // que decía señalar. Como la barra va de 0 al MRV, cae en su final:
          // el `min` la deja dentro de la pista en vez de un píxel fuera.
          const mrvPct  = (landmark.mrv / ZONE_MAX) * 100;
          return (
            <div key={group} className="bg-surface border border-hairline rounded-surface p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-sans text-label text-ink font-bold">{MUSCLE_LABELS[group]}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-caption uppercase tracking-wider" style={{ color: heatmapText(cfg.series, landmark) }}>
                    {zoneLabel(cfg.series, landmark)}
                  </span>
                  {delta !== null && <Delta delta={delta} showEqual />}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Stepper value={cfg.series} max={esIgnorado(cfg) ? 0 : 25} onChange={v => onUpdateGroup(group, 'series', v)} landmark={landmark} />
                <PrioritySelector value={cfg.priority} onChange={v => onUpdateGroup(group, 'priority', v)} />
              </div>
              <div className="relative h-1 rounded-full bg-track">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-(--duration-bar)"
                  style={{ width: `${fillPct}%`, backgroundColor: heatmapText(cfg.series, landmark) }}
                />
                <div className="absolute -top-0.5 -bottom-0.5 w-px bg-ink-3" style={{ left: `${mavPct}%` }} title="MAV" />
                <div className="absolute -top-0.5 -bottom-0.5 w-px bg-danger/70" style={{ left: `min(${mrvPct}%, calc(100% - 1px))` }} title="MRV" />
              </div>
              {histText && (
                <p className="font-mono text-caption text-ink-3">{histText}</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="hidden sm:block overflow-x-auto rounded-surface border border-hairline">
        <table className="w-full border-collapse text-body-s" style={{ minWidth: `${130 + columns.length * 140}px` }}>
          <thead>
            <tr className="bg-bg">
              <th className="sticky left-0 z-[var(--z-sticky)] bg-bg text-left px-4 py-3 font-mono text-caption text-ink-2 uppercase tracking-wider border-b border-r border-hairline w-[130px]">
                Grupo muscular
              </th>
              {columns.map(m => {
                const isCurrent = m.id === editing.id;
                return (
                  <th key={m.id} className={`px-3 py-3 border-b border-r border-hairline last:border-r-0 text-center align-bottom ${isCurrent ? 'bg-accent/5' : ''}`}>
                    <span className="font-sans text-caption text-accent-ink uppercase tracking-wider block">
                      {isCurrent ? `Meso #${m.number} (actual)` : `Meso #${m.number}`}
                    </span>
                    <span className="font-mono text-caption text-ink-2 block ">{m.startDate}</span>
                    <span className="font-mono text-caption text-ink-3 block">{m.daysPerWeek} ses. · {m.weeks} sem</span>
                    {m.objective && (
                      <span className="block mt-1 text-caption text-ink-2 font-sans font-medium max-w-[120px] mx-auto leading-tight"
                        style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                      >{m.objective}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {MUSCLE_GROUPS.map((group, rowIdx) => {
              const landmark = landmarks[group];
              return (
              <tr key={group} className={rowIdx % 2 === 0 ? 'bg-bg' : 'bg-bg'}>
                <td className={`sticky left-0 z-[var(--z-sticky)] px-4 py-3 border-r border-hairline font-sans text-label text-ink-2 whitespace-nowrap ${rowIdx % 2 === 0 ? 'bg-bg' : 'bg-bg'}`}>
                  {MUSCLE_LABELS[group]}
                </td>
                {columns.map((m, mIdx) => {
                  const isCurrent = m.id === editing.id;
                  const cfg  = m.groups[group];
                  const prev = mIdx > 0 ? columns[mIdx - 1].groups[group] : null;
                  const delta = prev !== null ? cfg.series - prev.series : null;
                  const zeroToZero = prev !== null && prev.series === 0 && cfg.series === 0;

                  if (isCurrent) {
                    const ZONE_MAX = Math.max(1, landmark.mrv);
                    const fillPct = Math.min(100, (cfg.series / ZONE_MAX) * 100);
                    return (
                      <td key={m.id} className="px-3 py-2 border-r border-hairline last:border-r-0 bg-accent/5"
                        style={{ backgroundColor: cfg.series > 0 ? heatmapBg(cfg.series, landmark) : undefined }}
                      >
                        <div className="flex flex-col items-center gap-2">
                          <Stepper value={cfg.series} max={esIgnorado(cfg) ? 0 : 25} onChange={v => onUpdateGroup(group, 'series', v)} landmark={landmark} />
                          <PrioritySelector value={cfg.priority} onChange={v => onUpdateGroup(group, 'priority', v)} />
                          {!zeroToZero && <Delta delta={delta} showEqual />}
                          <div className="relative h-1 w-full rounded-full bg-track">
                            <div
                              className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-(--duration-bar)"
                              style={{ width: `${fillPct}%`, backgroundColor: heatmapText(cfg.series, landmark) }}
                            />
                            <div className="absolute -top-0.5 -bottom-0.5 w-px bg-ink-3" style={{ left: `${(landmark.mavMin / ZONE_MAX) * 100}%` }} title="MAV" />
                            {/* En el MRV del grupo, no en `mavMax`: ver la tarjeta de móvil de arriba. */}
                            <div className="absolute -top-0.5 -bottom-0.5 w-px bg-danger/70" style={{ left: `min(${(landmark.mrv / ZONE_MAX) * 100}%, calc(100% - 1px))` }} title="MRV" />
                          </div>
                        </div>
                      </td>
                    );
                  }

                  return (
                    <td key={m.id} className="px-3 py-3 border-r border-hairline last:border-r-0 text-center"
                      style={{ backgroundColor: cfg.series > 0 ? heatmapBg(cfg.series, landmark) : undefined }}
                    >
                      {cfg.series === 0 ? (
                        <span className="font-mono text-caption text-ink-3">—</span>
                      ) : (
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          <span className="font-mono text-label font-bold tabular-nums" style={{ color: heatmapText(cfg.series, landmark) }}>
                            {cfg.series}
                          </span>
                          <span className="text-caption">{PRIORITY_ICON[cfg.priority]}</span>
                          {!zeroToZero && <Delta delta={delta} showEqual />}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td colSpan={columns.length + 1} className="h-px bg-hairline p-0" /></tr>
            <tr className="bg-bg">
              <td className="sticky left-0 z-[var(--z-sticky)] bg-bg px-4 py-3 border-r border-t border-hairline font-mono text-caption text-ink-2 uppercase tracking-wider whitespace-nowrap">Total series</td>
              {columns.map((m, mIdx) => {
                const total = totals[mIdx];
                const delta = mIdx > 0 ? total - totals[mIdx - 1] : null;
                const isCurrent = m.id === editing.id;
                return (
                  <td key={m.id} className={`px-3 py-3 border-r border-t border-hairline last:border-r-0 text-center ${isCurrent ? 'bg-accent/5' : ''}`}>
                    <div className="flex items-center justify-center">
                      <span className="font-mono text-body-s font-bold text-ink tabular-nums">{total}</span>
                      <Delta delta={delta} showEqual />
                    </div>
                  </td>
                );
              })}
            </tr>
            <tr className="bg-bg">
              <td className="sticky left-0 z-[var(--z-sticky)] bg-bg px-4 py-3 border-r border-t border-hairline font-mono text-caption text-ink-2 uppercase tracking-wider whitespace-nowrap">Sesiones / ciclo</td>
              {columns.map((m, mIdx) => {
                const delta = mIdx > 0 ? m.daysPerWeek - columns[mIdx - 1].daysPerWeek : null;
                return (
                  <td key={m.id} className="px-3 py-3 border-r border-t border-hairline last:border-r-0 text-center">
                    <div className="flex items-center justify-center">
                      <span className="font-mono text-label font-bold text-ink-2">{m.daysPerWeek} ses.</span>
                      <Delta delta={delta} />
                    </div>
                  </td>
                );
              })}
            </tr>
            <tr className="bg-bg">
              <td className="sticky left-0 z-[var(--z-sticky)] bg-bg px-4 py-3 border-r border-t border-hairline font-mono text-caption text-ink-2 uppercase tracking-wider whitespace-nowrap">Semanas</td>
              {columns.map((m, mIdx) => {
                const delta = mIdx > 0 ? m.weeks - columns[mIdx - 1].weeks : null;
                return (
                  <td key={m.id} className="px-3 py-3 border-r border-t border-hairline last:border-r-0 text-center">
                    <div className="flex items-center justify-center">
                      <span className="font-mono text-label font-bold text-ink-2">{m.weeks} sem</span>
                      <Delta delta={delta} />
                    </div>
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="bg-surface border border-hairline rounded-surface px-5 py-4 flex items-end justify-between gap-4 flex-wrap">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-caption text-ink-2 uppercase tracking-[.1em]">Series semanales totales</span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono font-semibold text-hero text-ink tabular-nums">{currentTotal}</span>
            {history.length > 0 && (
              <Delta delta={currentTotal - totals[totals.length - 2]} showEqual />
            )}
          </div>
        </div>
      </div>

      <p className="font-mono text-caption text-ink-3">
        {history.length > 0 ? `${columns.length} mesociclos · ` : ''}La columna «actual» es editable — el resto es historial de solo lectura.
      </p>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

type SaveState  = 'idle' | 'pending' | 'saving' | 'saved' | 'error';
type EditorTab  = 'distribution' | 'exercises' | 'progression' | 'draft' | 'cierre' | 'seguimiento';

// One row per distinct day pattern (name) generated for this mesocycle — every week
// repeats the same exercises per day (see handleAssign), so grouping by name collapses
// e.g. an 8-week × 4-day meso from 32 near-identical Workout docs down to 4 real cards.
interface MesoWorkoutGroup {
  name: string;
  /** Sesión del microciclo a la que corresponde. `undefined` en rutinas antiguas. */
  dayIndex?: number;
  workoutIds: string[];
  exercises: WorkoutExercise[];
}

/**
 * Agrupa por DÍA DEL CICLO, no por nombre.
 *
 * Antes la clave era el nombre, y eso rompía por los dos lados: dos sesiones
 * con el mismo nombre —un full body de tres días son tres «Full body»— se
 * fundían en una sola tarjeta, y el orden salía de un `localeCompare` del
 * texto, así que «Pierna» se pintaba antes que «Torso» aunque el torso fuera
 * la sesión 1. Con `dayIndex` el orden es el del ciclo y punto.
 *
 * Las rutinas creadas antes de que existiera `dayIndex` siguen agrupándose
 * por nombre y se ordenan detrás: no se puede inventar su día, pero tampoco
 * hay que dejarlas fuera.
 */
function groupMesoWorkouts(workouts: Workout[], mesocycleId: string): MesoWorkoutGroup[] {
  const porClave = new Map<string, MesoWorkoutGroup>();
  for (const w of workouts) {
    if (w.mesocycleId !== mesocycleId) continue;
    const clave = w.dayIndex != null ? `d${w.dayIndex}` : `n:${w.name}`;
    let group = porClave.get(clave);
    if (!group) {
      group = { name: w.name, dayIndex: w.dayIndex, workoutIds: [], exercises: w.exercises };
      porClave.set(clave, group);
    }
    group.workoutIds.push(w.id);
  }
  return Array.from(porClave.values()).sort((a, b) => {
    if (a.dayIndex != null && b.dayIndex != null) return a.dayIndex - b.dayIndex;
    if (a.dayIndex != null) return -1;
    if (b.dayIndex != null) return 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });
}

interface MesocycleManagerProps {
  key?: React.Key;
  coachId: string;
  athleteEmail?: string;      // when set: skip the athlete selector
  athleteEquipment?: string[]; // from onboarding; used to rank exercises in generator
  athleteLevel?: 'principiante' | 'intermedio' | 'avanzado'; // from onboarding; punto de partida del sugeridor de volumen
  /** Del alta: ejercicios que ha dicho que no quiere hacer. El generador no los elige. */
  athleteHatedExercises?: string[];
  /** Del alta, texto libre: lesiones. El generador evita lo que se nombre ahí. */
  athleteInjuries?: string;
  /** El alta entera, solo para enseñar sus respuestas en un desplegable (RespuestasDelAlta). */
  athleteOnboarding?: OnboardingData | null;
  athleteName?: string;       // solo para el borrador de texto del cierre de mesociclo
  // Logs y asignaciones del atleta, si quien monta esta pantalla YA los tiene
  // cargados (ClientHub los pasa por props a todo el panel). Se aceptan para no
  // repetir dos lecturas de Firestore que ya están en memoria; si no vienen, la
  // pestaña «Cierre» las pide por su cuenta al abrirse, nunca antes.
  athleteLogs?: WorkoutLog[];
  athleteAssignments?: WorkoutAssignment[];
  /**
   * MODO PLANTILLA (Biblioteca › Plantillas, 16-10): edita una etapa de
   * plantilla con este mismo editor, sin atleta. Nada se asigna ni se guarda
   * como mesociclo: cada cambio llega a `onGuardar`, las rutinas viven en
   * `meso.days` y lo que solo tiene sentido con un atleta (lista de bloques,
   * fechas, draft con su material, cierre, asignar) no se enseña.
   */
  plantilla?: { meso: Mesocycle; onGuardar: (meso: Mesocycle) => void };
}

export default function MesocycleManager({
  coachId, athleteEmail, athleteEquipment = [], athleteLevel, athleteName,
  athleteHatedExercises = [], athleteInjuries = '', athleteOnboarding,
  athleteLogs, athleteAssignments, plantilla,
}: MesocycleManagerProps) {
  const modoPlantilla = !!plantilla;
  const { showToast } = useToast();
  const { confirm, ConfirmDialog } = useConfirm();
  const queryClient = useQueryClient();
  const [selectedEmail, setSelectedEmail] = useState(athleteEmail ?? '');
  const [creating, setCreating]           = useState(false);

  const [editing, setEditing]             = useState<Mesocycle | null>(plantilla?.meso ?? null);
  const [editorTab, setEditorTab]         = useState<EditorTab>('progression');
  const [saveState, setSaveState]         = useState<SaveState>('idle');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Template picker state
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [templates, setTemplates]                   = useState<MesocycleTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates]     = useState(false);
  const [applyingTemplate, setApplyingTemplate]     = useState(false);
  // «Guardar como plantilla»: null = diálogo cerrado; si no, el nombre que se escribe.
  const [nombrePlantilla, setNombrePlantilla]       = useState<string | null>(null);
  const [guardandoPlantilla, setGuardandoPlantilla] = useState(false);

  // T11.a: un único picker para las dos pantallas que cambian un ejercicio —
  // la vista previa del generador y "Ejercicios programados" (mesociclo ya
  // asignado). `exIdx: null` significa "añadir", un número significa
  // "cambiar ese índice".
  const [exercisePicker, setExercisePicker] = useState<
    | { context: 'preview'; dayIdx: number; exIdx: number | null; group?: MuscleGroup }
    | { context: 'programado'; group: MesoWorkoutGroup; exIdx: number | null; muscleGroup?: MuscleGroup; semana?: { semana: number; solo: boolean; semanas?: number[] } }
    | null
  >(null);

  // Generator state
  const [genPhase, setGenPhase]           = useState<GeneratorPhase>('idle');
  const [previewDays, setPreviewDays]     = useState<PreviewDay[]>([]);
  const [athleteUid, setAthleteUid]       = useState<string | null>(null);
  const [assignProgress, setAssignProgress] = useState({ done: 0, total: 0 });
  const [genError, setGenError]           = useState('');
  // Estado del botón «Asignar al atleta» de la pestaña Ejercicios. Aparte del
  // `genPhase` del generador a propósito: son dos operaciones distintas y
  // compartir estado hacía que asignar desde Ejercicios repintara la vista
  // previa de Distribución.
  const [volcado, setVolcado] = useState<{ estado: 'idle' | 'trabajando' | 'hecho' | 'error'; mensaje: string }>({ estado: 'idle', mensaje: '' });
  // Estado de la reescritura automática de fechas al tocar el calendario del
  // ciclo (aparte de `volcado`: aquel es el botón manual de la pestaña Ejercicios).
  const [calAtleta, setCalAtleta] = useState<{ estado: 'idle' | 'trabajando' | 'hecho' | 'aviso' | 'error'; mensaje: string }>({ estado: 'idle', mensaje: '' });
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Only load the full athlete list in standalone mode (no athleteEmail prop)
  const { data: allProfiles = [] } = useQuery({
    queryKey: ['userProfiles'],
    queryFn: getAllUserProfilesOrThrow,
    enabled: !athleteEmail,
  });
  const athletes = useMemo(() => atletasActivos(allProfiles), [allProfiles]);

  const mesocyclesQueryKey = ['mesocycles', selectedEmail] as const;
  const { data: mesocyclesRaw, isPending: mesoQueryPending } = useQuery({
    queryKey: mesocyclesQueryKey,
    queryFn: () => getMesocycles(selectedEmail),
    enabled: !!selectedEmail,
  });
  const mesocycles = useMemo(
    () => [...(mesocyclesRaw ?? [])].sort((a, b) => a.number - b.number),
    [mesocyclesRaw]
  );
  const loadingMeso = !!selectedEmail && mesoQueryPending;

  // Tabla de landmarks de volumen (MV/MEV/MAV/MRV por grupo) — misma queryKey
  // que en AiChatPanel.tsx para compartir caché: si Dani la edita en el panel
  // del asistente, esta vista se entera sin recargar.
  const { data: volumeLandmarks = VOLUME_LANDMARKS_DEFAULT } = useQuery({
    queryKey: ['coachVolumeLandmarks'],
    queryFn: getVolumeLandmarks,
  });

  // Exercise names for "Ejercicios programados" are needed as soon as that tab is opened,
  // independent of the generator flow (which only loads them once it actually runs).
  const { data: allExercises = [] } = useQuery({
    queryKey: ['exercises'],
    queryFn: getExercises,
  });

  // Workouts actually generated for the mesocycle currently being edited — the "Ejercicios
  // programados" tab reads from here so the meso block and the exercise config it produced
  // aren't two disconnected screens. Shared ['workouts'] cache key with the rest of the app
  // (e.g. HomeScreen) — filtered client-side by mesocycleId, same as the original fetch.
  const { data: allWorkouts = [], isPending: loadingMesoWorkouts } = useQuery({
    queryKey: ['workouts'],
    queryFn: getWorkouts,
  });
  // Distribución: por días (tarjetas) o semana (grupo × día), 29-10.
  const [vistaDistribucion, setVistaDistribucion] = useState<'dias' | 'semana'>(() => {
    try { return localStorage.getItem('enforma_vista_distribucion') === 'semana' ? 'semana' : 'dias'; } catch { return 'dias'; }
  });
  const cambiarVistaDistribucion = (v: string) => {
    setVistaDistribucion(v === 'semana' ? 'semana' : 'dias');
    try { localStorage.setItem('enforma_vista_distribucion', v); } catch { /* sin almacenamiento */ }
  };
  // IEM estimado por serie de cada grupo, sacado de las rutinas del coach (ver
  // utils/cdg/iemEstimado). Sin catálogo CDG, null y la Distribución no lo enseña.
  const { motor: motorCdg } = useMotorCdg();
  const iemPorSerie = useMemo(() => {
    if (!motorCdg || allWorkouts.length === 0) return null;
    const porId = new Map(allExercises.map(e => [e.id, e]));
    return iemPorSerieDeGrupo({
      motor: motorCdg,
      nombreCdgDe: id => porId.get(id)?.cdgNombre,
      grupoDe: id => porId.get(id)?.muscleGroup,
      rutinas: allWorkouts,
    });
  }, [motorCdg, allWorkouts, allExercises]);
  const mesoWorkouts = useMemo(
    () => editing?.id ? allWorkouts.filter(w => w.mesocycleId === editing.id) : [],
    [allWorkouts, editing?.id]
  );
  // Red de seguridad: `getWorkouts` sale de la copia local del dispositivo
  // mientras el sello `catalogos/workouts` no cambie (db/catalogoVersionado).
  // Si esa copia se quedó sin las rutinas de este bloque —las creó otro
  // dispositivo o el puente del asistente con el Admin SDK—, la pestaña
  // Ejercicios salía vacía aunque el atleta sí las tuviera (08-12-2026). Un
  // bloque real sin sesiones en la copia se pregunta a Firestore por su
  // `mesocycleId` (una consulta pequeña) y lo que llegue se añade a la caché
  // compartida ['workouts'], de la que tiran también las ediciones optimistas.
  const faltanSesiones = !modoPlantilla && !!editing?.id && !loadingMesoWorkouts && mesoWorkouts.length === 0;
  const { data: sesionesDelServidor } = useQuery({
    queryKey: ['workoutsDelMeso', editing?.id],
    queryFn: () => getWorkoutsByMesocycleIdStrict(editing!.id),
    enabled: faltanSesiones,
  });
  useEffect(() => {
    if (!sesionesDelServidor?.length) return;
    const ids = new Set(allWorkouts.map(w => w.id));
    const nuevas = sesionesDelServidor.filter(w => !ids.has(w.id));
    if (nuevas.length === 0) return;
    queryClient.setQueryData<Workout[]>(['workouts'], prev => [...(prev ?? []), ...nuevas]);
  }, [sesionesDelServidor, allWorkouts, queryClient]);
  // Antes se llamaba en línea dentro del JSX («groups={groupMesoWorkouts(...)}»,
  // más abajo) — un array de objetos NUEVOS en cada render de esta pantalla,
  // aunque nada de `mesoWorkouts` hubiera cambiado. `MesoExercisesTabs` tiene
  // varios useMemo que dependen de `groups`; sin esto, todos ellos (y
  // cualquier React.memo de las tarjetas que dependa de esta lista) se
  // recalculaban en cada tecla de CUALQUIER campo de la pantalla, no solo los
  // que tocan ejercicios.
  // En una plantilla las sesiones son `editing.days` (no hay Workouts): se
  // presentan con la misma forma, con ids ficticios `tpl:<día>` que las
  // escrituras de abajo reconocen.
  const diasDePlantilla = modoPlantilla ? editing?.days : undefined;
  const mesoGroupsForTabs = useMemo(
    () => (modoPlantilla
      ? (diasDePlantilla ?? []).map((d, i) => ({ name: d.name, dayIndex: i, workoutIds: [`tpl:${i}`], exercises: d.exercises }))
      : groupMesoWorkouts(mesoWorkouts, editing?.id ?? '')),
    [modoPlantilla, diasDePlantilla, mesoWorkouts, editing?.id]
  );

  // Datos del CIERRE. Solo se piden si esta pantalla no los recibió por props y
  // el coach abre la pestaña — el cierre es lo último que se mira de un bloque,
  // no hay motivo para pagar dos queries cada vez que se entra a programar.
  // Mismas queryKeys que ClientHub/MesocycleDashboard: si ya están en caché,
  // esto no lee nada de Firestore.
  // «Mis repartos»: solo se piden al abrir Distribución.
  const { data: repartosGuardados = [] } = useQuery({
    queryKey: ['repartosGuardados', coachId],
    queryFn: () => getRepartosGuardados(coachId),
    enabled: editorTab === 'distribution',
  });

  const necesitaLogs = (editorTab === 'cierre' || editorTab === 'exercises' || editorTab === 'draft' || editorTab === 'seguimiento') && !athleteLogs && !!selectedEmail;
  const { data: logsQuery = [], isPending: logsPending } = useQuery({
    queryKey: ['workoutLogs', selectedEmail],
    queryFn: () => getWorkoutLogs(selectedEmail),
    enabled: necesitaLogs,
  });
  const mesoIds = useMemo(() => mesocycles.map(m => m.id), [mesocycles]);

  // Cuestionarios del atleta, para marcar en la barra de semanas cuándo le
  // toca cada revisión puntual. Mismas claves que ClientHub (caché compartida).
  const { data: qAsignaciones = [] } = useQuery({
    queryKey: ['assignmentsForAthlete', selectedEmail],
    queryFn: () => getAssignmentsForAthlete(selectedEmail),
    enabled: editorTab === 'exercises' && !!selectedEmail,
  });
  const { data: qPlantillas = [] } = useQuery({
    queryKey: ['questionnairesByCoach', coachId],
    queryFn: () => getQuestionnairesByCoach(coachId),
    enabled: editorTab === 'exercises' && !!coachId,
  });
  const revisionesDelMeso = useMemo(() => {
    if (!editing) return undefined;
    const ciclo = cicloDiasDeMeso(editing);
    return revisionesPorSemana(
      qAsignaciones,
      id => qPlantillas.find(q => q.id === id)?.title ?? 'Cuestionario',
      editing, ciclo, vueltasDelCiclo(editing.weeks, ciclo),
    );
  }, [qAsignaciones, qPlantillas, editing]);
  const necesitaAsignaciones = editorTab === 'cierre' && !athleteAssignments && mesoIds.length > 0;
  const { data: asignacionesQuery = [], isPending: asignacionesPending } = useQuery({
    queryKey: ['workoutAssignmentsByMesocycleIds', mesoIds],
    queryFn: () => getWorkoutAssignmentsByMesocycleIds(mesoIds),
    enabled: necesitaAsignaciones,
  });
  const cierreLogs = athleteLogs ?? logsQuery;

  /* Norma de ejercicio nuevo (17-11-2026): todo lo que escribe rutinas en esta
     pantalla —asignar lo generado, aplicar una plantilla, añadir o cambiar un
     ejercicio— pasa cada ejercicio por `conRampaSiEsNuevo` con los registros
     del atleta y el inicio del bloque. Los registros salen de la caché de
     siempre (`workoutLogs`, la misma clave que ClientHub, el generador y el
     cierre): si ya están, no se lee nada. `null` si no se han podido leer o
     si esto es una plantilla (sin atleta no hay «nuevo»): entonces no se pone
     ninguna entrada, que es distinto de «no tiene registros». Tampoco en un
     bloque que ya pasó de su semana 3 (`entradaYaPasada`): ahí las reglas de
     la entrada no cambiarían nada y la marca de la fila mentiría. */
  const registrosDelAtleta = async (): Promise<WorkoutLog[] | null> => {
    if (modoPlantilla || !selectedEmail) return null;
    return queryClient.ensureQueryData({
      queryKey: ['workoutLogs', selectedEmail],
      queryFn: () => getWorkoutLogs(selectedEmail),
    }).catch(() => null);
  };
  const datosDeRampa = (registros: readonly RegistroParaRampa[] | null, meso: Mesocycle | null) => {
    const porId = new Map(allExercises.map(e => [e.id, e]));
    const aTiempo = !!meso && !entradaYaPasada(meso.startDate, cicloDiasDeMeso(meso), hoyIsoLocal());
    return { registros: aTiempo ? registros : null, inicio: meso?.startDate ?? '', ejercicio: (id: string) => porId.get(id) };
  };

  // Máquinas que el atleta marcó en el alta: el Draft las enseña por grupo para
  // relacionarlas con los ejercicios. Solo se piden al abrir esa pestaña.
  const { data: maquinasDelAtleta } = useQuery({
    queryKey: ['maquinasDisponibles', selectedEmail],
    queryFn: () => getMaquinasDisponibles(selectedEmail),
    enabled: editorTab === 'draft' && !!selectedEmail,
    staleTime: 5 * 60_000,
  });
  const cierreAsignaciones = athleteAssignments ?? asignacionesQuery;

  // TODAS las sesiones del atleta, también las de bloques borrados: es lo que
  // decide qué ve en su app (`utils/bloqueDelAtleta`). ClientHub ya las trae;
  // en la pantalla suelta de Macrociclo se piden aquí.
  const { data: asignacionesSueltas = [] } = useQuery({
    queryKey: ['workoutAssignmentsCoachEditor', selectedEmail],
    queryFn: async () => {
      const perfil = await getUserProfileByEmail(selectedEmail);
      return perfil ? getWorkoutAssignmentsForAthlete({ uid: perfil.userId, email: selectedEmail }) : [];
    },
    enabled: !athleteAssignments && !!selectedEmail && !modoPlantilla,
  });
  const asignacionesDelAtleta = athleteAssignments ?? asignacionesSueltas;
  const hoy = hoyIsoLocal();
  const invalidarAsignaciones = async () => {
    await Promise.all(['workoutAssignments', 'workoutAssignmentsForAthlete', 'workoutAssignmentsByMesocycleIds', 'workoutAssignmentsCoachEditor']
      .map(k => queryClient.invalidateQueries({ queryKey: [k] })));
  };
  const cierreCargando = (necesitaLogs && logsPending) || (necesitaAsignaciones && asignacionesPending);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep in sync when parent changes the bound email
  useEffect(() => {
    if (athleteEmail) setSelectedEmail(athleteEmail);
  }, [athleteEmail]);

  // Selecting a different athlete resets the editor — the mesocycle list itself now
  // comes from the ['mesocycles', selectedEmail] query above.
  useEffect(() => {
    if (modoPlantilla) return;
    setEditing(null);
    setGenPhase('idle');
  }, [selectedEmail, modoPlantilla]);

  const onGuardarPlantilla = plantilla?.onGuardar;
  const scheduleAutoSave = useCallback((updated: Mesocycle) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState('pending');
    if (onGuardarPlantilla) {
      // En una plantilla «guardar» es devolverle la etapa a la biblioteca, que
      // la escribe al pulsar «Guardar plantilla».
      saveTimer.current = setTimeout(() => { onGuardarPlantilla(updated); setSaveState('idle'); }, 300);
      return;
    }
    saveTimer.current = setTimeout(async () => {
      setSaveState('saving');
      try {
        const { id, ...rest } = updated;
        await updateMesocycle(id, rest);
        queryClient.setQueryData<Mesocycle[]>(['mesocycles', selectedEmail], prev =>
          prev?.map(m => m.id === id ? updated : m));
        setSaveState('saved');
        setTimeout(() => setSaveState('idle'), 2000);
      } catch {
        setSaveState('error');
      }
    }, 800);
  }, [queryClient, selectedEmail, onGuardarPlantilla]);

  /* Bloque de plantilla a medio hacer: trae los ejercicios (`days`) pero no sus
     rutinas, o no su distribución. Pasaba con todo lo aplicado antes del 09-11
     y con las plantillas guardadas sin distribución: Distribución pedía
     «Distribución automática» y Ejercicios «Ir a Distribución», con una
     plantilla que ya estaba terminada. Al abrirlo se completa solo, desde sus
     ejercicios: las rutinas nacen sin asignar al calendario, y la distribución
     es la de esos ejercicios (si las rutinas faltaban, la que hubiera salía
     del volumen y no casaba con ellos). Una vez por bloque y sesión. */
  const completados = useRef(new Set<string>());
  useEffect(() => {
    if (modoPlantilla || !editing || loadingMesoWorkouts || !coachId) return;
    const meso = editing;
    if (completados.current.has(meso.id) || !meso.days?.some(d => d.exercises.length > 0)) return;
    const faltanRutinas = mesoWorkouts.length === 0;
    if (!faltanRutinas && meso.distribution) return;
    completados.current.add(meso.id);
    const grupoDe = (id: string) => allExercises.find(e => e.id === id)?.muscleGroup;
    void (async () => {
      try {
        // Releído de Firestore: la caché de rutinas puede ir por detrás y
        // crear las del bloque dos veces sería peor que no crearlas.
        const crear = faltanRutinas && (await getWorkoutsByMesocycleIdStrict(meso.id)).length === 0;
        if (crear) {
          const rampa = datosDeRampa(await registrosDelAtleta(), meso);
          for (const rutina of rutinasDeMesoDePlantilla(meso, { ownerId: coachId, athleteName })) {
            await createWorkoutStrict({ ...rutina, exercises: rutinaConRampa(rutina.exercises, rampa) });
          }
          await queryClient.invalidateQueries({ queryKey: ['workouts'] });
        }
        if (crear || !meso.distribution) {
          // Con rutinas ya hechas (quizá retocadas), la distribución sale de
          // ellas; recién creadas, de los días de la plantilla, que son lo mismo.
          const fuente = crear ? meso : {
            ...meso,
            days: Array.from({ length: meso.daysPerWeek }, (_, i) => {
              const g = mesoGroupsForTabs.find(x => x.dayIndex === i)
                ?? (mesoGroupsForTabs.every(x => x.dayIndex == null) ? mesoGroupsForTabs[i] : undefined);
              return { id: `d${i + 1}`, name: meso.days?.[i]?.name ?? g?.name ?? '', exercises: g?.exercises ?? [] };
            }),
          };
          const distribution = distribucionDesdeDias(fuente, grupoDe);
          if (distribution) {
            setEditing(prev => {
              if (prev?.id !== meso.id) return prev;
              const updated = { ...prev, distribution };
              scheduleAutoSave(updated);
              return updated;
            });
          }
        }
      } catch (err) {
        completados.current.delete(meso.id);
        console.error('[completarBloqueDePlantilla]', err);
      }
    })();
    // `datosDeRampa` y `registrosDelAtleta` se rehacen en cada pintado; lo que leen ya está en la lista.
  }, [modoPlantilla, editing, loadingMesoWorkouts, mesoWorkouts.length, mesoGroupsForTabs, coachId, athleteName, allExercises, queryClient, scheduleAutoSave]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Rutinas que creó el asistente al aprobar una propuesta SIN poder mirar los
     registros del atleta (17-11-2026): llegan marcadas (`tieneRampaPendiente`)
     y es aquí, la primera vez que el coach abre el bloque, donde se les pone
     la entrada de ejercicio nuevo. Solo a los ejercicios que no la tengan y
     que no lleven ya un rango programado en esas semanas (eso es del coach:
     lo decide `conRampaDeEntrada`). La marca se quita al terminar, así que
     pasa una vez: si después el coach quita la entrada de un ejercicio, no
     vuelve. Sin registros o sin catálogo no se hace nada y se reintenta. */
  const rampasRevisadas = useRef(new Set<string>());
  useEffect(() => {
    if (modoPlantilla || !editing || loadingMesoWorkouts || allExercises.length === 0) return;
    const meso = editing;
    const pendientes = mesoWorkouts.filter(tieneRampaPendiente);
    if (pendientes.length === 0 || rampasRevisadas.current.has(meso.id)) return;
    rampasRevisadas.current.add(meso.id);
    void (async () => {
      try {
        const registros = await registrosDelAtleta();
        if (!registros) { rampasRevisadas.current.delete(meso.id); return; }
        const rampa = datosDeRampa(registros, meso);
        for (const w of pendientes) {
          await updateWorkoutStrict(w.id, { exercises: rutinaConRampa(w.exercises, rampa), tags: sinRampaPendiente(w.tags) });
        }
        await queryClient.invalidateQueries({ queryKey: ['workouts'] });
      } catch (err) {
        rampasRevisadas.current.delete(meso.id);
        console.error('[rampaPendiente]', err);
      }
    })();
  }, [modoPlantilla, editing?.id, editing?.startDate, loadingMesoWorkouts, mesoWorkouts, allExercises]); // eslint-disable-line react-hooks/exhaustive-deps

  // El bloque tal cual, con sus cambios por semana, descargas y test, como
  // plantilla reutilizable con otros clientes. Sin nada del atleta: ver
  // plantillaDesdeMeso. Sin sesiones creadas aún, viaja el plan igual.
  const guardarComoPlantilla = async () => {
    if (!editing || nombrePlantilla === null || guardandoPlantilla) return;
    setGuardandoPlantilla(true);
    try {
      const creada = await createMesocycleTemplate(plantillaDesdeMeso(editing, {
        ownerId: coachId,
        nombre: nombrePlantilla,
        etapaId: `st_${Date.now()}`,
        dias: mesoGroupsForTabs.length > 0
          ? mesoGroupsForTabs.map((g, i) => ({ id: `d${i + 1}`, name: g.name, exercises: g.exercises }))
          : undefined,
      }));
      setTemplates([]);
      // Biblioteca › Entrenamiento la lee con esta clave: que salga ya, sin recargar.
      queryClient.setQueryData<MesocycleTemplate[]>(['mesocycleTemplates', coachId], prev => prev ? [...prev, creada] : prev);
      setNombrePlantilla(null);
      showToast(`«${creada.name}» guardada en tu biblioteca de mesociclos`, 'success');
    } catch {
      showToast('No se pudo guardar la plantilla.', 'error');
    } finally {
      setGuardandoPlantilla(false);
    }
  };

  const actualizarMeso = (patch: Partial<Mesocycle>) => {
    if (!editing) return;
    const updated = { ...editing, ...patch };
    setEditing(updated);
    scheduleAutoSave(updated);
  };

  // ── Deshacer del editor ─────────────────────────────────────────────────────
  // Una sola pila para todo el bloque: la usa la pestaña Ejercicios (su botón
  // «Deshacer») y entra también lo que se acepta en la cabecera. Es del bloque
  // que se está editando: al abrir otro, empieza vacía.
  const [pilaDeshacer, setPilaDeshacer] = useState<PasoDeDeshacer[]>([]);
  const idEnEdicion = editing?.id;
  useEffect(() => { setPilaDeshacer([]); }, [idEnEdicion]);

  // «Bajarlos a mantener» (Dani, 18-11-2026): en especialización y en
  // mantenimiento la app RECOMIENDA bajar a mantener lo que no lleva estrella;
  // no lo hace sola al elegir el tipo. Al aceptarlo se apunta cómo estaban los
  // grupos, para el Deshacer.
  const bajarElRestoAMantener = () => {
    if (!editing) return;
    const r = alBajarAMantener(editing);
    if (!r) return;
    setPilaDeshacer(prev => [...prev.slice(-19), { tipo: 'meso', prev: r.antes, etiqueta: 'mantener' }]);
    actualizarMeso(r.cambios);
  };
  const ultimoPaso = pilaDeshacer[pilaDeshacer.length - 1];
  /** Solo mientras sea lo último que se hizo: después manda el Deshacer de siempre. */
  const deshacerMantener = ultimoPaso?.tipo === 'meso' && ultimoPaso.etiqueta === 'mantener'
    ? () => { setPilaDeshacer(prev => prev.slice(0, -1)); actualizarMeso(ultimoPaso.prev); }
    : undefined;
  /** Los grupos se han tocado a mano después: deshacer aquello pisaría el cambio nuevo, así que deja de ofrecerse. */
  const olvidarMantener = () => setPilaDeshacer(prev => (prev.some(p => p.tipo === 'meso' && p.etiqueta === 'mantener')
    ? prev.filter(p => !(p.tipo === 'meso' && p.etiqueta === 'mantener')) : prev));

  const updateField = <K extends keyof Omit<Mesocycle, 'id' | 'groups' | 'distribution'>>(
    field: K, value: Mesocycle[K]
  ) => {
    if (!editing) return;
    const updated = { ...editing, [field]: value };
    setEditing(updated);
    scheduleAutoSave(updated);
    if ((field === 'startDate' || field === 'weeks') && asignacionesDelAtleta.some(a => a.mesocycleId === editing.id)) {
      setFechasMovidas(true);
    }
  };

  // Acortar el bloque deja descargas, tests, pivots, notas y eventos de
  // semanas que ya no existen (ver `podarSemanasFueraDelBloque`). Se podan al
  // SALIR del campo «Semanas» y no en cada tecla: para pasar de 8 a 12 se
  // teclea primero un «1», y podar ahí borraría todo lo que hay de la S2 en
  // adelante antes de llegar a escribir el «2».
  const podarSemanasSobrantes = () => {
    if (!editing) return;
    const patch = podarSemanasFueraDelBloque(editing, editing.weeks, cicloDiasDeMeso(editing));
    if (Object.keys(patch).length > 0) actualizarMeso(patch);
  };

  const updateGroup = (group: MuscleGroup, field: keyof MuscleGroupConfig, value: number | string) => {
    if (!editing) return;
    // Ignorar es 0 series (17-11-2026): al ignorar un grupo se le quitan.
    const extra = field === 'priority' && value === 'ignorar' ? { series: 0 } : {};
    const updated: Mesocycle = {
      ...editing,
      groups: { ...editing.groups, [group]: { ...editing.groups[group], [field]: value, ...extra } },
    };
    setEditing(updated);
    scheduleAutoSave(updated);
    olvidarMantener();
  };

  // Aplica de golpe el resultado de "Sugerir volumen" (VolumeSuggestionSheet).
  // 'replace' pisa los 17 grupos; 'fillZeros' respeta lo que Dani ya hubiera
  // tocado a mano y solo rellena los que siguen a 0 — dos intenciones
  // distintas, no una casualidad de implementación.
  const applyVolumeSuggestion = (suggested: Record<MuscleGroup, MuscleGroupConfig>, mode: 'replace' | 'fillZeros') => {
    if (!editing) return;
    const nextGroups = mode === 'replace'
      ? suggested
      : Object.fromEntries(MUSCLE_GROUPS.map(g =>
          [g, editing.groups[g].series === 0 ? suggested[g] : editing.groups[g]]
        )) as Record<MuscleGroup, MuscleGroupConfig>;
    const updated: Mesocycle = { ...editing, groups: nextGroups };
    setEditing(updated);
    scheduleAutoSave(updated);
    olvidarMantener();
  };

  // La distribución de un mesociclo tal y como está ahora (reparto, calendario
  // y volumen). Recibe el meso en vez de leer `editing` para poder usarse justo
  // después de cambiarlo, antes de que el estado se haya actualizado.
  const distribucionPara = distribucionDeMeso;

  const handleGenerateDistribution = () => {
    if (!editing) return;
    const updated = { ...editing, distribution: distribucionPara(editing) };
    setEditing(updated);
    scheduleAutoSave(updated);
    setGenPhase('idle');
  };

  // ── Distribution edit helpers ───────────────────────────────────────────────
  // The auto-generated distribution is a starting point, not a final answer — the coach
  // can hand-tweak it afterwards (series, remove/move/add a group) without losing the
  // edit the next time the algorithm runs, since these mutate `editing.distribution`
  // directly rather than regenerating it.
  function updateDistribution(mutate: (days: DayPlan[]) => DayPlan[]) {
    if (!editing?.distribution) return;
    const days = mutate(editing.distribution.days).map(d => ({
      ...d, totalSeries: d.assignments.reduce((s, a) => s + a.series, 0),
    }));
    const distribution: WeekDistribution = { ...editing.distribution, days };
    const updated = { ...editing, distribution };
    setEditing(updated);
    scheduleAutoSave(updated);
  }

  function updateAssignmentSeries(dayIdx: number, aIdx: number, series: number) {
    updateDistribution(days => days.map((d, i) =>
      i !== dayIdx ? d : { ...d, assignments: d.assignments.map((a, j) => j !== aIdx ? a : { ...a, series }) }
    ));
  }

  function removeAssignment(dayIdx: number, aIdx: number) {
    updateDistribution(days => days.map((d, i) =>
      i !== dayIdx ? d : { ...d, assignments: d.assignments.filter((_, j) => j !== aIdx) }
    ));
  }

  /** Lleva el grupo de la posición `desde` a la `hasta` dentro de su día. */
  function reorderAssignment(dayIdx: number, desde: number, hasta: number) {
    updateDistribution(days => days.map((d, i) => {
      if (i !== dayIdx || desde === hasta || hasta < 0 || hasta >= d.assignments.length) return d;
      const assignments = [...d.assignments];
      const [movido] = assignments.splice(desde, 1);
      assignments.splice(hasta, 0, movido);
      return { ...d, assignments, ordenPropio: true };
    }));
  }

  function moveAssignment(dayIdx: number, aIdx: number, targetDayIdx: number) {
    if (targetDayIdx === dayIdx) return;
    updateDistribution(days => {
      const moving = days[dayIdx]?.assignments[aIdx];
      if (!moving) return days;
      return days.map((d, i) => {
        if (i === dayIdx) return { ...d, assignments: d.assignments.filter((_, j) => j !== aIdx) };
        if (i === targetDayIdx) {
          const existing = d.assignments.find(a => a.group === moving.group);
          const assignments = existing
            ? d.assignments.map(a => a.group === moving.group ? { ...a, series: a.series + moving.series } : a)
            : [...d.assignments, moving];
          return { ...d, assignments };
        }
        return d;
      });
    });
  }

  function addGroupToDay(dayIdx: number, group: MuscleGroup, series = 3) {
    updateDistribution(days => days.map((d, i) => {
      if (i !== dayIdx || d.assignments.some(a => a.group === group)) return d;
      return { ...d, assignments: [...d.assignments, { group, series }] };
    }));
  }

  // ── Generator ──────────────────────────────────────────────────────────────

  const handleGenerate = async () => {
    // En una plantilla `days` son las rutinas que se están diseñando, no un
    // entreno prediseñado del que partir: generar parte siempre del reparto.
    const hasDays = !modoPlantilla && (editing?.days?.length ?? 0) > 0;
    if (!hasDays && !editing?.distribution) return;
    setGenPhase('loading');
    setGenError('');

    try {
      // 1. Resolve athlete UID (una plantilla no tiene atleta)
      if (!modoPlantilla) {
      const profile = await getUserProfileByEmail(editing!.athleteId);
      if (!profile) {
        setGenError(`No se encontró perfil para ${editing!.athleteId}. El atleta debe haber iniciado sesión al menos una vez.`);
        setGenPhase('error');
        return;
      }
      setAthleteUid(profile.userId);
      }

      // 2. Load exercises + run migration
      await migratePrimaryFocusToMuscleGroup();
      // `ensureQueryData` en vez de `getExercises()` a pelo: el catálogo son
      // ~1.700 documentos y esta pantalla YA lo tiene cargado en la caché de
      // react-query (misma queryKey). Releerlo en cada "Generar rutinas" era
      // una lectura completa de la colección por cada pulsación.
      const exercises = await queryClient.ensureQueryData({ queryKey: ['exercises'], queryFn: getExercises });

      // El historial del atleta, solo para la ROTACIÓN: sirve para no repetir
      // por cuarta vez seguida el mismo ejercicio. Se pide aquí y no arriba
      // porque solo hace falta al pulsar «Generar», y `ensureQueryData` lo
      // sirve de caché si otra pestaña ya lo cargó. Si falla, la rotación
      // simplemente no se aplica: es una mejora de la elección, no un
      // requisito.
      const logsParaRotacion = selectedEmail
        ? await queryClient.ensureQueryData({
            queryKey: ['workoutLogs', selectedEmail],
            queryFn: () => getWorkoutLogs(selectedEmail),
          }).catch(() => [])
        : [];

      // If mesocycle has predefined days from template, use them as base
      if (hasDays) {
        const days: PreviewDay[] = (editing!.days ?? []).map((td, dayIdx) => {
          const dayExs: PreviewExercise[] = [...td.exercises]
            .sort((a, b) => a.order - b.order)
            .map(we => {
              const ex = exercises.find(e => e.id === we.exerciseId);
              // Todo el ejercicio, no solo series/reps/RIR/descanso: bloques,
              // técnica, notas y los cambios por semana vienen en la plantilla.
              return {
                ...we,
                name: ex?.name ?? `(${we.exerciseId.slice(-6)})`,
                muscleGroup: (we.muscleGroup ?? ex?.muscleGroup ?? 'core') as MuscleGroup,
              };
            });
          return { dayIndex: dayIdx, exercises: dayExs, warnings: [] };
        });
        setPreviewDays(days);
        setGenPhase('preview');
        return;
      }

      // 3. Build preview — one PreviewDay per distribution day
      //
      // Quién elige: `utils/seleccionEjercicios`. Antes se elegía aquí mismo
      // con `available[i % available.length]` —o sea, el que Firestore
      // devolviera primero— y con `8-12 / RIR 2 / 90s` clavados para todos los
      // grupos. El motor ordena por lo que Dani PROGRAMA DE VERDAD y saca las
      // series, reps, RIR y descanso de las medianas de sus propias rutinas,
      // corregido por el material del atleta, sus lesiones y la rotación.
      // Lo que el atleta dijo que no hace, y lo que nombró en sus lesiones. El
      // texto de lesiones va entero: el motor busca por palabras, así que
      // «molestia en el hombro al hacer press militar» veta el press militar.
      const vetados = [...athleteHatedExercises, ...(athleteInjuries ? [athleteInjuries] : [])];
      // Con draft, cada grupo elige SOLO entre los ejercicios que el coach
      // dejó en él (ver utils/draftEjercicios); un grupo sin draft usa la
      // biblioteca entera, como siempre. `usados` reparte el draft entre los
      // días: con cuatro ejercicios y dos por sesión, la segunda sesión
      // arranca en el tercero en vez de repetir los mismos dos.
      const draft = editing!.draft;
      const usados: Partial<Record<MuscleGroup, number>> = {};
      const days: PreviewDay[] = editing!.distribution!.days.map((day, dayIdx) => {
        const dayExs: PreviewExercise[] = [];
        const warnings: string[] = [];
        let order = 0;

        for (const { group, series } of day.assignments) {
          const conDraft = idsDelDraft(draft, group).length > 0;
          const catalogoDelGrupo = catalogoParaGrupo(exercises, draft, group);
          const delGrupo = catalogoDelGrupo.filter(e => e.muscleGroup === group);
          if (delGrupo.length === 0) {
            warnings.push(MUSCLE_LABELS[group]);
            continue;
          }
          // Tope de series por ejercicio (ver utils/programacion): 9 series de
          // pecho salen como 3+3+3, no como un único ejercicio de 9 ni como 5+4.
          const chunks = repartoDeSeries(series, delGrupo.length);
          const elegidos = elegirEjercicios({
            grupo: group,
            trozos: chunks,
            catalogo: catalogoDelGrupo,
            rutinasDelCoach: allWorkouts,
            materialDelAtleta: athleteEquipment,
            logsDelAtleta: logsParaRotacion,
            vetados,
            inicio: conDraft ? (usados[group] ?? 0) : 0,
            nivel: athleteLevel,
          });
          if (conDraft) usados[group] = (usados[group] ?? 0) + chunks.length;
          for (const el of elegidos) {
            if (el.materialIncompatible && el === elegidos[0]) {
              warnings.push(`${MUSCLE_LABELS[group]} (sin material compatible)`);
            }
            dayExs.push({
              exerciseId: el.exerciseId,
              name: el.nombre,
              muscleGroup: group,
              sets: el.sets,
              reps: el.reps,
              rir: el.rir,
              restSeconds: el.restSeconds,
              order: order++,
              equipmentMismatch: el.materialIncompatible,
              razones: el.razones,
            });
          }
        }

        // Orden: lo prioritario primero; en pierna, lo pesado (multiarticulares)
        // antes que los analíticos; en el resto, alternar empuje y tracción.
        // Salvo que el coach haya ordenado los grupos del día a mano: entonces
        // manda su orden, que es el de `day.assignments`.
        const porIdEj = new Map(exercises.map(e => [e.id, e]));
        const ordenados = day.ordenPropio ? dayExs : ordenarSesion(
          dayExs.map(pe => ({ ...pe, secundarios: porIdEj.get(pe.exerciseId)?.secondaryMuscleGroups?.length ?? 0 })),
          editing!.groups,
        ).map(({ secundarios: _s, ...pe }, i) => ({ ...pe, order: i }));
        return { dayIndex: dayIdx, exercises: ordenados, warnings };
      });

      setPreviewDays(days);
      setGenPhase('preview');
    } catch (err) {
      console.error(err);
      setGenError('Error al generar la vista previa.');
      setGenPhase('error');
    }
  };

  // Plantilla: «Guardar en la plantilla» deja la vista previa como sus rutinas.
  const guardarRutinasEnPlantilla = () => {
    if (!editing) return;
    const days: TemplateDay[] = Array.from({ length: editing.daysPerWeek }, (_, dayIdx) => {
      const pd = previewDays[dayIdx];
      const exercises: WorkoutExercise[] = (pd?.exercises ?? []).map(({ name: _name, equipmentMismatch: _mismatch, ...we }) => we);
      return { id: `d${dayIdx + 1}`, name: nombrePropioDeSesion(editing.nombresSesion, dayIdx) ?? tiposCiclo[dayIdx], exercises };
    });
    const updated = { ...editing, days };
    setEditing(updated);
    scheduleAutoSave(updated);
    setGenPhase('idle');
    setPreviewDays([]);
    setEditorTab('exercises');
    showToast('Rutinas guardadas en la plantilla.', 'success');
  };

  const handleAssign = async (): Promise<boolean> => {
    if (modoPlantilla) { guardarRutinasEnPlantilla(); return true; }
    if (!editing || !athleteUid) return false;
    // Las semanas del mesociclo son semanas de calendario; lo que se repite es
    // el MICROCICLO. Con uno de 14 días, 8 semanas son 4 vueltas, no 8.
    const vueltas = vueltasDelCiclo(editing.weeks, cicloDiasDeMeso(editing));
    const total = vueltas * editing.daysPerWeek;
    setGenPhase('assigning');
    setAssignProgress({ done: 0, total });
    setGenError('');

    try {
      // Se reprograma lo que todavía no ha pasado; los días ya entrenados se
      // conservan tal cual (auditoría §4.1). Fecha LOCAL, no UTC: entre
      // medianoche y las dos de la mañana en España `toISOString()` todavía
      // devuelve el día anterior, y eso decide qué se conserva.
      const hoyDelCoach = hoyIsoLocal();

      /* Una sesión = un doc `Workout` por día del ciclo, reutilizado en todas
         las vueltas. Regenerar ACTUALIZA el doc de cada día en vez de borrarlo
         y crear otro (13-10). Borrar y recrear cambiaba el id de la rutina de
         todos los días que no estaban entrenados todavía, y con él:
         · la sesión que el atleta tuviera a medias hoy perdía su borrador
           (va atado a la rutina, `utils/sesionEnCurso.ts`);
         · un entreno guardado contra una rutina borrada se quedaba sin rutina.
         Los entrenos ya hechos no dependen de esto para verse bien: se pintan
         desde su registro (`utils/sesionHecha.ts`). Solo se borran las rutinas
         que sobran —días que ya no existen en el ciclo, o copias del mismo
         día— y nunca una que tenga un entreno o una asignación pasada detrás. */
      const delBloque = allWorkouts.filter(w => w.mesocycleId === editing.id);
      const rutinaPorDia = new Map<number, string>();
      for (const w of sesionesDeMesociclo(delBloque, editing.id)) {
        if (w.dayIndex != null && w.dayIndex < editing.daysPerWeek) rutinaPorDia.set(w.dayIndex, w.id);
      }

      // La entrada de ejercicio nuevo se pone AQUÍ, al escribir las rutinas, y
      // no al generar la vista previa: el rango que vuelve en la semana 4 tiene
      // que ser el que el coach dejó después de retocarla.
      const rampa = datosDeRampa(await registrosDelAtleta(), editing);
      const dayWorkoutIds: string[] = [];
      for (let dayIdx = 0; dayIdx < editing.daysPerWeek; dayIdx++) {
        const pd = previewDays[dayIdx] ?? { dayIndex: dayIdx, exercises: [], warnings: [] };
        const exercises: WorkoutExercise[] = rutinaConRampa(
          pd.exercises.map(({ name: _name, equipmentMismatch: _mismatch, ...we }) => we), rampa);
        const name = nombreDeSesion({
          tipo: nombrePropioDeSesion(editing.nombresSesion, dayIdx) ?? tiposCiclo[dayIdx],
          dayIdx, athleteName, meso: editing,
        });

        const existente = rutinaPorDia.get(dayIdx);
        if (existente) {
          await updateWorkoutStrict(existente, { name, exercises });
          dayWorkoutIds.push(existente);
          continue;
        }
        // createWorkoutStrict throws on Firestore failure — no silent local fallback
        const workout = await createWorkoutStrict({
          ownerId: coachId, name, mesocycleId: editing.id, dayIndex: dayIdx, exercises,
        });
        dayWorkoutIds.push(workout.id);
      }

      // Calendario del microciclo: cuánto dura la vuelta y en qué día de la
      // vuelta cae cada sesión. Con un reparto rotativo los descansos van DENTRO
      // del ciclo (Push, Pull, Descanso, Legs, Descanso), así que las sesiones
      // no son los primeros N días — y si se siguiera sumando de 7 en 7, la
      // segunda vuelta de un ciclo de 9 pisaría las fechas de la primera.
      const cicloDias = cicloDiasDeMeso(editing);
      // Un patrón tocado a mano o un reparto propio mandan sobre el cálculo
      // automático — la misma regla que el calendario de la pantalla
      // (`offsetsDelMesociclo`), para que lo que se ve sea lo que se asigna.
      const offsets = offsetsDelMesociclo(editing);
      // Migración 24-08: se escribe el EMAIL. Antes era el UID — esta era la
      // única colección del proyecto con esa clave.
      const programadas: Omit<WorkoutAssignment, 'id'>[] = [];
      for (let week = 1; week <= vueltas; week++) {
        for (let dayIdx = 0; dayIdx < editing.daysPerWeek; dayIdx++) {
          programadas.push({
            workoutId:   dayWorkoutIds[dayIdx],
            athleteId:   selectedEmail,
            mesocycleId: editing.id,
            date:        addDays(editing.startDate, (week - 1) * cicloDias + (offsets[dayIdx] ?? dayIdx)),
            status:      'pending',
          });
        }
      }

      setAssignProgress({ done: 0, total: programadas.length });
      const { conservadas, asignadas } = await reprogramarAsignacionesDelMeso(
        editing.id, selectedEmail, hoyDelCoach, programadas,
      );
      setAssignProgress({ done: asignadas.length, total: asignadas.length });

      // Rutinas sobrantes: las del bloque que ya no son la sesión de ningún
      // día y de las que no cuelga nada que conservar.
      const enUso = new Set([
        ...dayWorkoutIds,
        ...conservadas.map(x => x.workoutId),
        // Todo entreno guardado protege su rutina (el borrado solo mira las
        // de este bloque, así que basta con no filtrar).
        ...(await getWorkoutLogs(selectedEmail, { desde: editing.startDate })).map(l => l.workoutId),
      ]);
      await deleteWorkoutsByMesocycleIdStrict(editing.id, [...enUso]);

      await queryClient.invalidateQueries({ queryKey: ['workouts'] });
      setGenPhase('done');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[handleAssign]', err);
      setGenError(`Error Firestore: ${msg}`);
      setGenPhase('error');
      return false;
    }
  };

  /**
   * Vuelca al calendario del atleta el mesociclo TAL Y COMO ESTÁ, sin volver a
   * generar los ejercicios.
   *
   * Es lo que faltaba: `handleAssign` (el botón del final de la vista previa)
   * reescribe los ejercicios de las rutinas del bloque desde `previewDays`, así
   * que llamarlo después de haber retocado la pantalla de Ejercicios se
   * llevaría por delante justo lo que el coach acaba de ajustar. Esto toca
   * solo las FECHAS: reprograma las asignaciones del bloque apuntando a las
   * mismas rutinas, con el calendario que haya ahora mismo.
   *
   * El día de cada sesión sale de `dayIndex`, no del orden de lectura ni del
   * nombre — ver `groupMesoWorkouts`.
   */
  const handleAsignarMesociclo = async (): Promise<boolean> => {
    if (!editing) return false;
    const sesiones = mesoGroupsForTabs;
    if (sesiones.length === 0) {
      setVolcado({ estado: 'error', mensaje: 'Este mesociclo todavía no tiene sesiones generadas. Genera la rutina desde «Distribución» primero.' });
      return false;
    }

    const fechas = fechasDelMesociclo(editing, sesiones.length);
    const vueltas = fechas.length / Math.max(1, sesiones.length);
    setVolcado({ estado: 'trabajando', mensaje: '' });

    try {
      // Igual que en `handleAssign`: cambiar las fechas del bloque no puede
      // borrar los días que el atleta ya entrenó (auditoría §4.1), y los días
      // que siguen en el plan conservan su documento. Las rutinas ni se tocan.
      const { conservadas, asignadas: porCrear } = await reprogramarAsignacionesDelMeso(
        editing.id,
        selectedEmail,
        hoyIsoLocal(),
        fechas.map(({ dayIdx, date }) => ({
          workoutId:   sesiones[dayIdx].workoutIds[0],
          athleteId:   selectedEmail,
          mesocycleId: editing.id,
          date,
          status:      'pending' as const,
        })),
      );

      await queryClient.invalidateQueries({ queryKey: ['workoutAssignments'] });
      const conservadasTxt = conservadas.length > 0
        ? ` · ${conservadas.length} ${conservadas.length === 1 ? 'día ya entrenado se conserva' : 'días ya entrenados se conservan'}`
        : '';
      setVolcado({
        estado: 'hecho',
        mensaje: `${porCrear.length} ${porCrear.length === 1 ? 'sesión asignada' : 'sesiones asignadas'} · ${vueltas} ${vueltas === 1 ? 'vuelta' : 'vueltas'} × ${sesiones.length} desde el ${editing.startDate}${conservadasTxt}.`,
      });
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[handleAsignarMesociclo]', err);
      setVolcado({ estado: 'error', mensaje: `Error Firestore: ${msg}` });
      return false;
    }
  };

  /* ── Cambio de bloque (28-10) ──────────────────────────────────────────────
     Asignar un bloque solo reescribe SUS sesiones: las pendientes de otro
     bloque (o de uno borrado) seguían ahí, y el atleta acababa con 11 sesiones
     en una semana de 5 sin que el coach supiera cuál veía. Antes de asignar se
     mira qué se cruza desde que empieza este bloque y se pregunta si quitarlo;
     al acabar se dice cuándo empieza a verlo. */
  const [cambioDeBloque, setCambioDeBloque] = useState<{
    grupos: SesionesQueEstorban[];
    seguir: (quitar: boolean) => void;
    cancelar: () => void;
  } | null>(null);

  /** `alTerminar` recibe si se asignó; null si el coach canceló el diálogo. */
  const conCambioDeBloque = (asignar: () => Promise<boolean>, alTerminar?: (ok: boolean | null) => void) => {
    if (!editing || modoPlantilla) { void asignar().then(ok => alTerminar?.(ok)); return; }
    const meso = editing;
    const antes = vistaDelAtleta(asignacionesDelAtleta, mesocycles, hoy);
    const grupos = sesionesQueEstorban(meso, asignacionesDelAtleta, mesocycles, hoy);
    const seguir = async (quitar: boolean) => {
      setCambioDeBloque(null);
      if (quitar) {
        try {
          await quitarAsignacionesPendientes(grupos.flatMap(g => g.asignaciones.map(a => a.id)));
        } catch (err) {
          console.error('[conCambioDeBloque]', err);
          showToast('No se pudieron quitar las sesiones del otro bloque. No se ha asignado nada.', 'error');
          alTerminar?.(false);
          return;
        }
      }
      const ok = await asignar();
      await invalidarAsignaciones();
      alTerminar?.(ok);
      if (!ok) return;
      const empieza = meso.startDate > hoy;
      const otro = antes.meso && antes.meso.id !== meso.id ? `${nombreDeMeso(antes.meso)}, semana ${antes.semana}` : null;
      showToast(empieza
        ? `Verá ${nombreDeMeso(meso)} desde el ${fechaCorta(meso.startDate, { dia: true })}${otro ? `; hasta entonces, ${otro}` : ''}.`
        : `${nombreDeMeso(meso)} ya está en su app.`, 'success');
    };
    if (grupos.length === 0) { void seguir(false); return; }
    setCambioDeBloque({ grupos, seguir, cancelar: () => { setCambioDeBloque(null); alTerminar?.(null); } });
  };

  // Quitar a mano, desde el aviso del editor, las sesiones que se cruzan.
  const quitarSesiones = async (g: SesionesQueEstorban) => {
    try {
      const n = await quitarAsignacionesPendientes(g.asignaciones.map(a => a.id));
      await invalidarAsignaciones();
      showToast(`${n} ${n === 1 ? 'sesión quitada' : 'sesiones quitadas'} del calendario del atleta.`, 'success');
    } catch (err) {
      console.error('[quitarSesiones]', err);
      showToast('No se pudieron quitar las sesiones. No se ha tocado nada.', 'error');
    }
  };

  // Fecha de inicio o semanas tocadas en un bloque ya asignado: sus sesiones
  // no se mueven solas (solo el calendario de días lo hace), así que se avisa.
  const [fechasMovidas, setFechasMovidas] = useState(false);
  const [moviendoFechas, setMoviendoFechas] = useState(false);
  /* «Activar ya» (04-11): que el atleta vea este bloque desde hoy. Si empezaba
     más adelante, primero empieza hoy; luego se reprograma como «Mover sus
     sesiones», que pregunta antes de quitar lo de otro bloque. */
  const [activarTrasFecha, setActivarTrasFecha] = useState(false);
  const activarYa = () => {
    if (!editing) return;
    if (editing.startDate > hoy) { updateField('startDate', hoy); setActivarTrasFecha(true); return; }
    moverSesiones();
  };
  useEffect(() => {
    if (activarTrasFecha && editing?.startDate === hoy) { setActivarTrasFecha(false); moverSesiones(); }
  }, [activarTrasFecha, editing?.startDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const moverSesiones = () => {
    setMoviendoFechas(true);
    conCambioDeBloque(handleAsignarMesociclo, ok => {
      setMoviendoFechas(false);
      if (ok) setFechasMovidas(false);
      else if (ok === false) showToast('No se pudieron mover sus sesiones. Mira el aviso de la pestaña Ejercicios.', 'error');
    });
  };

  /**
   * Al tocar el calendario del ciclo, el calendario del atleta sigue a los días
   * marcados: reescribe SOLO las fechas de lo que aún no ha pasado, apuntando a
   * las mismas rutinas. No regenera ejercicios ni recalcula el reparto, y los
   * días ya entrenados se conservan (misma regla que «Asignar mesociclo»).
   *
   * Solo actúa si el bloque YA está asignado al atleta —un bloque en diseño no
   * debe aparecerle en el calendario por tocar un día— y si las rutinas
   * generadas cuadran con las sesiones marcadas; si no, dice por qué en vez de
   * dejar el calendario del atleta a medias. Con espera, porque marcar tres días
   * seguidos son tres clics y no tres reescrituras.
   */
  const sincronizarFechasDelAtleta = (meso: Mesocycle, sesiones: MesoWorkoutGroup[] = mesoGroupsForTabs) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    if (!selectedEmail) return;
    syncTimer.current = setTimeout(async () => {
      try {
        const existentes = await getWorkoutAssignmentsByMesocycleIds([meso.id]);
        if (!existentes.some(a => a.athleteId === selectedEmail)) {
          setCalAtleta({ estado: 'idle', mensaje: '' });
          return;
        }
        if (sesiones.length !== meso.daysPerWeek) {
          setCalAtleta({
            estado: 'aviso',
            mensaje: `El atleta tiene ${sesiones.length} ${sesiones.length === 1 ? 'sesión' : 'sesiones'} generadas y el calendario marca ${meso.daysPerWeek}. `
              + 'Sus fechas no se han tocado: genera las rutinas de nuevo para que cuadren.',
          });
          return;
        }
        setCalAtleta({ estado: 'trabajando', mensaje: 'Actualizando el calendario del atleta…' });
        const fechas = fechasDelMesociclo(meso, sesiones.length);
        await reprogramarAsignacionesDelMeso(
          meso.id,
          selectedEmail,
          hoyIsoLocal(),
          fechas.map(({ dayIdx, date }) => ({
            workoutId:   sesiones[dayIdx].workoutIds[0],
            athleteId:   selectedEmail,
            mesocycleId: meso.id,
            date,
            status:      'pending' as const,
          })),
        );
        await queryClient.invalidateQueries({ queryKey: ['workoutAssignments'] });
        await queryClient.invalidateQueries({ queryKey: ['workoutAssignmentsForAthlete'] });
        await queryClient.invalidateQueries({ queryKey: ['workoutAssignmentsByMesocycleIds'] });
        setCalAtleta({ estado: 'hecho', mensaje: 'Calendario del atleta actualizado con estos días.' });
      } catch (err: unknown) {
        console.error('[sincronizarFechasDelAtleta]', err);
        setCalAtleta({
          estado: 'error',
          mensaje: `No se pudo actualizar el calendario del atleta: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }, 1500);
  };

  // ── Preview edit helpers ───────────────────────────────────────────────────

  function updatePExPatch(dayIdx: number, exIdx: number, patch: Partial<WorkoutExercise>) {
    setPreviewDays(prev => prev.map((d, di) =>
      di !== dayIdx ? d : {
        ...d,
        exercises: d.exercises.map((e, ei) => ei !== exIdx ? e : { ...e, ...patch }),
      }
    ));
  }

  function removePEx(dayIdx: number, exIdx: number) {
    setPreviewDays(prev => prev.map((d, di) =>
      di !== dayIdx ? d : {
        ...d,
        exercises: d.exercises.filter((_, ei) => ei !== exIdx)
          .map((e, i) => ({ ...e, order: i })),
      }
    ));
  }

  // Reordenar dentro del día — el `order` se reescribe a partir de la posición
  // real en el array, que es lo que después se guarda en el Workout. `orden`
  // son las posiciones antiguas en el orden nuevo (arrastre de la vista previa).
  function ordenarPEx(dayIdx: number, orden: number[]) {
    setPreviewDays(prev => prev.map((d, di) => {
      if (di !== dayIdx || orden.length !== d.exercises.length) return d;
      return { ...d, exercises: orden.map((o, i) => ({ ...d.exercises[o], order: i })) };
    }));
  }

  function addPEx(dayIdx: number, exerciseId: string) {
    const ex = allExercises.find(e => e.id === exerciseId);
    if (!ex) return;
    setPreviewDays(prev => prev.map((d, di) => {
      if (di !== dayIdx) return d;
      // Reps, RIR y descanso según el tipo de ejercicio (P1): no es lo mismo
      // añadir a mano un peso muerto que un curl.
      const { reps, rir, restSeconds } = esquemaPorDefecto(ex, athleteLevel);
      const newEx: PreviewExercise = {
        exerciseId,
        name: ex.name,
        muscleGroup: ex.muscleGroup ?? 'core',
        sets: 3,
        reps,
        rir,
        restSeconds,
        order: d.exercises.length,
      };
      // Detrás del último de su grupo, para que caiga en su bloque de la vista
      // previa; si el grupo no está en el día, al final.
      const ultimo = d.exercises.map(e => e.muscleGroup).lastIndexOf(newEx.muscleGroup);
      const exercises = [...d.exercises];
      exercises.splice(ultimo >= 0 ? ultimo + 1 : exercises.length, 0, newEx);
      return { ...d, exercises: exercises.map((e, i) => ({ ...e, order: i })) };
    }));
  }

  // T11.a: sustituye exerciseId/name/muscleGroup manteniendo series, reps,
  // RIR, descanso, notas y técnica — cambiar el ejercicio no debería
  // obligar a reconfigurar todo lo demás desde cero.
  function replacePEx(dayIdx: number, exIdx: number, ex: Exercise) {
    setPreviewDays(prev => prev.map((d, di) => di !== dayIdx ? d : {
      ...d,
      exercises: d.exercises.map((e, ei) => ei !== exIdx ? e : {
        ...e,
        exerciseId: ex.id,
        name: ex.name,
        muscleGroup: ex.muscleGroup ?? e.muscleGroup,
        equipmentMismatch: undefined,
      }),
    }));
  }

  // Plantilla: escribir un día es tocar `editing.days[dayIndex]`.
  function escribirDiaDePlantilla(group: MesoWorkoutGroup, patch: Partial<TemplateDay>) {
    setEditing(prev => {
      if (!prev || group.dayIndex == null) return prev;
      const days = (prev.days ?? []).map((d, i) => (i === group.dayIndex ? { ...d, ...patch } : d));
      const updated = { ...prev, days };
      scheduleAutoSave(updated);
      return updated;
    });
  }

  // ── "Ejercicios programados" edit helpers ──────────────────────────────────
  // Since handleAssign now creates one Workout doc per day (reused across every week),
  // a group normally wraps a single workoutId — but old mesocycles generated before this
  // change may still have one duplicate per week under the same name, so this still
  // writes through to every id in the group to keep both generations of data correct.
  /* Los cambios de la pestaña Ejercicios se escriben en la rutina al momento,
     sin botón — y hasta el 28-10 no pasaban por el «✓ Guardado» de la
     cabecera, que solo miraba los datos del bloque: el coach no tenía cómo
     saber si le habían llegado al atleta. Si Firestore fallaba, `updateWorkout`
     lo guardaba solo en este navegador sin decir nada. Ahora es estricto: o se
     guarda, o sale el error y se vuelve a leer lo que de verdad hay. */
  async function escribirEnRutinas(ids: string[], patch: Partial<Workout>): Promise<boolean> {
    setSaveState('saving');
    try {
      await Promise.all(ids.map(id => updateWorkoutStrict(id, patch)));
      setSaveState('saved');
      setTimeout(() => setSaveState(s => (s === 'saved' ? 'idle' : s)), 2500);
      return true;
    } catch (err) {
      console.error('[escribirEnRutinas]', err);
      setSaveState('error');
      showToast('No se guardó el cambio en la rutina. Revisa la conexión y vuelve a hacerlo.', 'error');
      void queryClient.invalidateQueries({ queryKey: ['workouts'] });
      return false;
    }
  }

  /* Deja en «Lo que he cambiado» de la revisión lo que se toca dentro de un
     día (series, reps, RIR, descanso, técnica, ejercicios que entran o salen).
     Hasta el 11-11-2026 solo se apuntaban los cambios del mesociclo. Varios
     retoques seguidos del mismo día se funden en una sola entrada
     (`registrarCambio`). No bloquea ni rompe el guardado. */
  function anotarCambioDeRutina(group: MesoWorkoutGroup, antes: WorkoutExercise[], despues: WorkoutExercise[]) {
    if (!editing?.athleteId || group.workoutIds.length === 0) return;
    void registrarCambio<WorkoutExercise[]>({
      athleteId: editing.athleteId, area: 'entreno', objeto: `rutina:${group.workoutIds[0]}`,
      titulo: group.name, antes, despues,
      resumir: (a, d) => resumirRutina(a, d, id => allExercises.find(e => e.id === id)?.name),
    });
  }

  async function updateMesoWorkoutExercise(
    group: MesoWorkoutGroup, exIdx: number, patch: Partial<WorkoutExercise>,
  ) {
    const updatedExercises = group.exercises.map((e, i) => i === exIdx ? { ...e, ...patch } : e);
    if (modoPlantilla) { escribirDiaDePlantilla(group, { exercises: updatedExercises }); return; }
    queryClient.setQueryData<Workout[]>(['workouts'], prev => prev?.map(w =>
      group.workoutIds.includes(w.id) ? { ...w, exercises: updatedExercises } : w
    ));
    if (await escribirEnRutinas(group.workoutIds, { exercises: updatedExercises })) anotarCambioDeRutina(group, group.exercises, updatedExercises);
  }

  // T11.a: escribe el Workout del día — se aplica a las semanas restantes de
  // una vez (un solo Workout reutilizado por semana, ver comentario de
  // handleAssign). Las sesiones YA REGISTRADAS no se tocan: WorkoutLog guarda
  // su propia copia de lo que se hizo, no una referencia al Workout.
  async function writeMesoWorkoutExercises(group: MesoWorkoutGroup, updatedExercises: WorkoutExercise[]) {
    if (modoPlantilla) { escribirDiaDePlantilla(group, { exercises: updatedExercises }); return; }
    queryClient.setQueryData<Workout[]>(['workouts'], prev => prev?.map(w =>
      group.workoutIds.includes(w.id) ? { ...w, exercises: updatedExercises } : w
    ));
    if (await escribirEnRutinas(group.workoutIds, { exercises: updatedExercises })) anotarCambioDeRutina(group, group.exercises, updatedExercises);
  }

  // La validación (nombre vacío, duplicado con otro día) vive en `MesoExercisesTabs`
  // —es la única que tiene la lista de `groups` hermanos a mano—; aquí solo se
  // escribe, igual que `writeMesoWorkoutExercises`.
  async function handleRenameDay(group: MesoWorkoutGroup, nuevoNombre: string) {
    if (modoPlantilla) { escribirDiaDePlantilla(group, { name: nuevoNombre }); return; }
    queryClient.setQueryData<Workout[]>(['workouts'], prev => prev?.map(w =>
      group.workoutIds.includes(w.id) ? { ...w, name: nuevoNombre } : w
    ));
    await escribirEnRutinas(group.workoutIds, { name: nuevoNombre });
  }

  function handleReplaceMesoExercise(group: MesoWorkoutGroup, exIdx: number, semana?: { semana: number; solo: boolean; semanas?: number[] }) {
    setExercisePicker({ context: 'programado', group, exIdx, muscleGroup: group.exercises[exIdx]?.muscleGroup, semana });
  }

  function handleAddMesoExercise(group: MesoWorkoutGroup) {
    setExercisePicker({ context: 'programado', group, exIdx: null });
  }

  // Bloque G — librería de workouts reutilizables (WorkoutsScreen, pestaña
  // "Rutinas" de Ejercicios): un Workout sin `mesocycleId` es de biblioteca,
  // no de un atleta concreto. "Usar" copia sus ejercicios al día — no los
  // referencia — para no acoplar el día del atleta a que alguien no edite la
  // plantilla de biblioteca por error; mismo criterio que aplicar una
  // plantilla de mesociclo (handleApplyTemplate) o un ejercicio nuevo.
  async function handleUseLibraryWorkout(group: MesoWorkoutGroup, libraryWorkout: Workout) {
    if (!await confirm(`¿Copiar los ${libraryWorkout.exercises.length} ejercicios de "${libraryWorkout.name}" a este día? Se añaden a los que ya tenga.`)) return;
    // Lo que venga de la biblioteca y sea nuevo para el atleta entra con su rampa.
    const rampa = datosDeRampa(await registrosDelAtleta(), editing);
    const copied = rutinaConRampa(libraryWorkout.exercises.map((e, i) => ({ ...e, order: group.exercises.length + i })), rampa);
    void writeMesoWorkoutExercises(group, [...group.exercises, ...copied]);
  }

  // Reordenar dentro del día ya asignado. Reescribe `order` a partir de la
  // posición real: es el campo por el que se ordena la sesión del atleta.
  function handleMoveMesoExercise(group: MesoWorkoutGroup, exIdx: number, delta: -1 | 1) {
    const destino = exIdx + delta;
    if (destino < 0 || destino >= group.exercises.length) return;
    const exercises = [...group.exercises];
    [exercises[exIdx], exercises[destino]] = [exercises[destino], exercises[exIdx]];
    void writeMesoWorkoutExercises(group, exercises.map((e, i) => ({ ...e, order: i })));
  }

  async function handleRemoveMesoExercise(group: MesoWorkoutGroup, exIdx: number) {
    if (!await confirm('¿Quitar este ejercicio? Se aplica a todas las semanas de este mesociclo — las sesiones ya completadas no se tocan.')) return;
    void writeMesoWorkoutExercises(group, group.exercises.filter((_, i) => i !== exIdx));
  }

  // Selección final del picker, compartida por los dos contextos (vista
  // previa del generador y "Ejercicios programados").
  async function handlePickExercise(ex: Exercise) {
    if (!exercisePicker) return;
    if (exercisePicker.context === 'preview') {
      const { dayIdx, exIdx } = exercisePicker;
      if (exIdx === null) addPEx(dayIdx, ex.id);
      else replacePEx(dayIdx, exIdx, ex);
      setExercisePicker(null);
      return;
    }
    const { group, exIdx, semana } = exercisePicker;
    if (exIdx !== null && semana) {
      // Cambio de ejercicio a partir de una semana: se programa, la base no se toca.
      const we = group.exercises[exIdx];
      void updateMesoWorkoutExercise(group, exIdx, {
        weeklyProgression: programarEnSemanas(we, semana.semanas ?? [semana.semana], semana.solo,
          r => ({ ...r, exerciseId: ex.id, muscleGroup: ex.muscleGroup ?? we.muscleGroup })),
      });
      setExercisePicker(null);
      return;
    }
    if (exIdx === null) {
      const { reps, rir, restSeconds } = esquemaPorDefecto(ex, athleteLevel);
      const newEx: WorkoutExercise = {
        exerciseId: ex.id, order: group.exercises.length, sets: 3, reps, rir, restSeconds,
        muscleGroup: ex.muscleGroup,
      };
      // Si es nuevo para el atleta, entra con más repeticiones las tres primeras semanas.
      const rampa = datosDeRampa(await registrosDelAtleta(), editing);
      void writeMesoWorkoutExercises(group, [...group.exercises, conRampaSiEsNuevo(newEx, rampa)]);
    } else {
      // Aviso honesto antes de escribir: aplica a todas las semanas, y por
      // ahora es un texto fijo — el número real de sesiones ya registradas
      // con el ejercicio anterior necesitaría leer WorkoutLog, que esta
      // pantalla no carga hoy; mejor decir la verdad general que inventar
      // una cifra.
      if (!await confirm('Este cambio se aplica a TODAS las semanas de este mesociclo. Las sesiones ya completadas no se tocan (guardan su propia copia). ¿Continuar?')) {
        setExercisePicker(null);
        return;
      }
      // La entrada de «nuevo» es del ejercicio, no del hueco: la del que sale
      // no vale para el que entra, y al que entra le toca la suya si es nuevo.
      // Sin registros a mano no se decide: se queda como estaba.
      const registros = await registrosDelAtleta();
      const rampa = datosDeRampa(registros, editing);
      const updated = group.exercises.map((e, i) => {
        if (i !== exIdx) return e;
        // Las variantes eran del ejercicio que sale.
        const { sustitutos: _sinSustitutos, ...resto } = e;
        const cambiado = { ...resto, exerciseId: ex.id, muscleGroup: ex.muscleGroup ?? e.muscleGroup };
        return registros ? conRampaSiEsNuevo(quitarRampaDeEntrada(cambiado), rampa) : cambiado;
      });
      void writeMesoWorkoutExercises(group, updated);
    }
    setExercisePicker(null);
  }

  // ── Template picker ─────────────────────────────────────────────────────────

  const handleOpenTemplatePicker = async () => {
    setShowTemplatePicker(true);
    if (templates.length === 0) {
      setLoadingTemplates(true);
      getMesocycleTemplates(coachId)
        .then(list => setTemplates(list.sort((a, b) => a.name.localeCompare(b.name))))
        .catch(console.error)
        .finally(() => setLoadingTemplates(false));
    }
  };

  const handleApplyTemplate = async (tpl: MesocycleTemplate) => {
    if (!selectedEmail || applyingTemplate) return;
    setApplyingTemplate(true);
    try {
      const programId = `prog_${Date.now()}`;
      // El más alto + 1, no `length + 1`: ver `siguienteNumeroDeBloque`.
      const startNumber = siguienteNumeroDeBloque(mesocycles);
      const created: Mesocycle[] = [];
      let startDate = hoyIsoLocal();

      // Norma de ejercicio nuevo: las rutinas de cada etapa nacen ya con su
      // entrada. Las etapas se crean todas hoy, así que a los registros reales
      // se les suma lo que el atleta habrá hecho en las etapas anteriores
      // (`registrosPrevistos`): lo que repite de una etapa a la siguiente no es nuevo.
      const registros = await registrosDelAtleta();
      let previstos: RegistroParaRampa[] = [];

      const reviewTasks: Promise<unknown>[] = [];
      for (let i = 0; i < tpl.stages.length; i++) {
        const stage = tpl.stages[i];
        const stageStartDate = startDate;
        // Todo el plan de la etapa (reparto, ciclo, distribución…), con el
        // mismo traspaso que usa el editor de plantillas.
        const { id: _sinId, ...datos } = mesoDeAtletaDesdeEtapa(stage, {
          id: '', athleteId: selectedEmail, number: startNumber + i, startDate: stageStartDate,
          programId, programOrder: i,
        }, id => allExercises.find(e => e.id === id)?.muscleGroup);
        const meso = await createMesocycle(datos);
        created.push(meso);
        // Si la plantilla traía los ejercicios hechos, sus rutinas nacen ya
        // (sin asignar al calendario): la pestaña Ejercicios no sale vacía.
        const rutinas = rutinasDeMesoDePlantilla(meso, { ownerId: coachId, athleteName });
        const rampa = datosDeRampa(registros && [...registros, ...previstos], meso);
        for (const rutina of rutinas) {
          await createWorkoutStrict({ ...rutina, exercises: rutinaConRampa(rutina.exercises, rampa) });
        }

        // Cadencia de revisiones de la etapa (Bloque H, Pantalla 4) — se crean
        // ya con la plantilla aplicada, el carril "Revisiones" del calendario
        // las pinta solas en cuanto existen como TaskItem.
        if (stage.reviewCadenceWeeks && stage.reviewCadenceWeeks > 0) {
          const reviewCount = Math.max(1, Math.floor(stage.weeks / stage.reviewCadenceWeeks));
          const reviewType = stage.reviewType ?? 'revision';
          const reviewTitle = reviewType === 'revision' ? 'Revisión' : reviewType === 'cuestionario' ? 'Cuestionario' : 'Fotos de check-in';
          for (let r = 1; r <= reviewCount; r++) {
            const d = new Date(stageStartDate + 'T00:00:00');
            d.setDate(d.getDate() + r * stage.reviewCadenceWeeks * 7);
            reviewTasks.push(createTask({
              athleteId: selectedEmail, type: reviewType,
              title: `${reviewTitle} — ${stage.name}`,
              dueDate: isoLocal(d),
              status: 'pending', createdBy: 'coach', createdAt: new Date().toISOString(),
            }));
          }
        }

        // Advance start date
        startDate = addDays(startDate, stage.weeks * 7);
        previstos = [...previstos, ...registrosPrevistos(rutinas.flatMap(r => r.exercises.map(e => e.exerciseId)), addDays(startDate, -1))];
      }
      await Promise.all(reviewTasks);
      await queryClient.invalidateQueries({ queryKey: ['workouts'] });

      queryClient.setQueryData<Mesocycle[]>(mesocyclesQueryKey, prev => [...(prev ?? []), ...created]);
      setEditing(created[0]);
      setEditorTab('progression');
      setConfirmDelete(false);
      setGenPhase('idle');
      setShowTemplatePicker(false);
    } catch (err) {
      console.error(err);
      showToast('No se pudo aplicar la plantilla de mesociclos.');
    } finally {
      setApplyingTemplate(false);
    }
  };

  // ── Misc ────────────────────────────────────────────────────────────────────

  const handleNew = async () => {
    if (!selectedEmail || creating) return;
    setCreating(true);
    try {
      const created = await createMesocycle({
        athleteId:   selectedEmail,
        number:      siguienteNumeroDeBloque(mesocycles),
        // El primer bloque de un atleta nace como «primer bloque» (8 semanas,
        // semana 1 reducida; Dani, 18-11-2026) y los demás como desarrollo de
        // 12, desde el lunes siguiente al final del bloque en curso
        // (17-11-2026; antes 4 semanas desde hoy y sin objetivo). Todo editable.
        ...camposDeBloqueNuevo(mesocycles, hoyIsoLocal()),
        daysPerWeek: 4,
        groups:      DEFAULT_GROUPS(),
      });
      queryClient.setQueryData<Mesocycle[]>(mesocyclesQueryKey, prev => [...(prev ?? []), created]);
      setEditing(created);
      setEditorTab('progression');
      setConfirmDelete(false);
      setGenPhase('idle');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    try {
      // Borrar el bloque sin sus sesiones dejaba al atleta con ellas en el
      // calendario, sueltas y sin bloque (el «Meso #1» de Dani: 70 pendientes
      // hasta enero). Se quitan las pendientes de hoy en adelante, releídas de
      // Firestore; lo entrenado y lo pasado se quedan como historial.
      const suyas = await getWorkoutAssignmentsByMesocycleIds([editing.id]);
      await quitarAsignacionesPendientes(pendientesDesde(editing.id, suyas, hoyIsoLocal()).map(a => a.id));
      await deleteMesocycle(editing.id);
      void invalidarAsignaciones();
      queryClient.setQueryData<Mesocycle[]>(mesocyclesQueryKey, prev => prev?.filter(m => m.id !== editing.id));
      setEditing(null);
      setConfirmDelete(false);
    } catch (err) {
      console.error(err);
      showToast('No se pudo eliminar el mesociclo.');
    }
  };

  const saveLabel = {
    idle: '', pending: '…', saving: 'Guardando…', saved: '✓ Guardado', error: '⚠ Error',
  }[saveState];

  // Calendario del microciclo del mesociclo que se está editando: cuánto dura
  // la vuelta, en qué día cae cada sesión y de qué tipo es cada una.
  //
  // `customOffsets` (elegido a mano por el coach en el calendario) manda sobre
  // cualquier otro cálculo cuando su longitud cuadra con las sesiones — es la
  // única condición: si el coach cambia el nº de sesiones o la duración del
  // ciclo después de haber tocado el calendario, el patrón a mano deja de
  // encajar y se cae al automático en vez de dejar el mesociclo sin calendario.
  const splitActual = editing ? repartoDelMesociclo(editing) : undefined;
  const cicloDias = editing ? cicloDiasDeMeso(editing) : 7;

  // «Incluye semana de descarga» de la cabecera. Escribe `semanasDescarga`
  // (lo que recorta el entreno) y deja `deloadWeek` como derivado para el
  // calendario: antes escribía solo `deloadWeek` y la descarga se quedaba en
  // un dibujo. Ver utils/descargaDelBloque.ts.
  const descargaCabecera = editing ? descargaDeCabecera(editing, cicloDias) : undefined;
  const cambiarDescargaCabecera = (vuelta: number | undefined) => {
    if (!editing) return;
    actualizarMeso(ponerDescargaDeCabecera(editing, vuelta, cicloDias));
  };

  // ── Hipótesis del bloque y semana 1 reducida (17-11-2026) ──────────────────
  // Las fichas salen con el tipo de bloque elegido (o si el bloque ya traía
  // hipótesis). Los datos —cómo acabó el bloque anterior, la propuesta del
  // motor, el mapa de respuesta— los junta `useHipotesisDelBloque`.
  const conHipotesis = !!editing && (!!editing.tipoBloque || Object.keys(editing.hipotesis ?? {}).length > 0);
  const ejerciciosPorId = useMemo(() => new Map(allExercises.map(e => [e.id, e])), [allExercises]);
  const idsDelBloque = useMemo(
    () => [...new Set(mesoGroupsForTabs.flatMap(g => g.exercises.map(e => e.exerciseId)))],
    [mesoGroupsForTabs],
  );
  // Los «ejercicios nuevos» que sugieren la semana 1 reducida son los de la
  // norma (`ejerciciosNuevosDelBloque`: nunca hechos o no en más de 8 semanas),
  // contra los registros del atleta; antes se comparaba con las rutinas del
  // bloque anterior. El hook los cuenta con los registros que ya carga.
  const hipotesisDelBloque = useHipotesisDelBloque({
    meso: editing, mesocycles, athleteEmail: selectedEmail, exercises: allExercises, logs: athleteLogs,
    ejerciciosDelBloque: idsDelBloque,
    activo: !modoPlantilla && !!selectedEmail,
  });
  /** Los ejercicios de una zona en las rutinas del bloque, por su nombre (fila «Resultado» de la ficha). */
  const ejerciciosDeZona = useCallback((zona: ZonaIem): string[] => {
    const grupos = ZONA_POR_CLAVE[zona].grupos as readonly MuscleGroup[];
    const nombres: string[] = [];
    for (const we of mesoGroupsForTabs.flatMap(g => g.exercises)) {
      const ejercicio = ejerciciosPorId.get(we.exerciseId);
      const grupo = we.muscleGroup ?? ejercicio?.muscleGroup;
      if (ejercicio?.name && grupo && grupos.includes(grupo) && !nombres.includes(ejercicio.name)) nombres.push(ejercicio.name);
    }
    return nombres;
  }, [mesoGroupsForTabs, ejerciciosPorId]);

  // Semana 1 reducida: el recorte es por GRUPO (un 7 % menos, en series
  // enteras) y cae en ejercicios concretos, así que se calcula aquí, con todas
  // las rutinas del ciclo delante, y se guarda en el bloque: es lo que lee
  // `resolverEjercicioDelMeso` en la app del atleta. Se rehace solo cuando
  // cambian las rutinas, las estrellas o el interruptor.
  const planSemana1 = useMemo(() => {
    if (!editing?.semana1Reducida || mesoGroupsForTabs.length === 0) return null;
    const sinRecorte = { ...editing, semana1Reducida: false };
    return planDeSemana1Reducida(
      mesoGroupsForTabs.map(g => ({
        exercises: g.exercises.map(we => {
          const r = resolverEjercicioDelMeso(we, sinRecorte, 1);
          return { ...r, muscleGroup: r.muscleGroup ?? ejerciciosPorId.get(r.exerciseId)?.muscleGroup };
        }),
      })),
      editing.groups,
    );
  }, [editing, mesoGroupsForTabs, ejerciciosPorId]);
  const recorteGuardado = editing?.semana1Recorte;
  useEffect(() => {
    if (modoPlantilla || !editing || !planSemana1 || loadingMesoWorkouts) return;
    const ordenado = (o: Record<string, number>) => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
    if (ordenado(planSemana1) !== ordenado(recorteGuardado ?? {})) actualizarMeso({ semana1Recorte: planSemana1 });
  }, [planSemana1, recorteGuardado, modoPlantilla, loadingMesoWorkouts]); // eslint-disable-line react-hooks/exhaustive-deps
  const recorteDeSemana1 = Object.entries(planSemana1 ?? {})
    .map(([id, series]) => ({ nombre: ejerciciosPorId.get(id)?.name ?? 'Un ejercicio', series }));

  // Dos versiones del patrón a mano, y no es redundante:
  //  - `customCrudo` es lo que hay tecleado AHORA MISMO, tenga o no el número
  //    correcto de días — es lo que el calendario tiene que enseñar mientras
  //    el coach todavía está quitando y poniendo días, o el toggle parecería
  //    no hacer nada (volvería al automático en cada clic intermedio).
  //  - `customValido` es ese mismo patrón, pero solo cuando su longitud ya
  //    cuadra con las sesiones configuradas — el único que es seguro usar
  //    para generar rutinas, calcular frecuencias o guardar fechas reales.
  const customCrudo = editing?.customOffsets ? [...editing.customOffsets].sort((a, b) => a - b) : null;
  // Sigue comprobándose la longitud: un mesociclo guardado hace meses puede
  // traer un `customOffsets` que ya no cuadra porque el coach cambió las
  // sesiones desde el selector «Sesiones por ciclo», y asignar con un patrón
  // que no encaja descuadra las fechas. Lo que ya no pasa es que TOCAR el
  // calendario deje el patrón inválido: `toggleDiaCiclo` mueve `daysPerWeek`.
  const customValido = customCrudo && customCrudo.length === editing?.daysPerWeek ? customCrudo : null;

  // Lo que se enseña en «Orden del ciclo»: el reparto del meso o, si no tiene,
  // el que sigue de hecho su calendario.
  const repartoDeHecho = editing && !splitActual ? repartoImplicito(editing) : null;
  const ordenDelCiclo = splitActual
    ? { dayTypes: splitActual.dayTypes, propio: splitActual.propio }
    : repartoDeHecho ? { dayTypes: repartoDeHecho.dias.map(d => d?.tipo ?? DESCANSO), propio: false } : null;

  const offsetsAutomaticos = editing
    ? offsetsDeSesiones({
        sesiones: editing.daysPerWeek,
        cicloDias,
        offsetsDelSplit: splitActual ? offsetsDeSplit(splitActual) : undefined,
        repartirEnElCiclo: editing.cycleDays !== undefined,
      })
    : [];
  // Para generar/calcular: el patrón a mano solo cuenta si ya está completo.
  const offsetsCiclo = customValido ?? offsetsAutomaticos;
  // Para el calendario que se ve y se toca: el patrón a mano tal cual esté,
  // completo o no.
  const offsetsCalendario = customCrudo ?? offsetsAutomaticos;
  const tiposCiclo = customCrudo
    ? Array.from({ length: editing?.daysPerWeek ?? 0 }, (_, i) => `Sesión ${i + 1}`)
    : splitActual
      ? tiposDeEntrenamiento(splitActual)
      : Array.from({ length: editing?.daysPerWeek ?? 0 }, (_, i) => `Día ${i + 1}`);

  // Toca un día del calendario: lo añade o lo quita del patrón a mano. Elegir
  // un descanso o una sesión concretos es, a propósito, independiente de todo
  // lo demás (reparto, prioridad...) — solo dice CUÁNDO cae cada sesión, no
  // qué grupos entrena. Tocar el calendario deja de usar el reparto elegido
  // (splitId), porque un patrón elegido a mano ya no es ninguno de la lista.
  const toggleDiaCiclo = (dia: number) => {
    if (!editing) return;
    const actual = editing.customOffsets ?? offsetsAutomaticos;
    const yaEsta = actual.includes(dia);
    const siguiente = yaEsta ? actual.filter(d => d !== dia) : [...actual, dia].sort((a, b) => a - b);
    // Un mesociclo sin ningún día no existe: el último no se puede quitar.
    if (siguiente.length === 0) return;
    // El calendario ES el número de sesiones, no algo que tenga que cuadrar con
    // él. Antes `daysPerWeek` se quedaba fijo y marcar un día de más dejaba el
    // patrón «incompleto»: el botón de repartir se deshabilitaba y no se podía
    // pasar a Ejercicios hasta quitar otro día primero. Querer L-M-X, descanso,
    // V-S obligaba a hacerlo en el orden exacto que la pantalla admitía
    // (Dani, 10-09-2026).
    const updated: Mesocycle = {
      ...editing,
      customOffsets: siguiente,
      daysPerWeek: siguiente.length,
      splitId: undefined,
    };
    // Tocar el calendario descarta el reparto de la lista (`splitId`), y con él
    // hay que soltar su `cycleDays`: dejarlo puesto es lo que convertía «6
    // sesiones de lunes a sábado» en un ciclo rotativo de 6 días sin descanso
    // que se desplaza por el calendario vuelta tras vuelta. Si el patrón a mano
    // cabe en una semana, el ciclo vuelve a ser semanal; si no, dura lo justo
    // para contenerlo. Mismo criterio que el botón de «Sesiones por ciclo».
    const span = Math.max(...siguiente) + 1;
    if (editing.splitId) {
      updated.cycleDays = span <= 7 ? undefined : Math.max(span, editing.cycleDays ?? 0);
    } else if (span > (editing.cycleDays ?? 7)) {
      // El ciclo tiene que caber el patrón. Sin esto, bajar de 9 sesiones a 4
      // encogía el calendario a una semana (`diasDeCiclo` cae a 7 cuando no hay
      // `cycleDays`) y el día 9 que quedaba marcado se salía de la rejilla:
      // desaparecía de la vista y seguía contando al asignar fechas.
      updated.cycleDays = span;
    }
    setEditing(updated);
    scheduleAutoSave(updated);
    sincronizarFechasDelAtleta(updated);
  };

  // Reordena los días del reparto (o cambia sus descansos). Si el mesociclo
  // sigue un reparto de la lista, el primer cambio lo convierte en propio. Todo
  // lo que va por índice de sesión viaja con su día: la distribución, los
  // nombres, la vista previa y —si ya están generadas— las rutinas del atleta,
  // cuyas fechas se reescriben como al tocar el calendario.
  const reordenarCiclo = (cambio: (base: RepartoPropio) => Reordenacion) => {
    if (!editing) return;
    const catalogo = editing.splitId ? TRAINING_SPLITS.find(sp => sp.id === editing.splitId) : undefined;
    // Sin reparto (calendario tocado a mano): el que sigue de hecho.
    const base = editing.reparto ?? (catalogo ? repartoDesdeCatalogo(catalogo) : repartoImplicito(editing) ?? undefined);
    if (!base) return;
    const r = cambio(base);
    const perm = r.sesionAnterior;
    const updated = aplicarReordenacionAlMeso(editing, r);
    setEditing(updated);
    scheduleAutoSave(updated);
    setPreviewDays(prev => (prev.length === perm.length ? perm.map(o => prev[o]) : prev));

    const sesiones = mesoGroupsForTabs;
    const seMueven = perm.some((o, k) => o !== k);
    // En una plantilla las rutinas son `days`, y ya se han movido con su día.
    const rutinasCuadran = !modoPlantilla && sesiones.length === perm.length
      && sesiones.every((g, k) => g.dayIndex === k);
    if (seMueven && rutinasCuadran) {
      const nuevo = nuevoIndiceDeSesion(perm);
      queryClient.setQueryData<Workout[]>(['workouts'], prev => prev?.map(w =>
        w.mesocycleId === editing.id && w.dayIndex != null
          ? { ...w, dayIndex: nuevo.get(w.dayIndex) ?? w.dayIndex }
          : w));
      Promise.all(sesiones.flatMap(g =>
        g.workoutIds.map(id => updateWorkoutStrict(id, { dayIndex: nuevo.get(g.dayIndex!) }))))
        .catch(err => {
          console.error('[reordenarCiclo]', err);
          showToast('No se pudieron mover las rutinas con sus días. Vuelve a generar las rutinas.', 'error');
        })
        .finally(() => { void queryClient.invalidateQueries({ queryKey: ['workouts'] }); });
    }
    sincronizarFechasDelAtleta(updated, rutinasCuadran ? perm.map(o => sesiones[o]) : sesiones);
  };

  // «Usar este reparto» en la calculadora: queda como reparto propio, con su
  // calendario, y la distribución se recalcula ya (exacta: cada grupo en sus
  // días). Las rutinas que hubiera no se tocan: si ya no cuadran, la pestaña
  // lo avisa y se generan de nuevo.
  const [showCalculadora, setShowCalculadora] = useState(false);
  const aplicarRepartoPropio = (reparto: RepartoPropio, mensaje: string) => {
    if (!editing) return;
    const base: Mesocycle = {
      ...editing,
      reparto,
      ...camposDeCalendario(reparto),
      // Los nombres puestos a mano eran de las sesiones de antes.
      nombresSesion: undefined,
    };
    const updated: Mesocycle = { ...base, distribution: distribucionPara(base) };
    setEditing(updated);
    scheduleAutoSave(updated);
    showToast(mensaje, 'success');
  };
  const usarRepartoCalculado = (opcion: OpcionDeReparto) => {
    aplicarRepartoPropio(opcion.reparto, 'Reparto aplicado y distribución recalculada.');
    setShowCalculadora(false);
  };

  // «Mis repartos»: guardar el reparto propio con un nombre, usarlo en otro
  // mesociclo y borrarlo.
  const [nombreAGuardar, setNombreAGuardar] = useState<string | null>(null);
  const [guardandoReparto, setGuardandoReparto] = useState(false);
  const guardarRepartoActual = async () => {
    if (!editing?.reparto || nombreAGuardar === null) return;
    setGuardandoReparto(true);
    try {
      await guardarReparto(coachId, { ...editing.reparto, nombre: nombreAGuardar });
      await queryClient.invalidateQueries({ queryKey: ['repartosGuardados', coachId] });
      setNombreAGuardar(null);
      showToast('Guardado en Mis repartos.', 'success');
    } catch (err) {
      console.error('[guardarRepartoActual]', err);
      showToast('No se pudo guardar el reparto.', 'error');
    } finally {
      setGuardandoReparto(false);
    }
  };
  const borrarRepartoDeLaLista = async (r: RepartoGuardado) => {
    if (!await confirm(`¿Borrar «${r.nombre}» de Mis repartos? Los mesociclos que ya lo usan no cambian.`)) return;
    try {
      await borrarRepartoGuardado(r.id);
      await queryClient.invalidateQueries({ queryKey: ['repartosGuardados', coachId] });
    } catch (err) {
      console.error('[borrarRepartoDeLaLista]', err);
      showToast('No se pudo borrar el reparto.', 'error');
    }
  };

  // «Duración del split» con un reparto propio: alarga o acorta con descansos
  // al final. Si acortar cortaría una sesión, ese reparto ya no cabe y se suelta.
  const cambiarDuracionCiclo = (dias: number | undefined) => {
    if (!editing) return;
    if (!editing.reparto) { updateField('cycleDays', dias); return; }
    const ajustado = ajustarDiasDelReparto(editing.reparto, dias ?? 7);
    if (ajustado) { reordenarCiclo(() => sinMoverSesiones(ajustado)); return; }
    const updated: Mesocycle = { ...editing, reparto: undefined, cycleDays: dias };
    setEditing(updated);
    scheduleAutoSave(updated);
    showToast(`El reparto propio no cabe en ${dias ?? 7} días: se ha quitado.`, 'error');
  };

  const restablecerCalendario = () => {
    if (!editing) return;
    // `undefined` explícito, no quitar la clave: así `updateMesocycle` lo borra
    // de Firestore con `deleteField()` en vez de dejar el patrón viejo puesto.
    const resto: Mesocycle = { ...editing, customOffsets: undefined };
    setEditing(resto);
    scheduleAutoSave(resto);
    sincronizarFechasDelAtleta(resto);
  };

  const selectedAthlete = athletes.find(a => a.email === selectedEmail);

  // Solo para el e1RM alométrico de la pestaña «Cierre» — sexo (anamnesis) y
  // peso corporal, que esta pantalla no tenía en scope hasta ahora.
  const { sexo: sexoAtleta } = useAthleteProfileSignals(selectedEmail || undefined, coachId);
  const { logs: pesoLogsAtleta } = useAthleteWeight(selectedEmail || undefined);

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="pantalla space-y-6">
      <ConfirmDialog />
      <Dialog open={nombrePlantilla !== null} onClose={() => setNombrePlantilla(null)} size="s" title="Guardar como plantilla"
        footer={<>
          <Button variant="ghost" onClick={() => setNombrePlantilla(null)}>Cancelar</Button>
          <Button icon="check" loading={guardandoPlantilla} onClick={() => { void guardarComoPlantilla(); }}>Guardar plantilla</Button>
        </>}>
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); void guardarComoPlantilla(); }}>
          <Input label="Nombre de la plantilla" value={nombrePlantilla ?? ''}
            onChange={v => setNombrePlantilla(v.slice(0, 60))} />
          <p className="font-sans text-caption text-ink-2">
            Se copian los días, ejercicios, series, reps, RIR y la progresión. Las fechas y los registros del atleta no.
            La tendrás en Biblioteca › Entrenamiento para asignarla a otro cliente.
          </p>
        </form>
      </Dialog>
      <Dialog open={!!cambioDeBloque} onClose={() => cambioDeBloque?.cancelar()} size="s" title="Cambio de bloque"
        footer={cambioDeBloque && <>
          <Button variant="ghost" onClick={cambioDeBloque.cancelar}>Cancelar</Button>
          <Button variant="secondary" onClick={() => cambioDeBloque.seguir(false)}>Asignar sin quitar</Button>
          <Button onClick={() => cambioDeBloque.seguir(true)}>Quitar y asignar</Button>
        </>}>
        {cambioDeBloque && editing && (
          <div className="space-y-3 font-sans text-label text-ink">
            <p>
              Desde el {fechaCorta(editing.startDate > hoy ? editing.startDate : hoy, { dia: true })} el atleta tendría
              también estas sesiones, además de las de {nombreDeMeso(editing)}:
            </p>
            <ul className="space-y-1">
              {cambioDeBloque.grupos.map(g => (
                <li key={g.mesocycleId ?? 'sueltas'} className="font-mono text-caption text-ink-2">
                  {g.meso ? nombreDeMeso(g.meso) : g.mesocycleId ? 'Un bloque borrado' : 'Sesiones sueltas'} · {g.asignaciones.length} pendientes
                  · {fechaCorta(g.asignaciones[0].date)} → {fechaCorta(g.asignaciones[g.asignaciones.length - 1].date)}
                </li>
              ))}
            </ul>
            <p className="text-ink-2">«Quitar y asignar» borra solo esas sesiones pendientes; lo ya entrenado se queda.</p>
          </div>
        )}
      </Dialog>
      {/* Title + selector only in standalone mode */}
      {!athleteEmail && !modoPlantilla && (
        <>
          <div>
            <h1 className="font-sans font-bold text-display tracking-tight text-ink">Macrociclo</h1>
            <p className="text-ink-2 text-body-s mt-1">Diseña los mesociclos y genera rutinas reales para el atleta.</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-ink-2">person_search</span>
            <select
              value={selectedEmail}
              onChange={e => { setSelectedEmail(e.target.value); setEditing(null); setGenPhase('idle'); }}
              className="bg-raised border border-control-line text-ink font-sans text-title-s rounded-control px-3 py-2 focus:outline-none focus:border-accent min-w-[220px]"
            >
              <option value="">— Selecciona un atleta —</option>
              {athletes.map(a => (
                <option key={a.email} value={a.email}>{a.displayName} ({a.email})</option>
              ))}
            </select>
            {selectedAthlete && (
              <Avatar src={selectedAthlete.avatarUrl} name={selectedAthlete.displayName} className="w-8 h-8 rounded-full border border-hairline object-cover" />
            )}
          </div>
          {!selectedEmail && (
            <div className="text-center py-10 border border-dashed border-hairline rounded-surface">
              <span className="material-symbols-outlined text-display text-ink-3 block mb-3">calendar_view_month</span>
              <p className="text-ink-2 text-body-s">Selecciona un atleta para ver o crear sus mesociclos.</p>
            </div>
          )}
        </>
      )}

      {(selectedEmail || modoPlantilla) && (
        <>
        {!modoPlantilla && !editing && (
          <LoQueVeElAtleta assignments={asignacionesDelAtleta} mesos={mesocycles} hoy={hoy} workouts={allWorkouts} />
        )}
        <div className="flex flex-col xl:flex-row gap-6">

          {/* ── Left: list ── (una plantilla edita una sola etapa: no hay lista) */}
          <div className={`xl:w-64 flex-shrink-0 space-y-3 ${modoPlantilla ? 'hidden' : ''}`}>
            <button
              onClick={handleNew} disabled={creating}
              className="w-full flex items-center justify-center gap-2 py-3 bg-accent text-on-accent font-sans text-label font-bold uppercase tracking-wider rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow] disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-body-s">add</span>
              {creating ? 'Creando…' : 'Nuevo mesociclo'}
            </button>
            <button
              onClick={handleOpenTemplatePicker}
              className="w-full flex items-center justify-center gap-2 py-2 border border-hairline text-ink-2 font-sans text-caption font-bold uppercase tracking-wider rounded-control hover:border-accent/40 hover:text-accent-ink transition-[color,background-color,border-color,opacity,transform,box-shadow]"
            >
              <span className="material-symbols-outlined text-body-s">library_books</span>
              Usar plantilla
            </button>

            {loadingMeso && (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full rounded-surface" />
                <Skeleton className="h-12 w-full rounded-surface" />
              </div>
            )}
            {!loadingMeso && mesocycles.length === 0 && (
              <p className="text-center text-ink-2 font-sans text-label py-6">Sin mesociclos todavía.</p>
            )}

            {mesocycles.map(m => (
              <button
                key={m.id}
                onClick={() => { setEditing(m); setFechasMovidas(false); setEditorTab('progression'); setConfirmDelete(false); setGenPhase('idle'); setVolcado({ estado: 'idle', mensaje: '' }); setCalAtleta({ estado: 'idle', mensaje: '' }); }}
                className={`w-full text-left p-3 rounded-control border transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                  editing?.id === m.id
                    ? 'bg-surface border-accent-press ring-1 ring-inset ring-accent-press'
                    : 'border-hairline bg-surface hover:border-hairline'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono text-caption text-ink-2 uppercase tracking-wider truncate">{nombreDeMeso(m)}</span>
                  <span className="font-mono text-caption text-ink-2">{m.weeks} sem · {m.daysPerWeek} ses.</span>
                </div>
                <p className="text-ink text-label font-sans font-bold truncate">{m.objective || '(sin objetivo)'}</p>
                <p className="text-ink-2 text-caption font-mono ">{m.startDate}</p>
                <div className="flex items-center gap-2 mt-1">
                  {m.distribution && (
                    <span className="inline-flex items-center text-caption font-mono text-success">
                      <span className="material-symbols-outlined text-caption">grid_view</span>Distribución
                    </span>
                  )}
                </div>
                {/* En qué punto está cada bloque PARA EL ATLETA: borrador (no lo
                    ve), programado, en curso o terminado — con la misma cuenta
                    que su app (`utils/bloqueDelAtleta`). Antes solo salía
                    «Terminado», deducido de las fechas del bloque. */}
                {(() => {
                  const chip = chipDeEstado(estadoDelMeso(m, asignacionesDelAtleta, mesocycles, hoy));
                  return <div className="mt-1.5"><Badge tone={chip.tono}>{chip.texto}</Badge></div>;
                })()}
              </button>
            ))}
          </div>

          {/* ── Right: editor ── */}
          {editing ? (
            <div className="flex-1 min-w-0 space-y-4">

              {!modoPlantilla && <RespuestasDelAlta onboarding={athleteOnboarding} tema="entreno" />}

              {/* Mesocycle header */}
              <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-sans font-bold text-ink text-title-s truncate">{modoPlantilla ? (editing.name || 'Mesociclo de la plantilla') : nombreDeMeso(editing)}</h2>
                  <div className="flex items-center gap-3 flex-shrink-0">
                  {!modoPlantilla && (
                    <Button size="s" variant="ghost" icon="library_books" onClick={() => setNombrePlantilla(nombreDeMeso(editing))}
                      disabled={loadingMesoWorkouts}>
                      Guardar como plantilla
                    </Button>
                  )}
                  <span className={`font-sans text-label uppercase tracking-wider transition-colors ${
                    saveState === 'saved'  ? 'text-success' :
                    saveState === 'error'  ? 'text-danger' :
                    saveState === 'saving' ? 'text-accent-ink animate-pulse' : 'text-ink-2'
                  }`}>
                    {saveLabel}
                    {saveState === 'saved' && !modoPlantilla && (
                      <span className="normal-case tracking-normal text-ink-2">
                        {estadoDelMeso(editing, asignacionesDelAtleta, mesocycles, hoy).tipo === 'borrador'
                          ? ' · el atleta aún no lo ve'
                          : ' · lo verá al abrir la app'}
                      </span>
                    )}
                  </span>
                  </div>
                </div>

                {!modoPlantilla && (
                  <EstadoDelBloque
                    meso={editing}
                    mesos={mesocycles}
                    assignments={asignacionesDelAtleta}
                    hoy={hoy}
                    workouts={allWorkouts}
                    onQuitar={quitarSesiones}
                    fechasMovidas={fechasMovidas ? { onMover: moverSesiones, trabajando: moviendoFechas } : undefined}
                    activarYa={{ onActivar: activarYa, trabajando: moviendoFechas }}
                  />
                )}

                {/* Nombre del bloque. Antes no existía: un mesociclo solo era su
                    número, así que el desplegable de asignar era una lista de
                    «Meso #1» indistinguibles entre atletas. Vacío = se sigue
                    llamando «Meso #N» (ver nombreDeMeso). */}
                <div>
                  <label htmlFor="mesocyclemanager-nombre-del-mesociclo" className="block font-mono text-caption text-ink-2 uppercase mb-1">{modoPlantilla ? 'Nombre de la etapa' : 'Nombre del mesociclo'}</label>
                  <input id="mesocyclemanager-nombre-del-mesociclo"
                    type="text"
                    value={editing.name ?? ''}
                    onChange={e => updateField('name', e.target.value)}
                    placeholder={modoPlantilla ? 'Ej. Acumulación' : `Meso #${editing.number}`}
                    maxLength={60}
                    className="w-full bg-raised border border-control-line rounded-control px-3 py-2 text-body-s text-ink font-sans focus:outline-none focus:border-accent placeholder:text-ink-3"
                  />
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {!modoPlantilla && (<div>
                    <label htmlFor="mesocyclemanager-no-meso" className="block font-mono text-caption text-ink-2 uppercase mb-1">Nº Meso</label>
                    <input id="mesocyclemanager-no-meso" type="number" min={1}
                      value={editing.number}
                      onChange={e => updateField('number', parseInt(e.target.value) || 1)}
                      className="w-full bg-raised border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:border-accent"
                    />
                  </div>)}
                  <div>
                    <label htmlFor="mesocyclemanager-semanas" className="block font-mono text-caption text-ink-2 uppercase mb-1">Semanas</label>
                    <input id="mesocyclemanager-semanas" type="number" min={1} max={16}
                      value={editing.weeks}
                      onChange={e => updateField('weeks', parseInt(e.target.value) || 1)}
                      onBlur={podarSemanasSobrantes}
                      className="w-full bg-raised border border-control-line rounded-control px-3 py-2 text-title-s text-ink font-mono focus:outline-none focus:border-accent"
                    />
                  </div>
                  {!modoPlantilla && (<div>
                    <Input
                      label="Fecha inicio"
                      type="date"
                      value={editing.startDate}
                      // Solo se guarda una fecha de calendario real. El campo
                      // nativo pasa por cadena vacía mientras se teclea y deja
                      // meter años de 5 cifras: si eso llega a `startDate`, el
                      // primer `new Date(startDate).toISOString()` de cualquier
                      // pantalla peta con «Invalid time value» (ErrorBoundary).
                      onChange={v => { if (esFechaIso(v)) updateField('startDate', v); }}
                    />
                    {cicloDias === 7 && editing.startDate && diaSemanaDe(editing.startDate) !== 1 && (
                      <p className="mt-1 font-sans text-caption text-warning/90 leading-snug">
                        El microciclo es semanal y empieza en {NOMBRE_DIA[diaSemanaDe(editing.startDate)]}: los días de
                        entreno y de descanso se repetirán desde ahí, el descanso no caerá en domingo.{' '}
                        <button
                          type="button"
                          className="underline font-bold"
                          onClick={() => updateField('startDate', lunesMasCercano(editing.startDate))}
                        >
                          Empezar el lunes ({lunesMasCercano(editing.startDate).slice(8)}/{lunesMasCercano(editing.startDate).slice(5, 7)})
                        </button>
                      </p>
                    )}
                  </div>)}
                  <div className="col-span-2 lg:col-span-4">
                    <span className="block font-mono text-caption text-ink-2 uppercase mb-1">Sesiones por ciclo</span>
                    <div className="flex gap-1 overflow-x-auto hide-scrollbar pb-1">
                      {[2,3,4,5,6,7,8,9,10].map(d => (
                        <button key={d} onClick={() => {
                            if (!editing) return;
                            const split = repartoDelMesociclo(editing);
                            const clearsSplit = split && sesionesDeSplit(split) !== d;
                            const updated = {
                              ...editing,
                              daysPerWeek: d,
                              ...(clearsSplit ? { splitId: undefined, reparto: undefined, cycleDays: undefined } : {}),
                              // Un ciclo no puede tener menos días que sesiones.
                              ...(editing.cycleDays !== undefined && editing.cycleDays < d ? { cycleDays: d } : {}),
                            };
                            setEditing(updated);
                            scheduleAutoSave(updated);
                          }}
                          className={`w-11 h-11 flex-shrink-0 rounded-control font-mono text-label font-bold transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                            editing.daysPerWeek === d ? 'bg-accent text-on-accent' : 'bg-raised text-ink-2 hover:bg-raised'
                          }`}
                        >{d}</button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Duración del microciclo. Es lo que permite frecuencias que no
                    caben en una semana: entrenar un grupo cada 5 días son 1,4
                    veces por semana, y la frecuencia de 1,5 son tres sesiones
                    cada 14 días. Sin tocarlo, el ciclo es la semana de siempre
                    y nada cambia respecto a los mesociclos ya creados. */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Duración del split</span>
                    <span className="font-mono text-caption text-ink-3">
                      {editing.cycleDays === undefined
                        ? 'Semanal (7 días)'
                        : cicloDias % 7 === 0
                          ? `${cicloDias} días · ${cicloDias / 7} semanas alternas`
                          : `${cicloDias} días · rotativo`}
                    </span>
                  </div>
                  <div className="flex gap-1 items-center overflow-x-auto hide-scrollbar pb-1">
                    <button
                      onClick={() => cambiarDuracionCiclo(undefined)}
                      className={`px-3 h-11 flex-shrink-0 rounded-control font-mono text-label font-bold transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                        editing.cycleDays === undefined ? 'bg-accent text-on-accent' : 'bg-raised text-ink-2 hover:text-ink'
                      }`}
                    >Semanal</button>
                    {[3, 4, 5, 6, 8, 9, 10, 12, 14].filter(d => d >= editing.daysPerWeek).map(d => (
                      <button
                        key={d}
                        onClick={() => cambiarDuracionCiclo(d)}
                        className={`w-11 h-11 flex-shrink-0 rounded-control font-mono text-label font-bold transition-[color,background-color,border-color,opacity,transform,box-shadow] ${
                          editing.cycleDays === d ? 'bg-accent text-on-accent' : 'bg-raised text-ink-2 hover:text-ink'
                        }`}
                      >{d}</button>
                    ))}
                  </div>
                  {/* La duda razonable: arriba se pide «Semanas» y aquí «cada
                      cuánto se repite el patrón». No son lo mismo — las semanas
                      son cuánto dura el bloque, esto es cada cuánto vuelve a
                      empezar el patrón dentro de él. Se dice con los números
                      puestos para que no haya que deducirlo. */}
                  {editing.cycleDays !== undefined && (
                    <p className="font-mono text-caption text-accent-ink">
                      {editing.weeks} semanas de bloque ÷ ciclo de {cicloDias} días ={' '}
                      {vueltasDelCiclo(editing.weeks, cicloDias)} vueltas ·{' '}
                      {vueltasDelCiclo(editing.weeks, cicloDias) * editing.daysPerWeek} sesiones en total
                    </p>
                  )}
                  {editing.cycleDays !== undefined && (
                    <p className="font-sans text-caption text-ink-3 leading-relaxed">
                      {cicloDias % 7 === 0
                        ? `Ciclo de ${cicloDias / 7} semanas: los días de entrenamiento siguen siendo los mismos de cada semana, lo que cambia es qué toca cada día. Es lo que permite entrenar un grupo 2 veces una semana y 3 la siguiente — frecuencia 2,5.`
                        : `Ciclo rotativo de ${cicloDias} días: los días de entrenamiento se mueven por el calendario (no se entrena «los lunes», se entrena «el día 1 del ciclo»). Da frecuencias como 1,4 o 1,75 por grupo.`}
                      {' '}El volumen sigue configurándose por SEMANA; la vuelta entera moverá {cicloDias / 7 === 1 ? 'ese mismo' : `${(cicloDias / 7).toLocaleString('es-ES')}×`} volumen.
                    </p>
                  )}
                  {/* Ciclo más corto que una semana y con sesión TODOS sus días:
                      no queda hueco de descanso, así que el patrón se corre un
                      día por el calendario en cada vuelta (sesiones en domingo,
                      días que aún no llegan pintados de rojo). Casi siempre es un
                      `cycleDays` que se quedó de un split ya cambiado. */}
                  {!splitActual && editing.cycleDays !== undefined && editing.cycleDays < 7 && editing.cycleDays <= editing.daysPerWeek && (
                    <div className="flex items-start gap-2 px-3 py-2 bg-warning/10 border border-warning/30 rounded-surface">
                      <Icon name="warning" size="s" className="text-warning flex-shrink-0 mt-px" />
                      <div className="space-y-1">
                        <p className="font-sans text-caption text-warning leading-relaxed">
                          Ciclo de {cicloDias} días con {editing.daysPerWeek} sesiones: no queda día de descanso, así que las sesiones se desplazan por el calendario en cada vuelta (caen en domingo y van corriéndose de día). Si querías {editing.daysPerWeek} sesiones fijas de lunes a {['', '', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][editing.daysPerWeek] ?? 'sábado'}, el ciclo tiene que ser semanal.
                        </p>
                        <button
                          type="button"
                          className="font-sans text-caption font-bold text-warning underline"
                          onClick={() => cambiarDuracionCiclo(undefined)}
                        >
                          Hacerlo semanal (descanso el 7.º día)
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Tipo de bloque (17-11-2026): sustituye al texto «Objetivo» y al
                    desplegable «Tipo (calendario)». `objective` y `phaseType`
                    se siguen escribiendo, derivados del tipo. */}
                <TipoDeBloqueSelector
                  meso={editing}
                  onCambiar={actualizarMeso}
                  onBajarAMantener={bajarElRestoAMantener}
                  onDeshacerMantener={deshacerMantener}
                />

                {/* Semana de descarga — el mismo dato que «Descarga» en la barra de
                    semanas de Ejercicios: mitad de series esa semana de ciclo
                    (`semanasDescarga`), y de ahí salen el marcador ▼ del
                    carril Entrenamiento y el aviso «revisión en semana de
                    descarga». El número es la S de la barra de semanas; apagar
                    el interruptor quita todas las descargas del bloque. Un
                    bloque antiguo con solo la marca del calendario sale
                    encendido (el calendario la pinta) y pasa a recortar en
                    cuanto se mueve el número. */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => cambiarDescargaCabecera(descargaCabecera !== undefined ? undefined : vueltasDelCiclo(editing.weeks, cicloDias))}
                    className={`relative w-10 h-5.5 rounded-full flex-shrink-0 transition-colors ${descargaCabecera !== undefined ? 'bg-accent' : 'bg-inset'}`}
                    style={{ padding: 3 }}
                    aria-pressed={descargaCabecera !== undefined}
                  >
                    <span className="block w-4 h-4 rounded-full bg-ink transition-transform duration-200" style={{ transform: descargaCabecera !== undefined ? 'translateX(18px)' : 'translateX(0)' }} />
                  </button>
                  <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Incluye semana de descarga</span>
                  {descargaCabecera !== undefined && (
                    <div className="flex items-center gap-1.5">
                      <span className="font-sans text-caption text-ink-3">en la semana</span>
                      <input
                        type="number" min={1} max={vueltasDelCiclo(editing.weeks, cicloDias)}
                        value={descargaCabecera}
                        onChange={e => cambiarDescargaCabecera(Math.min(vueltasDelCiclo(editing.weeks, cicloDias), Math.max(1, parseInt(e.target.value) || 1)))}
                        className="w-14 bg-raised border border-control-line rounded-control px-2 py-1 text-center text-caption text-ink font-mono focus:outline-none focus:border-accent"
                      />
                      {(editing.semanasDescarga ?? []).length > 1 && (
                        <span className="font-sans text-caption text-ink-3">
                          y {(editing.semanasDescarga ?? []).filter(s => s !== descargaCabecera).map(s => `S${s}`).join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Semana del cuestionario de cierre (18-11-2026). Semana de
                    ciclo, como la descarga. Sin tocar = la última (no se
                    guarda nada, así sigue siéndolo si el bloque se alarga).
                    Solo mueve el cuestionario de CIERRE (el que lleva señales
                    `meso_end.*`); las mediciones y el resto de «última semana»
                    siguen al final del bloque (Dani, 18-11): `semanaPedida`
                    y `esCuestionarioDeCierre` en utils/cicloRevision.ts. */}
                {(() => {
                  const vueltasBloque = vueltasDelCiclo(editing.weeks, cicloDias);
                  const semanaCierre = Math.min(vueltasBloque, editing.semanaDeCierre ?? vueltasBloque);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label htmlFor="semana-cierre" className="font-sans text-caption text-ink-3">Cuestionario de cierre en la semana</label>
                      <input
                        id="semana-cierre"
                        type="number" min={1} max={vueltasBloque}
                        value={semanaCierre}
                        onChange={e => {
                          const n = Math.min(vueltasBloque, Math.max(1, parseInt(e.target.value) || 1));
                          actualizarMeso({ semanaDeCierre: n === vueltasBloque ? undefined : n });
                        }}
                        className="w-14 bg-raised border border-control-line rounded-control px-2 py-1 text-center text-caption text-ink font-mono focus:outline-none focus:border-accent"
                      />
                      <span className="font-sans text-caption text-ink-3">
                        {semanaCierre === vueltasBloque ? '(la última)' : '· las mediciones, siempre al final'}
                      </span>
                    </div>
                  );
                })()}

                <Semana1Reducida
                  activa={!!editing.semana1Reducida}
                  motivo={modoPlantilla ? null : hipotesisDelBloque.sugerenciaSemana1.motivo}
                  recorte={recorteDeSemana1.map(r => `${r.nombre} −${r.series}`)}
                  conRutinas={mesoGroupsForTabs.some(g => g.exercises.length > 0)}
                  onCambiar={activa => actualizarMeso(alCambiarSemana1(editing, activa))}
                />
              </div>

              {/* Hipótesis del bloque: una ficha por zona con estrella, encima
                  de las pestañas. En una plantilla no hay atleta, así que no
                  hay hipótesis; un bloque anterior a los tipos las enseña en
                  cuanto se le elige uno. */}
              {!modoPlantilla && conHipotesis && (
                <FichasDeHipotesis
                  meso={editing}
                  propuesta={hipotesisDelBloque.propuesta}
                  mesoAnterior={hipotesisDelBloque.mesoAnterior}
                  anterior={hipotesisDelBloque.anterior}
                  enCurso={hipotesisDelBloque.enCurso}
                  referencia={hipotesisDelBloque.referencia}
                  cargando={hipotesisDelBloque.cargando}
                  motivoSinCifras={hipotesisDelBloque.motivoSinCifras}
                  mapa={hipotesisDelBloque.mapa}
                  ejerciciosDeZona={ejerciciosDeZona}
                  minutosDeSesion={athleteOnboarding?.sessionMaxMinutes}
                  nivel={athleteLevel}
                  nombreAtleta={nombreDeTrato(selectedAthlete) || athleteName?.split(' ')[0]}
                  onCambiar={actualizarMeso}
                />
              )}

              {/* Tab bar — subrayado oro (ui/Tabs), igual que el resto de la app.
                  Antes era una píldora rellena local, la única pantalla que no
                  usaba la primitiva compartida; el mockup de Fase 3 confirma el
                  subrayado como fuente de verdad para esta zona también. */}
              <Tabs
                label="Pestañas del editor de mesociclo"
                value={editorTab}
                onChange={id => { setEditorTab(id as EditorTab); if (id !== 'distribution') setGenPhase('idle'); setVolcado({ estado: 'idle', mensaje: '' }); }}
                items={([
                  { id: 'progression',  label: 'Volumen',      icon: 'trending_up' },
                  { id: 'draft',        label: 'Draft',        icon: 'checklist' },
                  { id: 'distribution', label: 'Distribución', icon: 'grid_view' },
                  { id: 'exercises',    label: 'Ejercicios',   icon: 'fitness_center' },
                  { id: 'cierre',       label: 'Cierre',       icon: 'monitoring' },
                  { id: 'seguimiento',  label: 'Seguimiento CDG', icon: 'insights' },
                // En una plantilla no hay atleta: ni draft con su material, ni cierre, ni seguimiento.
                ] as TabItem[]).filter(t => !modoPlantilla || (t.id !== 'draft' && t.id !== 'cierre' && t.id !== 'seguimiento'))}
              />

              {/* ── Progresión y volumen ── */}
              {editorTab === 'progression' && (
                <ProgressionView
                  editing={editing}
                  mesocycles={mesocycles}
                  onUpdateGroup={updateGroup}
                  onApplySuggestion={applyVolumeSuggestion}
                  landmarks={volumeLandmarks}
                  athleteLevel={athleteLevel}
                  athleteEmail={selectedEmail}
                  coachId={coachId}
                />
              )}

              {/* ── Draft de ejercicios ── */}
              {editorTab === 'draft' && (
                <DraftEjercicios
                  groups={editing.groups}
                  draft={editing.draft}
                  draftMaquinas={editing.draftMaquinas}
                  exercises={allExercises}
                  logs={cierreLogs}
                  rutinasDelCoach={allWorkouts}
                  material={athleteEquipment}
                  vetados={[...athleteHatedExercises, ...(athleteInjuries ? [athleteInjuries] : [])]}
                  maquinas={maquinasDelAtleta?.catalogo ?? []}
                  maquinasPropias={maquinasDelAtleta?.propias ?? []}
                  onChange={(draft, draftMaquinas) => actualizarMeso({ draft, draftMaquinas })}
                  coachId={coachId}
                />
              )}

              {/* ── Distribución ── */}
              {editorTab === 'distribution' && (
                <div className="space-y-4">

                  {/* === Normal view (idle / loading) === */}
                  {(genPhase === 'idle' || genPhase === 'loading') && (
                    <>
                      {/* Notice: predefined days from template */}
                      {(editing.days?.length ?? 0) > 0 && (
                        <div className="flex items-center gap-2 bg-data/5 border border-data/20 rounded-surface p-3 mb-2">
                          <span className="material-symbols-outlined text-data text-body-s flex-shrink-0">fitness_center</span>
                          <p className="font-mono text-caption text-data">
                            Entrenamiento prediseñado: {editing.days!.length} días · {editing.days!.reduce((s, d) => s + d.exercises.length, 0)} ejercicios. El generador los usará en vez de auto-sugerir.
                          </p>
                        </div>
                      )}

                      {/* Calculadora: del «quiero el pecho a 1,5 y el dorsal a 2» a
                          repartos concretos que lo cumplen. */}
                      <div className="flex items-center justify-between gap-3 flex-wrap rounded-surface border border-hairline bg-raised px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="font-sans text-label text-ink">
                            {editing.reparto ? `Reparto propio: ${editing.reparto.nombre}` : '¿Sabes cuántas veces quieres tocar cada grupo?'}
                          </p>
                          <p className="font-sans text-caption text-ink-3">
                            {editing.reparto?.frecuencias
                              ? 'Calculado por frecuencias. Puedes recalcularlo o reordenar sus días abajo.'
                              : 'Pon la frecuencia de cada grupo y los días, y la app te propone repartos que la cumplen.'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {editing.reparto && nombreAGuardar === null && (
                            <button
                              type="button"
                              onClick={() => setNombreAGuardar(editing.reparto!.nombre)}
                              className="flex items-center gap-2 px-3 py-2 bg-raised border border-hairline text-ink-2 font-sans text-label font-bold rounded-control hover:text-ink hover:border-strong transition-colors"
                            >
                              <Icon name="bookmark_add" size="s" />
                              Guardar en Mis repartos
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowCalculadora(true)}
                            className="flex items-center gap-2 px-3 py-2 bg-accent/10 border border-accent/40 text-accent-ink font-sans text-label font-bold rounded-control hover:bg-accent/20 transition-colors"
                          >
                            <Icon name="calculate" size="s" />
                            Calcular por frecuencias
                          </button>
                        </div>
                        {nombreAGuardar !== null && (
                          <form
                            className="w-full flex items-end gap-2 flex-wrap"
                            onSubmit={e => { e.preventDefault(); void guardarRepartoActual(); }}
                          >
                            <div className="flex-1 min-w-[200px]">
                              <Input
                                label="Nombre en Mis repartos"
                                value={nombreAGuardar}
                                onChange={setNombreAGuardar}
                                placeholder="Ej. PPL pecho 1,5 · 5 días"
                              />
                            </div>
                            <Button type="submit" icon="check" loading={guardandoReparto} disabled={!nombreAGuardar.trim()}>Guardar</Button>
                            <Button type="button" variant="ghost" onClick={() => setNombreAGuardar(null)}>Cancelar</Button>
                          </form>
                        )}
                      </div>

                      {repartosGuardados.length > 0 && (
                        <div className="space-y-2">
                          <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Mis repartos</span>
                          <div className="flex flex-wrap gap-2">
                            {repartosGuardados.map(r => {
                              const sesiones = r.dias.filter(Boolean).length;
                              return (
                                <div key={r.id} className="flex items-stretch rounded-control border border-hairline bg-raised hover:border-accent/40 transition-colors">
                                  <button
                                    type="button"
                                    onClick={() => aplicarRepartoPropio(repartoDeGuardado(r), `«${r.nombre}» aplicado y distribución recalculada.`)}
                                    className="px-3 py-2 text-left font-sans text-label text-ink-2 hover:text-ink flex flex-col items-start gap-0.5"
                                  >
                                    <span>{r.nombre}</span>
                                    <span className="font-mono text-caption opacity-70">{r.dias.length} d · {sesiones} sesiones</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void borrarRepartoDeLaLista(r)}
                                    aria-label={`Borrar ${r.nombre} de Mis repartos`}
                                    className="px-2 text-ink-3 hover:text-danger border-l border-hairline transition-colors"
                                  >
                                    <Icon name="close" size="s" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {showCalculadora && (
                        <CalculadoraRepartoSheet
                          editing={editing}
                          onClose={() => setShowCalculadora(false)}
                          onUsar={usarRepartoCalculado}
                        />
                      )}

                      {/* Reparto de días — plantillas Torso/Pierna/Push/Pull filtradas por daysPerWeek */}
                      <div className="space-y-2">
                        <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">
                          Reparto ({editing.daysPerWeek} sesiones por ciclo)
                        </span>
                        {getSplitsForDays(editing.daysPerWeek).length === 0 ? (
                          <p className="font-sans text-caption text-ink-3">Sin plantillas de reparto para {editing.daysPerWeek} sesiones — la distribución repartirá los grupos libremente.</p>
                        ) : (() => {
                          const recommended = recommendSplit(editing.groups, editing.daysPerWeek);
                          return (
                            <div className="flex flex-wrap gap-2">
                              {getSplitsForDays(editing.daysPerWeek).map(split => {
                                const isRecommended = recommended?.id === split.id;
                                return (
                                  <button
                                    key={split.id}
                                    onClick={() => {
                                      // Elegir un reparto fija su calendario: un
                                      // rotativo de 5 días trae su ciclo puesto,
                                      // uno semanal vuelve a los 7 de siempre.
                                      const quitando = editing.splitId === split.id;
                                      // Un reparto semanal deja `cycleDays` sin
                                      // poner, que es lo que significa
                                      // «Semanal»: escribirle un 7 apagaba la
                                      // píldora, encendía la del 7 y además
                                      // cambiaba el reparto de sesiones, porque
                                      // `repartirEnElCiclo` mira si hay valor,
                                      // no cuál es (Dani, 10-09-2026).
                                      const ciclo = cicloDeSplit(split);
                                      const updated: Mesocycle = {
                                        ...editing,
                                        // Elegir uno de la lista sustituye al reparto propio.
                                        reparto: undefined,
                                        splitId: quitando ? undefined : split.id,
                                        cycleDays: quitando || ciclo === 7 ? undefined : ciclo,
                                        // Un reparto de la lista trae su propio calendario —
                                        // pisa cualquier patrón que el coach hubiera tocado a mano.
                                        customOffsets: undefined,
                                      };
                                      setEditing(updated);
                                      scheduleAutoSave(updated);
                                    }}
                                    className={`px-3 py-2 rounded-control border font-sans text-label text-left transition-[color,background-color,border-color,opacity,transform,box-shadow] flex items-center gap-2 ${
                                      editing.splitId === split.id && !editing.reparto
                                        ? 'bg-accent border-accent-press text-on-accent'
                                        : 'bg-raised border-hairline text-ink-2 hover:border-accent/40 hover:text-ink'
                                    }`}
                                  >
                                    <span className="flex flex-col items-start gap-0.5">
                                      <span>{split.label}</span>
                                      <span className="font-mono text-caption opacity-70">
                                        {cicloDeSplit(split)} d · hasta {formateaFrecuencia(frecuenciaMaximaDeSplit(split))}×/sem por grupo
                                      </span>
                                    </span>
                                    {isRecommended && (
                                      <span
                                        title="Recomendado según tu volumen/prioridad configurados"
                                        className={`font-mono text-caption px-1.5 py-0.5 rounded-full border ${
                                          editing.splitId === split.id && !editing.reparto
                                            ? 'border-accent text-accent-ink'
                                            : 'border-data/40 text-data'
                                        }`}
                                      >
                                        ★ Recomendado
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>

                      {/* El calendario hace concreto el número de «duración del
                          ciclo»: sin verlo, «14 días» no dice si se entrena de
                          lunes a viernes las dos semanas o diez días seguidos. */}
                      <CalendarioCiclo
                        cicloDias={cicloDias}
                        offsets={offsetsCalendario}
                        tipos={tiposCiclo}
                        sesiones={editing.daysPerWeek}
                        personalizado={!!customCrudo || !!editing.reparto}
                        onToggleDay={editing.reparto ? undefined : toggleDiaCiclo}
                        onRestablecer={customCrudo ? restablecerCalendario : undefined}
                        fechaInicio={editing.startDate}
                      />
                      {/* Orden de los días del reparto: empezar por Pierna,
                          mover un descanso… Lo que ya está repartido (y las
                          rutinas, si las hay) viaja con su día. */}
                      {ordenDelCiclo && (
                        <OrdenDelCiclo
                          dayTypes={ordenDelCiclo.dayTypes}
                          propio={ordenDelCiclo.propio}
                          fechaInicio={editing.startDate}
                          onMover={(i, dir) => reordenarCiclo(base => (base.dias[i] ? moverSesionDelReparto : moverDiaDelReparto)(base, i, dir))}
                          onEmpezarPor={i => reordenarCiclo(base => empezarRepartoPor(base, i))}
                          onAnadirDescanso={() => reordenarCiclo(base => sinMoverSesiones(ajustarDiasDelReparto(base, base.dias.length + 1)!))}
                          onQuitarDescanso={i => reordenarCiclo(base => sinMoverSesiones(quitarDescanso(base, i)))}
                        />
                      )}
                      {calAtleta.estado !== 'idle' && (
                        <p
                          role="status"
                          className={`font-mono text-caption ${
                            calAtleta.estado === 'error' ? 'text-danger'
                            : calAtleta.estado === 'aviso' ? 'text-warning'
                            : calAtleta.estado === 'hecho' ? 'text-success'
                            : 'text-ink-2'
                          }`}
                        >
                          {calAtleta.estado === 'hecho' ? '✓ ' : ''}{calAtleta.mensaje}
                        </p>
                      )}

                      {/* Distribution controls */}
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={handleGenerateDistribution}
                          disabled={!!customCrudo && !customValido}
                          className="flex items-center gap-2 px-4 py-3 bg-accent text-on-accent font-sans text-label font-bold uppercase tracking-wider rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow] disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <span className="material-symbols-outlined text-body-s">shuffle</span>
                          Distribución Automática
                        </button>
                        {/* Solo puede pasar con un mesociclo guardado antes: el
                            coach cambió «Sesiones por ciclo» y dejó puesto un
                            calendario a mano de otra cantidad. Tocar el
                            calendario ya no deja el bloque en este estado. */}
                        {customCrudo && !customValido && (
                          <span className="font-sans text-label text-warning">
                            El calendario a mano tiene {customCrudo.length} día{customCrudo.length === 1 ? '' : 's'} y
                            el bloque {editing.daysPerWeek} sesiones. Ajusta uno de los dos, o vuelve al automático.
                          </span>
                        )}
                        {editing.distribution && isStale(editing, editing.distribution) && (
                          <div className="flex items-center gap-2 px-3 py-2 bg-warning/10 border border-warning/30 rounded-surface">
                            <span className="material-symbols-outlined text-body-s text-warning">warning</span>
                            <span className="font-sans text-label text-warning">
                              El volumen o los días cambiaron — recalcula para actualizar
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Weekly grid */}
                      {editing.distribution ? (
                        <div className="space-y-3">
                          {(() => {
                            const dias = editing.distribution!.days;
                            const choques = gruposEnDiasSeguidos(dias, { offsets: offsetsCiclo, cicloDias });
                            const choquesDeSesion = choquesPorSesion(choques, offsetsCiclo, dias.length);
                            return (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <SegmentedControl
                                    label="Vista de la distribución"
                                    className="w-[220px] flex-shrink-0 whitespace-nowrap"
                                    value={vistaDistribucion}
                                    onChange={cambiarVistaDistribucion}
                                    options={[{ value: 'dias', label: 'Por días' }, { value: 'semana', label: 'Semana' }]}
                                  />
                                  <span className="font-mono text-caption text-ink-3">
                                    {vistaDistribucion === 'dias' ? 'Arrastra ⋮⋮ para ordenar o cambiar de día' : 'Pulsa una celda para cambiarla; arrástrala para moverla de día'}
                                    {iemPorSerie && ' · IEM estimado con tus rutinas'}
                                  </span>
                                </div>
                                {vistaDistribucion === 'semana' ? (
                                  <DistribucionSemana
                                    days={dias}
                                    offsets={offsetsCiclo}
                                    nombres={dias.map((d, i) => nombrePropioDeSesion(editing.nombresSesion, i) ?? d.dayType ?? '')}
                                    cicloDias={cicloDias}
                                    choques={choques}
                                    iemPorSerie={iemPorSerie}
                                    onSeriesChange={updateAssignmentSeries}
                                    onRemove={removeAssignment}
                                    onAdd={addGroupToDay}
                                    onMove={moveAssignment}
                                  />
                                ) : (
                                  <div className="flex flex-wrap gap-3">
                                    {dias.map((day, i) => (
                                      <DayCard
                                        key={i}
                                        day={day}
                                        dayIdx={i}
                                        offsets={offsetsCiclo}
                                        onSeriesChange={(aIdx, series) => updateAssignmentSeries(i, aIdx, series)}
                                        onRemove={aIdx => removeAssignment(i, aIdx)}
                                        onReorder={(desde, hasta) => reorderAssignment(i, desde, hasta)}
                                        onRecibir={desde => moveAssignment(desde.dia, desde.idx, i)}
                                        onAddGroup={group => addGroupToDay(i, group)}
                                        nombrePropio={nombrePropioDeSesion(editing.nombresSesion, i)}
                                        onRename={nombre => actualizarMeso({
                                          nombresSesion: conNombreDeSesion(editing.nombresSesion, i, nombre, editing.daysPerWeek),
                                        })}
                                        choques={choquesDeSesion[i]}
                                        iemPorSerie={iemPorSerie}
                                      />
                                    ))}
                                  </div>
                                )}
                              </>
                            );
                          })()}

                          {/* Frecuencia semanal — la otra variable del reparto, junto
                              al volumen: cuántas veces por semana se toca cada grupo.
                              El repartidor ya la decide por dentro (sessionCount) pero
                              no la decía en ninguna parte. */}
                          {(() => {
                            const frecuencia = frecuenciaSemanal(editing.distribution!.days, cicloDias);
                            const choques = gruposEnDiasSeguidos(editing.distribution!.days, { offsets: offsetsCiclo, cicloDias });
                            if (frecuencia.length === 0) return null;
                            return (
                              <div className="bg-surface border border-hairline rounded-surface px-4 py-3 space-y-2">
                                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                                  <span className="font-mono text-caption text-ink-2 uppercase tracking-wider">Frecuencia por grupo</span>
                                  <span className="font-mono text-caption text-ink-3">veces por semana, contando el ciclo entero</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {frecuencia.map(f => (
                                    <span
                                      key={f.group}
                                      title={`${f.veces} ${f.veces === 1 ? 'sesión' : 'sesiones'} por ciclo (día${f.dias.length > 1 ? 's' : ''} ${f.dias.map(d => (offsetsCiclo[d] ?? d) + 1).join(', ')}) · ${formateaFrecuencia(f.porSemana)} por semana`}
                                      className="inline-flex items-center gap-1 rounded-chip border border-hairline bg-raised px-2 py-0.5 font-mono text-caption text-ink-2"
                                    >
                                      {MUSCLE_LABELS_SHORT[f.group]}
                                      <strong className="text-ink tabular-nums">{formateaFrecuencia(f.porSemana)}</strong>
                                      <span className="text-ink-3">/sem</span>
                                    </span>
                                  ))}
                                </div>
                                {choques.length > 0 && (
                                  <div className="flex items-start gap-2">
                                    <Icon name="warning" size="s" className="text-warning flex-shrink-0 mt-px" />
                                    <p className="font-sans text-caption text-warning leading-relaxed">
                                      En días seguidos: {choques.map(c => `${MUSCLE_LABELS[c.group]} (día ${c.dias[0] + 1} y día ${c.dias[1] + 1}${c.entreVueltas ? ', entre vuelta y vuelta' : ''})`).join(', ')}.
                                      Son fechas consecutivas para el atleta — revisa si le da tiempo a recuperar.
                                    </p>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          <div className="bg-surface border border-hairline rounded-surface px-4 py-3 flex flex-wrap gap-4 items-center justify-between">
                            <div className="flex items-center gap-4">
                              <div>
                                <span className="font-mono text-caption text-ink-2 uppercase block">Series totales</span>
                                <span className="font-mono font-bold text-title-m text-ink">
                                  {editing.distribution.days.reduce((s, d) => s + d.totalSeries, 0)}
                                </span>
                              </div>
                              <div>
                                <span className="font-mono text-caption text-ink-2 uppercase block">Sesiones activas</span>
                                <span className="font-mono font-bold text-title-m text-ink">
                                  {editing.distribution.days.filter(d => d.assignments.length > 0).length}/{editing.daysPerWeek}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono text-caption text-ink-3">
                              Generado {new Date(editing.distribution.generatedAt).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-10 border border-dashed border-hairline rounded-surface">
                          <span className="material-symbols-outlined text-display text-ink-3 block mb-2">grid_view</span>
                          <p className="text-ink-2 text-body-s">Pulsa «Distribución Automática» para repartir las series.</p>
                        </div>
                      )}

                      {/* ── Generar rutinas ── */}
                      {((editing.days?.length ?? 0) > 0 || (editing.distribution && !isStale(editing, editing.distribution))) && (
                        <div className="border-t border-hairline pt-4 mt-2 space-y-3">
                          <p className="font-mono text-caption text-ink-2 uppercase tracking-wider">Rutinas del mesociclo</p>
                          <div className="flex items-center gap-3 flex-wrap">
                            <button
                              onClick={handleGenerate}
                              disabled={genPhase === 'loading'}
                              className="flex items-center gap-2 px-4 py-3 bg-raised border border-accent/40 text-accent-ink font-sans text-label font-bold uppercase tracking-wider rounded-control hover:bg-accent/10 active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow] disabled:opacity-50"
                            >
                              {genPhase === 'loading' ? (
                                <><span className="material-symbols-outlined text-body-s animate-spin">refresh</span>Analizando…</>
                              ) : (
                                <><span className="material-symbols-outlined text-body-s">auto_fix_high</span>Generar rutinas</>
                              )}
                            </button>
                            <span className="font-mono text-caption text-ink-3">
                              Creará {vueltasDelCiclo(editing.weeks, cicloDias)} vueltas × {editing.daysPerWeek} sesiones ={' '}
                              {vueltasDelCiclo(editing.weeks, cicloDias) * editing.daysPerWeek} sesiones
                            </span>
                          </div>
                        </div>
                      )}

                      {editing.distribution && isStale(editing, editing.distribution) && (
                        <p className="font-sans text-caption text-ink-3 pt-2">Recalcula la distribución antes de generar rutinas.</p>
                      )}
                    </>
                  )}

                  {/* === Preview (editable) === */}
                  {genPhase === 'preview' && (
                    <RoutinePreview
                      days={previewDays}
                      distribution={editing.distribution}
                      mesoGroups={editing.groups}
                      mesoNumber={editing.number}
                      weeks={editing.weeks}
                      daysPerWeek={editing.daysPerWeek}
                      semanasDelCiclo={cicloDias / 7}
                      vueltas={vueltasDelCiclo(editing.weeks, cicloDias)}
                      offsets={offsetsCiclo}
                      catalogo={allExercises}
                      onSets={(dayIdx, exIdx, sets) => updatePExPatch(dayIdx, exIdx, { sets })}
                      onReordenar={ordenarPEx}
                      onRemove={removePEx}
                      onReplace={(dayIdx, exIdx) => setExercisePicker({
                        context: 'preview', dayIdx, exIdx,
                        group: previewDays[dayIdx]?.exercises[exIdx]?.muscleGroup,
                      })}
                      onAdd={(dayIdx, group) => setExercisePicker({ context: 'preview', dayIdx, exIdx: null, group })}
                      onBack={() => { setGenPhase('idle'); setPreviewDays([]); }}
                      onAssign={() => conCambioDeBloque(handleAssign)}
                      assignLabel={modoPlantilla ? 'Guardar en la plantilla' : undefined}
                    />
                  )}

                  {/* === Assigning progress === */}
                  {genPhase === 'assigning' && (
                    <div className="text-center py-10 space-y-4">
                      <span className="material-symbols-outlined text-display text-accent-ink animate-spin block">refresh</span>
                      <p className="font-sans font-bold text-ink text-body-s">Creando sesiones en Firestore…</p>
                      <div className="max-w-xs mx-auto">
                        <div className="bg-track rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-accent h-2 rounded-full transition-[color,background-color,border-color,opacity,transform,box-shadow] duration-300"
                            style={{ width: `${assignProgress.total ? (assignProgress.done / assignProgress.total) * 100 : 0}%` }}
                          />
                        </div>
                        <p className="font-mono text-caption text-ink-2 mt-2 text-center">
                          {assignProgress.done} / {assignProgress.total} sesiones
                        </p>
                      </div>
                    </div>
                  )}

                  {/* === Done === */}
                  {genPhase === 'done' && (
                    <div className="text-center py-10 space-y-4">
                      <span className="material-symbols-outlined text-display text-success block">check_circle</span>
                      <div>
                        <p className="font-sans font-bold text-ink text-body-s">¡Rutinas asignadas!</p>
                        <p className="font-mono text-caption text-ink-2 mt-1">
                          {vueltasDelCiclo(editing.weeks, cicloDias) * editing.daysPerWeek} sesiones creadas a partir del {editing.startDate}
                        </p>
                      </div>
                      <button
                        onClick={() => setGenPhase('idle')}
                        className="px-4 py-2 font-sans text-label text-ink-2 border border-hairline rounded-control hover:text-ink hover:border-hairline transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                      >
                        Volver a la distribución
                      </button>
                    </div>
                  )}

                  {/* === Error === */}
                  {genPhase === 'error' && (
                    <div className="space-y-3">
                      <div className="flex items-start gap-3 px-4 py-3 bg-danger/10 border border-danger/30 rounded-surface">
                        <span className="material-symbols-outlined text-danger ">error</span>
                        <p className="font-sans text-label text-danger">{genError}</p>
                      </div>
                      <button
                        onClick={() => setGenPhase('idle')}
                        className="font-mono text-label text-ink-2 hover:text-ink transition-colors"
                      >← Volver</button>
                    </div>
                  )}
                </div>
              )}

              {/* ── Ejercicios programados ── */}
              {editorTab === 'exercises' && (
                <MesoExercisesView
                  coachId={coachId}
                  landmarks={volumeLandmarks}
                  umbralesCarga={selectedAthlete?.cdgUmbralesCarga}
                  groups={mesoGroupsForTabs}
                  loading={!modoPlantilla && loadingMesoWorkouts}
                  weeks={editing.weeks}
                  allExercises={allExercises}
                  onUpdateExercise={updateMesoWorkoutExercise}
                  onReplaceExercise={handleReplaceMesoExercise}
                  onAddExercise={handleAddMesoExercise}
                  onRemoveExercise={handleRemoveMesoExercise}
                  onMoveExercise={handleMoveMesoExercise}
                  distribution={editing.distribution}
                  mesoGroups={editing.groups}
                  semanasDelCiclo={cicloDias / 7}
                  meso={editing}
                  onUpdateMeso={actualizarMeso}
                  pila={pilaDeshacer}
                  onPila={setPilaDeshacer}
                  vueltas={vueltasDelCiclo(editing.weeks, cicloDias)}
                  cicloDias={cicloDias}
                  logs={athleteLogs ?? (logsPending ? undefined : logsQuery)}
                  onWriteDay={(g, exs) => { void writeMesoWorkoutExercises(g, exs); }}
                  onGuardarPlantilla={modoPlantilla ? undefined : () => setNombrePlantilla(nombreDeMeso(editing))}
                  revisiones={revisionesDelMeso}
                  onGoToDistribution={() => setEditorTab('distribution')}
                  libraryWorkouts={allWorkouts.filter(w => !w.mesocycleId)}
                  onUseLibraryWorkout={handleUseLibraryWorkout}
                  onRenameDay={handleRenameDay}
                />
              )}

              {/* Volcar el bloque al calendario del atleta desde AQUÍ.
                  Antes había que volver a «Distribución», regenerar la vista
                  previa y pulsar «Asignar» — que además reescribe los
                  ejercicios y se lleva por delante lo que se acaba de ajustar
                  en esta pantalla. Esto solo escribe fechas. */}
              {editorTab === 'exercises' && mesoGroupsForTabs.length > 0 && !modoPlantilla && (
                <div className="bg-surface border border-hairline rounded-surface p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <p className="font-sans font-bold text-body-s text-ink">Asignar al atleta</p>
                      <p className="font-sans text-label text-ink-2 leading-relaxed mt-0.5">
                        Vuelca las {mesoGroupsForTabs.length} sesiones de {nombreDeMeso(editing)} al calendario
                        de {selectedAthlete?.displayName ?? athleteName ?? 'el atleta'}, desde el {editing.startDate}.
                        No toca los ejercicios: reescribe solo las fechas.
                      </p>
                    </div>
                    <Button
                      onClick={() => conCambioDeBloque(handleAsignarMesociclo)}
                      loading={volcado.estado === 'trabajando'}
                      icon="event_available"
                    >
                      {volcado.estado === 'trabajando' ? 'Asignando…' : 'Asignar mesociclo'}
                    </Button>
                  </div>

                  {volcado.estado === 'hecho' && (
                    <p className="font-mono text-caption text-success">✓ {volcado.mensaje}</p>
                  )}
                  {volcado.estado === 'error' && (
                    <p className="font-mono text-caption text-danger">{volcado.mensaje}</p>
                  )}
                </div>
              )}

              {/* ── Cierre del mesociclo (solo coach) ── */}
              {editorTab === 'cierre' && (
                <MesocycleReviewPanel
                  meso={editing}
                  mesocycles={mesocycles}
                  logs={cierreLogs}
                  assignments={cierreAsignaciones}
                  exercises={allExercises}
                  athleteName={athleteName ?? selectedAthlete?.displayName}
                  cargando={cierreCargando}
                  sexo={sexoAtleta}
                  pesoLogs={pesoLogsAtleta}
                />
              )}

              {/* ── Seguimiento CDG (solo coach): Gestión, carga aguda/crónica, rendimiento ── */}
              {editorTab === 'seguimiento' && (
                logsPending && !athleteLogs
                  ? <Skeleton className="h-40 w-full" />
                  : (
                    <SeguimientoCdg
                      athleteEmail={selectedEmail}
                      logs={cierreLogs}
                      meso={editing}
                      cicloDias={cicloDias}
                      vueltas={vueltasDelCiclo(editing.weeks, cicloDias)}
                      grupos={mesoGroupsForTabs}
                      allExercises={allExercises}
                      umbrales={selectedAthlete?.cdgUmbralesCarga}
                      onCambiarTipo={t => actualizarMeso({ cdgSensibilidad: t.sensibilidad, cdgVelocidad: t.velocidad })}
                      onCambiarModo={(zona, modo) => actualizarMeso({ cdgModoPorZona: { ...(editing.cdgModoPorZona ?? {}), [zona]: modo } })}
                      onGuardarUmbrales={u => {
                        if (!selectedAthlete) return;
                        void updateUserProfile(selectedAthlete.userId, { cdgUmbralesCarga: u })
                          .then(() => { void queryClient.invalidateQueries({ queryKey: ['userProfiles'] }); showToast('Umbrales guardados para este atleta', 'success'); })
                          .catch(() => showToast('No se pudieron guardar los umbrales', 'error'));
                      }}
                    />
                  )
              )}

              {/* Delete zone */}
              <div className="flex justify-end pt-2">
                {!confirmDelete ? (
                  <button onClick={() => setConfirmDelete(true)}
                    className="font-mono text-label text-ink-2 hover:text-danger transition-colors flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-body-s">delete</span>
                    Eliminar mesociclo
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="font-sans text-label text-danger">
                      ¿Eliminar este mesociclo?
                      {(() => {
                        const n = pendientesDesde(editing.id, asignacionesDelAtleta, hoy).length;
                        return n > 0 ? ` También se quitan sus ${n} sesiones pendientes de hoy en adelante; lo entrenado se queda.` : '';
                      })()}
                    </span>
                    <button onClick={handleDelete}
                      className="px-3 py-2 bg-danger/20 border border-danger/40 text-danger font-sans text-label rounded-control hover:bg-danger/30 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                    >Confirmar</button>
                    <button onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2 bg-raised text-ink-2 font-mono text-label rounded-control hover:bg-raised transition-[color,background-color,border-color,opacity,transform,box-shadow]"
                    >Cancelar</button>
                  </div>
                )}
              </div>

            </div>
          ) : (
            selectedEmail && !loadingMeso && (
              <div className="flex-1 flex items-center justify-center text-center py-10 border border-dashed border-hairline rounded-surface">
                <div>
                  <span className="material-symbols-outlined text-display text-ink-3 block mb-3">edit_note</span>
                  <p className="text-ink-2 text-body-s">Selecciona un mesociclo o crea uno nuevo.</p>
                </div>
              </div>
            )
          )}
        </div>
        </>
      )}

      {/* ── Template picker modal ── */}
      {showTemplatePicker && (
        <Dialog
          open
          onClose={() => setShowTemplatePicker(false)}
          title="Usar plantilla"
          size="l"
        >
            {/* Body */}
            <div className="space-y-3">
              <p className="font-mono text-caption text-ink-2">
                Se clonarán todos los mesociclos del programa para {selectedEmail}.
              </p>
              {loadingTemplates ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full rounded-surface" />
                  <Skeleton className="h-16 w-full rounded-surface" />
                  <Skeleton className="h-16 w-full rounded-surface" />
                </div>
              ) : templates.length === 0 ? (
                <div className="text-center py-10">
                  <span className="material-symbols-outlined text-display text-ink-3 block mb-2">library_books</span>
                  <p className="font-sans text-label text-ink-2">
                    Sin plantillas. Crea una en Ejercicios → Plantillas.
                  </p>
                </div>
              ) : templates.map(tpl => {
                const totalWeeks = tpl.stages.reduce((s, st) => s + st.weeks, 0);
                return (
                  <button key={tpl.id} onClick={() => handleApplyTemplate(tpl)} disabled={applyingTemplate}
                    className="w-full text-left p-4 bg-surface border border-hairline rounded-control hover:border-accent/40 hover:bg-accent-bg transition-[color,background-color,border-color,opacity,transform,box-shadow] disabled:opacity-50 group">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="font-sans font-bold text-ink text-body-s group-hover:text-accent-ink transition-colors">{tpl.name}</p>
                        {tpl.description && <p className="font-sans text-caption text-ink-2 ">{tpl.description}</p>}
                      </div>
                      <span className="font-mono text-caption text-accent-ink font-bold flex-shrink-0 bg-accent/10 px-2 rounded-control">Usar →</span>
                    </div>
                    <div className="flex gap-3 flex-wrap">
                      <span className="font-mono text-caption text-ink-2">{tpl.stages.length} meso{tpl.stages.length !== 1 ? 's' : ''}</span>
                      <span className="font-mono text-caption text-data">{totalWeeks} sem en total</span>
                    </div>
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {tpl.stages.map((st) => (
                        <span key={st.id} className="font-mono text-caption bg-raised border border-hairline px-2 rounded-control text-ink-2">
                          {st.name} · {st.weeks}sem
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
        </Dialog>
      )}

      {exercisePicker && (
        <ExercisePickerSheet
          open
          onClose={() => setExercisePicker(null)}
          exercises={allExercises}
          athleteEquipment={athleteEquipment}
          initialGroup={exercisePicker.context === 'preview' ? exercisePicker.group : exercisePicker.muscleGroup}
          onSelect={handlePickExercise}
          title={exercisePicker.exIdx === null ? 'Añadir ejercicio' : 'Cambiar ejercicio'}
        />
      )}
    </div>
  );
}
