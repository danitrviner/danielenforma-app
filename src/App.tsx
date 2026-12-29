import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { pantallaDiferida } from './utils/pantallaDiferida';
import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { App as CapacitorApp } from '@capacitor/app';
import { onAuthStateChanged, signOut, auth, resumenLecturas, reiniciarContadorLecturas } from './firebase';
import { asegurarCacheDeEstaCuenta } from './cacheDeConsultas';
import { identificarUsuario, migaDePan } from './monitorizacion';
import { UserProfile, WeightCheckIn, NotificationType } from './types';
import { getOrCreateUserProfile, getCheckIns, getOnboarding, getWorkoutAssignmentsForAthlete, getGimnasio, updateUserProfile, getPendingAiProposals } from './dbService';
import { useGimnasioPendiente } from './features/gimnasio/RecordatorioGimnasioCard';
import { useRevisionesSinLeer } from './hooks/useRevisionesSinLeer';
import { useRevisionDeLaSemana } from './hooks/useRevisionDeLaSemana';
import { ajustesRevisionDe } from './utils/cicloRevision';
import NotificationBell from './components/NotificationBell';
import HojaHerramientas from './components/HojaHerramientas';
import TutorialEngine from './features/tutorial/TutorialEngine';
import { useTourTarget } from './features/tutorial/TourTargetContext';

import WelcomeScreen from './components/WelcomeScreen';
import { debeAceptarLegal } from './legal/aceptacion';
import LocalModeBanner from './components/LocalModeBanner';
import { useAvisoConexion } from './hooks/useAvisoConexion';
import { ToastProvider, useToast } from './hooks/useToast';
import { CardioSessionProvider } from './hooks/useCardioSession';
import CardioMiniPlayer from './components/cardio/CardioMiniPlayer';
import { ScreenSkeleton, AtlasLogo, Wordmark } from './components/ui';
import { Icon } from './components/ui';
import { OPEN_AI_PANEL_EVENT } from './ai/events';
import { limpiarDatosDeSesion } from './utils/cierreDeSesion';
import { iniciarBotonAtras, fijarManejadorDeRuta, salirDeLaApp } from './services/botonAtras';
import { useMedidaViewport, useCampoDeTextoEnfocado, ALTURA_MINIMA_TECLADO } from './utils/anclajeViewport';
import { pulsable } from './utils/a11y';
import { Avatar } from './components/ui';

// Cada pantalla de abajo solo se monta tras elegir un tab, y ningún atleta
// necesita el código de las pantallas de coach (ni viceversa) — son ~8800 y
// ~4700 líneas respectivamente que antes iban todas en el bundle inicial.
// lazy() las trocea en chunks aparte que el navegador solo pide al entrar.
const ProfileScreen        = pantallaDiferida('ProfileScreen', () => import('./components/ProfileScreen'));

// Athlete screens
const HomeScreen           = pantallaDiferida('HomeScreen', () => import('./components/HomeScreen'));
const TrainingScreen       = pantallaDiferida('TrainingScreen', () => import('./components/TrainingScreen'));
const NutritionHubScreen   = pantallaDiferida('NutritionHubScreen', () => import('./components/NutritionHubScreen'));
const AcademyScreen        = pantallaDiferida('AcademyScreen', () => import('./components/AcademyScreen'));
const CardioScreen         = pantallaDiferida('CardioScreen', () => import('./components/CardioScreen'));

// Coach screens
const ClientsScreen        = pantallaDiferida('ClientsScreen', () => import('./components/ClientsScreen'));
const CoachWeekScreen      = pantallaDiferida('CoachWeekScreen', () => import('./components/CoachWeekScreen'));
const AiChatPanel          = pantallaDiferida('AiChatPanel', () => import('./components/AiChatPanel'));
const CoachProposalsScreen = pantallaDiferida('CoachProposalsScreen', () => import('./components/CoachProposalsScreen'));
const CommandPalette       = pantallaDiferida('CommandPalette', () => import('./components/CommandPalette'));
const AthleteOnboardingWizard = pantallaDiferida('AthleteOnboardingWizard', () => import('./components/AthleteOnboardingWizard'));
const AceptacionLegalGate = pantallaDiferida('AceptacionLegalGate', () => import('./components/AceptacionLegalGate'));
const MuroLegalUnificado = pantallaDiferida('MuroLegalUnificado', () => import('./components/MuroLegalUnificado'));
const PlanEnEsperaScreen     = pantallaDiferida('PlanEnEsperaScreen', () => import('./components/PlanEnEsperaScreen'));
// Preguntas frecuentes y paseo por la app del atleta con plan (/preguntas, /paseo).
const GuiaDelAtleta          = pantallaDiferida('GuiaDelAtleta', () => import('./features/paseo/GuiaDelAtleta'));
const ReviewsScreen        = pantallaDiferida('ReviewsScreen', () => import('./components/ReviewsScreen'));
const RevisionesScreen     = pantallaDiferida('RevisionesScreen', () => import('./components/RevisionesScreen'));
const TrainingCoachScreen  = pantallaDiferida('TrainingCoachScreen', () => import('./components/TrainingCoachScreen'));
const NutritionCoachScreen = pantallaDiferida('NutritionCoachScreen', () => import('./components/NutritionCoachScreen'));
const AcademyCoachScreen   = pantallaDiferida('AcademyCoachScreen', () => import('./components/AcademyCoachScreen'));
const CardioCoachScreen    = pantallaDiferida('CardioCoachScreen', () => import('./components/CardioCoachScreen'));
const CoachLibraryScreen   = pantallaDiferida('CoachLibraryScreen', () => import('./components/CoachLibraryScreen'));
const ResourcesPanel       = pantallaDiferida('ResourcesPanel', () => import('./components/ResourcesPanel'));
const CrmShell             = pantallaDiferida('CrmShell', () => import('./features/crm/routes/CrmShell'));
const CatalogoSwipe        = pantallaDiferida('CatalogoSwipe', () => import('./features/gimnasio/CatalogoSwipe'));

// Escaparate de las primitivas de `ui/` (F7). El ternario NO es un lazy() con
// una guarda alrededor: Vite sustituye `import.meta.env.DEV` por `false` al
// compilar, así que en producción la rama entera se poda y el `import()`
// desaparece del grafo — no se genera ni un chunk que nadie va a pedir. Con la
// guarda solo en la ruta, el chunk se habría empaquetado igual.
const UiShowcase = import.meta.env.DEV
  ? pantallaDiferida('Showcase', () => import('./components/ui/Showcase'))
  : null;

// Banco de pruebas de la pantalla de cardio en vivo (F4 del plan de réplica
// FITIV): ni login ni banda BLE real hacen falta para verla. Misma poda que
// el resto de harnesses — ver components/cardio/live/CardioLiveDemo.tsx.
const CardioLiveDemo = import.meta.env.DEV
  ? pantallaDiferida('CardioLiveDemo', () => import('./components/cardio/live/CardioLiveDemo'))
  : null;

// Banco de pruebas del mini-reproductor persistente (F6): contexto simulado,
// sin CardioSessionProvider real ni Firestore — ver CardioMiniPlayerDemo.tsx.
const CardioMiniPlayerDemo = import.meta.env.DEV
  ? pantallaDiferida('CardioMiniPlayerDemo', () => import('./components/cardio/CardioMiniPlayerDemo'))
  : null;

// Banco de pruebas del catálogo de máquinas, misma poda que el escaparate. El
// swipe solo enseña máquinas publicadas y el importador las deja sin publicar a
// propósito, así que sin esto el flujo no se puede recorrer hasta que un admin
// publique. Ver features/gimnasio/DevHarness.
const GimnasioHarness = import.meta.env.DEV
  ? pantallaDiferida('DevHarness', () => import('./features/gimnasio/DevHarness'))
  : null;

// Banco de pruebas de Roadmap → Calendario (ruta /dev/calendario) — no hay
// login sandbox de coach en este repo, así que sin esto la pantalla del
// coach no se puede ver en el navegador sin credenciales reales. Datos de
// ejemplo en memoria, ninguna escritura toca Firestore. Misma poda en
// producción que UiShowcase/GimnasioHarness.
const CalendarioHarness = import.meta.env.DEV
  ? pantallaDiferida('DevHarness', () => import('./components/roadmap/calendario/DevHarness'))
  : null;

// Banco de pruebas de Perfil › Revisión (ruta /dev/revision) — misma razón
// que los dos de arriba, pero del lado ATLETA: tampoco hay login sandbox de
// atleta. Caché de react-query sembrada a mano, ninguna lectura ni escritura
// llega a Firestore.
// Banco de pruebas de Training Lab (ruta /dev/training-lab): las variantes de
// la portada con datos de ejemplo. Misma poda en producción.
const TrainingLabHarness = import.meta.env.DEV
  ? pantallaDiferida('TrainingLabDevHarness', () => import('./components/academy/TrainingLabDevHarness'))
  : null;

const RevisionHarness = import.meta.env.DEV
  ? pantallaDiferida('RevisionDevHarness', () => import('./components/RevisionDevHarness'))
  : null;

// Banco de pruebas de Cliente › Revisión (ruta /dev/revision-coach), lado
// COACH. Ojo: `/dev/revision` a secas es el del ATLETA — dos pantallas
// distintas que en castellano se llaman igual.
const RevisionCoachHarness = import.meta.env.DEV
  ? pantallaDiferida('RevisionCoachDevHarness', () => import('./components/RevisionCoachDevHarness'))
  : null;

// Banco de pruebas de Revisiones: la semana y la ficha en tres zonas (ruta /dev/revisiones).
const RevisionesHarness = import.meta.env.DEV
  ? pantallaDiferida('RevisionesDevHarness', () => import('./components/RevisionesDevHarness'))
  : null;

// Banco de pruebas de la bandeja del día del coach con el panel de retención
// (ruta /dev/bandeja). Datos en memoria: no hay sesión de coach en desarrollo.
const BandejaHarness = import.meta.env.DEV
  ? pantallaDiferida('BandejaDevHarness', () => import('./components/BandejaDevHarness'))
  : null;
// Banco de pruebas de «Qué hacer hoy» del CRM (ruta /dev/crm-bandeja).
const BandejaCrmHarness = import.meta.env.DEV
  ? pantallaDiferida('BandejaCrmDevHarness', () => import('./features/crm/components/BandejaCrmDevHarness'))
  : null;
// Banco de pruebas del cuadro de respuesta a la revisión (ruta /dev/respuesta).
const RespuestaHarness = import.meta.env.DEV
  ? pantallaDiferida('RespuestaDevHarness', () => import('./components/RespuestaDevHarness'))
  : null;
// Banco de pruebas del canal de mensajes del coach, los dos lados (ruta /dev/mensajes).
const MensajesHarness = import.meta.env.DEV
  ? pantallaDiferida('MensajesDevHarness', () => import('./components/MensajesDevHarness'))
  : null;
// Banco de pruebas de la campana: leer una corrección desde el aviso (ruta /dev/avisos).
const AvisosHarness = import.meta.env.DEV
  ? pantallaDiferida('AvisosDevHarness', () => import('./components/AvisosDevHarness'))
  : null;
// Banco de pruebas de la primera semana: sala de espera y lista (ruta /dev/primera-semana).
const PrimeraSemanaHarness = import.meta.env.DEV
  ? pantallaDiferida('PrimeraSemanaDevHarness', () => import('./components/PrimeraSemanaDevHarness'))
  : null;
// Banco de pruebas de las preguntas frecuentes (ruta /dev/preguntas).
const PreguntasHarness = import.meta.env.DEV
  ? pantallaDiferida('PreguntasDevHarness', () => import('./components/PreguntasDevHarness'))
  : null;
// Banco de pruebas del paseo por la app (ruta /dev/paseo).
const PaseoHarness = import.meta.env.DEV
  ? pantallaDiferida('PaseoDevHarness', () => import('./features/paseo/PaseoDevHarness'))
  : null;
// Banco de pruebas del Road map del atleta (ruta /dev/roadmap).
const RoadmapHarness = import.meta.env.DEV
  ? pantallaDiferida('RoadmapDevHarness', () => import('./components/RoadmapDevHarness'))
  : null;
// Banco de pruebas de la hoja de periodización del coach (ruta /dev/hoja).
const HojaHarness = import.meta.env.DEV
  ? pantallaDiferida('HojaDevHarness', () => import('./components/plan/HojaDevHarness'))
  : null;
// Banco de pruebas del creador de menús y de Biblioteca › Recetas (ruta /dev/menus).
const MenusHarness = import.meta.env.DEV
  ? pantallaDiferida('MenusYRecetasDevHarness', () => import('./components/MenusYRecetasDevHarness'))
  : null;
// Banco de pruebas de Cliente › Revisiones › Asignadas (ruta /dev/asignados),
// lado COACH: tampoco hay sesión de coach en este repo.
const AsignadosHarness = import.meta.env.DEV
  ? pantallaDiferida('AsignadosDevHarness', () => import('./components/AsignadosDevHarness'))
  : null;

// Banco de pruebas de Nutrición › Recetas, portada «Descubrir» (ruta /dev/recetario).
const RecetarioHarness = import.meta.env.DEV
  ? pantallaDiferida('RecetarioDevHarness', () => import('./components/RecetarioDevHarness'))
  : null;

// Banco de pruebas de «Planificar progresión» (Mesociclo › Ejercicios) y del
// aviso de cambios al empezar la sesión (ruta /dev/progresion).
const ProgresionHarness = import.meta.env.DEV
  ? pantallaDiferida('ProgresionDevHarness', () => import('./components/mesociclo/ProgresionDevHarness'))
  : null;
const FichaHarness = import.meta.env.DEV
  ? pantallaDiferida('FichaDevHarness', () => import('./components/nutrition/calorias/FichaDevHarness'))
  : null;
const EntrenoHarness = import.meta.env.DEV
  ? pantallaDiferida('EntrenoDevHarness', () => import('./components/training/EntrenoDevHarness'))
  : null;
// Banco de pruebas de los cambios con hipótesis (ruta /dev/hipotesis).
const HipotesisHarness = import.meta.env.DEV
  ? pantallaDiferida('HipotesisDevHarness', () => import('./components/revision/HipotesisDevHarness'))
  : null;
// Banco de pruebas de las series alternas en el editor del coach (ruta /dev/alternas).
const AlternasHarness = import.meta.env.DEV
  ? pantallaDiferida('AlternasDevHarness', () => import('./components/training/AlternasDevHarness'))
  : null;
// Banco de pruebas del reto de la semana y su aviso en el entreno (ruta /dev/retos).
const RetosHarness = import.meta.env.DEV
  ? pantallaDiferida('RetosDevHarness', () => import('./components/roadmap/RetosDevHarness'))
  : null;

// Banco de pruebas del editor de mesociclos en modo plantilla (ruta /dev/plantilla).
const PlantillaHarness = import.meta.env.DEV
  ? pantallaDiferida('PlantillaDevHarness', () => import('./components/mesociclo/PlantillaDevHarness'))
  : null;

// Banco de pruebas de las series distintas dentro de un ejercicio (ruta /dev/series).
const SeriesHarness = import.meta.env.DEV
  ? pantallaDiferida('SeriesDevHarness', () => import('./components/mesociclo/SeriesDevHarness'))
  : null;

// Banco de pruebas de las fichas «Hipótesis del bloque» del mesociclo (ruta /dev/hipotesis-bloque).
const HipotesisBloqueHarness = import.meta.env.DEV
  ? pantallaDiferida('HipotesisBloqueDevHarness', () => import('./components/mesociclo/HipotesisBloqueDevHarness'))
  : null;

// Banco de pruebas del Diario de nutrición del atleta (ruta /dev/nutricion).
const NutricionHarness = import.meta.env.DEV
  ? pantallaDiferida('NutricionDevHarness', () => import('./components/NutricionDevHarness'))
  : null;
// Maquetas de la cabecera del cliente con la fase (ruta /dev/cabecera-cliente).
const CabeceraClienteHarness = import.meta.env.DEV
  ? pantallaDiferida('CabeceraClienteDevHarness', () => import('./components/CabeceraClienteDevHarness'))
  : null;
// El asistente de alta de verdad con un perfil de mentira (ruta /dev/alta).
const AltaHarness = import.meta.env.DEV
  ? pantallaDiferida('AltaDevHarness', () => import('./components/AltaDevHarness'))
  : null;
// Maquetas del repaso de recetas dentro del alta (ruta /dev/repaso-alta).
const RepasoAltaHarness = import.meta.env.DEV
  ? pantallaDiferida('RepasoAltaDevHarness', () => import('./components/RepasoAltaDevHarness'))
  : null;
// El repaso de recetas de verdad, con el recetario real y sin guardar (ruta /dev/repaso).
const RepasoHarness = import.meta.env.DEV
  ? pantallaDiferida('RepasoDevHarness', () => import('./components/RepasoDevHarness'))
  : null;
// Lo que el repaso deja ver en el menú: tabla del coach y etiquetas del plato (ruta /dev/repaso-en-menu).
const RepasoEnMenuHarness = import.meta.env.DEV
  ? pantallaDiferida('RepasoEnMenuDevHarness', () => import('./components/RepasoEnMenuDevHarness'))
  : null;
// Banco de pruebas de «Mi menú» del atleta: ración ajustable y caprichos (ruta /dev/mi-menu).
const MiMenuHarness = import.meta.env.DEV
  ? pantallaDiferida('MiMenuDevHarness', () => import('./components/MiMenuDevHarness'))
  : null;
const PlanSemanaHarness = import.meta.env.DEV
  ? pantallaDiferida('PlanSemanaDevHarness', () => import('./components/PlanSemanaDevHarness'))
  : null;

// Banco de pruebas de las variantes de un ejercicio, coach y atleta (ruta /dev/variantes).
const VariantesHarness = import.meta.env.DEV
  ? pantallaDiferida('VariantesDevHarness', () => import('./components/VariantesDevHarness'))
  : null;

// Banco de pruebas del cierre por ejercicio, «mídete igual» y saltar sesión (ruta /dev/cierre-atleta).
const CierreAtletaHarness = import.meta.env.DEV
  ? pantallaDiferida('CierreAtletaDevHarness', () => import('./components/CierreAtletaDevHarness'))
  : null;

// Banco de pruebas de «El atleta ve ahora» + estado del bloque (ruta /dev/bloque-atleta).
const BloqueAtletaHarness = import.meta.env.DEV
  ? pantallaDiferida('BloqueAtletaDevHarness', () => import('./components/mesociclo/BloqueAtletaDevHarness'))
  : null;

// Banco de pruebas de la vista previa de rutinas agrupada (ruta /dev/vista-previa).
const VistaPreviaHarness = import.meta.env.DEV
  ? pantallaDiferida('VistaPreviaDevHarness', () => import('./components/training/VistaPreviaDevHarness'))
  : null;

// Banco de pruebas de «Orden del ciclo» (Mesociclo › Distribución, ruta /dev/orden-ciclo).
const OrdenCicloHarness = import.meta.env.DEV
  ? pantallaDiferida('OrdenCicloDevHarness', () => import('./components/mesociclo/OrdenCicloDevHarness'))
  : null;

// Banco de pruebas de los paquetes de recetas por comida, con las piezas reales (ruta /dev/paquetes).
const PaquetesHarness = import.meta.env.DEV
  ? pantallaDiferida('PaquetesDevHarness', () => import('./components/PaquetesDevHarness'))
  : null;

// Banco de pruebas de «Platos de [cliente]»: lo que cuenta → platos suyos que se adaptan (ruta /dev/platos).
const PlatosDelClienteHarness = import.meta.env.DEV
  ? pantallaDiferida('PlatosDelClienteDevHarness', () => import('./components/PlatosDelClienteDevHarness'))
  : null;

// Banco de pruebas de los matices de la ficha del ejercicio (ruta /dev/matices).
const MaticesHarness = import.meta.env.DEV
  ? pantallaDiferida('MaticesDevHarness', () => import('./components/MaticesDevHarness'))
  : null;

// Banco de pruebas del autopiloto: variantes visuales de Política y «Hecho hoy» (ruta /dev/autopiloto).
const AutopilotoHarness = import.meta.env.DEV
  ? pantallaDiferida('AutopilotoDevHarness', () => import('./components/AutopilotoDevHarness'))
  : null;

// Banco de pruebas de las notificaciones push: tarjeta del Inicio y ajuste (ruta /dev/avisos).
const AvisosPushHarness = import.meta.env.DEV
  ? pantallaDiferida('AvisosPushDevHarness', () => import('./components/AvisosPushDevHarness'))
  : null;

/* La pantalla de espera de la app, con marca. Existe como componente y no como
   un `<div className="min-h-screen bg-bg" />` suelto por un motivo concreto:
   ese div es NEGRO Y VACÍO, exactamente igual que una app colgada. Cuando un
   chunk diferido tarda —o no llega— la persona no ve "cargando", ve una
   pantalla muerta, y no hay forma de distinguir las dos cosas ni de contarlo
   por teléfono. Con el logo y una línea de texto, un fallo se puede describir. */
function Splash({ texto = 'Cargando...' }: { texto?: string }) {
  return (
    <div className="min-h-screen bg-bg flex items-center justify-center flex-col gap-4">
      <div className="flex items-center gap-2 text-accent-ink animate-pulse">
        <AtlasLogo alt="En Forma" className="w-9 h-9 object-contain" />
        <span className="font-sans font-extrabold text-display tracking-tighter uppercase text-accent-ink">EN FORMA</span>
      </div>
      <p className="font-sans text-label text-ink-2 uppercase tracking-widest animate-pulse">{texto}</p>
    </div>
  );
}

function ScreenFallback() {
  return <ScreenSkeleton />;
}

// Ruta retirada dos veces. Primero Análisis dejó de tener sub-pestañas propias
// (F1: Reportes/Nutrición/Correlaciones pasaron a pestañas de zona del Hub), y
// el 16-09 la zona entera desapareció: Nutrición y Correlaciones se disolvieron
// dentro de Revisión y Reportes se mudó a la zona «Hoy». Los enlaces y
// bookmarks antiguos a /clients/:id/analisis/:subTab siguen vivos, solo
// redirigen a donde vive hoy su contenido — misma convención que las rutas
// legacy de /training, /nutrition, /academy, /cardio más abajo.
const ANALISIS_SUBTAB_TO_HUBTAB: Record<string, string> = {
  // Reportes se retiró el 23-11-2026: su sitio lo ocupa Objetivo.
  reportes: 'objetivo',
  nutricion: 'revision',
  correlaciones: 'revision',
};
function AnalisisSubTabRedirect() {
  const { athleteId, subTab } = useParams<{ athleteId: string; subTab: string }>();
  const target = (subTab && ANALISIS_SUBTAB_TO_HUBTAB[subTab]) ?? 'revision';
  return <Navigate to={`/clients/${athleteId}/${target}`} replace />;
}

import { esCoach } from './utils/coach';

export type NavTab = 'home' | 'training' | 'nutrition' | 'checkin' | 'roadmap' | 'academy' | 'cardio' | 'clients' | 'reviews' | 'crm' | 'library' | 'profile' | 'week' | 'propuestas';

type NavItem = { id: NavTab; label: string; shortLabel?: string; icon: string };
type NavGroup = { title?: string; items: NavItem[] };

// Fase 3 (F3.4): la barra pasa a los cinco destinos del handoff — Hoy ·
// Rutinas · Academia · Nutrición · Perfil. Cardio se queda sin pestaña
// propia a propósito (regla dura del módulo Cardio: nunca aparece antes que
// el entreno de fuerza, se entra desde una tarjeta en Hoy). Check-in y Road
// map dejan de ser pestañas — Perfil los absorbe (decisión de Dani,
// 2026-08-07): F3.11 los renderiza dentro de Perfil como secciones
// expandibles (CheckInScreen/AthleteRoadmapScreen embebidos, no un salto de
// pantalla). Sus rutas siguen vivas (ATHLETE_PATH_SEGMENTS) por si algo
// externo enlaza directo a /checkin o /roadmap.
/** Marcador del botón central de la barra del atleta (no es una ruta). */
const BOTON_HERRAMIENTAS = 'herramientas' as const;

const ATHLETE_TABS: NavItem[] = [
  { id: 'home',      label: 'Hoy',      shortLabel: 'Hoy',      icon: 'bolt' },
  { id: 'training',  label: 'Rutinas',  shortLabel: 'Rutinas',  icon: 'fitness_center' },
  { id: 'academy',   label: 'Training Lab', shortLabel: 'TrainingLab', icon: 'school' },
  { id: 'nutrition', label: 'Nutrición', shortLabel: 'Nutri.',  icon: 'restaurant' },
  { id: 'profile',   label: 'Perfil',   shortLabel: 'Perfil',   icon: 'person' },
];

// Check-in y Road map dejaron de ser pestañas de la barra (Perfil los absorbió,
// ver el comentario de arriba) pero sus rutas seguían sueltas: quien entraba
// desde una tarea pendiente de "Hoy" aterrizaba en una pantalla sin ninguna
// pestaña marcada en la barra y sin forma normal de volver — "una página
// aparte", en palabras de Dani. Se va a su sección DENTRO de Perfil, que es
// donde vive ese contenido. Las rutas viejas siguen existiendo y redirigen
// aquí (ver <Routes>), para no romper enlaces ya enviados.
const SECCION_DE_PERFIL: Partial<Record<NavTab, string>> = {
  checkin: 'revision',
  roadmap: 'roadmap',
};

// F3.13a: "Home Coach sustituye la entrada del coach" (decisión de Dani,
// 2026-08-07) — la ruta sigue siendo /clients (no romper enlaces existentes
// ni el :athleteId de ClientHub), solo cambian la etiqueta y el icono; el
// contenido en sí lo decide ClientsScreen (HomeCoachScreen prepended).
const COACH_DIA_A_DIA: NavItem[] = [
  // Sin `shortLabel`: medido a 375 px, "REVISIONES" ocupa 68 px de los 86 que
  // toca por destino con cuatro. Ya no hace falta abreviar a "Revisar".
  { id: 'clients',   label: 'Inicio',     icon: 'bolt'            },
  { id: 'reviews',   label: 'Revisiones', icon: 'pending_actions' },
  { id: 'crm',       label: 'CRM',        icon: 'contacts'        },
];

// Los cuatro catálogos. En PC siguen siendo cuatro entradas de la barra
// lateral (hay sitio de sobra y ahorran un clic); en móvil se pliegan en un
// único destino "Biblioteca" que los monta como pestañas. Ver
// CoachLibraryScreen para el porqué del corte.
const COACH_BIBLIOTECA: NavItem[] = [
  // Solo salen en la barra lateral de PC, que usa `label`: sin `shortLabel`.
  { id: 'training',  label: 'Ejercicios', icon: 'fitness_center'  },
  { id: 'nutrition', label: 'Nutrición',  icon: 'restaurant'      },
  { id: 'academy',   label: 'Training Lab', icon: 'school'        },
  { id: 'cardio',    label: 'Cardio',     icon: 'favorite'        },
];

// Solo en la barra lateral de PC (Bloque H, Pantalla 5) — la vista de lunes
// por la mañana, fuera del perfil de un cliente. No entra en
// `COACH_DIA_A_DIA` a propósito: ese array también alimenta
// `COACH_TABS_MOBILE` vía spread, y los cuatro destinos de móvil ya están al
// límite de ancho (ver el comentario de `COACH_TABS_MOBILE`) — añadir aquí
// habría vuelto a romperlo.
const COACH_ESTA_SEMANA: NavItem[] = [
  { id: 'week', label: 'Esta semana', icon: 'calendar_view_week' },
  // Las propuestas del asistente, a pantalla completa. Tampoco entra en
  // `COACH_DIA_A_DIA` por el ancho de la barra de móvil: allí se llega desde
  // el aviso del cliente y desde la propia bandeja del asistente.
  { id: 'propuestas', label: 'Propuestas', icon: 'smart_toy' },
];

// Barra lateral de PC: agrupada con encabezados, nadie pierde un destino.
const COACH_NAV_GROUPS: NavGroup[] = [
  { title: 'Día a día',  items: [...COACH_DIA_A_DIA, ...COACH_ESTA_SEMANA] },
  { title: 'Biblioteca', items: COACH_BIBLIOTECA },
];
// Barra inferior de móvil: cuatro destinos para el coach. Con los siete de
// antes las etiquetas no cabían a los 11 px del Design System y había que
// bajarlas a 10 (la excepción R10 de DESIGN_SYSTEM_STATUS.md); con cuatro
// vuelven al suelo del sistema. Perfil no está porque ya vive en el avatar
// de la cabecera.
const COACH_TABS_MOBILE: NavItem[] = [
  ...COACH_DIA_A_DIA,
  { id: 'library', label: 'Biblioteca', icon: 'folder_open' },
];

// De qué destino de la barra lateral se considera activa cada sección de
// /library, para que en PC se ilumine "Nutrición" y no un genérico.
const LIBRARY_SECTION_TAB: Record<string, NavTab> = {
  ejercicios: 'training',
  nutricion:  'nutrition',
  academia:   'academy',
  cardio:     'cardio',
};
const TAB_LIBRARY_SECTION: Record<string, string> = {
  training:  'ejercicios',
  nutrition: 'nutricion',
  academy:   'academia',
  cardio:    'cardio',
};

// Segmentos de URL válidos por rol — cada pantalla tiene ahora su propia ruta
// (antes solo /clients/* estaba enrutado; el resto vivía en un estado
// `activeTab` que un refresh o el botón atrás de móvil no podían recuperar).
const ATHLETE_PATH_SEGMENTS = ['home', 'training', 'nutrition', 'checkin', 'roadmap', 'academy', 'cardio', 'profile'];
// 'training' | 'nutrition' | 'academy' | 'cardio' siguen aquí aunque ya no
// sean destinos propios del coach: sus rutas viven (redirigen a /library/…)
// para no romper enlaces antiguos ni las notificaciones que navegan ahí.
const COACH_PATH_SEGMENTS = ['clients', 'crm', 'reviews', 'library', 'week', 'training', 'nutrition', 'academy', 'cardio', 'profile'];

// Techo para cualquier carga de sesión (login manual o restauración al
// abrir la app): sin él, un hipo de red deja el logo pulsando para siempre.
const LOGIN_TIMEOUT_MS = 12_000;

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}

function AppContent() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checkins, setCheckins] = useState<WeightCheckIn[]>([]);
  const [loading, setLoading] = useState(true);
  // Gating del primer login del atleta: hasta completar el onboarding guiado no
  // se desbloquea la app. 'checking' mientras consultamos Firestore; el coach
  // pasa directo a 'done'.
  const [onboardingGate, setOnboardingGate] = useState<'checking' | 'missing' | 'done'>('checking');
  // Segundo gate, independiente del anterior: el catálogo de máquinas. Va aparte
  // y no como un paso más del wizard porque son cientos de tarjetas y el wizard
  // no persiste su progreso (17 useState locales que se pierden al cerrar).
  // Aquí sí se reanuda, y "omitir" es una salida legítima que deja recordatorio.
  const [gimnasioGate, setGimnasioGate] = useState<'checking' | 'missing' | 'done'>('checking');
  const navigate = useNavigate();
  const location = useLocation();

  /* 07-9. Botón Atrás de Android. Las capas (Sheet, Dialog) se cierran solas
     porque la primitiva los apila; aquí se decide lo que pasa cuando NO hay
     ninguna capa abierta.

     En la raíz se usa el doble-Atrás con aviso, que es la convención de Android
     y no necesita un diálogo propio. Importa más de lo que parece: hasta ahora
     una pulsación distraída en la pantalla de inicio cerraba la app en seco, y
     eso pasaba también en mitad de un entrenamiento. */
  const salidaArmada = React.useRef(false);

  useEffect(() => { iniciarBotonAtras(); }, []);

  // Contador de lecturas (Fase 8): al ENTRAR a una pantalla se vuelca lo que
  // costó la anterior y se reinicia — así el resumen es "esto ha costado esta
  // pantalla", no un total acumulado desde el arranque. Se salta el primer
  // montaje (nada que reportar todavía).
  const primeraPantalla = React.useRef(true);
  useEffect(() => {
    if (primeraPantalla.current) { primeraPantalla.current = false; return; }
    const resumen = resumenLecturas();
    if (resumen.length > 0) {
      if (import.meta.env.DEV) {
        console.table(resumen);
      } else {
        const total = resumen.reduce((sum, r) => sum + r.documentos, 0);
        migaDePan('lecturas de Firestore', { total, porColeccion: resumen });
      }
    }
    reiniciarContadorLecturas();
  }, [location.pathname]);

  useEffect(() => {
    fijarManejadorDeRuta(() => {
      if (location.pathname !== '/') {
        navigate(-1);
        return;
      }
      if (salidaArmada.current) {
        salirDeLaApp();
        return;
      }
      salidaArmada.current = true;
      showToast('Pulsa Atrás otra vez para salir de En Forma.');
      // La ventana es corta a propósito: si fuera larga, dos pulsaciones
      // separadas por medio minuto contarían como una intención de salir.
      setTimeout(() => { salidaArmada.current = false; }, 2500);
    });
  }, [location.pathname, navigate, showToast]);

  // La pestaña activa se lee directo de la URL (primer segmento) en vez de
  // guardarse en estado — así un refresh o el botón atrás de móvil recuperan
  // la pantalla exacta en la que estaba el usuario, no solo /clients/* como
  // antes. `goToTab` es un `navigate`, salvo por los dos destinos de abajo.
  const goToTab = (tab: NavTab) => {
    const seccion = SECCION_DE_PERFIL[tab];
    navigate(seccion ? `/profile?tab=${seccion}` : `/${tab}`);
  };

  // Barra inferior de móvil: ver utils/anclajeViewport.ts y el <nav> de abajo.
  const { hueco: huecoInferior, ampliada: paginaAmpliada } = useMedidaViewport();
  const campoEnfocado = useCampoDeTextoEnfocado();
  const tecladoAbierto = campoEnfocado || huecoInferior > ALTURA_MINIMA_TECLADO;

  // Comprueba si el atleta ya hizo el onboarding guiado. El coach nunca se gatea.
  useEffect(() => {
    if (!profile) { setOnboardingGate('checking'); return; }
    if (esCoach(profile)) { setOnboardingGate('done'); return; }
    let cancelled = false;
    getOnboarding(profile.email)
      .then(o => {
        if (cancelled) return;
        setOnboardingGate(o?.completedAt ? 'done' : 'missing');
      })
      .catch(() => { if (!cancelled) setOnboardingGate('done'); }); // ante error, no bloquear la app
    return () => { cancelled = true; };
  }, [profile]);

  // Catálogo de máquinas. Se evalúa después del onboarding, no a la vez: sin la
  // anamnesis hecha, preguntar por el gimnasio no tiene sentido. Se muestra solo
  // si nunca se ha tocado; si el atleta lo omitió (`pendienteRecordatorio`), la
  // app se desbloquea y el recordatorio vive en Hoy — no se le vuelve a plantar
  // el catálogo delante en cada arranque.
  useEffect(() => {
    if (!profile || onboardingGate !== 'done') { setGimnasioGate('checking'); return; }
    if (esCoach(profile)) { setGimnasioGate('done'); return; }
    let cancelled = false;
    getGimnasio(profile.email)
      .then(g => {
        if (cancelled) return;
        // Con decisiones a medias (cerró la app a mitad) tampoco cuenta como
        // terminado: el swipe retoma por donde iba. Solo se da por resuelto si
        // lo completó o lo omitió a propósito.
        const tocado = !!g && (g.progresoCatalogo.completado || g.progresoCatalogo.pendienteRecordatorio);
        setGimnasioGate(tocado ? 'done' : 'missing');
      })
      .catch(() => { if (!cancelled) setGimnasioGate('done'); }); // ante error, no bloquear la app
    return () => { cancelled = true; };
  }, [profile, onboardingGate]);
  // El coach archivó a este cliente desde el CRM: ya no tiene acceso. El corte
  // de verdad lo hace el servidor (api/gestionar-acceso.ts desactiva el usuario
  // de Auth y revoca sus sesiones); esto cubre la ventana en que su token aún
  // vale y le da un mensaje claro en vez de un error de permisos.
  const cerrarSiAccesoRevocado = async (p: UserProfile): Promise<boolean> => {
    if (esCoach(p) || p.archivadoCrm !== true) return false;
    setProfile(null);
    setCurrentUser(null);
    setCheckins([]);
    showToast('Tu acceso a la app está desactivado. Escribe a Dani.', 'error');
    try { await signOut(auth); } catch (err) { console.warn('signOut por acceso revocado falló:', err); }
    return true;
  };

  const loadUserSession = async (user: any) => {
    const userProfile = await getOrCreateUserProfile(user.uid, user.email || 'atleta@enforma.com', user.displayName || '');
    const coachRole = esCoach(userProfile);
    if (await cerrarSiAccesoRevocado(userProfile)) return;
    setProfile(userProfile);
    // Si ya hay una URL válida para este rol (ej. F5 en /training), se
    // respeta — es lo que hace que el refresh recupere la pantalla exacta.
    // Si no (login nuevo, o una URL de otro rol en un navegador compartido),
    // aterriza en la pantalla por defecto del rol.
    const seg = location.pathname.split('/')[1];
    const validSegments = coachRole ? COACH_PATH_SEGMENTS : ATHLETE_PATH_SEGMENTS;
    // Los bancos de pruebas (/dev/*) se respetan en desarrollo aunque haya
    // sesión abierta: si no, solo se podían ver con la sesión cerrada.
    if (!validSegments.includes(seg) && !(import.meta.env.DEV && seg === 'dev')) {
      navigate(coachRole ? '/clients' : '/home', { replace: true });
    }
    // Check-ins ya no bloquean el splash de carga — antes el coach esperaba
    // la descarga completa del historial (sin límite) antes de ver ninguna
    // pantalla. `checkins` arranca en [] y toda la UI que depende de él ya
    // tolera la lista vacía, así que puede llegar en segundo plano.
    //
    // Antes esto pasaba primero por `seedInitialCheckinsIfEmpty`, que escribía
    // TRES check-ins inventados (peso, ánimo y feedback del coach de mentira)
    // en la cuenta de cada atleta nuevo — datos de ejemplo colándose como
    // reales en producción, además de una lectura y hasta tres escrituras de
    // más en cada primer arranque. La pantalla ya tolera perfectamente un
    // historial vacío (ver el comentario de arriba), así que se quita: quien
    // quiera ver el aspecto de la pantalla con datos puede usar el modo local.
    getCheckIns(coachRole ? undefined : user.uid) // coach: sin filtro; atleta: solo el suyo
      .then(setCheckins)
      .catch(err => console.error('Error cargando check-ins:', err));
    // Última vez que el atleta abrió la app — solo lectura para el coach (tarjetas
    // de "Clientes"), sin efecto en gating ni en ninguna otra pantalla. No bloquea
    // el arranque: si falla (offline, permisos), la sesión sigue igual.
    if (!coachRole) {
      updateUserProfile(user.uid, { lastLoginAt: new Date().toISOString() })
        .catch(err => console.error('Error guardando lastLoginAt:', err));
    }
  };

  // Subscribe once on mount — handles session restore when the page reloads with an
  // existing Firebase session. Does NOT re-run on manual logins (those go through
  // handleLoginSuccess directly, avoiding a Firebase null response wiping mock users).
  useEffect(() => {
    // El `clearTimeout` vivía dentro del callback de `onAuthStateChanged`, así
    // que se cancelaba en cuanto Firebase confirmaba el usuario — ANTES de
    // esperar a `loadUserSession`. Si esa lectura de Firestore se colgaba, ya
    // no quedaba ningún salvavidas y la sesión no se restauraba nunca. Ahora el
    // timeout cubre la operación completa, con Promise.race, igual que en
    // handleLoginSuccess.
    const safetyTimeout = setTimeout(() => {
      setLoading(false);
      showToast('Ha tardado demasiado en cargar tu sesión. Recarga la página.', 'error');
    }, LOGIN_TIMEOUT_MS);

    // Antes había aquí un `getRedirectResult` para resolver la vuelta del
    // redirect de Google, con una bandera `sessionLoaded` para que
    // onAuthStateChanged no cargara la sesión dos veces. Al quitar Google
    // Sign-In (B-3/B-4) ya no hay ningún redirect que resolver, y con él se va
    // también 03-8: aquel `catch` mandaba el error solo a la consola, así que un
    // fallo de acceso por redirect no producía ni un mensaje en pantalla.
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      try {
        if (user) {
          // Antes de tocar nada: si la caché persistida es de otra cuenta, se
          // tira. Va lo primero para que no llegue a pintarse un dato ajeno.
          asegurarCacheDeEstaCuenta(user.uid);
          setCurrentUser(user);
          // Sin rol todavía (el perfil aún no ha cargado): se afina más abajo,
          // en el efecto que sigue a `profile`. Aquí importa sobre todo que
          // desde este instante cualquier error que reporte Sentry venga
          // atado a alguien, no a "anónimo".
          identificarUsuario(user.email);
          await loadUserSession(user);
        } else {
          asegurarCacheDeEstaCuenta(null);
          setCurrentUser(null);
          setProfile(null);
          setCheckins([]);
          identificarUsuario(null);
        }
      } catch (err) {
        console.error('Error restoring session:', err);
        setCurrentUser(null);
        setProfile(null);
      } finally {
        clearTimeout(safetyTimeout);
        setLoading(false);
      }
    });

    return () => {
      clearTimeout(safetyTimeout);
      unsubscribe();
    };
    // Un solo listener de sesión para toda la vida de la app: con
    // loadUserSession/showToast (nuevas en cada render) se volvería a
    // suscribir a Firebase Auth en cada pintado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ═══════════════════════════════════════════════════════════════════════
     TODOS los hooks van aquí, por encima del primer `return` condicional.

     Este componente tiene cuatro salidas tempranas (escaparate, banco de
     pruebas, splash de carga y pantalla de bienvenida) y debajo de ellas vivían
     tres hooks. Eso rompe la regla de orden de React: en el render donde
     `loading` es true no se llamaban, y en el siguiente sí — que es
     exactamente lo que produce el «change in the order of Hooks» y, con él,
     estado leído de la posición equivocada. `eslint` lo marcaba como error.

     El precio de subirlos es que `profile` todavía puede ser null aquí, así que
     cada uno se escribe a prueba de eso y las consultas van con `enabled`. No
     disparan nada hasta que hay perfil.
     ═══════════════════════════════════════════════════════════════════════ */

  // Null-safe a propósito: se evalúa antes de la puerta de sesión.
  const isCoach = esCoach(profile);

  /* Insignia de «Revisiones» del coach (K-05). Solo LEE de la caché: no carga nada
     al arrancar. Se rellena cuando el coach abre la lista de clientes o la bandeja,
     que son las que piden las respuestas (misma consulta, misma ventana). */
  const revisionesSinLeer = useRevisionesSinLeer(isCoach && profile ? profile.userId : '', false);

  /* Insignia del «+» del atleta: pasos que le faltan de la revisión semanal.
     Igual que la del coach, solo LEE de la caché (`false`): se rellena cuando
     abre Check-ins o la hoja del «+», que son las que cargan esos datos. */
  const { faltan: pasosDeRevision } = useRevisionDeLaSemana(!isCoach && profile ? profile.email : '', false, ajustesRevisionDe(profile));

  /* Cuántas propuestas del asistente están sin decidir. Solo para el
     contador de la cabecera de móvil; comparte clave (y caché) con la bandeja
     del asistente, la pantalla de Propuestas y el aviso de Inicio. */
  const { data: propuestasPendientes = 0 } = useQuery({
    queryKey: ['aiProposalsPendientes'],
    queryFn: getPendingAiProposals,
    select: (lista: unknown[]) => lista.length,
    enabled: isCoach,
  });

  // El login ya etiquetó al usuario (arriba, en onAuthStateChanged); esto solo
  // añade el rol en cuanto el perfil termina de cargar, para poder filtrar en
  // Sentry "solo fallos de atletas" o "solo del coach" sin tener que abrir cada
  // error uno a uno.
  useEffect(() => {
    if (currentUser?.email) identificarUsuario(currentUser.email, isCoach ? 'coach' : 'atleta');
  }, [currentUser?.email, isCoach]);

  // 14-08 (tarea 23). Necesario aquí, no solo en LocalModeBanner: con aviso
  // visible, la cabecera de móvil ya no es lo primero pegado al borde físico
  // (el aviso se cuela delante en el flujo, ver LocalModeBanner) y no debe
  // reservar la Dynamic Island otra vez — el aviso ya la reserva en su propio
  // `pt`. Sin esto quedaba un hueco negro entre el aviso y la cabecera.
  const { aviso: avisoConexion } = useAvisoConexion();

  // F3.13e: tipos que el coach silenció en Ajustes › Notificaciones. Vacío
  // para el atleta (ese panel es coach-only, ver ProfileScreen).
  const mutedNotifTypes = useMemo(() => {
    const prefs = profile?.notificationPrefs;
    if (!prefs) return undefined;
    const muted = (Object.entries(prefs) as [NotificationType, boolean | undefined][])
      .filter(([, on]) => on === false)
      .map(([type]) => type);
    return muted.length ? new Set(muted) : undefined;
  }, [profile?.notificationPrefs]);

  // Mismo query key que HomeScreen — comparten caché, esto no dispara una
  // petición extra. Solo hace falta saber si hay ALGO asignado (el tutorial,
  // F3.12, arranca cuando el coach publica el plan), no la lista en sí.
  const athleteUserId = profile?.userId;
  // Migración 24-08: `workoutAssignments` pasa de UID a email y durante el
  // paso hacen falta las dos claves (ver db/clavesDeAtleta.ts).
  const clavesAtleta = profile ? { uid: profile.userId, email: profile.email } : null;
  const { data: tutorialGateAssignments = [], isPending: cargandoPlanGate } = useQuery({
    queryKey: ['workoutAssignments', athleteUserId],
    queryFn: () => getWorkoutAssignmentsForAthlete(clavesAtleta!),
    enabled: !!clavesAtleta && !isCoach,
  });
  // 14-08 (tarea 8). El atleta terminaba el wizard y caía en una app vacía:
  // Rutinas, Academia y Nutrición sin nada que enseñar hasta que el coach
  // publicara el plan. `hasPlan` ya existía para el tutorial (F3.12); se
  // reutiliza aquí para lo mismo que allí — "el coach ya le asignó algo" — en
  // vez de inventar una segunda señal que pudiera desincronizarse de la
  // primera.
  const hasPlan = !isCoach && tutorialGateAssignments.length > 0;
  // T7.b (18-08): la puerta de la sala de espera deja de ser "¿hay
  // asignaciones?" y pasa a ser "¿el coach pulsó Mostrar el plan al
  // atleta?" — antes se abría sola en cuanto existía una sola asignación,
  // y Dani no controlaba el momento. `hasPlan` se conserva tal cual: sigue
  // siendo la señal de "hay algo que publicar" que decide si el botón del
  // coach puede pulsarse (ClientWorkoutsPanel) y la que arranca el tour
  // (TutorialEngine ya se dispara con planVisible, no con hasPlan).
  const planVisible = !isCoach && !!profile?.planPublishedAt;
  // Solo redirige cuando la consulta YA resolvió: mientras está en vuelo,
  // `hasPlan` vale `false` por el default de `tutorialGateAssignments = []`,
  // y sin esta guarda un atleta con plan real que entrara por un enlace
  // directo a /training rebotaría a Hoy durante ese primer instante.
  const bloquearSinPlan = !cargandoPlanGate && !planVisible;

  /* El tour necesita DOS señales, no una.
     `planVisible` dice que el coach pulsó «Mostrar el plan al atleta»; eso es
     lo que decide cuándo se abre la app, y así se queda. Pero como marca del
     perfil que es, se queda puesta para siempre: si luego no queda ningún
     entrenamiento asignado —se reasignó el mesociclo, se borró, o se publicó
     antes de terminar de montarlo— el tour arrancaba igual y paseaba al atleta
     por pantallas vacías. Los pasos que piden tocar una serie o una comida no
     tenían nada que tocar, así que no se podían completar y el tour se quedaba
     encallado.
     Se exige además que exista algo asignado de verdad. Si aún no lo hay, el
     tour espera: `hasPlan` ya se refresca solo al volver a primer plano (ver el
     listener de abajo), así que arrancará en cuanto llegue el plan real. */
  const tourConContenido = planVisible && hasPlan;

  /* 14-08 (tarea 9), ampliado en T7.b (18-08). El tour automático
     (TutorialEngine) arranca solo en cuanto `hasPlan` pasa a `true` — la
     lógica en sí ya estaba bien. El bug real está aquí: esta consulta
     comparte los valores por defecto globales del QueryClient (`main.tsx`:
     staleTime 10 min, refetchOnWindowFocus apagado, a propósito para no
     multiplicar lecturas de Firestore en el resto de la app). Un atleta que
     termina el wizard, deja la app en segundo plano y vuelve cuando el
     coach YA publicó el plan se encontraba con que `hasPlan` seguía en
     `false` de una sesión que nunca refrescaba sola — ni el tour saltaba,
     ni la sala de espera se abría.

     `planPublishedAt` tiene el MISMO problema y encima es peor: vive en
     `profile`, que aquí es `useState` plano (no una query), así que ni
     siquiera un `invalidateQueries` lo refresca — hace falta releer el
     perfil entero con `handleRefreshData`. Se refresca a mano cada pieza
     mientras haga falta, y cada una deja de pedirse en cuanto se resuelve;
     el listener entero se quita cuando las dos ya están resueltas. */
  useEffect(() => {
    if (isCoach || !athleteUserId || (hasPlan && planVisible)) return;
    const sub = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return;
      if (!hasPlan) queryClient.invalidateQueries({ queryKey: ['workoutAssignments', athleteUserId] });
      if (!planVisible) void handleRefreshData();
    });
    return () => { sub.then(h => h.remove()); };
    // handleRefreshData es nueva en cada render: el listener solo se rehace
    // cuando cambia lo que decide si hace falta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCoach, hasPlan, planVisible, athleteUserId, queryClient]);

  // Punto rojo en Hoy mientras el catálogo de máquinas siga a medias. Sin cifra:
  // el recuento exacto está en la tarjeta de dentro, y un número en la pestaña
  // competiría con el de revisiones, que sí es trabajo que le llega de fuera.
  // Comparte queryKey con MiGimnasioPanel, así que no añade una lectura.
  const { pendiente: gimnasioPendiente } = useGimnasioPendiente(profile?.email ?? '', !!profile && !isCoach);

  // `useTourTarget` no llama a ningún hook —devuelve una callback de ref— pero
  // se llama `use*`, así que la regla lo trata como uno. Se resuelve aquí en vez
  // de en el JSX de la barra de navegación, que está detrás de los gates.
  const navTabsRef = useTourTarget('nav-tabs');
  const [herramientasAbiertas, setHerramientasAbiertas] = useState(false);
  // Mismo motivo por el que estas tres no pueden resolverse dentro del
  // .map() de mobileTabs más abajo: una ref inline nueva en cada render
  // reengancha el elemento y dispara un bucle de renders (Maximum update
  // depth exceeded) en cuanto un paso del tour está escuchando el registro.
  const navTabTrainingRef = useTourTarget('nav-tab-training');
  const navTabNutritionRef = useTourTarget('nav-tab-nutrition');
  const navTabAcademyRef = useTourTarget('nav-tab-academy');

  const handleRefreshData = async () => {
    if (currentUser) {
      try {
        const userProfile = await getOrCreateUserProfile(currentUser.uid, currentUser.email || 'atleta@enforma.com', currentUser.displayName || '');
        if (await cerrarSiAccesoRevocado(userProfile)) return;
        setProfile(userProfile);
        const coachRole = esCoach(userProfile);
        const checks = await getCheckIns(coachRole ? undefined : currentUser.uid);
        setCheckins(checks);
      } catch (err) {
        console.error(err);
      }
    }
  };

  // El login por credenciales llamaba directo a loadUserSession sin ningún
  // salvavidas: si la primera lectura de Firestore se quedaba colgada (hipo de
  // red, token todavía no propagado), el `finally` de abajo no se ejecutaba
  // nunca y la persona se quedaba viendo el logo pulsando para siempre, sin
  // mensaje y sin forma de reintentar. La restauración automática de sesión
  // (el otro useEffect, arriba) sí tenía un `setTimeout` de 8 s para esto
  // mismo — este era el único camino de login sin red de seguridad.
  const handleLoginSuccess = async (user: any) => {
    setLoading(true);
    setCurrentUser(user);
    try {
      await Promise.race([
        loadUserSession(user),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout-cargando-sesion')), LOGIN_TIMEOUT_MS)
        ),
      ]);
    } catch (err: any) {
      console.error('Error loading profile after login:', err);
      showToast(
        err?.message === 'timeout-cargando-sesion'
          ? 'Ha tardado demasiado en cargar tu sesión. Vuelve a intentarlo.'
          : 'No se pudo cargar tu perfil. Vuelve a intentarlo.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  // El escaparate de primitivas va ANTES de la puerta de sesión: son piezas sin
  // datos, no necesitan Firebase ni un perfil, y pedir un login para mirar un
  // botón es fricción sin motivo. Solo existe en desarrollo (ver UiShowcase).
  if (UiShowcase && location.pathname === '/ui') {
    return (
      <div className="min-h-screen bg-bg p-4">
        <Suspense fallback={<div className="min-h-screen bg-bg" />}>
          <UiShowcase />
        </Suspense>
      </div>
    );
  }

  if (CardioLiveDemo && location.pathname === '/dev/cardio-live') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <CardioLiveDemo />
      </Suspense>
    );
  }

  if (CardioMiniPlayerDemo && location.pathname === '/dev/cardio-mini-player') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <CardioMiniPlayerDemo />
      </Suspense>
    );
  }

  if (GimnasioHarness && location.pathname === '/dev/gimnasio') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <GimnasioHarness />
      </Suspense>
    );
  }

  if (CalendarioHarness && location.pathname === '/dev/calendario') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <CalendarioHarness />
      </Suspense>
    );
  }

  if (TrainingLabHarness && location.pathname === '/dev/training-lab') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <TrainingLabHarness />
      </Suspense>
    );
  }

  if (RevisionHarness && location.pathname === '/dev/revision') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RevisionHarness />
      </Suspense>
    );
  }

  if (RevisionCoachHarness && location.pathname === '/dev/revision-coach') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RevisionCoachHarness />
      </Suspense>
    );
  }

  if (RevisionesHarness && location.pathname === '/dev/revisiones') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RevisionesHarness />
      </Suspense>
    );
  }

  if (BandejaHarness && location.pathname === '/dev/bandeja') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <BandejaHarness />
      </Suspense>
    );
  }

  if (BandejaCrmHarness && location.pathname === '/dev/crm-bandeja') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <BandejaCrmHarness />
      </Suspense>
    );
  }

  if (RespuestaHarness && location.pathname === '/dev/respuesta') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RespuestaHarness />
      </Suspense>
    );
  }

  if (AvisosHarness && location.pathname === '/dev/avisos') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <AvisosHarness />
      </Suspense>
    );
  }

  if (MensajesHarness && location.pathname === '/dev/mensajes') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <MensajesHarness />
      </Suspense>
    );
  }

  if (PaseoHarness && location.pathname === '/dev/paseo') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PaseoHarness />
      </Suspense>
    );
  }

  if (PreguntasHarness && location.pathname === '/dev/preguntas') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PreguntasHarness />
      </Suspense>
    );
  }

  if (PrimeraSemanaHarness && location.pathname === '/dev/primera-semana') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PrimeraSemanaHarness />
      </Suspense>
    );
  }

  if (RoadmapHarness && location.pathname === '/dev/roadmap') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RoadmapHarness />
      </Suspense>
    );
  }

  if (MenusHarness && location.pathname === '/dev/menus') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <MenusHarness />
      </Suspense>
    );
  }

  if (HojaHarness && location.pathname === '/dev/hoja') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <HojaHarness />
      </Suspense>
    );
  }

  if (PlantillaHarness && location.pathname === '/dev/plantilla') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PlantillaHarness />
      </Suspense>
    );
  }
  if (SeriesHarness && location.pathname === '/dev/series') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <SeriesHarness />
      </Suspense>
    );
  }
  if (HipotesisBloqueHarness && location.pathname === '/dev/hipotesis-bloque') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <HipotesisBloqueHarness />
      </Suspense>
    );
  }
  if (PlanSemanaHarness && location.pathname === '/dev/plan-semana') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PlanSemanaHarness />
      </Suspense>
    );
  }
  if (CabeceraClienteHarness && location.pathname === '/dev/cabecera-cliente') {
    return (
      <Suspense fallback={null}>
        <CabeceraClienteHarness />
      </Suspense>
    );
  }
  if (AltaHarness && location.pathname === '/dev/alta') {
    return (
      <Suspense fallback={null}>
        <AltaHarness />
      </Suspense>
    );
  }
  if (RepasoAltaHarness && location.pathname === '/dev/repaso-alta') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RepasoAltaHarness />
      </Suspense>
    );
  }
  if (RepasoHarness && location.pathname === '/dev/repaso') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RepasoHarness />
      </Suspense>
    );
  }
  if (RepasoEnMenuHarness && location.pathname === '/dev/repaso-en-menu') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RepasoEnMenuHarness />
      </Suspense>
    );
  }
  if (MiMenuHarness && location.pathname === '/dev/mi-menu') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <MiMenuHarness />
      </Suspense>
    );
  }
  if (NutricionHarness && location.pathname === '/dev/nutricion') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <NutricionHarness />
      </Suspense>
    );
  }
  if (VariantesHarness && location.pathname === '/dev/variantes') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <VariantesHarness />
      </Suspense>
    );
  }
  if (CierreAtletaHarness && location.pathname === '/dev/cierre-atleta') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <CierreAtletaHarness />
      </Suspense>
    );
  }
  if (BloqueAtletaHarness && location.pathname === '/dev/bloque-atleta') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <BloqueAtletaHarness />
      </Suspense>
    );
  }
  if (VistaPreviaHarness && location.pathname === '/dev/vista-previa') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <VistaPreviaHarness />
      </Suspense>
    );
  }
  if (OrdenCicloHarness && location.pathname === '/dev/orden-ciclo') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <OrdenCicloHarness />
      </Suspense>
    );
  }
  if (PlatosDelClienteHarness && location.pathname === '/dev/platos') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PlatosDelClienteHarness />
      </Suspense>
    );
  }
  if (PaquetesHarness && location.pathname === '/dev/paquetes') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <PaquetesHarness />
      </Suspense>
    );
  }
  if (MaticesHarness && location.pathname === '/dev/matices') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <MaticesHarness />
      </Suspense>
    );
  }
  if (AutopilotoHarness && location.pathname === '/dev/autopiloto') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <AutopilotoHarness />
      </Suspense>
    );
  }
  if (RetosHarness && location.pathname === '/dev/retos') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RetosHarness />
      </Suspense>
    );
  }
  if (FichaHarness && location.pathname === '/dev/ficha') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <FichaHarness />
      </Suspense>
    );
  }
  if (HipotesisHarness && location.pathname === '/dev/hipotesis') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <HipotesisHarness />
      </Suspense>
    );
  }
  if (AlternasHarness && location.pathname === '/dev/alternas') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <AlternasHarness />
      </Suspense>
    );
  }
  if (EntrenoHarness && location.pathname === '/dev/entreno') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <EntrenoHarness />
      </Suspense>
    );
  }
  if (ProgresionHarness && location.pathname === '/dev/progresion') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <ProgresionHarness />
      </Suspense>
    );
  }

  if (RecetarioHarness && location.pathname === '/dev/recetario') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <RecetarioHarness />
      </Suspense>
    );
  }

  if (AvisosPushHarness && location.pathname === '/dev/avisos') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <AvisosPushHarness />
      </Suspense>
    );
  }

  if (AsignadosHarness && location.pathname === '/dev/asignados') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <AsignadosHarness />
      </Suspense>
    );
  }

  // Banco de pruebas del wizard de alta: sin esto había que crear una cuenta
  // nueva de verdad cada vez que se quería ver un paso concreto. Misma poda
  // en producción que UiShowcase/GimnasioHarness.
  if (AthleteOnboardingWizard && import.meta.env.DEV && location.pathname === '/dev/onboarding') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-bg" />}>
        <AthleteOnboardingWizard
          profile={{
            userId: 'dev', email: 'dev@example.com', displayName: 'Dev Atleta',
            role: 'client', avatarUrl: '', level: 0, currentStreak: 0, maxStreak: 0,
            initialWeight: 0, targetWeight: 0, actualWeight: 0,
          } as UserProfile}
          onComplete={() => console.log('onComplete')}
        />
      </Suspense>
    );
  }

  // Banco de pruebas del muro legal, misma poda que el del wizard de alta: sin
  // esto hay que crear una cuenta nueva de verdad para ver los tres pasos.
  if (import.meta.env.DEV && location.pathname === '/dev/legal') {
    const perfilDev = {
      userId: 'dev', email: 'dev@example.com', displayName: 'Dev Atleta',
      role: 'client', avatarUrl: '', level: 0, currentStreak: 0, maxStreak: 0,
      initialWeight: 0, targetWeight: 0, actualWeight: 0,
    } as UserProfile;
    // El muro real es el de UNA página (D1, 29-10); `?clasico=1` enseña el de dos
    // pasos, que sigue sirviendo a Perfil › Ajustes en modo revisión.
    const clasico = new URLSearchParams(location.search).get('clasico') === '1';
    return (
      <div className="min-h-screen bg-bg">
        <Suspense fallback={<Splash texto="Un momento..." />}>
          {!clasico ? (
            <MuroLegalUnificado
              profile={perfilDev}
              guardar={async nuevas => { console.log('guardaría', nuevas); return nuevas; }}
              onCompletado={legal => console.log('onCompletado', legal)}
              onSalir={() => console.log('onSalir')}
            />
          ) : (
            <AceptacionLegalGate
              profile={perfilDev}
              guardar={async nuevas => { console.log('guardaría', nuevas); return nuevas; }}
              onCompletado={legal => console.log('onCompletado', legal)}
              onSalir={() => console.log('onSalir')}
            />
          )}
        </Suspense>
      </div>
    );
  }

  if (loading) {
    return <Splash texto="Cargando tu sesión..." />;
  }

  if (!currentUser || !profile) {
    return <WelcomeScreen onLoginSuccess={handleLoginSuccess} />;
  }

  /* Muro legal. Va ANTES del alta a propósito: el primer dato que el atleta
     escribe en la app es su fecha de nacimiento y su peso —dato de salud, art.
     9 del RGPD— y para entonces el consentimiento ya tiene que estar dado.
     También lo ven los atletas antiguos, que nunca aceptaron nada porque hasta
     ahora no había nada que aceptar; y lo vuelven a ver si un documento sube de
     versión. El coach no: es el responsable del tratamiento, no el interesado. */
  if (debeAceptarLegal(profile)) {
    return (
      <div className="min-h-screen bg-bg">
        {/* Splash y no `null`: con `null` este contenedor a pantalla completa
            es un rectángulo negro y vacío mientras baja el chunk — el mismo
            "la app se ha colgado" que se describe arriba, en Splash. */}
        <Suspense fallback={<Splash texto="Un momento..." />}>
          {/* Desde el 29-10 (D1) el muro es de UNA página: los dos textos con sus
              casillas debajo y la del asistente dentro de Términos, opcional. */}
          <MuroLegalUnificado
            profile={profile}
            onCompletado={legal => setProfile(p => (p ? { ...p, legal } : p))}
            onSalir={async () => {
              try { await signOut(auth); } catch (err) { console.error('signOut falló:', err); }
              setCurrentUser(null);
              void limpiarDatosDeSesion(queryClient);
            }}
          />
        </Suspense>
      </div>
    );
  }

  // Primer login del atleta: onboarding guiado obligatorio antes de ver la app.
  if (!isCoach && onboardingGate !== 'done') {
    if (onboardingGate === 'missing') {
      return (
        <Suspense fallback={<Splash texto="Preparando tu alta..." />}>
          <AthleteOnboardingWizard
            profile={profile}
            onComplete={() => setOnboardingGate('done')}
            onNombre={datos => setProfile(p => (p ? { ...p, ...datos } : p))}
          />
        </Suspense>
      );
    }
    // 'checking' — misma splash que la carga de sesión
    return <Splash texto="Preparando tu experiencia..." />;
  }

  // Segundo gate: el catálogo de máquinas, justo después de la anamnesis.
  // "Omitir" no bloquea — marca el recordatorio y deja pasar (lo recoge Hoy).
  if (!isCoach && gimnasioGate === 'missing') {
    return (
      <Suspense fallback={<Splash texto="Cargando tu gimnasio..." />}>
        <CatalogoSwipe
          email={profile.email}
          onCompletado={() => setGimnasioGate('done')}
          onOmitir={() => setGimnasioGate('done')}
        />
      </Suspense>
    );
  }

  // Tercer gate: sin plan publicado, bloqueo total — mismo patrón que el
  // wizard de alta y el catálogo de gimnasio arriba, no la barra reducida a
  // Hoy/Perfil que hubo aquí antes (16-08, a petición de Dani: nada de
  // navegación, una única pantalla de espera hasta que haya plan).
  if (!isCoach && bloquearSinPlan) {
    return (
      <Suspense fallback={<Splash texto="Cargando..." />}>
        <PlanEnEsperaScreen
          profile={profile}
          checkins={checkins}
          onLogOut={() => {
            setCurrentUser(null);
            void limpiarDatosDeSesion(queryClient);
          }}
          onProfileChanged={updates => setProfile(p => p ? { ...p, ...updates } as UserProfile : p)}
        />
      </Suspense>
    );
  }

  // Las preguntas frecuentes y el paseo por la app (Perfil › Ajustes › Soporte)
  // se pintan EN VEZ de la aplicación, no dentro: el paseo monta las pantallas
  // reales con un atleta de ejemplo y no puede convivir con las de verdad.
  if (!isCoach && (location.pathname === '/paseo' || location.pathname === '/preguntas')) {
    return (
      <Suspense fallback={<Splash texto="Cargando..." />}>
        <GuiaDelAtleta
          profile={profile}
          pantalla={location.pathname === '/paseo' ? 'paseo' : 'preguntas'}
          onProfileChanged={updates => setProfile(p => p ? { ...p, ...updates } as UserProfile : p)}
        />
      </Suspense>
    );
  }

  // Barra del atleta: Hoy · Rutinas · [+] · Nutrición · Perfil. El «+» abre la
  // hoja de herramientas (Training Lab, Cardio, Check-ins); en escritorio la
  // barra lateral sigue con los cinco destinos de siempre (ATHLETE_TABS).
  const mobileTabs: (NavItem | typeof BOTON_HERRAMIENTAS)[] = isCoach
    ? COACH_TABS_MOBILE
    : [ATHLETE_TABS[0], ATHLETE_TABS[1], BOTON_HERRAMIENTAS, ATHLETE_TABS[3], ATHLETE_TABS[4]];
  const navGroups = isCoach ? COACH_NAV_GROUPS : [{ items: ATHLETE_TABS }];
  const pendingCount = isCoach ? revisionesSinLeer.total : 0;

  // Pestaña activa para resaltar la nav — el primer segmento de la URL, ya
  // no un estado aparte que podía desincronizarse de dónde estaba el usuario.
  const pathTab = location.pathname.split('/')[1] as NavTab;

  // En /library/<sección> el primer segmento es siempre 'library', así que la
  // barra lateral (que sigue listando los cuatro catálogos por separado)
  // necesita saber a cuál de ellos corresponde. La barra de móvil, que solo
  // tiene el destino 'library', se ilumina con el segmento tal cual.
  const librarySection = pathTab === 'library' ? location.pathname.split('/')[2] : undefined;
  const esActiva = (id: NavTab) =>
    pathTab === id || (librarySection != null && LIBRARY_SECTION_TAB[librarySection] === id);
  const herramientasActivas = ['academy', 'cardio', 'checkin'].some(t => esActiva(t as NavTab));

  // Los cuatro catálogos ya no tienen ruta propia para el coach: se navega
  // directo a su sección de /library para no pasar por el redirect (que sigue
  // ahí, pero para enlaces antiguos, no para un clic de la propia barra).
  const goToNav = (id: NavTab) =>
    isCoach && TAB_LIBRARY_SECTION[id] ? navigate(`/library/${TAB_LIBRARY_SECTION[id]}`) : goToTab(id);

  // Cliente activo para el asistente IA: el :athleteId de /clients/* es el email
  // URL-encodeado (ver ClientsScreen), así el chat sabe a quién se refiere "este cliente".
  // También el cliente abierto en Revisiones (/reviews/<email>): «Preparar» lanza
  // desde ahí la tarea de revisión y el chat tiene que nacer sobre ese cliente.
  const clientRouteMatch = location.pathname.match(/^\/clients\/([^/]+)/)
    ?? location.pathname.match(/^\/reviews\/([^/]+@[^/]+)/);
  const activeAthleteEmail = clientRouteMatch ? decodeURIComponent(clientRouteMatch[1]) : undefined;

  // P1-3 de la auditoría visual se arregló aquí con un suelo de 172 px: el
  // FAB del Asistente IA flotaba abajo-derecha y tapaba el último bloque de
  // contenido en ClientHub/CRM Pagos/Cardio Zonas. Ese suelo ya no hace
  // falta —en móvil el disparador se ha mudado a la cabecera, junto al
  // avatar, y no hay nada flotando que tapar—, así que el hueco vuelve a ser
  // solo el de la barra de navegación y el contenido recupera 60 px.
  return (
    <div className="min-h-screen text-ink bg-bg flex flex-col md:flex-row pb-[calc(var(--nav-h)+1rem)] md:pb-0">
    {/* Por encima del router (F2 del plan de réplica FITIV): el motor de la
        sesión de cardio en vivo tiene que sobrevivir a navegar fuera de
        /cardio, así que se monta aquí, no dentro de CardioScreen. Deshabilitado
        para coach — el módulo de cardio es solo del atleta. */}
    <CardioSessionProvider profile={profile} enabled={!isCoach}>
    <TutorialEngine
      profile={profile}
      planVisible={tourConContenido}
      currentTab={pathTab}
      onNavigate={goToTab}
      onProfileChanged={updates => setProfile(p => p ? { ...p, ...updates } as UserProfile : p)}
    >

      <LocalModeBanner />
      {!isCoach && <CardioMiniPlayer currentPath={location.pathname} onOpen={() => navigate('/cardio')} />}

      {/* TOP DESKTOP HEADER */}
      <header className="hidden md:flex justify-between items-center w-full px-8 h-[var(--header-h)] pt-[var(--safe-top)] bg-bg fixed top-0 left-0 border-b border-hairline shadow-e1 z-[var(--z-header)]">
        <div className="flex items-center gap-2 text-accent-ink">
          <AtlasLogo alt="En Forma" className="w-6 h-6 object-contain" />
          <Wordmark />
          <span className="text-caption bg-surface border border-hairline text-ink-2 px-2 rounded-control font-mono uppercase ml-2 select-none">
            {isCoach ? 'Modo entrenador' : 'Modo atleta'}
          </span>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <NotificationBell recipientEmail={profile.email} onNavigate={goToTab} mutedTypes={mutedNotifTypes} />
            <span className="w-px h-6 bg-hairline"></span>
            <div {...pulsable(() => goToTab('profile'), 'Ir a mi perfil')} className="flex items-center gap-2 cursor-pointer">
              <Avatar src={profile.avatarUrl} name={profile.displayName} alt="Avatar" className="w-7 h-7 rounded-full object-cover border border-accent/40" />
              <span className="text-label font-sans font-medium text-ink">{profile.displayName}</span>
            </div>
          </div>
        </div>
      </header>

      {/* MOBILE HEADER */}
      <header className={`md:hidden flex justify-between items-center w-full px-4 h-[var(--header-h)] bg-bg border-b border-hairline shadow-e1 sticky top-0 z-[var(--z-header)] ${avisoConexion === 'ok' ? 'pt-[var(--safe-top)]' : ''}`}>
        <div className="flex items-center gap-2 text-accent-ink">
          <AtlasLogo alt="En Forma" className="w-6 h-6 object-contain" />
          <Wordmark />
          <span className="text-caption bg-hairline text-ink-2 px-2 rounded-control font-bold uppercase select-none">
            {isCoach ? 'C' : 'A'}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {/* Asistente IA. En escritorio sigue siendo el botón flotante de
              abajo-derecha; en móvil vive aquí, junto al avatar. Flotando
              tapaba el último bloque de contenido de cada pantalla (P1-3 de
              la auditoría visual) y obligaba a reservarle 172 px de hueco al
              final del layout; en la cabecera no tapa nada. Dispara el mismo
              evento que ya usaba ClientHub para abrir el panel. */}
          {isCoach && (
            <button
              onClick={() => window.dispatchEvent(new CustomEvent(OPEN_AI_PANEL_EVENT))}
              aria-label={propuestasPendientes > 0
                ? `Asistente · ${propuestasPendientes} propuestas por revisar`
                : 'Asistente'}
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-accent-ink transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-line"
            >
              <Icon name="smart_toy" size="m" filled />
              {/* El contador de pendientes. En escritorio vive en el botón
                  flotante del propio panel, que es `md:` — en el móvil no
                  había nada que dijera que hay propuestas esperando. */}
              {propuestasPendientes > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-warning text-on-fill font-mono text-caption font-bold flex items-center justify-center">
                  {propuestasPendientes}
                </span>
              )}
            </button>
          )}
          <NotificationBell recipientEmail={profile.email} onNavigate={goToTab} mutedTypes={mutedNotifTypes} />
          <div {...pulsable(() => goToTab('profile'), 'Ir a mi perfil')} className="w-6 h-6 rounded-full overflow-hidden border border-accent/40">
            <Avatar src={profile.avatarUrl} name={profile.displayName} alt="Avatar" className="w-full h-full object-cover" />
          </div>
        </div>
      </header>

      {/* DESKTOP SIDEBAR */}
      {/* En PC no se pliega nada: los siete destinos del coach siguen a un
          clic, solo se agrupan bajo encabezados (Día a día / Biblioteca) para
          que se lea de un vistazo qué es trabajo diario y qué es catálogo. El
          atleta usa un único grupo sin título, así el render es el mismo. */}
      <nav className="hidden md:flex flex-col w-[var(--sidebar-w)] bg-bg h-screen fixed left-0 top-[var(--header-h)] border-r border-hairline p-6 justify-between select-none overflow-y-auto">
        <div className="flex flex-col gap-6">
          {navGroups.map((group, gi) => (
            <div key={group.title ?? gi} className="flex flex-col gap-1">
              {group.title && (
                <h2 className="px-4 pb-2 font-sans text-caption font-bold uppercase tracking-widest text-ink-4">
                  {group.title}
                </h2>
              )}
              {group.items.map((tab) => {
                const activa = esActiva(tab.id);
                return (
                  <button
                    key={tab.id}
                    onClick={() => goToNav(tab.id)}
                    aria-current={activa ? 'page' : undefined}
                    className={`flex items-center gap-4 p-3 rounded-control transition-[color,background-color,border-color,opacity,transform,box-shadow] text-left group ${activa ? 'bg-accent text-on-accent font-bold' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}
                  >
                    <Icon name={tab.icon} size="l" filled={activa} className="group-hover:scale-110 transition-transform" />
                    <span className="font-sans text-label uppercase tracking-wider font-bold flex-1">{tab.label}</span>
                    {tab.id === 'reviews' && pendingCount > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-data animate-pulse"></span>
                    )}
                    {tab.id === 'home' && !isCoach && gimnasioPendiente && (
                      <span className="w-1.5 h-1.5 rounded-full bg-danger" aria-label="Catálogo de máquinas a medias"></span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {isCoach && (
          <button
            onClick={() => goToTab('profile')}
            className={`flex items-center gap-4 p-3 rounded-control text-left ${pathTab === 'profile' ? 'text-accent-ink' : 'text-ink-2 hover:text-ink'}`}
          >
            <Icon name="person" size="l" />
            <span className="font-sans text-label font-bold uppercase tracking-wider">Mi Perfil</span>
          </button>
        )}
      </nav>

      {/* min-w-0: hijo de un contenedor flex, sin esto nunca se encoge por
          debajo del max-content de su contenido — cualquier tabla ancha de
          cualquier pantalla infla el documento entero y arrastra consigo los
          sticky (que solo fijan en vertical). overflow-x-clip, no -hidden:
          clip no crea contenedor de scroll, así que los sticky de dentro
          siguen funcionando. */}
      <main className="flex-1 min-w-0 overflow-x-clip mt-0 md:mt-[var(--header-h)] md:ml-[var(--sidebar-w)] p-4 md:p-8 max-w-7xl mx-auto w-full">
      <Suspense fallback={<ScreenFallback />}>
        {/* Fundido hacia arriba al cambiar de PESTAÑA (280 ms) — la key es
            pathTab, no la ruta completa, así que navegar dentro de una misma
            pestaña (p. ej. entre clientes del CRM) no reinicia la animación
            ni el estado de scroll cada vez. */}
        <div key={pathTab}>
        <Routes>
          <Route path="/" element={<Navigate to={isCoach ? '/clients' : '/home'} replace />} />

          {/* ATHLETE */}
          {!isCoach && <Route path="/home" element={<HomeScreen profile={profile} checkins={checkins} onNavigate={goToTab} onProfileChanged={updates => setProfile(p => p ? { ...p, ...updates } as UserProfile : p)} />} />}
          {/* Sin `bloquearSinPlan` aquí (16-08): el gate de la sala de espera,
              más arriba, ya sustituye TODO este árbol de rutas por
              PlanEnEsperaScreen mientras no haya plan — un atleta nunca llega
              a este <Routes> en ese estado, así que no hace falta guardarlo
              dos veces. */}
          {!isCoach && <Route path="/training" element={<TrainingScreen profile={profile} />} />}
          {!isCoach && <Route path="/nutrition" element={<NutritionHubScreen profile={profile} />} />}
          {/* Rutas heredadas: el contenido vive en Perfil desde F3.11, así que
              aterrizar aquí dejaba al atleta en una pantalla suelta sin
              barra activa ni salida. Redirigen a su pestaña de Perfil, con
              `replace` para que el botón atrás no rebote de vuelta. */}
          {!isCoach && <Route path="/checkin" element={<Navigate to="/profile?tab=revision" replace />} />}
          {!isCoach && <Route path="/roadmap" element={<Navigate to="/profile?tab=roadmap" replace />} />}
          {!isCoach && <Route path="/academy" element={<AcademyScreen profile={profile} />} />}
          {!isCoach && <Route path="/cardio" element={<CardioScreen profile={profile} />} />}

          {/* COACH */}
          {isCoach && (() => {
            const clientsScreen = (
              <ClientsScreen
                checkins={checkins}
                onRefreshCheckIns={handleRefreshData}
                coachId={profile.userId}
                coachEmail={profile.email}
              />
            );
            return (
              <>
                <Route path="/clients" element={clientsScreen} />
                <Route path="/clients/:athleteId" element={clientsScreen} />
                <Route path="/clients/:athleteId/:hubTab" element={clientsScreen} />
                <Route path="/clients/:athleteId/analisis/:subTab" element={<AnalisisSubTabRedirect />} />
                {/* El CRM monta sus propias rutas anidadas (ver CrmShell) */}
                <Route path="/crm/*" element={<CrmShell coachEmail={profile.email} />} />
                {/* Revisiones (29-12-2026): la semana por día y, con un cliente
                    abierto, su ficha en tres zonas. La bandeja de respuestas
                    sueltas de antes queda en /reviews/bandeja. */}
                <Route path="/reviews" element={<RevisionesScreen checkins={checkins} coachId={profile.userId} />} />
                <Route path="/reviews/bandeja" element={<ReviewsScreen checkins={checkins} onRefreshCheckIns={handleRefreshData} coachId={profile.userId} coachEmail={profile.email} />} />
                <Route path="/reviews/:athleteId" element={<RevisionesScreen checkins={checkins} coachId={profile.userId} />} />
                <Route path="/week" element={<CoachWeekScreen coachId={profile.userId} />} />
                <Route path="/propuestas" element={<CoachProposalsScreen />} />

                {/* Biblioteca: los cuatro catálogos como rutas hijas, con la
                    sección en la URL para que un refresco la recupere. */}
                <Route path="/library" element={<CoachLibraryScreen />}>
                  <Route index element={<Navigate to="ejercicios" replace />} />
                  <Route path="ejercicios" element={<TrainingCoachScreen coachId={profile.userId} />} />
                  <Route path="nutricion" element={<NutritionCoachScreen coachId={profile.userId} />} />
                  <Route path="academia" element={<AcademyCoachScreen coachId={profile.userId} coachEmail={profile.email} />} />
                  <Route path="cardio" element={<CardioCoachScreen coachEmail={profile.email} />} />
                  <Route path="recursos" element={<ResourcesPanel isCoach coachId={profile.userId} />} />
                  <Route path="*" element={<Navigate to="/library/ejercicios" replace />} />
                </Route>

                {/* Rutas antiguas de los catálogos. Se quedan vivas —las
                    notificaciones y los enlaces guardados siguen apuntando
                    aquí— pero ahora solo redirigen a su pestaña. */}
                <Route path="/training" element={<Navigate to="/library/ejercicios" replace />} />
                <Route path="/nutrition" element={<Navigate to="/library/nutricion" replace />} />
                <Route path="/academy" element={<Navigate to="/library/academia" replace />} />
                <Route path="/cardio" element={<Navigate to="/library/cardio" replace />} />
              </>
            );
          })()}

          {/* SHARED */}
          <Route
            path="/profile"
            element={(
              <ProfileScreen
                profile={profile}
                isCoach={isCoach}
                checkins={checkins}
                onRefreshProfile={handleRefreshData}
                // 03-5 / 04-14. Esto era literalmente `() => setCurrentUser(null)`:
                // la caché de react-query, ~50 claves enforma_* (muchas globales,
                // no por usuario) y la caché persistente de Firestore con peso,
                // perímetros, cuestionarios y dietas se quedaban en el dispositivo.
                // En un móvil compartido, fuga real de datos de salud de otra
                // persona. La limpieza termina recargando; setCurrentUser se
                // queda como red por si la recarga no llegara a ocurrir.
                onLogOut={() => {
                  setCurrentUser(null);
                  void limpiarDatosDeSesion(queryClient);
                }}
              />
            )}
          />

          {/* URL desconocida o inválida para este rol (ej. atleta en /clients
              de una sesión anterior de coach en el mismo navegador) */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </div>
      </Suspense>
      </main>

      {/* MOBILE BOTTOM NAV — Fase 3 (F3.4)
          78 px de contenido + safe area, fondo casi negro con blur, línea
          superior al 7 %. La pestaña activa no lleva fondo propio: sube el
          icono 1 px y un punto de 4 px se escala .2→1 debajo — el
          "fundido hacia arriba" del contenido lo hace el wrapper con key
          por pestaña más abajo, en <main>. Sin deslizamiento lateral entre
          pestañas: es un cambio de ruta, no un carrusel.
          Para el atleta son los 5 destinos del handoff; el coach baja de 7 a
          4 (Inicio · Revisiones · CRM · Biblioteca), que es lo que cierra
          R10: las etiquetas vuelven a los 11 px del Design System y se retira
          la excepción de los 10 px. */}
      {/* `transform`/`hidden` sobre el hueco del viewport visual: `fixed` se
          ancla al viewport de MAQUETA, que con el teclado abierto o con la
          página ampliada ya no coincide con lo que se ve — y la barra
          aparecía flotando a media pantalla, arrastrándose con el scroll.
          Ver utils/anclajeViewport.ts. Con el teclado se esconde en vez de
          recolocarse: encima de las teclas taparía el campo que se rellena.
          Solo se recoloca con la página ampliada: sin zoom, el rebote del
          scroll y la barra de Safari la hacían subir sola. */}
      <nav
        ref={navTabsRef}
        aria-hidden={tecladoAbierto || undefined}
        className={
          'md:hidden fixed bottom-0 w-full z-[var(--z-nav)] flex items-stretch gap-1 px-2 py-4 bg-surface/95 dark:bg-bg/92 backdrop-blur-md border-t border-hairline shadow-e1 select-none'
          + (tecladoAbierto ? ' invisible' : '')
        }
        style={{
          paddingBottom: 'max(20px, env(safe-area-inset-bottom, 20px))',
          transform: !tecladoAbierto && paginaAmpliada && huecoInferior > 0 ? `translateY(-${huecoInferior}px)` : undefined,
        }}
      >
        {mobileTabs.map((tab) => {
          if (tab === BOTON_HERRAMIENTAS) {
            return (
              <div key={BOTON_HERRAMIENTAS} className="relative flex flex-1 min-w-0 items-start justify-center">
                <button
                  ref={navTabAcademyRef}
                  onClick={() => setHerramientasAbiertas(true)}
                  aria-label="Herramientas: Training Lab, Cardio y Check-ins"
                  aria-haspopup="dialog"
                  className={
                    '-mt-7 flex h-14 w-14 items-center justify-center rounded-surface border-[3px] border-surface dark:border-bg bg-veil text-on-veil-accent shadow-e2 '
                    + 'transition-transform duration-(--duration-state) ease-brand active:scale-95 '
                    + 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent '
                    + (herramientasActivas ? 'ring-2 ring-accent' : '')
                  }
                >
                  <Icon name="add" size="xl" />
                </button>
                {!isCoach && !!pasosDeRevision && (
                  <span
                    aria-label={`Te quedan ${pasosDeRevision} ${pasosDeRevision === 1 ? 'paso' : 'pasos'} de la revisión`}
                    className="pointer-events-none absolute -top-8 right-[calc(50%-34px)] flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-caption font-bold leading-none text-on-fill"
                  >
                    {Math.min(pasosDeRevision, 99)}
                  </span>
                )}
              </div>
            );
          }
          const activa = esActiva(tab.id);
          const insignia = tab.id === 'reviews' ? Math.min(pendingCount, 99) : 0;
          return (
            <button
              key={tab.id}
              ref={
                tab.id === 'training' ? navTabTrainingRef
                : tab.id === 'nutrition' ? navTabNutritionRef
                : tab.id === 'academy' && isCoach ? navTabAcademyRef
                : undefined
              }
              onClick={() => goToNav(tab.id)}
              className="relative flex flex-1 min-w-0 flex-col items-center justify-center gap-1"
            >
              <span
                className={
                  'relative flex transition-transform duration-(--duration-state) ease-brand '
                  + (activa ? '-translate-y-px text-accent-ink' : 'text-ink-2')
                }
              >
                {/* `key` cambia con el estado: el icono elegido se remonta y hace su pop. */}
                <span key={activa ? 'on' : 'off'} className={activa ? 'inline-flex animate-pop' : 'inline-flex'}>
                  <Icon name={tab.icon} size="l" filled={activa} />
                </span>
                {tab.id === 'home' && !isCoach && gimnasioPendiente && (
                  <span
                    aria-label="Tienes el catálogo de máquinas a medias"
                    className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-danger"
                  />
                )}
                {insignia > 0 && (
                  <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-caption font-bold leading-none text-on-fill">
                    {insignia}
                  </span>
                )}
              </span>
              {/* R10 cerrado: 11 px, el suelo del Design System. Cabía con los
                  5 destinos del atleta y ahora también con los 4 del coach —
                  la excepción de los 10 px que hubo aquí era consecuencia de
                  los 7 destinos, no del componente. */}
              <span className={`font-sans text-caption uppercase font-bold leading-none truncate w-full text-center ${activa ? 'text-accent-ink' : 'text-ink-2'}`}>
                {tab.shortLabel ?? tab.label}
              </span>
              <span
                aria-hidden
                className={
                  'h-1 w-1 rounded-full bg-accent transition-transform duration-(--duration-state) ease-brand '
                  + (activa ? 'scale-100' : 'scale-[.2] opacity-0')
                }
              />
            </button>
          );
        })}
      </nav>

      {!isCoach && (
        <HojaHerramientas
          open={herramientasAbiertas}
          onClose={() => setHerramientasAbiertas(false)}
          athleteEmail={profile.email}
          ajustesRevision={ajustesRevisionDe(profile)}
          onGo={goToNav}
        />
      )}

      {/* Asistente IA — solo coach, flotante y global para poder preguntar desde cualquier pantalla */}
      {isCoach && (
        <Suspense fallback={null}>
          <AiChatPanel activeAthleteEmail={activeAthleteEmail} />
        </Suspense>
      )}

      {/* Buscador global (Cmd+K) — solo coach */}
      {isCoach && (
        <Suspense fallback={null}>
          {/* goToNav, no goToTab: "Ir a Ejercicios" salta directo a su
              pestaña de Biblioteca en vez de pasar por el redirect. */}
          <CommandPalette onNavigateTab={goToNav} />
        </Suspense>
      )}

    </TutorialEngine>
    </CardioSessionProvider>
    </div>
  );
}
