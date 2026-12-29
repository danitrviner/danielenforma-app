import React, { useState } from 'react';
import type { NutritionProgram } from '../types';
import { addDays, hoyIsoLocal } from '../utils/trainingWeek';
import { cambiarObjetivo, corregirObjetivoDeFase, faseEnCurso } from '../utils/objetivoDeFase';
import { Avatar, Badge } from './ui';
import { FaseDelClienteVista } from './FaseDelCliente';

/* Ruta `/dev/cabecera-cliente`, solo en desarrollo (29-12-2026, Dani).
   La cabecera de la ficha del cliente (ClientHub), calcada, con la insignia de
   fase DE VERDAD (FaseDelClienteVista) sobre periodizaciones de ejemplo. Lo
   que se cambia aquí se queda en memoria: no se guarda nada. */

const HOY = hoyIsoLocal();

function pesos(desde: string, semanas: number, inicio: number, porSemana: number) {
  return Array.from({ length: semanas * 7 }, (_, i) => ({
    date: addDays(desde, i), weight: Math.round((inicio + (porSemana * i) / 7 + (i % 3 - 1) * 0.15) * 10) / 10,
  })).filter(p => p.date <= HOY);
}

const CASOS: { nombre: string; email: string; program: NutritionProgram | null; pesos: { date: string; weight: number }[]; abierto?: boolean }[] = [
  {
    nombre: 'Federico Astigarraga', email: 'fede@correo.com', abierto: true,
    program: { athleteId: 'fede@correo.com', startDate: addDays(HOY, -17), phases: [
      { id: 'f1', name: 'Volumen invierno', weeks: 12, dietId: 'd', objetivo: 'volumen', phaseType: 'superavit', targetWeight: 77, targetKcal: 2900 },
    ] },
    pesos: pesos(addDays(HOY, -17), 3, 73.8, 0.2),
  },
  {
    nombre: 'Tomás Hinojosa', email: 'tomi@correo.com',
    program: { athleteId: 'tomi@correo.com', startDate: addDays(HOY, -38), phases: [
      { id: 'f1', name: 'Déficit', weeks: 8, dietId: 'd', objetivo: 'deficit', phaseType: 'deficit', targetWeight: 82, targetKcal: 2100 },
    ] },
    pesos: pesos(addDays(HOY, -38), 6, 88.4, -0.2),
  },
  { nombre: 'Ian Sin Plan', email: 'ian@correo.com', program: null, pesos: [] },
];

function Caso({ caso }: { caso: typeof CASOS[number]; key?: React.Key }) {
  const [program, setProgram] = useState(caso.program);
  const pesoKg = caso.pesos.length ? caso.pesos[caso.pesos.length - 1].weight : null;
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <button className="p-1 px-3 bg-raised text-accent-ink border border-hairline text-label font-sans rounded-control flex items-center gap-1">
        <span className="material-symbols-outlined text-body-s">arrow_back</span>Clientes
      </button>
      <button className="p-1 px-2 bg-raised text-ink-2 border border-hairline rounded-control flex items-center">
        <span className="material-symbols-outlined text-body-s">swap_horiz</span>
      </button>
      <Avatar src="" name={caso.nombre} className="w-11 h-11 rounded-full border border-accent/30 object-cover" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display font-black uppercase text-ink text-title-l leading-tight tracking-tight">{caso.nombre}</h1>
          <Badge tone="success">Semana 9 de 26</Badge>
          <FaseDelClienteVista
            program={program} pesos={caso.pesos} hoy={HOY} abiertoDeInicio={caso.abierto}
            onGuardar={async e => {
              const enCurso = faseEnCurso(program, HOY);
              setProgram(e.modo === 'corregir' && program && enCurso
                ? corregirObjetivoDeFase(program, enCurso.idx, e.tipo, pesoKg)
                : cambiarObjetivo({ program, athleteEmail: caso.email, tipo: e.tipo, pesoKg, hoy: program ? HOY : e.desde }));
            }}
          />
        </div>
        <p className="font-mono text-caption text-ink-2">{caso.email}<span className="text-ink-3"> · Vence en 119d</span></p>
      </div>
    </div>
  );
}

export default function CabeceraClienteDevHarness() {
  return (
    <div className="min-h-screen bg-bg text-ink p-6 max-w-4xl mx-auto">
      <div className="space-y-6">
        {[CASOS[1], CASOS[2], CASOS[0]].map(c => <Caso key={c.email} caso={c} />)}
      </div>
    </div>
  );
}
