import React, { useState } from 'react';
import { Badge, Icon, SegmentedControl } from '../ui';
import { ResumenAlta, Respuesta, Tema, TEMA_LABELS } from './resumenDelAlta';

/* ═══════════════════════════════════════════════════════════════════════════
   Atleta › Ficha — lo que dijo en el alta, en formato «Panel».

   Rediseño del 03-12-2026. Dani no entraba a mirar la ficha: era un volcado de
   ~60 datos en 12 desplegables, y lo más importante (qué quiere, con sus
   palabras) estaba al final. De tres versiones eligió esta:

     · izquierda — lo que quiere: objetivo, 3 meses / 1 año, sus frases y
                   hasta dónde quiere llegar;
     · derecha   — lo que hay que tener delante siempre: «Ojo con» (lesiones,
                   alergias, medicación…) y su contexto en una lista corta;
     · debajo    — todas sus respuestas, por tema, en pestañas.

   Solo pinta; qué va en cada sitio lo decide `resumirAlta`.
   ═══════════════════════════════════════════════════════════════════════════ */

function Etiqueta({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-caption text-ink-3 uppercase tracking-wider">{children}</p>;
}

function Cita({ etiqueta, texto }: { etiqueta: string; texto: string; key?: React.Key }) {
  return (
    <div className="space-y-1">
      <Etiqueta>{etiqueta}</Etiqueta>
      <p className="font-sans text-body-s text-ink whitespace-pre-line">«{texto}»</p>
    </div>
  );
}

function Plazo({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="bg-raised border border-hairline rounded-field p-3 space-y-1">
      <Etiqueta>{titulo}</Etiqueta>
      <p className="font-sans text-body-s text-ink whitespace-pre-line">«{texto}»</p>
    </div>
  );
}

function ListaRespuestas({ items }: { items: Respuesta[] }) {
  return (
    <dl className="divide-y divide-hairline">
      {items.map(i => (
        <div key={i.etiqueta} className="grid grid-cols-[minmax(110px,160px)_1fr] gap-3 py-2">
          <dt className="font-sans text-label text-ink-3">{i.etiqueta}</dt>
          <dd className={`font-sans text-label ${i.aviso ? 'text-warning' : 'text-ink'}`}>{i.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

interface Props {
  r: ResumenAlta;
  onEditar: () => void;
  /** Sin `@types/react` en el repo, TS no excluye `key` por su cuenta. */
  key?: React.Key;
}

export default function FichaDelAtleta({ r, onEditar }: Props) {
  const temas = (Object.keys(TEMA_LABELS) as Tema[]).filter(t => r.respuestas[t].length > 0);
  const [tema, setTema] = useState<Tema>(temas[0] ?? 'entreno');
  const sinPalabras = r.citas.length === 0 && !r.cortoPlazo && !r.largoPlazo;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 items-start">
        {/* ── Lo que quiere ─────────────────────────────────────────────── */}
        <div className="bg-surface border border-hairline rounded-surface p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0">
              {r.objetivo
                ? <Badge tone="accent" icon="flag">{r.objetivo}</Badge>
                : <Badge icon="flag">Objetivo sin contestar</Badge>}
              <h2 className="font-sans font-bold text-title-s text-ink">Lo que quiere {r.nombre}</h2>
            </div>
            <button
              onClick={onEditar}
              className="flex-shrink-0 flex items-center gap-1 font-mono text-caption text-ink-2 hover:text-accent-ink transition-colors border border-hairline px-3 py-2 rounded-control"
            >
              <Icon name="edit" size="s" />Editar
            </button>
          </div>

          {(r.cortoPlazo || r.largoPlazo) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {r.cortoPlazo && <Plazo titulo="En 3 meses se daría por satisfecho con" texto={r.cortoPlazo} />}
              {r.largoPlazo && <Plazo titulo="En un año le gustaría" texto={r.largoPlazo} />}
            </div>
          )}

          {r.citas.length > 0 && (
            <div className="space-y-3">
              {r.citas.map(c => <Cita key={c.etiqueta} etiqueta={c.etiqueta} texto={c.texto} />)}
            </div>
          )}

          {sinPalabras && (
            <p className="font-sans text-label text-ink-3">No dejó nada escrito sobre su objetivo.</p>
          )}

          {(r.alcance || r.areas.length > 0) && (
            <div className="pt-3 border-t border-hairline space-y-2">
              <Etiqueta>Hasta dónde quiere llegar</Etiqueta>
              {r.alcance && (
                <p className={`font-sans text-body-s ${r.alcance.aviso ? 'text-warning' : 'text-ink'}`}>{r.alcance.texto}</p>
              )}
              {r.areas.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {r.areas.map(a => <Badge key={a} tone="accent">{a}</Badge>)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Lo que hay que tener delante ──────────────────────────────── */}
        <div className="space-y-4">
          <div className={`bg-surface border rounded-surface p-4 space-y-3 ${r.avisos.length ? 'border-warning/30' : 'border-hairline'}`}>
            <Etiqueta>Ojo con</Etiqueta>
            {r.avisos.length === 0 ? (
              <p className="font-sans text-label text-ink-3 flex items-center gap-2">
                <Icon name="check_circle" size="s" className="text-success" />Sin lesiones, alergias ni medicación.
              </p>
            ) : (
              <ul className="space-y-2">
                {r.avisos.map(a => (
                  <li key={a.texto} className={`flex items-start gap-2 font-sans text-label ${a.grave ? 'text-warning' : 'text-ink-2'}`}>
                    <Icon name={a.icono} size="s" className={`mt-[2px] flex-shrink-0 ${a.grave ? 'text-warning' : 'text-ink-3'}`} />
                    <span>{a.texto}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(r.titular || r.contexto.length > 0) && (
            <div className="bg-surface border border-hairline rounded-surface p-4 space-y-2">
              {r.titular && <Etiqueta>{r.titular}</Etiqueta>}
              <dl className="space-y-1">
                {r.contexto.map(c => (
                  <div key={c.etiqueta} className="flex justify-between gap-3 font-sans text-label">
                    <dt className="text-ink-3">{c.etiqueta}</dt>
                    <dd className="text-ink font-semibold text-right">{c.valor}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* ── Sus respuestas ───────────────────────────────────────────────── */}
      {temas.length > 0 && (
        <div className="bg-surface border border-hairline rounded-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="font-sans font-bold text-body-s text-ink">Sus respuestas</p>
            {temas.length > 1 && (
              <SegmentedControl
                label="Tema de las respuestas"
                value={tema}
                onChange={v => setTema(v as Tema)}
                options={temas.map(t => ({ value: t, label: TEMA_LABELS[t].label }))}
              />
            )}
          </div>
          <ListaRespuestas items={r.respuestas[temas.includes(tema) ? tema : temas[0]]} />
        </div>
      )}
    </div>
  );
}
