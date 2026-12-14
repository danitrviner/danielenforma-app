import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AthleteNutritionConfig, OnboardingData, RecipeFavorites } from '../../../types';
import {
  getAthleteNutritionConfig, getOnboarding, getRecipeFavorites,
  guardarGustosDePlato, guardarRecomendaciones, saveRecipeFavorites, updateOnboardingCaprichos, updateOnboardingFoods,
} from '../../../dbService';
import { useListaDeMenu, useReglasDeReceta, useSeleccionDeRecetas } from '../../../hooks/useReglasDeReceta';
import { useToast } from '../../../hooks/useToast';
import { filtroDuro } from '../../../utils/menuEngine';
import { aplicarSeleccion } from '../../../utils/seleccionDeRecetas';
import { recetasOcultas } from '../../../utils/reglasDeReceta';
import { athleteConditions } from '../../../utils/dietaryRestrictions';
import { dietTypeVigente } from '../../../utils/foodPrefs';
import { hoyIsoLocal } from '../../../utils/trainingWeek';
import {
  poolsDelRepaso, resultadoDelRepaso, sinPlatos, tandasDelRepaso,
  type DatosDelRepaso, type ResultadoDelRepaso,
} from '../../../utils/repasoDeRecetas';
import type { RecomendacionesDelAtleta } from '../../../utils/recomendacionesDeDani';
import { useRecetasDeArranque } from '../ArranqueDeGustos';
import { AtlasLogo, Button, Icon, Wordmark } from '../../ui';
import RepasoDeRecetas, { avanceDelRepaso, borrarBorradorDelRepaso } from './RepasoDeRecetas';
import { FRUTAS_DEL_REPASO } from './RepasoDelAlta';
import { SinRecetario } from './piezas';

/* ═══════════════════════════════════════════════════════════════════════════
   El repaso de recetas para quien ya era atleta (12-2026, Dani: «obligatorio
   al abrir Mi menú»). Los nuevos lo hacen en el alta; a los demás se les pide
   aquí, la primera vez que entran en «Mi menú», y hasta que lo terminan.

   «Ahora no puedo» deja ver el menú sin hacerlo, pero solo `MAX_POSPONER`
   veces: quien abre la app para ver qué le toca comer no puede quedarse sin
   su menú por un cuestionario de diez minutos. Con 0 no hay escapatoria.
   ═══════════════════════════════════════════════════════════════════════════ */

export const MAX_POSPONER = 2;
const claveDeRepaso = (email: string) => `enforma_repaso_${email}`;
const claveDePospuesto = (email: string) => `enforma_repaso_luego_${email}`;

function vecesPospuesto(email: string): number {
  try { return Number(localStorage.getItem(claveDePospuesto(email))) || 0; } catch { return 0; }
}

interface Props {
  email: string;
  /** Las franjas (1–5) de las comidas que hace. */
  franjas: readonly number[];
  onHecho: () => void;
  /** Ha dicho «ahora no puedo»: se le deja ver el menú esta vez. */
  onAhoraNo: () => void;
  /** Solo para el banco de pruebas: guardar sin Firestore. */
  guardar?: (r: ResultadoDelRepaso) => Promise<void>;
}

export default function RepasoObligatorio({ email, franjas, onHecho, onAhoraNo, guardar }: Props) {
  const [abierto, setAbierto] = useState(false);
  const hechos = abierto ? 0 : avanceDelRepaso(claveDeRepaso(email));
  const quedan = Math.max(0, MAX_POSPONER - vecesPospuesto(email));
  const total = tandasDelRepaso(franjas).reduce((n, t) => n + t.n, 0);

  const posponer = () => {
    try { localStorage.setItem(claveDePospuesto(email), String(vecesPospuesto(email) + 1)); } catch { /* sin almacenamiento */ }
    onAhoraNo();
  };

  if (abierto) {
    return <RepasoAbierto email={email} franjas={franjas} onHecho={onHecho} onCerrar={() => setAbierto(false)} guardar={guardar} />;
  }

  return (
    <div className="bg-surface border border-accent/25 rounded-surface p-5 space-y-4">
      <div className="flex items-start gap-3">
        <Icon name="restaurant_menu" size="l" className="flex-shrink-0 text-accent-ink" />
        <div className="min-w-0">
          <h2 className="font-sans font-bold text-title-s text-ink leading-tight">Antes de tu menú, tus platos</h2>
          <p className="font-sans text-body-s text-ink-2 mt-1">
            Para que tu menú salga a tu gusto necesitamos saber qué te comerías en cada comida. Son unos {total} platos, a un toque cada uno: unos diez minutos. Puedes dejarlo a medias y seguir luego.
          </p>
        </div>
      </div>
      <Button variant="primary" size="l" fullWidth onClick={() => setAbierto(true)}>
        {hechos > 0 ? `Seguir donde lo dejé (${hechos} hechos)` : 'Empezar'}
      </Button>
      {quedan > 0 && (
        <button type="button" onClick={posponer} className="w-full font-sans text-caption text-ink-3 hover:text-ink">
          Ahora no puedo, ver mi menú ({quedan === 1 ? 'última vez' : `${quedan} veces más`})
        </button>
      )}
    </div>
  );
}

/* ── El repaso a pantalla completa ─────────────────────────────────────────── */

function RepasoAbierto({ email, franjas, onHecho, onCerrar, guardar }: {
  email: string; franjas: readonly number[]; onHecho: () => void; onCerrar: () => void;
  guardar?: (r: ResultadoDelRepaso) => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [guardando, setGuardando] = useState(false);
  const { data: onboarding = null, isPending: c1 } = useQuery({ queryKey: ['onboarding', email], queryFn: () => getOnboarding(email) });
  const { data: config = null, isPending: c2 } = useQuery({ queryKey: ['athleteNutritionConfig', email], queryFn: () => getAthleteNutritionConfig(email) });
  const { data: favoritos, isPending: c3 } = useQuery({ queryKey: ['recipeFavorites', email], queryFn: () => getRecipeFavorites(email) });
  const reglas = useReglasDeReceta(email);
  const listaMenu = useListaDeMenu(email);
  const { seleccion, paquetes, favoritasDelCoach } = useSeleccionDeRecetas(email);
  const { data: porFranja, isPending: c4, isFetching, refetch } = useRecetasDeArranque();
  const cargando = c1 || c2 || c3 || c4;

  const dietType = dietTypeVigente(config?.dietType, onboarding?.dietType);
  const tandas = useMemo(() => tandasDelRepaso(franjas), [franjas]);

  /* Solo recetas que de verdad pueden salirle: alergias, salud y tipo de dieta
     fuera, lo que el coach le esconde fuera, y dentro de la lista del coach. */
  const pools = useMemo(() => {
    if (!porFranja) return null;
    const pasa = filtroDuro({ allergies: onboarding?.allergies ?? [], conditions: athleteConditions(onboarding), dietType });
    const ocultas = recetasOcultas(reglas, 'menu');
    const suyas = porFranja.map(recetas => aplicarSeleccion(
      recetas.filter(r => pasa(r) && !ocultas.has(r.id)), { listaMenu, seleccion, paquetes, favoritasDelCoach }, { ambito: 'menu' },
    ).pool);
    return poolsDelRepaso(tandas, suyas, () => true);
  }, [porFranja, onboarding, dietType, reglas, listaMenu, seleccion, paquetes, favoritasDelCoach, tandas]);

  const prefs = useMemo(() => ({
    liked: onboarding?.likedFoods ?? [],
    disliked: onboarding?.dislikedFoods ?? [],
    preferredDishTypes: (config?.preferredDishTypes ?? onboarding?.preferredDishTypes ?? []) as string[],
    excludedDishTypes: (config?.excludedDishTypes ?? onboarding?.excludedDishTypes ?? []) as string[],
    quiereRapidas: config?.quiereRapidas ?? onboarding?.quiereRapidas,
    dislikedRecipeIds: favoritos?.dislikedIds ?? [],
  }), [onboarding, config, favoritos]);

  async function terminar(datos: DatosDelRepaso) {
    const r = resultadoDelRepaso(datos, {
      recipeIds: favoritos?.recipeIds, dislikedIds: favoritos?.dislikedIds, arranque: favoritos?.arranque,
      likedFoods: prefs.liked, dislikedFoods: prefs.disliked,
      preferredDishTypes: prefs.preferredDishTypes, excludedDishTypes: prefs.excludedDishTypes, quiereRapidas: prefs.quiereRapidas,
    }, hoyIsoLocal());
    const favs: RecipeFavorites = { ...favoritos, athleteId: email, recipeIds: r.recipeIds, dislikedIds: r.dislikedIds, arranque: r.arranque };
    const gustos = { preferredDishTypes: r.preferredDishTypes, excludedDishTypes: r.excludedDishTypes, ...(r.quiereRapidas != null ? { quiereRapidas: r.quiereRapidas } : {}) };
    setGuardando(true);
    try {
      if (guardar) await guardar(r);
      else {
        await updateOnboardingFoods(email, r.likedFoods, r.dislikedFoods);
        await updateOnboardingCaprichos(email, r.caprichos);
        // Solo sus campos y con merge: `config` puede venir de una caché vieja.
        await guardarGustosDePlato(email, gustos);
        await guardarRecomendaciones(email, r.recomendaciones);
        // Lo último: es lo que da el repaso por hecho. Si algo de lo anterior
        // falla, se le vuelve a ofrecer guardar con todo lo contestado intacto.
        await saveRecipeFavorites(favs);
      }
      queryClient.setQueryData<OnboardingData | null>(['onboarding', email], prev => (prev ? { ...prev, likedFoods: r.likedFoods, dislikedFoods: r.dislikedFoods, caprichos: r.caprichos } : prev));
      queryClient.setQueryData<AthleteNutritionConfig>(['athleteNutritionConfig', email], prev => ({
        ...(prev ?? { athleteId: email, enabledModes: ['OMNIVORO'] }), ...gustos, recomendaciones: r.recomendaciones,
      }));
      queryClient.setQueryData<RecipeFavorites>(['recipeFavorites', email], favs);
      borrarBorradorDelRepaso(claveDeRepaso(email));
      showToast('Guardado. Tu próximo menú ya lo tiene en cuenta.', 'success');
      onHecho();
    } catch {
      showToast('No se ha podido guardar. Inténtalo otra vez.');
    } finally {
      setGuardando(false);
    }
  }

  /* En un portal a `document.body`, como Sheet y Dialog. «Mi menú» vive dentro
     de la pestaña animada de Nutrición (`animate-desde-der`, con `both`): una
     animación de `transform` que sigue aplicada hace de caja para los `fixed`
     de dentro, así que la pantalla completa se quedaba del alto de la pestaña
     —cero, porque dentro solo está ella— y el atleta veía la pantalla en negro
     al tocar «Empezar» (cliente de Dani, 11-12-2026). */
  return createPortal(
    <div className="fixed inset-0 z-[var(--z-modal)] bg-bg flex flex-col">
      <div className="flex-none w-full max-w-lg mx-auto px-6 pt-[calc(1.5rem+var(--safe-top,0px))] pb-2 flex items-center gap-2">
        <AtlasLogo alt="En Forma" className="w-7 h-7 object-contain" />
        <Wordmark />
        <button type="button" onClick={onCerrar} className="ml-auto font-sans text-caption text-ink-3 hover:text-ink">Seguir luego</button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="min-h-full w-full max-w-lg mx-auto px-6 pt-4 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] flex flex-col justify-center">
          {cargando || !pools ? (
            <div className="flex items-center justify-center py-16"><Icon name="progress_activity" size="l" className="text-accent-ink animate-spin" /></div>
          ) : sinPlatos(pools) ? (
            <SinRecetario onReintentar={() => void refetch()} cargando={isFetching} />
          ) : (
            <RepasoDeRecetas
              claveDeBorrador={claveDeRepaso(email)}
              tandas={tandas}
              pools={pools}
              prefs={prefs}
              dietType={dietType}
              frutas={FRUTAS_DEL_REPASO}
              caprichos={onboarding?.caprichos ?? []}
              recomendaciones={config?.recomendaciones as RecomendacionesDelAtleta | undefined}
              onAtras={onCerrar}
              onTerminar={terminar}
              guardando={guardando}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
