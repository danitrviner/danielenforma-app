import { db, collection, doc, getDocs, addDoc, updateDoc, query, where } from '../firebase';
import { NotaRevision } from '../types';
import { forceLocalOnly, setLocalBypassMode, stripUndefined, esFalloDePermisos } from './core';
import { escribirLocal } from '../utils/almacenLocal';

// ─── NOTAS DE REVISIÓN (15-12-2026) ─────────────────────────────────────────
// Lo que Dani se apunta de una revisión: «prometí cambiar» y «para el próximo
// clip». Solo coach: el atleta no las lee nunca (regla `isCoach()`). «Le pedí»
// no está aquí: son las `tasks` del atleta.

const LOCAL_KEY = 'enforma_notas_revision_v1';

function locales(): NotaRevision[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]') as NotaRevision[]; } catch { return []; }
}
function guardarLocales(lista: NotaRevision[]): void {
  escribirLocal(LOCAL_KEY, JSON.stringify(lista));
}

export async function getNotasRevision(athleteId: string): Promise<NotaRevision[]> {
  if (forceLocalOnly) return locales().filter(n => n.athleteId === athleteId);
  try {
    const snap = await getDocs(query(collection(db, 'notasRevision'), where('athleteId', '==', athleteId)));
    const lista = snap.docs.map(d => ({ id: d.id, ...d.data() } as NotaRevision));
    guardarLocales([...locales().filter(n => n.athleteId !== athleteId), ...lista]);
    return lista;
  } catch (err) {
    console.warn('getNotasRevision Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return locales().filter(n => n.athleteId === athleteId);
  }
}

export async function createNotaRevision(data: Omit<NotaRevision, 'id'>): Promise<NotaRevision> {
  const enLocal = (): NotaRevision => {
    const nota: NotaRevision = { ...data, id: `local_nota_${Date.now()}` };
    guardarLocales([...locales(), nota]);
    return nota;
  };
  if (forceLocalOnly) return enLocal();
  try {
    const ref = await addDoc(collection(db, 'notasRevision'), stripUndefined(data));
    const nota: NotaRevision = { ...data, id: ref.id };
    guardarLocales([...locales(), nota]);
    return nota;
  } catch (err) {
    console.warn('createNotaRevision Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    return enLocal();
  }
}

export async function updateNotaRevision(id: string, cambios: Partial<Omit<NotaRevision, 'id' | 'athleteId'>>): Promise<void> {
  const enLocal = () => guardarLocales(locales().map(n => (n.id === id ? { ...n, ...cambios } : n)));
  if (forceLocalOnly || id.startsWith('local_')) { enLocal(); return; }
  try {
    await updateDoc(doc(db, 'notasRevision', id), stripUndefined(cambios));
    enLocal();
  } catch (err) {
    console.warn('updateNotaRevision Firestore failed:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    enLocal();
  }
}
