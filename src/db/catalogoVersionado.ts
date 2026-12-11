import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { db, collection, doc, getDoc, getDocs, getDocsFromCache, setDoc } from '../firebase';
import { escribirLocal } from '../utils/almacenLocal';

/* ═══════════════════════════════════════════════════════════════════════════
   Catálogos con sello de versión

   `getExercises()`, `getFoodItems()` y compañía se bajaban la colección
   ENTERA de Firestore en cada sesión de cada persona — 1.681 ejercicios, 310
   alimentos, el listado completo de perfiles... Eso, multiplicado por cada
   atleta abriendo la app un par de veces al día, es lo que agotó la cuota
   diaria de lecturas el 22 de agosto.

   La solución no es empaquetar estos catálogos en el bundle (eso obligaría a
   Dani a ejecutar un script y redesplegar cada vez que da de alta un
   ejercicio o un alimento). Firestore YA guarda una copia local de todo en el
   dispositivo — `persistentLocalCache` está activado en `firebase.ts` desde
   siempre — pero la app nunca la usa: `getDocs()` va SIEMPRE al servidor.

   `getDocsFromCache()` lee esa copia local sin pagar ni una lectura. El único
   problema es saber si sigue siendo válida, y eso se resuelve con UN
   documento `catalogos/{nombre}` que lleva un sello `version`:

     1. Se lee ese documento (1 lectura, sea cual sea el tamaño de la colección).
     2. Si su `version` coincide con la que ya se tenía guardada en este
        dispositivo, se sirve la copia local — 0 lecturas más.
     3. Si no coincide (o es la primera vez en este dispositivo), se hace el
        `getDocs` completo UNA vez y se guarda la versión nueva.

   Firestore sigue siendo la fuente de verdad; nadie tiene que acordarse de
   ejecutar nada. Cada dominio solo tiene que llamar a
   `marcarCatalogoCambiado(nombre)` en sus funciones de escritura.
   ═══════════════════════════════════════════════════════════════════════════ */

const CLAVE_VERSION_LOCAL = (nombre: string) => `enforma_catalogo_version_${nombre}`;

/** Solo para los tests del sello: la clave real, sin duplicarla en el test. */
export const CLAVE_VERSION_LOCAL_PARA_TESTS = CLAVE_VERSION_LOCAL;

/** Sello guardado en este dispositivo: qué versión se leyó y cuántos documentos traía. */
interface SelloLocal { version: string; n: number; }

/**
 * Lee el sello del dispositivo. Devuelve null si no hay, si está corrupto o si
 * viene en el formato antiguo (la versión a pelo, sin el recuento): en ese caso
 * conviene releer una vez para saber cuántos documentos hay, en lugar de dar
 * por buena una caché cuyo tamaño esperado no se conoce.
 */
function leerSelloLocal(clave: string): SelloLocal | null {
  try {
    const raw = localStorage.getItem(clave);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.version === 'string' && typeof parsed?.n === 'number') return parsed;
  } catch {
    /* formato antiguo (string suelto) o JSON inválido */
  }
  return null;
}

/**
 * Lee una colección-catálogo aprovechando la copia local cuando su versión no
 * ha cambiado. Degrada con seguridad ante cualquier fallo: si el documento de
 * versión no existe, o falla la lectura de versión, o la caché local viene
 * vacía (dispositivo nuevo, modo incógnito, IndexedDB no disponible), cae al
 * `getDocs` de siempre — nunca sirve datos obsoletos por ahorrar una lectura.
 */
export async function leerCatalogo<T>(
  nombre: string,
  coleccion: string,
  mapear: (d: QueryDocumentSnapshot<DocumentData>) => T,
): Promise<T[]> {
  const colRef = collection(db, coleccion);
  const claveLocal = CLAVE_VERSION_LOCAL(nombre);

  let versionRemota: string | null = null;
  try {
    const versionSnap = await getDoc(doc(db, 'catalogos', nombre));
    if (versionSnap.exists()) versionRemota = versionSnap.data().version as string;
  } catch (err) {
    console.warn(`leerCatalogo(${nombre}): fallo leyendo la versión, se usa getDocs directo:`, err);
  }

  if (versionRemota != null) {
    const guardado = leerSelloLocal(claveLocal);
    if (guardado && versionRemota === guardado.version) {
      try {
        const cacheSnap = await getDocsFromCache(colRef);
        // No basta con que la caché NO esté vacía: tiene que estar COMPLETA.
        //
        // La copia local de Firestore se llena documento a documento, y varias
        // consultas parciales escriben en ella sin traerla entera — `getWorkouts`
        // convive con `getWorkoutsByIds` y con los `where('mesocycleId', ...)`,
        // y `getExercises` con el `limit(1)` que comprueba si hay que sembrar.
        // Si el navegador purga IndexedDB pero deja el localStorage —Safari lo
        // hace— el sello seguiría diciendo «al día» con solo un puñado de
        // documentos en la caché, y `!empty` daría esa lista corta por buena:
        // el atleta vería tres rutinas en vez de todas, sin un solo error por
        // ningún sitio. Por eso se guarda también cuántos documentos tenía el
        // catálogo la última vez que se leyó entero, y una caché con menos se
        // trata como incompleta.
        if (cacheSnap.size >= guardado.n) return cacheSnap.docs.map(mapear);
      } catch {
        // Sin caché local todavía en este dispositivo — cae al fetch normal.
      }
    }
  }

  const snap = await getDocs(colRef);
  if (versionRemota != null) {
    try {
      escribirLocal(claveLocal, JSON.stringify({ version: versionRemota, n: snap.size }));
    } catch {}
  }
  return snap.docs.map(mapear);
}

/** Llamar tras crear/editar/borrar un documento de un catálogo versionado —
 *  invalida la copia local de los DEMÁS dispositivos en su siguiente lectura.
 *
 *  Ojo con el «los demás»: el dispositivo que hace el cambio NO debe
 *  invalidarse a sí mismo. Ya tiene el dato bueno —el llamante acaba de
 *  guardarlo en su copia local y Firestore lo aplica al instante en su caché
 *  persistente—, así que re-descargar el catálogo entero por su propia
 *  escritura es puro desperdicio.
 *
 *  Medido en producción el 27-08 y no es poca cosa: cada edición de un
 *  ejercicio en la pantalla de revisión costaba **1.681 lecturas** (el
 *  catálogo completo). Los picos de lecturas de agosto son múltiplos casi
 *  exactos de esa cifra —17.025 ≈ 10 ediciones, 8.521 ≈ 5— y las ~29
 *  ediciones del 22-08 agotaron la cuota diaria del proyecto (49.553 de
 *  50.000 unidades) y tiraron la base para todo el mundo.
 *
 *  El sello local se escribe ANTES del `setDoc`, y a propósito: los llamantes
 *  hacen `void marcarCatalogoCambiado(...)` y refrescan acto seguido, así que
 *  si esperásemos a la confirmación del servidor la relectura llegaría antes
 *  y volveríamos a pagar el catálogo entero.
 *
 *  Solo se refresca un sello que YA existía: si este dispositivo nunca leyó el
 *  catálogo no puede afirmar que su caché esté al día. Y si el `setDoc` falla,
 *  el sello local queda por delante del remoto — que es seguro: no coinciden,
 *  así que la siguiente lectura baja todo, se gasta una lectura de más y nunca
 *  se sirve un dato viejo. */
export async function marcarCatalogoCambiado(
  nombre: string,
  opciones: { invalidarLocal?: boolean } = {},
): Promise<void> {
  const version = new Date().toISOString();

  /* `invalidarLocal` es para quien escribió con `runTransaction`.
   *
   * Todo lo de arriba da por hecho que el dispositivo que escribe YA tiene el
   * dato en su copia local, y con addDoc/setDoc/updateDoc/writeBatch es cierto:
   * Firestore los aplica al instante (latency compensation). Una transacción NO:
   * se ejecuta en el servidor, y sin un listener abierto sobre la colección el
   * documento nuevo nunca entra en la copia del dispositivo.
   *
   * Adelantar el sello ahí era decir «mi copia está al día» sobre una copia a la
   * que le falta justo lo que se acaba de escribir — y como el sello local y el
   * remoto coincidían, se quedaba así para siempre en ese navegador. Es el
   * servicio del CRM que se guardaba y no aparecía (auditoría §1.1).
   *
   * Borrando el sello, la siguiente lectura va al servidor: una lectura de más
   * a cambio de ver lo que acabas de guardar. */
  if (opciones.invalidarLocal) {
    try { localStorage.removeItem(CLAVE_VERSION_LOCAL(nombre)); } catch {}
    try {
      await setDoc(doc(db, 'catalogos', nombre), { version }, { merge: true });
    } catch (err) {
      console.warn(`marcarCatalogoCambiado(${nombre}) falló (no bloqueante):`, err);
    }
    return;
  }

  const anterior = leerSelloLocal(CLAVE_VERSION_LOCAL(nombre));

  /* Adelantar el sello solo vale si la copia local estaba al día JUSTO antes
   * de esta escritura. Si otro escritor tocó el catálogo entre medias —otro
   * dispositivo, o un script con el Admin SDK como el puente del asistente
   * (`scripts/asistente.ts`)—, el sello remoto ya no es el nuestro y a la copia
   * local le faltan sus documentos. Adelantarlo ahí era tapar ese hueco para
   * siempre: sello local == remoto, caché servida, y las rutinas que el puente
   * creó para un mesociclo no aparecían en la pestaña Ejercicios de ese
   * navegador (08-12-2026). Una lectura del sello por escritura a cambio de no
   * servir nunca un catálogo incompleto. */
  let otroEscribio = false;
  if (anterior) {
    try {
      const remoto = await getDoc(doc(db, 'catalogos', nombre));
      otroEscribio = remoto.exists() && remoto.data().version !== anterior.version;
    } catch {
      otroEscribio = true;
    }
  }
  if (anterior && otroEscribio) {
    try { localStorage.removeItem(CLAVE_VERSION_LOCAL(nombre)); } catch {}
  } else if (anterior) {
    try {
      // Se conserva `n` tal cual. En un alta la caché tendrá un documento de
      // más (`size >= n` sigue cumpliéndose) y en una baja tendrá uno menos,
      // que falla la comprobación y provoca una relectura: una lectura de más
      // en la operación menos frecuente, y el sello se recompone solo.
      escribirLocal(CLAVE_VERSION_LOCAL(nombre), JSON.stringify({ version, n: anterior.n }));
    } catch {}
  }

  try {
    await setDoc(doc(db, 'catalogos', nombre), { version }, { merge: true });
  } catch (err) {
    // No relanza: que falle el sello de versión no debe impedir que la
    // escritura real (el ejercicio/alimento que se acaba de guardar) se dé
    // por buena. En el peor caso, otros dispositivos tardan hasta que su
    // propia versión local caduque por otra vía en enterarse del cambio.
    console.warn(`marcarCatalogoCambiado(${nombre}) falló (no bloqueante):`, err);
  }
}
