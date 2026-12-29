import React from 'react';
import type { AsuntoSoloTu, CoachClientTask, TipoSoloTu } from '../../types';
import { fechaCorta } from '../../utils/trainingWeek';
import { Button, Icon } from '../ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Solo lo decides tú (29-12-2026)

   Lo clínico, el dinero y las renovaciones. Aquí NO hay botón de aprobar ni
   cambio propuesto: se listan para que no se pierdan y se dan por hechos a
   mano. Salen de dos sitios:

     · los asuntos de la preparación de esta revisión (`soloTu`), y
     · tus notas de cliente que empiezan por «Revisar ya:» o «Renovación:»,
       que es como se apuntan desde siempre las cosas que no se proponen.
   ═══════════════════════════════════════════════════════════════════════════ */

const ICONO: Record<TipoSoloTu, string> = {
  clinico: 'health_and_safety', dinero: 'euro', renovacion: 'autorenew', otro: 'priority_high',
};
const ETIQUETA: Record<TipoSoloTu, string> = { clinico: 'Clínico', dinero: 'Dinero', renovacion: 'Renovación', otro: 'Tuyo' };

const PREFIJO = /^\s*(revisar ya|renovaci[oó]n)\s*:\s*/i;

/** Las notas de cliente abiertas que son de «solo tú», con su tipo y sin el prefijo. */
export function tareasSoloTu(tareas: readonly CoachClientTask[]): { tarea: CoachClientTask; tipo: TipoSoloTu; titulo: string }[] {
  return tareas
    .filter(t => !t.done && PREFIJO.test(t.title))
    .map(t => ({
      tarea: t,
      tipo: /^\s*renovaci/i.test(t.title) ? 'renovacion' as const : 'otro' as const,
      titulo: t.title.replace(PREFIJO, ''),
    }));
}

function Fila({ tipo, titulo, detalle, hechoEn, onAlternar }: {
  tipo: TipoSoloTu; titulo: string; detalle?: string; hechoEn?: string; onAlternar: () => void; key?: React.Key;
}) {
  const hecho = !!hechoEn;
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Icon name={hecho ? 'check_circle' : ICONO[tipo]} size="m" className={`mt-0.5 shrink-0 ${hecho ? 'text-success' : 'text-ink-2'}`} />
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-caption uppercase tracking-[.08em] text-ink-3">{ETIQUETA[tipo]}</span>
        <span className={`block font-sans text-label font-bold text-pretty ${hecho ? 'text-ink-3 line-through' : 'text-ink'}`}>{titulo}</span>
        {detalle && <span className="mt-0.5 block font-sans text-caption text-ink-2 text-pretty">{detalle}</span>}
        {hecho && <span className="mt-0.5 block font-mono text-caption text-ink-3">Hecho el {fechaCorta(hechoEn.slice(0, 10))}</span>}
      </span>
      <span className="shrink-0 self-center">
        <Button size="s" variant={hecho ? 'ghost' : 'secondary'} onClick={onAlternar}>{hecho ? 'Deshacer' : 'Hecho'}</Button>
      </span>
    </li>
  );
}

export default function SoloLoDecidesTu({ asuntos, tareas, onAsunto, onTarea }: {
  asuntos: readonly AsuntoSoloTu[];
  tareas: readonly CoachClientTask[];
  onAsunto: (titulo: string, hecho: boolean) => void;
  onTarea: (id: string) => void;
}) {
  const notas = tareasSoloTu(tareas);
  if (asuntos.length + notas.length === 0) return null;
  return (
    <section className="space-y-3" aria-label="Solo lo decides tú">
      <div>
        <h3 className="font-sans text-title-s font-bold text-ink">Solo lo decides tú</h3>
        <p className="font-sans text-caption text-ink-2">Clínico, dinero y renovaciones. Aquí no se propone nada: se apunta para que no se pierda.</p>
      </div>
      <ul className="m-0 list-none divide-y divide-hairline overflow-hidden rounded-surface border border-hairline bg-surface p-0">
        {asuntos.map(a => (
          <Fila key={`a_${a.titulo}`} tipo={a.tipo} titulo={a.titulo} detalle={a.detalle} hechoEn={a.hechoEn} onAlternar={() => onAsunto(a.titulo, !a.hechoEn)} />
        ))}
        {notas.map(n => (
          <Fila key={`t_${n.tarea.id}`} tipo={n.tipo} titulo={n.titulo} onAlternar={() => onTarea(n.tarea.id)} />
        ))}
      </ul>
    </section>
  );
}
