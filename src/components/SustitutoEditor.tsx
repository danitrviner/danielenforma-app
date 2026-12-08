import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getOnboarding } from '../db/onboarding';
import type { Exercise, WorkoutExercise } from '../types';
import { Icon, SearchField } from './ui';
import { useMotorCdg } from '../hooks/useMotorCdg';
import { alternativasDeEjercicio } from '../utils/alternativasDeEjercicio';
import { normalizarTexto } from '../utils/busqueda';
import { AVISO_CAMBIOS } from '../utils/cambioDeEjercicio';

/* Chip «Cambio» del editor de rutinas (08-12-2026): el ejercicio por el que el
   atleta puede cambiar este en la sesión si, por ejemplo, la máquina está
   ocupada. Uno fijo por ejercicio (decisión de Dani). Los sugeridos salen de
   la misma lógica que la tool del asistente `get_alternativas_ejercicio`:
   mismo grupo, material del atleta y, con el catálogo CDG, ordenados por el
   estímulo que dan a la zona. */

const SUGERIDOS = 5;

export default function SustitutoEditor({ we, ejercicios, athleteEmail, onChange }: {
  we: WorkoutExercise;
  ejercicios: readonly Exercise[];
  /** Con atleta, los sugeridos se filtran por el material de su alta. */
  athleteEmail?: string;
  onChange: (patch: Partial<WorkoutExercise>) => void;
}) {
  const { motor } = useMotorCdg();
  const { data: alta } = useQuery({
    queryKey: ['onboarding', athleteEmail],
    queryFn: () => getOnboarding(athleteEmail!).catch(() => null),
    enabled: !!athleteEmail,
    staleTime: 5 * 60_000,
  });
  const material = alta?.equipment;
  const [busqueda, setBusqueda] = useState('');
  const original = ejercicios.find(e => e.id === we.exerciseId);
  const elegido = we.sustituto ? ejercicios.find(e => e.id === we.sustituto) : undefined;

  const { original: fOriginal, alternativas } = useMemo(
    () => (original
      ? alternativasDeEjercicio({ original, ejercicios, material, motor, max: SUGERIDOS })
      : { original: null, alternativas: [] }),
    [original, ejercicios, material, motor],
  );

  const encontrados = useMemo(() => {
    const q = normalizarTexto(busqueda.trim());
    if (q.length < 2) return [];
    return ejercicios
      .filter(e => e.id !== we.exerciseId && normalizarTexto(e.name).includes(q))
      .slice(0, 6);
  }, [busqueda, ejercicios, we.exerciseId]);

  const elegir = (id: string | undefined) => onChange({ sustituto: id });
  // % del estímulo del original que da a la zona (solo con catálogo CDG).
  const pct = (iem: number | undefined) =>
    fOriginal && fOriginal.iemZona > 0 && iem != null ? Math.round((iem / fOriginal.iemZona) * 100) : null;

  const fila = (e: Exercise, extra?: React.ReactNode) => {
    const esElegido = e.id === we.sustituto;
    return (
      <li key={e.id} className="flex items-center gap-3 py-1.5 border-b border-hairline last:border-b-0">
        <div className="flex-1 min-w-0">
          <p className="font-sans text-body-s text-ink truncate">{e.name}</p>
          {e.equipment?.length ? <p className="font-mono text-caption text-ink-3 truncate">{e.equipment.join(', ')}</p> : null}
        </div>
        {extra}
        {esElegido ? (
          <span className="w-20 flex items-center justify-end gap-1 font-mono text-caption text-accent-ink"><Icon name="check" size="s" />Elegido</span>
        ) : (
          <button type="button" onClick={() => { elegir(e.id); setBusqueda(''); }} className="zona-tactil w-20 text-right font-sans text-caption font-bold text-ink-2 hover:text-accent-ink">
            Elegir
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="bg-bg border border-hairline rounded-surface px-3 py-3 space-y-3 animate-fade-up">
      <div>
        <p className="font-mono text-caption text-ink-2 uppercase tracking-wider mb-2">Puede cambiarlo por</p>
        {elegido ? (
          <span className="inline-flex items-center gap-1 rounded-chip border border-accent-line bg-accent/10 px-2.5 py-1 font-sans text-caption text-accent-ink">
            {elegido.name}
            <button type="button" onClick={() => elegir(undefined)} aria-label="Quitar el sustituto" className="opacity-70 hover:opacity-100">
              <Icon name="close" size="s" />
            </button>
          </span>
        ) : (
          <p className="font-sans text-caption text-ink-3">Nada: hoy no puede cambiarlo. Elige uno abajo.</p>
        )}
      </div>

      {alternativas.length > 0 && (
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <p className="font-mono text-caption text-ink-2 uppercase tracking-wider">Sugeridos · mismo grupo{material?.length ? ' y material del atleta' : ''}</p>
            {fOriginal && <p className="font-mono text-caption text-ink-3">% del estímulo</p>}
          </div>
          <ul>
            {alternativas.map(({ e, f }) => {
              const p = pct(f?.iemZona);
              return fila(e, p != null ? (
                <div className="w-24 flex items-center gap-1.5 flex-shrink-0" title="Estímulo en la zona respecto al ejercicio pautado (serie de referencia 8-12 a RIR 1)">
                  <span className="h-1.5 flex-1 rounded-full bg-inset overflow-hidden">
                    <span className="block h-full bg-accent" style={{ width: `${Math.min(100, p)}%` }} />
                  </span>
                  <span className="font-mono text-caption text-ink-2 tabular-nums">{p}%</span>
                </div>
              ) : undefined);
            })}
          </ul>
        </div>
      )}

      <div className="space-y-1">
        <SearchField value={busqueda} onChange={setBusqueda} placeholder="Buscar otro en la biblioteca" label="Buscar sustituto" />
        {encontrados.length > 0 && <ul>{encontrados.map(e => fila(e))}</ul>}
      </div>

      <p className="font-sans text-caption text-ink-3">
        Hace las mismas series, reps y RIR, solo ese día: el plan no cambia. Si lo cambia {AVISO_CAMBIOS.veces} veces en {AVISO_CAMBIOS.dias / 7} semanas, te aviso.
      </p>
    </div>
  );
}
