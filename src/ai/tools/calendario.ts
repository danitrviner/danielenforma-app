// Calendario de revisiones: qué día de la semana revisa el coach a cada
// cliente (`UserProfile.diaRevision`, lunes si no se ha elegido) y cuándo le
// toca la próxima. Solo lectura. La regla del ciclo es la de la app
// (utils/cicloRevision.ts): se abre 3 días antes y caduca el día después.
import { getAllUserProfiles, getResponsesForAthlete } from './datos.js';
import { aliasDeAtleta } from '../consentimientoIA.js';
import { enPausa, normalizarDiaRevision } from '../../utils/cicloRevision.js';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek.js';
import type { UserProfile } from '../../types.js';
import { toResult } from './comunes.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const diaDeLaFecha = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());

/** Primera fecha igual o posterior a `desde` que cae en ese día de la semana. */
export function proximaFechaDeRevision(desde: string, diaRevision?: number | null): string {
  const dia = normalizarDiaRevision(diaRevision);
  return addDays(desde, (dia - diaDeLaFecha(desde) + 7) % 7);
}

export type FiltroDeDia =
  | { ok: true; dia: number | null; fecha: string | null }
  | { ok: false; error: string };

/** «martes», «hoy», «mañana» o una fecha YYYY-MM-DD. Vacío = sin filtro. */
export function leerDia(crudo: unknown, hoy: string): FiltroDeDia {
  if (crudo == null || crudo === '') return { ok: true, dia: null, fecha: null };
  if (typeof crudo !== 'string') return { ok: false, error: '«dia» debe ser un texto' };
  const t = sinTildes(crudo);
  if (t === 'hoy') return { ok: true, dia: diaDeLaFecha(hoy), fecha: hoy };
  if (t === 'manana') { const f = addDays(hoy, 1); return { ok: true, dia: diaDeLaFecha(f), fecha: f }; }
  if (esFecha(t)) return { ok: true, dia: diaDeLaFecha(t), fecha: t };
  const i = DIAS.findIndex(d => sinTildes(d) === t);
  if (i >= 0) return { ok: true, dia: i, fecha: null };
  return { ok: false, error: `No entiendo el día «${crudo}»: usa lunes…domingo, hoy, mañana o una fecha YYYY-MM-DD.` };
}

export interface FilaDeCalendario {
  name: string;
  email: string;
  estado: string;
  diaRevision: string;
  /** Sin día elegido en su ficha: vale la regla por defecto (lunes). */
  diaPorDefecto: boolean;
  proximaRevision: string;
  seAbre: string;
  caduca: string;
  enPausa: boolean;
  pausa: UserProfile['pausaRevisiones'] | null;
}

/** Las filas del calendario, sin tocar la base de datos. */
export function filasDelCalendario(e: {
  hoy: string;
  perfiles: UserProfile[];
  dia?: number | null;
  /** Con fecha, la revisión que se mira es la de ese día y no la próxima desde hoy. */
  fecha?: string | null;
  cliente?: string;
}): FilaDeCalendario[] {
  const busca = e.cliente ? sinTildes(e.cliente) : '';
  return e.perfiles
    .filter(p => p.role === 'client')
    .filter(p => { const s = p.estadoCrm ?? 'activo'; return s === 'activo' || s === 'pausado'; })
    .filter(p => e.dia == null || normalizarDiaRevision(p.diaRevision) === e.dia)
    .filter(p => !busca || sinTildes(p.displayName ?? '').includes(busca) || p.email.toLowerCase().includes(busca))
    .map(p => {
      const proxima = proximaFechaDeRevision(e.fecha ?? e.hoy, p.diaRevision);
      const seAbre = addDays(proxima, -3);
      return {
        name: aliasDeAtleta(p.displayName, p.email),
        email: p.email,
        estado: p.estadoCrm ?? 'activo',
        diaRevision: DIAS[normalizarDiaRevision(p.diaRevision)],
        diaPorDefecto: !Number.isInteger(p.diaRevision),
        proximaRevision: proxima,
        seAbre,
        caduca: addDays(proxima, 1),
        enPausa: enPausa(seAbre, p.pausaRevisiones),
        pausa: p.pausaRevisiones ?? null,
      };
    })
    .sort((a, b) => a.proximaRevision.localeCompare(b.proximaRevision) || a.name.localeCompare(b.name));
}

export async function getCalendarioRevisiones(input: { dia?: unknown; cliente?: unknown }): Promise<string> {
  const hoy = hoyIsoLocal();
  const filtro = leerDia(input.dia, hoy);
  if (filtro.ok === false) return toResult({ error: filtro.error });
  const cliente = typeof input.cliente === 'string' ? input.cliente.trim() : '';

  const filas = filasDelCalendario({ hoy, perfiles: await getAllUserProfiles(), dia: filtro.dia, fecha: filtro.fecha, cliente });

  // ¿Ha mandado ya la revisión de ese ciclo? Solo tiene sentido con la ventana abierta.
  const conEnvio = await Promise.all(filas.map(async f => {
    if (f.seAbre > hoy) return { ...f, revisionEnviada: null as boolean | null };
    const rs = await getResponsesForAthlete(f.email).catch(() => []);
    const enviada = rs.some(r => { const d = (r.submittedAt ?? '').slice(0, 10); return d >= f.seAbre && d <= f.caduca; });
    return { ...f, revisionEnviada: enviada };
  }));

  const porDia: Record<string, number> = {};
  for (const f of conEnvio) porDia[f.diaRevision] = (porDia[f.diaRevision] ?? 0) + 1;

  return toResult({
    hoy,
    filtro: { dia: filtro.dia == null ? null : DIAS[filtro.dia], fecha: filtro.fecha, cliente: cliente || null },
    nota: 'diaRevision es el día en que Dani revisa a ese cliente; diaPorDefecto=true significa que no se ha elegido día en su ficha y vale el lunes. La revisión se abre 3 días antes (seAbre) y caduca el día después. revisionEnviada=null: la ventana aún no se ha abierto. Solo clientes activos o pausados.',
    total: conEnvio.length,
    porDia,
    clientes: conEnvio,
  });
}
