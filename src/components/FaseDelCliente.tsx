import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BodyMeasurement, BodyweightLog, NutritionProgram, WorkoutLog } from '../types';
import { getNutritionProgram, saveNutritionProgram } from '../dbService';
import {
  faseEnCurso, cambiarObjetivo, corregirObjetivoDeFase, phaseTypeDeObjetivo, SEMANAS_FASE_NUEVA,
} from '../utils/objetivoDeFase';
import {
  EstadoVerificacion, ObjetivoCorporalTipo, OBJETIVOS_ORDEN, RANGO_PCT_SEMANA, FRANJA_MANTENIMIENTO_KG,
  verificarObjetivo,
} from '../utils/verificacionObjetivo';
import { useAthleteWeight } from '../hooks/useAthleteWeight';
import { useBodyMeasurements } from '../hooks/useBodyMeasurements';
import { hoyIsoLocal } from '../utils/trainingWeek';
import { Badge, BadgeTone, Button, Chip, Icon, Input } from './ui';

/* ═══════════════════════════════════════════════════════════════════════════
   La fase del cliente, junto a su nombre (29-12-2026, Dani)

   Al entrar en un cliente no se veía si está en volumen o en definición: había
   que ir a Revisión › Cuerpo o a la periodización. Aquí va una insignia al
   lado del nombre —«Volumen · 3/12»— que al pulsarla despliega lo que importa
   de la fase (semanas, fechas, peso al que va, ritmo real contra el buscado) y
   deja cambiarla.

   No guarda nada propio: lee y escribe la periodización (`NutritionProgram`),
   la misma que usa Revisión › Cuerpo (VerificacionObjetivo). Cambiarla aquí la
   cambia allí, y al revés.
   ═══════════════════════════════════════════════════════════════════════════ */

/** En la cabecera se habla como habla Dani: «definición», no «déficit». */
export const FASE_LABEL: Record<ObjetivoCorporalTipo, string> = {
  volumen: 'Volumen',
  deficit: 'Definición',
  deficit_acelerado: 'Definición rápida',
  salida_deficit: 'Salida de definición',
  mantenimiento: 'Mantenimiento',
  recomposicion: 'Recomposición',
};

const TONO: Record<'superavit' | 'deficit' | 'mantenimiento', string> = {
  superavit: 'bg-success/14 text-success border-success/25',
  deficit: 'bg-info/14 text-info border-info/25',
  mantenimiento: 'bg-raised text-ink-2 border-hairline',
};

const ESTADO: Record<EstadoVerificacion, { tono: BadgeTone; texto: string }> = {
  'en-rango':   { tono: 'success', texto: 'En rango' },
  'lento':      { tono: 'warning', texto: 'Por debajo del ritmo' },
  'rapido':     { tono: 'warning', texto: 'Demasiado rápido' },
  'contrario':  { tono: 'danger',  texto: 'Dirección contraria' },
  'por-encima': { tono: 'warning', texto: 'Fuera de franja · arriba' },
  'por-debajo': { tono: 'warning', texto: 'Fuera de franja · abajo' },
  'parcial':    { tono: 'info',    texto: 'Faltan datos' },
  'sin-datos':  { tono: 'neutral', texto: 'Sin datos aún' },
};

function fmt(n: number, dec = 1, signo = false): string {
  const s = n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return signo && n > 0 ? `+${s}` : s;
}
function fmtFecha(iso: string): string {
  return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
function diasEntre(a: string, b: string): number {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);
}
/** «+150 a +260 g/sem», del ritmo suave al fuerte; en los de franja, «±1 kg». */
function ritmoBuscado(tipo: ObjetivoCorporalTipo, pesoRef: number | null): string {
  const r = RANGO_PCT_SEMANA[tipo];
  if (!r) return `peso estable (±${FRANJA_MANTENIMIENTO_KG} kg)`;
  const [suave, fuerte] = Math.abs(r.min) <= Math.abs(r.max) ? [r.min, r.max] : [r.max, r.min];
  if (pesoRef == null) return `${fmt(suave, 2, true)} a ${fmt(fuerte, 2, true)} %/sem`;
  const g = (p: number) => fmt(Math.round((p / 100) * pesoRef * 100) * 10, 0, true);
  return `${g(suave)} a ${g(fuerte)} g/sem`;
}

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="font-mono text-caption text-ink-3 uppercase tracking-wide shrink-0">{label}</dt>
      <dd className="font-sans text-label text-ink text-right">{children}</dd>
    </div>
  );
}

export interface FaseDelClienteVistaProps {
  program: NutritionProgram | null;
  pesos: readonly Pick<BodyweightLog, 'date' | 'weight'>[];
  medidas?: readonly Pick<BodyMeasurement, 'date' | 'metricKey' | 'value'>[];
  logs?: readonly Pick<WorkoutLog, 'date' | 'entries'>[];
  hoy: string;
  guardando?: boolean;
  error?: boolean;
  /** `desde` solo viaja cuando aún no hay periodización. Resuelve al guardar. */
  onGuardar: (e: { modo: 'nuevo' | 'corregir'; tipo: ObjetivoCorporalTipo; desde: string }) => Promise<unknown>;
  /** Solo maquetas: nace desplegado. */
  abiertoDeInicio?: boolean;
}

/** La insignia y su desplegable, sin datos propios: se la puede pintar con un
 *  programa de ejemplo (ruta /dev/cabecera-cliente). */
export function FaseDelClienteVista({
  program, pesos, medidas, logs, hoy, guardando = false, error = false, onGuardar, abiertoDeInicio = false,
}: FaseDelClienteVistaProps) {
  const enCurso = faseEnCurso(program, hoy);
  const tipo = enCurso?.objetivo?.tipo ?? null;
  const pesoKg = pesos.length ? pesos[pesos.length - 1].weight : null;

  const [abierto, setAbierto] = useState(abiertoDeInicio);
  const [editando, setEditando] = useState(false);
  const [tipoElegido, setTipoElegido] = useState<ObjetivoCorporalTipo>(tipo ?? 'volumen');
  const [desdeElegido, setDesdeElegido] = useState(hoy);
  const [modoEnVuelo, setModoEnVuelo] = useState<'nuevo' | 'corregir' | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // La insignia puede caer al final de un nombre largo: el desplegable se
  // corre a la izquierda lo justo para no salirse de la pantalla.
  const [corrimiento, setCorrimiento] = useState(0);
  useLayoutEffect(() => {
    if (!abierto) return;
    const colocar = () => {
      if (!caja.current || !panel.current) return;
      const sobra = caja.current.getBoundingClientRect().left + panel.current.offsetWidth + 16 - window.innerWidth;
      setCorrimiento(sobra > 0 ? -sobra : 0);
    };
    colocar();
    window.addEventListener('resize', colocar);
    // La tipografía del nombre puede llegar después y empujar la insignia.
    void document.fonts?.ready.then(colocar);
    return () => window.removeEventListener('resize', colocar);
  }, [abierto, editando]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto]);

  const v = useMemo(
    () => (tipo && enCurso ? verificarObjetivo({ objetivo: { tipo, desde: enCurso.desde }, pesos, hoy, medidas, entrenos: logs }) : null),
    [tipo, enCurso?.desde, pesos, hoy, medidas, logs], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const semana = enCurso ? Math.min(enCurso.fase.weeks, Math.floor(diasEntre(enCurso.desde, hoy) / 7) + 1) : 0;
  const vividas = enCurso ? Math.floor(diasEntre(enCurso.desde, hoy) / 7) : 0;
  const tono = tipo ? TONO[phaseTypeDeObjetivo(tipo)] : 'bg-raised text-ink-3 border-hairline border-dashed';

  const abrir = () => {
    setTipoElegido(tipo ?? 'volumen');
    setDesdeElegido(hoy);
    setEditando(!tipo);
    setAbierto(a => !a);
  };
  const guardar = async (modo: 'nuevo' | 'corregir') => {
    setModoEnVuelo(modo);
    try {
      await onGuardar({ modo, tipo: tipoElegido, desde: desdeElegido });
      setEditando(false);
    } catch { /* el aviso lo pinta `error` */ } finally {
      setModoEnVuelo(null);
    }
  };

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        onClick={abrir}
        aria-expanded={abierto}
        title={tipo ? 'Ver la fase y su objetivo' : 'Poner fase'}
        className={`inline-flex items-center gap-1 rounded-control border px-2 py-0.5 font-mono text-caption uppercase tracking-wide active:scale-95 transition-transform ${tono}`}
      >
        {tipo && enCurso ? `${FASE_LABEL[tipo]} · ${semana}/${enCurso.fase.weeks}` : 'Sin fase'}
        <Icon name={abierto ? 'expand_less' : 'expand_more'} size="s" />
      </button>

      {abierto && (
        <div ref={panel} style={{ left: corrimiento }} className="absolute top-full mt-2 z-[var(--z-sticky)] w-[min(22rem,calc(100vw-2rem))] bg-surface border border-hairline rounded-surface shadow-xl p-4 space-y-3">
          {tipo && enCurso && !editando && (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="font-sans font-bold text-title-s text-ink">{FASE_LABEL[tipo]}</p>
                {v && <Badge tone={ESTADO[v.estado].tono} dot>{ESTADO[v.estado].texto}</Badge>}
              </div>
              <dl className="space-y-1.5">
                <Dato label="Fase">«{enCurso.fase.name}»</Dato>
                <Dato label="Semana">{semana} de {enCurso.fase.weeks} · {fmtFecha(enCurso.desde)} → {fmtFecha(enCurso.hasta)}</Dato>
                <Dato label="Peso">
                  {pesoKg != null ? `${fmt(pesoKg)} kg` : 'sin pesajes'}
                  {enCurso.fase.targetWeight != null && <span className="text-ink-2"> → {fmt(enCurso.fase.targetWeight)} kg</span>}
                </Dato>
                <Dato label="Ritmo">
                  {v?.ritmoKg != null ? `${fmt(Math.round(v.ritmoKg * 1000), 0, true)} g/sem` : 'aún sin ritmo'}
                </Dato>
                <Dato label="Buscado"><span className="text-ink-2">{ritmoBuscado(tipo, v?.pesoReferencia ?? pesoKg)}</span></Dato>
                {enCurso.fase.targetKcal != null && <Dato label="Kcal">{fmt(enCurso.fase.targetKcal, 0)} kcal/día</Dato>}
              </dl>
              {v?.ajusteKcal != null && (
                <p className="font-sans text-caption text-ink-2">
                  Orientativo: {v.ajusteKcal > 0 ? 'subir' : 'bajar'} {Math.abs(v.ajusteKcal)} kcal/día para volver al centro del rango.
                </p>
              )}
              {enCurso.objetivo?.deducido && (
                <p className="font-sans text-caption text-ink-3">Fase deducida del plan, sin confirmar.</p>
              )}
              <div className="flex justify-end">
                <Button variant="ghost" size="s" onClick={() => setEditando(true)}>Cambiar fase</Button>
              </div>
            </>
          )}

          {(editando || !tipo || !enCurso) && (
            <>
              <p className="font-sans font-bold text-title-s text-ink">
                {!program ? 'Poner fase' : enCurso ? 'Cambiar fase' : 'Nueva fase'}
              </p>
              {program && !enCurso && (
                <p className="font-sans text-caption text-ink-2">La periodización ha terminado o aún no ha empezado.</p>
              )}
              <div className="flex flex-wrap gap-2">
                {OBJETIVOS_ORDEN.map(t => (
                  <Chip key={t} selected={tipoElegido === t} onClick={() => setTipoElegido(t)}>{FASE_LABEL[t]}</Chip>
                ))}
              </div>
              <p className="font-sans text-caption text-ink-2">Ritmo buscado: <span className="font-mono text-ink">{ritmoBuscado(tipoElegido, pesoKg)}</span></p>
              {!program && (
                <Input label="Desde" type="date" value={desdeElegido} onChange={setDesdeElegido}
                  hint="Si empezó antes, pon esa fecha y los pesos ya registrados cuentan." />
              )}
              {program && enCurso && vividas > 0 && (
                <p className="font-sans text-caption text-ink-2">
                  «Empezar nueva» cierra «{enCurso.fase.name}» con {vividas} {vividas === 1 ? 'semana' : 'semanas'} y abre
                  otra de {SEMANAS_FASE_NUEVA} (la duración se ajusta en Dietas). «Corregir» solo cambia la etiqueta de la actual.
                </p>
              )}
              <div className="flex flex-wrap gap-2 justify-end">
                {tipo && enCurso && <Button variant="ghost" size="s" onClick={() => setEditando(false)}>Cancelar</Button>}
                {program && enCurso && vividas > 0 && (
                  <Button variant="secondary" size="s" loading={guardando && modoEnVuelo === 'corregir'} loadingLabel="Guardando"
                    onClick={() => void guardar('corregir')}>Corregir esta</Button>
                )}
                <Button variant="primary" size="s" loading={guardando && modoEnVuelo !== 'corregir'} loadingLabel="Guardando"
                  disabled={!program && (!desdeElegido || desdeElegido > hoy)}
                  onClick={() => void guardar(program && enCurso && vividas === 0 ? 'corregir' : 'nuevo')}>
                  {program && enCurso && vividas > 0 ? 'Empezar nueva' : 'Guardar'}
                </Button>
              </div>
              {error && <p className="font-sans text-caption text-danger">No se pudo guardar. Inténtalo otra vez.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface Props {
  athleteEmail: string;
  /** Para la señal de fuerza en recomposición. ClientHub ya los tiene cargados. */
  logs: WorkoutLog[];
}

export default function FaseDelCliente({ athleteEmail, logs }: Props) {
  const queryClient = useQueryClient();
  const hoy = hoyIsoLocal();
  // La misma clave que VerificacionObjetivo: un cambio aquí se ve allí al instante.
  const programKey = ['nutritionProgram', athleteEmail];
  const { data: program = null, isPending } = useQuery({
    queryKey: programKey,
    queryFn: () => getNutritionProgram(athleteEmail),
  });
  const { logs: pesos } = useAthleteWeight(athleteEmail);
  const { all: medidas } = useBodyMeasurements(athleteEmail);
  const pesoKg = pesos.length ? pesos[pesos.length - 1].weight : null;

  const guardar = useMutation({
    mutationFn: async (e: { modo: 'nuevo' | 'corregir'; tipo: ObjetivoCorporalTipo; desde: string }) => {
      // Se relee: la periodización o el asistente pueden haberlo cambiado
      // desde que se pintó la insignia, y se guarda el documento entero.
      const actual = await getNutritionProgram(athleteEmail);
      const enCurso = faseEnCurso(actual, hoy);
      const siguiente = e.modo === 'corregir' && actual && enCurso
        ? corregirObjetivoDeFase(actual, enCurso.idx, e.tipo, pesoKg)
        : cambiarObjetivo({ program: actual, athleteEmail, tipo: e.tipo, pesoKg, hoy: actual ? hoy : e.desde });
      await saveNutritionProgram(siguiente);
      return siguiente;
    },
    onSuccess: siguiente => { queryClient.setQueryData(programKey, siguiente); },
  });

  if (isPending) return null;
  return (
    <FaseDelClienteVista
      program={program} pesos={pesos} medidas={medidas} logs={logs} hoy={hoy}
      guardando={guardar.isPending} error={guardar.isError}
      onGuardar={e => guardar.mutateAsync(e)}
    />
  );
}
