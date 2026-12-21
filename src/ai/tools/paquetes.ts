/* Paquetes de recetas desde el asistente (21-12-2026).

   Hasta aquí el asistente podía proponer recetas pero no meterlas en un
   paquete: Dani lo hacía a mano en Recetas del atleta. Ahora lee los paquetes
   y propone crearlos o cambiar sus recetas; una receta nueva puede llevar
   «paquete» y entra en él al aprobarla. Como todo, es una propuesta. */
import { coachActual, createAiProposal, getPaquetesDeRecetas } from './datos.js';
import { toResult } from './comunes.js';
import { recetarioEntero } from './recetario.js';
import { idDePaquete, type PaqueteDeRecetas } from '../../utils/seleccionDeRecetas.js';
import { buscarPaquete, NOMBRE_DE_COMIDA } from '../../utils/paquetesDeRecetas.js';
import type { CambioDePaquete, Recipe } from '../../types.js';

const comidasDe = (c?: number[]) => (c?.length ? c.map(n => NOMBRE_DE_COMIDA[n]).join(', ') : 'cualquier comida');

export async function getPaquetes(id?: string): Promise<string> {
  const [paquetes, recetas] = await Promise.all([getPaquetesDeRecetas(), recetarioEntero()]);
  const porId = new Map(recetas.map(r => [r.id, r]));
  const uno = id ? buscarPaquete(paquetes, id) : undefined;
  const lista = id ? (uno ? [uno] : []) : paquetes;
  if (id && !lista.length) return toResult({ error: `No hay ningún paquete «${id}».`, paquetes: paquetes.map(p => ({ id: p.id, nombre: p.nombre })) });
  return toResult({
    paquetes: lista.map(p => ({
      id: p.id, nombre: p.nombre, comidas: comidasDe(p.comidas),
      tipo: p.reglas ? 'por reglas: entran solas las que cumplen; «recetas» son solo las fijadas a mano' : 'a mano',
      ...(p.reglas ? { reglas: p.reglas } : {}),
      cuantas: p.recipeIds.length,
      recetas: p.recipeIds.map(r => ({ id: r, nombre: porId.get(r)?.name ?? '(ya no está en el recetario)' })),
      ...(p.quitadas?.length ? { quitadas: p.quitadas.length } : {}),
    })),
    note: 'Para crear un paquete o cambiar sus recetas: propose_paquete. Para que una receta NUEVA entre al aprobarla: «paquete» en propose_receta_update.',
  });
}

export interface PaquetePropuesto { id?: unknown; nombre?: unknown; comidas?: unknown; anadir_recetas?: unknown; quitar_recetas?: unknown }

const ids = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string' && !!v.trim()).map(v => v.trim()))] : []);

export async function proposePaquete(input: PaquetePropuesto, rationale: string, chatId: string): Promise<string> {
  const issues: string[] = [];
  const [paquetes, recetas] = await Promise.all([getPaquetesDeRecetas(), recetarioEntero()]);
  const porId = new Map<string, Recipe>(recetas.map(r => [r.id, r]));
  const nombre = typeof input.nombre === 'string' ? input.nombre.trim().replace(/\s+/g, ' ') : '';
  const clave = typeof input.id === 'string' ? input.id.trim() : '';
  let previo: PaqueteDeRecetas | undefined;
  if (clave) {
    previo = buscarPaquete(paquetes, clave);
    if (!previo) return toResult({ valid: false, issues: [`No hay ningún paquete «${clave}». Mira los que hay con get_paquetes, o crea uno sin «id» y con «nombre».`] });
  } else if (!nombre) {
    return toResult({ valid: false, issues: ['Falta «id» (para cambiar uno) o «nombre» (para crear uno nuevo).'] });
  } else {
    previo = buscarPaquete(paquetes, nombre);
  }
  const comidas = Array.isArray(input.comidas) ? [...new Set(input.comidas.map(Number))].sort() : undefined;
  if (comidas && !comidas.every(n => Number.isInteger(n) && n >= 1 && n <= 5)) issues.push('«comidas» son números del 1 al 5 (1 desayuno, 2 media mañana, 3 comida, 4 merienda, 5 cena).');
  const anadir = ids(input.anadir_recetas);
  const quitar = ids(input.quitar_recetas).filter(r => !anadir.includes(r));
  const desconocidas = anadir.filter(r => !porId.has(r));
  if (desconocidas.length) issues.push(`No están en el recetario ni entre tus recetas: ${desconocidas.join(', ')}. Búscalas con get_recetario (una receta propuesta no tiene id hasta que se aprueba: usa «paquete» en propose_receta_update).`);
  if (issues.length) return toResult({ valid: false, issues });

  const yaEstan = previo ? anadir.filter(r => previo!.recipeIds.includes(r)) : [];
  const entran = anadir.filter(r => !yaEstan.includes(r));
  const salen = previo ? quitar.filter(r => previo!.recipeIds.includes(r)) : [];
  const cambiaNombre = !!previo && !!nombre && nombre !== previo.nombre;
  const cambiaComidas = !!comidas && (!previo || comidas.join() !== [...(previo.comidas ?? [])].sort().join());
  if (!previo && !entran.length) return toResult({ valid: false, issues: ['Un paquete nuevo necesita al menos una receta en «anadir_recetas».'] });
  if (previo && !entran.length && !salen.length && !cambiaNombre && !cambiaComidas) {
    return toResult({ valid: false, issues: ['La propuesta no cambia nada del paquete.'], ...(yaEstan.length ? { yaEstaban: yaEstan.length } : {}) });
  }

  const id = previo?.id ?? idDePaquete(nombre, paquetes);
  const titulo = cambiaNombre ? nombre : previo?.nombre ?? nombre;
  const cambio: CambioDePaquete = {
    id, ...(previo ? (cambiaNombre ? { nombre } : {}) : { nombre }),
    ...(cambiaComidas ? { comidas } : {}),
    ...(entran.length ? { anadir: entran } : {}), ...(salen.length ? { quitar: salen } : {}),
  };
  const nombres = (l: string[]) => l.map(r => porId.get(r)?.name ?? r).join(', ');
  const cambios = [
    previo ? `Paquete «${previo.nombre}»${previo.reglas ? ' (por reglas)' : ''}` : `Paquete NUEVO «${nombre}» · ${comidasDe(comidas)}`,
    ...(cambiaNombre ? [`Nombre: ${previo!.nombre} → ${nombre}`] : []),
    ...(previo && cambiaComidas ? [`Comidas: ${comidasDe(previo.comidas)} → ${comidasDe(comidas)}`] : []),
    ...(entran.length ? [`Entran (${entran.length}): ${nombres(entran)}`] : []),
    ...(salen.length ? [`Salen (${salen.length}): ${nombres(salen)}`] : []),
    ...(previo ? [`Queda con ${previo.recipeIds.filter(r => !salen.includes(r)).length + entran.length} recetas${previo.reglas ? ' fijadas (más las que entran por sus reglas)' : ''}`] : []),
  ];
  const coach = coachActual();
  const proposal = await createAiProposal({
    athleteId: coach.email, kind: 'paquete', status: 'proposed', chatId,
    summary: `${previo ? 'Paquete' : 'Paquete nuevo'} «${titulo}»${entran.length ? ` · +${entran.length}` : ''}${salen.length ? ` · −${salen.length}` : ''}`,
    rationale: rationale || '', payload: { cambio }, cambios, ...(previo ? { baseEntityId: previo.id } : {}), createdAt: new Date().toISOString(),
  });
  return toResult({
    proposalCreated: true, proposalId: proposal.id, paquete: { id, nombre: titulo }, cambios,
    ...(yaEstan.length ? { yaEstaban: nombres(yaEstan) } : {}),
    note: 'Propuesta creada: el paquete no cambia hasta que Dani la apruebe. Después se le asigna a un atleta en sus Recetas (o en el alta).',
  });
}
