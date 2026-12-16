// Las opciones de cada comida del menú (12-2026).
//
// Dani: «que esté dentro del menú que crea el entrenador y que el cliente,
// cuando pulse "cambiar receta", seleccione entre las opciones que el
// entrenador le dejó y ya está». Eso YA existe en la app: es «A medida» en
// Dietas › Menú, y se guarda en `athleteRecipeRules/{email}.ingestas`. Con una
// lista cerrada en una comida, el menú semanal rota entre esas recetas y la
// hoja «Elige una alternativa» de Mi menú no ofrece otras. Aquí solo se expone
// al asistente, como propuesta; no se inventa un segundo sitio donde guardarlo.
import { coachActual, createAiProposal, getAthleteDietConfig, getAthleteNutritionConfig, getDietsForAthlete, getOnboarding, getRecetario, getRecetasDeAtleta, getReglasDeReceta } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { normalizar } from './comida.js';
import { MENU_SCALES, recipeMatchesSlot, slotsFromOnboarding, type MealSlotSpec } from '../../utils/menuEngine.js';
import { claveDeIngesta, conIngestasAMedida, pegaDeReceta, type IngestasAMedida, type RecetaDeIngesta } from '../../utils/ingestaPersonalizada.js';
import { macrosDeReceta } from '../../utils/macrosDeReceta.js';
import { objetivoDeDieta } from '../../utils/macrosLegado.js';
import type { Macros, MenuAMedidaProposalPayload, Recipe } from '../../types.js';

const r0 = (n: number): number => Math.round(n);
const macros0 = (m: Macros) => ({ kcal: r0(m.kcal), p: r0(m.p), hc: r0(m.hc), g: r0(m.g) });

export interface OpcionEvaluada {
  id: string; nombre: string;
  /** Una ración tal cual. */
  unaRacion: Macros;
  /** La ración que más la acerca a lo que toca en esa comida, y lo que aporta así. */
  racion: number; conEsaRacion: Macros;
  /** kcal de más o de menos sobre lo que toca en la comida, en % del DÍA. */
  desvioDelDiaPct: number;
}

/** Lo que toca en una comida: su parte del objetivo del día. */
export function objetivoDeComida(objetivoDia: Macros, slots: readonly Pick<MealSlotSpec, 'pct'>[], i: number): Macros {
  const total = slots.reduce((s, sl) => s + sl.pct, 0) || 1;
  const f = slots[i].pct / total;
  return { kcal: objetivoDia.kcal * f, p: objetivoDia.p * f, hc: objetivoDia.hc * f, g: objetivoDia.g * f };
}

/** Cómo queda una receta en una comida, con la ración del menú que mejor la encaja. */
export function evaluarOpcion(r: Recipe, comida: Macros, objetivoDia: Macros): OpcionEvaluada {
  const una = macrosDeReceta(r);
  const ideal = una.kcal > 0 ? comida.kcal / una.kcal : 1;
  const racion = MENU_SCALES.reduce<number>((mejor, s) => (Math.abs(s - ideal) < Math.abs(mejor - ideal) ? s : mejor), MENU_SCALES[0]);
  const con = { kcal: una.kcal * racion, p: una.p * racion, hc: una.hc * racion, g: una.g * racion };
  return {
    id: r.id, nombre: r.name, unaRacion: macros0(una), racion, conEsaRacion: macros0(con),
    desvioDelDiaPct: objetivoDia.kcal > 0 ? Math.round(((con.kcal - comida.kcal) / objetivoDia.kcal) * 1000) / 10 : 0,
  };
}

interface Contexto { slots: MealSlotSpec[]; guardadas: IngestasAMedida; objetivo: Macros | null; dieta: string | null; uid: string }

async function contextoDe(email: string): Promise<Contexto | { error: string }> {
  const perfil = await findProfile(email);
  if (!perfil) return { error: `No existe ningún cliente con email ${email}` };
  const [onboarding, config, reglas, dietas, configDieta] = await Promise.all([
    getOnboarding(email), getAthleteNutritionConfig(email), getReglasDeReceta(email), getDietsForAthlete(email), getAthleteDietConfig(email),
  ]);
  const guardadas = (reglas.ingestas ?? {}) as IngestasAMedida;
  const slots = conIngestasAMedida(slotsFromOnboarding(onboarding, config?.hungerProfile, config?.mealCount), guardadas);
  const activas = (configDieta?.activeDietIds ?? []).map(id => dietas.find(d => d.id === id)).filter((d): d is NonNullable<typeof d> => !!d);
  const dieta = activas[0] ?? dietas.find(d => !d.isDraft && !d.selfManaged && !d.menuTemplate) ?? null;
  return { slots, guardadas, objetivo: dieta ? objetivoDeDieta(dieta) : null, dieta: dieta?.name ?? null, uid: perfil.userId };
}

/** Las recetas que el atleta puede tener en su menú: el recetario y las suyas. */
async function recetasElegibles(uid: string): Promise<{ porId: Map<string, Recipe>; delCoach: Set<string> }> {
  const [comun, suyas, tuyas] = await Promise.all([getRecetario(), getRecetasDeAtleta(uid), getRecetasDeAtleta(coachActual().uid)]);
  return { porId: new Map([...comun, ...suyas].map(r => [r.id, r])), delCoach: new Set(tuyas.map(r => r.id)) };
}

export async function getMenuAMedida(email: string): Promise<string> {
  const c = await contextoDe(email);
  if ('error' in c) return toResult(c);
  const { porId } = await recetasElegibles(c.uid);
  return toResult({
    dieta: c.dieta, objetivoDelDia: c.objetivo ? macros0(c.objetivo) : null,
    comidas: c.slots.map((sl, i) => {
      const comida = c.objetivo ? objetivoDeComida(c.objetivo, c.slots, i) : null;
      const cerradas = sl.recetas?.recetas ?? [];
      return {
        posicion: i + 1, nombre: sl.name, ...(comida ? { leToca: macros0(comida) } : {}),
        ...(sl.fruta ? { fruta: sl.fruta === 'solo' ? 'solo fruta' : 'plato + fruta' } : {}),
        ...(sl.recetas?.paqueteId ? { paquete: 'tira de un paquete de recetas de Dani' } : {}),
        opciones: cerradas.length === 0 ? 'sin cerrar: el menú usa su lista de recetas'
          : cerradas.map(x => { const r = porId.get(x.id); return r && comida && c.objetivo ? evaluarOpcion(r, comida, c.objetivo) : { id: x.id, nombre: x.nombre, aviso: 'esa receta ya no existe' }; }),
      };
    }),
    note: '«opciones» son las recetas entre las que rota su menú semanal en esa comida y las ÚNICAS que le salen al pulsar «cambiar» en Mi menú. «leToca» es la parte del objetivo del día de esa comida; «racion» es la que el menú usaría para acercar la receta. Para cambiarlas: propose_menu_opciones.',
  });
}

export interface ComidaConOpciones { comida?: unknown; recetas?: unknown }

export async function proposeMenuOpciones(email: string, comidas: unknown, rationale: string, chatId: string): Promise<string> {
  const c = await contextoDe(email);
  if ('error' in c) return toResult({ valid: false, issues: [c.error] });
  if (!Array.isArray(comidas) || comidas.length === 0) return toResult({ valid: false, issues: ['Falta «comidas»: [{ comida, recetas: [ids] }].'] });
  if (!c.objetivo) return toResult({ valid: false, issues: ['El atleta no tiene una dieta con objetivo: sin eso no se puede comprobar que las opciones cuadren. Créala antes con propose_diet_update.'] });
  const objetivo = c.objetivo;
  const [{ porId, delCoach }, onboarding] = await Promise.all([recetasElegibles(c.uid), getOnboarding(email)]);
  const gustos = { noGustan: onboarding?.dislikedFoods ?? [], alergias: onboarding?.allergies ?? [], condiciones: onboarding?.healthConditions, dietType: onboarding?.dietType };

  const issues: string[] = [];
  const avisos: string[] = [];
  const cambios: string[] = [];
  const ingestas: IngestasAMedida = JSON.parse(JSON.stringify(c.guardadas)) as IngestasAMedida;
  const evaluadas: { comida: string; leToca: Macros; opciones: OpcionEvaluada[] }[] = [];
  const nombres = c.slots.map((sl, i) => `${i + 1} · ${sl.name}`).join(', ');

  for (const entrada of comidas as ComidaConOpciones[]) {
    const pedida = entrada?.comida;
    const i = typeof pedida === 'number' ? pedida - 1
      : c.slots.findIndex(sl => normalizar(sl.name) === normalizar(String(pedida ?? '')));
    const sl = c.slots[i];
    if (!sl) { issues.push(`No encuentro la comida «${String(pedida)}». Tiene: ${nombres} (vale el nombre o la posición).`); continue; }
    if (!Array.isArray(entrada.recetas) || !entrada.recetas.every(x => typeof x === 'string')) { issues.push(`${sl.name}: «recetas» es la lista de ids (vacía para quitar las opciones).`); continue; }
    const ids = [...new Set(entrada.recetas as string[])];
    const clave = claveDeIngesta(sl, i);
    const antes = (c.guardadas[clave]?.recetas?.recetas ?? []).map(x => x.nombre);
    if (ids.length === 0) {
      if (ingestas[clave]) { delete ingestas[clave].recetas; if (Object.keys(ingestas[clave]).length === 0) delete ingestas[clave]; }
      cambios.push(`${sl.name}: ${antes.length ? antes.join(' · ') : 'sin cerrar'} → sin cerrar (vuelve a su lista de recetas)`);
      continue;
    }
    if (sl.fruta === 'solo') { issues.push(`${sl.name} está puesta como «solo fruta»: no lleva recetas. Cámbialo en Dietas › Menú si quieres platos ahí.`); continue; }
    const comida = objetivoDeComida(objetivo, c.slots, i);
    const opciones: OpcionEvaluada[] = [];
    const elegidas: RecetaDeIngesta[] = [];
    for (const id of ids) {
      const r = porId.get(id);
      if (!r) {
        issues.push(delCoach.has(id)
          ? `${sl.name}: «${id}» es una receta tuya y el atleta no la tiene en su menú. Déjasela como plato suyo (propose_receta_update con athlete_email) y usa ese id.`
          : `${sl.name}: no encuentro la receta «${id}». Usa ids de get_recetario o de get_recetas_atleta.`);
        continue;
      }
      if (!recipeMatchesSlot(r, sl.slot)) { issues.push(`${sl.name}: «${r.name}» no está marcada para esa comida, así que el menú no la sacaría ahí.`); continue; }
      const pega = pegaDeReceta(r, gustos);
      if (pega?.grave) { issues.push(`${sl.name}: «${r.name}» → ${pega.texto}.`); continue; }
      if (pega) avisos.push(`${sl.name}: «${r.name}» → ${pega.texto} (sale igual si la dejas).`);
      const e = evaluarOpcion(r, comida, objetivo);
      if (Math.abs(e.desvioDelDiaPct) > 10) { issues.push(`${sl.name}: «${r.name}» no cuadra ni con la ración más cercana (×${e.racion} = ${e.conEsaRacion.kcal} kcal frente a ${r0(comida.kcal)}: ${e.desvioDelDiaPct > 0 ? '+' : ''}${e.desvioDelDiaPct} % del día).`); continue; }
      opciones.push(e);
      elegidas.push({ id: r.id, nombre: r.name, ...(r.image || r.photoUrl ? { foto: r.image ?? r.photoUrl } : {}), kcal: r0(macrosDeReceta(r).kcal) });
    }
    if (opciones.length !== ids.length) continue;
    ingestas[clave] = { ...(ingestas[clave] ?? {}), recetas: { recetas: elegidas } };
    evaluadas.push({ comida: sl.name, leToca: macros0(comida), opciones });
    const peor = [...opciones].sort((a, b) => Math.abs(b.desvioDelDiaPct) - Math.abs(a.desvioDelDiaPct))[0];
    if (Math.abs(peor.desvioDelDiaPct) >= 3) avisos.push(`${sl.name}: la que más se desvía es «${peor.nombre}» (${peor.desvioDelDiaPct > 0 ? '+' : ''}${peor.desvioDelDiaPct} % del día con ración ×${peor.racion}).`);
    const flojas = opciones.filter(o => o.conEsaRacion.p < comida.p * 0.7);
    if (flojas.length) avisos.push(`${sl.name}: cortas de proteína para lo que toca (${r0(comida.p)} g): ${flojas.map(o => `${o.nombre} (${o.conEsaRacion.p} g)`).join(' · ')}.`);
    if (sl.recetas?.paqueteId) avisos.push(`${sl.name} tiraba de un paquete de recetas: pasa a estas opciones.`);
    cambios.push(`${sl.name}: ${antes.length ? antes.join(' · ') : 'sin cerrar'} → ${elegidas.map(x => x.nombre).join(' · ')}`);
  }
  if (issues.length) return toResult({ valid: false, issues, ...(evaluadas.length ? { opciones: evaluadas } : {}), note: 'Corrige esto y vuelve a llamar a propose_menu_opciones.' });
  if (JSON.stringify(ingestas) === JSON.stringify(c.guardadas)) return toResult({ valid: false, issues: ['La propuesta no cambia nada: ya tiene esas opciones.'] });

  avisos.push('Se nota en el próximo menú que se genere y, desde que se apruebe, en «cambiar» de Mi menú. El menú que ya tiene publicado no se rehace solo.');
  avisos.push('«Cambiar comida» del diario (Nutrición) sigue ofreciendo su lista general: la lista cerrada manda en Mi menú.');
  const payload: MenuAMedidaProposalPayload = { ingestas: ingestas as unknown as MenuAMedidaProposalPayload['ingestas'] };
  const proposal = await createAiProposal({
    athleteId: email, kind: 'menuAMedida', status: 'proposed', chatId,
    summary: `Opciones de menú: ${evaluadas.map(e => `${e.comida} (${e.opciones.length})`).join(', ') || 'se quitan'}`,
    rationale: rationale || '', payload, cambios, createdAt: new Date().toISOString(),
  });
  return toResult({
    proposalCreated: true, proposalId: proposal.id, objetivoDelDia: macros0(objetivo), opciones: evaluadas, cambios, avisos,
    note: 'Propuesta creada: no cambia nada hasta que Dani la apruebe, y se puede deshacer. «desvioDelDiaPct» son las kcal de más o de menos de esa opción, en % del día, con la ración que usaría el menú.',
  });
}
