import React from 'react';
import type { MenuDay, MenuMeal, Recipe, WeekDay } from '../types';
import { comidasPorMontar, cumplimientoDeCuotas } from '../utils/repasoEnElMenu';
import CuotasDelRepaso from './nutrition/repaso/CuotasDelRepaso';
import TarjetaDeComida from './nutrition/TarjetaDeComida';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas de lo que el repaso de platos deja ver en el menú — ruta
   `/dev/repaso-en-menu`, solo en desarrollo, con un menú de ejemplo:

     · Coach: la tabla de lo que su repaso pide y lo que el menú da (encima
       de los días del editor).
     · Atleta: las etiquetas «Sin X» y «Media ración» sobre la foto del plato.

   Son las versiones que eligió Dani (10-12-2026). Las cuentas («1 de 2
   veces») salen de las funciones de verdad.
   ═══════════════════════════════════════════════════════════════════════════ */

const receta = (id: string, name: string, ings: [string, number][]): Recipe => ({
  id, ownerId: 'dev', name, categories: [], ingredients: [], extras: [], steps: [], kcal: 600,
  macros: { carb: 70, prot: 40, fat: 16 },
  ingredientsText: ings.map(([n, q]) => ({ name: n, quantity: q })),
} as unknown as Recipe);

const LENTEJAS = receta('len', 'Lentejas estofadas con verduras', [['Lentejas', 80], ['Zanahoria', 60], ['Cebolla', 50]]);
const POLLO = receta('pol', 'Arroz con pollo', [['Arroz', 90], ['Pechuga de pollo', 180]]);
const SALMON = receta('sal', 'Bol de salmón con arroz y rábanos', [['Salmón', 150], ['Arroz', 80], ['Rábanos', 20], ['Brócoli', 120]]);
const TORTILLA = receta('tor', 'Tortilla de calabacín con ensalada', [['Huevo', 120], ['Calabacín', 150], ['Lechuga', 60]]);
const RECETAS = new Map([LENTEJAS, POLLO, SALMON, TORTILLA].map(r => [r.id, r]));

const plato = (dia: WeekDay, slot: number, name: string, r: Recipe, extra: Partial<MenuMeal> = {}): MenuMeal => ({
  id: `${dia}_${slot}`, slot, name, recipeId: r.id, recipeName: r.name, scale: 1,
  macros: { kcal: 600, p: 40, hc: 70, g: 16 }, exch: { HC: 0, PROT: 0, GRASA: 0 }, kcal: 600, complements: [], ...extra,
});
const DIAS: WeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAYS: MenuDay[] = DIAS.map((d, i) => ({
  day: d,
  meals: [plato(d, 3, 'Comida', i === 0 ? LENTEJAS : i % 2 ? POLLO : SALMON), plato(d, 5, 'Cena', i % 3 === 0 ? POLLO : TORTILLA)],
} as MenuDay));

const CUOTAS = cumplimientoDeCuotas(DAYS, RECETAS, { legumbre: 'empezar', verdura: 'empezar', carne: 'empezar' }, 'omnivoro');
const POR_MONTAR = comidasPorMontar({ 1: 'café con leche y tostadas con jamón' }, [{ slot: 1, name: 'Desayuno' }, { slot: 3, name: 'Comida' }, { slot: 5, name: 'Cena' }]);

const SIN: MenuMeal = plato('mon', 3, 'Comida', SALMON, { sinIngredientes: ['Rábanos'] });
const MEDIA: MenuMeal = plato('mon', 3, 'Comida', LENTEJAS, { mediaRacion: true, scale: 0.5, kcal: 310, macros: { kcal: 310, p: 20, hc: 38, g: 8 } });
const nada = () => {};

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-sans font-bold text-title-s text-ink">{titulo}</h2>
      {children}
    </section>
  );
}
const Etiqueta = ({ children }: { children: React.ReactNode }) => (
  <p className="font-mono text-caption text-accent-ink uppercase tracking-widest">{children}</p>
);

export default function RepasoEnMenuDevHarness() {
  return (
    <div className="mx-auto min-h-screen max-w-lg space-y-8 bg-bg px-6 py-4 text-ink">
      <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">/dev/repaso-en-menu — datos de mentira</p>

      <Seccion titulo="Coach: lo que pide su repaso y lo que da el menú">
        <Etiqueta>Encima de los días, en el editor de menús</Etiqueta>
        <CuotasDelRepaso cuotas={CUOTAS} porMontar={POR_MONTAR} />
      </Seccion>

      <Seccion titulo="Atleta: lo que el repaso le hace al plato">
        <Etiqueta>En la tarjeta de «Mi menú»</Etiqueta>
        {[SIN, MEDIA].map(meal => (
          <React.Fragment key={meal.recipeId}>
            <TarjetaDeComida
              meal={meal} done={false} esHoy favorita={false} noMeGusta={false}
              onAbrir={nada} onHecha={nada} onExtra={nada} onCambiar={nada} onFavorita={nada} onNoMeGusta={nada}
            />
          </React.Fragment>
        ))}
      </Seccion>
    </div>
  );
}
