import React, { useState } from 'react';
import { ToastProvider, useToast } from '../hooks/useToast';
import PlatosDelCliente, { type ComidaDelCliente } from './nutrition/platos/PlatosDelCliente';
import { ingredienteDe, type PlatoDelCliente } from '../utils/platoDelCliente';
import type { AlimentoCatalogo } from '../utils/catalogoAlimentos';

/* Banco de pruebas de «Platos de [cliente]» (12-2026) — `/dev/platos`. Todo en memoria:
   el catálogo es de muestra y «Pedírselo al asistente» devuelve platos de
   ejemplo, no llama a nadie. */

const al = (id: string, nombre: string, kcal: number, p: number, hc: number, g: number, unidad?: { nombre: string; gramos: number }): AlimentoCatalogo =>
  ({ id, nombre, estado: 'listo', porCien: { kcal, p, hc, g }, ...(unidad ? { unidad } : {}) });
const CATALOGO: AlimentoCatalogo[] = [
  al('leche', 'Leche semidesnatada', 46, 3.3, 4.8, 1.6, { nombre: 'vaso', gramos: 250 }),
  al('cereales', 'Copos de maíz', 378, 7, 84, 0.9),
  al('whey', 'Proteína whey', 380, 78, 7, 6, { nombre: 'cazo', gramos: 30 }),
  al('pan', 'Pan de molde', 250, 8.5, 46, 3.2, { nombre: 'rebanada', gramos: 30 }),
  al('pavo', 'Pechuga de pavo en lonchas', 100, 20, 1.5, 1.5),
  al('arroz', 'Arroz blanco cocido', 130, 2.7, 28, 0.3),
  al('pollo', 'Pechuga de pollo a la plancha', 150, 30, 0, 3.2),
  al('aceite', 'Aceite de oliva', 884, 0, 0, 100),
  al('atun', 'Atún al natural', 108, 24, 0, 1, { nombre: 'lata', gramos: 56 }),
  al('pasta', 'Pasta cocida', 150, 5, 30, 0.9),
  al('tomate', 'Tomate frito', 77, 1.5, 9, 3.5),
  al('platano', 'Plátano', 89, 1.1, 22.8, 0.3, { nombre: 'unidad', gramos: 100 }),
  al('yogur', 'Yogur natural', 61, 3.5, 4.7, 3.3, { nombre: 'yogur', gramos: 125 }),
  al('huevo', 'Huevo', 150, 12.5, 0.7, 11, { nombre: 'huevo', gramos: 60 }),
  al('patata', 'Patata cocida', 86, 1.8, 19, 0.1),
];
const A = (id: string) => CATALOGO.find(a => a.id === id)!;
const COMIDAS: ComidaDelCliente[] = [
  { slot: 1, nombre: 'Desayuno', objetivo: { kcal: 480, p: 35, hc: 55, g: 13 }, dice: 'un vaso de leche con cereales, y a veces le echo proteína' },
  { slot: 3, nombre: 'Comida', objetivo: { kcal: 805, p: 58, hc: 92, g: 23 }, dice: 'casi siempre arroz con pollo o pasta con atún, en tupper' },
  { slot: 4, nombre: 'Merienda', objetivo: { kcal: 345, p: 25, hc: 40, g: 10 } },
  { slot: 5, nombre: 'Cena', objetivo: { kcal: 670, p: 48, hc: 77, g: 19 }, dice: 'algo rápido: huevos con patatas o un sándwich' },
];
const INICIALES: PlatoDelCliente[] = [
  { id: 'p1', nombre: 'Sándwich de pavo', comidas: [4, 5], delCoach: false, ingredientes: [{ ...ingredienteDe(A('pan'), 60), ajustable: false }, ingredienteDe(A('pavo'), 80)] },
];
const DEL_ASISTENTE: PlatoDelCliente[] = [
  { nombre: 'Leche con cereales y proteína', comidas: [1], delCoach: true, ingredientes: [{ ...ingredienteDe(A('leche'), 250), ajustable: false }, ingredienteDe(A('cereales'), 50), { ...ingredienteDe(A('whey'), 30), ajustable: false }] },
  { nombre: 'Arroz con pollo', comidas: [3], delCoach: true, ingredientes: [ingredienteDe(A('arroz'), 250), ingredienteDe(A('pollo'), 150), ingredienteDe(A('aceite'), 10)] },
  { nombre: 'Pasta con atún y tomate', comidas: [3], delCoach: true, ingredientes: [ingredienteDe(A('pasta'), 250), { ...ingredienteDe(A('atun'), 112), ajustable: false }, { ...ingredienteDe(A('tomate'), 80), ajustable: false }] },
  { nombre: 'Huevos con patatas', comidas: [5], delCoach: true, ingredientes: [{ ...ingredienteDe(A('huevo'), 120), ajustable: false }, ingredienteDe(A('patata'), 300), ingredienteDe(A('aceite'), 10)] },
];
const AUDIO = 'Pues mira, yo por la mañana me tomo un vaso de leche con cereales, de los de maíz, y si me acuerdo le echo el cazo de proteína. Al mediodía como en el trabajo, de tupper: casi siempre arroz con pollo, y algún día pasta con atún y tomate. Por la noche algo rápido, huevos con patatas o un sándwich de pavo.';

function Banco() {
  const { showToast } = useToast();
  const [platos, setPlatos] = useState(INICIALES);
  const [propuestos, setPropuestos] = useState<PlatoDelCliente[]>([]);
  const [texto, setTexto] = useState(AUDIO);
  const [pidiendo, setPidiendo] = useState(false);
  const guardar = (p: PlatoDelCliente) => {
    setPlatos(l => (p.id && l.some(x => x.id === p.id) ? l.map(x => (x.id === p.id ? p : x)) : [...l, { ...p, id: `p${Date.now()}` }]));
    showToast(`«${p.nombre}» guardado entre sus platos.`, 'success');
  };
  return (
    <div className="min-h-screen bg-bg text-ink p-4">
      <div className="mx-auto max-w-4xl space-y-4">
        <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">/dev/platos — datos de mentira · el asistente es de ejemplo</p>
        <PlatosDelCliente
          nombre="Ana" platos={platos} comidas={COMIDAS} catalogo={CATALOGO}
          loQueCuenta={texto} onLoQueCuenta={setTexto}
          pidiendo={pidiendo}
          onPedirAlAsistente={() => { setPidiendo(true); setTimeout(() => { setPropuestos(DEL_ASISTENTE.filter(d => !platos.some(p => p.nombre === d.nombre))); setPidiendo(false); }, 900); }}
          propuestos={propuestos}
          onAprobar={p => { setPropuestos(l => l.filter(x => x !== p)); guardar(p); }}
          onDescartar={p => setPropuestos(l => l.filter(x => x !== p))}
          onGuardar={(p, desde) => { if (desde) setPropuestos(l => l.filter(x => x !== desde)); guardar(p); }}
          onBorrar={p => setPlatos(l => l.filter(x => x.id !== p.id))}
        />
      </div>
    </div>
  );
}

export default function PlatosDelClienteDevHarness() {
  return <ToastProvider><Banco /></ToastProvider>;
}
