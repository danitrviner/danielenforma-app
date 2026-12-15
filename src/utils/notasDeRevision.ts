import type { NotaRevision, TaskItem, TipoNotaRevision } from '../types.js';
import { tareasPedidas } from './tareasDelAtleta.js';
import { diasEntreFechas } from './trainingWeek.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Notas de revisión (15-12-2026) — Cliente › Revisión, solo coach

   Tres listas de lo que salió de las revisiones: lo que Dani le pidió al
   atleta (sus `tasks`, las marca él), lo que Dani prometió cambiar y lo que
   quiere tratar en el próximo clip (`notasRevision`, privadas).

   Lo cerrado se queda a la vista unos días —para ver qué se cumplió desde la
   última revisión— y luego sale solo. Lo descartado no se enseña.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Días que lo cerrado sigue a la vista. Dos revisiones semanales. */
export const DIAS_A_LA_VISTA = 14;
export const MAX_TEXTO_NOTA = 160;

const NOMBRE_DE_LISTA: Record<TipoNotaRevision, string> = { promesa: 'Prometí cambiar', proximo: 'Para el próximo clip' };
export const nombreDeLista = (t: TipoNotaRevision): string => NOMBRE_DE_LISTA[t];

function reciente(iso: string | undefined, hoy: string): boolean {
  if (!iso) return false;
  const dias = diasEntreFechas(iso.slice(0, 10), hoy);
  return Number.isFinite(dias) && dias <= DIAS_A_LA_VISTA;
}

function ordenar(notas: NotaRevision[]): NotaRevision[] {
  return [...notas].sort((a, b) => {
    if ((a.estado === 'abierta') !== (b.estado === 'abierta')) return a.estado === 'abierta' ? -1 : 1;
    return b.fecha.localeCompare(a.fecha) || b.createdAt.localeCompare(a.createdAt);
  });
}

export interface ColumnasDeNotas {
  pedi: TaskItem[];
  promesas: NotaRevision[];
  proximo: NotaRevision[];
  /** Cuántas cosas siguen abiertas entre las tres. */
  abiertas: number;
}

export function columnasDeNotas(notas: readonly NotaRevision[], tareas: readonly TaskItem[], hoy: string): ColumnasDeNotas {
  const visibles = notas.filter(n => n.estado === 'abierta' || (n.estado === 'hecha' && reciente(n.cerradaEn, hoy)));
  const { pendientes, hechas } = tareasPedidas(tareas, hoy);
  const promesas = ordenar(visibles.filter(n => n.tipo === 'promesa'));
  const proximo = ordenar(visibles.filter(n => n.tipo === 'proximo'));
  return {
    pedi: [...pendientes, ...hechas.filter(t => reciente(t.doneAt, hoy))],
    promesas, proximo,
    abiertas: pendientes.length + [...promesas, ...proximo].filter(n => n.estado === 'abierta').length,
  };
}

const diaCorto = (fecha: string): string =>
  new Date(`${fecha.slice(0, 10)}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');

const minuto = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** «Clip 5 dic · 7:40» / «Telegram 6 dic» / «A mano 8 dic», con su icono. */
export function origenDeNota(
  n: { origen?: 'clips' | 'asistente' | 'coach'; fecha: string; clip?: { t: number } },
): { icono: string; texto: string } {
  const dia = diaCorto(n.fecha);
  if (n.clip) return { icono: 'videocam', texto: `Clip ${dia} · ${minuto(n.clip.t)}` };
  if (n.origen === 'clips') return { icono: 'videocam', texto: `Clip ${dia}` };
  if (n.origen === 'asistente') return { icono: 'send', texto: `Telegram ${dia}` };
  return { icono: 'edit', texto: `A mano ${dia}` };
}

/** Lo mismo para una tarea del atleta, que guarda la fecha en otros campos. */
export const origenDeTarea = (t: TaskItem): { icono: string; texto: string } =>
  origenDeNota({ origen: t.origen, fecha: t.fechaRevision ?? t.createdAt.slice(0, 10), clip: t.clip });

/** El estado de una tarea visto por Dani: «Lleva 1 de 3», «Sin hacer», «Hecha el 3 dic». */
export function estadoDeTarea(t: TaskItem): { texto: string; hecha: boolean } {
  if (t.status === 'done') return { texto: t.doneAt ? `Hecha el ${diaCorto(t.doneAt)}` : 'Hecha', hecha: true };
  if (t.veces && t.veces > 1) return { texto: `Lleva ${t.vecesHechas ?? 0} de ${t.veces}`, hecha: false };
  return { texto: 'Sin hacer', hecha: false };
}

export const cerradaEl = (n: NotaRevision): string => (n.cerradaEn ? `Hecho el ${diaCorto(n.cerradaEn)}` : 'Hecho');

/** Deja el texto en una línea limpia. Devuelve el motivo si no vale. */
export function limpiarTextoDeNota(bruto: unknown): { texto: string } | { error: string } {
  const texto = typeof bruto === 'string' ? bruto.replace(/\s+/g, ' ').trim() : '';
  if (!texto) return { error: 'Falta el texto de la nota.' };
  if (texto.length > MAX_TEXTO_NOTA) return { error: `La nota pasa de ${MAX_TEXTO_NOTA} caracteres: una cosa por nota.` };
  return { texto };
}

/** Qué se escribe al tocar el círculo de una nota. */
export function alMarcarNota(n: NotaRevision, ahoraIso: string): Pick<NotaRevision, 'estado'> & Partial<Pick<NotaRevision, 'cerradaEn'>> {
  return n.estado === 'hecha' ? { estado: 'abierta' } : { estado: 'hecha', cerradaEn: ahoraIso };
}
