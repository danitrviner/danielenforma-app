import React from 'react';
import { PREGUNTAS_FRECUENTES, type BloqueRespuesta, type PreguntaFrecuente } from '../data/preguntasFrecuentes';
import { Button, Collapsible, Icon } from './ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Preguntas frecuentes del atleta (02-12-2026)

   Se abre desde la sala de espera (PlanEnEsperaScreen): el atleta acaba el
   onboarding y, mientras Dani le monta el plan, puede leer todo lo que los
   clientes suelen preguntar la primera semana. El contenido vive en
   `data/preguntasFrecuentes.ts`; aquí solo se pinta.

   Los temas uno debajo de otro y cada pregunta plegada (Dani eligió esta
   frente a la del buscador, 02-12).
   ═══════════════════════════════════════════════════════════════════════════ */

function Respuesta({ bloques }: { bloques: BloqueRespuesta[] }) {
  return (
    <div className="space-y-2.5 pb-3 pr-6 font-sans text-body-s leading-relaxed text-ink-2 text-pretty">
      {bloques.map((b, i) =>
        typeof b === 'string' ? (
          <p key={i}>{b}</p>
        ) : (
          <ul key={i} className="m-0 space-y-1.5 pl-0 list-none">
            {b.lista.map((item, j) => (
              <li key={j} className="flex gap-2">
                <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

function Pregunta({ p }: { p: PreguntaFrecuente; key?: React.Key }) {
  return (
    <Collapsible
      className="border-b border-hairline last:border-b-0"
      trigger={
        <span className="min-w-0 py-1.5">
          <span className="block font-sans text-body-m font-bold text-ink text-pretty">{p.pregunta}</span>
        </span>
      }
    >
      <Respuesta bloques={p.respuesta} />
    </Collapsible>
  );
}

function Cabecera() {
  return (
    <header className="space-y-2">
      <h1 className="font-display text-title-l font-black uppercase tracking-tight text-ink">Preguntas frecuentes</h1>
      <p className="font-sans text-body-s leading-relaxed text-ink-2 text-pretty">
        Lo que más me preguntáis la primera semana, respondido con calma. Léelo mientras te monto el plan y te ahorrarás
        muchas dudas. Si la tuya no está, escríbeme por WhatsApp.
      </p>
    </header>
  );
}

function PorTemas() {
  return (
    <div className="space-y-6">
      <Cabecera />
      {PREGUNTAS_FRECUENTES.map(t => (
        <section key={t.id} className="space-y-2" aria-labelledby={`faq-${t.id}`}>
          <h2 id={`faq-${t.id}`} className="flex items-center gap-2 font-sans text-caption font-bold uppercase tracking-widest text-accent-ink">
            <Icon name={t.icono} size="s" />
            {t.titulo}
          </h2>
          <div className="rounded-surface border border-hairline bg-surface px-4">
            {t.preguntas.map(p => <Pregunta key={p.id} p={p} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function PreguntasFrecuentes() {
  return <PorTemas />;
}

/* ── La página entera: «Volver», las preguntas y, abajo, el paseo ────────────

   Lo que ve el atleta al terminar el onboarding (sala de espera) y lo que abre
   Perfil › Ajustes › Preguntas frecuentes. El botón del paseo va pegado abajo y
   no al final de la lista: son más de cuarenta preguntas y nadie llega al
   final (Dani, 02-12: «primero las preguntas y abajo el botón de llévame de
   paseo»). */
interface PaginaProps {
  onVolver: () => void;
  /** Abre el paseo por la app. Sin ella, no sale el botón. */
  onPaseo?: () => void;
  /** Por dónde va con el paseo: cambia el texto del botón. */
  estadoDelPaseo?: 'sin-empezar' | 'a-medias' | 'terminado';
}

const TEXTO_DEL_PASEO = {
  'sin-empezar': 'Llévame de paseo por la app',
  'a-medias': 'Seguir el paseo por la app',
  terminado: 'Repetir el paseo por la app',
};

export function PaginaDePreguntas({ onVolver, onPaseo, estadoDelPaseo = 'sin-empezar' }: PaginaProps) {
  return (
    <div className="min-h-screen bg-bg">
      {/* pt: mismo motivo que el resto de cabeceras fijas de la app — sin
          reservar la safe area, «Volver» queda bajo la isla dinámica. */}
      <div className="sticky top-0 z-10 border-b border-hairline bg-bg/95 px-4 pb-3 pt-[calc(0.75rem+var(--safe-top))] backdrop-blur-sm">
        <button
          type="button"
          onClick={onVolver}
          className="flex items-center gap-2 font-sans text-label font-bold uppercase tracking-wider text-ink-2 transition-colors hover:text-accent-ink"
        >
          <Icon name="arrow_back" size="s" />
          Volver
        </button>
      </div>
      <div className={`mx-auto max-w-lg p-4 ${onPaseo ? 'pb-36' : ''}`}>
        <PreguntasFrecuentes />
      </div>
      {onPaseo && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-hairline bg-bg/95 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 backdrop-blur-sm">
          <div className="mx-auto max-w-lg space-y-1.5">
            <Button variant="primary" size="l" fullWidth icon="route" onClick={onPaseo}>
              {TEXTO_DEL_PASEO[estadoDelPaseo]}
            </Button>
            <p className="text-center font-sans text-caption text-ink-3">Te la enseño pantalla a pantalla, con un atleta de ejemplo.</p>
          </div>
        </div>
      )}
    </div>
  );
}
