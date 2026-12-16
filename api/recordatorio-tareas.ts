// Recordatorio de la mañana: lo que Dani le pidió al atleta y vence HOY.
//
// ── Por qué existe ──────────────────────────────────────────────────────────
// El latido diario corre de madrugada (02:00 UTC): sirve para preparar el día,
// no para avisar. Una tarea con fecha («mándame el vídeo el jueves») tiene que
// sonar la mañana de ese día, así que esto va en su propio cron (vercel.json,
// 07:00 UTC = 8 o 9 de la mañana en Madrid).
//
// Una sola consulta para todos los atletas (`tasks` con `dueDate` == hoy) y un
// aviso por atleta aunque le venzan varias. La clave del aviso lleva el día:
// si el cron se dispara dos veces, el segundo no crea ni suena nada.
//
// Sin CORS: no lo llama ningún navegador. Mismo secreto que el latido.
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { timingSafeEqual } from 'node:crypto';
import type { TaskItem } from '../src/types.js';
import { getAdminDb } from './_lib/auth.js';
import { crearAvisoUnaVez } from './_lib/db-admin.js';
import { avisarPorPush, obtenerMensajeria } from './_lib/push.js';
import { recordatoriosDeHoy } from '../src/utils/avisosDeTareas.js';

export const config = { maxDuration: 60 };

const ZONA_DEL_COACH = 'Europe/Madrid';

function hoyEnZona(zona: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(new Date());
}

function secretoValido(recibido: string | undefined, esperado: string): boolean {
  if (!recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') { res.status(405).json({ error: 'Método no permitido' }); return; }

  const secreto = process.env.CRON_SECRET;
  if (!secreto) { res.status(503).json({ error: 'CRON_SECRET no configurado' }); return; }
  const cabecera = req.headers.authorization ?? '';
  if (!secretoValido(cabecera.startsWith('Bearer ') ? cabecera.slice(7) : undefined, secreto)) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const db = await getAdminDb();
  if (!db) { res.status(503).json({ error: 'Sin cuenta de servicio configurada' }); return; }

  const hoy = hoyEnZona(ZONA_DEL_COACH);
  const ahora = new Date().toISOString();
  const enSeco = String(req.query.seco ?? '') === '1';

  let tareas: TaskItem[];
  try {
    const snap = await db.collection('tasks').where('dueDate', '==', hoy).get();
    tareas = snap.docs.map(d => ({ ...(d.data() as Omit<TaskItem, 'id'>), id: d.id }));
  } catch (err) {
    console.error('recordatorio-tareas: no se pudieron leer las tareas', err);
    res.status(500).json({ error: 'No se pudieron leer las tareas' });
    return;
  }

  const plan = recordatoriosDeHoy(tareas, hoy, ahora);
  if (enSeco) {
    res.status(200).json({ hoy, seco: true, avisos: plan.map(a => ({ para: a.aviso.recipientEmail, titulo: a.aviso.title })) });
    return;
  }

  const mensajeria = await obtenerMensajeria();
  let creados = 0;
  let dispositivos = 0;
  const errores: string[] = [];
  for (const a of plan) {
    try {
      // Un atleta que falla no deja sin aviso a los demás.
      if (!(await crearAvisoUnaVez(db, a.clave, a.aviso))) continue;
      creados += 1;
      const push = await avisarPorPush(db, mensajeria, a.aviso.recipientEmail, [{ ...a.aviso, id: a.clave }]);
      dispositivos += push.enviados;
    } catch (err) {
      errores.push(`${a.aviso.recipientEmail}: ${(err as Error)?.message ?? err}`);
    }
  }
  if (errores.length) console.error('recordatorio-tareas: errores', errores);
  res.status(200).json({ hoy, tareasDeHoy: tareas.length, avisos: creados, dispositivos, errores: errores.length });
}
