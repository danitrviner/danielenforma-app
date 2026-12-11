import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { updateUserProfile } from '../dbService';
import { fechaPrometidaPorDefecto } from '../utils/primeraSemana';
import {
  UserProfile, OnboardingData, OnboardingTemplateQuestion,
  Mesocycle, WeightCheckIn, CoachReport, WorkoutLog, BodyweightLog,
} from '../types';
import OnboardingForm from './OnboardingForm';
import DossierPanel from './DossierPanel';
import HistorialFichaPanel, { ActividadAtleta } from './HistorialFichaPanel';
import EquipoClienteCard from '../features/gimnasio/EquipoClienteCard';
import FichaDelAtleta from './fichaAtleta/FichaDelAtleta';
import { resumirAlta } from './fichaAtleta/resumenDelAlta';
import { Collapsible, Icon } from './ui';
import { hoyIsoLocal } from '../utils/trainingWeek';

/* ═══════════════════════════════════════════════════════════════════════════
   ClientFichaPanel — Atleta › Ficha (Hub).

   Rediseño del 03-12-2026 (Dani: «aquí no entro a mirar absolutamente nada»).
   La ficha responde a UNA pregunta —quién es y qué quiere— y lo hace arriba:

     1. FichaDelAtleta — lo que dijo en el alta, en formato «Panel» (ver ese
        archivo). Es lo único abierto.
     2. Plegados al final, igual que estaban: tus notas y el foco de la próxima
        revisión (DossierPanel), el Historial, las fechas del plan y el
        equipamiento del gimnasio.

   Salieron de aquí por estar repetidos: adherencia / peso / RIR y la fase
   (Revisión, Cuerpo y Objetivo los enseñan), y las macros y kcal del alta
   (Dietas). Lo urgente (plan sin publicar, próxima revisión) sigue en
   `ClientAlertsBar`, encima de todas las pestañas.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  athlete: UserProfile;
  onboardingData: OnboardingData | null;
  setOnboardingData: React.Dispatch<React.SetStateAction<OnboardingData | null>>;
  onboardingTemplate: OnboardingTemplateQuestion[];
  // Duración del plan — el estado (y el guard de "cambios sin guardar" al
  // cambiar de pestaña) sigue viviendo en ClientHub porque protege la
  // navegación de TODAS las zonas. Aquí solo se pinta el formulario.
  planStart: string;
  onPlanStartChange: (v: string) => void;
  planMonths: 3 | 6 | 12;
  onPlanMonthsChange: (v: 3 | 6 | 12) => void;
  savingPlan: boolean;
  onSavePlan: () => void;
  // Para el Historial (lo que hizo el atleta). Ya están cargados en el Hub.
  mesocycles: Mesocycle[];
  checkins: WeightCheckIn[];
  coachReports: CoachReport[];
  athleteLogs: WorkoutLog[];
  bodyweightLogs: BodyweightLog[];
}

/** Cabecera de un plegado del final. */
function Pliegue({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <p className="font-sans text-label text-ink-2 flex items-center gap-2">
      <Icon name={icon} size="s" className="text-ink-3" />{children}
    </p>
  );
}

export default function ClientFichaPanel({
  athlete, onboardingData, setOnboardingData, onboardingTemplate,
  planStart, onPlanStartChange, planMonths, onPlanMonthsChange, savingPlan, onSavePlan,
  mesocycles, checkins, coachReports, athleteLogs, bodyweightLogs,
}: Props) {
  const [editingOnboarding, setEditingOnboarding] = useState(false);

  const resumen = useMemo(
    () => onboardingData
      ? resumirAlta(onboardingData, athlete.displayName?.split(' ')[0] || 'el atleta', onboardingTemplate)
      : null,
    [onboardingData, athlete.displayName, onboardingTemplate],
  );

  const activeMeso = useMemo(() => {
    const today = hoyIsoLocal();
    const started = mesocycles.filter(m => m.startDate <= today);
    return started.sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null;
  }, [mesocycles]);

  /* Lo que hizo el atleta, para el Historial. Lo ÚLTIMO de cada tipo, no todo:
     los pesos son diarios y ahogarían la cronología de decisiones, que es la
     que de verdad se relee al preparar una revisión. */
  const actividadAtleta = useMemo(() => {
    const events: ActividadAtleta[] = [];
    const lastCheckin = [...checkins].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
    if (lastCheckin) {
      const ts = new Date(lastCheckin.timestamp);
      if (!isNaN(ts.getTime())) events.push({ date: ts.toISOString(), icon: 'monitor_weight', text: `Check-in (${lastCheckin.weight} kg)` });
    }
    const lastLog = [...athleteLogs].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (lastLog) events.push({ date: lastLog.completedAt || lastLog.date, icon: 'fitness_center', text: 'Entrenamiento registrado' });
    const lastSent = coachReports.filter(r => r.status === 'sent' && r.sentAt).sort((a, b) => (b.sentAt!).localeCompare(a.sentAt!))[0];
    if (lastSent) events.push({ date: lastSent.sentAt!, icon: 'analytics', text: 'Reporte enviado' });
    const lastBw = [...bodyweightLogs].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (lastBw) {
      const tag = lastBw.kind === 'weekly_avg' ? ' · media semanal' : '';
      events.push({ date: lastBw.date, icon: 'scale', text: `Peso registrado (${lastBw.weight} kg${tag})` });
    }
    if (activeMeso) events.push({ date: activeMeso.startDate, icon: 'calendar_month', text: `Empezó mesociclo #${activeMeso.number}` });
    return events.filter(e => !isNaN(new Date(e.date).getTime()));
  }, [checkins, athleteLogs, coachReports, bodyweightLogs, activeMeso]);

  return (
    <div className="pantalla space-y-4">
      {/* ══ 1. Quién es y qué quiere ═════════════════════════════════════ */}
      {editingOnboarding ? (
        <div className="bg-surface border border-hairline rounded-surface p-5">
          <OnboardingForm
            athleteEmail={athlete.email}
            initialData={onboardingData}
            template={onboardingTemplate}
            onSaved={data => { setOnboardingData(data); setEditingOnboarding(false); }}
            onCancel={() => setEditingOnboarding(false)}
          />
        </div>
      ) : resumen ? (
        <FichaDelAtleta r={resumen} onEditar={() => setEditingOnboarding(true)} />
      ) : (
        <div className="bg-surface border border-hairline rounded-surface p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-sans font-bold text-body-s text-ink flex items-center gap-2">
              <Icon name="person_check" size="m" className="text-ink-3" />
              Ficha de iniciación
            </p>
            <p className="font-sans text-label text-ink-2 mt-1">El atleta no ha completado su ficha todavía.</p>
          </div>
          <button
            onClick={() => setEditingOnboarding(true)}
            className="shrink-0 flex items-center gap-2 px-4 py-3 bg-accent text-on-accent font-sans font-bold text-label uppercase rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow]"
          >
            <Icon name="add" size="s" />Crear ficha
          </button>
        </div>
      )}

      {/* ══ 2. Plegados: se consultan de vez en cuando ═══════════════════ */}
      <div className="bg-surface border border-hairline rounded-surface px-5">
        <Collapsible trigger={<Pliegue icon="edit_note">Tus notas y foco de la próxima revisión</Pliegue>}>
          <div className="pb-4">
            <DossierPanel athleteEmail={athlete.email} athleteName={athlete.displayName} />
          </div>
        </Collapsible>

        <Collapsible className="border-t border-hairline" trigger={<Pliegue icon="history">Historial</Pliegue>}>
          <div className="pb-4">
            <HistorialFichaPanel key={athlete.email} athleteEmail={athlete.email} actividad={actividadAtleta} />
          </div>
        </Collapsible>

        {/* Abierto mientras no hay plan publicado: es cuando importa la fecha
            comprometida, que el atleta ve en su sala de espera. */}
        <Collapsible
          className="border-t border-hairline"
          defaultOpen={!athlete.planPublishedAt}
          trigger={<Pliegue icon="event_note">Fechas del plan</Pliegue>}
        >
          <div className="space-y-3 pb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-caption text-ink-2 uppercase">Duración:</span>
              <input
                type="date"
                value={planStart}
                onChange={e => onPlanStartChange(e.target.value)}
                className="bg-raised border border-control-line rounded-control px-2 py-2 text-title-s font-mono text-ink focus:outline-none focus:ring-1 focus:ring-accent min-h-[36px]"
              />
              <select
                value={planMonths}
                onChange={e => onPlanMonthsChange(Number(e.target.value) as 3 | 6 | 12)}
                className="bg-raised border border-control-line rounded-control px-2 py-2 text-title-s font-mono text-ink focus:outline-none focus:ring-1 focus:ring-accent min-h-[36px]"
              >
                <option value={3}>3 meses</option>
                <option value={6}>6 meses</option>
                <option value={12}>12 meses</option>
              </select>
              <button
                onClick={onSavePlan}
                disabled={savingPlan}
                className="px-3 py-2 min-h-[36px] bg-accent text-on-accent font-sans text-caption font-bold uppercase rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow] disabled:opacity-50"
              >
                {savingPlan ? '...' : 'Guardar'}
              </button>
            </div>
            {!athlete.planPublishedAt && <FechaPrometida athlete={athlete} />}
            <div className="flex flex-wrap gap-x-6 gap-y-1 pt-2 border-t border-hairline font-mono text-label">
              <span className="text-ink-2">Peso inicial: <span className="text-ink font-bold">{athlete.initialWeight || '—'} kg</span></span>
              <span className="text-ink-2">Meta: <span className="text-success font-bold">{athlete.targetWeight || '—'} kg</span></span>
            </div>
          </div>
        </Collapsible>

        <Collapsible className="border-t border-hairline" trigger={<Pliegue icon="fitness_center">Equipamiento del gimnasio</Pliegue>}>
          <div className="pb-4">
            <EquipoClienteCard athleteEmail={athlete.email} />
          </div>
        </Collapsible>
      </div>
    </div>
  );
}

/** «Lo tendrá el»: la fecha a la que el coach se compromete a publicar el plan. */
function FechaPrometida({ athlete }: { athlete: UserProfile }) {
  const queryClient = useQueryClient();
  const [fecha, setFecha] = useState(athlete.planPrometidoPara ?? fechaPrometidaPorDefecto(athlete.createdAt, hoyIsoLocal()));
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    setGuardando(true);
    try {
      await updateUserProfile(athlete.userId, { planPrometidoPara: fecha || undefined });
      queryClient.invalidateQueries({ queryKey: ['userProfiles'] });
    } catch (err) {
      console.error('No se pudo guardar la fecha comprometida:', err);
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="font-mono text-caption text-ink-2 uppercase">Lo tendrá el:</span>
      <input
        type="date"
        value={fecha}
        onChange={e => setFecha(e.target.value)}
        className="bg-raised border border-control-line rounded-control px-2 py-2 text-title-s font-mono text-ink focus:outline-none focus:ring-1 focus:ring-accent min-h-[36px]"
      />
      <button
        onClick={guardar}
        disabled={guardando || fecha === (athlete.planPrometidoPara ?? '')}
        className="px-3 py-2 min-h-[36px] bg-accent text-on-accent font-sans text-caption font-bold uppercase rounded-control hover:bg-accent-press active:scale-95 transition-[color,background-color,border-color,opacity,transform,box-shadow] disabled:opacity-50"
      >
        {guardando ? '...' : athlete.planPrometidoPara ? 'Cambiar' : 'Comprometer'}
      </button>
      <span className="font-sans text-caption text-ink-3">Él lo ve en su sala de espera.</span>
    </div>
  );
}
