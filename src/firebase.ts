import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  getDoc,
  setDoc as _setDoc,
  getDocs as _getDocs,
  getDocsFromCache,
  addDoc as _addDoc,
  updateDoc as _updateDoc,
  deleteDoc as _deleteDoc,
  deleteField,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  writeBatch as _writeBatch,
  runTransaction as _runTransaction,
  waitForPendingWrites,
  onSnapshot,
  arrayUnion,
  // 03-5. Cerrar sesión tiene que poder vaciar la caché persistente: ahí viven
  // peso, perímetros, cuestionarios, dietas y notas del coach del usuario que
  // se va. Ver utils/cierreDeSesion.ts.
  terminate,
  clearIndexedDbPersistence
} from 'firebase/firestore';
import type { Query, QuerySnapshot, DocumentData, WriteBatch } from 'firebase/firestore';
// Un solo camino de acceso: correo y contraseña. Se han retirado
// GoogleAuthProvider / signInWithPopup / signInWithRedirect / getRedirectResult
// (B-3 guideline 4.8 y B-4 popup imposible en WKWebView) y el trío del enlace
// mágico sendSignInLinkToEmail / isSignInWithEmailLink / signInWithEmailLink
// (B-5 sin Universal Links, B-9 ajuste de consola nunca activado). Las cuentas
// las crea el coach desde api/create-athlete.ts y el atleta elige su contraseña
// desde el correo que manda Firebase, así que createUserWithEmailAndPassword
// tampoco pinta nada aquí: no hay autorregistro.
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  signOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  // Reautenticación para el borrado de cuenta: una acción irreversible no puede
  // depender solo de que el móvil esté desbloqueado.
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'firebase/auth';
import { Capacitor } from '@capacitor/core';

import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const FIRESTORE_DB_ID = 'ai-studio-b38fc63b-000e-4d2c-b774-20351883e870';
// Caché local persistente con soporte multi-pestaña: da lecturas instantáneas
// desde caché y, sobre todo, encola las escrituras offline y las reenvía sola
// al recuperar conexión — antes un error transitorio de Firestore hacía que
// toda la sesión cayera a un fallback de localStorage sin resincronización
// (lo que el atleta registrara offline no le llegaba nunca al coach). El
// try/catch cubre el caso de HMR en dev, donde este módulo puede reevaluarse
// dos veces para la misma app+base y `initializeFirestore` lanza si ya se
// llamó antes — en ese caso basta con recuperar la instancia ya creada.
// experimentalAutoDetectLongPolling: el transporte por defecto de Firestore
// (WebChannel, streaming) es conocido por colgarse en silencio dentro de un
// WKWebView — no lanza error, no rechaza, simplemente nunca resuelve. Esta
// opción prueba el streaming normal y cae a long-polling solo si hace falta,
// sin coste apreciable en la web de escritorio, donde sí funciona.
// (Se añadió persiguiendo el «se queda cargando» del simulador. NO era la
//  causa de aquello —lo era la persistencia de Auth, ver más abajo— pero es
//  un endurecimiento correcto por sí mismo para el WebView, así que se queda.)
let db;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    experimentalAutoDetectLongPolling: true,
  }, FIRESTORE_DB_ID);
} catch {
  db = getFirestore(app, FIRESTORE_DB_ID);
}
// `getAuth()` resuelve la persistencia probando localStorage primero. Dentro
// del WKWebView de Capacitor el origen es `capacitor://localhost`, un esquema
// propio con el almacenamiento particionado, y ahí esa resolución se queda
// colgada: `signInWithEmailAndPassword` no resuelve NI rechaza nunca, así que
// el botón se queda en «Entrando…» para siempre y ningún `catch` se entera.
// En nativo hay que inicializar el auth a mano fijando IndexedDB como única
// persistencia — es lo que documentan tanto Firebase como Capacitor para este
// caso. En web se deja `getAuth()`, que allí funciona y respeta el
// comportamiento multi-pestaña de siempre.
const auth = Capacitor.isNativePlatform()
  ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
  : getAuth(app);
// Safari en iOS suspende la pestaña en segundo plano y le cierra la conexión
// de IndexedDB para ahorrar memoria; el token de Auth puede caducar mientras
// tanto. Sin esto, al volver, la primera escritura salía con el token viejo y
// Firestore la rechazaba con "Missing or insufficient permissions" — un
// fallo transitorio (dos atletas, un evento cada uno, siempre Safari/iOS en
// /training) que parecía una regla mal escrita y no lo era. Forzar el
// refresco al recuperar visibilidad evita esa ventana.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && auth.currentUser) {
      auth.currentUser.getIdToken(true).catch(() => {});
    }
  });
}

// Storage NO se inicializa aquí a propósito: su SDK se carga bajo demanda
// desde src/almacenamiento.ts, que es el único sitio de la app que lo toca.
// Ver el comentario de cabecera de ese fichero.

// App Check (reCAPTCHA ENTERPRISE): corta el uso de la API key fuera de esta
// app una vez se active "Enforce" en la consola Firebase para
// Firestore/Storage. Sin VITE_RECAPTCHA_SITE_KEY configurada (dev local)
// simplemente no se inicializa — no rompe nada mientras tanto.
//
// Enterprise, no v3, y la diferencia no se ve en la clave: las dos empiezan
// por 6L y son indistinguibles a ojo. La app registrada en App Check
// (27-08-2026) es Enterprise, así que el proveedor tiene que ser
// ReCaptchaEnterpriseProvider. Con el de v3 el navegador conseguía el token de
// reCAPTCHA sin problema y era Firebase quien lo rechazaba al canjearlo, con
// un 400 "App not registered" que parecía un fallo de registro y no de
// proveedor. Si algún día se cambia la clave, hay que mirar en qué apartado de
// App Check está registrada antes de tocar esto.
// El SDK de App Check se carga con `import()` en vez de estáticamente: son
// ~20 KB que hoy viajan en el arranque de TODOS (coach y atleta) para no
// ejecutarse nunca, porque sin site key este bloque no entra.
//
// Cargarlo tarde tiene un peligro que no se ve hasta que se activa: App Check
// tiene que estar inicializado ANTES de la primera lectura de Firestore, o esa
// lectura sale sin token y, con "Enforce" activado, la rechaza el servidor. Por
// eso no basta con lanzarlo y olvidarse — se exporta esta promesa y `authReady`
// (src/db/core.ts) la espera antes de dejar pasar nada a Firestore.
//
// ESTADO 27-08-2026: la variable NO está puesta en producción, a propósito.
// App Check solo protege cuando se activa "Enforce", y eso no se puede hacer
// hasta que la app nativa tenga sus propios proveedores (App Attest / Play
// Integrity): reCAPTCHA no funciona dentro del WebView de Capacitor, así que
// aplicarlo hoy dejaría sin datos a la app instalada. Mientras tanto cargar
// reCAPTCHA costaba 330 KB por visita a cambio de cero protección. El registro
// en la consola de Firebase (Enterprise) sigue hecho: para volver a activarlo
// basta con devolver VITE_RECAPTCHA_SITE_KEY a las variables de Vercel.
//
// Sin site key resuelve al instante y no cuesta nada. Es el caso de hoy.
export const appCheckListo: Promise<void> = (async () => {
  const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined;
  if (!siteKey) return;
  try {
    const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import('firebase/app-check');
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    // Que no se pueda cargar App Check no debe dejar la app sin arrancar: sin
    // "Enforce" todo sigue funcionando, y con "Enforce" el error real lo dará
    // la primera lectura, que es donde se entiende.
    console.warn('App Check no se pudo inicializar:', err);
  }
})();

// Analytics: hoy no está activado (measurementId vacío en
// firebase-applet-config.json, Analytics nunca se habilitó para este
// proyecto en la consola). En cuanto se active ahí y se rellene el
// measurementId, esto empieza a mandar eventos solo; hasta entonces no hace
// nada. `isSupported()` evita el intento en entornos sin IndexedDB/cookies
// (por ejemplo, algunos navegadores en modo incógnito).
// Igual que App Check: el SDK se carga solo si de verdad se va a usar. Hoy
// `measurementId` está vacío, así que estos ~23 KB salían en cada arranque
// para nada. Analytics no es crítico para nada del funcionamiento, así que
// aquí sí basta con lanzarlo y olvidarse.
//
// OJO si algún día se rellena `measurementId`: Analytics escribe
// identificadores en el dispositivo y esta app tiene usuarios en España, así
// que activarlo sin pedir consentimiento antes es un problema de RGPD. Existe
// ya un patrón de consentimiento en la app para la IA
// (SolicitudConsentimientoIA.tsx) que se puede reutilizar.
if (firebaseConfig.measurementId) {
  import('firebase/analytics')
    .then(async ({ getAnalytics, isSupported }) => { if (await isSupported()) getAnalytics(app); })
    .catch(() => {});
}

// ── Contador de lecturas (Fase 8, plan de optimización) ────────────────────
// Sin esto, una regresión de cuota como la del 22-08 (ver
// db/catalogoVersionado.ts) se descubre otra vez cuando la app ya se ha
// caído a modo local. App.tsx vuelca `resumenLecturas()` a consola (dev) o
// como miga de pan de Sentry (prod) en cada cambio de pantalla, y llama a
// `reiniciarContadorLecturas()` — así el resumen es "lo que ha costado ESTA
// pantalla", no un total acumulado desde el arranque.
//
// Solo cuenta `getDocs` (consulta de colección): es la que paga por
// documento y la que causó el incidente. `getDoc` (1 documento) y
// `getDocsFromCache` (0 lecturas) no aportan nada a la alarma de cuota.
interface ContadorColeccion { coleccion: string; documentos: number; llamadas: number }
const contadoresLectura = new Map<string, ContadorColeccion>();

function registrarLectura(coleccion: string, documentos: number): void {
  const actual = contadoresLectura.get(coleccion) ?? { coleccion, documentos: 0, llamadas: 0 };
  actual.documentos += documentos;
  actual.llamadas += 1;
  contadoresLectura.set(coleccion, actual);
}

export function resumenLecturas(): ContadorColeccion[] {
  return Array.from(contadoresLectura.values()).sort((a, b) => b.documentos - a.documentos);
}

export function reiniciarContadorLecturas(): void {
  contadoresLectura.clear();
}

// Envuelve `getDocs` para contar sin tocar ninguno de los puntos de llamada
// de `db/*.ts` — todos lo importan de aquí, no directo de 'firebase/firestore'.
// El nombre de la colección sale de `snap.docs[0]` (API pública y estable,
// `DocumentReference.parent.path`); con 0 resultados no hay de dónde sacarlo,
// así que se cuenta como 'desconocida' — el propio 0 ya dice que esa consulta
// no ha costado nada de verdad.
async function getDocs<T = DocumentData>(q: Query<T>): Promise<QuerySnapshot<T>> {
  const snap = await _getDocs(q);
  registrarLectura(snap.docs[0]?.ref.parent.path ?? 'desconocida', snap.size);
  return snap;
}

// ── Paseo por la app: mientras dura, no se escribe nada ─────────────────────
// El paseo (features/paseo) monta las pantallas reales con un atleta de
// ejemplo. Esas pantallas no saben que están de demostración, y algunas
// escriben al montarse o al tocarlas. Mientras el paseo está abierto, todas
// las escrituras de Firestore se resuelven sin salir del móvil: ni ensucian la
// cuenta del atleta de verdad ni fallan contra las reglas.
//
// Es un contador y no un booleano por lo mismo que `useScrollLock`: dos
// entradas solapadas no deben apagarse la una a la otra. La única escritura de
// verdad del paseo, su progreso, la hace quien lo abre DESPUÉS de cerrarlo.
let paseosAbiertos = 0;
const escriturasDelPaseo: string[] = [];

export function entrarEnModoPaseo(): () => void {
  paseosAbiertos++;
  let dentro = true;
  return () => {
    if (!dentro) return;
    dentro = false;
    paseosAbiertos--;
  };
}

export function enModoPaseo(): boolean {
  return paseosAbiertos > 0;
}

/** Lo que se habría escrito durante el paseo (banco de pruebas y tests). */
export function escriturasFrenadasPorElPaseo(): string[] {
  return escriturasDelPaseo;
}

function frenar(que: string, ruta: string): void {
  escriturasDelPaseo.push(`${que} ${ruta}`);
  if (escriturasDelPaseo.length > 200) escriturasDelPaseo.shift();
  if (import.meta.env?.DEV) console.debug(`[paseo] escritura frenada: ${que} ${ruta}`);
}

const rutaDe = (ref: unknown): string => (ref as { path?: string } | null)?.path ?? '?';

const setDoc = ((...args: Parameters<typeof _setDoc>) => {
  if (paseosAbiertos > 0) { frenar('setDoc', rutaDe(args[0])); return Promise.resolve(); }
  return _setDoc(...args);
}) as typeof _setDoc;

const updateDoc = ((...args: Parameters<typeof _updateDoc>) => {
  if (paseosAbiertos > 0) { frenar('updateDoc', rutaDe(args[0])); return Promise.resolve(); }
  return _updateDoc(...args);
}) as typeof _updateDoc;

const deleteDoc = ((...args: Parameters<typeof _deleteDoc>) => {
  if (paseosAbiertos > 0) { frenar('deleteDoc', rutaDe(args[0])); return Promise.resolve(); }
  return _deleteDoc(...args);
}) as typeof _deleteDoc;

const addDoc = ((...args: Parameters<typeof _addDoc>) => {
  // Devuelve una referencia con id nuevo, como la de verdad, pero sin crear nada.
  if (paseosAbiertos > 0) { frenar('addDoc', rutaDe(args[0])); return Promise.resolve(doc(args[0])); }
  return _addDoc(...args);
}) as typeof _addDoc;

const writeBatch = ((...args: Parameters<typeof _writeBatch>) => {
  if (paseosAbiertos === 0) return _writeBatch(...args);
  const lote = {
    set: (ref: unknown) => { frenar('lote.set', rutaDe(ref)); return lote; },
    update: (ref: unknown) => { frenar('lote.update', rutaDe(ref)); return lote; },
    delete: (ref: unknown) => { frenar('lote.delete', rutaDe(ref)); return lote; },
    commit: () => Promise.resolve(),
  };
  return lote as unknown as WriteBatch;
}) as typeof _writeBatch;

const runTransaction = ((...args: Parameters<typeof _runTransaction>) => {
  // No se ejecuta: una transacción lee y escribe contra el servidor.
  if (paseosAbiertos > 0) { frenar('transacción', '-'); return Promise.resolve(undefined); }
  return _runTransaction(...args);
}) as typeof _runTransaction;

export {
  app,
  db,
  auth,
  signOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  getDocsFromCache,
  addDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  writeBatch,
  runTransaction,
  waitForPendingWrites,
  onSnapshot,
  arrayUnion,
  terminate,
  clearIndexedDbPersistence
};
export default app;
