import { db, collection, doc, getDoc, getDocs, setDoc, updateDoc, query, where } from '../firebase';
import type { AsuntoSoloTu, PreparacionRevision } from '../types';
import { forceLocalOnly, setLocalBypassMode, stripUndefined, esFalloDePermisos } from './core';

// ─── PREPARACIÓN DE LA REVISIÓN (29-12-2026) ────────────────────────────────
// Un documento por cliente y ciclo con lo que antes solo existía en el chat
// de quien prepara la revisión: veredicto, lo que pide, lo que no cuadra, lo
// que solo decide Dani, el resumen de WhatsApp y el último clip. Solo coach
// (regla `isCoach()`).
//
// No tiene espejo en localStorage: es una ayuda, no un dato del atleta. Si no
// se puede leer, la ficha enseña lo de siempre y dice «sin preparar».

const COLECCION = 'preparacionesRevision';

export const idDePreparacion = (email: string, ciclo: string): string => `${email.toLowerCase()}_${ciclo}`;

/** Las preparaciones de todos los clientes desde `desde` (un ciclo, YYYY-MM-DD).
 *  Una sola lectura sirve a la lista de la semana y a la ficha. */
export async function getPreparacionesDesde(desde: string): Promise<PreparacionRevision[]> {
  if (forceLocalOnly) return [];
  try {
    const snap = await getDocs(query(collection(db, COLECCION), where('ciclo', '>=', desde)));
    return snap.docs.map(d => ({ ...(d.data() as Omit<PreparacionRevision, 'id'>), id: d.id }));
  } catch (err) {
    console.warn('getPreparacionesDesde Firestore failed:', err);
    // Un fallo de permisos aquí es la regla sin desplegar, no la sesión rota:
    // no se avisa como si lo fuera.
    if (!esFalloDePermisos(err)) setLocalBypassMode(true, err);
    return [];
  }
}

/** Una preparación por su id (`idDePreparacion`), o null si no existe. La usan
 *  las tools, que la leen antes de guardar para no perder lo que ya había. */
export async function getPreparacionRevision(id: string): Promise<PreparacionRevision | null> {
  if (forceLocalOnly) return null;
  const snap = await getDoc(doc(db, COLECCION, id));
  return snap.exists() ? { ...(snap.data() as Omit<PreparacionRevision, 'id'>), id: snap.id } : null;
}

/** Escribe la preparación ENTERA (no mezcla): quien llama trae ya lo que había. */
export async function savePreparacionRevision(prep: PreparacionRevision): Promise<PreparacionRevision> {
  const { id, ...datos } = prep;
  await setDoc(doc(db, COLECCION, id), stripUndefined(datos));
  return prep;
}

/** «Ya los he visto»: los vídeos y audios de su chat. */
export async function marcarWhatsappVisto(id: string, ahoraIso: string): Promise<void> {
  await updateDoc(doc(db, COLECCION, id), { 'whatsapp.vistosEn': ahoraIso });
}

/** La lista de «solo lo decides tú» con sus marcas de hecho. */
export async function guardarSoloTu(id: string, soloTu: AsuntoSoloTu[]): Promise<void> {
  await updateDoc(doc(db, COLECCION, id), stripUndefined({ soloTu }));
}
