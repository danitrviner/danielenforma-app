import { auth, db, doc, getDoc, setDoc, updateDoc } from '../firebase';
import { OnboardingData, OnboardingTemplate } from '../types';
import type { CaprichoDelAtleta } from '../utils/caprichos';
import {
  forceLocalOnly, setLocalBypassMode, stripUndefined, esFalloDePermisos,
  conTimeout, EscrituraEncolada,
} from './core';
import { escribirLocal } from '../utils/almacenLocal';

// ─── ONBOARDING ───────────────────────────────────────────────────────────────

const ONBOARDING_LS = 'enforma_onboarding_v1';

function getLocalOnboardingAll(): OnboardingData[] {
  try { return JSON.parse(localStorage.getItem(ONBOARDING_LS) ?? '[]'); } catch { return []; }
}
function setLocalOnboardingAll(data: OnboardingData[]) {
  escribirLocal(ONBOARDING_LS, JSON.stringify(data));
}

/* ── Alta que se quedó en el móvil (21-12, caso Ian) ─────────────────────────
   Si `getDoc` dice que el documento no existe, tampoco está en la cola de
   escrituras de este dispositivo: con la persistencia de Firestore, una
   escritura pendiente se ve en las lecturas locales. Así que la subida del alta
   no está «en camino»: se perdió (caché de IndexedDB borrada, rechazo después
   del plazo de `conTimeout`…). Antes nadie la reintentaba nunca: el móvil daba
   el alta por hecha y el coach y el asistente se quedaban sin ficha y sin
   consentimiento para siempre. Ahora la sube la propia sesión del atleta.

   Solo el dueño del alta. El coach también guarda copias locales de las fichas
   de sus atletas (las cachea `getOnboarding`), y una copia vieja suya no debe
   resucitar nada en nombre de otro. `setDoc` y no `merge`: el documento no
   existe, y si apareciera entre medias, mejor que gane el alta completa del
   propio atleta que media ficha. Sin `await`: no debe frenar el arranque, y si
   vuelve a fallar se reintenta en la próxima lectura. */
const resubidasEnCurso = new Set<string>();

function resubirAltaPerdida(local: OnboardingData): void {
  const email = local.athleteId;
  if (!email || auth.currentUser?.email?.toLowerCase() !== email.toLowerCase()) return;
  if (resubidasEnCurso.has(email)) return;
  resubidasEnCurso.add(email);
  setDoc(doc(db, 'onboarding', email), stripUndefined(local))
    .then(() => console.info('Alta que faltaba en el servidor, subida desde este dispositivo:', email))
    .catch(err => console.warn('No se pudo subir el alta guardada en este dispositivo:', err))
    .finally(() => resubidasEnCurso.delete(email));
}

export async function getOnboarding(email: string): Promise<OnboardingData | null> {
  const localAll = getLocalOnboardingAll();
  const local = localAll.find(o => o.athleteId === email) ?? null;
  if (forceLocalOnly) return local;
  try {
    const snap = await getDoc(doc(db, 'onboarding', email));
    // Que Firestore no tenga el documento NO significa que el alta no se haya
    // hecho: `saveOnboarding` escribe la copia local ANTES de intentar la
    // nube, y si la escritura se encoló (sin red, `EscrituraEncolada`) el alta
    // está completa a todos los efectos pero el documento aún no ha subido.
    // Devolver `null` aquí es lo que mandaba al atleta a rellenar el
    // cuestionario entero por segunda vez.
    if (!snap.exists()) {
      if (!local?.completedAt) return null;
      resubirAltaPerdida(local);
      return local;
    }
    const data = snap.data() as OnboardingData;
    setLocalOnboardingAll([...localAll.filter(o => o.athleteId !== email), data]);
    return data;
  } catch (err) {
    console.warn('getOnboarding Firestore failed, using local:', err);
    return local;
  }
}

export async function updateOnboardingFoods(
  email: string,
  likedFoods: string[],
  dislikedFoods: string[],
): Promise<void> {
  const all = getLocalOnboardingAll();
  const existing = all.find(o => o.athleteId === email);
  if (existing) {
    setLocalOnboardingAll([
      ...all.filter(o => o.athleteId !== email),
      { ...existing, likedFoods, dislikedFoods },
    ]);
  }
  if (forceLocalOnly) return;
  try {
    await updateDoc(doc(db, 'onboarding', email), { likedFoods, dislikedFoods });
  } catch (err) {
    console.warn('updateOnboardingFoods Firestore failed:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
  }
}

/** Los caprichos del atleta (`utils/caprichos.ts`). Mismo patrón que
 *  `updateOnboardingFoods`: copia local primero, luego `updateDoc` parcial. */
export async function updateOnboardingCaprichos(email: string, caprichos: CaprichoDelAtleta[]): Promise<void> {
  const all = getLocalOnboardingAll();
  const existing = all.find(o => o.athleteId === email);
  if (existing) setLocalOnboardingAll([...all.filter(o => o.athleteId !== email), { ...existing, caprichos }]);
  if (forceLocalOnly) return;
  try {
    await updateDoc(doc(db, 'onboarding', email), { caprichos: stripUndefined(caprichos) });
  } catch (err) {
    console.warn('updateOnboardingCaprichos Firestore failed:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
  }
}

export async function saveOnboarding(data: OnboardingData): Promise<void> {
  const others = getLocalOnboardingAll().filter(o => o.athleteId !== data.athleteId);
  setLocalOnboardingAll([...others, data]); // backup always saved locally
  if (forceLocalOnly) {
    throw new Error('Sin conexión con Firestore. Recarga la página e inténtalo de nuevo.');
  }
  // El error de Firestore sube tal cual, con su `code`: es lo que permite a la
  // pantalla decir la verdad (permisos, sesión caducada, red) en vez del
  // «revisa tu conexión» genérico de antes. Ver utils/erroresFirestore.
  try {
    await conTimeout('Guardar tu ficha', setDoc(doc(db, 'onboarding', data.athleteId), stripUndefined(data)));
  } catch (err) {
    // 05-2. Sin red esto no resolvía nunca y el alta se quedaba en «Guardando»
    // para siempre, en el último paso de los seis. La copia local ya está
    // escrita arriba y la mutación está encolada en IndexedDB con la misma
    // clave (el email), así que el alta está completa a todos los efectos:
    // se deja pasar en vez de mandar al atleta a repetirla.
    if (err instanceof EscrituraEncolada) {
      console.info('saveOnboarding encolada, sube al recuperar conexión:', data.athleteId);
      return;
    }
    throw err;
  }
}

export async function updateOnboarding(data: OnboardingData): Promise<void> {
  const all = getLocalOnboardingAll();
  const existing = all.find(o => o.athleteId === data.athleteId);
  setLocalOnboardingAll([
    ...all.filter(o => o.athleteId !== data.athleteId),
    existing ? { ...existing, ...data } : data,
  ]); // backup always saved locally
  if (forceLocalOnly) {
    throw new Error('Sin conexión con Firestore. Recarga la página e inténtalo de nuevo.');
  }
  await updateDoc(doc(db, 'onboarding', data.athleteId), stripUndefined(data) as unknown as Record<string, unknown>);
}

// ── Onboarding template (per coach, keyed by coach email) ────────────────────

const OBT_LS = 'onboardingTemplates_local';

function getLocalOBT(coachEmail: string): OnboardingTemplate | null {
  try {
    const all = JSON.parse(localStorage.getItem(OBT_LS) || '{}') as Record<string, OnboardingTemplate>;
    return all[coachEmail] ?? null;
  } catch { return null; }
}

function setLocalOBT(coachEmail: string, tpl: OnboardingTemplate) {
  try {
    const all = JSON.parse(localStorage.getItem(OBT_LS) || '{}') as Record<string, OnboardingTemplate>;
    all[coachEmail] = tpl;
    escribirLocal(OBT_LS, JSON.stringify(all));
  } catch { /* ignore */ }
}

export async function getOnboardingTemplate(coachEmail: string): Promise<OnboardingTemplate | null> {
  const local = getLocalOBT(coachEmail);
  if (forceLocalOnly) return local;
  try {
    const snap = await getDoc(doc(db, 'onboardingTemplates', coachEmail));
    if (!snap.exists()) return null;
    const tpl = snap.data() as OnboardingTemplate;
    setLocalOBT(coachEmail, tpl);
    return tpl;
  } catch (err) {
    console.warn('getOnboardingTemplate Firestore failed, using local:', err);
    return local;
  }
}

export async function saveOnboardingTemplate(coachEmail: string, tpl: OnboardingTemplate): Promise<void> {
  setLocalOBT(coachEmail, tpl);
  if (forceLocalOnly) return;
  try {
    await setDoc(doc(db, 'onboardingTemplates', coachEmail), stripUndefined(tpl));
  } catch (err) {
    console.warn('saveOnboardingTemplate Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
  }
}


/* ── Consentimiento de IA sobre un alta que YA existe ────────────────────────
   El muro legal (`legal/AceptacionLegalGate`) se enseña antes del alta, así que
   para un atleta nuevo el documento de onboarding todavía no existe: su
   consentimiento se lo lleva el propio wizard, que lo escribe junto al resto de
   la ficha (`AthleteOnboardingWizard`, campo `consentimientoIA`).

   Esta función es para el otro caso: el atleta que ya está dentro, con su alta
   hecha hace meses, que acaba de contestar en el muro o de tocar el interruptor
   de Perfil → Ajustes. Se mira antes si el documento existe a propósito: crear
   uno a medias aquí lo dejaría sin `completedAt` y sin `dietType`, y el gate de
   App.tsx lo leería como «alta a medio hacer». */
export async function fusionarConsentimientoIA(
  email: string,
  consentimiento: { aceptado: boolean; fecha: string; version: number },
): Promise<void> {
  const all = getLocalOnboardingAll();
  const existingLocal = all.find(o => o.athleteId === email);
  if (existingLocal) {
    setLocalOnboardingAll([
      ...all.filter(o => o.athleteId !== email),
      { ...existingLocal, consentimientoIA: consentimiento },
    ]);
  }
  if (forceLocalOnly) return;
  const snap = await getDoc(doc(db, 'onboarding', email));
  if (!snap.exists()) return;
  await updateDoc(doc(db, 'onboarding', email), { consentimientoIA: consentimiento });
}
