import React from 'react';
import { PREGUNTAS_FRECUENTES, type BloqueRespuesta, type PreguntaFrecuente } from '../data/preguntasFrecuentes';
import { Collapsible, Icon } from './ui';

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
