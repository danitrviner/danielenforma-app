import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TaskItem } from '../../types';
import { getTasksForAthlete, updateTask } from '../../db/tasks';
import { alMarcar, subtituloDeTarea, tareasDeInicio, tareasPedidas } from '../../utils/tareasDelAtleta';
import { hoyIsoLocal } from '../../utils/trainingWeek';
import { useToast } from '../../hooks/useToast';
import { Icon, Sheet } from '../ui';
import SelloHecho from '../ui/SelloHecho';

/* ═══════════════════════════════════════════════════════════════════════════
   Lo que Dani pide en la revisión (14-12-2026, variante A1 elegida por Dani)

   Tres piezas sobre los mismos datos (`tasks` creadas por el coach):
   · `TareasDeRevisionCard` — la tarjeta de Inicio, la primera. Solo sale si
     hay algo pendiente (o marcado hoy, para poder desmarcar).
   · `LoQueTeHePedidoSheet` — la hoja con todo: pendientes y hechas.
   · `LoQueTeHePedidoEntrada` — el sitio fijo, en Perfil › Revisión.

   El texto va en primera persona porque quien pide es Dani, no la app.
   ═══════════════════════════════════════════════════════════════════════════ */

export const claveTareas = (email: string) => ['tasksForAthlete', email] as const;

/** Las tareas del atleta y el gesto de marcar, con la caché al día al instante. */
function useTareasPedidas(email: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const clave = claveTareas(email);
  const { data: tareas = [], isPending } = useQuery({ queryKey: clave, queryFn: () => getTasksForAthlete(email) });

  const marcar = useMutation({
    mutationFn: ({ tarea, cambios }: { tarea: TaskItem; cambios: Partial<TaskItem> }) => updateTask(tarea.id, cambios),
    onMutate: async ({ tarea, cambios }) => {
      await queryClient.cancelQueries({ queryKey: clave });
      const antes = queryClient.getQueryData<TaskItem[]>(clave);
      queryClient.setQueryData<TaskItem[]>(clave, prev => (prev ?? []).map(t => (t.id === tarea.id ? { ...t, ...cambios } : t)));
      return { antes };
    },
    onError: (err, _v, ctx) => {
      console.warn('No se pudo marcar la tarea:', err);
      if (ctx?.antes) queryClient.setQueryData(clave, ctx.antes);
      showToast('No se ha podido guardar. Prueba otra vez.', 'error');
    },
  });

  const alTocar = (tarea: TaskItem) => marcar.mutate({ tarea, cambios: alMarcar(tarea, new Date().toISOString()) });
  return { tareas, cargando: isPending, alTocar };
}

function FilaTarea({ tarea, hoy, alTocar }: { key?: React.Key; tarea: TaskItem; hoy: string; alTocar: (t: TaskItem) => void }) {
  const hecha = tarea.status === 'done';
  const subtitulo = subtituloDeTarea(tarea, hoy);
  return (
    <li className="flex min-h-[52px] items-center gap-3 rounded-control border border-hairline bg-raised px-3 py-2">
      <SelloHecho
        hecho={hecha}
        onClick={() => alTocar(tarea)}
        tono="success"
        label={hecha ? `Desmarcar: ${tarea.title}` : `Marcar como hecha: ${tarea.title}`}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={`font-sans text-title-s text-pretty ${hecha ? 'text-ink-3 line-through' : 'text-ink'}`}>{tarea.title}</span>
        {subtitulo && <span className="font-sans text-body-s text-ink-2">{subtitulo}</span>}
      </div>
    </li>
  );
}

function Lista({ tareas, hoy, alTocar }: { tareas: TaskItem[]; hoy: string; alTocar: (t: TaskItem) => void }) {
  return (
    <ul className="m-0 list-none space-y-2 p-0">
      {tareas.map(t => <FilaTarea key={t.id} tarea={t} hoy={hoy} alTocar={alTocar} />)}
    </ul>
  );
}

function Hoja({ abierta, alCerrar, tareas, hoy, alTocar }: {
  abierta: boolean; alCerrar: () => void; tareas: TaskItem[]; hoy: string; alTocar: (t: TaskItem) => void;
}) {
  const { pendientes, hechas } = tareasPedidas(tareas, hoy);
  return (
    <Sheet open={abierta} onClose={alCerrar} title="Lo que te he pedido" size="m">
      <div className="space-y-3">
        {pendientes.length === 0 && hechas.length === 0 && (
          <p className="font-sans text-label text-ink-3">Ahora mismo no te he pedido nada.</p>
        )}
        {pendientes.length > 0 && (
          <>
            <p className="font-mono text-caption uppercase tracking-wider text-ink-2">Pendientes</p>
            <Lista tareas={pendientes} hoy={hoy} alTocar={alTocar} />
          </>
        )}
        {hechas.length > 0 && (
          <>
            <p className="pt-2 font-mono text-caption uppercase tracking-wider text-ink-2">Hechas</p>
            <Lista tareas={hechas} hoy={hoy} alTocar={alTocar} />
          </>
        )}
        <p className="font-sans text-caption text-ink-3">También lo tienes en Perfil › Revisión.</p>
      </div>
    </Sheet>
  );
}

/** La tarjeta de Inicio. Sin nada pendiente no ocupa sitio. */
export function TareasDeRevisionCard({ email }: { email: string }) {
  const { tareas, alTocar } = useTareasPedidas(email);
  const [abierta, setAbierta] = React.useState(false);
  const hoy = hoyIsoLocal();
  const visibles = tareasDeInicio(tareas, hoy);
  if (visibles.length === 0) return null;
  const hechas = visibles.filter(t => t.status === 'done').length;
  return (
    <section aria-label="Lo que te pedí en la revisión" className="space-y-3 rounded-canvas border border-accent-line bg-surface p-4">
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
          <Icon name="checklist" size="s" />
        </span>
        <p className="flex-1 font-sans text-label font-bold text-ink">Te lo pedí en la revisión</p>
        <span className="font-mono text-caption text-ink-3">{hechas} de {visibles.length}</span>
      </div>
      <Lista tareas={visibles} hoy={hoy} alTocar={alTocar} />
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="font-mono text-caption uppercase tracking-wider text-accent-ink"
      >
        Ver todo lo que te he pedido
      </button>
      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} tareas={tareas} hoy={hoy} alTocar={alTocar} />
    </section>
  );
}

/** El sitio fijo en Perfil › Revisión: siempre que Dani haya pedido algo alguna vez. */
export function LoQueTeHePedidoEntrada({ email }: { email: string }) {
  const { tareas, alTocar } = useTareasPedidas(email);
  const [abierta, setAbierta] = React.useState(false);
  const hoy = hoyIsoLocal();
  const { pendientes, hechas } = tareasPedidas(tareas, hoy);
  if (pendientes.length === 0 && hechas.length === 0) return null;
  const resumen = pendientes.length > 0
    ? `${pendientes.length} pendiente${pendientes.length === 1 ? '' : 's'}`
    : 'Todo hecho';
  return (
    <section id="revision-pedido" className="scroll-mt-20">
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="fila-pulsable flex min-h-[52px] w-full items-center gap-3 rounded-surface border border-hairline bg-surface px-4 py-3 text-left"
      >
        <Icon name="checklist" size="m" className="shrink-0 text-accent-ink" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-sans text-body-s font-bold text-ink">Lo que te he pedido</span>
          <span className="font-sans text-body-s text-ink-2">{resumen}</span>
        </span>
        <Icon name="chevron_right" size="m" className="shrink-0 text-ink-3" />
      </button>
      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} tareas={tareas} hoy={hoy} alTocar={alTocar} />
    </section>
  );
}
