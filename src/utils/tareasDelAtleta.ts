import type { TaskItem } from '../types.js';
import { diasEntreFechas } from './trainingWeek.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Qué tareas se le enseñan al atleta (28-10-2026)

   Las tareas de revisión/cuestionario/foto con fecha son del CICLO de esa
   semana: la revisión del 27-09 que nadie cerró no es «se te pasó», es
   historia. En producción había 22 así, vencidas desde septiembre, en la
   lista de «Tareas pendientes» de los atletas — y una app que te recuerda
   cada día algo que ya no puedes hacer parece rota. Las manuales del coach
   («manda vídeo de la sentadilla») sí se quedan hasta que se cierren.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Días tras la fecha a partir de los cuales una tarea de ciclo caduca sola. */
export const DIAS_CADUCIDAD_TAREA_DE_CICLO = 7;

const DE_CICLO: ReadonlySet<TaskItem['type']> = new Set(['revision', 'cuestionario', 'foto']);

export function tareasVigentes(tareas: readonly TaskItem[], hoy: string): TaskItem[] {
  return tareas.filter(t => {
    if (t.status !== 'pending') return false;
    if (!DE_CICLO.has(t.type) || !t.dueDate) return true;
    return diasEntreFechas(t.dueDate, hoy) <= DIAS_CADUCIDAD_TAREA_DE_CICLO;
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   Lo que Dani pide en la revisión (14-12-2026)

   Las tareas que crea el coach tienen tarjeta propia en Inicio («Te lo pedí
   en la revisión») y un sitio fijo en Perfil › Revisión. Hasta ahora iban en
   la novena tarjeta, mezcladas con los avisos automáticos, y el atleta no
   podía marcarlas: la fila solo navegaba.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Lo que Dani le pide de palabra, no lo que el plan genera con `createdBy:
 *  'coach'`: las revisiones, cuestionarios y fotos del bloque (tipos de ciclo,
 *  con su propio flujo) y los días señalados (llevan `linkTab`). Esas siguen
 *  en «Tareas pendientes», donde la fila navega. */
export const esPedidaPorDani = (t: Pick<TaskItem, 'createdBy' | 'type' | 'linkTab'>): boolean =>
  t.createdBy === 'coach' && !DE_CICLO.has(t.type) && !t.linkTab;

/** Día local (YYYY-MM-DD) de un instante ISO. */
function diaLocal(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function tareasPedidas(tareas: readonly TaskItem[], hoy: string): { pendientes: TaskItem[]; hechas: TaskItem[] } {
  const mias = tareas.filter(esPedidaPorDani);
  const pendientes = tareasVigentes(mias, hoy).sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const hechas = mias
    .filter(t => t.status === 'done')
    .sort((a, b) => (b.doneAt ?? b.createdAt).localeCompare(a.doneAt ?? a.createdAt));
  return { pendientes, hechas };
}

/** Lo que enseña la tarjeta de Inicio: lo pendiente y lo marcado hoy (para
 *  poder desmarcar un toque en falso). Vacío = la tarjeta no sale. */
export function tareasDeInicio(tareas: readonly TaskItem[], hoy: string): TaskItem[] {
  const { pendientes, hechas } = tareasPedidas(tareas, hoy);
  return [...pendientes, ...hechas.filter(t => !!t.doneAt && diaLocal(t.doneAt) === hoy)];
}

/** Qué se escribe cuando el atleta toca el círculo de una tarea. Solo toca
 *  `status`, `doneAt`, `doneBy` y `vecesHechas`: es lo único que la regla de
 *  Firestore le deja cambiar. */
export function alMarcar(t: TaskItem, ahoraIso: string): Partial<TaskItem> {
  const veces = t.veces && t.veces > 1 ? t.veces : 0;
  if (t.status === 'done') {
    return veces ? { status: 'pending', vecesHechas: Math.max(0, (t.vecesHechas ?? veces) - 1) } : { status: 'pending' };
  }
  if (veces) {
    const llevas = Math.min(veces, (t.vecesHechas ?? 0) + 1);
    if (llevas < veces) return { vecesHechas: llevas };
    return { vecesHechas: veces, status: 'done', doneAt: ahoraIso, doneBy: 'atleta' };
  }
  return { status: 'done', doneAt: ahoraIso, doneBy: 'atleta' };
}

/** «Para hoy» / «Para mañana» / «Se te pasó el lunes», en vez de una fecha de máquina. */
export function textoVencimiento(fechaIso: string, hoy: string): string {
  const dias = diasEntreFechas(hoy, fechaIso);
  if (!Number.isFinite(dias)) return fechaIso;
  const largo = new Date(`${fechaIso}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  if (dias === 0) return 'Para hoy';
  if (dias === 1) return 'Para mañana';
  if (dias > 1) return `Para el ${largo}`;
  if (dias === -1) return 'Se te pasó ayer';
  return `Se te pasó el ${largo}`;
}

/** La segunda línea de la fila. */
export function subtituloDeTarea(t: TaskItem, hoy: string): string | undefined {
  if (t.status === 'done') {
    const dia = t.doneAt ? diaLocal(t.doneAt) : '';
    if (!dia) return 'Hecha';
    return `Hecha el ${new Date(`${dia}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  }
  const partes: string[] = [];
  if (t.veces && t.veces > 1) partes.push(`Llevas ${t.vecesHechas ?? 0} de ${t.veces}`);
  if (t.detalle) partes.push(t.detalle);
  else if (t.dueDate) partes.push(textoVencimiento(t.dueDate, hoy));
  return partes.length ? partes.join(' · ') : undefined;
}
