import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Recipe, WeekDay } from '../types';
import { cargarIndiceRecetas } from '../dbService';
import { esPlatoDelRecetario } from '../db/recetasHidratacion';
import type { MealSlotSpec } from '../utils/menuEngine';
import type { PerfilDeIngestas } from '../utils/ingestaPersonalizada';
import { comidasDePaquete, resolverPaquetes, resumenDeReglas } from '../utils/paquetesDeRecetas';
import { idDePaquete, type PaqueteDeRecetas } from '../utils/seleccionDeRecetas';
import EditorDePaquete from './EditorDePaquete';
import IngestasDelMenu from './IngestasDelMenu';
import { Button, Icon } from './ui';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas de los paquetes por comida — ruta `/dev/paquetes`, solo en
   desarrollo. Monta las piezas DE VERDAD (el bloque «Ingestas» del creador de
   menús y el editor de paquete) contra el recetario real, con un atleta de
   ejemplo y sin guardar nada: paquetes, perfiles e ingestas viven en memoria.

   Son las versiones que eligió Dani el 15-12: paquetes a la vista en la
   tarjeta, editor en una hoja y perfiles con vista previa.
   ═══════════════════════════════════════════════════════════════════════════ */

const DIAS: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const LV: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri'];
const SD: WeekDay[] = ['sat', 'sun'];

const PAQUETES: PaqueteDeRecetas[] = [
  { id: 'desayunos-rapidos', nombre: 'Desayunos rápidos', recipeIds: [], comidas: [1], reglas: { maxMin: 10 } },
  { id: 'desayunos-dulces', nombre: 'Desayunos dulces', recipeIds: [], comidas: [1], reglas: { sabor: 'dulce' } },
  { id: 'desayunos-de-finde', nombre: 'Desayunos de finde', recipeIds: [], comidas: [1], reglas: { platos: ['avena', 'tortilla'] } },
  { id: 'comidas-de-tupper', nombre: 'Comidas de tupper', recipeIds: [], comidas: [3], reglas: { tupper: true } },
  { id: 'cenas-ligeras', nombre: 'Cenas ligeras', recipeIds: [], comidas: [5], reglas: { platos: ['ensalada', 'sopa', 'tortilla'], maxMin: 20 } },
  { id: 'meriendas', nombre: 'Meriendas', recipeIds: [], comidas: [4], reglas: { platos: ['yogur', 'batido', 'tostada'] } },
];

const PERFILES: PerfilDeIngestas[] = [
  { id: 'sin-tiempo', nombre: 'Sin tiempo entre semana', nota: 'Rápido de lunes a viernes, con calma el fin de semana.',
    porComida: { 1: { paquetes: [{ id: 'desayunos-rapidos', dias: LV }, { id: 'desayunos-de-finde', dias: SD }] }, 3: { paquetes: [{ id: 'comidas-de-tupper', dias: LV }] }, 5: { paquetes: [{ id: 'cenas-ligeras' }] } } },
  { id: 'dulce', nombre: 'Dulce por la mañana', nota: 'Desayuno y merienda dulces; lo demás, de su lista.',
    porComida: { 1: { paquetes: [{ id: 'desayunos-dulces' }] }, 4: { paquetes: [{ id: 'meriendas' }] } } },
];

const SLOTS: MealSlotSpec[] = [
  { slot: 1, name: 'Desayuno', pct: 25, recetas: PERFILES[0].porComida[1] },
  { slot: 3, name: 'Comida', pct: 35, recetas: PERFILES[0].porComida[3] },
  { slot: 4, name: 'Merienda', pct: 10 },
  { slot: 5, name: 'Cena', pct: 30, recetas: PERFILES[0].porComida[5] },
];

const suya = (id: string, name: string, intakeTypes: number[]): Recipe => ({
  id, ownerId: 'javi', name, categories: [], ingredients: [], extras: [], steps: [], intakeTypes, kcal: 380,
});
const SUYAS: Recipe[] = [
  suya('suya-1', 'Cereales con leche y proteína', [1, 4]),
  suya('suya-2', 'Tostada de pavo', [1]),
  suya('suya-3', 'Bol de arroz con atún', [3, 5]),
];

export default function PaquetesDevHarness() {
  const [slots, setSlots] = useState<MealSlotSpec[]>(SLOTS);
  const [guardados, setGuardados] = useState<PaqueteDeRecetas[]>(PAQUETES);
  const [perfiles, setPerfiles] = useState<PerfilDeIngestas[]>(PERFILES);
  const [editando, setEditando] = useState<PaqueteDeRecetas | null>(null);
  const { data: indice = [], isLoading } = useQuery({ queryKey: ['indiceRecetas'], queryFn: cargarIndiceRecetas, staleTime: Infinity });
  const paquetes = useMemo(() => resolverPaquetes(guardados, indice.filter(esPlatoDelRecetario)), [guardados, indice]);

  return (
    <div className="min-h-screen bg-bg p-4 text-ink">
      <div className="mx-auto max-w-3xl space-y-6">
        <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">
          /dev/paquetes — piezas reales · recetario real{isLoading ? ' (cargando…)' : ` (${indice.length.toLocaleString('es-ES')} recetas)`} · nada se guarda
        </p>

        <section className="space-y-2">
          <p className="font-sans text-caption text-ink-3">Creador de menús de Javi › Ingestas</p>
          <IngestasDelMenu
            slots={slots} onChange={setSlots}
            paquetes={paquetes} paquetesGuardados={guardados} onGuardarPaquetes={setGuardados}
            perfiles={perfiles} onGuardarPerfiles={setPerfiles}
            catalogo={[]} kcalDelDia={2200} diasConDieta={DIAS} rotan
            recetasDelAtleta={SUYAS}
          />
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-caption text-ink-2 uppercase">Tus paquetes · {guardados.length}</p>
            <Button size="s" variant="secondary" onClick={() => setEditando({ id: '', nombre: '', recipeIds: [] })}>Nuevo paquete</Button>
          </div>
          {guardados.map(g => {
            const n = paquetes.find(p => p.id === g.id)?.recipeIds.length ?? g.recipeIds.length;
            return (
              <button key={g.id} type="button" onClick={() => setEditando(g)}
                className="flex w-full items-center gap-3 rounded-surface border border-hairline bg-surface px-4 py-3 text-left hover:border-strong">
                <Icon name="inventory_2" size="m" className="text-ink-3" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-sans text-label font-bold text-ink">{g.nombre}</p>
                  <p className="truncate font-mono text-caption text-ink-3">
                    {comidasDePaquete(g)} · {n.toLocaleString('es-ES')} recetas · {g.reglas ? resumenDeReglas(g.reglas).toLowerCase() : 'a mano'}
                  </p>
                </div>
                <Icon name="chevron_right" size="m" className="text-ink-3" />
              </button>
            );
          })}
        </section>
      </div>

      <EditorDePaquete paquete={editando} recetas={indice}
        onCerrar={() => setEditando(null)}
        onGuardar={p => {
          const conId = p.id ? p : { ...p, id: idDePaquete(p.nombre, guardados) };
          setGuardados(p.id ? guardados.map(x => (x.id === p.id ? conId : x)) : [...guardados, conId]);
          setEditando(null);
        }}
        onBorrar={p => { setGuardados(guardados.filter(x => x.id !== p.id)); setEditando(null); }} />
    </div>
  );
}
