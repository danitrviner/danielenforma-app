import React from 'react';
import type { Exercise } from '../../types';
import type { CambioHecho } from '../../utils/cambioDeEjercicio';
import { fechaCorta } from '../../utils/trainingWeek';
import { Icon } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Revisión › «Ejercicios que ha cambiado» (27-12-2026).

   Las variantes que el atleta eligió en la sesión en lugar de lo pautado
   (utils/cambioDeEjercicio.ts), en el periodo que se revisa. Antes el coach
   solo se enteraba por el aviso del tercer cambio. Sin cambios no se pinta.

   Dos formas para que Dani elija (`estilo`): 'lista', una fila por cambio con
   sus días; 'linea', todo en una frase corta.
   ═══════════════════════════════════════════════════════════════════════════ */

export type EstiloCambiados = 'lista' | 'linea';

interface Props {
  cambios: readonly CambioHecho[];
  exercises: readonly Pick<Exercise, 'id' | 'name'>[];
  estilo?: EstiloCambiados;
}

const veces = (n: number) => (n === 1 ? '1 vez' : `${n} veces`);

export default function BloqueEjerciciosCambiados({ cambios, exercises, estilo = 'lista' }: Props) {
  if (cambios.length === 0) return null;
  const nombre = (id: string) => exercises.find(e => e.id === id)?.name ?? id;

  if (estilo === 'linea') {
    return (
      <p className="flex items-start gap-2 font-sans text-label text-ink text-pretty">
        <Icon name="swap_horiz" size="s" className="text-accent-ink mt-0.5 flex-shrink-0" />
        <span>
          {cambios.map((c, i) => (
            <React.Fragment key={`${c.de}-${c.a}`}>
              {i > 0 && ' · '}
              <span className="font-bold">{nombre(c.de)}</span> por {nombre(c.a)} <span className="font-mono text-caption text-ink-3">({veces(c.veces)})</span>
            </React.Fragment>
          ))}
        </span>
      </p>
    );
  }

  return (
    <ul className="m-0 p-0 list-none">
      {cambios.map(c => (
        <li key={`${c.de}-${c.a}`} className="py-2.5 first:pt-0 last:pb-0 border-t first:border-t-0 border-hairline">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-sans text-label text-ink min-w-0">
              <span className="font-bold">{nombre(c.de)}</span>
              <Icon name="swap_horiz" size="s" className="text-accent-ink mx-1 align-middle" />
              {nombre(c.a)}
            </p>
            <span className="font-mono text-caption text-ink-2 flex-shrink-0">{veces(c.veces)}</span>
          </div>
          <p className="mt-0.5 font-mono text-caption text-ink-3">{c.fechas.map(f => fechaCorta(f)).join(' · ')}</p>
        </li>
      ))}
    </ul>
  );
}
