import type { AsuntoSoloTu, NoCuadra, PreparacionRevision, ResumenWhatsapp, TipoSoloTu, UltimoClip } from '../types.js';
import { addDays } from './trainingWeek.js';

/* ═══════════════════════════════════════════════════════════════════════════
   La preparación de la revisión (29-12-2026) — leerla y limpiarla.

   Puro. Dos mitades:
     · `leerPreparacion`: lo que llega de la tool (texto libre de quien
       prepara) se recorta y se valida ANTES de guardarse. Los límites son a
       propósito: tres frases de veredicto, cinco líneas de WhatsApp. Lo que
       no cabe ahí no es un resumen.
     · los selectores que usa la pantalla: qué preparación es la del ciclo y
       cuál es el último resumen de WhatsApp o clip que se conoce (pueden
       haberse guardado en el ciclo anterior: «ponerse al día» un jueves cae
       en el ciclo que se revisó el lunes).
   ═══════════════════════════════════════════════════════════════════════════ */

export const LIMITES = {
  veredicto: { n: 3, largo: 280 },
  loQuePide: { n: 4, largo: 200 },
  noCuadra: { n: 5, largo: 160 },
  soloTu: { n: 6, largo: 160 },
  whatsappCuenta: { n: 5, largo: 200 },
  whatsappCompromisos: { n: 5, largo: 160 },
  clip: { n: 3, largo: 200 },
} as const;

/** A partir de cuántos días un resumen de WhatsApp se marca como viejo. */
export const DIAS_WHATSAPP_VIEJO = 3;

const TIPOS_SOLO_TU: readonly TipoSoloTu[] = ['clinico', 'dinero', 'renovacion', 'otro'];
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ES_ID_DE_VIDEO = /^[A-Za-z0-9_-]{4,64}$/;

const limpio = (x: unknown): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '');
const fechaValida = (x: unknown, hoy: string): x is string => typeof x === 'string' && ES_FECHA.test(x) && !Number.isNaN(Date.parse(x)) && x <= hoy;

function frases(x: unknown, campo: string, lim: { n: number; largo: number }, issues: string[]): string[] {
  if (!Array.isArray(x)) { issues.push(`«${campo}» es una lista de frases.`); return []; }
  const lista = x.map(limpio).filter(Boolean);
  if (lista.length > lim.n) issues.push(`«${campo}»: ${lim.n} como mucho (van ${lista.length}). Quédate con lo que cambia una decisión.`);
  const larga = lista.find(f => f.length > lim.largo);
  if (larga) issues.push(`«${campo}»: cada frase, ${lim.largo} caracteres como mucho («${larga.slice(0, 40)}…» tiene ${larga.length}).`);
  return lista;
}

const contador = (x: unknown, campo: string, issues: string[]): number | undefined => {
  if (x === undefined || x === null) return undefined;      // sin dato ≠ cero
  const n = Number(x);
  if (!Number.isInteger(n) || n < 0 || n > 99) { issues.push(`«${campo}» es un número entero de 0 a 99, o no se manda si no se sabe.`); return undefined; }
  return n;
};

export interface EntradaDePreparacion {
  veredicto?: unknown; lo_que_pide?: unknown; no_cuadra?: unknown; solo_tu?: unknown; whatsapp?: unknown; clip?: unknown;
}

/** Las secciones que trae la entrada, limpias. Las que no trae no aparecen
 *  (y al guardar se conserva lo que hubiera). Una lista vacía SÍ borra. */
export function leerPreparacion(e: EntradaDePreparacion, hoy: string): { secciones: Partial<Omit<PreparacionRevision, 'id' | 'athleteId' | 'ciclo' | 'actualizadaEn'>>; issues: string[] } {
  const issues: string[] = [];
  const secciones: Partial<Omit<PreparacionRevision, 'id' | 'athleteId' | 'ciclo' | 'actualizadaEn'>> = {};

  if (e.veredicto !== undefined) secciones.veredicto = frases(e.veredicto, 'veredicto', LIMITES.veredicto, issues);
  if (e.lo_que_pide !== undefined) secciones.loQuePide = frases(e.lo_que_pide, 'lo_que_pide', LIMITES.loQuePide, issues);

  if (e.no_cuadra !== undefined) {
    const lista = Array.isArray(e.no_cuadra) ? e.no_cuadra as { dice?: unknown; hay?: unknown; nota?: unknown }[] : null;
    if (!lista) issues.push('«no_cuadra» es una lista de { dice, hay, nota? }.');
    else {
      if (lista.length > LIMITES.noCuadra.n) issues.push(`«no_cuadra»: ${LIMITES.noCuadra.n} como mucho. Solo lo que cambia algo.`);
      const out: NoCuadra[] = [];
      for (const x of lista) {
        const dice = limpio(x?.dice), hay = limpio(x?.hay), nota = limpio(x?.nota);
        if (!dice || !hay) { issues.push('Cada «no_cuadra» lleva «dice» (lo que dice él, o lo que dijo Dani) y «hay» (lo que hay en la app).'); continue; }
        if ([dice, hay, nota].some(t => t.length > LIMITES.noCuadra.largo)) issues.push(`«no_cuadra»: cada texto, ${LIMITES.noCuadra.largo} caracteres como mucho.`);
        out.push({ dice, hay, ...(nota ? { nota } : {}) });
      }
      secciones.noCuadra = out;
    }
  }

  if (e.solo_tu !== undefined) {
    const lista = Array.isArray(e.solo_tu) ? e.solo_tu as { tipo?: unknown; titulo?: unknown; detalle?: unknown }[] : null;
    if (!lista) issues.push('«solo_tu» es una lista de { tipo, titulo, detalle? }.');
    else {
      if (lista.length > LIMITES.soloTu.n) issues.push(`«solo_tu»: ${LIMITES.soloTu.n} como mucho.`);
      const out: AsuntoSoloTu[] = [];
      for (const x of lista) {
        const tipo = TIPOS_SOLO_TU.find(t => t === x?.tipo);
        const titulo = limpio(x?.titulo), detalle = limpio(x?.detalle);
        if (!tipo || !titulo) { issues.push(`Cada «solo_tu» lleva «tipo» (${TIPOS_SOLO_TU.join(', ')}) y «titulo».`); continue; }
        if ([titulo, detalle].some(t => t.length > LIMITES.soloTu.largo)) issues.push(`«solo_tu»: cada texto, ${LIMITES.soloTu.largo} caracteres como mucho.`);
        out.push({ tipo, titulo, ...(detalle ? { detalle } : {}) });
      }
      secciones.soloTu = out;
    }
  }

  if (e.whatsapp !== undefined) {
    const w = (e.whatsapp && typeof e.whatsapp === 'object' ? e.whatsapp : {}) as { fecha?: unknown; cuenta?: unknown; compromisos?: unknown; videos_sin_ver?: unknown; audios_sin_oir?: unknown };
    const fecha = w.fecha === undefined ? hoy : w.fecha;
    if (!fechaValida(fecha, hoy)) issues.push('«whatsapp.fecha» va como YYYY-MM-DD (el día en que se leyó el chat) y no puede ser futura.');
    const cuenta = frases(w.cuenta ?? [], 'whatsapp.cuenta', LIMITES.whatsappCuenta, issues);
    const crudos = Array.isArray(w.compromisos) ? w.compromisos as ({ texto?: unknown; estado?: unknown } | string)[] : [];
    if (w.compromisos !== undefined && !Array.isArray(w.compromisos)) issues.push('«whatsapp.compromisos» es una lista de { texto, estado? }.');
    if (crudos.length > LIMITES.whatsappCompromisos.n) issues.push(`«whatsapp.compromisos»: ${LIMITES.whatsappCompromisos.n} como mucho.`);
    const compromisos: ResumenWhatsapp['compromisos'] = [];
    for (const c of crudos) {
      const texto = limpio(typeof c === 'string' ? c : c?.texto), estado = limpio(typeof c === 'string' ? '' : c?.estado);
      if (!texto) continue;
      if ([texto, estado].some(t => t.length > LIMITES.whatsappCompromisos.largo)) issues.push(`«whatsapp.compromisos»: cada texto, ${LIMITES.whatsappCompromisos.largo} caracteres como mucho.`);
      compromisos.push({ texto, ...(estado ? { estado } : {}) });
    }
    const videosSinVer = contador(w.videos_sin_ver, 'whatsapp.videos_sin_ver', issues);
    const audiosSinOir = contador(w.audios_sin_oir, 'whatsapp.audios_sin_oir', issues);
    if (cuenta.length === 0 && compromisos.length === 0 && videosSinVer === undefined && audiosSinOir === undefined) {
      issues.push('«whatsapp» viene vacío: lleva al menos lo que cuenta, un compromiso o cuántos vídeos y audios hay sin ver.');
    }
    if (typeof fecha === 'string') {
      secciones.whatsapp = {
        fecha, cuenta, compromisos,
        ...(videosSinVer !== undefined ? { videosSinVer } : {}), ...(audiosSinOir !== undefined ? { audiosSinOir } : {}),
      };
    }
  }

  if (e.clip !== undefined) {
    const c = (e.clip && typeof e.clip === 'object' ? e.clip : {}) as { video_id?: unknown; fecha?: unknown; duracion_seg?: unknown; le_dijiste?: unknown };
    const videoId = limpio(c.video_id);
    if (!ES_ID_DE_VIDEO.test(videoId)) issues.push('«clip.video_id» es el id del vídeo en Clips.');
    if (!fechaValida(c.fecha, hoy)) issues.push('«clip.fecha» va como YYYY-MM-DD (el día del vídeo) y no puede ser futura.');
    const leDijiste = frases(c.le_dijiste ?? [], 'clip.le_dijiste', LIMITES.clip, issues);
    if (leDijiste.length === 0) issues.push('«clip.le_dijiste» lleva de una a tres líneas con lo que Dani le dijo.');
    const dur = c.duracion_seg === undefined || c.duracion_seg === null ? undefined : Number(c.duracion_seg);
    if (dur !== undefined && (!Number.isFinite(dur) || dur <= 0)) issues.push('«clip.duracion_seg» son los segundos que dura el vídeo.');
    if (typeof c.fecha === 'string') {
      secciones.clip = { videoId, fecha: c.fecha, leDijiste, ...(dur ? { duracionSeg: Math.round(dur) } : {}) } satisfies UltimoClip;
    }
  }

  if (Object.keys(secciones).length === 0 && issues.length === 0) {
    issues.push('No trae ninguna sección: veredicto, lo_que_pide, no_cuadra, solo_tu, whatsapp o clip.');
  }
  return { secciones, issues };
}

/** Lo que se guarda: lo que había, con las secciones nuevas encima. Un asunto
 *  de «solo tú» que ya estaba dado por hecho lo sigue estando si vuelve con el
 *  mismo título. Un resumen de WhatsApp nuevo nace sin «ya los he visto». */
export function fundirPreparacion(
  previa: PreparacionRevision | null,
  base: Pick<PreparacionRevision, 'id' | 'athleteId' | 'ciclo'>,
  secciones: ReturnType<typeof leerPreparacion>['secciones'],
  ahoraIso: string,
): PreparacionRevision {
  const hechos = new Map((previa?.soloTu ?? []).filter(s => s.hechoEn).map(s => [s.titulo.toLowerCase(), s.hechoEn!]));
  const soloTu = secciones.soloTu?.map(s => (hechos.has(s.titulo.toLowerCase()) ? { ...s, hechoEn: hechos.get(s.titulo.toLowerCase()) } : s));
  return {
    ...(previa ?? {}), ...base, ...secciones,
    ...(soloTu ? { soloTu } : {}),
    actualizadaEn: ahoraIso,
  };
}

// ── Lo que usa la pantalla ───────────────────────────────────────────────────

const deAtleta = (preps: readonly PreparacionRevision[], email: string) =>
  preps.filter(p => p.athleteId.toLowerCase() === email.toLowerCase());

/** La preparación de ESTE ciclo (veredicto, lo que pide, no cuadra, solo tú). */
export function preparacionDelCiclo(preps: readonly PreparacionRevision[], email: string, ciclo: string): PreparacionRevision | null {
  return deAtleta(preps, email).find(p => p.ciclo === ciclo) ?? null;
}

/** El último resumen de WhatsApp que se conoce de este cliente, sea del ciclo
 *  que sea, con la preparación que lo guarda (para marcar «ya los he visto»). */
export function ultimoWhatsapp(preps: readonly PreparacionRevision[], email: string): { resumen: ResumenWhatsapp; preparacionId: string } | null {
  const con = deAtleta(preps, email).filter(p => p.whatsapp).sort((a, b) => b.whatsapp!.fecha.localeCompare(a.whatsapp!.fecha) || b.ciclo.localeCompare(a.ciclo));
  return con[0] ? { resumen: con[0].whatsapp!, preparacionId: con[0].id } : null;
}

export function ultimoClip(preps: readonly PreparacionRevision[], email: string): UltimoClip | null {
  const con = deAtleta(preps, email).filter(p => p.clip).sort((a, b) => b.clip!.fecha.localeCompare(a.clip!.fecha));
  return con[0]?.clip ?? null;
}

/** Vídeos y audios de su chat que siguen sin ver. `null` = sin dato o ya vistos. */
export function sinVerEnElChat(w: ResumenWhatsapp | null | undefined): { videos: number; audios: number } | null {
  if (!w || w.vistosEn) return null;
  const videos = w.videosSinVer ?? 0, audios = w.audiosSinOir ?? 0;
  return videos + audios > 0 ? { videos, audios } : null;
}

/** Días naturales entre dos fechas YYYY-MM-DD (0 = el mismo día). */
export function diasEntre(desde: string, hasta: string): number {
  let n = 0;
  for (let d = desde; d < hasta && n < 400; d = addDays(d, 1)) n++;
  return n;
}

export const whatsappViejo = (w: ResumenWhatsapp, hoy: string): boolean => diasEntre(w.fecha, hoy) > DIAS_WHATSAPP_VIEJO;

/** Desde qué ciclo hay que leer para tener la preparación de esta semana y la
 *  anterior de todos (el ciclo que se revisa nunca es de hace más de 6 días). */
export const desdeDeLasPreparaciones = (hoy: string): string => addDays(hoy, -14);
