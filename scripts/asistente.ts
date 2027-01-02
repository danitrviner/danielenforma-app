/* ═══════════════════════════════════════════════════════════════════════════
   EL PUENTE DEL ASISTENTE (25-11-2026): las tools de En Forma sin la API.

   El asistente de la app es un modelo llamado por API que usa 53 tools. Esto
   pone ESAS MISMAS tools —mismos lectores, mismos validadores, mismas
   propuestas— al alcance de una sesión de Claude Code en el ordenador de Dani,
   que es quien piensa. No hay llamada de pago: solo cambia quién decide.

   Lo que NO cambia, a propósito:
     · las tools leen con el consentimiento del atleta por delante (despachador);
     · escribir sigue siendo PROPONER: una propuesta en la bandeja de la app,
       con su editor, su antes → después y su deshacer;
     · aprobar aplica con el mismo `aplicarPropuesta` que el botón de la app.

   EN SECO POR DEFECTO. Sin `--escribir` nada toca Firestore: las escrituras
   se interceptan y se enseñan. Así se puede validar una propuesta entera (los
   validadores corren igual) antes de crearla de verdad.

   Uso (desde la raíz del repo):
     npx tsx scripts/asistente.ts tools [texto]
     npx tsx scripts/asistente.ts esquema <tool>
     npx tsx scripts/asistente.ts contexto [prompt|doctrina|perfil|instrucciones]
     npx tsx scripts/asistente.ts guion <mes_nuevo|revision|renovar_mes> <email>
     npx tsx scripts/asistente.ts guion clip <email> [idDelVídeo]
     npx tsx scripts/asistente.ts tool <nombre> '<json>' [--escribir]
     npx tsx scripts/asistente.ts candidatos <email> <grupo> [--n 10] [--vetados "a,b"]
     npx tsx scripts/asistente.ts pendientes [email]
     npx tsx scripts/asistente.ts aprobar <idPropuesta> [--nota "…"] [--sin-aviso] [--escribir]
     npx tsx scripts/asistente.ts rechazar <idPropuesta> "<motivo>" [--escribir]
     npx tsx scripts/asistente.ts clips <email> [--n 5] [--completo]
     npx tsx scripts/asistente.ts clips recientes [--n 10]
     npx tsx scripts/asistente.ts clips video <id> [--tiempos]

   Credenciales: la cuenta de servicio de En Forma (GOOGLE_APPLICATION_CREDENTIALS,
   ./serviceAccount.json o ~/en-forma/serviceAccount.json). `clips` lee, y solo
   lee, el Firestore de Clips con las de ~/clips/apps/web/.env.local.
   ═══════════════════════════════════════════════════════════════════════════ */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { fuenteAdmin, leerDoctrina, leerInstruccionesFijas, uidDelCoach } from '../api/_lib/fuenteAdmin.js';
import { ejecutarEnServidor, lectorDeServidor } from '../api/_lib/ejecutarEnServidor.js';
import { TOOL_DEFINITIONS, executeTool, usarFuenteDeDatos } from '../src/ai/tools.server.js';
import type { FuenteDeDatos } from '../src/ai/tools/datos.js';
import { SYSTEM_PROMPT } from '../src/ai/systemPrompt.js';
import { DOCTRINA_DEFAULTS, buildDoctrinaBlock } from '../src/ai/doctrina.js';
import { renderPerfilProgramacion } from '../src/ai/perfilProgramacion.js';
import { TAREAS } from '../src/ai/tareas.js';
import { guionDelClip, ID_GUION_DEL_CLIP } from '../src/ai/guionDelClip.js';
import { aplicarPropuesta } from '../src/autopiloto/aplicarPropuesta.js';
import { avisoAlAprobar, type AvisoDeAprobacion } from '../src/autopiloto/avisoAlAprobar.js';
import { crearAvisoUnaVez } from '../api/_lib/db-admin.js';
import { avisarPorPush, type Mensajeria } from '../api/_lib/push.js';
import { hoyIsoLocal, isoLocal } from '../src/utils/trainingWeek.js';
import { ordenarCandidatos, esquemaPorDefecto, BLOQUES_PARA_ROTAR } from '../src/utils/seleccionEjercicios.js';
import { estadoConsentimiento, motivoParaElCoach, aliasDeAtleta } from '../src/ai/consentimientoIA.js';
import { MUSCLE_LABELS } from '../src/types.js';
import type { AiProposal, MuscleGroup, OnboardingData } from '../src/types.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ── Argumentos ───────────────────────────────────────────────────────────────

/** Separa lo posicional de las banderas (`--escribir`, `--n 5`, `--nota "…"`). */
export function leerArgumentos(argv: string[]): { posicionales: string[]; banderas: Record<string, string | true> } {
  const CON_VALOR = new Set(['n', 'nota', 'vetados']);
  const posicionales: string[] = [];
  const banderas: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { posicionales.push(a); continue; }
    const nombre = a.slice(2);
    if (CON_VALOR.has(nombre) && argv[i + 1] !== undefined) banderas[nombre] = argv[++i];
    else banderas[nombre] = true;
  }
  return { posicionales, banderas };
}

/** El JSON de entrada de una tool: literal, `@ruta` a un archivo, o vacío. */
export function leerEntrada(crudo: string | undefined): Record<string, unknown> {
  if (!crudo) return {};
  const texto = crudo.startsWith('@') ? readFileSync(crudo.slice(1), 'utf8') : crudo;
  const valor: unknown = JSON.parse(texto);
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new Error('La entrada de la tool tiene que ser un objeto JSON.');
  return valor as Record<string, unknown>;
}

// ── En seco ──────────────────────────────────────────────────────────────────

export interface Apunte { metodo: string; args: unknown[] }
const ESCRIBE = /^(create|update|append|save|delete|set|add)/;

/** La misma fuente de datos, pero con las ESCRITURAS interceptadas: se apuntan
 *  y devuelven algo con forma (un id de mentira), sin tocar Firestore. Las
 *  lecturas pasan tal cual, así que los validadores ven los datos reales. */
export function fuenteEnSeco(real: FuenteDeDatos, apuntes: Apunte[]): FuenteDeDatos {
  let n = 0;
  return new Proxy(real, {
    get(objetivo, clave) {
      const original = Reflect.get(objetivo, clave) as unknown;
      if (typeof clave !== 'string' || typeof original !== 'function' || !ESCRIBE.test(clave)) return original;
      return async (...args: unknown[]) => {
        apuntes.push({ metodo: clave, args });
        const primero = args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) ? (args[0] as object) : {};
        return { ...primero, id: `SECO_${++n}` };
      };
    },
  });
}

// ── Conexión ─────────────────────────────────────────────────────────────────

function cuentaDeServicio(): object {
  const candidatas = [
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
    join(RAIZ, 'serviceAccount.json'),
    join(homedir(), 'en-forma', 'serviceAccount.json'),
  ].filter((r): r is string => !!r);
  const ruta = candidatas.find(r => existsSync(r));
  if (!ruta) throw new Error(`No encuentro la cuenta de servicio de En Forma. Probé: ${candidatas.join(' · ')}`);
  return JSON.parse(readFileSync(ruta, 'utf8')) as object;
}

function abrirEnForma() {
  const config = JSON.parse(readFileSync(join(RAIZ, 'firebase-applet-config.json'), 'utf8')) as { firestoreDatabaseId?: string };
  // Sin el id, getFirestore() abriría la base (default), que existe y está vacía.
  if (!config.firestoreDatabaseId) throw new Error('firebase-applet-config.json no trae firestoreDatabaseId.');
  const app = getApps().find(a => a.name === '[DEFAULT]') ?? initializeApp({ credential: cert(cuentaDeServicio()) });
  return getFirestore(app, config.firestoreDatabaseId);
}

/** Variables de un `.env` sencillo (CLAVE=valor, con o sin comillas). */
export function leerEnv(texto: string): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const linea of texto.split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (!m) continue;
    let valor = m[2];
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) valor = valor.slice(1, -1);
    salida[m[1]] = valor;
  }
  return salida;
}

function abrirClips() {
  const ruta = join(homedir(), 'clips', 'apps', 'web', '.env.local');
  if (!existsSync(ruta)) throw new Error(`No encuentro las credenciales de Clips en ${ruta}`);
  const env = leerEnv(readFileSync(ruta, 'utf8'));
  const projectId = env.FIREBASE_PROJECT_ID;
  const clientEmail = env.FIREBASE_CLIENT_EMAIL;
  const privateKey = (env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) throw new Error('A ~/clips/apps/web/.env.local le faltan las claves de Firebase.');
  const app = getApps().find(a => a.name === 'clips') ?? initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId }, 'clips');
  return getFirestore(app);
}

// ── Salida ───────────────────────────────────────────────────────────────────

const decir = (texto: string) => process.stdout.write(`${texto}\n`);
const recorta = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max)}… (+${texto.length - max} caracteres)` : texto);

function enseñarApuntes(apuntes: Apunte[]): void {
  if (apuntes.length === 0) return;
  decir('\n── EN SECO: no se ha escrito nada. Con --escribir se habría escrito: ──');
  for (const a of apuntes) decir(`· ${a.metodo}: ${recorta(JSON.stringify(a.args), 6000)}`);
}

/** «crearAsignacion ×24 (2026-12-09 → 2027-03-01), crearTarea ×1» */
export function resumirOperaciones(ops: { tipo: string; asignacion?: { date?: string } }[]): string {
  const porTipo = new Map<string, { n: number; fechas: string[] }>();
  for (const o of ops) {
    const g = porTipo.get(o.tipo) ?? { n: 0, fechas: [] };
    g.n++;
    if (o.asignacion?.date) g.fechas.push(o.asignacion.date);
    porTipo.set(o.tipo, g);
  }
  return [...porTipo.entries()].map(([tipo, g]) => {
    const f = [...g.fechas].sort();
    return `${tipo} ×${g.n}${f.length ? ` (${f[0]} → ${f[f.length - 1]})` : ''}`;
  }).join(', ');
}

/** El circuito entero en seco: lo que una propuesta recién ensayada haría al
 *  aprobarla, con el mismo `aplicarPropuesta` y contra los datos reales. Sin
 *  esto, «la propuesta es válida» no decía si después se podría aplicar. */
async function ensayarAprobacion(apuntes: Apunte[], fuente: FuenteDeDatos, coachUid: string): Promise<void> {
  const creadas = apuntes.filter(a => a.metodo === 'createAiProposal');
  for (const [i, a] of creadas.entries()) {
    const p = { ...(a.args[0] as object), id: `SECO_PROPUESTA_${i + 1}` } as AiProposal;
    const ahora = new Date().toISOString();
    try {
      const decision = await aplicarPropuesta(p, lectorDeServidor(fuente), { coachUid, ahora });
      if (decision.ok === false) { decir(`\n── Si se aprobara ahora: NO se podría aplicar → ${decision.motivo}`); continue; }
      const aviso = avisoAlAprobar(p, ahora);
      decir(`\n── Si se aprobara ahora (${decision.operaciones.length} operaciones): ${resumirOperaciones(decision.operaciones as never) || 'nada que escribir (ya estaba hecho)'}`);
      decir(aviso ? `   Avisaría al atleta: «${aviso.aviso.title}»` : '   No avisa al atleta.');
    } catch (err) {
      decir(`\n── Si se aprobara ahora: FALLARÍA → ${(err as Error)?.message ?? err}`);
    }
  }
}

// ── Órdenes ──────────────────────────────────────────────────────────────────

/** El aviso al atleta de una propuesta recién aplicada: la campana y el móvil.
 *  Mismo camino que el servidor (`crearAvisoUnaVez` + `avisarPorPush`): el
 *  aviso se crea una sola vez y suena una sola vez. Nunca lanza: la propuesta
 *  ya está aplicada, el aviso es un extra y se cuenta lo que pasó. */
export async function mandarAviso(db: FirebaseFirestore.Firestore, mensajeria: Mensajeria | null, a: AvisoDeAprobacion): Promise<string> {
  try {
    const nuevo = await crearAvisoUnaVez(db, a.clave, a.aviso);
    if (!nuevo) return 'Aviso: ya existía, no se repite.';
    const r = await avisarPorPush(db, mensajeria, a.aviso.recipientEmail, [{ ...a.aviso, id: a.clave }]);
    if (r.enviados > 0) return `Aviso mandado al móvil (${r.enviados} dispositivo${r.enviados === 1 ? '' : 's'}) y a su campana.`;
    const porQue = r.motivo === 'sin_tokens' ? 'no tiene los avisos activados en ningún dispositivo' : r.motivo === 'sin_mensajeria' ? 'no hay mensajería configurada' : r.motivo ?? 'el envío no llegó a ningún dispositivo';
    return `Aviso en su campana; al móvil no (${porQue}).`;
  } catch (err) {
    return `Aviso NO mandado: ${(err as Error)?.message ?? err}`;
  }
}

/** Lo que se aprueba desde aquí queda igual que aprobado con el botón de la app. */
async function aprobar(db: FirebaseFirestore.Firestore, fuente: FuenteDeDatos, coachUid: string, id: string, nota: string, escribir: boolean, sinAviso = false): Promise<void> {
  const snap = await db.collection('aiProposals').doc(id).get();
  if (!snap.exists) throw new Error(`No existe la propuesta ${id}.`);
  const p = { id: snap.id, ...(snap.data() as object) } as AiProposal;
  if (p.status !== 'proposed') throw new Error(`La propuesta ${id} está «${p.status}»: solo se aprueban las pendientes.`);
  const ahora = new Date().toISOString();
  const decision = await aplicarPropuesta(p, lectorDeServidor(fuente), { coachUid, ahora });
  if (decision.ok === false) throw new Error(`No se puede aplicar: ${decision.motivo}`);
  decir(`Propuesta ${id} · ${p.kind} · ${p.athleteId}\n«${p.summary}»`);
  decir(`Operaciones (${decision.operaciones.length}): ${decision.operaciones.map(o => o.tipo).join(', ')}`);
  const aviso = sinAviso ? null : avisoAlAprobar(p, ahora);
  if (!escribir) {
    decir('\n── EN SECO: no se ha aplicado. Detalle de lo que se escribiría: ──');
    decir(recorta(JSON.stringify(decision.operaciones, null, 1), 12000));
    decir(aviso ? `\nAl aplicar se avisaría a ${p.athleteId}: «${aviso.aviso.title}» — ${aviso.aviso.body}` : '\nAl aplicar no se avisa al atleta (este tipo de propuesta no avisa).');
    return;
  }
  const ejec = await ejecutarEnServidor(db, decision.operaciones);
  const resultEntityId = decision.resultEntityId ?? (decision.resultEntityRef ? ejec.refs[decision.resultEntityRef] : undefined);
  const notaLimpia = nota.trim();
  await snap.ref.set({
    status: 'approved', reviewedAt: ahora, aplicadaEn: ahora,
    autor: p.autor ?? 'asistente', politica: p.politica ?? 'proponer',
    snapshotAntes: [...decision.snapshotAntes, ...ejec.creados],
    ...(resultEntityId ? { resultEntityId } : {}),
    ...(notaLimpia ? { expediente: { datos: '', huecos: '', preguntas: [], esperado: '', ...p.expediente, notaAlAprobar: notaLimpia } } : {}),
  }, { merge: true });
  await fuente.appendDossierFacts(p.athleteId, [{
    at: ahora, kind: 'aprobacion', text: notaLimpia ? `${p.summary} — ${notaLimpia}` : p.summary, proposalId: p.id, chatId: p.chatId,
  }]);
  decir(`\nAPLICADA${resultEntityId ? ` (id de lo creado: ${resultEntityId})` : ''}. Se puede deshacer desde Propuestas en la app.`);
  if (aviso) decir(await mandarAviso(db, getMessaging(getApps().find(a => a.name === '[DEFAULT]')) as unknown as Mensajeria, aviso));
}

async function rechazar(db: FirebaseFirestore.Firestore, id: string, motivo: string, escribir: boolean): Promise<void> {
  const snap = await db.collection('aiProposals').doc(id).get();
  if (!snap.exists) throw new Error(`No existe la propuesta ${id}.`);
  const p = { id: snap.id, ...(snap.data() as object) } as AiProposal;
  if (p.status !== 'proposed') throw new Error(`La propuesta ${id} está «${p.status}»: solo se rechazan las pendientes.`);
  const ahora = new Date().toISOString();
  const limpio = motivo.trim();
  const cambio = {
    status: 'rejected', reviewedAt: ahora,
    ...(limpio ? { comentarios: [...(p.comentarios ?? []), { at: ahora, text: `Rechazada: ${limpio}` }] } : {}),
  };
  if (!escribir) { decir(`EN SECO: se rechazaría «${p.summary}»${limpio ? ` con el motivo «${limpio}»` : ''}.`); return; }
  await snap.ref.set(cambio, { merge: true });
  decir(`RECHAZADA «${p.summary}».`);
}

async function pendientes(db: FirebaseFirestore.Firestore, email?: string): Promise<void> {
  const snap = await db.collection('aiProposals').where('status', '==', 'proposed').get();
  const lista = snap.docs.map(d => ({ id: d.id, ...(d.data() as object) } as AiProposal))
    .filter(p => !email || p.athleteId.toLowerCase() === email.toLowerCase())
    .sort((a, b) => a.athleteId.localeCompare(b.athleteId) || a.createdAt.localeCompare(b.createdAt));
  if (lista.length === 0) { decir('No hay propuestas pendientes.'); return; }
  for (const p of lista) decir(`${p.id} · ${p.athleteId} · ${p.kind} · ${p.createdAt.slice(0, 10)} · ${p.summary}`);
}

/** Clips guarda las fechas como Timestamp de Firestore; los vídeos viejos, como número. */
const aMilis = (x: unknown): number => (typeof x === 'number' ? x : (x as { toMillis?: () => number } | null)?.toMillis?.() ?? 0);

interface VideoDeClips {
  id: string; title?: string; createdAt?: unknown; durationSec?: number | null; status?: string; archived?: boolean;
  clientId?: string | null; athleteEmail?: string | null;
  ai?: { summary?: string; keyPoints?: string[]; tasks?: string[] } | null;
  spokenTasks?: { text: string; t: number }[];
}

const fechaDe = (v: VideoDeClips) => (aMilis(v.createdAt) ? isoLocal(new Date(aMilis(v.createdAt))) : '¿fecha?');
const cabeceraDe = (v: VideoDeClips) =>
  `${fechaDe(v)} · ${v.title ?? '(sin título)'} · ${v.durationSec ? `${Math.round(v.durationSec / 60)} min` : '¿duración?'} · ${v.status ?? ''} · ${v.athleteEmail ?? 'SIN ATLETA ASIGNADO'} · id ${v.id}`;

async function loQueDijo(db: FirebaseFirestore.Firestore, videoId: string): Promise<string> {
  const t = await db.collection('videos').doc(videoId).collection('transcript').doc('main').get();
  return t.exists ? String((t.data() as { fullText?: string }).fullText ?? '') : '';
}

const minuto = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** La transcripción trozo a trozo, con el segundo en que empieza cada uno
 *  («[9:30 · 570 s] ahora el press…»). Vacía si el vídeo no guarda los trozos. */
export function transcripcionConTiempos(trozos: unknown): string {
  if (!Array.isArray(trozos)) return '';
  return (trozos as { start?: unknown; text?: unknown }[])
    .filter(s => Number.isFinite(Number(s?.start)) && typeof s?.text === 'string' && s.text.trim())
    .map(s => `[${minuto(Number(s.start))} · ${Math.floor(Number(s.start))} s] ${String(s.text).trim()}`)
    .join('\n');
}

async function enseñarVideo(db: FirebaseFirestore.Firestore, v: VideoDeClips, maxTexto: number, conTiempos = false): Promise<void> {
  decir(`## ${cabeceraDe(v)}`);
  if (v.spokenTasks?.length) decir(`Tareas que Dani dijo en voz alta:\n${v.spokenTasks.map(t => `- ${t.text} (min ${minuto(t.t)} · ${Math.floor(t.t)} s)`).join('\n')}`);
  if (v.ai?.summary) decir(`Resumen: ${v.ai.summary}`);
  if (v.ai?.keyPoints?.length) decir(`Puntos clave:\n${v.ai.keyPoints.map(k => `- ${k}`).join('\n')}`);
  if (v.ai?.tasks?.length) decir(`Tareas del resumen:\n${v.ai.tasks.map(t => `- ${t}`).join('\n')}`);
  if (conTiempos) {
    const t = await db.collection('videos').doc(v.id).collection('transcript').doc('main').get();
    const porTrozos = t.exists ? transcripcionConTiempos((t.data() as { segments?: unknown }).segments) : '';
    if (porTrozos) { decir(`Lo que dijo Dani, con el minuto de cada trozo (aproximado):\n${porTrozos}\n`); return; }
    decir('(este vídeo no guarda los trozos con su minuto: va el texto seguido)');
  }
  const dicho = await loQueDijo(db, v.id);
  decir(dicho ? `Lo que dijo Dani:\n${recorta(dicho, maxTexto)}\n` : '(sin transcripción)\n');
}

/** El feedback hablado de Dani en Clips. Tres formas:
 *    clips <email>         los vídeos asignados a ese atleta, con lo que dijo;
 *    clips recientes       los últimos vídeos, estén asignados o no (para emparejarlos a mano);
 *    clips video <id>      un vídeo entero. */
async function clips(args: string[], cuantos: number, completo: boolean, conTiempos = false): Promise<void> {
  const db = abrirClips();
  const leer = (docs: FirebaseFirestore.QueryDocumentSnapshot[]): VideoDeClips[] => docs.map(d => ({ id: d.id, ...(d.data() as object) }));
  const porFecha = (a: VideoDeClips, b: VideoDeClips) => aMilis(b.createdAt) - aMilis(a.createdAt);

  if (args[0] === 'video') {
    if (!args[1]) throw new Error('Falta el id del vídeo.');
    const d = await db.collection('videos').doc(args[1]).get();
    if (!d.exists) throw new Error(`Clips no tiene el vídeo ${args[1]}.`);
    await enseñarVideo(db, { id: d.id, ...(d.data() as object) }, Number.MAX_SAFE_INTEGER, conTiempos);
    return;
  }
  if (args[0] === 'recientes') {
    const todos = leer((await db.collection('videos').get()).docs).filter(v => !v.archived).sort(porFecha).slice(0, cuantos);
    decir(`# Últimos ${todos.length} vídeos de Clips\n`);
    for (const v of todos) {
      const dicho = await loQueDijo(db, v.id);
      decir(`- ${cabeceraDe(v)}\n  ${dicho ? `«${recorta(dicho.replace(/\s+/g, ' '), completo ? 2000 : 240)}»` : '(sin transcripción)'}`);
    }
    return;
  }

  const correo = (args[0] ?? '').toLowerCase();
  if (!correo.includes('@')) throw new Error('Uso: clips <email> | clips recientes | clips video <id>');
  const porId = new Map<string, VideoDeClips>();
  for (const v of leer((await db.collection('videos').where('athleteEmail', '==', correo).get()).docs)) porId.set(v.id, v);
  // Los vídeos anteriores al campo `athleteEmail` solo llevan el cliente.
  const clientes = await db.collection('clients').where('enFormaEmail', '==', correo).get();
  for (const c of clientes.docs) for (const v of leer((await db.collection('videos').where('clientId', '==', c.id).get()).docs)) porId.set(v.id, v);

  const videos = [...porId.values()].filter(v => !v.archived).sort(porFecha);
  if (videos.length === 0) { decir(`Clips no tiene vídeos asignados a ${correo}. Prueba «clips recientes»: puede haber vídeos suyos sin asignar.`); return; }
  decir(`# Clips de ${correo}: ${videos.length} vídeo${videos.length === 1 ? '' : 's'} (se enseñan los ${Math.min(cuantos, videos.length)} últimos)\n`);
  for (const v of videos.slice(0, cuantos)) await enseñarVideo(db, v, completo ? Number.MAX_SAFE_INTEGER : 5000);
}

// ── candidatos: el motor de selección del editor de mesociclos ──────────────

/** Los grupos que el motor conoce. Salen del tipo: no se quedan atrás si se añade uno. */
export const GRUPOS_MUSCULARES = Object.keys(MUSCLE_LABELS) as MuscleGroup[];
export const esGrupoMuscular = (g: string): g is MuscleGroup => (GRUPOS_MUSCULARES as string[]).includes(g);

/** Lo que hay que evitar: lo de `--vetados` más lo que el atleta dijo en el alta que odia. */
export function vetadosDe(bandera: string | true | undefined, alta: Pick<OnboardingData, 'hatedExercises'> | null): string[] {
  return [...(typeof bandera === 'string' ? bandera.split(',') : []), ...(alta?.hatedExercises ?? [])]
    .map(v => v.trim()).filter(Boolean);
}

type Candidato = ReturnType<typeof ordenarCandidatos>[number];

/** Un candidato en una línea: cuántas veces lo programa Dani, con qué esquema
 *  y por qué sí o por qué no para este atleta. */
export function lineaDeCandidato(c: Candidato): string {
  const d = esquemaPorDefecto(c.ejercicio);
  const esquema = c.perfil
    ? `${c.perfil.series ?? '?'}×${c.perfil.reps ?? d.reps} · RIR ${c.perfil.rir ?? d.rir} · ${c.perfil.descansoSeg ?? d.restSeconds}s`
    : `${d.reps} · RIR ${d.rir} · ${d.restSeconds}s (por defecto)`;
  const rotacion = c.bloquesSeguidos >= BLOQUES_PARA_ROTAR ? `ROTAR (${c.bloquesSeguidos} bloques seguidos)`
    : c.bloquesSeguidos ? `${c.bloquesSeguidos} bloque(s) seguidos` : 'no lo ha hecho';
  const marcas = [c.vetado ? 'VETADO' : '', c.compatible ? '' : 'SIN SU MATERIAL', rotacion].filter(Boolean).join(' · ');
  return `- ${c.ejercicio.name} · Dani ×${c.perfil?.veces ?? 0} · ${esquema} · ${marcas}`;
}

async function principal(): Promise<void> {
  const { posicionales, banderas } = leerArgumentos(process.argv.slice(2));
  const [orden, ...resto] = posicionales;
  const escribir = banderas.escribir === true;

  if (!orden || orden === 'ayuda') {
    decir('Órdenes: tools [texto] · esquema <tool> · contexto [prompt|doctrina|perfil|instrucciones] · guion <tarea> <email> · tool <nombre> \'<json>\' [--escribir] · pendientes [email] · aprobar <id> [--nota "…"] [--sin-aviso] [--escribir] · rechazar <id> "<motivo>" [--escribir] · clips <email>|recientes|video <id> [--n 5] [--completo]');
    return;
  }
  if (orden === 'tools') {
    const filtro = (resto[0] ?? '').toLowerCase();
    for (const t of TOOL_DEFINITIONS) {
      if (filtro && !`${t.name} ${t.description}`.toLowerCase().includes(filtro)) continue;
      decir(`${t.name} — ${recorta(t.description, 220)}`);
    }
    return;
  }
  if (orden === 'esquema') {
    const t = TOOL_DEFINITIONS.find(x => x.name === resto[0]);
    if (!t) throw new Error(`No existe la tool «${resto[0]}». Mira «tools».`);
    decir(`${t.name}\n${t.description}\n\n${JSON.stringify(t.input_schema, null, 1)}`);
    return;
  }
  if (orden === 'clips') {
    await clips(resto, Number(banderas.n) || (resto[0] === 'recientes' ? 10 : 5), banderas.completo === true, banderas.tiempos === true);
    return;
  }

  const db = abrirEnForma();
  const coachUid = await uidDelCoach(db);
  const real = fuenteAdmin(db, coachUid);

  if (orden === 'contexto') {
    const parte = resto[0];
    const [doctrina, instrucciones, landmarks, rutinas, ejercicios] = await Promise.all([
      leerDoctrina(db, DOCTRINA_DEFAULTS), leerInstruccionesFijas(db), real.getVolumeLandmarks(), real.getWorkouts(), real.getExercises(),
    ]);
    const bloques: Record<string, string> = {
      prompt: SYSTEM_PROMPT,
      doctrina: buildDoctrinaBlock(doctrina.entrenamiento, doctrina.nutricion, landmarks),
      perfil: renderPerfilProgramacion(rutinas, ejercicios),
      instrucciones: instrucciones.trim() ? `# INSTRUCCIONES FIJAS DE DANI (mandan sobre todo lo demás)\n${instrucciones.trim()}` : '# INSTRUCCIONES FIJAS DE DANI\n(no hay ninguna escrita)',
    };
    if (parte && !bloques[parte]) throw new Error(`Parte desconocida: ${parte}. Vale: ${Object.keys(bloques).join(', ')}.`);
    decir((parte ? [bloques[parte]] : Object.values(bloques)).join('\n\n════════════════════════════════════════\n\n'));
    decir(`\nFecha de hoy: ${hoyIsoLocal()}.`);
    return;
  }
  if (orden === 'guion') {
    const delClip = resto[0] === ID_GUION_DEL_CLIP;
    const tarea = TAREAS.find(t => t.id === resto[0]);
    if ((!tarea && !delClip) || !resto[1]) throw new Error(`Uso: guion <${[...TAREAS.map(t => t.id), ID_GUION_DEL_CLIP].join('|')}> <email> [idDelVídeo]`);
    const perfil = await real.getUserProfileByEmail(resto[1]);
    if (!perfil) throw new Error(`No existe ningún cliente con email ${resto[1]}.`);
    if (delClip || !tarea) { decir(guionDelClip(perfil.displayName ?? resto[1], perfil.email, resto[2])); return; }
    decir(tarea.prompt(perfil.displayName ?? resto[1], perfil.email));
    return;
  }
  if (orden === 'candidatos') {
    // El MISMO motor que «generar rutinas» del editor de mesociclos: ordena el
    // catálogo de un grupo por lo que el atleta puede hacer (material), lo que
    // tiene vetado, lo que toca rotar y cuántas veces lo programa Dani.
    const [email, grupo] = resto;
    if (!email || !grupo) throw new Error('Uso: candidatos <email> <grupo> [--n 10] [--vetados "press militar,búlgara"]');
    // El grupo se comprueba ANTES de leer nada: una errata no cuesta un catálogo.
    if (!esGrupoMuscular(grupo)) throw new Error(`«${grupo}» no es un grupo muscular. Claves válidas: ${GRUPOS_MUSCULARES.join(', ')}.`);
    // No pasa por el despachador, así que la puerta del consentimiento se pone
    // aquí: usa su material, lo que odia y su historial. Sin su sí, no se lee.
    const alta = await real.getOnboarding(email);
    const estado = estadoConsentimiento(alta);
    if (estado !== 'aceptado') { decir(motivoParaElCoach(estado, aliasDeAtleta(undefined, email))); return; }
    const [catalogo, rutinas, logs] = await Promise.all([real.getExercises(), real.getWorkouts(), real.getWorkoutLogs(email)]);
    const vetados = vetadosDe(banderas.vetados, alta);
    const material = alta?.equipment ?? [];
    const lista = ordenarCandidatos({ grupo, trozos: [], catalogo, rutinasDelCoach: rutinas, materialDelAtleta: material, logsDelAtleta: logs, vetados });
    if (lista.length === 0) throw new Error(`El catálogo no tiene ejercicios de «${grupo}».`);
    decir(`# Candidatos de ${grupo} para ${email} (motor del editor) · material del alta: ${material.length ? material.join(', ') : 'sin rellenar, no se filtra'} · vetados: ${vetados.join(', ') || 'ninguno'}`);
    for (const c of lista.slice(0, Number(banderas.n) || 10)) decir(lineaDeCandidato(c));
    return;
  }
  if (orden === 'pendientes') { await pendientes(db, resto[0]); return; }
  if (orden === 'rechazar') {
    if (!resto[0]) throw new Error('Falta el id de la propuesta.');
    await rechazar(db, resto[0], resto[1] ?? '', escribir);
    return;
  }

  const apuntes: Apunte[] = [];
  const fuente = escribir ? real : fuenteEnSeco(real, apuntes);
  usarFuenteDeDatos(fuente);

  if (orden === 'aprobar') {
    if (!resto[0]) throw new Error('Falta el id de la propuesta.');
    await aprobar(db, fuente, coachUid, resto[0], typeof banderas.nota === 'string' ? banderas.nota : '', escribir, banderas['sin-aviso'] === true);
    return;
  }
  if (orden === 'tool') {
    const nombre = resto[0];
    if (!TOOL_DEFINITIONS.some(t => t.name === nombre)) throw new Error(`No existe la tool «${nombre}». Mira «tools».`);
    const { content, isError } = await executeTool(nombre, leerEntrada(resto[1]), `claude-code_${hoyIsoLocal()}`);
    decir(content);
    if (isError) process.exitCode = 2;
    enseñarApuntes(apuntes);
    if (!escribir) await ensayarAprobacion(apuntes, fuente, coachUid);
    return;
  }
  throw new Error(`Orden desconocida: ${orden}. Prueba «ayuda».`);
}

// Solo corre al ejecutarlo, no al importarlo desde un test.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Firestore deja conexiones abiertas, así que hay que salir a mano; pero solo
  // cuando la salida se ha vaciado: salir antes corta el texto a los 64 KB si va
  // por una tubería (y `contexto` pasa de eso).
  const salir = (codigo: number) => process.stdout.write('', () => process.exit(codigo));
  principal().then(() => salir(Number(process.exitCode ?? 0)), err => { process.stderr.write(`ERROR: ${(err as Error)?.message ?? err}\n`, () => process.exit(1)); });
}
