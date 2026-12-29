import type { AppNotification, ClaveTecnica, ExercisePersonalNote } from '../types.js';
import { COACH_NOMBRE } from './coach.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Resumen técnico por ejercicio (15-12-2026)

   Las correcciones que Dani le hace a UN atleta en UN ejercicio («lleva el
   codo hacia la cadera al bajar»), una por línea. Viven en `exerciseNotes`
   (una por ejercicio y atleta), que ya existía sin editor: el atleta las ve
   bajo la cabecera del ejercicio, tres y «ver todas».

   Una revisión nueva del mismo ejercicio SUSTITUYE a la anterior. Se sigue
   escribiendo `observation` (las claves unidas) para los binarios instalados,
   que no conocen `claves`.
   ═══════════════════════════════════════════════════════════════════════════ */

export const MAX_CLAVE = 90;
export const MAX_CLAVES = 12;
/** Cuántas se ven sin tocar «ver todas» (decisión de Dani, 14-12-2026). */
export const CLAVES_A_LA_VISTA = 3;

export const idDeNotaDeEjercicio = (exerciseId: string, email: string): string => `${exerciseId}_${email}`;

const NOMBRA_AL_ASISTENTE = /\b(IA|inteligencia artificial|asistente)\b/i;

/** Una clave lista para guardar, o el motivo por el que no vale. */
export function limpiarClave(bruta: unknown): { texto: string } | { error: string } {
  const texto = typeof bruta === 'string' ? bruta.replace(/\s+/g, ' ').trim() : '';
  if (!texto) return { error: 'está vacía' };
  if (texto.length > MAX_CLAVE) return { error: `pasa de ${MAX_CLAVE} caracteres: una corrección por línea` };
  if (NOMBRA_AL_ASISTENTE.test(texto)) return { error: 'no puede mencionar al asistente ni a la IA: lo firma Dani' };
  return { texto };
}

/** El documento de `exerciseNotes` con estas claves. */
export function notaConClaves(
  exerciseId: string, email: string, claves: readonly string[], fechaRevision: string, ahora: string,
  clip?: ExercisePersonalNote['clip'],
): Omit<ExercisePersonalNote, 'id'> {
  return {
    exerciseId, athleteId: email,
    observation: claves.join(' · '),
    claves: claves.map((texto, i): ClaveTecnica => ({ id: `c${i + 1}`, texto, fecha: fechaRevision })),
    fechaRevision, updatedAt: ahora,
    ...(clip && claves.length ? { clip } : {}),
  };
}

/** El tramo del vídeo de la revisión donde Dani explica las correcciones. */
export interface TramoDeClip { videoId: string; start: number; end: number }

export interface ResumenTecnico {
  claves: ClaveTecnica[];
  /** «Revisión del 5 dic». */
  etiqueta?: string;
  clip?: TramoDeClip;
}

/** Donde vive Clips. Se puede cambiar con VITE_CLIPS_URL sin tocar código. */
const CLIPS_URL_POR_DEFECTO = 'https://clips-three-smoky.vercel.app';
const ES_ID_DE_VIDEO = /^[A-Za-z0-9_-]{4,64}$/;

/** Un tramo que se puede enseñar: id limpio (va en una URL) y final después del principio. */
export function tramoValido(clip: unknown): TramoDeClip | null {
  const c = clip as Partial<TramoDeClip> | null | undefined;
  if (!c || typeof c.videoId !== 'string' || !ES_ID_DE_VIDEO.test(c.videoId)) return null;
  const start = Number(c.start), end = Number(c.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return null;
  return { videoId: c.videoId, start: Math.floor(start), end: Math.ceil(end) };
}

/** El reproductor de Clips en ese tramo. `end` lo respeta Clips cuando lo tenga; hoy solo `t`. */
export function urlDelTramo(clip: TramoDeClip, base: string = CLIPS_URL_POR_DEFECTO): string {
  return `${base.replace(/\/+$/, '')}/embed/${clip.videoId}?t=${clip.start}&end=${clip.end}`;
}

/** El vídeo entero, desde el principio («Tu último vídeo», en Revisiones). */
export function urlDelClip(videoId: string, base: string = CLIPS_URL_POR_DEFECTO): string | null {
  return ES_ID_DE_VIDEO.test(videoId) ? `${base.replace(/\/+$/, '')}/embed/${videoId}` : null;
}

const minuto = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** «48 s», «1 min», «1 min 20 s». */
export function duracionDelTramo(clip: TramoDeClip): string {
  const total = clip.end - clip.start;
  const m = Math.floor(total / 60), s = total % 60;
  return m === 0 ? `${s} s` : s === 0 ? `${m} min` : `${m} min ${s} s`;
}

/** «9:30 – 10:18». */
export const rangoDelTramo = (clip: TramoDeClip): string => `${minuto(clip.start)} – ${minuto(clip.end)}`;

export function resumenDeNota(nota: Pick<ExercisePersonalNote, 'claves' | 'fechaRevision' | 'clip'> | undefined): ResumenTecnico | null {
  const claves = (nota?.claves ?? []).filter(c => c?.texto?.trim());
  if (claves.length === 0) return null;
  const fecha = nota?.fechaRevision;
  const dia = fecha && /^\d{4}-\d{2}-\d{2}/.test(fecha)
    ? new Date(`${fecha.slice(0, 10)}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
    : '';
  const clip = tramoValido(nota?.clip);
  return { claves, ...(dia ? { etiqueta: `Revisión del ${dia}` } : {}), ...(clip ? { clip } : {}) };
}

/** Aviso al atleta cuando Dani le deja correcciones nuevas. Quitar el resumen no avisa. */
export function avisoDeResumenTecnico(
  email: string, ejercicio: string, claves: readonly string[], clave: string, ahora: string,
): { clave: string; aviso: Omit<AppNotification, 'id'> } | null {
  if (!email || claves.length === 0) return null;
  const cuerpo = claves.join(' · ');
  return {
    clave,
    aviso: {
      recipientEmail: email, type: 'tarea_revision',
      title: `${COACH_NOMBRE} te ha corregido ${ejercicio}`.slice(0, 80),
      body: cuerpo.length <= 120 ? cuerpo : `${cuerpo.slice(0, 119).trimEnd()}…`,
      link: 'training', createdAt: ahora, read: false,
      // Enteras y una por línea: en la campana se leen sin abrir el entreno.
      detalle: [...claves],
    },
  };
}
