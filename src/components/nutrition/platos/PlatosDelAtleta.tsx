import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AiProposal, AthleteNutritionConfig, Diet, OnboardingData, RecetaProposalPayload } from '../../../types';
import { createRecipe, deleteRecipe, getAiProposalsForAthlete, getCatalogoAlimentos, updateRecipe } from '../../../dbService';
import { recetasDelAtletaKey, useRecetasDelAtleta } from '../../../hooks/useRecetasDelAtleta';
import { useToast } from '../../../hooks/useToast';
import { useConfirm } from '../../../hooks/useConfirm';
import { slotsFromOnboarding, slotTargets } from '../../../utils/menuEngine';
import { objetivoDeDieta } from '../../../utils/macrosLegado';
import { camposDelPlato, peticionDePlatos, platoDeReceta, recetaDelPlatoDelCliente, type PlatoDelCliente } from '../../../utils/platoDelCliente';
import { OPEN_AI_PANEL_EVENT, type OpenAiPanelDetail } from '../../../ai/events';
import { useProposalActions } from '../../ai/useProposalActions';
import { Chip } from '../../ui';
import PlatosDelCliente, { type ComidaDelCliente } from './PlatosDelCliente';

/* ═══════════════════════════════════════════════════════════════════════════
   «Platos de [cliente]» con sus datos (12-2026)

   Junta lo que hace falta para la tarjeta: sus recetas (las que creó él y las
   que le dejó el coach), sus comidas con el objetivo de cada una según la dieta
   elegida, lo que dijo en su alta y las propuestas de plato que el asistente
   tiene pendientes para él. Guardar escribe en sus recetas; «Pedírselo al
   asistente» abre el chat con la petición ya enviada, y lo que proponga vuelve
   aquí para aprobarlo o retocarlo.
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  athleteEmail: string;
  athleteUid: string;
  athleteName?: string;
  diets: Diet[];
  onboarding: OnboardingData | null;
  nutritionConfig: AthleteNutritionConfig | null;
  /** Franja → lo que dijo en su alta que come siempre en esa comida. */
  comeSiempre?: Readonly<Record<string, string>>;
}

const esPlatoParaEl = (p: AiProposal, uid: string): p is AiProposal & { payload: RecetaProposalPayload } =>
  p.kind === 'receta' && p.status === 'proposed' && (p.payload as RecetaProposalPayload).ownerUid === uid;

export default function PlatosDelAtleta({ athleteEmail, athleteUid, athleteName, diets, onboarding, nutritionConfig, comeSiempre }: Props) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { confirm, ConfirmDialog } = useConfirm();
  const nombre = athleteName?.trim().split(/\s+/)[0] || 'tu atleta';

  const recetas = useRecetasDelAtleta(athleteUid);
  const { data: catalogo = [] } = useQuery({ queryKey: ['catalogoAlimentos'], queryFn: getCatalogoAlimentos, staleTime: 60 * 60_000 });
  // La misma consulta (clave y filtro) que el chat del asistente y la ficha del cliente.
  const { data: propuestas = [] } = useQuery({
    queryKey: ['aiProposalsForAthlete', athleteEmail],
    queryFn: () => getAiProposalsForAthlete(athleteEmail).then(l => l.filter(p => p.status === 'proposed')),
  });
  const acciones = useProposalActions({ onError: msg => { if (msg) showToast(msg, 'error'); } });

  const [dietaId, setDietaId] = useState<string | null>(null);
  const dieta = diets.find(d => d.id === dietaId) ?? diets[0];
  const comidas = useMemo<ComidaDelCliente[]>(() => {
    const slots = slotsFromOnboarding(onboarding, nutritionConfig?.hungerProfile, nutritionConfig?.mealCount)
      .filter((s, i, l) => l.findIndex(x => x.slot === s.slot) === i);
    const objetivos = dieta ? slotTargets(objetivoDeDieta(dieta), slots) : [];
    return slots.map((s, i) => ({
      slot: s.slot, nombre: s.name,
      ...(objetivos[i] && objetivos[i].kcal > 0 ? { objetivo: objetivos[i] } : {}),
      ...(comeSiempre?.[String(s.slot)]?.trim() ? { dice: comeSiempre[String(s.slot)].trim() } : {}),
    }));
  }, [onboarding, nutritionConfig, dieta, comeSiempre]);

  const { platos, sinEnlazar } = useMemo(() => {
    const platos: PlatoDelCliente[] = [];
    const sinEnlazar: { id: string; nombre: string }[] = [];
    for (const r of recetas) {
      const p = platoDeReceta(r);
      if (p) platos.push(p); else sinEnlazar.push({ id: r.id, nombre: r.name });
    }
    return { platos, sinEnlazar };
  }, [recetas]);

  // Cada plato propuesto, con la propuesta de la que sale.
  const { propuestos, deDonde, otras } = useMemo(() => {
    const deDonde = new Map<PlatoDelCliente, AiProposal & { payload: RecetaProposalPayload }>();
    let otras = 0;
    for (const p of propuestas) {
      if (!esPlatoParaEl(p, athleteUid)) continue;
      const plato = platoDeReceta({ ...p.payload.campos, puestaPorCoach: true });
      if (plato) deDonde.set(plato, p); else otras++;
    }
    return { propuestos: [...deDonde.keys()], deDonde, otras };
  }, [propuestas, athleteUid]);

  const [cuenta, setCuenta] = useState('');
  const refrescar = () => queryClient.invalidateQueries({ queryKey: recetasDelAtletaKey(athleteUid) });

  const guardar = async (plato: PlatoDelCliente, desde?: PlatoDelCliente) => {
    try {
      const propuesta = desde && deDonde.get(desde);
      if (propuesta) {
        // Retocado antes de aprobar: se aprueba la propuesta con lo retocado, y así queda registrada y se puede deshacer.
        const ok = await acciones.aprobar(propuesta, { ...propuesta.payload, campos: { ...propuesta.payload.campos, ...camposDelPlato(plato), puestaPorCoach: true } });
        if (!ok) return false;
      } else if (plato.id) {
        await updateRecipe(plato.id, camposDelPlato(plato));
      } else {
        await createRecipe(recetaDelPlatoDelCliente(plato, athleteUid));
      }
      await refrescar();
      showToast(`«${plato.nombre.trim()}» guardado entre los platos de ${nombre}.`, 'success');
      return true;
    } catch (e) {
      console.error(e);
      showToast('No se ha podido guardar el plato. Prueba otra vez.', 'error');
      return false;
    }
  };

  const borrar = async (plato: PlatoDelCliente) => {
    if (!plato.id) return false;
    if (!await confirm(`¿Borrar «${plato.nombre}» de los platos de ${nombre}? Deja de salirle en su diario y en su menú, y no se puede deshacer.`)) return false;
    try {
      await deleteRecipe(plato.id);
      await refrescar();
      showToast(`«${plato.nombre}» borrado.`);
      return true;
    } catch (e) {
      console.error(e);
      showToast('No se ha podido borrar el plato.', 'error');
      return false;
    }
  };

  const aprobar = async (plato: PlatoDelCliente) => {
    const propuesta = deDonde.get(plato);
    if (!propuesta) return;
    if (await acciones.aprobar(propuesta)) {
      await refrescar();
      showToast(`«${plato.nombre}» ya está entre los platos de ${nombre}.`, 'success');
    }
  };

  const pedir = () => {
    window.dispatchEvent(new CustomEvent<OpenAiPanelDetail>(OPEN_AI_PANEL_EVENT, {
      detail: {
        enviar: true,
        prompt: peticionDePlatos({
          nombre: athleteName?.trim() || athleteEmail, email: athleteEmail, cuenta,
          alta: comidas.filter(c => c.dice).map(c => ({ comida: c.nombre, dice: c.dice! })),
          yaTiene: recetas.map(r => r.name),
        }),
      },
    }));
  };

  return (
    <>
      <PlatosDelCliente
        nombre={nombre} platos={platos} comidas={comidas} catalogo={catalogo}
        loQueCuenta={cuenta} onLoQueCuenta={setCuenta} onPedirAlAsistente={pedir}
        propuestos={propuestos} otrasPropuestas={otras} sinEnlazar={sinEnlazar}
        onAprobar={aprobar}
        onDescartar={p => { const propuesta = deDonde.get(p); if (propuesta) void acciones.rechazar(propuesta); }}
        onGuardar={guardar} onBorrar={borrar}
      >
        {diets.length > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono text-caption text-ink-3 uppercase mr-1">Comparar con</span>
            {diets.map(d => <Chip key={d.id} selected={d.id === dieta?.id} onClick={() => setDietaId(d.id)}>{d.name}</Chip>)}
          </div>
        )}
        {diets.length === 0 && <p className="font-sans text-caption text-ink-3">Sin dieta todavía: cuando la tenga verás cómo le queda cada plato en cada comida.</p>}
      </PlatosDelCliente>
      <ConfirmDialog />
    </>
  );
}
