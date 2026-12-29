/* La preparación de la revisión (29-12-2026): el veredicto, lo que pide, lo
   que no cuadra, lo que solo decide Dani, el resumen de WhatsApp y el último
   clip dejan de vivir solo en el chat de quien prepara la revisión y se
   guardan para que Revisiones los enseñe.

   No pide aprobación porque el atleta no la ve nunca: es criterio de coach,
   como `add_nota_revision`. Lo que sí le llega (cambios, mensajes, la
   respuesta a su cuestionario) sigue yendo por propuesta. */
import { getPreparacionRevision, savePreparacionRevision } from './datos.js';
import { findProfile, toResult } from './comunes.js';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek.js';
import { cicloQueSeRevisa } from '../../utils/colaDeRevisiones.js';
import { fundirPreparacion, leerPreparacion, type EntradaDePreparacion } from '../../utils/preparacionDeRevision.js';
import type { PreparacionRevision } from '../../types.js';

const idDe = (email: string, ciclo: string) => `${email.toLowerCase()}_${ciclo}`;
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const SECCIONES = ['veredicto', 'loQuePide', 'noCuadra', 'soloTu', 'whatsapp', 'clip'] as const;

function paraElAsistente(p: PreparacionRevision) {
  return {
    ciclo: p.ciclo, actualizada: p.actualizadaEn.slice(0, 10),
    ...(p.veredicto ? { veredicto: p.veredicto } : {}),
    ...(p.loQuePide ? { lo_que_pide: p.loQuePide } : {}),
    ...(p.noCuadra ? { no_cuadra: p.noCuadra } : {}),
    ...(p.soloTu ? { solo_tu: p.soloTu.map(s => ({ tipo: s.tipo, titulo: s.titulo, ...(s.detalle ? { detalle: s.detalle } : {}), ...(s.hechoEn ? { hecho_el: s.hechoEn.slice(0, 10) } : {}) })) } : {}),
    ...(p.whatsapp ? {
      whatsapp: {
        fecha: p.whatsapp.fecha, cuenta: p.whatsapp.cuenta, compromisos: p.whatsapp.compromisos,
        ...(p.whatsapp.videosSinVer !== undefined ? { videos_sin_ver: p.whatsapp.videosSinVer } : {}),
        ...(p.whatsapp.audiosSinOir !== undefined ? { audios_sin_oir: p.whatsapp.audiosSinOir } : {}),
        ...(p.whatsapp.vistosEn ? { vistos_el: p.whatsapp.vistosEn.slice(0, 10) } : {}),
      },
    } : {}),
    ...(p.clip ? { clip: { video_id: p.clip.videoId, fecha: p.clip.fecha, le_dijiste: p.clip.leDijiste } } : {}),
  };
}

async function cicloDe(email: string, pedido: unknown, hoy: string): Promise<{ ciclo: string } | { error: string }> {
  const perfil = await findProfile(email);
  if (!perfil) return { error: `No existe ningún cliente con email ${email}` };
  const actual = cicloQueSeRevisa(hoy, perfil.diaRevision);
  if (pedido === undefined || pedido === null || pedido === '') return { ciclo: actual };
  const c = String(pedido);
  // Solo el ciclo que se revisa ahora o el anterior: los ids de más atrás no
  // los lee la pantalla, y uno futuro quedaría huérfano.
  if (!ES_FECHA.test(c) || (c !== actual && c !== addDays(actual, -7))) {
    return { error: `«ciclo» es ${actual} (el que se revisa ahora; es el que se usa si no lo mandas) o ${addDays(actual, -7)} (el anterior).` };
  }
  return { ciclo: c };
}

export async function getPreparacionDeRevision(email: string): Promise<string> {
  const hoy = hoyIsoLocal();
  const c = await cicloDe(email, undefined, hoy);
  if ('error' in c) return toResult({ error: c.error });
  const [actual, anterior] = await Promise.all([
    getPreparacionRevision(idDe(email, c.ciclo)), getPreparacionRevision(idDe(email, addDays(c.ciclo, -7))),
  ]);
  return toResult({
    hoy, ciclo: c.ciclo,
    preparacion: actual ? paraElAsistente(actual) : null,
    ciclo_anterior: anterior ? paraElAsistente(anterior) : null,
    note: 'Es lo que Dani ve en Revisiones junto a los números. Si «preparacion» es null, la revisión de este ciclo está sin preparar. El WhatsApp y el clip del ciclo anterior se siguen enseñando mientras no haya otros más nuevos. Para escribir: guardar_preparacion_revision (solo manda las secciones que cambian).',
  });
}

export async function guardarPreparacionRevision(email: string, input: EntradaDePreparacion & { ciclo?: unknown }): Promise<string> {
  const hoy = hoyIsoLocal();
  const c = await cicloDe(email, input.ciclo, hoy);
  if ('error' in c) return toResult({ guardada: false, issues: [c.error] });
  const { secciones, issues } = leerPreparacion(input, hoy);
  if (issues.length) return toResult({ guardada: false, issues, note: 'No se ha guardado nada. Corrige y vuelve a llamar.' });

  const id = idDe(email, c.ciclo);
  const previa = await getPreparacionRevision(id);
  const prep = fundirPreparacion(previa, { id, athleteId: email.toLowerCase(), ciclo: c.ciclo }, secciones, new Date().toISOString());
  await savePreparacionRevision(prep);
  return toResult({
    guardada: true, ciclo: c.ciclo, secciones: Object.keys(secciones),
    conserva: previa ? SECCIONES.filter(k => previa[k] !== undefined && !(k in secciones)) : [],
    note: 'Guardada. Dani la ve en Revisiones al abrir a este cliente. El atleta no la ve nunca.',
  });
}
