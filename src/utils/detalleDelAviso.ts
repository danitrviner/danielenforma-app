import type { AppNotification } from '../types.js';

/* Lo que un aviso deja LEER desde la campana (23-12-2026).

   Hasta hoy la campana enseñaba el título y UNA línea cortada: el atleta veía
   «Dani te ha corregido Press banca» y tenía que irse al entreno, abrir la
   sesión y buscar el ejercicio para saber qué. Ahora el aviso trae `detalle`
   (una corrección o una tarea por línea) y la campana lo enseña entero.

   Los avisos que ya estaban mandados no traen `detalle`: de esos se saca lo que
   haya en `body`, que iba unido con « · » (y cortado a 120 si era largo). */

type Aviso = Pick<AppNotification, 'type' | 'body' | 'detalle'>;

export function lineasDelAviso(n: Aviso): string[] {
  const propias = (Array.isArray(n.detalle) ? n.detalle : [])
    .map(l => (typeof l === 'string' ? l.replace(/\s+/g, ' ').trim() : ''))
    .filter(Boolean);
  if (propias.length > 0) return propias;
  if (n.type !== 'tarea_revision') return [];
  return (n.body ?? '').split(' · ').map(l => l.trim()).filter(Boolean);
}

/** El botón que lleva a donde vive lo que cuenta el aviso. */
export function accionDelAviso(link: string | undefined): string | null {
  if (!link) return null;
  if (link === 'training') return 'Ir al entreno';
  if (link === 'home') return 'Ver en Inicio';
  return 'Abrir';
}
