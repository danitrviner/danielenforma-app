import { useDireccionDePestana } from './ui/internal/useDireccionDePestana';
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserProfile, OnboardingData, WeightCheckIn, NotificationType } from '../types';
import { updateUserProfile, getOnboarding } from '../dbService';
import { signOut, auth } from '../firebase';
import { useToast } from '../hooks/useToast';
import FoodPreferencesPanel from './FoodPreferencesPanel';
import MisCaprichosPanel from './MisCaprichosPanel';
import { EntradaAPersonalizar } from './nutrition/PersonalizarMiMenu';
import MenuPreferencesPanel from './MenuPreferencesPanel';
import MiFichaCard from './MiFichaCard';
import AthleteHighlightsPanel from './AthleteHighlightsPanel';
import CoachesScreen from './CoachesScreen';
import EliminarCuentaDialog from './EliminarCuentaDialog';
import AceptacionLegalGate, { DOC_CON_OPCIONALES } from './AceptacionLegalGate';
import type { AceptacionesLegales } from '../legal/aceptacion';
import CheckInScreen from './CheckInScreen';
import AthleteRoadmapScreen from './AthleteRoadmapScreen';
import MiGimnasioPanel from '../features/gimnasio/MiGimnasioPanel';
import { useTourTarget } from '../features/tutorial/TourTargetContext';
import FuentesCientificasSheet from './FuentesCientificasSheet';
import NovedadesSheet from './NovedadesSheet';
import AjusteAvisosDispositivo from './avisos/AjusteAvisosDispositivo';
import { olvidarEsteDispositivo } from '../services/push/registroPush';
import { NOVEDADES } from '../data/novedades';
import { Avatar, Icon, Button, PageHeader, ListRow, Input, Sheet, SegmentedControl, Tabs } from './ui';
import { leerPreferencia, guardarPreferencia, type PreferenciaDeTema } from '../utils/tema';

interface ProfileScreenProps {
  profile: UserProfile;
  isCoach: boolean;
  checkins: WeightCheckIn[];
  onRefreshProfile: () => void;
  onLogOut: () => void;
}

// Perfil del atleta en submenú de pestañas (antes: "Progreso" y "Road map"
// eran desplegables, y el resto de bloques un scroll único apilado — Dani
// pidió que fueran seleccionables, no un scroll largo). Las pantallas que se
// embeben (CheckInScreen, AthleteRoadmapScreen, paneles con gráfica) van tal
// cual, sin reescribirlas: cero riesgo de regresión en su lógica.
type ProfileTab = 'resumen' | 'revision' | 'roadmap' | 'preferencias' | 'gimnasio' | 'ajustes';
const PROFILE_TABS: { id: ProfileTab; label: string; icon: string }[] = [
  { id: 'resumen',      label: 'Resumen',       icon: 'person' },
  { id: 'revision',     label: 'Revisión',      icon: 'fact_check' },
  { id: 'roadmap',      label: 'Road map',      icon: 'map' },
  { id: 'preferencias', label: 'Preferencias',  icon: 'restaurant' },
  { id: 'gimnasio',     label: 'Mi gimnasio',   icon: 'fitness_center' },
  // Ajustes era un icono suelto en la cabecera, el único destino del perfil
  // que no estaba en el selector: había que saber que estaba ahí (Dani,
  // 10-09-2026). El coach sigue con el icono, que él no tiene selector.
  { id: 'ajustes',      label: 'Ajustes',       icon: 'settings' },
];

// Ajustes › Notificaciones (F3.13e) — SOLO los tipos que de verdad se generan
// hacia el coach hoy (ver los `createNotificationDeduped(..., {recipientEmail:
// coachEmail/COACH_EMAIL})` reales en ClientsScreen/CheckInScreen/HrTestsPanel).
// El mockup del handoff pedía también "Entreno completado" y "Mensaje nuevo"
// — no existen (no hay push real ni mensajería coach↔atleta en la app), así
// que no se fingen aquí.
const COACH_NOTIF_TYPES: { type: NotificationType; label: string; sub: string }[] = [
  { type: 'checkin_late', label: 'Check-in atrasado', sub: 'Un atleta lleva más de una semana sin enviarlo' },
  { type: 'plan_expiring', label: 'Plan por vencer', sub: 'El plan de un atleta caduca pronto, o ya venció' },
  { type: 'questionnaire_submitted', label: 'Cuestionario enviado', sub: 'Un atleta envía una revisión' },
  { type: 'revision_alerta', label: 'Revisión con alerta', sub: 'Molestia, agujetas de 5 o ganas de seguir bajas' },
  { type: 'hrtest_pending', label: 'Test de FC pendiente', sub: 'Un atleta espera tu aprobación de zonas' },
  { type: 'cambio_ejercicio_repetido', label: 'Cambio de ejercicio repetido', sub: 'Un atleta cambia el mismo ejercicio por su sustituto 3 veces en 4 semanas' },
];

function Switch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      style={{ padding: '2px' }}
      className={`w-11 h-6 rounded-full shrink-0 transition-colors ${on ? 'bg-accent' : 'bg-strong'}`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-bg transition-transform ${on ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  );
}

export default function ProfileScreen({ profile, isCoach, checkins, onRefreshProfile, onLogOut }: ProfileScreenProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const progressRowRef = useTourTarget('profile-progress-row');
  const settingsActionRef = useTourTarget('profile-settings-action');
  const [showCoaches, setShowCoaches] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showEliminarCuenta, setShowEliminarCuenta] = useState(false);
  /* Revocar es tan fácil como conceder (art. 7.3 RGPD, y la guía 5.1.1 de Apple
     pide "una forma accesible y comprensible de retirar el consentimiento").
     Se reabre el MISMO paso del muro, con el mismo texto y las casillas como
     las dejó: un interruptor suelto en Ajustes diría "IA: sí/no" sin volver a
     explicar qué se envía ni a quién. `legalLocal` existe porque `profile` lo
     posee App.tsx y no se refresca solo al guardar desde aquí. */
  const [showPermisos, setShowPermisos] = useState(false);
  const [showFuentes, setShowFuentes] = useState(false);
  const [showNovedades, setShowNovedades] = useState(false);
  const [legalLocal, setLegalLocal] = useState<AceptacionesLegales | undefined>(profile.legal);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedTab = searchParams.get('tab');
  /* La pestaña visible la manda LA URL, no un `useState` en paralelo. Antes
     era estado local sincronizado a mano con un efecto, y eso tenía un
     agujero: si ya estabas en `?tab=revision`, te movías a otra pestaña a
     mano (que no tocaba la URL) y volvías a pulsar una tarea pendiente de
     "Hoy", el `navigate` apuntaba a la MISMA URL, el efecto no se disparaba
     —el valor no había cambiado— y te quedabas donde estabas. Con una sola
     fuente de verdad ese caso no existe.
     'progreso' era el id de "Revisión" antes de cambiarle el nombre: los
     enlaces que ya circulen con ?tab=progreso siguen abriéndola. */
  const normalizedTab = requestedTab === 'progreso' ? 'revision' : requestedTab;
  const activeTab: ProfileTab = PROFILE_TABS.some(t => t.id === normalizedTab)
    ? (normalizedTab as ProfileTab)
    : 'resumen';
  // P3: el contenido entra desde el lado hacia el que te mueves.
  const direccion = useDireccionDePestana(PROFILE_TABS.map(t => t.id), activeTab);
  /* `replace` para que el botón atrás salga de Perfil, en vez de ir
     deshaciendo una a una todas las pestañas que hayas mirado. */
  const setActiveTab = (id: ProfileTab) => setSearchParams({ tab: id }, { replace: true });
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [targetWeight, setTargetWeight] = useState(profile.targetWeight.toString());
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [notifPrefs, setNotifPrefs] = useState(profile.notificationPrefs ?? {});

  const toggleNotifPref = async (type: NotificationType) => {
    const next = { ...notifPrefs, [type]: notifPrefs[type] === false ? true : false };
    setNotifPrefs(next);
    try {
      await updateUserProfile(profile.userId, { notificationPrefs: next });
      onRefreshProfile();
    } catch (err) {
      console.error(err);
      showToast('No se pudo guardar la preferencia.');
      setNotifPrefs(notifPrefs);
    }
  };

  // Food preferences + ficha editing
  const onboardingKey = ['onboarding', profile.email] as const;
  const { data: onboarding = null } = useQuery({
    queryKey: onboardingKey,
    queryFn: () => getOnboarding(profile.email),
  });

  const handleSignOut = async () => {
    // 03-5. `onLogOut` estaba DENTRO del try, así que un `signOut` que lanzara
    // —sesión ya caducada en el servidor, por ejemplo— dejaba a la persona
    // dentro de la app, con todos sus datos en pantalla y sin más aviso que una
    // línea en una consola que nadie mira. Ahora el cierre ocurre pase lo que
    // pase: es justo el caso en el que más falta hace.
    try {
      // 18-11-2026: el token push de este móvil se borra ANTES de salir (después
      // ya no hay sesión con la que borrarlo). Si no, en un móvil compartido le
      // seguirían llegando los avisos de quien cerró sesión. Tope de 3 s.
      await olvidarEsteDispositivo();
      await signOut(auth);
    } catch (err) {
      console.error('signOut falló; se cierra la sesión en local igualmente:', err);
    } finally {
      onLogOut();
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName) return;

    setLoading(true);
    setSuccess('');
    try {
      await updateUserProfile(profile.userId, {
        displayName,
        avatarUrl,
        // targetWeight es una meta de ATLETA — el coach no tiene una, y el
        // campo ni se le muestra (ver el <form> más abajo); no se toca en su
        // guardado para no escribir un valor obsoleto de vuelta.
        ...(isCoach ? {} : { targetWeight: parseFloat(targetWeight) || profile.targetWeight }),
      });
      setSuccess(isCoach ? '¡Perfil actualizado!' : '¡Perfil atleta actualizado correctamente!');
      onRefreshProfile();
    } catch (err) {
      console.error(err);
      showToast('No se pudo actualizar el perfil.');
    } finally {
      setLoading(false);
    }
  };

  /* El tema no se guarda con el resto del perfil: vive en localStorage porque
     hace falta ANTES de que haya sesión, en el primer frame y sin red (ver
     utils/tema.ts). Por eso tiene su propio estado y no pasa por `handleUpdate`. */
  const [tema, setTema] = useState<PreferenciaDeTema>(() => leerPreferencia());
  const cambiarTema = (v: string) => {
    const pref = v as PreferenciaDeTema;
    setTema(pref);
    guardarPreferencia(pref);   // aplica el cambio en el acto, sin recargar
  };

  /* El cuerpo de Ajustes, en una variable porque se pinta desde dos sitios:
     una pestaña más del selector (atleta) y la hoja del icono de la cabecera
     (coach, que no tiene selector de pestañas). Es el mismo árbol, no dos
     copias que se vayan separando con el tiempo. */
  const cuerpoAjustes = (
      <div className="space-y-6">
        <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">Cuenta</p>
        <form onSubmit={handleUpdate} className="space-y-4">
          <Input label={isCoach ? 'Nombre' : 'Nombre deportivo'} required value={displayName} onChange={setDisplayName} />
          {!isCoach && (
            <div>
              <label htmlFor="profilescreen-meta-de-peso-personal-kg" className="block font-sans text-caption text-ink-2 uppercase mb-1">Meta de peso personal (kg)</label>
              <input id="profilescreen-meta-de-peso-personal-kg"
                type="number"
                step="0.1"
                value={targetWeight}
                onChange={(e) => setTargetWeight(e.target.value)}
                className="w-full bg-raised border border-control-line rounded-control p-3 text-title-s text-ink focus:outline-none focus:border-accent"
              />
            </div>
          )}
          <Input label="Avatar (URL de imagen)" type="url" value={avatarUrl} onChange={setAvatarUrl} />
          <Button type="submit" disabled={loading} loading={loading} loadingLabel="Guardando" fullWidth>Guardar cambios</Button>
          {success && <p className="text-label font-sans font-bold text-accent-ink text-center">{success}</p>}
        </form>

        <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">Apariencia</p>
        <div className="space-y-2">
          <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
            <Icon name="contrast" size="m" className="text-accent-ink" />
            Tema
          </h3>
          <SegmentedControl
            label="Tema de la aplicación"
            options={[
              { value: 'sistema', label: 'Sistema' },
              { value: 'claro', label: 'Claro' },
              { value: 'oscuro', label: 'Oscuro' },
            ]}
            value={tema}
            onChange={cambiarTema}
          />
          <p className="font-sans text-caption text-ink-3">
            Con «Sistema» la app sigue el ajuste de tu móvil u ordenador y cambia sola al anochecer.
            Se recuerda en este dispositivo.
          </p>
        </div>

        {isCoach && (
          <>
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">Preferencias</p>
          <div className="space-y-2">
            <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
              <Icon name="notifications" size="m" className="text-accent-ink" />
              Notificaciones
            </h3>
            <div className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
              {COACH_NOTIF_TYPES.map(n => (
                <div key={n.type} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="font-sans text-caption font-bold text-ink">{n.label}</p>
                    <p className="font-sans text-caption text-ink-3">{n.sub}</p>
                  </div>
                  <Switch on={notifPrefs[n.type] !== false} onToggle={() => toggleNotifPref(n.type)} />
                </div>
              ))}
            </div>
          </div>
          </>
        )}

        {/* Notificaciones push del atleta (18-11-2026): por dispositivo. */}
        {!isCoach && <AjusteAvisosDispositivo uid={profile.userId} />}

        <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">Soporte</p>

        {/* Ayuda del atleta (02-12): el paseo por la app y las preguntas
            frecuentes. Son rutas propias que sustituyen a la aplicación
            mientras duran (features/paseo/GuiaDelAtleta.tsx). */}
        {!isCoach && (
          <div className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
            <ListRow
              onClick={() => navigate('/paseo')}
              leading={<Icon name="route" size="m" className="text-accent-ink" />}
              title="Paseo por la app"
              subtitle="Te la enseño pantalla a pantalla"
              chevron
            />
            <ListRow
              onClick={() => navigate('/preguntas')}
              leading={<Icon name="help" size="m" className="text-accent-ink" />}
              title="Preguntas frecuentes"
              chevron
            />
          </div>
        )}

        {isCoach && (
          showCoaches ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2">
                  <Icon name="groups" size="m" className="text-accent-ink" />
                  Entrenadores
                </h3>
                <Button variant="ghost" size="s" onClick={() => setShowCoaches(false)} icon="close" label="Cerrar" />
              </div>
              <CoachesScreen currentUserId={profile.userId} currentUserEmail={profile.email} />
            </div>
          ) : (
            <ListRow
              onClick={() => setShowCoaches(true)}
              className="rounded-control border bg-surface border-hairline"
              leading={<Icon name="groups" size="m" className="text-accent-ink" />}
              title="Entrenadores"
              chevron
            />
          )
        )}

        {/* Legales. Apple (5.1.1.i) y Google exigen el enlace a la política de
            privacidad DENTRO de la app, no solo en la ficha de la tienda; y
            Google exige además que el camino de borrado sea accesible desde
            aquí. Son páginas estáticas fuera de la SPA, así que se abren en el
            navegador del sistema: `target="_blank"` con `rel="noopener"` para
            no dejarles acceso a `window.opener`.

            Con el mismo peso visual que el resto de ajustes (ListRow), no como
            dos líneas de texto tenue al fondo del panel: Dani no las encontró
            probando la cuenta del revisor, y lo que no encuentra quien hizo la
            app tampoco lo encuentra quien la revisa. «Encontrable» es el
            requisito literal de las dos tiendas. */}
        <p className="font-mono text-caption text-ink-3 uppercase tracking-widest pt-2">Legal</p>

        <div className="bg-surface border border-hairline rounded-surface divide-y divide-hairline">
          {!isCoach && (
            /* Abre el documento de TÉRMINOS en modo revisión (DOC_CON_OPCIONALES
               = el doc 'terminos'), y dentro va la casilla suelta del análisis
               asistido por IA. Se llamaba "Análisis automático", que nombraba
               solo la casilla y escondía que los términos se leen aquí — y
               "encontrable" es requisito literal de las dos tiendas. */
            <ListRow
              onClick={() => { setShowSettings(false); setShowPermisos(true); }}
              leading={<Icon name="gavel" size="m" className="text-accent-ink" />}
              title="Términos y condiciones"
              chevron
            />
          )}
          {/* 1.4.1 de Apple. La sección de Nutrición ya lleva su propio acceso
              arriba del todo; esta segunda entrada existe porque «fácil de
              encontrar» también significa «donde la gente busca los avisos». */}
          <ListRow
            onClick={() => { setShowSettings(false); setShowNovedades(true); }}
            leading={<Icon name="campaign" size="m" className="text-accent-ink" />}
            title="Qué hay de nuevo"
            chevron
          />
          <ListRow
            onClick={() => { setShowSettings(false); setShowFuentes(true); }}
            leading={<Icon name="menu_book" size="m" className="text-accent-ink" />}
            title="Fuentes científicas y aviso médico"
            chevron
          />
          <ListRow
            href="/privacidad"
            target="_blank"
            leading={<Icon name="shield" size="m" className="text-accent-ink" />}
            title="Política de privacidad"
            chevron
          />
          <ListRow
            href="/terminos"
            target="_blank"
            leading={<Icon name="gavel" size="m" className="text-accent-ink" />}
            title="Términos de uso"
            chevron
          />
        </div>

        <button onClick={handleSignOut} className="w-full flex items-center justify-center gap-2 py-3 text-label font-sans font-bold text-danger">
          <Icon name="logout" size="m" />
          Cerrar sesión
        </button>

        {/* B-1. Apple (5.1.1.v) exige que una app que crea cuentas ofrezca
            borrarlas DENTRO de la app, y no admite «desactivar» ni «escríbenos».
            Va debajo de «Cerrar sesión» y en tono apagado a propósito: tiene
            que ser encontrable sin esfuerzo, pero no competir con la acción que
            casi todo el mundo viene a hacer aquí. */}
        {!isCoach && (
          <button
            onClick={() => setShowEliminarCuenta(true)}
            className="w-full flex items-center justify-center gap-2 py-3 text-body-s font-sans text-ink-3 hover:text-danger transition-colors"
          >
            <Icon name="delete_forever" size="s" />
            Eliminar mi cuenta
          </button>
        )}

        {/* Qué versión se está ejecutando. Parece un detalle y no lo es: la
            web se actualiza sola en cada despliegue, pero la app instalada
            lleva su propia copia dentro y puede ser de hace semanas. Sin este
            dato, un fallo ya arreglado y uno real se ven exactamente igual, y
            se pierden horas arreglando lo que ya estaba arreglado
            (08-09-2026). */}
        <p className="pt-2 text-center font-mono text-caption text-ink-3">
          Versión {__APP_RELEASE__}
        </p>
      </div>
  );

  function renderTab(): React.ReactNode {
    switch (activeTab) {
      case 'resumen':
        return (
          <div className="space-y-4">
            <AthleteHighlightsPanel athleteEmail={profile.email} />
            <MiFichaCard profile={profile} />
          </div>
        );

      case 'revision':
        /* Todo el seguimiento del atleta (peso, cuestionarios pendientes y
           respondidos, fotos, mediciones, gráficas de evolución y el hilo de
           revisiones) vive DENTRO de CheckInScreen: así esta pestaña y la
           ruta /checkin —a la que saltan las tareas pendientes de Inicio—
           enseñan exactamente lo mismo, sin dos sitios que mantener. */
        return (
          <div className="bg-surface border border-hairline rounded-surface p-4 sm:p-5">
            <CheckInScreen profile={profile} checkins={checkins} />
          </div>
        );

      case 'roadmap':
        return <AthleteRoadmapScreen profile={profile} />;

      case 'preferencias':
        return (
          <div className="space-y-4">
            {/* La misma entrada que en «Mi menú»: qué recetas quiere y cuáles no. */}
            <EntradaAPersonalizar email={profile.email} />
            {onboarding && (
              <div className="bg-surface border border-hairline p-5 rounded-surface">
                <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2 mb-4">
                  <Icon name="restaurant" size="m" className="text-accent-ink" />
                  Preferencias alimentarias
                </h3>
                <FoodPreferencesPanel
                  athleteEmail={profile.email}
                  initialLiked={onboarding.likedFoods}
                  initialDisliked={onboarding.dislikedFoods}
                  allergies={onboarding.allergies}
                  onSaved={(liked, disliked) =>
                    queryClient.setQueryData<OnboardingData | null>(onboardingKey, prev => prev ? { ...prev, likedFoods: liked, dislikedFoods: disliked } : prev)
                  }
                />
              </div>
            )}
            {onboarding && (
              <div className="bg-surface border border-hairline p-5 rounded-surface">
                <h3 className="font-sans font-bold text-title-s text-ink flex items-center gap-2 mb-4">
                  <Icon name="cookie" size="m" className="text-accent-ink" />
                  Mis caprichos
                </h3>
                <MisCaprichosPanel
                  athleteEmail={profile.email}
                  caprichos={onboarding.caprichos ?? []}
                  onSaved={caprichos =>
                    queryClient.setQueryData<OnboardingData | null>(onboardingKey, prev => prev ? { ...prev, caprichos } : prev)
                  }
                />
              </div>
            )}
            <MenuPreferencesPanel athleteEmail={profile.email} />
          </div>
        );

      case 'gimnasio':
        return <MiGimnasioPanel email={profile.email} />;

      case 'ajustes':
        return (
          <div className="bg-surface border border-hairline rounded-surface p-4 sm:p-5">
            {cuerpoAjustes}
          </div>
        );
    }
  }

  return (
    <div className="pantalla space-y-4">
      {/* Cabecera solo para el coach. En el lado del atleta el selector ya dice
          dónde está, y «Mi Perfil / Revisión, gráficas y ficha» repetía con
          letra de titular lo que las pestañas de debajo enumeran mejor. */}
      {isCoach && (
        <PageHeader
          title="Mi Perfil"
          subtitle="Tu cuenta y tus ajustes."
          // La acción es un botón de solo-icono, no le hace falta renglón
          // propio: actionInline la mete en la fila del título, a la misma
          // altura que "MI PERFIL", en vez de apilarse debajo con un hueco
          // vacío al lado (comportamiento por defecto de PageHeader, pensado
          // para acciones con texto).
          actionInline
          action={<span ref={settingsActionRef}><Button variant="ghost" size="m" icon="settings" onClick={() => setShowSettings(true)} label="Ajustes" /></span>}
        />
      )}

      {/* Tarjeta de identidad del coach (F3.13e) — antes esta pantalla le
          pintaba al coach los mismos bloques de gamificación/peso del
          atleta (XP, racha, meta de peso), que no significan nada para él.
          Fuera del listado reordenable a propósito: no es contenido de
          progreso, es quién eres. */}
      {isCoach && (
        <div className="bg-surface border border-hairline rounded-canvas p-5 flex items-center gap-4">
          <Avatar src={profile.avatarUrl} name={profile.displayName} alt="Avatar" className="w-14 h-14 rounded-full object-cover border border-accent/40 shrink-0" />
          <div className="min-w-0">
            <h3 className="font-sans font-bold text-title-m text-ink truncate">{profile.displayName}</h3>
            <p className="font-sans text-caption text-ink-2 truncate">{profile.email}</p>
            <p className="font-sans text-caption text-accent-ink uppercase tracking-widest mt-1">Coach</p>
          </div>
        </div>
      )}


      {/* Submenú de pestañas (antes: "Progreso" y "Road map" eran desplegables
          y el resto un scroll único apilado — Dani pidió que fueran
          seleccionables). Cada pestaña embebe pantallas existentes tal cual,
          sin reescribirlas. */}
      {!isCoach && (
        <div ref={progressRowRef}>
          <Tabs items={PROFILE_TABS} value={activeTab} onChange={id => setActiveTab(id as ProfileTab)} label="Secciones de Perfil" />
          <div key={activeTab} className={`${direccion} mt-4`}>{renderTab()}</div>
        </div>
      )}

      {/* ── Ajustes (F3.11, módulo 11: "vive detrás de un icono en la
          cabecera, nunca en la barra inferior") — nombre/avatar/meta,
          entrenadores (coach), "Repetir el tour" (F3.12/T7.c, más abajo) y
          cerrar sesión, la única acción destructiva de la pantalla en texto
          rojo sobre fondo neutro, no un botón relleno. */}
      {/* Ajustes del COACH — el atleta los tiene como una pestaña más del
          selector; el coach no tiene selector, así que conserva el icono de la
          cabecera y su hoja (F3.11, módulo 11: "vive detrás de un icono en la
          cabecera, nunca en la barra inferior"). */}
      {isCoach && (
        <Sheet open={showSettings} onClose={() => setShowSettings(false)} title="Ajustes">
          {cuerpoAjustes}
        </Sheet>
      )}

      {showPermisos && (
        <AceptacionLegalGate
          profile={{ ...profile, legal: legalLocal }}
          documentos={DOC_CON_OPCIONALES}
          revision
          onCerrar={() => setShowPermisos(false)}
          onCompletado={legal => { setLegalLocal(legal); setShowPermisos(false); }}
        />
      )}

      <FuentesCientificasSheet open={showFuentes} onClose={() => setShowFuentes(false)} />
      <NovedadesSheet open={showNovedades} onClose={() => setShowNovedades(false)} novedades={NOVEDADES} />

      <EliminarCuentaDialog
        open={showEliminarCuenta}
        onClose={() => setShowEliminarCuenta(false)}
        email={profile.email}
      />
    </div>
  );
}
