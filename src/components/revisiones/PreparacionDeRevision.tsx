import React from 'react';
import type { NoCuadra, NotaRevision, PreparacionRevision, ResumenWhatsapp, UltimoClip, UserProfile } from '../../types';
import { diasEntre, sinVerEnElChat, whatsappViejo } from '../../utils/preparacionDeRevision';
import type { NoCuadraCalculado } from '../../utils/contradiccionesDeRevision';
import { urlDelClip } from '../../utils/resumenTecnico';
import { fechaCorta } from '../../utils/trainingWeek';
import { Badge, Button, Card, Icon } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   La preparación de la revisión, en la ficha (29-12-2026)

   Lo que antes solo existía en el chat de quien prepara la revisión y ahora
   se guarda (`preparacionesRevision`): veredicto, lo que pide, WhatsApp, tu
   último vídeo y lo que no cuadra. Todo es SOLO de Dani: la ficha no monta
   nada de esto al presentar (la pantalla se graba para el atleta), y ninguna
   tarjeta nombra quién la preparó.

   Sin dato no hay tarjeta rellena con ceros: «sin preparar» y «sin dato» se
   dicen con esas palabras.
   ═══════════════════════════════════════════════════════════════════════════ */

const CLIPS_URL = (import.meta.env.VITE_CLIPS_URL as string | undefined) || undefined;

export function haceCuanto(fecha: string, hoy: string): string {
  const d = diasEntre(fecha, hoy);
  return d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
}
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const duracion = (seg: number) => `${Math.floor(seg / 60)}:${String(Math.floor(seg % 60)).padStart(2, '0')}`;

/** Lo que queda sin ver, en palabras: «2 vídeos · 1 audio». */
export function textoSinVer(s: { videos: number; audios: number }): string {
  return [s.videos > 0 ? plural(s.videos, 'vídeo', 'vídeos') : '', s.audios > 0 ? plural(s.audios, 'audio', 'audios') : ''].filter(Boolean).join(' · ');
}

const SOLO_TU = <Badge tone="neutral">Solo tú</Badge>;

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="font-mono text-caption uppercase tracking-[.08em] text-ink-3">{titulo}</p>
      {children}
    </div>
  );
}

// ── Veredicto ───────────────────────────────────────────────────────────────

export function TarjetaVeredicto({ prep, hoy, onPreparar }: {
  prep: PreparacionRevision | null; hoy: string;
  /** Lanza la preparación de este cliente. Sin ella no sale el botón. */
  onPreparar?: () => void;
}) {
  const frases = prep?.veredicto ?? [];
  if (!prep || frases.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-surface border border-dashed border-hairline px-4 py-3">
        <Icon name="fact_check" size="m" className="shrink-0 text-ink-3" />
        <p className="min-w-0 flex-1 basis-56 font-sans text-body-s text-ink-2 text-pretty">
          <span className="font-bold text-ink">Sin preparar.</span> El veredicto, lo que pide y lo que no cuadra salen aquí cuando se prepara su revisión.
        </p>
        {onPreparar && <Button size="s" variant="secondary" icon="fact_check" onClick={onPreparar}>Preparar</Button>}
      </div>
    );
  }
  return (
    <Card
      title="Veredicto"
      subtitle={`Para decidir, no para decírselo. Preparado ${haceCuanto(prep.actualizadaEn.slice(0, 10), hoy)}.`}
      action={SOLO_TU}
      className="flex flex-col gap-3"
    >
      <ol className="m-0 list-none space-y-2 p-0">
        {frases.map((f, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="w-4 shrink-0 text-right font-mono text-label text-ink-3">{i + 1}</span>
            <span className="min-w-0 flex-1 font-sans text-body-s leading-relaxed text-ink text-pretty">{f}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ── Lo que pide (va dentro de «Su cuestionario») ────────────────────────────

export function LoQuePide({ frases }: { frases: string[] }) {
  if (frases.length === 0) return null;
  return (
    <div className="rounded-control border border-accent-line bg-accent/9 px-3 py-2.5">
      <p className="font-mono text-caption uppercase tracking-[.08em] text-accent-ink">Lo que pide</p>
      <ul className="m-0 mt-1 list-none space-y-1 p-0">
        {frases.map((f, i) => <li key={i} className="font-sans text-body-s text-ink text-pretty">{f}</li>)}
      </ul>
    </div>
  );
}

// ── WhatsApp ────────────────────────────────────────────────────────────────

export function TarjetaWhatsapp({ athlete, resumen, hoy, onVistos }: {
  athlete: UserProfile; resumen: ResumenWhatsapp; hoy: string; onVistos: () => void;
}) {
  const sinVer = sinVerEnElChat(resumen);
  const sinDato = resumen.videosSinVer === undefined && resumen.audiosSinOir === undefined;
  const tel = athlete.telefono;
  const numero = tel ? `${tel.prefijo}${tel.numero}`.replace(/[^\d]/g, '') : '';
  const viejo = whatsappViejo(resumen, hoy);
  return (
    <Card
      title="WhatsApp"
      subtitle={`Resumen del ${fechaCorta(resumen.fecha)} · ${haceCuanto(resumen.fecha, hoy)}`}
      action={viejo ? <Badge tone="warning">Puede estar viejo</Badge> : SOLO_TU}
      className="flex flex-col gap-4"
    >
      {resumen.cuenta.length > 0 && (
        <Bloque titulo="Lo que cuenta">
          <ul className="m-0 list-none space-y-1.5 p-0">
            {resumen.cuenta.map((c, i) => <li key={i} className="font-sans text-body-s leading-relaxed text-ink text-pretty">{c}</li>)}
          </ul>
        </Bloque>
      )}
      {resumen.compromisos.length > 0 && (
        <Bloque titulo="Se comprometió a">
          <ul className="m-0 list-none space-y-1.5 p-0">
            {resumen.compromisos.map((c, i) => (
              <li key={i} className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 font-sans text-body-s text-ink text-pretty">{c.texto}</span>
                {c.estado && <span className="shrink-0 font-mono text-caption text-ink-2">{c.estado}</span>}
              </li>
            ))}
          </ul>
        </Bloque>
      )}
      <Bloque titulo="Sin ver en su chat">
        {sinVer ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex min-w-0 flex-1 basis-40 items-center gap-2 font-mono text-label text-ink">
              <Icon name="videocam" size="s" className="shrink-0 text-warning" />
              {textoSinVer(sinVer)}
            </span>
            {numero && (
              <Button size="s" variant="ghost" icon="open_in_new" onClick={() => window.open(`https://wa.me/${numero}`, '_blank', 'noopener')}>
                Abrir su chat
              </Button>
            )}
            <Button size="s" variant="secondary" icon="check" onClick={onVistos}>Ya los he visto</Button>
          </div>
        ) : (
          <p className="font-sans text-body-s text-ink-2">
            {resumen.vistosEn
              ? `Vistos el ${fechaCorta(resumen.vistosEn.slice(0, 10))}.`
              : sinDato ? 'Sin dato: el resumen no dice cuántos vídeos y audios hay pendientes.' : 'Nada pendiente.'}
          </p>
        )}
        {sinVer && sinVer.audios > 0 && (
          <p className="font-sans text-caption text-ink-3">Los audios no se abren desde aquí: escucharlos los marca como oídos.</p>
        )}
      </Bloque>
    </Card>
  );
}

// ── Tu último vídeo ─────────────────────────────────────────────────────────

const MAXIMO_DE_PROMESAS = 4;

export function TarjetaClip({ clip, notas, hoy }: { clip: UltimoClip; notas: readonly NotaRevision[]; hoy: string }) {
  const url = urlDelClip(clip.videoId, CLIPS_URL);
  const promesas = notas
    .filter(n => n.tipo === 'promesa' && n.estado === 'abierta')
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, MAXIMO_DE_PROMESAS);
  return (
    <Card
      title="Tu último vídeo"
      subtitle={`Clip del ${fechaCorta(clip.fecha)}${clip.duracionSeg ? ` · ${duracion(clip.duracionSeg)}` : ''} · ${haceCuanto(clip.fecha, hoy)}`}
      action={url
        ? <Button size="s" variant="ghost" icon="play_circle" onClick={() => window.open(url, '_blank', 'noopener')}>Ver el clip</Button>
        : SOLO_TU}
      className="flex flex-col gap-4"
    >
      <Bloque titulo="Le dijiste">
        <ul className="m-0 list-none space-y-1.5 p-0">
          {clip.leDijiste.map((c, i) => <li key={i} className="font-sans text-body-s leading-relaxed text-ink text-pretty">{c}</li>)}
        </ul>
      </Bloque>
      {promesas.length > 0 && (
        <Bloque titulo="Prometiste cambiar">
          <ul className="m-0 list-none space-y-1.5 p-0">
            {promesas.map(n => (
              <li key={n.id} className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 font-sans text-body-s text-ink text-pretty">{n.texto}</span>
                <span className="shrink-0 font-mono text-caption text-ink-2">abierta desde el {fechaCorta(n.fecha)}</span>
              </li>
            ))}
          </ul>
          <p className="font-sans text-caption text-ink-3">Se marcan como hechas en El detalle, en tus notas.</p>
        </Bloque>
      )}
    </Card>
  );
}

// ── No cuadra ───────────────────────────────────────────────────────────────

export function TarjetaNoCuadra({ guardadas, calculadas }: { guardadas: readonly NoCuadra[]; calculadas: readonly NoCuadraCalculado[] }) {
  const filas: { id: string; fila: NoCuadra }[] = [
    ...guardadas.map((fila, i) => ({ id: `g${i}`, fila })),
    ...calculadas.map(fila => ({ id: fila.id, fila })),
  ];
  if (filas.length === 0) return null;
  return (
    <Card title="No cuadra" subtitle="Lo que dice frente a lo que hay." action={SOLO_TU} className="flex flex-col gap-1">
      <ul className="m-0 list-none divide-y divide-hairline p-0">
        {filas.map(({ id, fila }) => (
          <li key={id} className="flex items-start gap-2 py-2.5 first:pt-0 last:pb-0">
            <Icon name="swap_horiz" size="s" className="mt-0.5 shrink-0 text-warning" />
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-body-s leading-relaxed text-ink text-pretty">
                <span className="font-bold">{fila.dice}</span>
                <span className="text-ink-3"> · </span>
                {fila.hay}
              </span>
              {fila.nota && <span className="mt-0.5 block font-sans text-caption text-ink-2 text-pretty">{fila.nota}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Lo que falta por saber, en una línea: sin dato no es «nada que ver». */
export function SinDatosDe({ faltan }: { faltan: string[] }) {
  if (faltan.length === 0) return null;
  return (
    <p className="font-sans text-caption text-ink-3">
      Sin datos de {faltan.join(' ni de ')}. Salen al ponerte al día de su chat y al sacar las tareas del vídeo.
    </p>
  );
}
