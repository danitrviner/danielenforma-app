/* Los avisos al ATLETA de lo que Dani le pide en la revisión (14-12-2026).

   Dos momentos: cuando Dani se lo deja (a mano en la ficha o aprobando una
   propuesta) y la mañana del día en que vence (api/recordatorio-tareas.ts).

   Puro: decide el aviso y su clave, no lo escribe ni lo manda. El título va en
   tercera persona, como el resto de avisos del coach («Dani te ha escrito»). */
import type { AppNotification, TaskItem } from '../types.js';
import { COACH_NOMBRE } from './coach.js';
import { esPedidaPorDani } from './tareasDelAtleta.js';

export interface AvisoDeTareas {
  /** Id determinista del documento en `notifications`. */
  clave: string;
  aviso: Omit<AppNotification, 'id'>;
}

const CUERPO_MAX = 120;

function recortar(texto: string): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length <= CUERPO_MAX ? limpio : `${limpio.slice(0, CUERPO_MAX - 1).trimEnd()}…`;
}

const limpios = (titulos: string[]) => titulos.map(t => t.trim()).filter(Boolean);

/** Las tareas enteras para leerlas en la campana, solo si el cuerpo no las enseña ya (varias, o una recortada). */
function detalleSiHaceFalta(lista: string[], cuerpo: string): { detalle?: string[] } {
  return lista.length > 1 || lista[0] !== cuerpo ? { detalle: lista } : {};
}

/** Dani acaba de dejarle tareas. `clave` la pone quien llama: una por propuesta o por tarea. */
export function avisoDeTareasNuevas(email: string, titulos: string[], clave: string, ahora: string): AvisoDeTareas | null {
  const lista = limpios(titulos);
  if (!email || lista.length === 0) return null;
  return {
    clave,
    aviso: {
      recipientEmail: email, type: 'tarea_revision',
      title: lista.length === 1 ? `${COACH_NOMBRE} te ha pedido una cosa` : `${COACH_NOMBRE} te ha pedido ${lista.length} cosas`,
      body: recortar(lista.join(' · ')), link: 'home', createdAt: ahora, read: false,
      ...detalleSiHaceFalta(lista, recortar(lista.join(' · '))),
    },
  };
}

type TareaConFecha = Pick<TaskItem, 'status' | 'dueDate' | 'createdBy' | 'type' | 'linkTab'>;

/** Las que vencen hoy y siguen pendientes, de las que pidió Dani (las del plan
 *  ya tienen su propio recordatorio de revisión). */
export function tareasQueVencenHoy<T extends TareaConFecha>(tareas: T[], hoy: string): T[] {
  return tareas.filter(t => esPedidaPorDani(t) && t.status === 'pending' && t.dueDate === hoy);
}

/** El recordatorio de la mañana: uno por atleta y día, aunque venzan varias. */
export function avisoDeTareasDeHoy(
  email: string, tareas: (TareaConFecha & Pick<TaskItem, 'title'>)[], hoy: string, ahora: string,
): AvisoDeTareas | null {
  const lista = limpios(tareasQueVencenHoy(tareas, hoy).map(t => t.title));
  if (!email || lista.length === 0) return null;
  return {
    clave: `notif_tareas_hoy_${email}_${hoy}`,
    aviso: {
      recipientEmail: email, type: 'tarea_revision',
      title: lista.length === 1 ? `Hoy toca: ${lista[0]}` : `Hoy tienes ${lista.length} cosas que te pidió ${COACH_NOMBRE}`,
      body: lista.length === 1 ? `Te lo pidió ${COACH_NOMBRE} en la revisión.` : recortar(lista.join(' · ')),
      link: 'home', createdAt: ahora, read: false,
      ...(lista.length > 1 ? { detalle: lista } : {}),
    },
  };
}

/** El plan de la mañana: un recordatorio por atleta con tareas que vencen hoy. */
export function recordatoriosDeHoy(
  tareas: (TareaConFecha & Pick<TaskItem, 'athleteId' | 'title'>)[], hoy: string, ahora: string,
): AvisoDeTareas[] {
  const porAtleta = new Map<string, typeof tareas>();
  for (const t of tareas) {
    if (!t.athleteId) continue;
    porAtleta.set(t.athleteId, [...(porAtleta.get(t.athleteId) ?? []), t]);
  }
  const salida: AvisoDeTareas[] = [];
  for (const [email, suyas] of porAtleta) {
    const a = avisoDeTareasDeHoy(email, suyas, hoy, ahora);
    if (a) salida.push(a);
  }
  return salida;
}
