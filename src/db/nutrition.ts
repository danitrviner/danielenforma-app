import { db, collection, doc, getDoc, setDoc, getDocs, addDoc, updateDoc, deleteDoc, query, where, limit, documentId, deleteField } from '../firebase';
import { MealItem, BancoPersonal, AthleteNutritionConfig, Diet, AthleteDietConfig, DietCompletionLog, WeeklyMenu, MenuCompletionLog, NutritionProgram } from '../types';
import { registroQueGana } from './registroDelDia';
import { forceLocalOnly, setLocalBypassMode, stripUndefined, authReady, withAuthRetry, esFalloDePermisos, escribirEnLotes } from './core';
import { SYSTEM_FOODS } from '../nutricion_seed_en_forma';
import { idDeFoodItem } from '../utils/foodItemId';
import { leerCatalogo, marcarCatalogoCambiado } from './catalogoVersionado';
import { COLECCION_CATALOGO, type AlimentoCatalogo, type TrozoCatalogo } from '../utils/catalogoAlimentos';
import { escribirLocal } from '../utils/almacenLocal';
import { registrarCambio } from './cambios';
import { resumirCalendarioDietas, resumirConfigNutricion, resumirDieta, resumirPrograma } from '../utils/cambiosAtleta';
import { acotarExtrasDeComida } from '../utils/menuEngine';
import { hoyIsoLocal } from '../utils/trainingWeek';

// ─── FOOD ITEMS ───────────────────────────────────────────────────────────────

const FOOD_ITEMS_LOCAL_KEY = 'enforma_food_items_v2';

function getLocalFoodItems(): MealItem[] {
  try {
    const raw = localStorage.getItem(FOOD_ITEMS_LOCAL_KEY);
    return raw ? (JSON.parse(raw) as MealItem[]) : [];
  } catch {
    return [];
  }
}

function saveLocalFoodItems(items: MealItem[]) {
  try {
    escribirLocal(FOOD_ITEMS_LOCAL_KEY, JSON.stringify(items));
  } catch {}
}

let foodItemsCache: MealItem[] | null = null;

export async function getFoodItems(): Promise<MealItem[]> {
  if (forceLocalOnly) return getLocalFoodItems();
  if (foodItemsCache) return foodItemsCache;
  try {
    // `leerCatalogo` sirve la copia local del dispositivo (0 lecturas) cuando
    // su versión coincide con `catalogos/foodItems` — antes esto era un
    // `getDocs` completo (310 documentos) en CADA sesión de CADA atleta.
    const items = await leerCatalogo('foodItems', 'foodItems', d => ({ id: d.id, ...d.data() } as MealItem));
    saveLocalFoodItems(items);
    foodItemsCache = items;
    return items;
  } catch (err) {
    console.warn('getFoodItems Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return getLocalFoodItems();
  }
}

/* Catálogo de alimentos por 100 g (N-04): trozos en `catalogoAlimentos`, con el
   sello de `catalogos/catalogoAlimentos`. Lo escribe solo el script de
   importación. Si falla, el Diario sigue sin esta sección: no activa el modo
   local de toda la app por un catálogo opcional. */
export async function getCatalogoAlimentos(): Promise<AlimentoCatalogo[]> {
  if (forceLocalOnly) return [];
  try {
    const trozos = await leerCatalogo(COLECCION_CATALOGO, COLECCION_CATALOGO, d => ({ id: d.id, ...(d.data() as TrozoCatalogo) }));
    return trozos
      .filter(t => t.id.startsWith('trozo_'))
      .sort((a, b) => a.id.localeCompare(b.id))
      .flatMap(t => t.alimentos ?? []);
  } catch (err) {
    console.warn('getCatalogoAlimentos failed:', err);
    return [];
  }
}

export async function createFoodItem(data: Omit<MealItem, 'id'>): Promise<MealItem> {
  foodItemsCache = null;
  if (forceLocalOnly) {
    const newItem: MealItem = { ...data, id: `local_food_${Date.now()}` };
    saveLocalFoodItems([...getLocalFoodItems(), newItem]);
    return newItem;
  }
  try {
    const ref = await addDoc(collection(db, 'foodItems'), stripUndefined(data));
    const newItem: MealItem = { ...data, id: ref.id };
    saveLocalFoodItems([...getLocalFoodItems(), newItem]);
    void marcarCatalogoCambiado('foodItems');
    return newItem;
  } catch (err) {
    console.warn('createFoodItem Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    const newItem: MealItem = { ...data, id: `local_food_${Date.now()}` };
    saveLocalFoodItems([...getLocalFoodItems(), newItem]);
    return newItem;
  }
}

export async function updateFoodItem(id: string, updates: Partial<MealItem>): Promise<void> {
  foodItemsCache = null;
  if (forceLocalOnly) {
    saveLocalFoodItems(getLocalFoodItems().map(f => (f.id === id ? { ...f, ...updates } : f)));
    return;
  }
  try {
    await updateDoc(doc(db, 'foodItems', id), stripUndefined(updates) as Record<string, unknown>);
    saveLocalFoodItems(getLocalFoodItems().map(f => (f.id === id ? { ...f, ...updates } : f)));
    void marcarCatalogoCambiado('foodItems');
  } catch (err) {
    console.warn('updateFoodItem Firestore failed, updating local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    saveLocalFoodItems(getLocalFoodItems().map(f => (f.id === id ? { ...f, ...updates } : f)));
  }
}

export async function deleteFoodItem(id: string): Promise<void> {
  foodItemsCache = null;
  if (forceLocalOnly) {
    saveLocalFoodItems(getLocalFoodItems().filter(f => f.id !== id));
    return;
  }
  try {
    await deleteDoc(doc(db, 'foodItems', id));
    saveLocalFoodItems(getLocalFoodItems().filter(f => f.id !== id));
    void marcarCatalogoCambiado('foodItems');
  } catch (err) {
    console.warn('deleteFoodItem Firestore failed, deleting local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    saveLocalFoodItems(getLocalFoodItems().filter(f => f.id !== id));
  }
}

export async function seedFoodItemsIfEmpty(): Promise<void> {
  const seeded: MealItem[] = SYSTEM_FOODS.map(f => ({
    id: idDeFoodItem(f),
    mode: f.mode,
    category: f.category,
    label: f.label,
  }));

  if (forceLocalOnly) {
    if (getLocalFoodItems().length === 0) {
      saveLocalFoodItems(seeded);
    }
    return;
  }
  try {
    // `limit(1)`: solo hace falta saber si la colección está vacía, no
    // descargarla entera para comprobarlo (antes eran 310 documentos, dos
    // veces, en cada montaje de FoodLibraryScreen/NutritionPlansScreen/
    // NutritionScreen).
    const probe = await getDocs(query(collection(db, 'foodItems'), limit(1)));
    if (probe.empty) {
      // setDoc con ID determinista, no addDoc: si dos cargas concurrentes
      // ven ambas la colección vacía, las dos escriben los MISMOS 310
      // documentos en vez de 620 duplicados — sembrar es idempotente.
      for (const item of seeded) {
        const { id, ...data } = item;
        await setDoc(doc(db, 'foodItems', id), stripUndefined(data));
      }
      foodItemsCache = null;
      void marcarCatalogoCambiado('foodItems');
    }
    // Ya NO se vuelve a leer la colección entera aquí: el `getFoodItems()`
    // que casi siempre sigue a esta llamada hace su propia lectura, y esa sí
    // pasa por `leerCatalogo`.
  } catch (err) {
    // Mismo criterio que `seedExercisesIfEmpty`: catálogo del sistema, no dato
    // del usuario. No relanza.
    console.warn('seedFoodItems Firestore failed, seeding local:', err);
    setLocalBypassMode(true, err);
    if (getLocalFoodItems().length === 0) {
      saveLocalFoodItems(seeded);
    }
  }
}

// ─── BANCO PERSONAL DEL ATLETA ───────────────────────────────────────────────
/* Los alimentos que se añade un atleta por su cuenta con la calculadora.
 *
 * NO van a `foodItems`. Ese es el banco común: lo ven los 310 alimentos del
 * sistema, lo ve todo el mundo, está cacheado por versión de catálogo en cada
 * dispositivo y escribir en él sube esa versión para TODOS. Un atleta
 * añadiéndose "su" pan sin gluten no tiene por qué aparecerle al resto ni
 * invalidarles el catálogo.
 *
 * Un documento por atleta, con la lista entera dentro (docId = email, igual
 * que `athleteNutritionConfigs` y `diets`). Se leen siempre todos juntos —el
 * buscador de alimentos los necesita de golpe—, así que son pocos documentos y
 * una sola lectura, no una por alimento.
 */

const bancoPersonalLocalKey = (email: string) => `enforma_banco_personal_${email}`;

function leerBancoLocal(email: string): MealItem[] {
  try {
    const raw = localStorage.getItem(bancoPersonalLocalKey(email));
    return raw ? (JSON.parse(raw) as MealItem[]) : [];
  } catch {
    return [];
  }
}

function guardarBancoLocal(email: string, foods: MealItem[]): void {
  try {
    escribirLocal(bancoPersonalLocalKey(email), JSON.stringify(foods));
  } catch {}
}

/** Marca `personal: true` en todo lo que salga de aquí. Es lo que permite a la
 *  interfaz distinguirlos del banco común sin comparar contra los 310 labels
 *  del sistema, y lo que impide que un borrado desde el banco del coach
 *  intente ir a `foodItems`, donde este alimento no está. */
const comoPersonal = (f: MealItem): MealItem => ({ ...f, personal: true });

/** Lee de Firestore y RELANZA si no puede. Lo usan las escrituras. */
async function leerBancoRemoto(athleteEmail: string): Promise<MealItem[]> {
  await authReady;
  return withAuthRetry(async () => {
    const snap = await getDoc(doc(db, 'alimentosPersonales', athleteEmail));
    const foods = snap.exists() ? ((snap.data() as BancoPersonal).foods ?? []) : [];
    guardarBancoLocal(athleteEmail, foods);
    return foods;
  });
}

export async function getAlimentosPersonales(athleteEmail: string): Promise<MealItem[]> {
  if (!athleteEmail) return [];
  if (forceLocalOnly) return leerBancoLocal(athleteEmail).map(comoPersonal);
  try {
    return (await leerBancoRemoto(athleteEmail)).map(comoPersonal);
  } catch (err) {
    // Para LEER sí vale la copia local: enseñar los alimentos de la última vez
    // es mejor que una lista vacía. Igual que `getAthleteNutritionConfig`, NO
    // se activa el bypass local global: que el banco propio de un atleta falle
    // no puede tumbar las escrituras del resto de colecciones.
    console.warn('getAlimentosPersonales Firestore failed, using local:', err);
    return leerBancoLocal(athleteEmail).map(comoPersonal);
  }
}

async function escribirBancoPersonal(athleteEmail: string, foods: MealItem[]): Promise<void> {
  // `personal` es una marca de la interfaz, no un dato: se quita antes de
  // guardar para que el documento no arrastre un campo que ya se deduce de
  // dónde está guardado.
  const limpios = foods.map(({ personal: _personal, ...resto }) => resto as MealItem);
  if (forceLocalOnly) {
    guardarBancoLocal(athleteEmail, limpios);
    return;
  }
  const payload: BancoPersonal = {
    ownerEmail: athleteEmail,
    foods: limpios,
    actualizadoEn: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'alimentosPersonales', athleteEmail), stripUndefined(payload));
  } catch (err) {
    /* Se relanza SIEMPRE, no solo en fallos de permisos.
     *
     * Aquí no sirve el patrón habitual de "guarda local y sigue" que usan las
     * otras colecciones: la siguiente lectura pisa la copia local con lo que
     * haya en Firestore, así que un alimento que solo esté en el móvil no
     * sobrevive a recargar la pantalla. Guardarlo local y devolver éxito sería
     * enseñarle al atleta un alimento que va a desaparecer solo. */
    console.warn('escribirBancoPersonal Firestore failed:', err);
    throw err;
  }
  // El local se actualiza DESPUÉS de que Firestore haya dicho que sí, para que
  // nunca enseñe algo que en realidad no se guardó.
  guardarBancoLocal(athleteEmail, limpios);
}

/* Las dos escrituras reescriben el documento ENTERO, así que la lista de
 * partida tiene que venir de Firestore y la lectura tiene que haber IDO BIEN.
 *
 * Aquí no vale el `catch` que devuelve la copia local, y esa es la diferencia
 * con `getAlimentosPersonales`: si la lectura falla y seguimos adelante con lo
 * que hubiera en el móvil, la escritura pisa el documento entero y se lleva por
 * delante todo lo que ese atleta hubiera añadido desde otro dispositivo. En un
 * móvil recién estrenado el caché está vacío: guardar un alimento dejaría el
 * banco con ese y nada más. Mejor fallar y que la hoja lo diga. */
async function bancoVigente(athleteEmail: string): Promise<MealItem[]> {
  if (forceLocalOnly) return leerBancoLocal(athleteEmail);
  return leerBancoRemoto(athleteEmail);
}

export async function crearAlimentoPersonal(
  athleteEmail: string,
  data: Omit<MealItem, 'id'>,
): Promise<MealItem> {
  const actuales = await bancoVigente(athleteEmail);

  /* Crear dos veces el mismo alimento es más fácil de lo que parece: no lo
   * encuentras buscando, lo creas, y a la semana siguiente vuelves a no
   * encontrarlo porque lo buscaste con otra palabra. Devolver el que ya existe
   * —en vez de añadir un gemelo— deja el banco limpio y no le cambia nada a
   * quien lo está creando: igualmente acaba colocado en su comida. */
  const yaEsta = actuales.find(f =>
    f.mode === data.mode && f.label.trim().toLowerCase() === data.label.trim().toLowerCase());
  if (yaEsta) {
    // Si se vuelve a crear desde un producto escaneado, el código de barras no
    // se pierde: se le añade al que ya existía para que el escáner lo reconozca.
    if (data.codigo && yaEsta.codigo !== data.codigo) {
      const { id: _id, ...resto } = yaEsta;
      return actualizarAlimentoPersonal(athleteEmail, yaEsta.id, { ...resto, codigo: data.codigo });
    }
    return comoPersonal(yaEsta);
  }

  const nuevo: MealItem = { ...data, id: `pers_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` };
  await escribirBancoPersonal(athleteEmail, [...actuales, nuevo]);
  return comoPersonal(nuevo);
}

export async function actualizarAlimentoPersonal(
  athleteEmail: string,
  id: string,
  cambios: Omit<MealItem, 'id'>,
): Promise<MealItem> {
  const actuales = await bancoVigente(athleteEmail);
  const actualizado: MealItem = { ...cambios, id };
  /* Si el id ya no está —se borró desde otro dispositivo mientras se editaba—
   * se añade en vez de perder la edición en silencio. */
  const existe = actuales.some(f => f.id === id);
  const lista = existe ? actuales.map(f => (f.id === id ? actualizado : f)) : [...actuales, actualizado];
  await escribirBancoPersonal(athleteEmail, lista);
  return comoPersonal(actualizado);
}

export async function borrarAlimentoPersonal(athleteEmail: string, id: string): Promise<void> {
  const actuales = await bancoVigente(athleteEmail);
  await escribirBancoPersonal(athleteEmail, actuales.filter(f => f.id !== id));
}

// ─── ATHLETE NUTRITION CONFIG ─────────────────────────────────────────────────

export async function getAthleteNutritionConfig(athleteEmail: string): Promise<AthleteNutritionConfig> {
  const defaultConfig: AthleteNutritionConfig = { athleteId: athleteEmail, enabledModes: ['OMNIVORO'] };
  const localKey = `enforma_nutri_config_${athleteEmail}`;
  // Stored docs can predate fields (or be flat-out `{}` from an old write) — merge
  // over the defaults and force athleteId so a later save never targets `undefined`.
  const normalize = (data: Partial<AthleteNutritionConfig>): AthleteNutritionConfig =>
    ({ ...defaultConfig, ...data, athleteId: athleteEmail });
  if (forceLocalOnly) {
    try {
      const raw = localStorage.getItem(localKey);
      return raw ? normalize(JSON.parse(raw)) : defaultConfig;
    } catch { return defaultConfig; }
  }
  await authReady;
  try {
    return await withAuthRetry(async () => {
      const docRef = doc(db, 'athleteNutritionConfigs', athleteEmail);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = normalize(snap.data() as Partial<AthleteNutritionConfig>);
        escribirLocal(localKey, JSON.stringify(data));
        return data;
      }
      try {
        const raw = localStorage.getItem(localKey);
        if (raw) return normalize(JSON.parse(raw));
      } catch {}
      return defaultConfig;
    });
  } catch (err) {
    console.warn('getAthleteNutritionConfig Firestore failed, using local:', err);
    // Do NOT call setLocalBypassMode(true) here: a rules failure on this collection
    // must not poison writes for unrelated collections (onboarding, workouts, etc.).
    try {
      const raw = localStorage.getItem(localKey);
      return raw ? normalize(JSON.parse(raw)) : defaultConfig;
    } catch { return defaultConfig; }
  }
}

export async function saveAthleteNutritionConfig(config: AthleteNutritionConfig): Promise<void> {
  const localKey = `enforma_nutri_config_${config.athleteId}`;
  const data = { ...config };
  let antes: AthleteNutritionConfig | undefined;
  try { const raw = localStorage.getItem(localKey); antes = raw ? JSON.parse(raw) as AthleteNutritionConfig : undefined; } catch { /* sin copia local */ }
  if (forceLocalOnly) {
    escribirLocal(localKey, JSON.stringify(data));
    return;
  }
  try {
    await setDoc(doc(db, 'athleteNutritionConfigs', config.athleteId), stripUndefined(data));
    escribirLocal(localKey, JSON.stringify(data));
    void registrarCambio<AthleteNutritionConfig>({
      athleteId: config.athleteId, area: 'nutricion', objeto: 'config', titulo: 'Pasos y gasto',
      antes, despues: data, resumir: resumirConfigNutricion,
    });
  } catch (err) {
    console.warn('saveAthleteNutritionConfig Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    escribirLocal(localKey, JSON.stringify(data));
  }
}

/**
 * Guarda (o borra, con `null`) la ración propia de un alimento. Escribe SOLO
 * esa entrada con `merge`: no reescribe la config entera, que también la toca
 * el coach (pasos, modos de dieta…) y podría pisarse con una copia vieja.
 */
/** Los gustos de plato que confirma el atleta en el arranque (11-2026). Solo
 *  esos campos y con merge: la pantalla puede tener la configuración vieja en
 *  caché, y un `setDoc` entero pisaría lo que el coach haya cambiado mientras
 *  tanto (modos de dieta, pasos, raciones propias). */
export async function guardarGustosDePlato(
  athleteEmail: string,
  gustos: { preferredDishTypes: string[]; excludedDishTypes: string[]; quiereRapidas?: boolean },
): Promise<void> {
  const localKey = `enforma_nutri_config_${athleteEmail}`;
  const campos = stripUndefined({ ...gustos }) as Partial<AthleteNutritionConfig>;
  try {
    const raw = localStorage.getItem(localKey);
    const local: AthleteNutritionConfig = raw ? JSON.parse(raw) as AthleteNutritionConfig : { athleteId: athleteEmail, enabledModes: ['OMNIVORO'] };
    escribirLocal(localKey, JSON.stringify({ ...local, ...campos }));
  } catch { /* sin copia local */ }
  if (forceLocalOnly) return;
  await setDoc(doc(db, 'athleteNutritionConfigs', athleteEmail), { athleteId: athleteEmail, ...campos }, { merge: true });
}

/** Lo que acepta de «Dani te recomienda» (repaso de recetas, 12-2026). Solo
 *  ese campo y con merge, por lo mismo que `guardarGustosDePlato`. */
export async function guardarRecomendaciones(
  athleteEmail: string,
  recomendaciones: NonNullable<AthleteNutritionConfig['recomendaciones']>,
): Promise<void> {
  const localKey = `enforma_nutri_config_${athleteEmail}`;
  try {
    const raw = localStorage.getItem(localKey);
    const local: AthleteNutritionConfig = raw ? JSON.parse(raw) as AthleteNutritionConfig : { athleteId: athleteEmail, enabledModes: ['OMNIVORO'] };
    escribirLocal(localKey, JSON.stringify({ ...local, recomendaciones }));
  } catch { /* sin copia local */ }
  if (forceLocalOnly) return;
  await setDoc(doc(db, 'athleteNutritionConfigs', athleteEmail), { athleteId: athleteEmail, recomendaciones }, { merge: true });
}

export async function guardarRacionPropia(athleteEmail: string, clave: string, gramos: number | null): Promise<void> {
  const localKey = `enforma_nutri_config_${athleteEmail}`;
  try {
    const raw = localStorage.getItem(localKey);
    const local: AthleteNutritionConfig = raw ? JSON.parse(raw) as AthleteNutritionConfig : { athleteId: athleteEmail, enabledModes: ['OMNIVORO'] };
    const propias = { ...(local.racionesPropias ?? {}) };
    if (gramos == null) delete propias[clave]; else propias[clave] = gramos;
    escribirLocal(localKey, JSON.stringify({ ...local, racionesPropias: propias }));
  } catch { /* sin copia local */ }
  if (forceLocalOnly) return;
  await setDoc(
    doc(db, 'athleteNutritionConfigs', athleteEmail),
    { racionesPropias: { [clave]: gramos == null ? deleteField() : gramos } },
    { merge: true },
  );
}

// ─── DIETS ────────────────────────────────────────────────────────────────────

const DIETS_LOCAL_KEY = 'enforma_diets_v1';

function getDietsFromLocal(): Diet[] {
  try {
    const raw = localStorage.getItem(DIETS_LOCAL_KEY);
    return raw ? (JSON.parse(raw) as Diet[]) : [];
  } catch { return []; }
}

function setDietsToLocal(diets: Diet[]): void {
  escribirLocal(DIETS_LOCAL_KEY, JSON.stringify(diets));
}

export async function getDietsForAthlete(athleteEmail: string): Promise<Diet[]> {
  if (forceLocalOnly) {
    return getDietsFromLocal().filter(d => d.athleteId === athleteEmail);
  }
  try {
    const q = query(collection(db, 'diets'), where('athleteId', '==', athleteEmail));
    const snap = await getDocs(q);
    const diets = snap.docs.map(d => ({ id: d.id, ...d.data() } as Diet));
    const others = getDietsFromLocal().filter(d => d.athleteId !== athleteEmail);
    setDietsToLocal([...others, ...diets]);
    return diets;
  } catch (err) {
    console.warn('getDietsForAthlete Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return getDietsFromLocal().filter(d => d.athleteId === athleteEmail);
  }
}

export async function createDiet(data: Omit<Diet, 'id'>): Promise<Diet> {
  if (forceLocalOnly) {
    const diet: Diet = { id: `diet_${Date.now()}`, ...data };
    setDietsToLocal([...getDietsFromLocal(), diet]);
    return diet;
  }
  try {
    const ref = await addDoc(collection(db, 'diets'), stripUndefined(data));
    const diet: Diet = { id: ref.id, ...data };
    setDietsToLocal([...getDietsFromLocal(), diet]);
    if (!diet.selfManaged && !diet.menuTemplate) {
      void registrarCambio<Diet>({
        athleteId: diet.athleteId, area: 'nutricion', objeto: `dieta:${diet.id}`,
        titulo: `Dieta «${diet.name}»`, antes: undefined, despues: diet, resumir: resumirDieta,
      });
    }
    return diet;
  } catch (err) {
    console.warn('createDiet Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    const diet: Diet = { id: `diet_${Date.now()}`, ...data };
    setDietsToLocal([...getDietsFromLocal(), diet]);
    return diet;
  }
}

export async function updateDiet(id: string, updates: Partial<Diet>): Promise<void> {
  const all = getDietsFromLocal();
  const antes = all.find(d => d.id === id);
  const updated = all.map(d => d.id === id ? { ...d, ...updates } : d);
  if (forceLocalOnly) { setDietsToLocal(updated); return; }
  try {
    await updateDoc(doc(db, 'diets', id), stripUndefined(updates) as Record<string, unknown>);
    setDietsToLocal(updated);
    const despues = updated.find(d => d.id === id);
    if (antes && despues && !despues.selfManaged && !despues.menuTemplate) {
      void registrarCambio<Diet>({
        athleteId: despues.athleteId, area: 'nutricion', objeto: `dieta:${id}`,
        titulo: `Dieta «${despues.name}»`, antes, despues, resumir: resumirDieta,
      });
    }
  } catch (err) {
    console.warn('updateDiet Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    setDietsToLocal(updated);
  }
}

export async function deleteDiet(id: string): Promise<void> {
  const eliminada = getDietsFromLocal().find(d => d.id === id);
  const filtered = getDietsFromLocal().filter(d => d.id !== id);
  if (forceLocalOnly) { setDietsToLocal(filtered); return; }
  try {
    await deleteDoc(doc(db, 'diets', id));
    setDietsToLocal(filtered);
    if (eliminada && !eliminada.selfManaged && !eliminada.menuTemplate) {
      void registrarCambio<Diet>({
        athleteId: eliminada.athleteId, area: 'nutricion', objeto: `dieta-borrada:${id}`,
        titulo: `Dieta «${eliminada.name}»`, antes: eliminada, despues: eliminada,
        resumir: () => ['Dieta eliminada'],
      });
    }
  } catch (err) {
    console.warn('deleteDiet Firestore failed, deleting local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    setDietsToLocal(filtered);
  }
}

// ─── WEEKLY MENUS ─────────────────────────────────────────────────────────────
// Recipe-first weekly menu generated by the coach (see utils/menuEngine.ts).
// Draft until the coach publishes it; only the published one is athlete-visible
// (mirrors the coachReports draft/sent pattern).

const WEEKLY_MENUS_LOCAL_KEY = 'enforma_weekly_menus_v1';

function getWeeklyMenusFromLocal(): WeeklyMenu[] {
  try {
    const raw = localStorage.getItem(WEEKLY_MENUS_LOCAL_KEY);
    return raw ? (JSON.parse(raw) as WeeklyMenu[]) : [];
  } catch { return []; }
}

function setWeeklyMenusToLocal(menus: WeeklyMenu[]): void {
  escribirLocal(WEEKLY_MENUS_LOCAL_KEY, JSON.stringify(menus));
}

// Coach view: all menus (draft/published/archived) for a client. Coach-only —
// the rules let isCoach() read every status, but an athlete calling this would
// have its query rejected (their rule only allows status == 'published'), so
// athletes must use getPublishedMenu instead.
export async function getWeeklyMenusForAthlete(athleteEmail: string): Promise<WeeklyMenu[]> {
  if (forceLocalOnly) {
    return getWeeklyMenusFromLocal().filter(m => m.athleteId === athleteEmail);
  }
  try {
    const q = query(collection(db, 'weeklyMenus'), where('athleteId', '==', athleteEmail));
    const snap = await getDocs(q);
    const menus = snap.docs.map(d => ({ id: d.id, ...d.data() } as WeeklyMenu));
    const others = getWeeklyMenusFromLocal().filter(m => m.athleteId !== athleteEmail);
    setWeeklyMenusToLocal([...others, ...menus]);
    return menus;
  } catch (err) {
    console.warn('getWeeklyMenusForAthlete Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return getWeeklyMenusFromLocal().filter(m => m.athleteId === athleteEmail);
  }
}

// Athlete view: only the currently published menu, if any. Must filter by status
// in the QUERY (not in memory) — the athlete's read rule requires status ==
// 'published', so a query that could surface a draft is rejected wholesale by
// Firestore, which would flip the whole app into offline/local mode.
export async function getPublishedMenu(athleteEmail: string): Promise<WeeklyMenu | null> {
  if (forceLocalOnly) {
    return getWeeklyMenusFromLocal().find(m => m.athleteId === athleteEmail && m.status === 'published') ?? null;
  }
  try {
    const q = query(collection(db, 'weeklyMenus'), where('athleteId', '==', athleteEmail), where('status', '==', 'published'));
    const snap = await getDocs(q);
    const menu = snap.docs.map(d => ({ id: d.id, ...d.data() } as WeeklyMenu))[0] ?? null;
    if (menu) setWeeklyMenusToLocal([...getWeeklyMenusFromLocal().filter(m => m.id !== menu.id), menu]);
    return menu;
  } catch (err) {
    console.warn('getPublishedMenu Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return getWeeklyMenusFromLocal().find(m => m.athleteId === athleteEmail && m.status === 'published') ?? null;
  }
}

export async function createWeeklyMenu(data: Omit<WeeklyMenu, 'id'>): Promise<WeeklyMenu> {
  if (forceLocalOnly) {
    const menu: WeeklyMenu = { id: `menu_${Date.now()}`, ...data };
    setWeeklyMenusToLocal([...getWeeklyMenusFromLocal(), menu]);
    return menu;
  }
  try {
    const ref = await addDoc(collection(db, 'weeklyMenus'), stripUndefined(data));
    const menu: WeeklyMenu = { id: ref.id, ...data };
    setWeeklyMenusToLocal([...getWeeklyMenusFromLocal(), menu]);
    return menu;
  } catch (err) {
    console.warn('createWeeklyMenu Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    const menu: WeeklyMenu = { id: `menu_${Date.now()}`, ...data };
    setWeeklyMenusToLocal([...getWeeklyMenusFromLocal(), menu]);
    return menu;
  }
}

/**
 * Recorta los extras de cada comida a lo que cabe en su objetivo, antes de
 * guardar.
 *
 * Es el único paso obligatorio por el que pasan TODAS las ediciones del menú
 * —la hoja de extras del atleta, el cambio de receta, el editor del coach—, así
 * que es donde se hace cumplir la regla de los extras (auditoría §6): rellenan
 * lo que falta, no añaden por encima.
 *
 * Dicho en claro: esto es un invariante de CLIENTE, no una validación de
 * servidor. Las reglas de Firestore no pueden recorrer ni sumar arrays, y esta
 * app no tiene backend propio, así que este es el sitio más cercano que hay.
 * Vender lo contrario sería vender una seguridad que no existe.
 *
 * Puro e idempotente: un menú que ya cabe sale con la misma referencia y no
 * provoca ni una escritura de más.
 */
function conExtrasAcotados(updates: Partial<WeeklyMenu>): Partial<WeeklyMenu> {
  if (!updates.days) return updates;
  let algoRecortado = false;
  const days = updates.days.map(d => {
    let cambiada = false;
    const meals = d.meals.map(m => {
      const { meal, recortado } = acotarExtrasDeComida(m);
      if (recortado) cambiada = true;
      return meal;
    });
    if (!cambiada) return d;
    algoRecortado = true;
    return { ...d, meals };
  });
  return algoRecortado ? { ...updates, days } : updates;
}

export async function updateWeeklyMenu(id: string, updates: Partial<WeeklyMenu>): Promise<void> {
  updates = conExtrasAcotados(updates);
  const all = getWeeklyMenusFromLocal();
  const updated = all.map(m => m.id === id ? { ...m, ...updates } : m);
  if (forceLocalOnly) { setWeeklyMenusToLocal(updated); return; }
  try {
    await updateDoc(doc(db, 'weeklyMenus', id), stripUndefined(updates) as Record<string, unknown>);
    setWeeklyMenusToLocal(updated);
  } catch (err) {
    console.warn('updateWeeklyMenu Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    setWeeklyMenusToLocal(updated);
  }
}

export async function deleteWeeklyMenu(id: string): Promise<void> {
  const filtered = getWeeklyMenusFromLocal().filter(m => m.id !== id);
  if (forceLocalOnly) { setWeeklyMenusToLocal(filtered); return; }
  try {
    await deleteDoc(doc(db, 'weeklyMenus', id));
    setWeeklyMenusToLocal(filtered);
  } catch (err) {
    console.warn('deleteWeeklyMenu Firestore failed, deleting local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    setWeeklyMenusToLocal(filtered);
  }
}

// Publishing swaps the athlete-visible menu: the previous published menu (if any)
// is archived rather than deleted, so its swapHistory stays available to the coach.
// Archived menus older than 4 weeks are pruned to keep the collection small.
/**
 * Publicar cambia el menú que ve el atleta. Eran N escrituras sueltas en un
 * bucle con `await` dentro, y el orden importaba: primero archivar el que
 * estaba publicado, luego publicar el nuevo.
 *
 * Si fallaba en medio, el atleta se quedaba con DOS menús publicados (archivó
 * el viejo pero no publicó el nuevo → ninguno; o publicó el nuevo sin archivar
 * el viejo → dos). Las dos son pantallas rotas para el atleta, y ninguna daba
 * un error que dijera eso.
 *
 * Ahora es un solo lote atómico: o queda exactamente un menú publicado, o no
 * cambia nada. El espejo local se actualiza DESPUÉS de que el lote confirme,
 * de una vez, para que no pueda quedar por delante de Firestore.
 */
export async function publishWeeklyMenu(menu: WeeklyMenu): Promise<void> {
  const all = await getWeeklyMenusForAthlete(menu.athleteId);
  const now = new Date();
  const fourWeeksAgo = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);

  const aArchivar: string[] = [];
  const aBorrar: string[] = [];
  for (const other of all) {
    if (other.id === menu.id) continue;
    if (other.status === 'published') aArchivar.push(other.id);
    else if (other.status === 'archived' && new Date(other.createdAt) < fourWeeksAgo) aBorrar.push(other.id);
  }
  const publicado = { status: 'published' as const, publishedAt: now.toISOString() };

  const aplicarEnLocal = () => {
    const borrados = new Set(aBorrar);
    const archivados = new Set(aArchivar);
    setWeeklyMenusToLocal(getWeeklyMenusFromLocal()
      .filter(m => !borrados.has(m.id))
      .map(m => {
        if (m.id === menu.id) return { ...m, ...publicado };
        return archivados.has(m.id) ? { ...m, status: 'archived' as const } : m;
      }));
  };

  if (forceLocalOnly) { aplicarEnLocal(); return; }

  try {
    await escribirEnLotes([
      // Los borrados primero: dentro de un lote las operaciones se aplican en
      // orden, y así no puede borrarse algo que se acaba de escribir.
      ...aBorrar.map(id => ({ tipo: 'delete' as const, ref: doc(db, 'weeklyMenus', id) })),
      ...aArchivar.map(id => ({ tipo: 'update' as const, ref: doc(db, 'weeklyMenus', id), datos: { status: 'archived' } })),
      { tipo: 'update' as const, ref: doc(db, 'weeklyMenus', menu.id), datos: { ...publicado } },
    ], 'Publicar el menú');
    aplicarEnLocal();
  } catch (err) {
    console.warn('publishWeeklyMenu Firestore failed:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    aplicarEnLocal();
  }
}

// ─── DIET COMPLETION LOGS (per-athlete-per-day, doc id = `${athleteId}_${date}`) ──

const LOCAL_DIET_COMPLETION_LOGS = 'enforma_diet_completion_logs_v1';

function getLocalDietCompletionLogs(): DietCompletionLog[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_DIET_COMPLETION_LOGS) || '[]'); } catch { return []; }
}
function saveLocalDietCompletionLogs(list: DietCompletionLog[]): void {
  escribirLocal(LOCAL_DIET_COMPLETION_LOGS, JSON.stringify(list));
}

/** Sube otra vez un día que solo estaba en el móvil. Silencioso a propósito:
 *  se dispara al LEER, el atleta no ha pedido nada y si vuelve a fallar el dato
 *  sigue estando en el espejo local, que es de donde se acaba de sacar. */
async function reintentarSubidaDelDia(coleccion: string, log: { id: string }): Promise<void> {
  const { id, ...datos } = log;
  try {
    await setDoc(doc(db, coleccion, id), stripUndefined(datos));
  } catch (err) {
    console.warn(`reintento de subida fallido (${coleccion}/${id}):`, err);
  }
}

export async function getDietCompletionLog(athleteId: string, date: string): Promise<DietCompletionLog | null> {
  const docId = `${athleteId}_${date}`;
  const local = getLocalDietCompletionLogs().find(l => l.id === docId) ?? null;
  if (forceLocalOnly) return local;
  try {
    const snap = await getDoc(doc(db, 'dietCompletionLogs', docId));
    const remoto = snap.exists() ? ({ id: snap.id, ...snap.data() } as DietCompletionLog) : null;
    // Antes esto era `if (!snap.exists()) return null`, y ahí se perdía el día:
    // lo que el atleta había registrado seguía en el móvil, entero, y la
    // pantalla se pintaba vacía porque el servidor no lo tenía. Ver
    // `registroQueGana`.
    const { log, hayQueSubir } = registroQueGana(remoto, local);
    if (hayQueSubir && log) void reintentarSubidaDelDia('dietCompletionLogs', log);
    if (log) saveLocalDietCompletionLogs([...getLocalDietCompletionLogs().filter(l => l.id !== docId), log]);
    return log;
  } catch (err) {
    console.warn('getDietCompletionLog Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return local;
  }
}

// Bulk range read for the AI nutrition dashboard's adherence computation.
//
// Ninguno de sus consumidores (adherencia, rachas, informes, calendario del
// coach) quiere ver el futuro: desde que NutritionScreen deja planificar hasta
// 7 días por delante (sembrando comidas que nacen YA marcadas como comidas,
// ver `addToPlaced`/`ItemState`), un día que el atleta solo ha PLANIFICADO
// podía colarse en estas cuentas como si ya lo hubiera comido. Se filtra aquí,
// en el único sitio por el que pasan todos, en vez de en cada consumidor —y
// SOLO en lo que se devuelve: el espejo local de abajo guarda la lista
// completa, futuro incluido, porque es la única copia que tiene un día que
// todavía no ha subido a Firestore.
export async function getDietCompletionLogsForAthlete(athleteId: string, desde?: string): Promise<DietCompletionLog[]> {
  const hoy = hoyIsoLocal();
  const sinFuturo = (lista: DietCompletionLog[]) => lista.filter(l => l.date <= hoy);
  if (forceLocalOnly) {
    const propios = getLocalDietCompletionLogs().filter(l => l.athleteId === athleteId);
    return sinFuturo(desde ? propios.filter(l => l.date >= desde) : propios).sort((a, b) => a.date.localeCompare(b.date));
  }
  try {
    let q = query(collection(db, 'dietCompletionLogs'), where('athleteId', '==', athleteId));
    if (desde) q = query(q, where('date', '>=', desde));
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as DietCompletionLog));
    // Los días que solo están en el móvil cuentan igual: son comida registrada.
    // Sin esto, un día que no llegó a subir desaparecía también del historial y
    // de la adherencia, no solo de la pantalla del día.
    const soloLocales = getLocalDietCompletionLogs().filter(l =>
      l.athleteId === athleteId &&
      (!desde || l.date >= desde) &&
      !list.some(r => r.id === l.id));
    const completa = [...list, ...soloLocales].sort((a, b) => a.date.localeCompare(b.date));
    // Con ventana NO se toca el espejo local (ver getBodyweightForAthlete).
    if (!desde) saveLocalDietCompletionLogs([...getLocalDietCompletionLogs().filter(l => l.athleteId !== athleteId), ...completa]);
    return sinFuturo(completa);
  } catch (err) {
    console.warn('getDietCompletionLogsForAthlete Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    const propios = getLocalDietCompletionLogs().filter(l => l.athleteId === athleteId);
    return sinFuturo(desde ? propios.filter(l => l.date >= desde) : propios).sort((a, b) => a.date.localeCompare(b.date));
  }
}

export async function saveDietCompletionLog(data: Omit<DietCompletionLog, 'id'>): Promise<DietCompletionLog> {
  const docId = `${data.athleteId}_${data.date}`;
  // Sin esta marca no hay forma de saber, al volver a abrir la app, si el día
  // que hay en el móvil es más nuevo que el del servidor (ver `registroQueGana`).
  const conMarca = { ...data, updatedAt: new Date().toISOString() };
  const log: DietCompletionLog = { ...conMarca, id: docId };
  // El espejo local se escribe SIEMPRE y ANTES de la red. El día del atleta se
  // registra en el móvil, a ratos y a veces sin cobertura: si la escritura
  // remota se queda a medias porque cierra la app, lo que había puesto tiene
  // que seguir ahí al volver. Antes solo se guardaba local DESPUÉS de que
  // Firestore confirmara, así que ese caso se perdía entero y el día
  // aparecía en blanco.
  saveLocalDietCompletionLogs([...getLocalDietCompletionLogs().filter(l => l.id !== docId), log]);
  if (forceLocalOnly) return log;
  try {
    await setDoc(doc(db, 'dietCompletionLogs', docId), stripUndefined(conMarca));
    return log;
  } catch (err) {
    console.warn('saveDietCompletionLog Firestore failed, saved local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    return log;
  }
}

// ─── MENU COMPLETION LOGS (per-athlete-per-day, doc id = `${athleteId}_${date}`) ──
// Separate from dietCompletionLogs so menu tick-offs never mix with the
// Intercambios tracker (see MenuCompletionLog docstring in types.ts).

const LOCAL_MENU_COMPLETION_LOGS = 'enforma_menu_completion_logs_v1';

function getLocalMenuCompletionLogs(): MenuCompletionLog[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_MENU_COMPLETION_LOGS) || '[]'); } catch { return []; }
}
function saveLocalMenuCompletionLogs(list: MenuCompletionLog[]): void {
  escribirLocal(LOCAL_MENU_COMPLETION_LOGS, JSON.stringify(list));
}

export async function getMenuCompletionLog(athleteId: string, date: string): Promise<MenuCompletionLog | null> {
  const docId = `${athleteId}_${date}`;
  const local = getLocalMenuCompletionLogs().find(l => l.id === docId) ?? null;
  if (forceLocalOnly) return local;
  try {
    const snap = await getDoc(doc(db, 'menuCompletionLogs', docId));
    const remoto = snap.exists() ? ({ id: snap.id, ...snap.data() } as MenuCompletionLog) : null;
    // Mismo agujero que en el registro del día: las marcas del menú también se
    // perdían al reabrir si la escritura no había llegado a Firestore.
    const { log, hayQueSubir } = registroQueGana(remoto, local);
    if (hayQueSubir && log) void reintentarSubidaDelDia('menuCompletionLogs', log);
    if (log) saveLocalMenuCompletionLogs([...getLocalMenuCompletionLogs().filter(l => l.id !== docId), log]);
    return log;
  } catch (err) {
    console.warn('getMenuCompletionLog Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return local;
  }
}

// Bulk range read for menu adherence.
export async function getMenuCompletionLogsForAthlete(athleteId: string): Promise<MenuCompletionLog[]> {
  if (forceLocalOnly) {
    return getLocalMenuCompletionLogs().filter(l => l.athleteId === athleteId).sort((a, b) => a.date.localeCompare(b.date));
  }
  try {
    const snap = await getDocs(query(collection(db, 'menuCompletionLogs'), where('athleteId', '==', athleteId)));
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as MenuCompletionLog)).sort((a, b) => a.date.localeCompare(b.date));
    saveLocalMenuCompletionLogs([...getLocalMenuCompletionLogs().filter(l => l.athleteId !== athleteId), ...list]);
    return list;
  } catch (err) {
    console.warn('getMenuCompletionLogsForAthlete Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return getLocalMenuCompletionLogs().filter(l => l.athleteId === athleteId).sort((a, b) => a.date.localeCompare(b.date));
  }
}

export async function saveMenuCompletionLog(data: Omit<MenuCompletionLog, 'id'>): Promise<MenuCompletionLog> {
  const docId = `${data.athleteId}_${data.date}`;
  const conMarca = { ...data, updatedAt: new Date().toISOString() };
  const log: MenuCompletionLog = { ...conMarca, id: docId };
  // El espejo local, SIEMPRE y ANTES de la red — igual que el registro del día.
  // Escribirlo solo después de que Firestore confirmara perdía las marcas de
  // quien cierra la app con el móvil sin cobertura.
  saveLocalMenuCompletionLogs([...getLocalMenuCompletionLogs().filter(l => l.id !== docId), log]);
  if (forceLocalOnly) return log;
  try {
    await setDoc(doc(db, 'menuCompletionLogs', docId), stripUndefined(conMarca));
    return log;
  } catch (err) {
    console.warn('saveMenuCompletionLog Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    return log;
  }
}

// ─── ATHLETE DIET CONFIG ──────────────────────────────────────────────────────

export async function getAthleteDietConfig(athleteEmail: string): Promise<AthleteDietConfig> {
  const defaultCfg: AthleteDietConfig = { athleteId: athleteEmail, activeDietIds: [] };
  const localKey = `enforma_athlete_diet_config_${athleteEmail}`;
  if (forceLocalOnly) {
    try {
      const raw = localStorage.getItem(localKey);
      return raw ? JSON.parse(raw) : defaultCfg;
    } catch { return defaultCfg; }
  }
  try {
    const snap = await getDoc(doc(db, 'athleteDietConfigs', athleteEmail));
    if (snap.exists()) {
      const data = snap.data() as AthleteDietConfig;
      escribirLocal(localKey, JSON.stringify(data));
      return data;
    }
    try {
      const raw = localStorage.getItem(localKey);
      if (raw) return JSON.parse(raw);
    } catch {}
    return defaultCfg;
  } catch (err) {
    console.warn('getAthleteDietConfig Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    try {
      const raw = localStorage.getItem(localKey);
      return raw ? JSON.parse(raw) : defaultCfg;
    } catch { return defaultCfg; }
  }
}

export async function saveAthleteDietConfig(config: AthleteDietConfig): Promise<void> {
  const localKey = `enforma_athlete_diet_config_${config.athleteId}`;
  let antes: AthleteDietConfig | undefined;
  try { const raw = localStorage.getItem(localKey); antes = raw ? JSON.parse(raw) as AthleteDietConfig : undefined; } catch { /* sin copia local */ }
  if (forceLocalOnly) { escribirLocal(localKey, JSON.stringify(config)); return; }
  try {
    await setDoc(doc(db, 'athleteDietConfigs', config.athleteId), stripUndefined(config));
    escribirLocal(localKey, JSON.stringify(config));
    const nombres = Object.fromEntries(getDietsFromLocal().map(d => [d.id, d.name]));
    void registrarCambio<AthleteDietConfig>({
      athleteId: config.athleteId, area: 'nutricion', objeto: 'calendario', titulo: 'Calendario de dietas',
      antes, despues: config, resumir: (a, d) => resumirCalendarioDietas(a, d, nombres),
    });
  } catch (err) {
    console.warn('saveAthleteDietConfig Firestore failed, saving local:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    escribirLocal(localKey, JSON.stringify(config));
  }
}

// ─── NUTRITION PROGRAMS ───────────────────────────────────────────────────────

const LOCAL_NUTPROG = 'enforma_nutrition_programs_v1';

function getLocalNutProgs(): NutritionProgram[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_NUTPROG) || '[]'); } catch { return []; }
}
function saveLocalNutProgs(list: NutritionProgram[]): void {
  escribirLocal(LOCAL_NUTPROG, JSON.stringify(list));
}

export async function getNutritionProgram(athleteEmail: string): Promise<NutritionProgram | null> {
  if (forceLocalOnly) {
    return getLocalNutProgs().find(p => p.athleteId === athleteEmail) ?? null;
  }
  try {
    const snap = await getDoc(doc(db, 'nutritionPrograms', athleteEmail));
    if (!snap.exists()) return null;
    return { athleteId: athleteEmail, ...snap.data() } as NutritionProgram;
  } catch (err) {
    console.warn('getNutritionProgram Firestore failed:', err);
    setLocalBypassMode(true, err);
    return getLocalNutProgs().find(p => p.athleteId === athleteEmail) ?? null;
  }
}

// Programas de un lote de atletas — pensada para CoachWeekScreen, que antes
// lanzaba una consulta por atleta (N idas y vueltas). El id de documento de
// `nutritionPrograms` es el email, así que se trocea por `documentId()`.
export async function getNutritionProgramsForAthletes(emails: string[]): Promise<NutritionProgram[]> {
  const unicos = Array.from(new Set(emails));
  if (unicos.length === 0) return [];
  if (forceLocalOnly) {
    return getLocalNutProgs().filter(p => unicos.includes(p.athleteId));
  }
  try {
    const results: NutritionProgram[] = [];
    const CHUNK = 30;
    for (let i = 0; i < unicos.length; i += CHUNK) {
      const chunk = unicos.slice(i, i + CHUNK);
      const snap = await getDocs(query(collection(db, 'nutritionPrograms'), where(documentId(), 'in', chunk)));
      snap.docs.forEach(d => results.push({ athleteId: d.id, ...d.data() } as NutritionProgram));
    }
    const local = getLocalNutProgs().filter(p => !results.find(r => r.athleteId === p.athleteId));
    saveLocalNutProgs([...local, ...results]);
    return results;
  } catch (err) {
    console.warn('getNutritionProgramsForAthletes Firestore failed, using local:', err);
    setLocalBypassMode(true, err);
    return getLocalNutProgs().filter(p => unicos.includes(p.athleteId));
  }
}

export async function saveNutritionProgram(program: NutritionProgram): Promise<void> {
  const { athleteId, ...rest } = program;
  const data = stripUndefined(rest);
  const antes = getLocalNutProgs().find(p => p.athleteId === athleteId);
  if (forceLocalOnly) {
    const list = getLocalNutProgs().filter(p => p.athleteId !== athleteId);
    saveLocalNutProgs([...list, program]);
    return;
  }
  try {
    await setDoc(doc(db, 'nutritionPrograms', athleteId), data);
    const list = getLocalNutProgs().filter(p => p.athleteId !== athleteId);
    saveLocalNutProgs([...list, program]);
    void registrarCambio<NutritionProgram>({
      athleteId, area: 'nutricion', objeto: 'programa', titulo: 'Periodización de nutrición',
      antes, despues: program, resumir: resumirPrograma,
    });
  } catch (err) {
    console.warn('saveNutritionProgram Firestore failed:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    const list = getLocalNutProgs().filter(p => p.athleteId !== athleteId);
    saveLocalNutProgs([...list, program]);
  }
}

// Escritura parcial para el atleta: solo marca la fase vista, sin reescribir el
// programa entero desde su snapshot (que podía revertir ediciones concurrentes
// del coach en la periodización — last-writer-wins sobre el doc completo).
export async function markNutritionPhaseSeen(athleteEmail: string, phaseId: string): Promise<void> {
  const patchLocal = () => {
    const list = getLocalNutProgs();
    const prog = list.find(p => p.athleteId === athleteEmail);
    if (prog) saveLocalNutProgs([...list.filter(p => p.athleteId !== athleteEmail), { ...prog, lastSeenPhaseId: phaseId }]);
  };
  if (forceLocalOnly) { patchLocal(); return; }
  try {
    await setDoc(doc(db, 'nutritionPrograms', athleteEmail), { lastSeenPhaseId: phaseId }, { merge: true });
    patchLocal();
  } catch (err) {
    // Solo afecta al banner de "nueva fase" — si falla, volverá a mostrarse.
    console.warn('markNutritionPhaseSeen Firestore failed:', err);
    patchLocal();
  }
}

export async function deleteNutritionProgram(athleteEmail: string): Promise<void> {
  if (forceLocalOnly) {
    saveLocalNutProgs(getLocalNutProgs().filter(p => p.athleteId !== athleteEmail));
    return;
  }
  try {
    await deleteDoc(doc(db, 'nutritionPrograms', athleteEmail));
    saveLocalNutProgs(getLocalNutProgs().filter(p => p.athleteId !== athleteEmail));
  } catch (err) {
    console.warn('deleteNutritionProgram Firestore failed:', err);
    setLocalBypassMode(true, err);
    if (esFalloDePermisos(err)) throw err;
    saveLocalNutProgs(getLocalNutProgs().filter(p => p.athleteId !== athleteEmail));
  }
}


// Las dos se han mudado a `utils/fasesNutricion.ts`: no tocan Firestore, y
// tenerlas aquí obligaba a `utils/nutritionPeriodization.ts` a importar
// `dbService` entero —SDK de Firebase incluido— solo para sumar semanas. Se
// siguen exportando desde aquí para no cambiar los siete sitios que las usan.
export { computeActivePhase, computePhaseStartDate } from '../utils/fasesNutricion';

