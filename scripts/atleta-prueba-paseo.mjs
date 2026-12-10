// Atleta de prueba para ver el paseo por la app con sesión de verdad (02-12-2026).
//
// Deja la cuenta `prueba.paseo@danielenforma.app` justo DESPUÉS del onboarding
// y sin plan publicado: al entrar se ven las preguntas frecuentes con el botón
// del paseo, y después la sala de espera.
//
//   node scripts/atleta-prueba-paseo.mjs               crea la cuenta o la devuelve a «primera vez»
//   node scripts/atleta-prueba-paseo.mjs --onboarding  la deja ANTES del onboarding, para pasarlo entero
//   node scripts/atleta-prueba-paseo.mjs --con-plan    le publica el plan (para probar Perfil › Ajustes)
//   node scripts/atleta-prueba-paseo.mjs --enlace      vuelve a generar el enlace para poner contraseña
//   node scripts/atleta-prueba-paseo.mjs --borrar      borra la cuenta y todo lo suyo
//
// La contraseña no la pone este script: genera el enlace de Firebase para
// elegirla y lo guarda en un archivo, sin enseñarlo por consola.
//
// OJO: escribe en PRODUCCIÓN. Solo toca documentos de esta cuenta.

import { existsSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { fileURLToPath } from 'url';
import { getAuth } from 'firebase-admin/auth';
import { abrirDb } from './_lib/firestoreDb.mjs';

// La clave de servicio no viaja con el repo: está en la copia principal
// (~/en-forma). Desde otra copia de trabajo se coge de allí.
const CLAVE = [fileURLToPath(new URL('../serviceAccount.json', import.meta.url)), `${homedir()}/en-forma/serviceAccount.json`].find(existsSync);
if (!CLAVE) { console.error('No encuentro serviceAccount.json (ni aquí ni en ~/en-forma).'); process.exit(1); }
const sa = JSON.parse(readFileSync(CLAVE, 'utf8'));
const db = abrirDb(sa);
const auth = getAuth();

const EMAIL = 'prueba.paseo@danielenforma.app';
const NOMBRE = 'Prueba Paseo';
const ARCHIVO = `${homedir()}/Desktop/App enforma/cuenta-prueba-paseo.txt`;
const arg = f => process.argv.includes(f);

async function usuario(crear) {
  try { return await auth.getUserByEmail(EMAIL); } catch { /* no existe */ }
  if (!crear) return null;
  const u = await auth.createUser({ email: EMAIL, emailVerified: true, displayName: NOMBRE });
  console.log('✔ cuenta creada (sin contraseña todavía)');
  return u;
}

async function guardarEnlace() {
  const enlace = await auth.generatePasswordResetLink(EMAIL);
  writeFileSync(ARCHIVO, [
    'Cuenta de prueba del paseo por la app',
    `Correo: ${EMAIL}`,
    '',
    'Para ponerle contraseña, abre este enlace y elige la que quieras (vale una vez):',
    enlace,
    '',
    'Si ha caducado: node scripts/atleta-prueba-paseo.mjs --enlace   (en ~/en-forma-paseo)',
    '',
  ].join('\n'));
  console.log(`✔ enlace para poner la contraseña guardado en: ${ARCHIVO}`);
}

async function borrar() {
  const u = await usuario(false);
  for (const col of ['onboarding', 'gimnasios', 'invites']) await db.collection(col).doc(EMAIL).delete();
  if (u) {
    await db.collection('user_profiles').doc(u.uid).delete();
    await auth.deleteUser(u.uid);
  }
  console.log(u ? '✔ cuenta y documentos borrados' : 'No había cuenta; documentos sueltos borrados.');
}

async function preparar() {
  const yaExistia = !!(await usuario(false));
  const u = await usuario(true);
  const ahora = new Date().toISOString();
  const { FieldValue } = await import('firebase-admin/firestore');

  // Perfil: como el de cualquier atleta recién dado de alta, con los términos
  // aceptados. «Primera vez»: sin la marca de las preguntas ni progreso del paseo.
  await db.collection('user_profiles').doc(u.uid).set({
    userId: u.uid, email: EMAIL, displayName: NOMBRE, role: 'client', avatarUrl: '',
    level: 0, currentStreak: 0, maxStreak: 0, initialWeight: 0, targetWeight: 0, actualWeight: 0,
    createdAt: ahora,
    legal: {
      terminos: { version: 1, fecha: ahora, opciones: { analisisIA: false } },
      privacidad: { version: 1, fecha: ahora },
    },
    planPublishedAt: arg('--con-plan') ? ahora : FieldValue.delete(),
    paseo: FieldValue.delete(),
    avisosVistos: FieldValue.delete(),
    pruebaPaseo: true,
  }, { merge: true });
  await db.collection('invites').doc(EMAIL).set({ id: EMAIL, email: EMAIL, invitedAt: ahora, status: 'joined', joinedAt: ahora }, { merge: true });

  if (arg('--onboarding')) {
    await db.collection('onboarding').doc(EMAIL).delete();
    await db.collection('gimnasios').doc(EMAIL).delete();
    console.log('✔ sin onboarding: al entrar empezará por las preguntas del alta (entra en una ventana de incógnito)');
  } else {
    await db.collection('onboarding').doc(EMAIL).set({
      athleteId: EMAIL, completedAt: ahora,
      sex: 'male', birthDate: '1992-05-14', weightKg: 82, heightCm: 178,
      goalFreeText: 'Verme definido este verano y dejar de cansarme subiendo escaleras.',
      allergies: [], dislikedFoods: [], likedFoods: [], meals: [],
      consentimientoIA: { aceptado: false, fecha: ahora, version: 1 },
      pruebaPaseo: true,
    }, { merge: true });
    await db.collection('gimnasios').doc(EMAIL).set({
      atletaId: EMAIL, maquinas: [], maquinasPropias: [],
      progresoCatalogo: { revisadas: 0, total: 0, categoriaActual: null, completado: true, pendienteRecordatorio: false, versionCatalogo: 1 },
      actualizadoEn: ahora, pruebaPaseo: true,
    }, { merge: true });
    console.log(`✔ onboarding y gimnasio hechos; plan ${arg('--con-plan') ? 'PUBLICADO' : 'sin publicar (sala de espera)'}`);
  }
  if (!yaExistia || arg('--enlace')) await guardarEnlace();
  console.log(`\nCuenta: ${EMAIL} (${yaExistia ? 'ya existía, devuelta a «primera vez»' : 'nueva'})`);
}

await (arg('--borrar') ? borrar() : preparar());
process.exit(0);
