import type { UserProfile } from '../types';

/** Cómo se le llama a alguien: su mote si dio uno en el alta, si no su nombre
 *  de pila, y si no la primera palabra del nombre completo. `displayName` es
 *  nombre y apellidos (lo que ve el coach en las listas y en el CRM): para
 *  saludar o escribirle se usa esto. */
export function nombreDeTrato(
  p: Pick<UserProfile, 'displayName' | 'nombrePila' | 'apodo'> | null | undefined,
): string {
  if (!p) return '';
  return p.apodo?.trim() || p.nombrePila?.trim() || (p.displayName || '').trim().split(/\s+/)[0] || '';
}

/** Solo las cifras: «612 34-56 78» → «612345678». */
export function soloCifras(numero: string): string {
  return numero.replace(/\D/g, '');
}

/** Un teléfono que se puede marcar: entre 6 y 15 cifras (E.164 sin prefijo). */
export function telefonoValido(numero: string): boolean {
  const n = soloCifras(numero);
  return n.length >= 6 && n.length <= 15;
}
